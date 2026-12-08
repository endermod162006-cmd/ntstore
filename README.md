# T-clothes

Website thương mại điện tử thời trang cho cả gia đình. Repository hiện có storefront React/Vite, giao diện tài khoản/quản trị, nền tảng xác thực Supabase Auth và phân quyền RBAC/RLS.

> **Trạng thái:** mã nguồn có storefront với banner quản trị, cart Guest/Customer, checkout COD + mã giảm giá, hồ sơ/địa chỉ/yêu thích/đơn hàng/reviews Customer; màn quản lý catalog, SKU, tồn kho, đơn hàng, Staff, doanh thu, cài đặt liên hệ, audit và chat; cùng Auth/RBAC/RLS/RPC/Edge Functions. Các luồng cần Supabase. Migrations, email, Google OAuth, Storage upload, realtime và Edge Functions chưa được triển khai/xác minh trên project live. Xem [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) để biết giới hạn chính xác.

## Chạy frontend

Yêu cầu Node.js 20.19+ hoặc 22.12+.

Chọn một trong hai cách dưới đây và giữ nguyên thư mục làm việc tương ứng:

```powershell
# Cách 1 — chạy đồng thời cả frontend + backend xử lý ảnh từ thư mục gốc
npm --prefix frontend ci
npm --prefix backend install
npm run dev
```

```powershell
# Cách 2 — chạy trực tiếp bên trong frontend
cd frontend
npm ci
npm run dev
```

Không cần tạo `.env.local` để chạy local. Development hiển thị catalog minh họa có nhãn và Guest cart lưu trong trình duyệt. Đăng nhập, tài khoản, yêu thích, đặt hàng và trang quản trị cần Supabase đã cấu hình cùng migrations; Vercel chỉ cần khi deploy. Mở địa chỉ Vite hiển thị trong terminal (mặc định `http://127.0.0.1:5173`).

Chỉ khởi động một Vite server cho repository. Nếu terminal báo `Found another Vite dev process`, server đã chạy ở URL được báo trong lỗi; mở URL đó hoặc nhấn `Ctrl+C` trong terminal đang chạy server trước khi khởi động lại. Không chạy `npm --prefix frontend ci` sau khi đã `cd frontend`; tại đó hãy dùng `npm ci`.

Để bật các luồng cần Supabase, sao chép `frontend/.env.example` thành `frontend/.env.local`, điền URL và publishable key thật, rồi chạy migrations theo [hướng dẫn triển khai](docs/deployment/supabase-vercel.md). Không dùng các giá trị mẫu trong file `.env.example` làm credentials.

### Lệnh phát triển

```powershell
npm run dev
npm test
npm run build
npm run preview
```

Các lệnh trên chạy từ thư mục gốc và được chuyển tiếp tới `frontend/`. Có thể chạy trực tiếp trong `frontend/` nếu muốn.

`npm test` chạy unit test JavaScript bằng Node test runner. Build hiện cảnh báo bundle client lớn hơn 500 kB do Supabase SDK/UI đang nằm trong entry bundle; chưa ảnh hưởng build thành công.

## Công nghệ

- Frontend: React 19, Vite 8, CSS Variables, Lucide React, React Router 7.
- Backend xử lý ảnh riêng (`backend/`): Node.js ESM, `sharp` cho kiểm tra độ mờ, làm nét, tách nền, thay nền studio và gắn watermark đa shop (`/api/images/process`).
- Identity/Auth: Supabase Auth (email/mật khẩu, Google OAuth, xác minh email, reset password).
- Database/authorization: Supabase PostgreSQL, RBAC, RLS và SQL RPC.
- Server-only operations: Supabase Edge Functions cho mời Staff và bootstrap Owner.
- Hosting mục tiêu: Vercel cho `frontend/`, Supabase cho auth/database/functions.

Stack này giữ React/Vite và CSS system hiện tại. API xử lý ảnh sản phẩm chạy riêng trong `backend/` (Vite proxy `/api` khi dev local hoặc cấu hình `VITE_IMAGE_API_URL`); các endpoint phân quyền tài khoản giữ nguyên ở Supabase Edge Functions.

## Authentication và phân quyền

Đăng ký công khai chỉ tạo vai trò `CUSTOMER`. Không có role selector trên form. Staff được Owner mời qua `/management/staff`; Owner đầu tiên được khởi tạo một lần bằng function quản trị có secret. Route UI kiểm tra permission; PostgreSQL RLS và Edge Function kiểm tra lại ở server.

| Route | Quyền |
|---|---|
| `/`, `/dang-nhap`, `/dang-ky`, `/quen-mat-khau` | Công khai |
| `/auth/callback`, `/reset-password` | Session do Supabase Auth xác minh |
| `/account` | `account.access` |
| `/account/profile` | `profile.view.own` |
| `/account/orders`, `/account/favorites`, `/account/messages`, `/account/addresses` | `order.view.own`, `favorite.manage`, `chat.send`, `customer.address.manage` |
| `/management` | `management.access` |
| `/management/products`, `/inventory`, `/orders`, `/messages` | `product.view`, `inventory.view`, `order.manage`, `chat.view.assigned` |
| `/management/categories`, `/staff`, `/banners`, `/promotions`, `/reports`, `/settings`, `/audit-logs` | Quyền riêng theo chức năng, xem architecture guide |

