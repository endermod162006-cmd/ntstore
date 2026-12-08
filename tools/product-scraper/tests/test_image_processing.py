"""Offline tests for Step 2: download cache, image filtering, pHash dedup, 4:5 canvas, adaptive watermark, rebranding & validation."""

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

from PIL import Image, ImageDraw

SCRAPER_ROOT = Path(__file__).resolve().parents[1]
if str(SCRAPER_ROOT) not in sys.path:
    sys.path.insert(0, str(SCRAPER_ROOT))

from branding import BRAND_NAME, ProductBrander  # noqa: E402
from image_pipeline import LogoWatermarker  # noqa: E402
from politeness import PoliteHttpClient  # noqa: E402
from process_images import run_step2  # noqa: E402
from validate_images import validate_step2_outputs  # noqa: E402


def encode_png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def make_garment_photo(*, width: int = 900, height: int = 700, bg_color=(242, 244, 243), shirt_color=(15, 118, 92)) -> bytes:
    img = Image.new("RGB", (width, height), bg_color)
    draw = ImageDraw.Draw(img)
    cx, cy = width // 2, height // 2
    draw.rectangle([cx - width // 4, cy - height // 3, cx + width // 4, cy + height // 3], fill=shirt_color)
    draw.ellipse([cx - 35, cy - height // 3 - 10, cx + 35, cy - height // 3 + 25], fill=bg_color)
    draw.line([cx - 60, cy, cx + 60, cy], fill=(255, 255, 255), width=6)
    return encode_png(img)


def make_dark_corner_jacket_photo() -> bytes:
    # Dark black full-bleed backdrop so bottom-right & top-right corners trigger adaptive white watermark
    return make_garment_photo(width=600, height=800, bg_color=(24, 26, 28), shirt_color=(60, 72, 84))


class MockImageServer:
    def __init__(self, handler_cls: type[BaseHTTPRequestHandler]):
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
        self.port = self.httpd.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def __enter__(self) -> "MockImageServer":
        self.thread.start()
        return self

    def __exit__(self, *_args) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()


class Step2PipelineTests(unittest.TestCase):
    def test_rebranding_strips_shop_skus_emojis_trims_middle_and_resolves_duplicates(self):
        brander = ProductBrander(brand_blacklist=["Yody", "Coolmate"], max_name_length=70)

        p1, m1 = brander.rebrand(
            {
                "id": "p-1",
                "name": "🔥 [SKU: YD-9921] Áo Sơ Mi Oxford Trắng Yody Cao Cấp",
                "brand": "Yody",
                "description": "Áo Sơ Mi Yody mã SP12345 vải cotton ✨",
                "colors": ["Trắng"],
                "source_shop": "yody-vn",
                "source_url": "https://yody.vn/p1",
                "images": ["https://yody.vn/1.jpg"],
            }
        )
        self.assertEqual(p1["name"], "Áo Sơ Mi Oxford Trắng Cao Cấp T-clothes")
        self.assertEqual(p1["brand"], BRAND_NAME)
        self.assertNotIn("Yody", p1["description"])
        self.assertNotIn("SP12345", p1["description"])
        self.assertNotIn("source_shop", p1)
        self.assertNotIn("source_url", p1)
        self.assertEqual(m1["source_shop"], "yody-vn")

        # Exact same base title with color differentiator -> adds color before suffix
        p2, _ = brander.rebrand(
            {
                "id": "p-2",
                "name": "Áo Thun Basic",
                "colors": ["Đen"],
                "source_shop": "shop-1",
                "source_url": "https://s1.local/p2",
            }
        )
        p3, _ = brander.rebrand(
            {
                "id": "p-3",
                "name": "Áo Thun Basic",
                "colors": ["Đen"],
                "source_shop": "shop-1",
                "source_url": "https://s1.local/p3",
            }
        )
        p4, _ = brander.rebrand(
            {
                "id": "p-4",
                "name": "Áo Thun Basic",
                "colors": ["Đen"],
                "source_shop": "shop-1",
                "source_url": "https://s1.local/p4",
            }
        )
        self.assertEqual(p2["name"], "Áo Thun Basic T-clothes")
        self.assertEqual(p3["name"], "Áo Thun Basic Đen T-clothes")
        self.assertEqual(p4["name"], "Áo Thun Basic 2 T-clothes")
        self.assertEqual(len({p2["slug"], p3["slug"], p4["slug"]}), 3)

        # Very long name trimmed cleanly in the middle while preserving suffix <= 70
        p_long, _ = brander.rebrand(
            {
                "id": "p-long",
                "name": "Áo Khoác Bomber Hai Lớp Chống Thấm Nước Siêu Nhẹ Phối Túi Hộp Phong Cách Hàn Quốc Trẻ Trung",
                "source_shop": "shop-1",
                "source_url": "https://s1.local/long",
            }
        )
        self.assertLessEqual(len(p_long["name"]), 70)
        self.assertTrue(p_long["name"].endswith(" T-clothes"))

    def test_fallback_text_logo_created_when_asset_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            missing_logo = Path(tmp) / "assets" / "tclothes-logo.png"
            wm = LogoWatermarker(logo_path=missing_logo)
            self.assertTrue(wm.used_fallback_logo)
            dark_canvas = Image.new("RGB", (800, 1000), (20, 20, 20))
            stamped, variant = wm.stamp(dark_canvas, position="bottom-right")
            self.assertEqual(variant, "white")
            self.assertEqual(stamped.size, (800, 1000))

    def test_full_step2_download_filter_phash_watermark_reprocess_and_validate(self):
        img_light = make_garment_photo(width=900, height=700)
        img_light_dup = make_garment_photo(width=900, height=700)
        img_dark = make_dark_corner_jacket_photo()
        img_small = make_garment_photo(width=300, height=500)
        img_banner = make_garment_photo(width=1000, height=420)  # min_side >= 400, ratio 2.38 > 2.0

        hits = []

        class ImgHostHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                return

            def do_GET(self):
                hits.append(self.path)
                routes = {
                    "/robots.txt": (200, "text/plain", b"User-agent: *\nAllow: /\n"),
                    "/img/light-1.png": (200, "image/png", img_light),
                    "/img/light-dup.png": (200, "image/png", img_light_dup),
                    "/img/dark-1.png": (200, "image/png", img_dark),
                    "/img/small.png": (200, "image/png", img_small),
                    "/img/wide-ratio-check.png": (200, "image/png", img_banner),
                    "/img/bang-size-chart.png": (200, "image/png", img_light),
                    "/img/custom-skip-promo.png": (200, "image/png", img_light),
                }
                if self.path in routes:
                    code, ctype, body = routes[self.path]
                    self.send_response(code)
                    self.send_header("Content-Type", ctype)
                    self.end_headers()
                    self.wfile.write(body)
                    return
                self.send_response(404)
                self.end_headers()

        with MockImageServer(ImgHostHandler) as srv, tempfile.TemporaryDirectory() as tmp:
            base_dir = Path(tmp)
            data_dir = base_dir / "data"
            assets_dir = base_dir / "assets"
            data_dir.mkdir(parents=True, exist_ok=True)
            assets_dir.mkdir(parents=True, exist_ok=True)

            # Copy official logo from workspace into temp test workspace
            real_logo = SCRAPER_ROOT / "assets" / "tclothes-logo.png"
            (assets_dir / "tclothes-logo.png").write_bytes(real_logo.read_bytes())

            input_products = [
                {
                    "id": "p-good-1",
                    "name": "Áo Sơ Mi Oxford Trắng Coolmate",
                    "slug": "ao-so-mi-oxford-trang",
                    "brand": "Coolmate",
                    "category": "ao-so-mi",
                    "gender": "nam",
                    "price": 299000,
                    "currency": "VND",
                    "description": "Chất liệu Oxford Coolmate",
                    "colors": ["Trắng"],
                    "sizes": ["M", "L"],
                    "images": [
                        f"{srv.base_url}/img/light-1.png",
                        f"{srv.base_url}/img/light-dup.png",       # rejected by pHash dup
                        f"{srv.base_url}/img/bang-size-chart.png", # rejected pre-download by URL token
                        f"{srv.base_url}/img/custom-skip-promo.png", # rejected by skip_url_patterns
                        f"{srv.base_url}/img/small.png",           # rejected < 400px
                    ],
                    "main_image": f"{srv.base_url}/img/light-1.png",
                    "source_shop": "coolmate",
                    "source_url": f"{srv.base_url}/p-good-1",
                    "scraped_at": "2026-12-09T00:00:00Z",
                },
                {
                    "id": "p-dark-2",
                    "name": "Áo Khoác Bomber Đen",
                    "slug": "ao-khoac-bomber-den",
                    "brand": None,
                    "category": "ao-khoac",
                    "gender": "unisex",
                    "price": 599000,
                    "currency": "VND",
                    "description": "Áo khoác dù",
                    "colors": ["Đen"],
                    "sizes": ["L"],
                    "images": [f"{srv.base_url}/img/dark-1.png"],
                    "main_image": f"{srv.base_url}/img/dark-1.png",
                    "source_shop": "shop-1",
                    "source_url": f"{srv.base_url}/p-dark-2",
                    "scraped_at": "2026-12-09T00:00:00Z",
                },
                {
                    "id": "p-removed-3",
                    "name": "Quần Short Lỗi Ảnh",
                    "slug": "quan-short-loi",
                    "brand": "ShopA",
                    "category": "quan-short",
                    "price": 199000,
                    "currency": "VND",
                    "images": [f"{srv.base_url}/img/wide-ratio-check.png"],
                    "main_image": f"{srv.base_url}/img/wide-ratio-check.png",
                    "source_shop": "shop-1",
                    "source_url": f"{srv.base_url}/p-removed-3",
                    "scraped_at": "2026-12-09T00:00:00Z",
                },
            ]
            input_path = data_dir / "products.json"
            input_path.write_text(json.dumps(input_products, ensure_ascii=False), encoding="utf-8")

            cfg = {
                "project": {"output_dir": "data", "images_dir": "images", "images_raw_dir": "images_raw", "images_processed_dir": "images/tclothes", "review_dir": "review"},
                "politeness": {"delay_min_seconds": 0.0, "delay_max_seconds": 0.0, "max_concurrency": 2, "respect_robots_txt": True},
                "image_filter": {"max_images_per_product": 5, "min_short_side_px": 400, "min_aspect_ratio": 0.4, "max_aspect_ratio": 2.0, "phash_max_distance": 4, "skip_url_patterns": ["custom-skip"]},
                "image_output": {"canvas_width": 800, "canvas_height": 1000, "thumb_width": 300, "thumb_height": 375, "pad_color": "#FFFFFF", "jpeg_quality": 85},
                "logo": {"path": "assets/tclothes-logo.png", "position": "bottom-right", "width_ratio": 0.16, "margin_ratio": 0.03, "opacity": 0.85, "dark_luminance_threshold": 130},
                "branding": {"brand_name": "T-clothes", "max_name_length": 70, "brand_blacklist": ["Coolmate"]},
            }

            client = PoliteHttpClient(cfg["politeness"])
            summary = run_step2(
                base_dir=base_dir,
                config=cfg,
                input_path=input_path,
                export_webp=True,
                http_client=client,
            )

            self.assertEqual(summary["kept_count"], 2)
            self.assertEqual(summary["removed_count"], 1)
            self.assertEqual(summary["manifest_count"], 2)
            self.assertNotIn("/img/bang-size-chart.png", hits, "forbidden URL token must skip before HTTP GET")
            self.assertNotIn("/img/custom-skip-promo.png", hits, "skip_url_patterns must skip before HTTP GET")
            self.assertGreaterEqual(summary["filter_reasons"].get("duplicate_phash", 0), 1)
            self.assertGreaterEqual(summary["filter_reasons"].get("min_side_lt_400", 0), 1)
            self.assertGreaterEqual(summary["filter_reasons"].get("bad_aspect_ratio", 0), 1)

            manifest = json.loads((data_dir / "images_manifest.json").read_text(encoding="utf-8"))
            dark_entry = next(m for m in manifest if m["product_id"] == "p-dark-2")
            self.assertEqual(dark_entry["logo_variant"], "white")
            self.assertTrue(dark_entry["webp_path"] and (base_dir / dark_entry["webp_path"]).exists())

            # Validate canvas 800x1000 and thumb 300x375 dimensions
            with Image.open(base_dir / dark_entry["output_path"]) as im_full:
                self.assertEqual(im_full.size, (800, 1000))
            with Image.open(base_dir / dark_entry["thumb_path"]) as im_thumb:
                self.assertEqual(im_thumb.size, (300, 375))

            # Validate contact sheet generated
            self.assertTrue((base_dir / "review" / "contact_sheet_1.jpg").exists())

            # Validate CSV + validator pass cleanly
            with (data_dir / "products.csv").open("r", encoding="utf-8-sig") as f:
                rows = list(csv.DictReader(f))
            self.assertEqual(len(rows), 2)
            self.assertNotIn("source_shop", rows[0])

            val_report = validate_step2_outputs(base_dir, data_dir=data_dir)
            self.assertTrue(val_report["valid"], msg=f"Validation errors: {val_report['errors']}")

            # Test --reprocess from images_raw/ cache with top-right logo position (0 new HTTP downloads!)
            hits_before_reprocess = len(hits)
            reprocess_summary = run_step2(
                base_dir=base_dir,
                config=cfg,
                input_path=input_path,
                logo_position_override="top-right",
                reprocess=True,
                http_client=client,
            )
            self.assertEqual(reprocess_summary["download_stats"]["downloaded"], 0)
            self.assertGreater(reprocess_summary["download_stats"]["cached"], 0)
            self.assertEqual(len(hits), hits_before_reprocess, "--reprocess should reuse images_raw cache cleanly")

            manifest2 = json.loads((data_dir / "images_manifest.json").read_text(encoding="utf-8"))
            self.assertTrue(all(m["logo_position"] == "top-right" for m in manifest2))
            self.assertTrue(validate_step2_outputs(base_dir, data_dir=data_dir)["valid"])


if __name__ == "__main__":
    unittest.main()
