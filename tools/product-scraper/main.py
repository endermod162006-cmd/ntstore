"""CLI entrypoint for collecting, normalizing, resuming, and exporting clothing demo catalog data."""

from __future__ import annotations

import argparse
import logging
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import yaml

from normalize import UNIFIED_CATEGORIES
from politeness import PoliteHttpClient
from scrapers import build_shop_scraper
from storage import ScraperStorage


def configure_logging(log_file: Path) -> None:
    log_file.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        handlers=[
            logging.StreamHandler(sys.stdout),
            logging.FileHandler(log_file, encoding="utf-8"),
        ],
    )


def load_config(config_path: Path) -> dict[str, Any]:
    return yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}


def format_summary_report(
    products: list[dict[str, Any]],
    shop_runs: list[dict[str, Any]],
    image_stats: dict[str, int] | None = None,
) -> str:
    by_shop = Counter(item.get("source_shop") or "unknown" for item in products)
    by_category = Counter(item.get("category") or "khac" for item in products)
    missing_price = sum(1 for item in products if not isinstance(item.get("price"), int) or item["price"] <= 0)
    missing_image = sum(1 for item in products if not item.get("main_image") or not item.get("images"))
    blocked_shops = [run for run in shop_runs if run.get("blocked")]

    category_names = {cat["slug"]: cat["name"] for cat in UNIFIED_CATEGORIES}
    lines = [
        "",
        "================ BAO CAO THU THAP DU LIEU ================",
        f"Tong san pham (sau loai trung): {len(products)}",
        f"Thieu gia hop le:              {missing_price}",
        f"Thieu anh san pham:            {missing_image}",
        "",
        "--- Theo shop ---",
    ]
    for shop_id, count in sorted(by_shop.items()):
        lines.append(f"  - {shop_id}: {count}")
    if not by_shop:
        lines.append("  (chua co san pham nao)")

    lines.append("")
    lines.append("--- Theo danh muc chuan hoa ---")
    for slug, count in by_category.most_common():
        lines.append(f"  - {slug} ({category_names.get(slug, slug)}): {count}")
    if not by_category:
        lines.append("  (chua co du lieu danh muc)")

    if blocked_shops:
        lines.append("")
        lines.append("--- Shop bi chan va da dung an toan ---")
        for run in blocked_shops:
            lines.append(f"  - {run['shop_id']}: {run.get('blocked_reason')}")

    if image_stats is not None:
        lines.append("")
        lines.append("--- Tai anh & resize <= 800px ---")
        lines.append(
            f"  - Da tai moi: {image_stats['downloaded']} | Da co san: {image_stats['skipped_existing']} | Loi: {image_stats['failed']}"
        )

    lines.append("==========================================================")
    return "\n".join(lines)


