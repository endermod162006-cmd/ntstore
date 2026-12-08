"""Offline unit & integration tests with local HTTP mock servers (no external traffic)."""

from __future__ import annotations

import csv
import io
import json
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image

SCRAPER_ROOT = Path(__file__).resolve().parents[1]
if str(SCRAPER_ROOT) not in sys.path:
    sys.path.insert(0, str(SCRAPER_ROOT))

from normalize import normalize_product, parse_price_int  # noqa: E402
from politeness import PoliteHttpClient  # noqa: E402
from scrapers.shop_one import ShopOneScraper  # noqa: E402
from storage import ScraperStorage  # noqa: E402
from validate import validate_products  # noqa: E402


def make_png_bytes(width: int = 1200, height: int = 1400) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (width, height), color=(15, 157, 122))
    img.save(buf, format="PNG")
    return buf.getvalue()


SAMPLE_LARGE_PNG = make_png_bytes(1200, 1400)


class MockShopServer:
    def __init__(self, handler_cls: type[BaseHTTPRequestHandler]):
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
        self.port = self.httpd.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def __enter__(self) -> "MockShopServer":
        self.thread.start()
        return self

    def __exit__(self, *_args) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()


class ProductScraperTests(unittest.TestCase):
    def test_price_and_normalization_handles_vnd_formats_and_null_unknowns(self):
        self.assertEqual(parse_price_int("299.000đ"), 299000)
        self.assertEqual(parse_price_int("1.250.000 VNĐ"), 1250000)
        self.assertEqual(parse_price_int("299000.00"), 299000)
        self.assertIsNone(parse_price_int("0đ"))
        self.assertIsNone(parse_price_int("Liên hệ"))

        norm = normalize_product(
            {
                "external_id": 101,
                "name": "Áo thun cotton basic nữ",
                "price": "199.000đ",
                "original_price": "249.000đ",
                "description": "<p>Chất liệu 100% Cotton thoáng mát.</p>",
                "images": ["/img/ao-1.jpg"],
                "in_stock": True,
                "source_url": "/products/ao-thun-cotton-basic-nu",
            },
            {"id": "shop-1", "base_url": "https://demo.local", "currency": "VND"},
        )
        assert norm is not None
        self.assertEqual(norm["price"], 199000)
        self.assertEqual(norm["original_price"], 249000)
        self.assertEqual(norm["discount_percent"], 20)
        self.assertEqual(norm["category"], "ao-thun")
        self.assertEqual(norm["gender"], "nữ")
        self.assertEqual(norm["material"], "100% cotton")
        self.assertEqual(norm["main_image"], "https://demo.local/img/ao-1.jpg")
        self.assertIsNone(norm["rating"])
        self.assertIsNone(norm["review_count"])

    def test_tier1_shopify_waterfall_dedup_export_and_image_resize(self):
        requests_seen: list[str] = []

        class ShopifyHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                return

            def do_HEAD(self):
                if self.path == "/img/shirt.png":
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.end_headers()
                    return
                self.send_response(404)
                self.end_headers()

            def do_GET(self):
                requests_seen.append(self.path)
                if self.path == "/robots.txt":
                    body = b"User-agent: *\nAllow: /\nDisallow: /private/\n"
                    self.send_response(200)
                    self.send_header("Content-Type", "text/plain")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if self.path == "/img/shirt.png":
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.end_headers()
                    self.wfile.write(SAMPLE_LARGE_PNG)
                    return

                if self.path.startswith("/collections/ao-thun/products.json"):
                    payload = {
                        "products": [
                            {
                                "id": 5001,
                                "title": "Áo thun Polo Nam Pique",
                                "handle": "ao-thun-polo-nam-pique",
                                "vendor": "TClothes",
                                "product_type": "Áo thun",
                                "body_html": "<p>Chất liệu Cotton thoáng khí</p>",
                                "options": [
                                    {"name": "Màu sắc", "values": ["Đen", "Trắng"]},
                                    {"name": "Size", "values": ["M", "L"]},
                                ],
                                "variants": [
                                    {"price": "249000.00", "compare_at_price": "299000.00", "available": True}
                                ],
                                "images": [{"src": "/img/shirt.png"}],
                            },
                            {
                                "id": 5002,
                                "title": "Áo thun Polo Nam Pique",
                                "handle": "ao-thun-polo-nam-pique-dup",
                                "variants": [{"price": "249000.00", "available": True}],
                                "images": [{"src": "/img/shirt.png"}],
                            },
                        ]
                    }
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps(payload).encode("utf-8"))
                    return

                if self.path.startswith("/collections/vay-dam/products.json"):
                    payload = {
                        "products": [
                            {
                                "id": 6001,
                                "title": "Đầm Linen Midi Thanh Lịch",
                                "handle": "dam-linen-midi",
                                "product_type": "Đầm",
                                "body_html": "<p>Vải Linen tự nhiên mềm mại</p>",
                                "variants": [{"price": "429000.00", "available": True}],
                                "images": [{"src": "/img/shirt.png"}],
                            }
                        ]
                    }
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps(payload).encode("utf-8"))
                    return

                self.send_response(404)
                self.end_headers()

        with MockShopServer(ShopifyHandler) as srv, tempfile.TemporaryDirectory() as tmp:
            storage = ScraperStorage(Path(tmp))
            http = PoliteHttpClient({"delay_min_seconds": 0.0, "delay_max_seconds": 0.0, "respect_robots_txt": True})
            shop_cfg = {
                "id": "shop-1",
                "base_url": srv.base_url,
                "currency": "VND",
                "collections": [
                    {"path": "/collections/ao-thun", "category": "ao-thun", "gender": "nam"},
                    {"path": "/collections/vay-dam", "category": "vay-dam", "gender": "nữ"},
                ],
            }
            ckpt = storage.load_checkpoint("shop-1")
            scraper = ShopOneScraper(
                shop_cfg,
                http,
                ckpt,
                on_product=storage.append_raw_product,
                on_checkpoint=lambda s: storage.save_checkpoint("shop-1", s),
            )
            res = scraper.scrape(limit=20)
            self.assertEqual(res["used_tier"], "tier1_json")
            self.assertFalse(res["blocked"])
            self.assertFalse(any("sitemap" in p for p in requests_seen), "Tier 1 stopped before sitemap fallback")

            deduped = storage.load_all_raw_products()
            self.assertEqual(len(deduped), 2)  # duplicate (name + shop) removed!

            files = storage.export_outputs(deduped)
            self.assertTrue(files["products_json"].exists())
            self.assertTrue(files["products_csv"].exists())
            self.assertTrue(files["categories_json"].exists())

            with files["products_csv"].open("r", encoding="utf-8-sig") as f:
                rows = list(csv.DictReader(f))
            self.assertEqual(len(rows), 2)

            dl = storage.download_product_images(deduped, http, max_size_px=800)
            self.assertEqual(dl["downloaded"], 2)
            saved_imgs = list((Path(tmp) / "images" / "shop-1").glob("*.jpg"))
            self.assertEqual(len(saved_imgs), 2)
            with Image.open(saved_imgs[0]) as resized:
                self.assertLessEqual(max(resized.size), 800)

            validation = validate_products(deduped, check_images=True)
            self.assertTrue(validation["valid"])
            self.assertEqual(validation["dead_images"], [])

    def test_tier3_sitemap_respects_robots_txt_and_429_stops_immediately(self):
        requested_paths: list[str] = []

        class SitemapAndBlockHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                return

            def do_GET(self):
                requested_paths.append(self.path)
                if self.path == "/robots.txt":
                    body = b"User-agent: *\nDisallow: /products/blocked-by-robots\n"
                    self.send_response(200)
                    self.send_header("Content-Type", "text/plain")
                    self.end_headers()
                    self.wfile.write(body)
                    return

                if self.path == "/sitemap.xml":
                    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
                    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                      <url><loc>http://127.0.0.1:{self.server.server_address[1]}/products/blocked-by-robots</loc></url>
                      <url><loc>http://127.0.0.1:{self.server.server_address[1]}/products/valid-jacket</loc></url>
                    </urlset>"""
                    self.send_response(200)
                    self.send_header("Content-Type", "application/xml")
                    self.end_headers()
                    self.wfile.write(xml.encode("utf-8"))
                    return

                if self.path == "/products/valid-jacket":
                    html = """<!doctype html><html><head>
                    <script type="application/ld+json">
                    {
                      "@context": "https://schema.org/",
                      "@type": "Product",
                      "name": "Áo khoác Bomber Unisex",
                      "description": "Áo khoác dù 2 lớp chống gió",
                      "offers": {"@type": "Offer", "price": "599000", "priceCurrency": "VND", "availability": "https://schema.org/InStock"}
                    }
                    </script></head><body><h1>Áo khoác Bomber Unisex</h1></body></html>"""
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.end_headers()
                    self.wfile.write(html.encode("utf-8"))
                    return

                self.send_response(404)
                self.end_headers()

        with MockShopServer(SitemapAndBlockHandler) as srv, tempfile.TemporaryDirectory() as tmp:
            storage = ScraperStorage(Path(tmp))
            http = PoliteHttpClient({"delay_min_seconds": 0.0, "delay_max_seconds": 0.0, "respect_robots_txt": True})
            shop_cfg = {
                "id": "sitemap-shop",
                "base_url": srv.base_url,
                "currency": "VND",
                "product_url_patterns": ["/products/"],
            }
            scraper = ShopOneScraper(
                shop_cfg,
                http,
                storage.load_checkpoint("sitemap-shop"),
                on_product=storage.append_raw_product,
                on_checkpoint=lambda s: storage.save_checkpoint("sitemap-shop", s),
            )
            res = scraper.scrape(limit=10)
            self.assertEqual(res["used_tier"], "tier3_sitemap")
            self.assertNotIn("/products/blocked-by-robots", requested_paths)
            self.assertEqual(len(res["products"]), 1)
            self.assertEqual(res["products"][0]["category"], "ao-khoac")
            self.assertEqual(res["products"][0]["gender"], "unisex")

        # Now verify 429 hard stop without retrying
        hit_counter = 0

        class RateLimitedHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                return

            def do_GET(self):
                nonlocal hit_counter
                if self.path == "/robots.txt":
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b"User-agent: *\nAllow: /\n")
                    return
                hit_counter += 1
                self.send_response(429)
                self.end_headers()

        with MockShopServer(RateLimitedHandler) as blocked_srv, tempfile.TemporaryDirectory() as tmp:
            storage = ScraperStorage(Path(tmp))
            http = PoliteHttpClient({"delay_min_seconds": 0.0, "delay_max_seconds": 0.0, "max_retries": 3})
            scraper = ShopOneScraper(
                {"id": "blocked-shop", "base_url": blocked_srv.base_url},
                http,
                storage.load_checkpoint("blocked-shop"),
                on_checkpoint=lambda s: storage.save_checkpoint("blocked-shop", s),
            )
            res = scraper.scrape(limit=10)
            self.assertTrue(res["blocked"])
            self.assertEqual(hit_counter, 1, "429 must stop shop immediately without retrying")

    def test_resume_from_checkpoint_continues_pending_urls_without_duplicates(self):
        class TwoProductHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                return

            def do_GET(self):
                if self.path == "/robots.txt":
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(b"User-agent: *\nAllow: /\n")
                    return
                if self.path == "/sitemap.xml":
                    port = self.server.server_address[1]
                    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
                    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                      <url><loc>http://127.0.0.1:{port}/products/quan-jean-1</loc></url>
                      <url><loc>http://127.0.0.1:{port}/products/quan-short-2</loc></url>
                    </urlset>"""
                    self.send_response(200)
                    self.send_header("Content-Type", "application/xml")
                    self.end_headers()
                    self.wfile.write(xml.encode("utf-8"))
                    return
                if self.path == "/products/quan-jean-1":
                    html = '<script type="application/ld+json">{"@type":"Product","name":"Quần Jean Ống Đứng","offers":{"@type":"Offer","price":"399000"}}</script>'
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html")
                    self.end_headers()
                    self.wfile.write(html.encode("utf-8"))
                    return
                if self.path == "/products/quan-short-2":
                    html = '<script type="application/ld+json">{"@type":"Product","name":"Quần Short Kaki Nam","offers":{"@type":"Offer","price":"229000"}}</script>'
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html")
                    self.end_headers()
                    self.wfile.write(html.encode("utf-8"))
                    return
                self.send_response(404)
                self.end_headers()

        with MockShopServer(TwoProductHandler) as srv, tempfile.TemporaryDirectory() as tmp:
            storage = ScraperStorage(Path(tmp))
            http = PoliteHttpClient({"delay_min_seconds": 0.0, "delay_max_seconds": 0.0})
            shop_cfg = {"id": "resume-shop", "base_url": srv.base_url, "product_url_patterns": ["/products/"]}

            # Pass 1: collect only 1 product (simulating interrupted batch)
            s1 = ShopOneScraper(
                shop_cfg,
                http,
                storage.load_checkpoint("resume-shop", resume=True),
                on_product=storage.append_raw_product,
                on_checkpoint=lambda st: storage.save_checkpoint("resume-shop", st),
            )
            r1 = s1.scrape(limit=1)
            self.assertEqual(len(r1["products"]), 1)

            # Pass 2: resume remaining pending URL
            s2 = ShopOneScraper(
                shop_cfg,
                http,
                storage.load_checkpoint("resume-shop", resume=True),
                on_product=storage.append_raw_product,
                on_checkpoint=lambda st: storage.save_checkpoint("resume-shop", st),
            )
            r2 = s2.scrape(limit=1)
            self.assertEqual(len(r2["products"]), 1)

            all_items = storage.load_all_raw_products()
            self.assertEqual(len(all_items), 2)
            self.assertEqual({x["category"] for x in all_items}, {"quan-jean", "quan-short"})


if __name__ == "__main__":
    unittest.main()
