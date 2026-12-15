# Kiến trúc Authentication, RBAC, Chi nhánh, Phê duyệt và Báo cáo

## Mục tiêu và giới hạn

T-clothes dùng một frontend chung cho Guest, Customer, `SALES_STAFF`, `BRANCH_MANAGER` và `OWNER`. Khi Supabase được cấu hình, toàn bộ phân quyền, phạm vi chi nhánh, tồn kho chi nhánh, đối soát tồn kho cũ, quy trình duyệt giao dịch tại quầy & nhập hàng, đơn online COD và báo cáo doanh thu được thực thi bằng PostgreSQL RLS, `SECURITY DEFINER` RPC và Edge Functions. Catalog mẫu trong `frontend/src/data/products.js` chỉ là fallback development. Thanh toán trực tuyến qua cổng ngân hàng/ví và tính lợi nhuận (COGS) chưa triển khai.

## Sơ đồ luồng

```text
React Router
  └─ AuthProvider ── Supabase Auth session
       └─ RPC get_my_access_context()
            └─ profiles + user_roles + branches + role_permissions

Browser ── Supabase Data API ── RLS + has_permission() + has_branch_permission()
Browser ── SECURITY DEFINER RPC (FOR UPDATE) ── atomic POS / Restock / Checkout / Revenue
Owner / Branch Manager ── staff-invitations Edge Function ── kiểm tra JWT/cấp bậc/chi nhánh ── service role
Admin ── bootstrap-owner Edge Function ── secret một lần ── service role
```

Frontend chỉ dùng `VITE_SUPABASE_URL` và publishable/anon key. Service-role key chỉ tồn tại trong môi trường Edge Function. Mỗi thẻ trình duyệt giữ một `tabId` ổn định qua reload và OAuth redirect (`window.name` + `sessionStorage`) để gán `storageKey` riêng cho Supabase Auth (cô lập hoàn toàn `sessionStorage`, `BroadcastChannel` và khóa đồng bộ giữa các tab, kể cả khi nhân bản tab hoặc mở cùng cửa sổ ẩn danh, và không đọc lại token từ `localStorage`). Route guard (`ProtectedRoute` không render nội dung bảo vệ trước khi xác minh xong `session` và `get_my_access_context()`), `resolvePostAuthDestination` và `PermissionGate` điều chỉnh điều hướng/hiển thị; RLS, `has_branch_permission()`, khóa `FOR UPDATE` và kiểm tra server mới là ranh giới bảo mật. Nhãn vai trò (`RoleBadge` với biểu tượng + tên `Chủ cửa hàng`, `Quản lý · [tên chi nhánh]`, `Nhân viên · [tên chi nhánh]`, `Khách hàng`) chỉ đọc từ ngữ cảnh server, giữ logo `BrandLogoWordmark` đồng nhất trên desktop/mobile; nút `Đăng xuất` dùng `signOut({ scope: 'local' })`, xóa token/ngữ cảnh quyền của riêng thẻ hiện tại qua `clearClientAuthStorage`, xóa dữ liệu giỏ/yêu thích nhạy cảm trong UI, chặn phản hồi RPC cũ ghi đè phiên mới và kiểm tra lại session khi trình duyệt phục hồi từ `pageshow` (bfcache).

## Bảng và nguồn quyền

Migration `20261207000100_auth_rbac_foundation.sql` kết hợp nâng cấp `20261215000100_branches_rbac_approvals_reporting.sql` và `20261215000200_service_role_table_grants.sql` cung cấp:

