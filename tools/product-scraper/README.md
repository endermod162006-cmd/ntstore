# T-clothes Demo Product Scraper (`tools/product-scraper`)

Bộ công cụ Python gồm **2 bước** để thu thập dữ liệu sản phẩm quần áo công khai từ các shop thời trang online và chuẩn hóa thành bộ dữ liệu mẫu mang thương hiệu **T-clothes** (chỉ dùng cho website demo, **không dùng thương mại**).

## Danh mục demo ngày 14/12/2026

[Bảng đối chiếu 80 sản phẩm](catalog-2026-12-14.csv) ghi nguồn ảnh, prompt ImageGen, giá bán, cách tính giảm giá và tồn mẫu ban đầu theo cỡ. 32 mẫu cũ giữ giá. Trong 48 mẫu mới, 24 mẫu dùng giá bán và giá gốc trên trang nguồn, 24 mẫu chỉ có một mức giá nên áp dụng giảm 10% cho demo. Cỡ và số lượng là dữ liệu mô phỏng tại T-clothes. Ảnh tham khảo từ bên thứ ba chỉ dùng cho đồ án, cần xác minh quyền trước khi sử dụng thương mại.

Storefront có cấu hình Supabase đọc dữ liệu từ database và bucket `product-images`. Quản lý tồn theo SKU trong trang quản trị. Bản development không cấu hình Supabase dùng `frontend/src/data/demoCatalog.json` và `frontend/public/catalog/`. Tệp CSV là bản ghi ban đầu, không dùng để đặt lại số tồn sau khi phát sinh đơn hàng.

## Cấu trúc thư mục

```text
tools/product-scraper/
├── assets/
│   ├── tclothes-logo.png          # Logo T-clothes nền trong suốt (tự tạo chữ tạm nếu thiếu)
│   └── tclothes-logo-white.png    # (Tùy chọn) Logo trắng khi đặt trên vùng ảnh nền tối
├── config.yaml                    # Cấu hình politeness, danh mục, image_filter, logo & branding
├── main.py                        # Bước 1: CLI thu thập, resume & xuất data/products.json thô
├── validate.py                    # Bước 1: Kiểm tra dữ liệu thô & ảnh sống/chết
├── normalize.py                   # Bước 1: Chuẩn hóa schema 23 trường
├── politeness.py                  # Dùng chung: robots.txt, delay 1–3s, backoff, dừng khi gặp 403/429/CAPTCHA
├── storage.py                     # Bước 1: Checkpoint/resume, chống trùng, xuất JSON/CSV
├── branding.py                    # Bước 2: Đổi tên sang T-clothes, bỏ tên shop/SKU gốc, tách source_map
├── image_pipeline.py              # Bước 2: Tải cache images_raw, lọc pHash/tỉ lệ/size, canvas 4:5, logo, contact sheet
├── process_images.py              # Bước 2 CLI: Xử lý ảnh, gắn logo, đổi tên & xuất báo cáo
├── validate_images.py             # Bước 2 Validator: Kiểm tra 100% tên, file ảnh, watermark & slug
├── scrapers/
│   ├── __init__.py                # Registry ánh xạ shop config -> module
│   ├── base.py                    # Waterfall 4 tầng: JSON -> JSON-LD/OG -> Sitemap+BS4 -> Playwright
│   └── shop_one.py                # Module hoàn chỉnh cho Shop #1
├── images_raw/<shop>/             # Cache ảnh gốc tải về (không bao giờ gắn logo chồng lên đây)
├── images/tclothes/               # Ảnh chuẩn hóa 800x1000 (.jpg/.webp) & thumbs/ (300x375)
├── review/                        # Lưới ảnh contact_sheet_<n>.jpg (5x4) có mã ID để duyệt tay
├── data/                          # products.json, products.csv, categories.json, images_manifest.json, source_map.json, removed_products.json
└── tests/                         # Bộ test offline (mock HTTP server) cho Bước 1 & Bước 2
```

## Cài đặt

