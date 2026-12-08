"""Persistence, checkpoint/resume tracking, deduplication, JSON/CSV export, and image resizing."""

from __future__ import annotations

import csv
import io
import json
import logging
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from PIL import Image, ImageOps

from normalize import UNIFIED_CATEGORIES, strip_accents
from politeness import PoliteHttpClient, ShopBlockedError

logger = logging.getLogger("product_scraper.storage")

SCHEMA_COLUMNS: tuple[str, ...] = (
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
    "in_stock",
    "rating",
    "review_count",
    "source_shop",
    "source_url",
    "scraped_at",
)


def canonical_url_key(url: str) -> str:
    parsed = urlparse(str(url or "").strip())
    path = parsed.path.rstrip("/") or "/"
    query = f"?{parsed.query}" if parsed.query else ""
    return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}{path}{query}"


def canonical_name_shop_key(name: str, source_shop: str) -> tuple[str, str]:
    norm_name = " ".join(strip_accents(name).lower().split())
    return norm_name, str(source_shop or "").strip().lower()


def deduplicate_products(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Deduplicate strictly by source_url AND by (name, source_shop)."""
    seen_urls: set[str] = set()
    seen_name_shop: set[tuple[str, str]] = set()
    unique: list[dict[str, Any]] = []

    for item in records:
        url_key = canonical_url_key(item.get("source_url") or "")
        ns_key = canonical_name_shop_key(item.get("name") or "", item.get("source_shop") or "")
        if not url_key or not ns_key[0]:
            continue
        if url_key in seen_urls or ns_key in seen_name_shop:
            continue
        seen_urls.add(url_key)
        seen_name_shop.add(ns_key)
        unique.append(item)
    return unique


class ScraperStorage:
    """Manages incremental JSONL ledger, per-shop resume checkpoints, final JSON/CSV exports, and images."""

    def __init__(self, base_dir: Path, output_dir: str = "data", images_dir: str = "images", checkpoint_dir: str = "data/checkpoints"):
        self.base_dir = Path(base_dir)
        self.output_path = (self.base_dir / output_dir).resolve()
        self.images_path = (self.base_dir / images_dir).resolve()
        self.checkpoint_path = (self.base_dir / checkpoint_dir).resolve()
        self.raw_jsonl_path = self.output_path / "products_raw.jsonl"

        self.output_path.mkdir(parents=True, exist_ok=True)
        self.images_path.mkdir(parents=True, exist_ok=True)
        self.checkpoint_path.mkdir(parents=True, exist_ok=True)

    def load_checkpoint(self, shop_id: str, *, resume: bool = True) -> dict[str, Any]:
        ckpt_file = self.checkpoint_path / f"{shop_id}.json"
        if resume and ckpt_file.exists():
            try:
                return json.loads(ckpt_file.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                pass
        return {"shop_id": shop_id, "visited_urls": [], "pending_urls": [], "collected_count": 0, "status": "idle"}

    def save_checkpoint(self, shop_id: str, state: dict[str, Any]) -> None:
        ckpt_file = self.checkpoint_path / f"{shop_id}.json"
        ckpt_file.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")

    def reset_state(self, shop_id: str | None = None) -> None:
        if shop_id:
            target = self.checkpoint_path / f"{shop_id}.json"
            if target.exists():
                target.unlink()
            if self.raw_jsonl_path.exists():
                kept = [
                    line for line in self.raw_jsonl_path.read_text(encoding="utf-8").splitlines()
                    if line.strip() and json.loads(line).get("source_shop") != shop_id
                ]
                self.raw_jsonl_path.write_text("\n".join(kept) + ("\n" if kept else ""), encoding="utf-8")
        else:
            for file in self.checkpoint_path.glob("*.json"):
                file.unlink()
            if self.raw_jsonl_path.exists():
                self.raw_jsonl_path.unlink()

    def append_raw_product(self, record: dict[str, Any]) -> None:
        with self.raw_jsonl_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    def load_all_raw_products(self) -> list[dict[str, Any]]:
        if not self.raw_jsonl_path.exists():
            return []
        records: list[dict[str, Any]] = []
        for line in self.raw_jsonl_path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError:
                continue
        return deduplicate_products(records)

    def export_outputs(self, records: list[dict[str, Any]]) -> dict[str, Path]:
        deduped = deduplicate_products(records)
        products_json_path = self.output_path / "products.json"
        products_csv_path = self.output_path / "products.csv"
        categories_json_path = self.output_path / "categories.json"

        products_json_path.write_text(
            json.dumps(deduped, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        with products_csv_path.open("w", encoding="utf-8-sig", newline="") as csv_file:
            writer = csv.DictWriter(csv_file, fieldnames=list(SCHEMA_COLUMNS))
            writer.writeheader()
            for item in deduped:
                row = {}
                for col in SCHEMA_COLUMNS:
                    val = item.get(col)
                    if isinstance(val, list):
                        row[col] = " | ".join(str(x) for x in val)
                    else:
                        row[col] = val
                writer.writerow(row)

        # Aggregate categories summary
        name_by_slug = {c["slug"]: c["name"] for c in UNIFIED_CATEGORIES}
        cat_stats: dict[str, dict[str, Any]] = {
            c["slug"]: {
                "slug": c["slug"],
                "name": c["name"],
                "product_count": 0,
                "genders": set(),
                "subcategories": set(),
            }
            for c in UNIFIED_CATEGORIES
        }

        for item in deduped:
            slug = str(item.get("category") or "khac")
            entry = cat_stats.setdefault(
                slug,
                {
                    "slug": slug,
                    "name": name_by_slug.get(slug, slug),
                    "product_count": 0,
                    "genders": set(),
                    "subcategories": set(),
                },
            )
            entry["product_count"] += 1
            if item.get("gender"):
                entry["genders"].add(item["gender"])
            if item.get("subcategory"):
                entry["subcategories"].add(item["subcategory"])

        categories_payload = [
            {
                "slug": item["slug"],
                "name": item["name"],
                "product_count": item["product_count"],
                "genders": sorted(item["genders"]),
                "subcategories": sorted(item["subcategories"]),
            }
            for item in cat_stats.values()
        ]
        categories_json_path.write_text(
            json.dumps(categories_payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        return {
            "products_json": products_json_path,
            "products_csv": products_csv_path,
            "categories_json": categories_json_path,
        }

    def download_product_images(
        self,
        records: list[dict[str, Any]],
        http_client: PoliteHttpClient,
        *,
        max_size_px: int = 800,
        jpeg_quality: int = 85,
        max_images_per_product: int = 5,
    ) -> dict[str, int]:
        """Download product images politely into images/<shop>/<id>_<n>.jpg resized <= max_size_px."""
        downloaded = 0
        skipped_existing = 0
        failed = 0

        for item in records:
            shop_slug = strip_accents(item.get("source_shop") or "shop").lower().replace(" ", "-")
            prod_id = strip_accents(item.get("id") or "item").lower().replace(" ", "-")
            shop_dir = self.images_path / shop_slug
            shop_dir.mkdir(parents=True, exist_ok=True)

            urls = list(item.get("images") or [])[:max_images_per_product]
            for index, img_url in enumerate(urls, start=1):
                target_file = shop_dir / f"{prod_id}_{index}.jpg"
                if target_file.exists() and target_file.stat().st_size > 0:
                    skipped_existing += 1
                    continue

                try:
                    resp = http_client.get(img_url, accept="image/*", check_captcha=False)
                except ShopBlockedError as exc:
                    logger.error("Dừng tải ảnh từ host %s: %s", img_url, exc.reason)
                    failed += 1
                    break

                if not resp or resp.status_code != 200 or not resp.content:
                    failed += 1
                    continue

                try:
                    with Image.open(io.BytesIO(resp.content)) as img:
                        normalized_img = ImageOps.exif_transpose(img).convert("RGB")
                        normalized_img.thumbnail((max_size_px, max_size_px), Image.Resampling.LANCZOS)
                        normalized_img.save(target_file, format="JPEG", quality=jpeg_quality, optimize=True)
                    downloaded += 1
                except Exception as exc:
                    logger.warning("Không thể lưu ảnh %s: %s", img_url, exc)
                    failed += 1

        return {"downloaded": downloaded, "skipped_existing": skipped_existing, "failed": failed}
