# E-Commerce

Website bán hàng đang ở giai đoạn khởi tạo kiến trúc. Dự án hướng tới quản lý sản phẩm, tồn kho, đơn hàng, tài khoản và phân quyền, cùng chức năng nhắn tin giữa khách hàng và cửa hàng.

Mã nguồn được tổ chức theo mô hình monorepo: frontend, backend, cơ sở dữ liệu, tài liệu, kiểm thử và script phát triển nằm trong cùng repository. Storefront hiện được dựng bằng React + Vite; backend, cơ sở dữ liệu và các tích hợp bán hàng chưa được triển khai. Sản phẩm, giá và lượt bán trên trang là dữ liệu minh họa.

## Chạy storefront

```powershell
cd frontend
npm install
npm run dev
```

Vite hiển thị địa chỉ local sau khi khởi động. Ảnh sản phẩm hiện lấy từ Unsplash; tài khoản, giỏ hàng, thanh toán, danh mục chi tiết và đăng ký email chưa kết nối dịch vụ thật.

Quy chuẩn màu và token: [frontend/COLOR_SYSTEM.md](frontend/COLOR_SYSTEM.md) và [frontend/src/styles/tokens.css](frontend/src/styles/tokens.css).

## Cấu trúc repository

```text
.
├── frontend/       # Website và các giao diện dùng chung
├── backend/        # API, xác thực, phân quyền và nghiệp vụ
├── database/       # Schema, migration, dữ liệu mẫu và chính sách RLS
├── docs/           # Yêu cầu nghiệp vụ, Use Case, ERD, API và kiến trúc
├── tests/          # Kiểm thử tích hợp, phân quyền và toàn hệ thống
├── scripts/        # Tác vụ hỗ trợ phát triển và triển khai
├── .github/        # Cấu hình CI/CD
├── .env.example    # Tên biến môi trường và giá trị mẫu, không chứa bí mật thật
├── .gitignore      # Các tệp không đưa vào Git
├── AGENT.md        # Bối cảnh dự án và quy tắc xây dựng dành cho AI/lập trình viên
├── README.md       # Giới thiệu và trạng thái dự án
└── vercel.json     # Tệp giữ chỗ; cấu hình thật phụ thuộc cách triển khai
```

Các thư mục hiện được giữ bằng `.gitkeep`. Chỉ tạo thư mục con khi yêu cầu, công nghệ và cách tổ chức tương ứng đã rõ. Nếu dùng Supabase CLI, có thể chuyển migration và cấu hình theo cấu trúc `supabase/` của CLI. Nếu Vercel đặt Root Directory tại `frontend/` hoặc một thư mục khác, cấu hình triển khai cần đặt đúng vị trí Vercel sử dụng.

## Kiến trúc và công nghệ định hướng

- Một frontend dùng chung, hiển thị theo quyền; không tách thành bốn website cho Guest, Customer, Staff và Owner.
- Hai khu vực giao diện dự kiến: Shop Layout và Management Layout.
- Công nghệ đang được cân nhắc: React + Vite, Tailwind CSS, Node.js + Express hoặc Vercel Functions, Supabase PostgreSQL/Auth/Realtime/Storage, Vercel và GitHub.
- Backend và cơ sở dữ liệu phải thực thi quyền truy cập. Ẩn nút hoặc route trên frontend không thay thế kiểm tra bảo mật.
- Tin nhắn cần được lưu trong cơ sở dữ liệu; Realtime chỉ phân phối cập nhật cho người tham gia được phép.

Xem [AGENT.md](AGENT.md) để đọc nhanh bối cảnh, nguyên tắc kiến trúc, ma trận quyền đề xuất và quy tắc khi thực hiện thay đổi.

## Ma trận quyền đề xuất

| Chức năng | Guest | Customer | Staff | Owner |
|---|---:|---:|---:|---:|
| Xem và tìm kiếm sản phẩm | Có | Có | Có | Có |
| Thêm vào giỏ hàng | Có | Có | — | — |
| Đặt hàng, nhắn tin với cửa hàng | — | Có | — | — |
| Trả lời khách hàng, ghim hội thoại | — | — | Có | Có |
| Cập nhật tồn kho, xử lý đơn | — | — | Có | Có |
| Thêm/xóa sản phẩm, đổi giá | — | — | — | Có |
| Quản lý nhân viên, phân quyền, xem báo cáo doanh thu | — | — | — | Có |

Guest là trạng thái chưa đăng nhập, không phải vai trò tài khoản cần lưu. Ba vai trò tài khoản dự kiến là Customer, Staff và Owner. Ma trận này cần được xác nhận theo nghiệp vụ trước khi triển khai quyền thực tế.

## Lộ trình

- [ ] Chốt yêu cầu nghiệp vụ và ma trận phân quyền.
- [ ] Chọn công nghệ, quy ước cấu hình và cách triển khai.
- [ ] Thiết kế dữ liệu, ERD, migration và chính sách truy cập.
- [ ] Xây dựng đăng nhập, xác thực và phân quyền.
- [ ] Xây dựng frontend dùng chung với Shop Layout và Management Layout.
- [ ] Xây dựng API và nghiệp vụ sản phẩm, tồn kho, đơn hàng.
- [ ] Tích hợp chat realtime và lưu lịch sử an toàn.
- [ ] Bổ sung kiểm thử phù hợp và triển khai lên môi trường đã chọn.

## Bảo mật môi trường

Không commit `.env` hoặc khóa bí mật. `.env.example` chỉ ghi tên biến và giá trị minh họa không nhạy cảm. Không đưa service-role key hay bí mật backend vào mã frontend.
