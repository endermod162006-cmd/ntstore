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
│   │   ├── auth/                     # AuthProvider (cô lập phiên/ngữ cảnh theo tab, bfcache/chặn stale response/signOut cục bộ), quyền tập trung (formatRoleBadge, resolvePostAuthDestination), route guards
│   │   ├── components/               # Biểu mẫu xác thực, BrandMark, RoleBadge, SupportChatWidget, ChatThreadMessages và image-studio modal
│   │   ├── data/                     # Danh mục cố định 105 loại sản phẩm (categories.js), 16 trang thông tin/chính sách footer (footerPages.js) và dữ liệu minh họa storefront
│   │   ├── hooks/                    # Hook useSupportChat dùng chung cho widget storefront và ChatPage realtime
│   │   ├── layouts/                  # AccountLayout và ManagementLayout (nhãn vai trò/chi nhánh & đăng xuất an toàn)
│   │   ├── pages/                    # Auth, BranchOperationsPages (chi nhánh/POS/duyệt/báo cáo), CommercePages, WorkspacePages, ChatPage, FooterInfoPage (layout dùng chung cho 16 trang footer)
│   │   ├── services/                 # Supabase auth, storefront, cart, commerce, chat, management và imageProcessingService
│   │   ├── styles/                   # Token màu, storefront, auth và workspace
│   │   ├── utils/                    # Validate biểu mẫu, authStorage (tabId + sessionStorage cô lập BroadcastChannel), chatHelpers, heroSlider (tự chuyển 5s/tạm dừng), scrollReveal, mã sản phẩm/SKU và phân tích ảnh
│   │   ├── App.jsx                   # React Router và route theo permission
│   │   └── main.jsx                  # BrowserRouter, AuthProvider và stylesheet
│   ├── tests/                        # Unit test quyền, RBAC/chi nhánh, chat realtime, trang footer (footer-pages), slider trang chủ (hero-slider), hiệu ứng cuộn (scroll-reveal), danh mục cố định, redirect, validate, mã sản phẩm và studio ảnh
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
│   │   ├── login-with-identifier/    # Đăng nhập bằng username hoặc email qua server
│   │   └── staff-invitations/        # Tạo/mời BRANCH_MANAGER và SALES_STAFF kiểm tra phân cấp & chi nhánh ở server
│   ├── migrations/
│   │   ├── 20261207000100_auth_rbac_foundation.sql # Auth, RBAC, store, audit
│   │   ├── 20261207000200_commerce_schema_and_rls.sql # Catalog, cart, orders, stock, chat
│   │   ├── 20261207000300_store_operations.sql # Staff, banners/promotions, settings, revenue
│   │   ├── 20261208000100_storage_product_images_bucket.sql # Public product-images bucket
│   │   ├── 20261208000200_username_login_and_staff_create.sql # Username login & staff fields
│   │   ├── 20261208000300_grant_service_role_access.sql # Service role grants
│   │   ├── 20261209000100_product_code_support.sql # Product code column & constraints
│   │   ├── 20261209000200_storage_product_images_rls.sql # Storage RLS for product-images
│   │   ├── 20261214000100_fixed_category_taxonomy.sql # Cây danh mục cố định 4 -> 23 -> 105 loại sản phẩm
│   │   ├── 20261214000200_disable_email_confirmation_requirements.sql # Tắt xác thực email cho đăng nhập trực tiếp / OAuth
│   │   ├── 20261215000100_branches_rbac_approvals_reporting.sql # Chi nhánh HN/HCM, RBAC 3 cấp, đối soát kho cũ, POS/nhập hàng chờ duyệt, báo cáo hợp nhất
│   │   ├── 20261215000200_service_role_table_grants.sql # Grant đầy đủ bảng/sequence mới cho postgres và service_role
│   │   └── 20261216000100_realtime_support_chat_v2.sql # Chat realtime theo chi nhánh, projection che ID nội bộ cho khách, thu hồi & audit log
│   └── config.toml
├── tests/                            # Dành cho integration/security/e2e
├── .env.example                      # Ghi chú về biến môi trường frontend
├── .gitignore
├── AGENTS.md                         # Điểm đọc đầu tiên bắt buộc trước mọi lệnh: sơ đồ và quy trình cho AI
├── AGENT.md                          # Quy tắc chi tiết cho AI/lập trình viên
├── README.md
└── vercel.json                       # Chỉ giữ cấu hình gốc; Vercel Root Directory là frontend
```

## Trạng thái các phần

| Phần | Hiện trạng |
|---|---|
| Storefront | Khi Supabase cấu hình, trang chủ đọc sản phẩm/danh mục/ảnh từ database và footer hiển thị dữ liệu thật (`branches`, `store_settings`, `banners`) kèm 16 route hướng dẫn/chính sách; catalog mẫu chỉ dùng development chưa cấu hình |
| Authentication | Có luồng email/username/mật khẩu, Google OAuth, khôi phục/đặt lại mật khẩu và session |
| RBAC & Branches | Phân cấp `OWNER → BRANCH_MANAGER → SALES_STAFF`, `CUSTOMER`, Guest; bảng `branches` (`Hà Nội`, `TP. Hồ Chí Minh`) và chuyển đổi an toàn vai trò `STAFF` cũ |
| Nhân sự & Phân công | Edge Function `staff-invitations` + RPC phân công vai trò/chi nhánh; `BRANCH_MANAGER` chỉ quản lý `SALES_STAFF` cùng chi nhánh |
| Tồn kho & Đối soát | Tồn kho tách theo chi nhánh (`branch_inventory_stock`), đối soát tồn kho cũ qua `legacy_inventory_reconciliation` không nhân đôi; `checkout_cart` gắn chi nhánh và trừ đúng tồn chi nhánh |
| Giao dịch quầy & Phê duyệt | Tách biệt `pos_transactions` và `stock_requests` với quy trình `DRAFT → PENDING_APPROVAL → APPROVED/REJECTED/CANCELLED → COMPLETED`, cấm tự duyệt & duyệt đồng thời; `BRANCH_MANAGER` nhập thẳng có nhật ký |
| Báo cáo doanh thu | `get_store_revenue_report` là nguồn số liệu duy nhất (múi giờ `Asia/Ho_Chi_Minh`), tổng hợp đơn online + POS hoàn tất, không tính trùng lịch sử, không hiển thị lợi nhuận khi thiếu COGS |
| Account & Management UI | Đã nối UI cho chi nhánh, bán tại quầy, hàng chờ duyệt, tồn kho, đơn online, sản phẩm, nhân sự, báo cáo, cài đặt, chat text, địa chỉ, checkout COD |
| Storage, realtime, payment | Studio upload/xử lý ảnh (`backend/` + bucket `product-images`). Chat dùng Realtime. Thanh toán ngân hàng tự động chưa triển khai |
| Deploy | Frontend trên Vercel production; migration & Edge Functions đã đẩy lên Supabase `tclothes` (đối chiếu deployment SHA sau mỗi lần push `main`) |

`supabase/migrations/` là nguồn schema; `database/` không chứa migration đang dùng. `backend/` cung cấp image API chạy riêng. Trạng thái áp dụng mỗi migration trên project Supabase phải được kiểm tra trực tiếp; không coi route/UI là bằng chứng migration đã triển khai.
