"""Scraper module registry mapping shop config entries to concrete scraper classes."""

from __future__ import annotations

from typing import Any

from .base import BaseShopScraper
from .shop_one import ShopOneScraper

SCRAPER_REGISTRY: dict[str, type[BaseShopScraper]] = {
    "base": BaseShopScraper,
    "shop_one": ShopOneScraper,
}


def build_shop_scraper(
    shop_config: dict[str, Any],
    http_client: Any,
    checkpoint: dict[str, Any],
    *,
    allow_playwright: bool = False,
    on_product: Any = None,
    on_checkpoint: Any = None,
) -> BaseShopScraper:
    module_key = str(shop_config.get("module") or "shop_one").strip().lower()
    scraper_cls = SCRAPER_REGISTRY.get(module_key, BaseShopScraper)
    return scraper_cls(
        shop_config=shop_config,
        http_client=http_client,
        checkpoint=checkpoint,
        allow_playwright=allow_playwright,
        on_product=on_product,
        on_checkpoint=on_checkpoint,
    )
