"""Normalization helpers converting heterogeneous shop payloads into one unified schema."""

from __future__ import annotations

import hashlib
import html
import re
import unicodedata
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urljoin

UNIFIED_CATEGORIES: tuple[dict[str, str], ...] = (
    {"slug": "ao-thun", "name": "Áo thun"},
    {"slug": "ao-so-mi", "name": "Áo sơ mi"},
    {"slug": "ao-khoac", "name": "Áo khoác"},
    {"slug": "quan-jean", "name": "Quần jean"},
    {"slug": "quan-short", "name": "Quần short"},
    {"slug": "quan-dai", "name": "Quần dài & Kaki"},
    {"slug": "vay-dam", "name": "Váy / Đầm"},
    {"slug": "do-bo-ngu", "name": "Đồ bộ & Đồ ngủ"},
    {"slug": "phu-kien", "name": "Phụ kiện"},
    {"slug": "khac", "name": "Khác"},
)

CATEGORY_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("ao-thun", ("ao thun", "t-shirt", "tshirt", "polo", "tank top", "ao phong", "baby tee", "croptop")),
    ("ao-so-mi", ("ao so mi", "so mi", "somi", "blouse", "shirt")),
    ("ao-khoac", ("ao khoac", "jacket", "hoodie", "blazer", "cardigan", "bomber", "coat", "parka", "sweater", "ao len", "ao gio")),
    ("quan-jean", ("quan jean", "jeans", "denim", "jean")),
    ("quan-short", ("quan short", "shorts", "quan dui", "quan ngan")),
    ("quan-dai", ("quan tay", "quan au", "quan kaki", "quan dai", "trouser", "chino", "jogger", "culottes", "legging", "quan ong rong", "quan suong")),
    ("vay-dam", ("chan vay", "vay", "dam", "dress", "skirt", "maxi", "jumpsuit")),
    ("do-bo-ngu", ("do bo", "do ngu", "pijama", "pyjama", "homewear", "set bo", "do mac nha")),
    ("phu-kien", ("phu kien", "tui xach", "ba lo", "balo", "non", "mu luoi trai", "that lung", "day nit", "khan choang", "vo", "tat", "bag", "belt", "cap", "hat")),
)

MATERIAL_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(\d{1,3}%\s*(?:cotton|polyester|linen|spandex|modal|bamboo|rayon|viscose|nylon|wool|silk)(?:\s*,\s*\d{1,3}%\s*[a-zA-Z]+)*)", re.IGNORECASE),
    re.compile(r"\b(cotton(?:\s*\d{2,3}%)?|thun lanh|thun ca sau|cotton compact|linen|kaki|denim|kate|tuyt si|voan|lua|nhung tam|ni ngoai|ni bong|len long cuu|bamboo|modal)\b", re.IGNORECASE),
)


def strip_accents(value: Any) -> str:
    text = str(value or "").replace("đ", "d").replace("Đ", "D")
    normalized = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")


def slugify(value: Any, max_len: int = 120) -> str:
    ascii_text = strip_accents(value).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    return slug[:max_len].strip("-")


def clean_text(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value)
    if "<" in text and ">" in text:
        text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text or None


