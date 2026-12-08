"""Step 2 CLI: download raw images, filter, resize 4:5, stamp T-clothes logo, rebrand products, and build review sheets."""

from __future__ import annotations

import argparse
import csv
import json
import logging
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import imagehash
import yaml
from PIL import Image
from tqdm import tqdm

from branding import ProductBrander
from image_pipeline import (
    LogoWatermarker,
    candidate_urls_for_product,
    download_raw_cache_batch,
    filter_and_hash_image,
    generate_contact_sheets,
    normalize_to_canvas_4_5,
    parse_hex_rgb,
)
from politeness import PoliteHttpClient

logger = logging.getLogger("product_scraper.step2")

DISPLAY_CSV_COLUMNS: tuple[str, ...] = (
    "id",
    "name",
    "slug",
    "brand",
    "category",
    "subcategory",
    "gender",
    "price",
    "original_price",
    "discount_percent",
    "currency",
    "description",
    "material",
    "colors",
    "sizes",
    "images",
    "main_image",
    "thumbnail",
    "in_stock",
    "rating",
    "review_count",
    "scraped_at",
)


def configure_logging(log_path: Path) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        handlers=[
            logging.StreamHandler(sys.stdout),
            logging.FileHandler(log_path, encoding="utf-8"),
        ],
    )


def compute_dir_size_bytes(directory: Path) -> int:
    if not directory.exists():
        return 0
    return sum(file.stat().st_size for file in directory.rglob("*") if file.is_file())


def format_bytes(num_bytes: int) -> str:
    if num_bytes < 1024 * 1024:
        return f"{max(1, round(num_bytes / 1024))} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def resolve_source_records(
    *,
    input_path: Path,
    source_snapshot_path: Path,
    source_map_path: Path,
    reprocess: bool,
) -> list[dict[str, Any]]:
    """
    Resolve untouched source product list so --reprocess always operates from original names/URLs & images_raw cache.
    """
    input_items: list[dict[str, Any]] = []
    if input_path.exists():
        loaded = json.loads(input_path.read_text(encoding="utf-8"))
        if isinstance(loaded, list):
            input_items = loaded

    has_raw_provenance = any(
        isinstance(item, dict)
        and (
            item.get("source_shop")
            or any(isinstance(u, str) and u.startswith(("http://", "https://")) for u in (item.get("images") or []))
        )
        for item in input_items
    )

    if has_raw_provenance and not reprocess:
        source_snapshot_path.write_text(json.dumps(input_items, ensure_ascii=False, indent=2), encoding="utf-8")
        return input_items

    if source_snapshot_path.exists():
        snap = json.loads(source_snapshot_path.read_text(encoding="utf-8"))
        if isinstance(snap, list) and snap:
            return snap

    if source_map_path.exists() and input_items:
        map_raw = json.loads(source_map_path.read_text(encoding="utf-8"))
        by_id = {entry.get("id"): entry for entry in (map_raw if isinstance(map_raw, list) else []) if isinstance(entry, dict)}
        reconstructed: list[dict[str, Any]] = []
        for item in input_items:
            prov = by_id.get(item.get("id"), {})
            reconstructed.append(
                {
                    **item,
                    "name": prov.get("original_name") or item.get("name"),
                    "brand": prov.get("original_brand"),
                    "source_shop": prov.get("source_shop") or "unknown-shop",
                    "source_url": prov.get("source_url") or "",
                    "images": prov.get("original_images") or item.get("images") or [],
                    "main_image": (prov.get("original_images") or [None])[0] or item.get("main_image"),
                }
            )
        return reconstructed

    if input_items:
        return input_items
    raise FileNotFoundError(f"Khong tim thay du lieu dau vao tai {input_path} hoac {source_snapshot_path}.")


def to_posix_rel(path: Path, base_dir: Path) -> str:
    return path.relative_to(base_dir).as_posix()


