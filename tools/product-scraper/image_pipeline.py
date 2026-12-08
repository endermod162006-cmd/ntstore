"""Step 2 image pipeline: polite raw cache download, quality/pHash filtering, 4:5 canvas, adaptive watermark, and contact sheets."""

from __future__ import annotations

import hashlib
import logging
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import imagehash
from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps, ImageStat

from normalize import slugify, strip_accents
from politeness import PoliteHttpClient, ShopBlockedError

logger = logging.getLogger("product_scraper.image_pipeline")

DEFAULT_FORBIDDEN_TOKENS: tuple[str, ...] = (
    "size",
    "bang-size",
    "sizechart",
    "banner",
    "logo",
    "icon",
    "placeholder",
)


def parse_hex_rgb(hex_color: str, fallback: tuple[int, int, int] = (255, 255, 255)) -> tuple[int, int, int]:
    try:
        rgb = ImageColor.getrgb(str(hex_color or "#FFFFFF"))
        return int(rgb[0]), int(rgb[1]), int(rgb[2])
    except ValueError:
        return fallback


def check_url_skip_reason(
    url: str,
    forbidden_tokens: list[str] | tuple[str, ...] = DEFAULT_FORBIDDEN_TOKENS,
    skip_url_patterns: list[str] | None = None,
) -> str | None:
    raw = str(url or "").strip()
    if not raw:
        return "empty_url"
    lowered = strip_accents(raw).lower()

    for token in forbidden_tokens or DEFAULT_FORBIDDEN_TOKENS:
        tok = strip_accents(token).lower().strip()
        if not tok:
            continue
        pattern = re.compile(rf"(?:^|[^a-z0-9]){re.escape(tok)}(?:[^a-z0-9]|$)")
        if pattern.search(lowered):
            return f"url_keyword:{tok}"

    for custom_pat in skip_url_patterns or []:
        pat_str = str(custom_pat or "").strip()
        if not pat_str:
            continue
        try:
            if re.search(pat_str, raw, re.IGNORECASE):
                return f"skip_url_pattern:{pat_str}"
        except re.error:
            if pat_str.lower() in raw.lower():
                return f"skip_url_pattern:{pat_str}"
    return None


def guess_raw_extension(url: str, content_type: str = "") -> str:
    ctype = content_type.lower()
    if "png" in ctype:
        return ".png"
    if "webp" in ctype:
        return ".webp"
    if "jpeg" in ctype or "jpg" in ctype:
        return ".jpg"
    path = urlparse(url).path.lower()
    for ext in (".jpg", ".jpeg", ".png", ".webp"):
        if path.endswith(ext):
            return ".jpg" if ext == ".jpeg" else ext
    return ".jpg"


def find_cached_raw_file(raw_dir: Path, prod_id: str, idx: int, url_hash: str) -> Path | None:
    prefix = f"{prod_id}_{idx}_{url_hash}"
    if not raw_dir.exists():
        return None
    for candidate in sorted(raw_dir.glob(f"{prefix}.*")):
        if candidate.is_file() and candidate.stat().st_size > 0 and not candidate.name.endswith(".tmp"):
            return candidate
    return None


def candidate_urls_for_product(product: dict[str, Any], max_images: int = 5) -> list[str]:
    ordered: list[str] = []
    main = product.get("main_image")
    if isinstance(main, str) and main.startswith(("http://", "https://")):
        ordered.append(main)
    for url in product.get("images") or []:
        if isinstance(url, str) and url.startswith(("http://", "https://")) and url not in ordered:
            ordered.append(url)
    return ordered[:max_images]


