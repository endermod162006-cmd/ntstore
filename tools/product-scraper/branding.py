"""Rebrand product titles, descriptions, slugs, and isolate original shop provenance."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

from normalize import slugify, strip_accents

BRAND_NAME = "T-clothes"
BRAND_SUFFIX = f" {BRAND_NAME}"
MAX_NAME_LENGTH = 70

EMOJI_PATTERN = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U00002600-\U000027BF"
    "\U0000FE00-\U0000FE0F"
    "\u200d"
    "]+",
    flags=re.UNICODE,
)

# Original SKU / catalog code patterns commonly found in Vietnamese fashion titles & descriptions
SKU_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"[\[\(]\s*(?:SKU|MSP|M[ÃA]\s*SP|CODE)?\s*[:#-]?\s*[A-Z0-9][A-Z0-9._-]{2,24}\s*[\]\)]", re.IGNORECASE),
    re.compile(r"\b(?:SKU|MSP|M[ÃA]\s*SP|M[ÃA]\s*H[ÀA]NG|CODE)\s*[:#-]?\s*[A-Z0-9][A-Z0-9._-]{1,28}\b", re.IGNORECASE),
    re.compile(r"\b[A-Z]{1,6}[_-]\d{2,6}(?:[_-][A-Z0-9]{1,8})*\b"),
    re.compile(r"\b[A-Z]{2,5}\d{3,6}[A-Z0-9]*\b"),
)

# Words never stripped automatically even if inferred from source_shop
SAFE_FASHION_WORDS = {
    "ao",
    "quan",
    "vay",
    "dam",
    "shop",
    "store",
    "fashion",
    "nam",
    "nu",
    "unisex",
    "thoi",
    "trang",
    "vietnam",
    "viet",
}


def strip_emojis_and_noise(text: str) -> str:
    cleaned = EMOJI_PATTERN.sub(" ", str(text or ""))
    cleaned = re.sub(r"[★☆✦✧●•♦◆▶►♥♡🔥✨💥⚡🎉🎁✅✔❌]+", " ", cleaned)
    cleaned = re.sub(r"\s*[|/\\]+\s*", " ", cleaned)
    cleaned = re.sub(r"\(\s*\)|\[\s*\]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" -_,.;:|/[]()")
    return cleaned


def collect_brand_terms(product: dict[str, Any], brand_blacklist: list[str] | None = None) -> list[str]:
    candidates: list[str] = list(brand_blacklist or [])

    raw_brand = str(product.get("brand") or "").strip()
    if raw_brand and strip_accents(raw_brand).lower() not in ("t-clothes", "tclothes"):
        candidates.append(raw_brand)

    source_shop = str(product.get("source_shop") or "").strip()
    if source_shop and not re.fullmatch(r"shop[-_\s]*\d+", source_shop.lower()):
        candidates.append(source_shop)
        candidates.append(source_shop.replace("-", " ").replace("_", " "))

    source_url = str(product.get("source_url") or "").strip()
    if source_url:
        netloc = urlparse(source_url).netloc.lower()
        host_stem = re.sub(r"^(?:www\.|shop\.)", "", netloc).split(".")[0]
        if host_stem and len(host_stem) >= 4 and not re.fullmatch(r"\d+", host_stem):
            candidates.append(host_stem)

    # Deduplicate longest first, ignore generic Vietnamese garment words
    seen: set[str] = set()
    filtered: list[str] = []
    for term in sorted(candidates, key=lambda x: len(str(x)), reverse=True):
        val = str(term or "").strip()
        ascii_val = strip_accents(val).lower()
        if len(ascii_val) < 3 or ascii_val in SAFE_FASHION_WORDS or ascii_val in ("t-clothes", "tclothes"):
            continue
        if ascii_val not in seen:
            seen.add(ascii_val)
            filtered.append(val)
    return filtered


def remove_brands_and_skus(text: str | None, brand_terms: list[str]) -> str:
    if not text:
        return ""
    result = str(text)

    # Remove existing T-clothes suffixes temporarily so --reprocess stays idempotent
    result = re.sub(r"(?:[-–—|]|\s)*\bt-clothes\b", " ", result, flags=re.IGNORECASE)

    for pattern in SKU_PATTERNS:
        result = pattern.sub(" ", result)

    # Strip blacklisted/original brand names carefully by word boundaries (both accented and unaccented comparison)
    for brand in brand_terms:
        raw_re = re.compile(rf"(?<!\w){re.escape(brand)}(?!\w)", re.IGNORECASE)
        result = raw_re.sub(" ", result)

        # Also catch accentless mention (e.g. 'yody' vs 'YODY') cleanly
        ascii_brand = strip_accents(brand)
        if ascii_brand and ascii_brand.lower() != brand.lower():
            ascii_re = re.compile(rf"(?<!\w){re.escape(ascii_brand)}(?!\w)", re.IGNORECASE)
            result = ascii_re.sub(" ", result)

    return strip_emojis_and_noise(result)


def normalize_title_case(text: str) -> str:
    words = [w for w in str(text or "").split() if w]
    formatted: list[str] = []
    for word in words:
        if re.fullmatch(r"[A-Z0-9]{2,4}", word) and word.upper() in {"UV", "2XL", "3XL", "XL", "XS", "POLO"}:
            formatted.append("Polo" if word.upper() == "POLO" else word.upper())
        elif word[0].isalpha():
            formatted.append(word[0].upper() + word[1:].lower())
        else:
            formatted.append(word)
    return " ".join(formatted)


def fit_with_middle_trim(body: str, extra_before_suffix: str = "", suffix: str = BRAND_SUFFIX, max_length: int = MAX_NAME_LENGTH) -> str:
    """
    Assemble `<body_part><extra_before_suffix> T-clothes` within `max_length` (70 chars)
    by trimming middle descriptive words while preserving leading nouns and trailing suffix.
    """
    tail_block = f"{extra_before_suffix}{suffix}"
    max_body = max(8, max_length - len(tail_block))
    body_clean = " ".join(body.split())
    if not body_clean:
        body_clean = "San Pham Thoi Trang"

    if len(body_clean) <= max_body:
        return f"{body_clean}{tail_block}"

    words = body_clean.split()
    if len(words) <= 2:
        trimmed = body_clean[:max_body].rstrip(" -,.")
        return f"{trimmed}{tail_block}"

    # Keep strong last word (often color/cut) + as many leading words as fit cleanly
    last_word = words[-1]
    remaining_for_head = max_body - len(last_word) - 1
    if remaining_for_head >= len(words[0]) + 4:
        head_words: list[str] = []
        used = 0
        for word in words[:-1]:
            needed = len(word) + (1 if head_words else 0)
            if used + needed <= remaining_for_head:
                head_words.append(word)
                used += needed
            else:
                break
        if head_words:
            return f"{' '.join(head_words)} {last_word}{tail_block}"

    # Fallback: take prefix words cleanly on word boundaries
    prefix_words: list[str] = []
    used = 0
    for word in words:
        needed = len(word) + (1 if prefix_words else 0)
        if used + needed <= max_body:
            prefix_words.append(word)
            used += needed
        else:
            break
    body_fitted = " ".join(prefix_words) if prefix_words else body_clean[:max_body].rstrip()
    return f"{body_fitted}{tail_block}"


class ProductBrander:
    """Rebrands product names, descriptions, and slugs uniquely to T-clothes."""

    def __init__(self, *, brand_blacklist: list[str] | None = None, max_name_length: int = MAX_NAME_LENGTH):
        self.brand_blacklist = list(brand_blacklist or [])
        self.max_name_length = int(max_name_length or MAX_NAME_LENGTH)
        self.used_names: set[str] = set()
        self.used_slugs: set[str] = set()

    def rebrand(self, product: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        original_name = str(product.get("original_name") or product.get("name") or "").strip()
        original_brand = product.get("original_brand") if "original_brand" in product else product.get("brand")
        source_shop = product.get("source_shop")
        source_url = product.get("source_url")
        original_images = list(product.get("original_images") or product.get("images") or [])

        brand_terms = collect_brand_terms(
            {
                "brand": original_brand,
                "source_shop": source_shop,
                "source_url": source_url,
            },
            self.brand_blacklist,
        )

        cleaned_body = remove_brands_and_skus(original_name, brand_terms)
        normalized_body = normalize_title_case(cleaned_body) or "Sản Phẩm Thời Trang"

        candidate_name = fit_with_middle_trim(normalized_body, max_length=self.max_name_length)
        name_key = strip_accents(candidate_name).lower()

        if name_key in self.used_names:
            colors = [normalize_title_case(strip_emojis_and_noise(c)) for c in (product.get("colors") or []) if c]
            resolved = None
            for color in colors:
                if color and strip_accents(color).lower() not in strip_accents(normalized_body).lower():
                    attempt = fit_with_middle_trim(
                        normalized_body,
                        extra_before_suffix=f" {color}",
                        max_length=self.max_name_length,
                    )
                    if strip_accents(attempt).lower() not in self.used_names:
                        resolved = attempt
                        break
            if resolved is None:
                counter = 2
                while True:
                    attempt = fit_with_middle_trim(
                        normalized_body,
                        extra_before_suffix=f" {counter}",
                        max_length=self.max_name_length,
                    )
                    if strip_accents(attempt).lower() not in self.used_names:
                        resolved = attempt
                        break
                    counter += 1
            candidate_name = resolved
            name_key = strip_accents(candidate_name).lower()

        self.used_names.add(name_key)

        base_slug = slugify(candidate_name, max_len=140) or "san-pham-t-clothes"
        candidate_slug = base_slug
        slug_counter = 2
        while candidate_slug in self.used_slugs:
            candidate_slug = f"{base_slug}-{slug_counter}"
            slug_counter += 1
        self.used_slugs.add(candidate_slug)

        cleaned_desc_raw = remove_brands_and_skus(product.get("description"), brand_terms)
        cleaned_description = cleaned_desc_raw if cleaned_desc_raw else None

        rebranded = {
            **product,
            "name": candidate_name,
            "slug": candidate_slug,
            "brand": BRAND_NAME,
            "description": cleaned_description,
        }
        # Strip provenance keys from display product object
        rebranded.pop("source_shop", None)
        rebranded.pop("source_url", None)
        rebranded.pop("original_name", None)
        rebranded.pop("original_brand", None)
        rebranded.pop("original_images", None)

        source_entry = {
            "id": product.get("id"),
            "new_name": candidate_name,
            "new_slug": candidate_slug,
            "original_name": original_name,
            "original_brand": original_brand,
            "source_shop": source_shop,
            "source_url": source_url,
            "original_images": original_images,
        }
        return rebranded, source_entry