def run_step2(
    *,
    base_dir: Path,
    config: dict[str, Any],
    input_path: Path,
    shop_filter: str = "all",
    limit: int | None = None,
    logo_position_override: str | None = None,
    export_webp: bool = False,
    reprocess: bool = False,
    http_client: PoliteHttpClient | None = None,
) -> dict[str, Any]:
    project_cfg = config.get("project") or {}
    politeness_cfg = config.get("politeness") or {}
    filter_cfg = config.get("image_filter") or {}
    output_cfg = config.get("image_output") or {}
    logo_cfg = config.get("logo") or {}
    branding_cfg = config.get("branding") or {}

    data_dir = (base_dir / str(project_cfg.get("output_dir") or "data")).resolve()
    images_root_dir = (base_dir / str(project_cfg.get("images_dir") or "images")).resolve()
    images_raw_dir = (base_dir / str(project_cfg.get("images_raw_dir") or "images_raw")).resolve()
    images_out_dir = (base_dir / str(project_cfg.get("images_processed_dir") or "images/tclothes")).resolve()
    thumbs_out_dir = images_out_dir / "thumbs"
    review_dir = (base_dir / str(project_cfg.get("review_dir") or "review")).resolve()

    data_dir.mkdir(parents=True, exist_ok=True)
    images_raw_dir.mkdir(parents=True, exist_ok=True)
    images_out_dir.mkdir(parents=True, exist_ok=True)
    thumbs_out_dir.mkdir(parents=True, exist_ok=True)
    review_dir.mkdir(parents=True, exist_ok=True)

    source_snapshot_path = data_dir / "products_source.json"
    source_map_path = data_dir / "source_map.json"
    products_json_path = data_dir / "products.json"
    products_csv_path = data_dir / "products.csv"
    removed_path = data_dir / "removed_products.json"
    manifest_path = data_dir / "images_manifest.json"

    source_records = resolve_source_records(
        input_path=input_path,
        source_snapshot_path=source_snapshot_path,
        source_map_path=source_map_path,
        reprocess=reprocess,
    )

    if shop_filter and shop_filter != "all":
        selected_records = [r for r in source_records if str(r.get("source_shop") or "") == shop_filter]
    else:
        selected_records = list(source_records)

    if limit is not None and limit > 0:
        selected_records = selected_records[:limit]

    logo_path = (base_dir / str(logo_cfg.get("path") or "assets/tclothes-logo.png")).resolve()
    white_logo_raw = logo_cfg.get("white_path")
    white_logo_path = (base_dir / str(white_logo_raw)).resolve() if white_logo_raw else None
    logo_position = str(logo_position_override or logo_cfg.get("position") or "bottom-right").strip().lower()
    if logo_position not in ("top-right", "bottom-right"):
        logo_position = "bottom-right"

    watermarker = LogoWatermarker(
        logo_path=logo_path,
        white_logo_path=white_logo_path,
        width_ratio=float(logo_cfg.get("width_ratio", 0.16)),
        margin_ratio=float(logo_cfg.get("margin_ratio", 0.03)),
        opacity=float(logo_cfg.get("opacity", 0.85)),
        dark_luminance_threshold=float(logo_cfg.get("dark_luminance_threshold", 130)),
        fallback_text=str(branding_cfg.get("brand_name") or "T-clothes"),
    )
    if watermarker.used_fallback_logo:
        logger.warning(
            "Khong tim thay %s — da tu tao logo chu tam 'T-clothes' bang Pillow (chu dam, nen trong suot).",
            logo_path,
        )

    client = http_client or PoliteHttpClient(politeness_cfg)
    download_res = download_raw_cache_batch(
        products=selected_records,
        images_raw_dir=images_raw_dir,
        http_client=client,
        filter_cfg=filter_cfg,
        max_workers=min(2, max(1, int(politeness_cfg.get("max_concurrency", 2)))),
    )

    raw_files: dict[tuple[str, str], Path] = download_res["raw_files"]
    pre_filtered: dict[str, list[dict[str, str]]] = download_res["pre_filtered"]
    dl_stats = download_res["stats"]
    blocked_shops = download_res["blocked_shops"]

    # Clean stale processed outputs before generating clean synchronized output batch
    if reprocess:
        for old_file in images_out_dir.glob("*.jpg"):
            old_file.unlink()
        for old_file in images_out_dir.glob("*.webp"):
            old_file.unlink()
        for old_thumb in thumbs_out_dir.glob("*.jpg"):
            old_thumb.unlink()

    canvas_w = int(output_cfg.get("canvas_width", 800))
    canvas_h = int(output_cfg.get("canvas_height", 1000))
    thumb_w = int(output_cfg.get("thumb_width", 300))
    thumb_h = int(output_cfg.get("thumb_height", 375))
    pad_rgb = parse_hex_rgb(str(output_cfg.get("pad_color", "#FFFFFF")))
    jpeg_quality = int(output_cfg.get("jpeg_quality", 85))
    webp_quality = int(output_cfg.get("webp_quality", 82))

    min_short_side = int(filter_cfg.get("min_short_side_px", 400))
    min_aspect = float(filter_cfg.get("min_aspect_ratio", 0.4))
    max_aspect = float(filter_cfg.get("max_aspect_ratio", 2.0))
    phash_max_distance = int(filter_cfg.get("phash_max_distance", 4))
    max_per_product = int(filter_cfg.get("max_images_per_product", 5))

    brander = ProductBrander(
        brand_blacklist=list(branding_cfg.get("brand_blacklist") or []),
        max_name_length=int(branding_cfg.get("max_name_length", 70)),
    )

    seen_phashes: list[imagehash.ImageHash] = []
    filter_reason_counts: Counter[str] = Counter()
    kept_products: list[dict[str, Any]] = []
    removed_products: list[dict[str, Any]] = []
    source_map_entries: list[dict[str, Any]] = []
    manifest_entries: list[dict[str, Any]] = []

    for product in tqdm(selected_records, desc="Xu ly anh & thuong hieu T-clothes", unit="sp"):
        pid = str(product.get("id") or "")
        rejected_notes: list[dict[str, str]] = list(pre_filtered.get(pid, []))
        for note in rejected_notes:
            filter_reason_counts[note["reason"]] += 1

        urls = candidate_urls_for_product(product, max_images=max_per_product)
        valid_frames: list[dict[str, Any]] = []

        for url in urls:
            raw_path = raw_files.get((pid, url))
            if raw_path is None:
                continue
            rgb_img, phash_str, reject_reason = filter_and_hash_image(
                raw_path,
                min_short_side=min_short_side,
                min_aspect=min_aspect,
                max_aspect=max_aspect,
                seen_phashes=seen_phashes,
                phash_max_distance=phash_max_distance,
            )
            if reject_reason or rgb_img is None:
                reason_code = reject_reason or "invalid_image"
                filter_reason_counts[reason_code] += 1
                rejected_notes.append({"url": url, "reason": reason_code})
                continue

            valid_frames.append(
                {
                    "url": url,
                    "raw_path": raw_path,
                    "rgb_img": rgb_img,
                    "phash": phash_str,
                }
            )

        if not valid_frames:
            removed_products.append(
                {
                    "id": pid,
                    "original_name": product.get("name"),
                    "source_shop": product.get("source_shop"),
                    "source_url": product.get("source_url"),
                    "reason": "Khong con anh hop le sau buoc tai va loc",
                    "filtered_images": rejected_notes,
                }
            )
            continue

        rebranded_product, source_entry = brander.rebrand(product)
        new_slug = rebranded_product["slug"]

        out_images: list[str] = []
        out_thumbs: list[str] = []
        out_webps: list[str] = []

        for idx, frame in enumerate(valid_frames, start=1):
            base_canvas = normalize_to_canvas_4_5(
                frame["rgb_img"],
                canvas_width=canvas_w,
                canvas_height=canvas_h,
                pad_color=pad_rgb,
            )
            thumb_base = base_canvas.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)

            stamped_full, logo_variant = watermarker.stamp(base_canvas, position=logo_position)
            stamped_thumb, _ = watermarker.stamp(thumb_base, position=logo_position)

            jpg_file = images_out_dir / f"{new_slug}_{idx}.jpg"
            thumb_file = thumbs_out_dir / f"{new_slug}_{idx}.jpg"
            stamped_full.save(jpg_file, format="JPEG", quality=jpeg_quality, optimize=True)
            stamped_thumb.save(thumb_file, format="JPEG", quality=jpeg_quality, optimize=True)

            rel_full = to_posix_rel(jpg_file, base_dir)
            rel_thumb = to_posix_rel(thumb_file, base_dir)
            out_images.append(rel_full)
            out_thumbs.append(rel_thumb)

            rel_webp: str | None = None
            if export_webp:
                webp_file = images_out_dir / f"{new_slug}_{idx}.webp"
                stamped_full.save(webp_file, format="WEBP", quality=webp_quality, method=4)
                rel_webp = to_posix_rel(webp_file, base_dir)
                out_webps.append(rel_webp)

            manifest_entries.append(
                {
                    "product_id": pid,
                    "raw_path": to_posix_rel(frame["raw_path"], base_dir),
                    "output_path": rel_full,
                    "thumb_path": rel_thumb,
                    "webp_path": rel_webp,
                    "source_url": frame["url"],
                    "width": canvas_w,
                    "height": canvas_h,
                    "thumb_width": thumb_w,
                    "thumb_height": thumb_h,
                    "phash": frame["phash"],
                    "watermarked": True,
                    "logo_position": logo_position,
                    "logo_variant": logo_variant,
                    "used_fallback_logo": watermarker.used_fallback_logo,
                    "is_main": idx == 1,
                }
            )

        rebranded_product["images"] = out_images
        rebranded_product["main_image"] = out_images[0]
        rebranded_product["thumbnail"] = out_thumbs[0]
        if export_webp:
            rebranded_product["webp_images"] = out_webps

        kept_products.append(rebranded_product)
        source_map_entries.append(source_entry)

    # Export clean files
    products_json_path.write_text(json.dumps(kept_products, ensure_ascii=False, indent=2), encoding="utf-8")
    source_map_path.write_text(json.dumps(source_map_entries, ensure_ascii=False, indent=2), encoding="utf-8")
    removed_path.write_text(json.dumps(removed_products, ensure_ascii=False, indent=2), encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest_entries, ensure_ascii=False, indent=2), encoding="utf-8")

    with products_csv_path.open("w", encoding="utf-8-sig", newline="") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=list(DISPLAY_CSV_COLUMNS))
        writer.writeheader()
        for item in kept_products:
            row = {}
            for col in DISPLAY_CSV_COLUMNS:
                val = item.get(col)
                if isinstance(val, list):
                    row[col] = " | ".join(str(x) for x in val)
                else:
                    row[col] = val
            writer.writerow(row)

    sheets = generate_contact_sheets(kept_products, base_dir=base_dir, review_dir=review_dir)
    images_disk_bytes = compute_dir_size_bytes(images_root_dir)

    return {
        "kept_count": len(kept_products),
        "removed_count": len(removed_products),
        "manifest_count": len(manifest_entries),
        "download_stats": dl_stats,
        "filter_reasons": dict(filter_reason_counts),
        "blocked_shops": blocked_shops,
        "images_disk_bytes": images_disk_bytes,
        "contact_sheets": [to_posix_rel(s, base_dir) for s in sheets],
        "used_fallback_logo": watermarker.used_fallback_logo,
    }


