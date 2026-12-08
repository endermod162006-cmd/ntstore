"""Base 4-tier waterfall scraper: JSON API -> HTML JSON-LD/OG -> Sitemap+BS4 -> Playwright."""

from __future__ import annotations

import json
import logging
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Callable
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from normalize import clean_text, normalize_product, parse_price_int
from politeness import PoliteHttpClient, ShopBlockedError, contains_captcha_challenge

logger = logging.getLogger("product_scraper.base")


def _flatten_jsonld_items(node: Any) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if isinstance(node, list):
        for entry in node:
            items.extend(_flatten_jsonld_items(entry))
    elif isinstance(node, dict):
        items.append(node)
        if isinstance(node.get("@graph"), list):
            items.extend(_flatten_jsonld_items(node["@graph"]))
    return items


def _is_product_jsonld(item: dict[str, Any]) -> bool:
    raw_type = item.get("@type")
    if isinstance(raw_type, list):
        return any(str(t).lower().endswith("product") for t in raw_type)
    return str(raw_type or "").lower().endswith("product")


def parse_jsonld_and_og(html_text: str, page_url: str, shop_config: dict[str, Any]) -> dict[str, Any] | None:
    """Extract structured schema.org/Product JSON-LD and OpenGraph metadata without personal info."""
    soup = BeautifulSoup(html_text, "html.parser")
    raw: dict[str, Any] = {
        "source_url": page_url,
        "source_shop": shop_config.get("id"),
        "base_url": shop_config.get("base_url"),
    }

    found_structured = False
    for script in soup.find_all("script", attrs={"type": re.compile(r"ld\+json", re.IGNORECASE)}):
        text = script.string or script.get_text() or ""
        if not text.strip():
            continue
        try:
            payload = json.loads(text)
        except json.JSONDecodeError:
            continue
        for node in _flatten_jsonld_items(payload):
            if _is_product_jsonld(node):
                found_structured = True
                raw["name"] = raw.get("name") or node.get("name")
                raw["external_id"] = raw.get("external_id") or node.get("sku") or node.get("productID")
                raw["description"] = raw.get("description") or node.get("description")
                raw["material"] = raw.get("material") or node.get("material")

                brand_node = node.get("brand")
                if isinstance(brand_node, dict):
                    raw["brand"] = brand_node.get("name")
                elif isinstance(brand_node, str):
                    raw["brand"] = brand_node

                if node.get("color"):
                    colors = node["color"] if isinstance(node["color"], list) else [node["color"]]
                    raw["colors"] = list(colors)
                if node.get("size"):
                    sizes = node["size"] if isinstance(node["size"], list) else [node["size"]]
                    raw["sizes"] = list(sizes)

                img_node = node.get("image")
                if isinstance(img_node, str):
                    raw.setdefault("images", []).append(img_node)
                elif isinstance(img_node, list):
                    for entry in img_node:
                        if isinstance(entry, str):
                            raw.setdefault("images", []).append(entry)
                        elif isinstance(entry, dict) and entry.get("url"):
                            raw.setdefault("images", []).append(entry["url"])
                elif isinstance(img_node, dict) and img_node.get("url"):
                    raw.setdefault("images", []).append(img_node["url"])

                offers = node.get("offers")
                offer_list = offers if isinstance(offers, list) else ([offers] if isinstance(offers, dict) else [])
                prices: list[int] = []
                in_stock: bool | None = None
                for offer in offer_list:
                    if not isinstance(offer, dict):
                        continue
                    raw["currency"] = raw.get("currency") or offer.get("priceCurrency")
                    price_candidate = parse_price_int(offer.get("price") or offer.get("lowPrice"))
                    if price_candidate:
                        prices.append(price_candidate)
                    avail = str(offer.get("availability") or "").lower()
                    if "instock" in avail:
                        in_stock = True
                    elif "outofstock" in avail and in_stock is None:
                        in_stock = False
                if prices:
                    raw["price"] = min(prices)
                if in_stock is not None:
                    raw["in_stock"] = in_stock

                agg = node.get("aggregateRating")
                if isinstance(agg, dict):
                    raw["rating"] = agg.get("ratingValue")
                    raw["review_count"] = agg.get("reviewCount") or agg.get("ratingCount")
                if node.get("category"):
                    raw["product_type"] = node.get("category")
                break
        if found_structured:
            break

    # Supplement from OpenGraph / product meta tags
    og_map: dict[str, str] = {}
    og_images: list[str] = []
    for meta in soup.find_all("meta"):
        prop = (meta.get("property") or meta.get("name") or "").strip().lower()
        content = (meta.get("content") or "").strip()
        if not prop or not content:
            continue
        if prop in ("og:image", "og:image:secure_url"):
            og_images.append(content)
        else:
            og_map.setdefault(prop, content)

    if og_map.get("og:type") == "product" or og_map.get("product:price:amount"):
        found_structured = True

    if not raw.get("name") and og_map.get("og:title"):
        raw["name"] = og_map["og:title"]
    if not raw.get("description") and (og_map.get("og:description") or og_map.get("description")):
        raw["description"] = og_map.get("og:description") or og_map.get("description")
    if og_map.get("product:price:amount") and not raw.get("price"):
        raw["price"] = og_map["product:price:amount"]
    if og_map.get("product:price:currency") and not raw.get("currency"):
        raw["currency"] = og_map["product:price:currency"]
    if og_images:
        raw["images"] = list(dict.fromkeys([*(raw.get("images") or []), *og_images]))

    if not found_structured or not raw.get("name"):
        return None
    return raw


