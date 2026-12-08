"""Validation script checking schema completeness, prices, duplicates, and optional live image URLs."""

from __future__ import annotations

import argparse
import json
import sys
import time
import random
from pathlib import Path
from typing import Any

import requests

from storage import canonical_name_shop_key, canonical_url_key

REQUIRED_FIELDS: tuple[str, ...] = (
    "id",
    "name",
    "slug",
    "category",
    "currency",
    "source_shop",
    "source_url",
    "scraped_at",
)


def check_image_url_alive(session: requests.Session, url: str, timeout: int = 10) -> tuple[bool, str]:
    try:
        resp = session.head(url, allow_redirects=True, timeout=timeout)
        if resp.status_code in (405, 501):
            resp = session.get(url, stream=True, timeout=timeout)
            resp.close()
        if resp.status_code >= 400:
            return False, f"HTTP {resp.status_code}"
        ctype = str(resp.headers.get("Content-Type") or "").lower()
        if ctype and not ctype.startswith("image/"):
            return False, f"Content-Type không phải ảnh ({ctype})"
        return True, "ok"
    except requests.RequestException as exc:
        return False, str(exc)


def validate_products(
    products: list[dict[str, Any]],
    *,
    check_images: bool = False,
    max_image_checks: int = 100,
    user_agent: str = "TClothesDemoValidator/1.0",
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []

    seen_ids: set[str] = set()
    seen_urls: set[str] = set()
    seen_name_shop: set[tuple[str, str]] = set()
    image_urls_to_check: list[tuple[str, str]] = []

    missing_price_count = 0
    invalid_price_count = 0
    missing_image_count = 0

    for idx, item in enumerate(products):
        if not isinstance(item, dict):
            errors.append(f"Ban ghi #{idx}: khong phai object JSON.")
            continue

        pid = item.get("id") or f"row-{idx}"
        for field in REQUIRED_FIELDS:
            val = item.get(field)
            if val is None or (isinstance(val, str) and not val.strip()):
                errors.append(f"[{pid}] Thieu truong bat buoc: {field}")

        # Duplicate checks
        if item.get("id"):
            if item["id"] in seen_ids:
                errors.append(f"[{pid}] Trung id san pham.")
            seen_ids.add(item["id"])

        url_key = canonical_url_key(item.get("source_url") or "")
        if url_key:
            if url_key in seen_urls:
                errors.append(f"[{pid}] Trung source_url: {item.get('source_url')}")
            seen_urls.add(url_key)

        ns_key = canonical_name_shop_key(item.get("name") or "", item.get("source_shop") or "")
        if ns_key[0]:
            if ns_key in seen_name_shop:
                errors.append(f"[{pid}] Trung cap (name + source_shop): {item.get('name')}")
            seen_name_shop.add(ns_key)

        # Price checks
        price = item.get("price")
        if price is None:
            missing_price_count += 1
            warnings.append(f"[{pid}] Thieu gia ban (price = null).")
        elif isinstance(price, bool) or not isinstance(price, int) or price <= 0:
            invalid_price_count += 1
            errors.append(f"[{pid}] Gia khong hop le (phai la so nguyen > 0): {price!r}")

        orig_price = item.get("original_price")
        if orig_price is not None:
            if isinstance(orig_price, bool) or not isinstance(orig_price, int) or orig_price <= 0:
                errors.append(f"[{pid}] original_price khong hop le: {orig_price!r}")
            elif isinstance(price, int) and orig_price <= price:
                errors.append(f"[{pid}] original_price ({orig_price}) phai lon hon price ({price}).")

        # Image checks
        main_image = item.get("main_image")
        images = item.get("images")
        if not main_image or not isinstance(images, list) or len(images) == 0:
            missing_image_count += 1
            warnings.append(f"[{pid}] Thieu anh (main_image/images rong).")
        elif check_images and len(image_urls_to_check) < max_image_checks:
            image_urls_to_check.append((str(pid), str(main_image)))

    dead_images: list[dict[str, str]] = []
    if check_images and image_urls_to_check:
        session = requests.Session()
        session.headers.update({"User-Agent": user_agent})
        for idx, (pid, img_url) in enumerate(image_urls_to_check):
            if idx > 0:
                time.sleep(random.uniform(0.5, 1.2))
            alive, detail = check_image_url_alive(session, img_url)
            if not alive:
                dead_images.append({"id": pid, "url": img_url, "reason": detail})
                errors.append(f"[{pid}] Anh chet ({detail}): {img_url}")

    return {
        "total": len(products),
        "errors": errors,
        "warnings": warnings,
        "missing_price_count": missing_price_count,
        "invalid_price_count": invalid_price_count,
        "missing_image_count": missing_image_count,
        "dead_images": dead_images,
        "valid": len(errors) == 0,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kiem tra chat luong du lieu san pham da thu thap.")
    parser.add_argument("--input", default="data/products.json", help="Duong dan file products.json")
    parser.add_argument("--check-images", action="store_true", help="Kiem tra HTTP song/chet cua URL anh")
    parser.add_argument("--max-image-checks", type=int, default=100, help="So anh toi da kiem tra live URL")
    args = parser.parse_args(argv)

    base_dir = Path(__file__).resolve().parent
    input_path = (base_dir / args.input).resolve() if not Path(args.input).is_absolute() else Path(args.input)

    if not input_path.exists():
        print(f"[ERROR] Khong tim thay file du lieu: {input_path}")
        return 1

    try:
        payload = json.loads(input_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"[ERROR] File JSON khong hop le: {exc}")
        return 1

    if not isinstance(payload, list):
        print("[ERROR] products.json phai la mot mang JSON.")
        return 1

    report = validate_products(
        payload,
        check_images=args.check_images,
        max_image_checks=args.max_image_checks,
    )

    print("================ KET QUA VALIDATE ================")
    print(f"Tong san pham:       {report['total']}")
    print(f"So loi nghiem trong: {len(report['errors'])}")
    print(f"So canh bao:         {len(report['warnings'])}")
    print(f"Thieu gia:           {report['missing_price_count']}")
    print(f"Gia <= 0 / sai kieu: {report['invalid_price_count']}")
    print(f"Thieu anh:           {report['missing_image_count']}")
    if args.check_images:
        print(f"Anh chet:            {len(report['dead_images'])}")

    for err in report["errors"][:20]:
        print(f"  [ERROR] {err}")
    for warn in report["warnings"][:10]:
        print(f"  [WARN]  {warn}")
    print("==================================================")

    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
