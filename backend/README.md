# T-clothes Image Processing API (`backend/`)

API Node.js độc lập dùng `sharp` xử lý ảnh sản phẩm thời trang và thiết kế theo kiến trúc đa cửa hàng (multi-shop).

## Tính năng

- Kiểm tra độ mờ/độ phân giải (regional Variance of Laplacian) và trả cảnh báo khi ảnh mờ hoặc độ phân giải thấp.
- Làm nét ảnh vải/chi tiết trang phục (`sharpen`).
- Tách nền ảnh (`removeBackground`) với kiến trúc provider dễ thay thế (mặc định dùng thuật toán border-flood matting, có thể nối API tách nền AI bên ngoài qua `BG_REMOVAL_API_URL`).
- Tạo nền mới chuẩn studio (`white`, `light-gray`, `beige`, `minimal-studio`) kèm bóng chân sản phẩm tự nhiên.
- Gắn watermark/logo góc ảnh theo từng shop (mặc định `"Tclothes"`, hỗ trợ 4 góc `top-left`, `top-right`, `bottom-left`, `bottom-right`).

## Endpoint chính

- `GET /api/health`
- `GET /api/shops/:shopId/image-presets`
- `POST /api/images/process` (hoặc `POST /api/shops/:shopId/images/process`)
  - Nhận `multipart/form-data` (`image`, `sharpen`, `removeBackground`, `replaceBackground`, `backgroundStyle`, `addLogo`, `logoPosition`, `shopId`, `shopName`, `logoText`) hoặc `application/json`.

## Mở rộng cho nhiều shop

Thêm cấu hình shop mới trong `src/config/shops.js` (hoặc gọi `registerShopConfig(...)` từ DB cửa hàng): mỗi shop có thể tùy biến `logoText`, màu nhận diện `accentColor`, danh sách kiểu nền được phép, ngưỡng cảnh báo mờ và kích thước tối đa mà không cần sửa UI hay pipeline xử lý.

## Chạy local & test

```powershell
npm --prefix backend install
npm --prefix backend run dev
npm --prefix backend test
```