class BaseShopScraper:
    """Extensible shop scraper following the strict 4-tier fallback strategy."""

    def __init__(
        self,
        shop_config: dict[str, Any],
        http_client: PoliteHttpClient,
        checkpoint: dict[str, Any],
        *,
        allow_playwright: bool = False,
        on_product: Callable[[dict[str, Any]], None] | None = None,
        on_checkpoint: Callable[[dict[str, Any]], None] | None = None,
    ):
        self.shop = shop_config
        self.shop_id = str(shop_config["id"])
        self.base_url = str(shop_config["base_url"]).rstrip("/")
        self.http = http_client
        self.checkpoint = checkpoint
        self.allow_playwright = allow_playwright
        self.on_product = on_product
        self.on_checkpoint = on_checkpoint

        self.visited_urls: set[str] = set(checkpoint.get("visited_urls") or [])
        self.emitted_urls: set[str] = set(checkpoint.get("emitted_urls") or [])
        self.pending_urls: list[str] = list(checkpoint.get("pending_urls") or [])
        self.collected_count = int(checkpoint.get("collected_count") or 0)

    def _save_progress(self, status: str = "running", **extra: Any) -> None:
        self.checkpoint["status"] = status
        self.checkpoint["visited_urls"] = sorted(self.visited_urls)
        self.checkpoint["emitted_urls"] = sorted(self.emitted_urls)
        self.checkpoint["pending_urls"] = self.pending_urls
        self.checkpoint["collected_count"] = self.collected_count
        self.checkpoint.update(extra)
        if self.on_checkpoint:
            self.on_checkpoint(self.checkpoint)

    def _emit_raw_product(self, raw: dict[str, Any]) -> dict[str, Any] | None:
        normalized = normalize_product(raw, self.shop)
        if not normalized:
            return None
        canonical = normalized["source_url"].rstrip("/")
        if canonical in self.emitted_urls:
            return None
        self.emitted_urls.add(canonical)
        self.collected_count += 1
        if self.on_product:
            self.on_product(normalized)
        return normalized

    def _is_product_url(self, url: str) -> bool:
        parsed_base = urlparse(self.base_url)
        parsed = urlparse(url)
        if parsed.netloc and parsed.netloc != parsed_base.netloc:
            return False
        path_lower = parsed.path.lower()
        for excluded in self.shop.get("exclude_url_patterns") or []:
            if str(excluded).lower() in path_lower:
                return False
        patterns = self.shop.get("product_url_patterns") or ["/products/", "/san-pham/"]
        return any(str(pat).lower() in path_lower for pat in patterns)

    def _extract_shopify_product(self, item: dict[str, Any], collection_hint: dict[str, Any] | None = None) -> dict[str, Any]:
        handle = str(item.get("handle") or "").strip()
        source_url = urljoin(f"{self.base_url}/", f"products/{handle}") if handle else self.base_url

        variants = item.get("variants") if isinstance(item.get("variants"), list) else []
        best_price: int | None = None
        best_compare: int | None = None
        any_available: bool | None = None

        for variant in variants:
            if not isinstance(variant, dict):
                continue
            v_price = parse_price_int(variant.get("price"))
            v_compare = parse_price_int(variant.get("compare_at_price"))
            if v_price and (best_price is None or v_price < best_price):
                best_price = v_price
                best_compare = v_compare
            if isinstance(variant.get("available"), bool):
                any_available = bool(any_available or variant["available"])

        colors: list[str] = []
        sizes: list[str] = []
        for option in item.get("options") or []:
            if not isinstance(option, dict):
                continue
            opt_name = str(option.get("name") or "").lower()
            values = [str(v) for v in (option.get("values") or []) if v]
            if any(token in opt_name for token in ("color", "colour", "mau", "màu")):
                colors.extend(values)
            elif any(token in opt_name for token in ("size", "kich", "kích", "co", "cỡ")):
                sizes.extend(values)

        images = [
            img.get("src")
            for img in (item.get("images") or [])
            if isinstance(img, dict) and img.get("src")
        ]

        tags = item.get("tags") or []
        if isinstance(tags, str):
            tags = [part.strip() for part in tags.split(",") if part.strip()]

        return {
            "external_id": item.get("id") or handle,
            "name": item.get("title"),
            "slug": handle or item.get("title"),
            "brand": item.get("vendor"),
            "category": collection_hint.get("category") if collection_hint else None,
            "gender": collection_hint.get("gender") if collection_hint else None,
            "collection_name": collection_hint.get("path") if collection_hint else None,
            "product_type": item.get("product_type"),
            "tags": tags,
            "price": best_price,
            "original_price": best_compare,
            "currency": self.shop.get("currency") or "VND",
            "description": item.get("body_html"),
            "colors": colors,
            "sizes": sizes,
            "images": images,
            "in_stock": any_available,
            "source_shop": self.shop_id,
            "source_url": source_url,
        }

    # --- Tier 1: Public JSON endpoints ---
    def _try_public_json(self, limit: int) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        collections = list(self.shop.get("collections") or [])
        tier1_state = self.checkpoint.setdefault("tier1", {"collection_idx": 0, "page": 1, "mode": None})

        # Try collection JSON endpoints first so categories remain evenly balanced
        if collections and tier1_state.get("mode") in (None, "collections"):
            col_pages: dict[str, int] = dict(tier1_state.get("collection_pages") or {})
            exhausted: set[str] = set(tier1_state.get("exhausted_collections") or [])
            any_collection_supported = bool(tier1_state.get("supported"))

            while len(results) < limit and len(exhausted) < len(collections):
                progressed_round = False
                for col in collections:
                    if len(results) >= limit:
                        break
                    col_path = str(col.get("path") or "").rstrip("/")
                    if not col_path or col_path in exhausted:
                        continue

                    page = int(col_pages.get(col_path, 1))
                    json_url = f"{self.base_url}{col_path}/products.json?limit=250&page={page}"
                    response = self.http.get(json_url, accept="application/json")
                    if not response or response.status_code != 200:
                        exhausted.add(col_path)
                        continue
                    try:
                        payload = response.json()
                    except ValueError:
                        exhausted.add(col_path)
                        continue

                    items = payload.get("products")
                    if not isinstance(items, list):
                        exhausted.add(col_path)
                        continue

                    any_collection_supported = True
                    progressed_round = True
                    if not items:
                        exhausted.add(col_path)
                        continue

                    for entry in items:
                        if len(results) >= limit:
                            break
                        if not isinstance(entry, dict):
                            continue
                        raw = self._extract_shopify_product(entry, collection_hint=col)
                        norm = self._emit_raw_product(raw)
                        if norm:
                            results.append(norm)

                    col_pages[col_path] = page + 1
                    if len(items) < 250:
                        exhausted.add(col_path)

                    self._save_progress(
                        "running",
                        active_tier="tier1_json",
                        tier1={
                            "mode": "collections",
                            "supported": any_collection_supported,
                            "collection_pages": col_pages,
                            "exhausted_collections": sorted(exhausted),
                        },
                    )

                if not any_collection_supported or not progressed_round:
                    break

            if results or any_collection_supported:
                return results

        # Fallback within Tier 1: root /products.json?limit=250&page=N
        page = int(tier1_state.get("root_page", 1))
        while len(results) < limit:
            root_url = f"{self.base_url}/products.json?limit=250&page={page}"
            response = self.http.get(root_url, accept="application/json")
            if not response or response.status_code != 200:
                break
            try:
                payload = response.json()
            except ValueError:
                break
            items = payload.get("products")
            if not isinstance(items, list) or not items:
                break

            for entry in items:
                if len(results) >= limit:
                    break
                if not isinstance(entry, dict):
                    continue
                raw = self._extract_shopify_product(entry)
                norm = self._emit_raw_product(raw)
                if norm:
                    results.append(norm)

            page += 1
            self._save_progress(
                "running",
                active_tier="tier1_json",
                tier1={"mode": "root", "root_page": page},
            )
            if len(items) < 250:
                break

        return results

    def _discover_links_from_pages(self, entry_urls: list[str], max_urls: int) -> list[tuple[str, dict[str, Any] | None]]:
        discovered: list[tuple[str, dict[str, Any] | None]] = []
        seen: set[str] = set()

        for entry_url, hint in entry_urls:
            if len(discovered) >= max_urls:
                break
            response = self.http.get(entry_url, accept="text/html")
            if not response or response.status_code != 200 or not response.text:
                continue
            soup = BeautifulSoup(response.text, "html.parser")
            for anchor in soup.find_all("a", href=True):
                abs_url = urljoin(entry_url, anchor["href"]).split("#")[0]
                if abs_url in seen or abs_url in self.visited_urls:
                    continue
                if self._is_product_url(abs_url) and self.http.is_allowed(abs_url):
                    seen.add(abs_url)
                    discovered.append((abs_url, hint))
                    if len(discovered) >= max_urls:
                        break
        return discovered

    # --- Tier 2: HTML JSON-LD / OpenGraph ---
    def _try_structured_html(self, limit: int) -> list[dict[str, Any]]:
        collections = list(self.shop.get("collections") or [])
        entry_urls: list[tuple[str, dict[str, Any] | None]] = [
            (f"{self.base_url}{col['path']}", col) for col in collections if col.get("path")
        ]
        if not entry_urls:
            entry_urls = [(self.base_url, None)]

        candidates = self._discover_links_from_pages(entry_urls, max_urls=limit * 2)
        if not candidates:
            return []

        results: list[dict[str, Any]] = []
        workers = min(2, max(1, int(self.shop.get("max_concurrency") or 1)))

        def fetch_structured(item: tuple[str, dict[str, Any] | None]) -> dict[str, Any] | None:
            url, hint = item
            resp = self.http.get(url, accept="text/html")
            if not resp or resp.status_code != 200 or not resp.text:
                return None
            raw = parse_jsonld_and_og(resp.text, url, self.shop)
            if not raw:
                return None
            if hint:
                raw.setdefault("category", hint.get("category"))
                raw.setdefault("gender", hint.get("gender"))
                raw.setdefault("collection_name", hint.get("path"))
            return raw

        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {pool.submit(fetch_structured, item): item[0] for item in candidates[:limit]}
            for future in as_completed(futures):
                url = futures[future]
                self.visited_urls.add(url)
                raw = future.result()
                if raw:
                    norm = self._emit_raw_product(raw)
                    if norm:
                        results.append(norm)
                self._save_progress("running", active_tier="tier2_jsonld")
                if len(results) >= limit:
                    break

        return results

    # --- Tier 3 helpers: Sitemap XML + BeautifulSoup selectors ---
    def _parse_sitemap_urls(self, sitemap_url: str, max_urls: int, depth: int = 0) -> list[str]:
        if depth > 2:
            return []
        response = self.http.get(sitemap_url, accept="application/xml,text/xml")
        if not response or response.status_code != 200 or not response.text:
            return []

        try:
            root = ET.fromstring(response.text.encode("utf-8"))
        except ET.ParseError:
            return []

        tag_lower = root.tag.lower()
        found_urls: list[str] = []

        if tag_lower.endswith("sitemapindex"):
            child_locs = [
                elem.text.strip()
                for elem in root.iter()
                if elem.tag.lower().endswith("loc") and elem.text
            ]
            # Prefer product-related child sitemaps first
            child_locs.sort(key=lambda u: 0 if ("product" in u.lower() or "san-pham" in u.lower()) else 1)
            for child in child_locs:
                if len(found_urls) >= max_urls:
                    break
                found_urls.extend(self._parse_sitemap_urls(child, max_urls - len(found_urls), depth + 1))
            return found_urls

        for elem in root.iter():
            if not elem.tag.lower().endswith("loc") or not elem.text:
                continue
            loc = elem.text.strip()
            if loc in self.visited_urls:
                continue
            if self._is_product_url(loc) and self.http.is_allowed(loc):
                found_urls.append(loc)
                if len(found_urls) >= max_urls:
                    break
        return found_urls

    def extract_html_product(self, html_text: str, page_url: str) -> dict[str, Any] | None:
        """Parse HTML page using JSON-LD/OG first, then custom BeautifulSoup selectors."""
        raw = parse_jsonld_and_og(html_text, page_url, self.shop) or {
            "source_url": page_url,
            "source_shop": self.shop_id,
            "base_url": self.base_url,
        }
        soup = BeautifulSoup(html_text, "html.parser")
        selectors = self.shop.get("selectors") or {}

        def first_text(selector_list: list[str] | None) -> str | None:
            for css in selector_list or []:
                el = soup.select_one(css)
                if el and el.get_text(strip=True):
                    return el.get_text(" ", strip=True)
            return None

        def all_texts(selector_list: list[str] | None) -> list[str]:
            out: list[str] = []
            for css in selector_list or []:
                els = soup.select(css)
                if els:
                    for el in els:
                        txt = el.get_text(" ", strip=True)
                        if txt:
                            out.append(txt)
                    if out:
                        return out
            return out

        if not raw.get("name"):
            raw["name"] = first_text(selectors.get("title")) or first_text(["h1"])
        if not raw.get("price"):
            raw["price"] = first_text(selectors.get("price"))
        if not raw.get("original_price"):
            raw["original_price"] = first_text(selectors.get("original_price"))
        if not raw.get("description"):
            raw["description"] = first_text(selectors.get("description"))
        if not raw.get("material"):
            raw["material"] = first_text(selectors.get("material"))

        breadcrumbs = all_texts(selectors.get("breadcrumbs") or ["nav[aria-label*='breadcrumb'] a", ".breadcrumb a"])
        if breadcrumbs:
            raw["breadcrumbs"] = breadcrumbs

        colors = all_texts(selectors.get("color_options"))
        if colors and not raw.get("colors"):
            raw["colors"] = colors

        sizes = all_texts(selectors.get("size_options"))
        if sizes and not raw.get("sizes"):
            raw["sizes"] = sizes

        if not raw.get("images"):
            imgs: list[str] = []
            for css in selectors.get("images") or [".product-gallery img", "main img"]:
                for img_el in soup.select(css):
                    src = img_el.get("data-src") or img_el.get("src")
                    if src:
                        imgs.append(src)
                if imgs:
                    break
            raw["images"] = imgs

        if not raw.get("name"):
            return None
        return raw

    def _try_sitemap_bs4(self, limit: int) -> list[dict[str, Any]]:
        if not self.pending_urls:
            sitemap_paths = self.shop.get("sitemap_paths") or ["/sitemap.xml"]
            collected_urls: list[str] = []
            for s_path in sitemap_paths:
                s_url = urljoin(f"{self.base_url}/", s_path.lstrip("/"))
                for loc in self._parse_sitemap_urls(s_url, max_urls=limit * 2):
                    if loc not in self.visited_urls and loc not in collected_urls:
                        collected_urls.append(loc)
                if collected_urls:
                    break
            self.pending_urls = collected_urls
            self._save_progress("running", active_tier="tier3_sitemap")

        if not self.pending_urls:
            return []

        results: list[dict[str, Any]] = []
        workers = min(2, max(1, int(self.shop.get("max_concurrency") or 1)))
        batch = list(self.pending_urls[:limit])

        def fetch_page(url: str) -> tuple[str, dict[str, Any] | None]:
            resp = self.http.get(url, accept="text/html")
            if not resp or resp.status_code != 200 or not resp.text:
                return url, None
            return url, self.extract_html_product(resp.text, url)

        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = [pool.submit(fetch_page, url) for url in batch]
            for future in as_completed(futures):
                url, raw = future.result()
                self.visited_urls.add(url)
                if url in self.pending_urls:
                    self.pending_urls.remove(url)
                if raw:
                    norm = self._emit_raw_product(raw)
                    if norm:
                        results.append(norm)
                self._save_progress("running", active_tier="tier3_sitemap")
                if len(results) >= limit:
                    break

        return results

    # --- Tier 4: Optional Playwright JS fallback ---
    def _try_playwright(self, limit: int) -> list[dict[str, Any]]:
        if not self.allow_playwright:
            logger.info("[%s] Tier 4 Playwright bị tắt (chỉ dùng khi thật sự cần render JS).", self.shop_id)
            return []

        try:
            from playwright.sync_api import sync_playwright  # type: ignore
        except ImportError:
            logger.warning("[%s] Không tìm thấy thư viện playwright; bỏ qua Tier 4.", self.shop_id)
            return []

        target_urls = list(self.pending_urls[:limit])
        if not target_urls:
            target_urls = [
                f"{self.base_url}{col['path']}"
                for col in (self.shop.get("collections") or [])
                if col.get("path")
            ][:limit]

        results: list[dict[str, Any]] = []
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(user_agent=self.http.user_agent)
            page = context.new_page()
            try:
                for url in target_urls:
                    if len(results) >= limit or url in self.visited_urls:
                        continue
                    if not self.http.is_allowed(url):
                        logger.info("Playwright bỏ qua URL bị cấm trong robots.txt: %s", url)
                        continue
                    self.http._wait_politely(url, 0.0)
                    response = page.goto(url, wait_until="domcontentloaded", timeout=25000)
                    status = response.status if response else 0
                    html_text = page.content()
                    if status in (403, 429) or contains_captcha_challenge(_FakeResp(status, html_text)):
                        raise ShopBlockedError(url, f"Playwright dừng shop do bị chặn ({status}/CAPTCHA).", status_code=status)
                    self.visited_urls.add(url)
                    raw = self.extract_html_product(html_text, url)
                    if raw:
                        norm = self._emit_raw_product(raw)
                        if norm:
                            results.append(norm)
                    self._save_progress("running", active_tier="tier4_playwright")
            finally:
                browser.close()
        return results

    def scrape(self, limit: int = 250) -> dict[str, Any]:
        """Run tiers in strict priority order, stopping at the first tier that succeeds."""
        tiers = [
            ("tier1_json", self._try_public_json),
            ("tier2_jsonld", self._try_structured_html),
            ("tier3_sitemap", self._try_sitemap_bs4),
            ("tier4_playwright", self._try_playwright),
        ]

        products: list[dict[str, Any]] = []
        used_tier: str | None = None
        blocked_reason: str | None = None

        try:
            for tier_name, runner in tiers:
                logger.info("[%s] Thử phương pháp %s...", self.shop_id, tier_name)
                found = runner(limit)
                if found:
                    products = found
                    used_tier = tier_name
                    logger.info("[%s] Thành công với %s (%d sản phẩm), dừng các phương pháp sau.", self.shop_id, tier_name, len(found))
                    break
            self._save_progress("completed", used_tier=used_tier)
        except ShopBlockedError as exc:
            blocked_reason = exc.reason
            logger.error("[%s] %s", self.shop_id, exc.reason)
            self._save_progress("stopped_blocked", blocked_reason=exc.reason, used_tier=used_tier)

        return {
            "shop_id": self.shop_id,
            "used_tier": used_tier,
            "products": products,
            "blocked": blocked_reason is not None,
            "blocked_reason": blocked_reason,
        }


class _FakeResp:
    def __init__(self, status_code: int, text: str):
        self.status_code = status_code
        self.text = text
        self.headers = {"Content-Type": "text/html"}