def run_cli(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Thu thap du lieu san pham quan ao mau cho website demo.")
    parser.add_argument("--config", default="config.yaml", help="Duong dan toi file config.yaml")
    parser.add_argument("--shop", default="all", help="Ma shop can chay (VD: shop-1) hoac 'all'")
    parser.add_argument("--url", default=None, help="Ghi de base_url cho shop duoc chon (tien test nhanh 1 shop)")
    parser.add_argument("--limit", type=int, default=None, help="Gioi han so san pham thu thap")
    parser.add_argument("--download-images", action="store_true", help="Tai anh ve images/<shop>/<id>_<n>.jpg (<=800px)")
    parser.add_argument("--reset", action="store_true", help="Xoa checkpoint cu truoc khi chay (mac dinh la resume)")
    parser.add_argument("--allow-playwright", action="store_true", help="Bat Tier 4 Playwright neu web can render JS")
    args = parser.parse_args(argv)

    base_dir = Path(__file__).resolve().parent
    config_path = (base_dir / args.config).resolve() if not Path(args.config).is_absolute() else Path(args.config)
    config = load_config(config_path)

    project_cfg = config.get("project") or {}
    politeness_cfg = config.get("politeness") or {}
    image_cfg = config.get("image_download") or {}

    storage = ScraperStorage(
        base_dir=base_dir,
        output_dir=str(project_cfg.get("output_dir") or "data"),
        images_dir=str(project_cfg.get("images_dir") or "images"),
        checkpoint_dir=str(project_cfg.get("checkpoint_dir") or "data/checkpoints"),
    )
    configure_logging(storage.output_path / "scraper.log")
    logger = logging.getLogger("product_scraper.main")

    all_shops = list(config.get("shops") or [])
    if args.shop == "all":
        selected_shops = [s for s in all_shops if s.get("enabled", True)]
    else:
        selected_shops = [s for s in all_shops if s.get("id") == args.shop]

    if not selected_shops:
        logger.error("Khong tim thay shop phu hop trong config.yaml (tham so --shop=%s).", args.shop)
        return 1

    if args.url:
        if len(selected_shops) != 1:
            logger.error("Tham so --url chi dung khi chi dinh dung 1 shop qua --shop <id>.")
            return 1
        selected_shops[0] = {**selected_shops[0], "base_url": args.url.strip()}

    if args.reset:
        storage.reset_state(None if args.shop == "all" else args.shop)
        logger.info("Da xoa trang thai checkpoint cu.")

    http_client = PoliteHttpClient(politeness_cfg)
    allow_playwright = bool(args.allow_playwright or politeness_cfg.get("allow_playwright", False))
    target_total = int(args.limit or project_cfg.get("target_total_products") or 600)

    shop_runs: list[dict[str, Any]] = []
    remaining_budget = target_total

    for shop_cfg in selected_shops:
        if remaining_budget <= 0:
            break
        base_url = str(shop_cfg.get("base_url") or "")
        if not base_url or ".example.com" in base_url:
            logger.warning(
                "[%s] base_url dang de mau (%s). Hay dien URL shop that vao config.yaml hoac truyen --url https://...",
                shop_cfg.get("id"),
                base_url,
            )
            continue

        shop_limit = int(args.limit or shop_cfg.get("limit") or remaining_budget)
        effective_limit = min(shop_limit, remaining_budget)

        checkpoint = storage.load_checkpoint(shop_cfg["id"], resume=not args.reset)
        if checkpoint.get("status") == "stopped_blocked" and not args.reset:
            logger.warning("[%s] Da bi danh dau dung truoc do (%s). Bo qua; dung --reset neu muon thu lai.", shop_cfg["id"], checkpoint.get("blocked_reason"))
            shop_runs.append({"shop_id": shop_cfg["id"], "blocked": True, "blocked_reason": checkpoint.get("blocked_reason")})
            continue

        scraper = build_shop_scraper(
            shop_config=shop_cfg,
            http_client=http_client,
            checkpoint=checkpoint,
            allow_playwright=allow_playwright,
            on_product=storage.append_raw_product,
            on_checkpoint=lambda state, sid=shop_cfg["id"]: storage.save_checkpoint(sid, state),
        )
        run_result = scraper.scrape(limit=effective_limit)
        shop_runs.append(run_result)
        remaining_budget -= len(run_result.get("products") or [])

    all_products = storage.load_all_raw_products()
    if args.shop == "all" and args.limit and len(all_products) > args.limit:
        all_products = all_products[: args.limit]

    exported = storage.export_outputs(all_products)

    image_stats: dict[str, int] | None = None
    if args.download_images and all_products:
        image_stats = storage.download_product_images(
            all_products,
            http_client,
            max_size_px=int(image_cfg.get("max_size_px", 800)),
            jpeg_quality=int(image_cfg.get("jpeg_quality", 85)),
            max_images_per_product=int(image_cfg.get("max_images_per_product", 5)),
        )

    logger.info("Da xuat JSON: %s", exported["products_json"])
    logger.info("Da xuat CSV:  %s", exported["products_csv"])
    logger.info("Da xuat Danh muc: %s", exported["categories_json"])
    print(format_summary_report(all_products, shop_runs, image_stats))
    return 0


if __name__ == "__main__":
    raise SystemExit(run_cli())
