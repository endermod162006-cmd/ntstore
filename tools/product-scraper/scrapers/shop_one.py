"""Concrete reference module for Shop #1 using the 4-tier waterfall scraper."""

from __future__ import annotations

from typing import Any

from .base import BaseShopScraper


class ShopOneScraper(BaseShopScraper):
    """
    Shop #1 scraper module.
    Inherits the full 4-tier priority waterfall (JSON -> JSON-LD/OG -> Sitemap/BS4 -> Playwright).
    Shop-specific HTML post-processing or category overrides can be added cleanly right here.
    """

    def extract_html_product(self, html_text: str, page_url: str) -> dict[str, Any] | None:
        raw = super().extract_html_product(html_text, page_url)
        if not raw:
            return None
        # Keep brand null if shop didn't expose one; never fabricate missing attributes.
        return raw