def download_raw_cache_batch(
    *,
    products: list[dict[str, Any]],
    images_raw_dir: Path,
    http_client: PoliteHttpClient,
    filter_cfg: dict[str, Any],
    max_workers: int = 2,
) -> dict[str, Any]:
    """
    Download up to 5 original images per product into images_raw/<shop>/ politely with resume cache.
    Skips URLs matching forbidden keywords / skip_url_patterns before downloading.
    """
    max_per_product = int(filter_cfg.get("max_images_per_product", 5))
    forbidden_tokens = list(filter_cfg.get("forbidden_url_tokens") or DEFAULT_FORBIDDEN_TOKENS)
    skip_patterns = list(filter_cfg.get("skip_url_patterns") or [])

    tasks: list[tuple[str, str, int, str, str]] = []
    pre_filtered: dict[str, list[dict[str, str]]] = {}
    cached_map: dict[tuple[str, str], Path] = {}
    stats = {"downloaded": 0, "cached": 0, "download_failed": 0}
    blocked_shops: dict[str, str] = {}

    for product in products:
        pid = str(product.get("id") or "")
        shop_id = slugify(product.get("source_shop") or "unknown-shop", max_len=40) or "unknown-shop"
        raw_dir = images_raw_dir / shop_id
        raw_dir.mkdir(parents=True, exist_ok=True)

        urls = candidate_urls_for_product(product, max_images=max_per_product)
        for idx, url in enumerate(urls, start=1):
            skip_reason = check_url_skip_reason(url, forbidden_tokens, skip_patterns)
            if skip_reason:
                pre_filtered.setdefault(pid, []).append({"url": url, "reason": skip_reason})
                continue

            url_hash = hashlib.sha1(url.encode("utf-8")).hexdigest()[:8]
            existing = find_cached_raw_file(raw_dir, pid, idx, url_hash)
            if existing is not None:
                cached_map[(pid, url)] = existing
                stats["cached"] += 1
            else:
                tasks.append((pid, shop_id, idx, url, url_hash))

    def worker(task: tuple[str, str, int, str, str]) -> tuple[str, str, str, Path | None, str | None]:
        pid, shop_id, idx, url, url_hash = task
        if shop_id in blocked_shops:
            return pid, shop_id, url, None, f"shop_blocked:{blocked_shops[shop_id]}"
        try:
            resp = http_client.get(url, accept="image/*", check_captcha=True)
        except ShopBlockedError as exc:
            blocked_shops[shop_id] = exc.reason
            logger.error("[%s] Dung tai anh do gap chan/CAPTCHA: %s", shop_id, exc.reason)
            return pid, shop_id, url, None, f"shop_blocked:{exc.reason}"

        if not resp or resp.status_code != 200 or not resp.content:
            return pid, shop_id, url, None, "download_failed"

        ext = guess_raw_extension(url, str(resp.headers.get("Content-Type", "")))
        raw_dir = images_raw_dir / shop_id
        target = raw_dir / f"{pid}_{idx}_{url_hash}{ext}"
        tmp_target = raw_dir / f"{pid}_{idx}_{url_hash}{ext}.tmp"
        tmp_target.write_bytes(resp.content)
        tmp_target.replace(target)
        return pid, shop_id, url, target, None

    if tasks:
        workers = min(2, max(1, int(max_workers)))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = [pool.submit(worker, t) for t in tasks]
            for future in as_completed(futures):
                pid, _shop_id, url, path_saved, err_reason = future.result()
                if path_saved is not None:
                    cached_map[(pid, url)] = path_saved
                    stats["downloaded"] += 1
                else:
                    stats["download_failed"] += 1
                    pre_filtered.setdefault(pid, []).append({"url": url, "reason": err_reason or "download_failed"})

    return {
        "raw_files": cached_map,
        "pre_filtered": pre_filtered,
        "stats": stats,
        "blocked_shops": blocked_shops,
    }


def open_valid_rgb_image(raw_path: Path) -> Image.Image:
    """Validate file via Pillow, normalize EXIF rotation, and flatten alpha cleanly over white."""
    with Image.open(raw_path) as img:
        img.load()
        transposed = ImageOps.exif_transpose(img)
        if transposed.mode in ("RGBA", "LA") or (transposed.mode == "P" and "transparency" in transposed.info):
            rgba = transposed.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            return Image.alpha_composite(bg, rgba).convert("RGB")
        return transposed.convert("RGB")


def filter_and_hash_image(
    raw_path: Path,
    *,
    min_short_side: int = 400,
    min_aspect: float = 0.4,
    max_aspect: float = 2.0,
    seen_phashes: list[imagehash.ImageHash],
    phash_max_distance: int = 4,
) -> tuple[Image.Image | None, str | None, str | None]:
    """Validate image dimensions, aspect ratio, and pHash uniqueness."""
    try:
        rgb_img = open_valid_rgb_image(raw_path)
    except Exception:
        return None, None, "invalid_image"

    w, h = rgb_img.size
    if min(w, h) < min_short_side:
        return None, None, f"min_side_lt_{min_short_side}"

    ratio = w / max(1, h)
    if ratio > max_aspect or ratio < min_aspect:
        return None, None, "bad_aspect_ratio"

    phash_obj = imagehash.phash(rgb_img)
    for prev_hash in seen_phashes:
        if abs(phash_obj - prev_hash) <= phash_max_distance:
            return None, str(phash_obj), "duplicate_phash"

    seen_phashes.append(phash_obj)
    return rgb_img, str(phash_obj), None