def format_step2_report(summary: dict[str, Any]) -> str:
    dl = summary["download_stats"]
    lines = [
        "",
        "================ BAO CAO XU LY ANH & THUONG HIEU T-CLOTHES ================",
        f"San pham giu lai:          {summary['kept_count']}",
        f"San pham bi loai:          {summary['removed_count']} (xem data/removed_products.json)",
        f"Tong anh da chuan hoa:     {summary['manifest_count']}",
        f"Anh tai moi / tu cache:    {dl['downloaded']} moi / {dl['cached']} cache / {dl['download_failed']} loi tai",
        f"Dung luong thu muc images/: {format_bytes(summary['images_disk_bytes'])}",
        f"Logo tam Pillow fallback:  {'Co (thieu assets/tclothes-logo.png)' if summary['used_fallback_logo'] else 'Khong (dung assets/tclothes-logo.png)'}",
        "",
        "--- Thong ke anh bi loc theo ly do ---",
    ]
    if summary["filter_reasons"]:
        for reason, cnt in sorted(summary["filter_reasons"].items(), key=lambda x: (-x[1], x[0])):
            lines.append(f"  - {reason}: {cnt}")
    else:
        lines.append("  (khong co anh nao bi loc)")

    if summary["blocked_shops"]:
        lines.append("")
        lines.append("--- Shop bi chan khi tai anh (da dung) ---")
        for sid, reason in summary["blocked_shops"].items():
            lines.append(f"  - {sid}: {reason}")

    if summary["contact_sheets"]:
        lines.append("")
        lines.append("--- Contact sheets de duyet tay ---")
        for sheet in summary["contact_sheets"]:
            lines.append(f"  - {sheet}")

    lines.append("==========================================================================")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Tai anh, loc, chuan hoa 4:5, gan logo va doi ten sang T-clothes.")
    parser.add_argument("--config", default="config.yaml", help="Duong dan file config.yaml")
    parser.add_argument("--input", default="data/products.json", help="Duong dan file products.json tu Buoc 1")
    parser.add_argument("--shop", default="all", help="Loc theo source_shop (VD: shop-1) hoac 'all'")
    parser.add_argument("--limit", type=int, default=None, help="Gioi han so san pham chay thu (VD: 20)")
    parser.add_argument("--position", choices=("top-right", "bottom-right"), default=None, help="Vi tri gan logo T-clothes")
    parser.add_argument("--webp", action="store_true", help="Xuat them anh dinh dang .webp")
    parser.add_argument("--reprocess", action="store_true", help="Xu ly lai tu cache images_raw va products_source.json")
    args = parser.parse_args(argv)

    base_dir = Path(__file__).resolve().parent
    config_path = (base_dir / args.config).resolve() if not Path(args.config).is_absolute() else Path(args.config)
    config = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
    project_cfg = config.get("project") or {}
    data_dir = (base_dir / str(project_cfg.get("output_dir") or "data")).resolve()
    configure_logging(data_dir / "process_images.log")

    input_path = (base_dir / args.input).resolve() if not Path(args.input).is_absolute() else Path(args.input)

    summary = run_step2(
        base_dir=base_dir,
        config=config,
        input_path=input_path,
        shop_filter=args.shop,
        limit=args.limit,
        logo_position_override=args.position,
        export_webp=args.webp,
        reprocess=args.reprocess,
    )
    print(format_step2_report(summary))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