```powershell
cd tools\product-scraper
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

> Lưu ý trên Windows: nếu `python` mặc định trỏ tới MSYS2, dùng `py -3.12 -m venv .venv` để tạo đúng môi trường CPython (đã cài sẵn thư viện tương ứng trong `tools/product-scraper/.venv`).

Nếu gặp web bắt buộc render JavaScript (Tier 4 ở Bước 1):

```powershell
pip install playwright
playwright install chromium
```

## Bước 1: Thu thập dữ liệu thô (`main.py`)

1. Điền `base_url` thật cho `shop-1` trong `config.yaml` (hoặc truyền `--url` trực tiếp).
2. Chạy thử 50 sản phẩm đầu tiên và kiểm tra dữ liệu:

```powershell
python main.py --shop shop-1 --url https://shop-cua-ban.vn --limit 50
python validate.py --input data/products.json
```

Chạy tiếp khi bị gián đoạn (tự động resume) hoặc xóa checkpoint cũ với `--reset`:

```powershell
python main.py --shop shop-1 --limit 300
python main.py --shop shop-1 --reset
```

## Bước 2: Tải ảnh gốc, lọc, chuẩn hóa 4:5, gắn logo & đổi tên T-clothes (`process_images.py`)

1. Chạy thử với **20 sản phẩm đầu tiên** (`--limit 20`):

```powershell
python process_images.py --limit 20
python validate_images.py
```

2. Mở thư mục `review/contact_sheet_*.jpg` (lưới 5×4 có ghi rõ `id` sản phẩm) để duyệt nhanh và phát hiện nếu còn sót ảnh mang watermark shop gốc. Nếu cần bỏ thêm URL ảnh rác, thêm vào `image_filter.skip_url_patterns` trong `config.yaml`.

3. Các tùy chọn CLI của Bước 2:

```powershell
# Xử lý riêng 1 shop, đổi vị trí logo lên góc trên phải và xuất thêm .webp
python process_images.py --shop shop-1 --limit 20 --position top-right --webp

# Đổi logo hoặc vị trí logo xong → xử lý lại toàn bộ từ cache images_raw/ (không cần tải lại, không gắn chồng logo)
python process_images.py --reprocess --position bottom-right

# Chạy toàn bộ sản phẩm sau khi kiểm tra ổn ở bước --limit 20
python process_images.py
python validate_images.py
```

### Danh sách file đầu ra sau Bước 2

- `data/products.json` & `data/products.csv`: Dữ liệu sạch để hiển thị cho website demo (`brand: "T-clothes"`, tên kết thúc `" T-clothes"` tối đa 70 ký tự, `images[]`/`main_image` trỏ về `images/tclothes/...`, có `thumbnail`, đã bỏ `source_shop`/`source_url`).
- `data/source_map.json`: Lưu riêng thông tin đối chiếu nguồn (`source_shop`, `source_url`, tên gốc, URL ảnh gốc).
- `data/products_source.json`: Bản sao dữ liệu thô đầu vào dùng làm nguồn khi chạy `--reprocess`.
- `data/images_manifest.json`: Chi tiết từng ảnh (`raw_path`, `output_path`, `thumb_path`, kích thước, `phash`, `watermarked: true`).
- `data/removed_products.json`: Các sản phẩm bị loại vì không còn ảnh hợp lệ kèm lý do từng ảnh.
- `review/contact_sheet_<n>.jpg`: Ảnh lưới 5×4 để duyệt thủ công trước khi đưa lên demo.

## Quy tắc tuân thủ

- Chỉ dùng dữ liệu công khai làm dữ liệu mẫu cho website demo, không sử dụng thương mại.
- Luôn kiểm tra `robots.txt`, random delay `1–3` giây, tối đa `1–2` request đồng thời, tự dừng shop nếu gặp `403`, `429` hoặc CAPTCHA.
- Tuyệt đối không dùng kỹ thuật inpainting/che xóa logo shop gốc; các ảnh có logo shop khác chỉ được duyệt thủ công qua `review/contact_sheet_*.jpg` và loại bằng `skip_url_patterns`.