def parse_price_int(value: Any) -> int | None:
    """Parse Vietnamese and Shopify prices like '299.000đ', '299000.00', or 299000 into int."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        if value <= 0 or value != value:  # NaN guard
            return None
        return int(round(value))

    raw = str(value).strip().lower()
    if not raw:
        return None

    # Remove currency labels and whitespace
    cleaned = re.sub(r"(vnđ|vnd|đ|₫|d|\s)+", "", raw)
    # Keep first numeric token if strings like "299.000 - 350.000" appear
    match = re.search(r"\d[\d.,]*", cleaned)
    if not match:
        return None
    token = match.group(0).strip(".,")
    if not token:
        return None

    # Exact fractional formats like "299000.00" or "299,000.00" (ending with .XX or .X)
    if re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d{1,2})?", token):
        numeric = float(token.replace(",", ""))
        return int(round(numeric)) if numeric > 0 else None

    if re.fullmatch(r"\d{4,}\.\d{1,2}", token):
        numeric = float(token)
        return int(round(numeric)) if numeric > 0 else None

    # Vietnamese dot thousands: "299.000" or "1.250.000"
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", token):
        digits = int(token.replace(".", ""))
        return digits if digits > 0 else None

    # Vietnamese comma decimals or thousands: "299,000"
    if re.fullmatch(r"\d{1,3}(,\d{3})+", token):
        digits = int(token.replace(",", ""))
        return digits if digits > 0 else None

    digits_only = re.sub(r"[^\d]", "", token)
    if not digits_only:
        return None
    parsed = int(digits_only)
    return parsed if parsed > 0 else None


def infer_gender(
    *,
    explicit_gender: str | None = None,
    breadcrumbs: list[str] | None = None,
    collection_name: str | None = None,
    title: str | None = None,
    tags: list[str] | None = None,
    source_url: str | None = None,
) -> str | None:
    if explicit_gender:
        norm = strip_accents(explicit_gender).lower().strip()
        if norm in ("nam", "men", "man", "male"):
            return "nam"
        if norm in ("nu", "women", "woman", "female", "ladies"):
            return "nữ"
        if norm == "unisex":
            return "unisex"

    tokens = " | ".join(
        strip_accents(part).lower()
        for part in [
            collection_name or "",
            " ".join(breadcrumbs or []),
            " ".join(tags or []),
            title or "",
            source_url or "",
        ]
        if part
    )

    if re.search(r"\b(unisex|nam nu|cap doi)\b", tokens):
        return "unisex"

    has_women = bool(re.search(r"\b(thoi trang nu|do nu|phu nu|women|woman|ladies|nu|chan vay|vay|dam)\b", tokens))
    has_men = bool(re.search(r"\b(thoi trang nam|do nam|men|man|gentleman|nam)\b", tokens))

    if has_women and has_men:
        return "unisex"
    if has_women:
        return "nữ"
    if has_men:
        return "nam"
    return None


def infer_category(
    *,
    explicit_category: str | None = None,
    breadcrumbs: list[str] | None = None,
    collection_name: str | None = None,
    product_type: str | None = None,
    title: str | None = None,
    tags: list[str] | None = None,
) -> tuple[str, str | None]:
    valid_slugs = {item["slug"] for item in UNIFIED_CATEGORIES}
    if explicit_category and explicit_category in valid_slugs and explicit_category != "khac":
        sub = clean_text(product_type) or (clean_text(breadcrumbs[-1]) if breadcrumbs else None)
        return explicit_category, sub

    search_sources = [
        product_type or "",
        collection_name or "",
        " ".join(breadcrumbs or []),
        " ".join(tags or []),
        title or "",
    ]
    haystack = strip_accents(" | ".join(part for part in search_sources if part)).lower()

    for cat_slug, keywords in CATEGORY_RULES:
        for keyword in keywords:
            if keyword in haystack:
                sub = clean_text(product_type) or (clean_text(breadcrumbs[-1]) if breadcrumbs else None)
                return cat_slug, sub

    sub = clean_text(product_type) or (clean_text(breadcrumbs[-1]) if breadcrumbs else None)
    return "khac", sub


def extract_material(explicit_material: str | None, description: str | None, tags: list[str] | None = None) -> str | None:
    if explicit_material:
        cleaned = clean_text(explicit_material)
        if cleaned:
            return cleaned[:120]

    combined = " ".join(part for part in [description or "", " ".join(tags or [])] if part)
    if not combined:
        return None
    ascii_combined = strip_accents(combined)
    for pattern in MATERIAL_PATTERNS:
        match = pattern.search(ascii_combined)
        if match:
            return match.group(1).strip().capitalize()[:120]
    return None


def deduplicate_str_list(items: list[Any] | None, *, title_case: bool = False) -> list[str]:
    seen: set[str] = set()
    output: list[str] = []
    for item in items or []:
        text = clean_text(item)
        if not text:
            continue
        key = strip_accents(text).lower()
        if key in seen:
            continue
        seen.add(key)
        output.append(text.title() if title_case and len(text) <= 24 else text)
    return output


def normalize_image_urls(urls: list[Any] | None, base_url: str) -> list[str]:
    seen: set[str] = set()
    output: list[str] = []
    for raw in urls or []:
        url = str(raw or "").strip()
        if not url or url.startswith("data:"):
            continue
        if url.startswith("//"):
            url = f"https:{url}"
        elif not re.match(r"^https?://", url, re.IGNORECASE):
            url = urljoin(base_url, url)
        if url not in seen:
            seen.add(url)
            output.append(url)
    return output


def make_product_id(source_shop: str, external_id: Any, source_url: str, name: str) -> str:
    shop_part = slugify(source_shop, max_len=24) or "shop"
    if external_id is not None and str(external_id).strip():
        ext_slug = slugify(str(external_id), max_len=40)
        if ext_slug:
            return f"{shop_part}-{ext_slug}"
    digest = hashlib.sha1(f"{source_shop}|{source_url}|{name}".encode("utf-8")).hexdigest()[:12]
    return f"{shop_part}-{digest}"


def normalize_product(raw: dict[str, Any], shop_config: dict[str, Any]) -> dict[str, Any] | None:
    """Convert raw extracted product metadata into the canonical 23-field output record."""
    source_shop = str(shop_config.get("id") or raw.get("source_shop") or "unknown-shop").strip()
    base_url = str(shop_config.get("base_url") or raw.get("base_url") or "")
    name = clean_text(raw.get("name"))
    source_url = str(raw.get("source_url") or "").strip()
    if source_url and base_url and not re.match(r"^https?://", source_url, re.IGNORECASE):
        source_url = urljoin(base_url, source_url)

    if not name or not source_url:
        return None

    slug = slugify(raw.get("slug") or name, max_len=140) or slugify(name, max_len=140)
    price = parse_price_int(raw.get("price"))
    original_price = parse_price_int(raw.get("original_price"))

    if original_price is not None and (price is None or original_price <= price):
        original_price = None

    discount_percent: int | None = None
    if price and original_price and original_price > price:
        pct = round(((original_price - price) / original_price) * 100)
        discount_percent = pct if pct > 0 else None

    breadcrumbs = [clean_text(b) for b in (raw.get("breadcrumbs") or [])]
    breadcrumbs = [b for b in breadcrumbs if b]
    tags = [clean_text(t) for t in (raw.get("tags") or [])]
    tags = [t for t in tags if t]

    category, subcategory = infer_category(
        explicit_category=raw.get("category"),
        breadcrumbs=breadcrumbs,
        collection_name=raw.get("collection_name"),
        product_type=raw.get("product_type"),
        title=name,
        tags=tags,
    )

    gender = infer_gender(
        explicit_gender=raw.get("gender"),
        breadcrumbs=breadcrumbs,
        collection_name=raw.get("collection_name"),
        title=name,
        tags=tags,
        source_url=source_url,
    )

    description = clean_text(raw.get("description"))
    material = extract_material(raw.get("material"), description, tags)

    images = normalize_image_urls(raw.get("images"), base_url or source_url)
    main_image = raw.get("main_image")
    if main_image:
        main_norm = normalize_image_urls([main_image], base_url or source_url)
        main_image = main_norm[0] if main_norm else (images[0] if images else None)
    else:
        main_image = images[0] if images else None

    if main_image and main_image not in images:
        images.insert(0, main_image)

    brand = clean_text(raw.get("brand")) or clean_text(shop_config.get("brand_default"))

    in_stock_raw = raw.get("in_stock")
    in_stock: bool | None = in_stock_raw if isinstance(in_stock_raw, bool) else None

    rating_raw = raw.get("rating")
    rating: float | None = None
    if rating_raw is not None and not isinstance(rating_raw, bool):
        try:
            r_val = round(float(rating_raw), 2)
            if 0 < r_val <= 5.0:
                rating = r_val
        except (TypeError, ValueError):
            rating = None

    review_count_raw = raw.get("review_count")
    review_count: int | None = None
    if review_count_raw is not None and not isinstance(review_count_raw, bool):
        try:
            rc_val = int(review_count_raw)
            if rc_val >= 0:
                review_count = rc_val
        except (TypeError, ValueError):
            review_count = None

    currency = clean_text(raw.get("currency")) or clean_text(shop_config.get("currency")) or "VND"
    currency = currency.upper()
    if currency in ("VNĐ", "Đ", "D"):
        currency = "VND"

    scraped_at = raw.get("scraped_at") or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    return {
        "id": make_product_id(source_shop, raw.get("external_id"), source_url, name),
        "name": name,
        "slug": slug,
        "brand": brand,
        "category": category,
        "subcategory": subcategory,
        "gender": gender,
        "price": price,
        "original_price": original_price,
        "discount_percent": discount_percent,
        "currency": currency,
        "description": description,
        "material": material,
        "colors": deduplicate_str_list(raw.get("colors"), title_case=True),
        "sizes": deduplicate_str_list(raw.get("sizes")),
        "images": images,
        "main_image": main_image,
        "in_stock": in_stock,
        "rating": rating,
        "review_count": review_count,
        "source_shop": source_shop,
        "source_url": source_url,
        "scraped_at": scraped_at,
    }