| Bảng | Mục đích |
|---|---|
| `stores` | Thực thể cửa hàng mẹ (`T-clothes`) |
| `branches` | Chi nhánh thuộc cửa hàng (`store_id`, `code`, `name`, `is_active`, `is_default_online`); seed idempotent `HN` (Hà Nội) và `HCM` (TP. Hồ Chí Minh) |
| `profiles` | Họ tên, tên đăng nhập (`username`), điện thoại và trạng thái tài khoản; khóa ngoại tới `auth.users` |
| `roles` | `CUSTOMER`, `SALES_STAFF`, `BRANCH_MANAGER`, `OWNER` (đã chuyển đổi an toàn vai trò `STAFF` cũ) |
| `permissions` | Danh mục mã quyền bao gồm quyền chi nhánh, POS, phiếu nhập, phê duyệt, đối soát tồn cũ |
| `role_permissions` | Ánh xạ quyền tường minh theo vai trò; `SALES_STAFF` không có quyền tự duyệt hay chỉnh kho trực tiếp; `OWNER` không kế thừa quyền `CUSTOMER` |
| `user_roles` | Một role, `store_id` và `branch_id` cho mỗi user (`OWNER` `branch_id = null`, `BRANCH_MANAGER` bắt buộc `branch_id`, `SALES_STAFF` gắn chi nhánh trước khi thao tác) |
| `audit_logs` | Ghi sự kiện quản trị; đọc qua RLS chỉ khi có `audit.view` (`OWNER`) |
| `owner_bootstrap_guard` | Khóa trạng thái một lần cho `bootstrap-owner` |

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  PROFILES ||--|| USER_ROLES : "user_id"
  ROLES ||--o{ USER_ROLES : "role_code"
  ROLES ||--o{ ROLE_PERMISSIONS : "role_code"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "permission_code"
  STORES ||--o{ BRANCHES : "store_id"
  STORES ||--o{ USER_ROLES : "store_id"
  BRANCHES ||--o{ USER_ROLES : "branch_id"
  STORES ||--o{ AUDIT_LOGS : "store_id"
```

### Schema commerce, tồn kho chi nhánh và quy trình phê duyệt

| Nhóm | Bảng | Quy tắc chính |
|---|---|---|
| Catalog | `categories`, `products`, `product_variants`, `product_images` | Public chỉ đọc danh mục hoạt động và sản phẩm đã publish; catalog quản lý ở cấp store bởi `OWNER`. |
| Tồn kho & Đối soát | `branch_inventory_stock`, `branch_inventory_movements`, `legacy_inventory_reconciliation`, `inventory_stock` | Tồn kho chia theo `(branch_id, variant_id)` bắt đầu từ 0; tồn kho cũ giữ trong `inventory_stock` + `legacy_inventory_reconciliation` không nhân đôi và chỉ `OWNER` được phân bổ (`allocate_legacy_inventory_to_branch`). |
| Đơn hàng online | `orders`, `order_items`, `order_status_history` | Đơn cũ giữ `branch_id = NULL` (chỉ `OWNER` xem). `checkout_cart` chọn/nhận chi nhánh xử lý và trừ đúng tồn kho chi nhánh khi đặt đơn COD. `record_cod_order_payment` chỉ cho `OWNER` / `BRANCH_MANAGER` cùng chi nhánh xác nhận thu tiền COD sau giao hàng. |
| Giao dịch tại quầy (POS) | `pos_transactions`, `pos_transaction_items`, `pos_transaction_history` | Tách biệt hoàn toàn khỏi `orders`. Trạng thái `DRAFT → PENDING_APPROVAL → APPROVED → COMPLETED` (hoặc `REJECTED`/`CANCELLED`). Kho chỉ trừ và `payment_recorded = true` khi duyệt nguyên tử với khóa `FOR UPDATE`; cấm tự duyệt và duyệt lặp. |
| Nhập hàng & Phê duyệt | `stock_requests`, `stock_request_items`, `stock_request_history` | `SALES_STAFF` tạo nháp/gửi duyệt (`STAFF_RESTOCK_REQUEST`). `BRANCH_MANAGER` được duyệt (cùng chi nhánh, không tự duyệt) hoặc gọi `direct_restock_branch_inventory` (`MANAGER_DIRECT_RESTOCK`) có audit log. |
| Chat & Realtime | `conversations`, `messages`, `message_reads`, `conversation_assignments`, `internal_notes`, `chat_message_recalls`, `chat_customer_threads`, `chat_customer_events` | Hội thoại hỗ trợ gắn `branch_id`; `CUSTOMER` chỉ nhận projection ẩn ID/tên/vai trò/ghi chú nội bộ (“Hỗ trợ T-clothes”) qua RPC & Supabase Realtime `chat_customer_*`. `BRANCH_MANAGER` và `SALES_STAFF` bị giới hạn theo chi nhánh/phân công; `OWNER` xem toàn bộ. Thu hồi qua `recall_chat_message_v2` thay nội dung hiển thị thành `"Tin nhắn đã thu hồi"` và lưu bản gốc vào `chat_message_recalls` + `audit_logs` không xóa cứng. |
| Store Operations | `store_settings`, `banners`, `promotions` | Quản trị banner/khuyến mãi/cài đặt thuộc `OWNER`. |

### Ma trận role/permission cập nhật

| Nhóm quyền | Guest | Customer | Sales Staff | Branch Manager | Owner |
|---|:---:|:---:|:---:|:---:|:---:|
| Xem/tìm sản phẩm công khai | Có | Có | Có | Có | Có |
| Giỏ hàng | Có* | Có | Không | Không | Không |
| Checkout COD, địa chỉ, đánh giá, yêu thích, chat gửi | Không | Có | Không | Không | Không |
| Xem tồn kho & xử lý đơn online | Không | Không | Chi nhánh mình | Chi nhánh mình | Toàn cửa hàng |
| Lập nháp & gửi duyệt thanh toán quầy / nhập hàng | Không | Không | Chi nhánh mình | Chi nhánh mình | Có |
| Duyệt/từ chối yêu cầu (chống tự duyệt) & nhập thẳng | Không | Không | Không | Chi nhánh mình | Toàn cửa hàng |
| Tạo/quản lý nhân viên | Không | Không | Không | `SALES_STAFF` cùng CN | Toàn cửa hàng |
| Báo cáo doanh thu hợp nhất & so sánh chi nhánh | Không | Không | Không | Chi nhánh mình | Toàn cửa hàng |
| Quản lý chi nhánh, đối soát tồn cũ, catalog, banner, settings, audit | Không | Không | Không | Không | Có |

`*` Guest cart lưu localStorage và gộp vào cart Database khi Customer đăng nhập. Nhân viên bán hàng chưa được `OWNER` phân công chi nhánh bị khóa toàn bộ thao tác nghiệp vụ chi nhánh.

## Routes đang được khai báo

- Công khai & Auth: `/`, `/dang-nhap`, `/login`, `/dang-ky`, `/register`, `/quen-mat-khau`, `/forgot-password`, `/reset-password`, `/auth/callback`
- Customer Account (`/account/*`): `account.access`, `profile.view.own`, `checkout.create`, `order.view.own`, `favorite.manage`, `chat.send`, `customer.address.manage`
- Management (`/management/*`):
  - `/management`: `management.access`
  - `/management/branches`: `branch.manage` (`OWNER`)
  - `/management/pos`: `pos.transaction.create` (`OWNER`, `BRANCH_MANAGER`, `SALES_STAFF` đã gán CN)
  - `/management/approvals`: `approval.view` (lập/xem/duyệt phiếu POS & nhập kho theo phân quyền)
  - `/management/inventory`: `inventory.view` (xem kho chi nhánh, nhập thẳng cho quản lý, đối soát tồn cũ cho `OWNER`)
  - `/management/orders`, `/management/orders/:id`: `order.manage` (lọc theo chi nhánh)
  - `/management/staff`: `staff.manage` (`OWNER` quản lý/phân công mọi nhân sự; `BRANCH_MANAGER` quản lý `SALES_STAFF` chi nhánh mình)
  - `/management/reports`: `report.revenue.view` (`OWNER` toàn cửa hàng + từng chi nhánh; `BRANCH_MANAGER` chỉ chi nhánh mình)
  - `/management/products`, `/management/categories`, `/management/messages`, `/management/banners`, `/management/promotions`, `/management/settings`, `/management/audit-logs`

## Edge Functions và Database RPC chính

- Edge Functions (`supabase/functions/`):
  - `auth-context`: đọc context phiên đã xác minh qua `get_my_access_context()`.
  - `login-with-identifier`: đăng nhập qua username hoặc email.
  - `staff-invitations`: tạo/mời nhân sự nội bộ (`OWNER` tạo `BRANCH_MANAGER` / `SALES_STAFF` kèm chi nhánh; `BRANCH_MANAGER` chỉ tạo `SALES_STAFF` thuộc chi nhánh mình).
  - `bootstrap-owner`: khởi tạo `OWNER` đầu tiên với khóa guard một lần.
- RPC trọng tâm (`20261215000100_branches_rbac_approvals_reporting.sql`):
  - Chi nhánh: `list_store_branches`, `create_store_branch`, `update_store_branch`, `set_store_branch_active`, `delete_or_deactivate_branch`
  - Nhân sự: `list_store_staff_admin`, `assign_store_staff_branch_role`, `update_store_staff_profile`, `set_store_staff_active`, `list_store_staff`
  - Kho & đối soát: `list_branch_inventory`, `allocate_legacy_inventory_to_branch`, `allocate_all_legacy_inventory_to_branch`, `direct_restock_branch_inventory`, `adjust_inventory`
  - Đơn online & COD: `checkout_cart`, `update_order_status`, `record_cod_order_payment`
  - Giao dịch tại quầy (POS): `list_pos_transactions`, `create_pos_transaction_draft`, `submit_pos_transaction`, `approve_pos_transaction`, `reject_pos_transaction`, `cancel_pos_transaction`
  - Đề xuất nhập hàng: `list_stock_requests`, `create_stock_request_draft`, `submit_stock_request`, `approve_stock_request`, `reject_stock_request`, `cancel_stock_request`
  - Báo cáo doanh thu hợp nhất: `get_store_revenue_report(_store_id, _from, _to, _branch_id)`
- RPC Chat & Realtime (`20261216000100_realtime_support_chat_v2.sql`):
  - `create_customer_conversation_v2`, `send_chat_message_v2` (chống trùng theo `client_message_id`), `recall_chat_message_v2`, `claim_conversation_v2`, `assign_conversation_v2`, `mark_chat_conversation_read_v2`, `list_chat_conversations_v2`, `list_chat_messages_v2`, `list_chat_internal_notes_v2`, `list_chat_assignable_staff`.
  - Vị trí giao diện: nút chat gọn ở góc dưới phải storefront (`SupportChatWidget`, tự ẩn khi mở modal mua hàng/giỏ/menu để không che nút thao tác trên mobile), lịch sử đầy đủ tại `/account/messages` và hộp thư điều phối tại `/management/messages`.

## Kiểm thử & Xác minh

- Unit tests: `npm test` ở thư mục gốc (`frontend/tests/`, `backend/tests/`), bao gồm `rbac-branches.test.js`.
- Production build: `npm run build` ở thư mục gốc.
- API/RLS/RPC live integration checks đã chạy trực tiếp trên project Supabase `tclothes` (xác minh leo thang quyền, cô lập chéo chi nhánh, tự duyệt, duyệt trùng đồng thời, biến động tồn kho, đối soát tồn cũ, checkout COD và tổng hợp doanh thu).