Danh sách route đầy đủ, mapping role và giới hạn module: [docs/architecture/auth-rbac.md](docs/architecture/auth-rbac.md).

## Supabase/Auth setup

Hướng dẫn đầy đủ: [docs/deployment/supabase-vercel.md](docs/deployment/supabase-vercel.md).

Tóm tắt:

1. Tạo Supabase project và điền hai biến `VITE_SUPABASE_*` trong `frontend/.env.local`.
2. Cài Supabase CLI, chạy `supabase login`, `supabase link --project-ref <project-ref>`, rồi `supabase db push`.
3. Cấu hình URL allow list, email/SMTP và (nếu dùng) Google provider trong Supabase Auth.
4. Deploy các function `auth-context`, `staff-invitations`, `bootstrap-owner`; thiết lập `APP_URL`, `ALLOWED_ORIGINS`, `OWNER_BOOTSTRAP_SECRET` bằng Supabase secrets.
5. Gọi bootstrap một lần để mời Owner đầu tiên. Owner mời Staff từ trang quản trị.

Catalog mặc định dùng public Storage bucket `product-images` để hiển thị ảnh từ `product_images.storage_path`. Có thể đổi tên bucket bằng `VITE_SUPABASE_PRODUCT_BUCKET`; giao diện quản trị sản phẩm hỗ trợ tải ảnh qua studio xử lý ảnh (`ProductImageProcessorModal`) kết nối API `backend/`, kèm migration `20261209000200_storage_product_images_rls.sql` phân quyền upload Storage theo cửa hàng. Guest cart lưu cục bộ trên trình duyệt; sau đăng nhập, dòng SKU hợp lệ được gộp vào cart database. Checkout tạo đơn COD và xác minh mã giảm giá phía database; thanh toán online chưa kết nối.

Không commit `.env.local`. Không đưa service-role key, OAuth client secret hoặc bootstrap secret vào frontend, `VITE_*`, README hay Git.

## Giao diện và màu sắc

- Color tokens: [frontend/src/styles/tokens.css](frontend/src/styles/tokens.css).
- Quy chuẩn: [frontend/COLOR_SYSTEM.md](frontend/COLOR_SYSTEM.md).
- Chỉ dùng logo T-clothes trong giao diện; logo trong suốt nằm ở `frontend/src/assets/brand/`.

## Cấu trúc dự án

Xem cây thư mục và trạng thái từng module tại [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md). Quy tắc triển khai cho AI/lập trình viên nằm trong [AGENT.md](AGENT.md).

## Kiểm tra trước khi vận hành

Hiện đã chạy được trong repository:

- `npm test`: kiểm tra permission helpers, role helpers, chặn open redirect và validate đăng nhập/đăng ký.
- `npm run build`: kiểm tra compile production.

Chưa thể xác nhận trên dịch vụ thật do chưa có Supabase project/credentials trong workspace. Sau khi cấu hình, hãy thực hiện checklist dưới đây:

- Đăng ký → xác minh email → xác nhận đúng một role Customer; đăng nhập, reload, nhớ phiên và đăng xuất.
- Kiểm thử Google OAuth, quên/đặt lại mật khẩu và phiên hết hạn.
- Customer/Guest bị chặn route quản trị; Staff bị từ chối `staff.create`, sửa giá và truy cập chat không được phân công.
- Owner truy cập tính năng được cấp nhưng không thể đọc store khác; kiểm tra Data API trực tiếp để xác nhận RLS.
- Bootstrap Owner lần hai bị từ chối; Owner mời Staff và kiểm tra role được gán phía server.
- Kiểm tra Vercel refresh ở route con và domain redirect đã allow list.

## Giới hạn hiện tại

- Development không cấu hình Supabase sẽ dùng catalog minh họa; production không dùng dữ liệu này. Khi cấu hình, catalog và danh sách yêu thích đọc/ghi Supabase.
- Frontend đã có luồng CRUD danh mục/sản phẩm/SKU, điều chỉnh tồn, xử lý và xem đơn, địa chỉ, checkout COD, Guest/Customer cart, favorites và chat text/realtime. Những luồng này chỉ chạy sau khi migration và Supabase được cấu hình; chưa xác nhận trên project thật.
- Review có thể gửi sau khi đơn giao xong; trang quản trị duyệt/từ chối review chưa có. Báo cáo hiện tổng hợp doanh thu gộp của đơn giao thành công (chưa có cost price để tính lợi nhuận); cài đặt mới gồm thông tin liên hệ. Notifications và form quản lý chi phí nhập hàng chưa có.
- Chat gửi/nhận text và đồng bộ realtime được nối trong client, nhưng chưa chạy kiểm thử hai phiên live; upload ảnh/tệp, signed URL, typing indicator và hiển thị trạng thái read receipt chưa hoàn thiện. Realtime publication do migration đăng ký nhưng chưa cấu hình/kiểm tra trên Supabase thật.
- Checkout hiện là COD; chưa tích hợp cổng thanh toán online, phí vận chuyển hoặc khuyến mãi.
- Chưa chạy migration, gửi email, OAuth, Edge Function hay kiểm thử trực tiếp database trong Supabase project.
- Chưa deploy Vercel production.
