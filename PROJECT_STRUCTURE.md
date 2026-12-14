# Cấu trúc dự án T-clothes

Repository dùng một ứng dụng React/Vite cho storefront, tài khoản và quản trị. Supabase quản lý danh tính, PostgreSQL, Row Level Security (RLS) và một số thao tác đặc quyền phía server. Các thư mục chỉ được tạo khi đã có mã nguồn thực tế.

```text
ntstore/
├── .github/                         # Cấu hình GitHub hiện có
├── backend/                         # API xử lý ảnh sản phẩm riêng (Node.js + sharp, kiến trúc đa shop)
├── database/                        # Thư mục cũ, hiện chưa chứa migration đang dùng
├── docs/
│   ├── architecture/
│   │   └── auth-rbac.md              # Kiến trúc đăng nhập, vai trò, quyền và route
│   └── deployment/
│       └── supabase-vercel.md        # Cấu hình môi trường và triển khai
├── frontend/
│   ├── src/
│   │   ├── assets/                   # Ảnh giao diện và logo T-clothes
│   │   ├── auth/                     # AuthProvider, quyền tập trung, route guards
│   │   ├── components/               # Biểu mẫu xác thực, BrandMark và image-studio modal dùng lại được
│   │   ├── data/                     # Danh mục cố định 105 loại sản phẩm (categories.js) và dữ liệu minh họa storefront
│   │   ├── layouts/                  # AccountLayout và ManagementLayout
│   │   ├── pages/                    # Auth, commerce, chat, account và management screens
│   │   ├── services/                 # Supabase auth, storefront, cart, commerce, chat, management và imageProcessingService
│   │   ├── styles/                   # Token màu, storefront, auth và workspace
│   │   ├── utils/                    # Validate biểu mẫu, mã sản phẩm/SKU và phân tích ảnh
│   │   ├── App.jsx                   # React Router và route theo permission
│   │   └── main.jsx                  # BrowserRouter, AuthProvider và stylesheet
│   ├── tests/                        # Unit test quyền, danh mục cố định, redirect, validate, mã sản phẩm và studio ảnh
│   ├── .env.example                  # Biến Vite mẫu, không chứa khóa thật
│   ├── package.json
│   ├── vercel.json                   # Rewrite để tải lại các client-side route
│   └── COLOR_SYSTEM.md               # Quy chuẩn màu T-clothes
├── scripts/                          # Script dev đồng thời backend image API + frontend Vite
├── supabase/
│   ├── .env.example                  # Biến Edge Function mẫu, không chứa secret thật
│   ├── functions/
│   │   ├── _shared/http.ts           # CORS và phản hồi HTTP dùng chung
│   │   ├── auth-context/             # Endpoint đọc ngữ cảnh phiên đã xác minh
│   │   ├── bootstrap-owner/          # Khởi tạo Owner đầu tiên, dùng secret server
│   │   └── staff-invitations/        # Mời Staff, kiểm tra quyền ở server
│   ├── migrations/
│   │   ├── 20261207000100_auth_rbac_foundation.sql # Auth, RBAC, store, audit
│   │   ├── 20261207000200_commerce_schema_and_rls.sql # Catalog, cart, orders, stock, chat
│   │   ├── 20261207000300_store_operations.sql # Staff, banners/promotions, settings, revenue
│   │   ├── 20261208000100_storage_product_images_bucket.sql # Public product-images bucket
│   │   ├── 20261208000200_username_login_and_staff_create.sql # Username login & staff fields
│   │   ├── 20261208000300_grant_service_role_access.sql # Service role grants
│   │   ├── 20261209000100_product_code_support.sql # Product code column & constraints
│   │   ├── 20261209000200_storage_product_images_rls.sql # Storage RLS for product-images
│   │   └── 20261214000100_fixed_category_taxonomy.sql # Cây danh mục cố định 4 -> 23 -> 105 loại sản phẩm
│   └── config.toml
├── tests/                            # Dành cho integration/security/e2e; chưa có test live
├── .env.example                      # Ghi chú về biến môi trường frontend
├── .gitignore
├── AGENTS.md                         # Điểm đọc đầu tiên: sơ đồ và quy trình cho AI
├── AGENT.md                          # Quy tắc chi tiết cho AI/lập trình viên
├── README.md
└── vercel.json                       # Chỉ giữ cấu hình gốc; Vercel Root Directory là frontend
```

## Trạng thái các phần

| Phần | Hiện trạng |
|---|---|
| Storefront | Khi Supabase cấu hình, trang chủ đọc sản phẩm/danh mục/ảnh từ database; catalog mẫu chỉ dùng development chưa cấu hình |
| Authentication | Có luồng email/mật khẩu, xác minh email qua Supabase Auth, Google OAuth, khôi phục/đặt lại mật khẩu và session |
| RBAC | Có role/permission seed, context server, protected routes và RLS cho hồ sơ/role/audit log |
| Owner/Staff | Có Edge Function bootstrap Owner và mời Staff; chỉ hoạt động sau khi cấu hình Supabase, SMTP và secrets |
| Commerce database | Có schema/RLS cho catalog, variants/images, tồn kho, cart, địa chỉ, orders, favorites, reviews, chat, banners, promotions và cài đặt công khai; RPC checkout hỗ trợ discount, staff management, audit và doanh thu |
| Storefront data | Catalog/danh mục/ảnh, banner active và favorites dùng Supabase khi cấu hình; guest cart local, Customer cart database, dialog sản phẩm; chưa có trang chi tiết sản phẩm riêng |
| Account UI | Hồ sơ, địa chỉ, đơn hàng, checkout COD, favorites và chat text đã có màn/service; chưa xác minh trên Supabase live |
| Management UI | Sản phẩm/SKU, danh mục, inventory, orders, chat, banner/promotion, Staff lifecycle, report doanh thu, cài đặt liên hệ và audit log có UI/service; review moderation chưa có |
| Storage, realtime, payment | Chat text dùng subscription Realtime trong client; publication do migration đăng ký. Đã có Studio upload/xử lý ảnh sản phẩm (`backend/` + migration `20261209000200_storage_product_images_rls.sql`); cần `supabase db push` cho Storage RLS và triển khai `backend/` khi lên production. Upload tệp chat, thanh toán online và notifications chưa hoàn thiện |
| Deploy | Frontend có website Vercel production theo README; cần đối chiếu deployment SHA, trạng thái Supabase và từng luồng live sau mỗi thay đổi |

`supabase/migrations/` là nguồn schema; `database/` không chứa migration đang dùng. `backend/` cung cấp image API chạy riêng. Trạng thái áp dụng mỗi migration trên project Supabase phải được kiểm tra trực tiếp; không coi route/UI là bằng chứng migration đã triển khai.