def normalize_to_canvas_4_5(
    rgb_img: Image.Image,
    *,
    canvas_width: int = 800,
    canvas_height: int = 1000,
    pad_color: tuple[int, int, int] = (255, 255, 255),
) -> Image.Image:
    """Scale proportionally without cropping and pad evenly onto 4:5 white canvas."""
    fitted = ImageOps.contain(rgb_img, (canvas_width, canvas_height), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (canvas_width, canvas_height), pad_color)
    offset_x = (canvas_width - fitted.width) // 2
    offset_y = (canvas_height - fitted.height) // 2
    canvas.paste(fitted, (offset_x, offset_y))
    return canvas


def _load_bold_font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    candidates = [
        "C:/Windows/Fonts/arialbd.ttf",
        "C:/Windows/Fonts/segoeuib.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "DejaVuSans-Bold.ttf",
        "arialbd.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size=size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def create_fallback_text_logo(brand_text: str = "T-clothes") -> Image.Image:
    """Generate crisp transparent bold wordmark PNG via Pillow when assets/tclothes-logo.png is absent."""
    font = _load_bold_font(76)
    probe = Image.new("RGBA", (600, 180), (0, 0, 0, 0))
    draw = ImageDraw.Draw(probe)
    bbox = draw.textbbox((0, 0), brand_text, font=font)
    text_w = max(40, bbox[2] - bbox[0])
    text_h = max(20, bbox[3] - bbox[1])

    pad = 12
    canvas = Image.new("RGBA", (text_w + pad * 2, text_h + pad * 2), (0, 0, 0, 0))
    draw_canvas = ImageDraw.Draw(canvas)
    draw_canvas.text(
        (pad - bbox[0], pad - bbox[1]),
        brand_text,
        font=font,
        fill=(15, 118, 92, 255),
    )
    tight = canvas.getbbox()
    return canvas.crop(tight) if tight else canvas


class LogoWatermarker:
    """Adaptive contrast logo stamper supporting custom PNG assets or Pillow text fallback."""

    def __init__(
        self,
        *,
        logo_path: Path,
        white_logo_path: Path | None = None,
        width_ratio: float = 0.16,
        margin_ratio: float = 0.03,
        opacity: float = 0.85,
        dark_luminance_threshold: float = 130.0,
        fallback_text: str = "T-clothes",
    ):
        self.width_ratio = float(width_ratio)
        self.margin_ratio = float(margin_ratio)
        self.opacity = max(0.1, min(1.0, float(opacity)))
        self.dark_luminance_threshold = float(dark_luminance_threshold)
        self.used_fallback_logo = False

        if logo_path.exists():
            with Image.open(logo_path) as raw_logo:
                rgba = raw_logo.convert("RGBA")
                bbox = rgba.getbbox()
                self.base_logo = rgba.crop(bbox) if bbox else rgba
        else:
            self.used_fallback_logo = True
            self.base_logo = create_fallback_text_logo(fallback_text)

        self.white_logo: Image.Image | None = None
        if white_logo_path and white_logo_path.exists():
            with Image.open(white_logo_path) as raw_white:
                rgba_w = raw_white.convert("RGBA")
                bbox_w = rgba_w.getbbox()
                self.white_logo = rgba_w.crop(bbox_w) if bbox_w else rgba_w

    def _build_scaled_logo(self, canvas_width: int, *, variant: str) -> Image.Image:
        source = self.white_logo if (variant == "white" and self.white_logo is not None) else self.base_logo
        target_w = max(28, round(canvas_width * self.width_ratio))
        target_h = max(10, round(target_w * source.height / max(1, source.width)))
        resized = source.resize((target_w, target_h), Image.Resampling.LANCZOS)

        r, g, b, alpha = resized.split()
        if variant == "white" and self.white_logo is None:
            white = Image.new("L", resized.size, 255)
            r, g, b = white, white, white

        scaled_alpha = alpha.point(lambda val: int(round(val * self.opacity)))
        return Image.merge("RGBA", (r, g, b, scaled_alpha))

    def stamp(self, canvas_rgb: Image.Image, *, position: str = "bottom-right") -> tuple[Image.Image, str]:
        safe_pos = position if position in ("top-right", "bottom-right") else "bottom-right"
        cw, ch = canvas_rgb.size

        probe_logo = self._build_scaled_logo(cw, variant="default")
        lw, lh = probe_logo.size
        margin_x = max(8, round(cw * self.margin_ratio))
        margin_y = max(8, round(ch * self.margin_ratio))

        x = max(0, cw - lw - margin_x)
        y = margin_y if safe_pos == "top-right" else max(0, ch - lh - margin_y)

        patch = canvas_rgb.crop((x, y, min(cw, x + lw), min(ch, y + lh)))
        stat = ImageStat.Stat(patch)
        mr, mg, mb = stat.mean[:3]
        avg_luminance = 0.299 * mr + 0.587 * mg + 0.114 * mb

        variant = "white" if avg_luminance < self.dark_luminance_threshold else "default"
        final_logo = self._build_scaled_logo(cw, variant=variant) if variant == "white" else probe_logo

        base_rgba = canvas_rgb.convert("RGBA")
        overlay = Image.new("RGBA", base_rgba.size, (0, 0, 0, 0))
        overlay.paste(final_logo, (x, y), final_logo)
        merged = Image.alpha_composite(base_rgba, overlay).convert("RGB")
        return merged, variant


def generate_contact_sheets(
    products: list[dict[str, Any]],
    *,
    base_dir: Path,
    review_dir: Path,
    cols: int = 5,
    rows: int = 4,
) -> list[Path]:
    """Generate 5x4 visual inspection sheets with product IDs for detecting foreign shop watermarks."""
    review_dir.mkdir(parents=True, exist_ok=True)
    for old_sheet in review_dir.glob("contact_sheet_*.jpg"):
        old_sheet.unlink()

    if not products:
        return []

    cell_w = 240
    img_h = 300
    label_h = 44
    gap = 14
    sheet_cap = cols * rows

    font = _load_bold_font(13)
    small_font = _load_bold_font(11)
    sheets_written: list[Path] = []

    for sheet_idx, start in enumerate(range(0, len(products), sheet_cap), start=1):
        batch = products[start : start + sheet_cap]
        actual_rows = (len(batch) + cols - 1) // cols
        canvas_w = gap + cols * (cell_w + gap)
        canvas_h = gap + actual_rows * (img_h + label_h + gap)
        sheet = Image.new("RGB", (canvas_w, canvas_h), (242, 245, 244))
        draw = ImageDraw.Draw(sheet)

        for offset, item in enumerate(batch):
            r = offset // cols
            c = offset % cols
            x0 = gap + c * (cell_w + gap)
            y0 = gap + r * (img_h + label_h + gap)

            draw.rectangle([x0 - 1, y0 - 1, x0 + cell_w + 1, y0 + img_h + label_h + 1], outline=(207, 228, 218), fill=(255, 255, 255))
            draw.rectangle([x0, y0, x0 + cell_w, y0 + label_h], fill=(22, 53, 44))
            pid_text = str(item.get("id") or "no-id")[:28]
            name_text = str(item.get("name") or "")[:32]
            draw.text((x0 + 8, y0 + 5), pid_text, font=font, fill=(255, 255, 255))
            draw.text((x0 + 8, y0 + 24), name_text, font=small_font, fill=(164, 232, 177))

            img_rel = item.get("main_image")
            if img_rel:
                img_file = (base_dir / img_rel).resolve()
                if img_file.exists():
                    with Image.open(img_file) as tile_img:
                        fitted = ImageOps.contain(tile_img.convert("RGB"), (cell_w, img_h), Image.Resampling.LANCZOS)
                        tx = x0 + (cell_w - fitted.width) // 2
                        ty = y0 + label_h + (img_h - fitted.height) // 2
                        sheet.paste(fitted, (tx, ty))

        out_path = review_dir / f"contact_sheet_{sheet_idx}.jpg"
        sheet.save(out_path, format="JPEG", quality=88, optimize=True)
        sheets_written.append(out_path)

    return sheets_written
