"""Step 2 validator: verify T-clothes branding, image integrity, watermark manifest, unique slugs, and source isolation."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from PIL import Image


def validate_step2_outputs(base_dir: Path, data_dir: Path | None = None) -> dict[str, Any]:
    resolved_data = data_dir or (base_dir / "data")
    products_path = resolved_data / "products.json"
    manifest_path = resolved_data / "images_manifest.json"
    source_map_path = resolved_data / "source_map.json"

    errors: list[str] = []

    if not products_path.exists():
        return {"valid": False, "errors": [f"Khong tim thay {products_path}"], "checked_products": 0, "checked_images": 0}
    if not manifest_path.exists():
        return {"valid": False, "errors": [f"Khong tim thay {manifest_path}"], "checked_products": 0, "checked_images": 0}
    if not source_map_path.exists():
        return {"valid": False, "errors": [f"Khong tim thay {source_map_path}"], "checked_products": 0, "checked_images": 0}

    products = json.loads(products_path.read_text(encoding="utf-8"))
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    source_map = json.loads(source_map_path.read_text(encoding="utf-8"))

    if not isinstance(products, list) or not isinstance(manifest, list) or not isinstance(source_map, list):
        return {
            "valid": False,
            "errors": ["products.json, images_manifest.json hoac source_map.json khong dung dinh dang mang JSON."],
            "checked_products": 0,
            "checked_images": 0,
        }

    manifest_by_output = {entry.get("output_path"): entry for entry in manifest if isinstance(entry, dict)}
    source_ids = {entry.get("id") for entry in source_map if isinstance(entry, dict)}
    seen_slugs: set[str] = set()
    checked_images = 0

    for idx, product in enumerate(products):
        if not isinstance(product, dict):
            errors.append(f"San pham #{idx} khong phai object JSON.")
            continue

        pid = str(product.get("id") or f"row-{idx}")
        name = str(product.get("name") or "")
        slug = str(product.get("slug") or "")
        brand = product.get("brand")

        if "T-clothes" not in name:
            errors.append(f"[{pid}] Ten san pham thieu 'T-clothes': {name!r}")
        if len(name) > 70:
            errors.append(f"[{pid}] Ten san pham vuot qua 70 ky tu ({len(name)}): {name!r}")
        if brand != "T-clothes":
            errors.append(f"[{pid}] brand phai la 'T-clothes', nhan duoc {brand!r}")

        if not slug:
            errors.append(f"[{pid}] Thieu slug.")
        elif slug in seen_slugs:
            errors.append(f"[{pid}] Trung slug: {slug}")
        else:
            seen_slugs.add(slug)

        if "source_shop" in product or "source_url" in product:
            errors.append(f"[{pid}] products.json khong duoc chua source_shop/source_url (phai nam o source_map.json).")
        if pid not in source_ids:
            errors.append(f"[{pid}] Thieu ban ghi doi chieu nguon trong source_map.json.")

        images = product.get("images") or []
        main_image = product.get("main_image")
        thumbnail = product.get("thumbnail")

        if not images or not main_image or not thumbnail:
            errors.append(f"[{pid}] Thieu images[], main_image hoac thumbnail.")
            continue

        paths_to_verify = list(images) + [thumbnail]
        for rel_path in paths_to_verify:
            checked_images += 1
            file_path = (base_dir / str(rel_path)).resolve()
            if not file_path.exists():
                errors.append(f"[{pid}] File anh khong ton tai: {rel_path}")
                continue
            try:
                with Image.open(file_path) as im:
                    im.verify()
            except Exception as exc:
                errors.append(f"[{pid}] Khong mo duoc anh bang Pillow ({rel_path}): {exc}")

        for rel_path in images:
            entry = manifest_by_output.get(rel_path)
            if not entry:
                errors.append(f"[{pid}] Thieu trong images_manifest.json: {rel_path}")
            elif entry.get("watermarked") is not True:
                errors.append(f"[{pid}] Anh chua gan co watermarked=true: {rel_path}")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "checked_products": len(products),
        "checked_images": checked_images,
        "manifest_entries": len(manifest),
        "source_map_entries": len(source_map),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kiem tra du lieu va anh sau xu ly Buoc 2 (T-clothes).")
    parser.add_argument("--data-dir", default="data", help="Thu muc chua products.json, images_manifest.json, source_map.json")
    args = parser.parse_args(argv)

    base_dir = Path(__file__).resolve().parent
    data_dir = (base_dir / args.data_dir).resolve() if not Path(args.data_dir).is_absolute() else Path(args.data_dir)

    report = validate_step2_outputs(base_dir, data_dir=data_dir)
    print("================ VALIDATE STEP 2 (T-CLOTHES) ================")
    print(f"San pham kiem tra: {report['checked_products']}")
    print(f"File anh kiem tra: {report['checked_images']}")
    print(f"So loi phat hien:  {len(report['errors'])}")
    for err in report["errors"][:25]:
        print(f"  [ERROR] {err}")
    print("=============================================================")
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
