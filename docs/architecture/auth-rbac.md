# Kiến trúc Authentication và RBAC

## Mục tiêu và giới hạn

T-clothes dùng một frontend chung cho Guest, Customer, Staff và Owner. Khi Supabase được cấu hình, catalog, banners, promotions, Customer favorites/cart, địa chỉ, đơn hàng, tồn kho, Staff management, report và chat dùng database/RLS/RPC; checkout hiện tạo đơn COD. Catalog mẫu trong `frontend/src/data/products.js` chỉ là fallback development. Migrations chưa được áp dụng/kiểm thử trên project Supabase live, nên các luồng cần backend chưa thể xác nhận vận hành thực tế.

## Sơ đồ luồng

```text
React Router
  └─ AuthProvider ── Supabase Auth session
       └─ RPC get_my_access_context()
            └─ profiles + user_roles + role_permissions

Browser ── Supabase Data API ── RLS + has_permission()
Owner ── staff-invitations Edge Function ── kiểm tra JWT/quyền ── service role
Admin ── bootstrap-owner Edge Function ── secret một lần ── service role
```

Frontend chỉ dùng `VITE_SUPABASE_URL` và publishable/anon key. Service-role key chỉ tồn tại trong môi trường Edge Function. Route guard và PermissionGate giúp điều chỉnh giao diện; RLS và kiểm tra server mới là ranh giới bảo mật.

## Bảng và nguồn quyền

Migration `supabase/migrations/20261207000100_auth_rbac_foundation.sql` tạo:

| Bảng | Mục đích |
|---|---|
| `stores` | Phạm vi cửa hàng cho Staff/Owner |
| `profiles` | Họ tên, tên đăng nhập (`username`), điện thoại và trạng thái tài khoản; khóa ngoại tới `auth.users` |
| `roles` | `CUSTOMER`, `STAFF`, `OWNER` |
| `permissions` | Danh mục mã quyền |
| `role_permissions` | Ánh xạ quyền được khai báo rõ theo role; Owner không tự kế thừa quyền Customer |
| `user_roles` | Một role và phạm vi store cho mỗi tài khoản; metadata tự khai báo không được dùng để cấp role |
| `audit_logs` | Ghi sự kiện quản trị; đọc qua RLS chỉ khi có `audit.view` trong store tương ứng |
| `owner_bootstrap_guard` | Khóa trạng thái một lần để ngăn hai yêu cầu bootstrap chạy đồng thời |

Quan hệ của phần schema đã triển khai:

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  PROFILES ||--|| USER_ROLES : "user_id"
  ROLES ||--o{ USER_ROLES : "role_code"
  ROLES ||--o{ ROLE_PERMISSIONS : "role_code"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "permission_code"
  STORES ||--o{ USER_ROLES : "store_id"
  STORES ||--o{ AUDIT_LOGS : "store_id"
  AUTH_USERS ||--o{ AUDIT_LOGS : "actor_id"
```

`auth.users` là bảng hệ thống của Supabase, không được tạo lại bởi migration.

### Schema commerce

Migration `supabase/migrations/20261207000200_commerce_schema_and_rls.sql` bổ sung các bảng commerce; `20261207000300_store_operations.sql` thêm public contact settings và RPC vận hành Staff/báo cáo. Các bảng Data API bật RLS; thao tác đặc quyền được giới hạn bằng permission, phạm vi store hoặc RPC `SECURITY DEFINER`.

| Nhóm | Bảng | Quy tắc chính |
|---|---|---|
| Catalog | `categories`, `products`, `product_variants`, `product_images` | Public chỉ đọc danh mục đang hoạt động và sản phẩm đã publish; catalog được quản lý theo store. Giá/archiving được kiểm tra riêng. |
| Inventory | `inventory_stock`, `inventory_movements` | Đọc theo `inventory.view`; điều chỉnh qua `adjust_inventory()` và ghi movement/audit. |
| Cart/checkout | `carts`, `cart_items`, `customer_addresses` | Cart, địa chỉ thuộc tài khoản; cart item phải trỏ tới variant đang bán trong cùng store. |
| Orders | `orders`, `order_items`, `order_status_history` | Customer chỉ đọc đơn của mình; nhân viên có quyền `order.manage` đọc đơn trong store. Checkout trừ stock và ghi lịch sử trong một transaction. |
| Engagement | `favorites`, `reviews` | Favorite thuộc user; review cần order item đã giao. Chỉ review `APPROVED` public đọc được. |
| Store operations | `store_settings`, `banners`, `promotions`, `promotion_redemptions` | Contact settings/banner active public-read; Owner quản lý theo store. Mã promo được khóa và ghi nhận redemption khi checkout. |
| Chat | `conversations`, `conversation_members`, `messages`, `message_attachments`, `message_reads`, `conversation_assignments`, `internal_notes` | Customer đọc/gửi hội thoại của mình; Staff đọc hội thoại được phân công; Owner có thể xem tất cả/phân công. Attachment chỉ có metadata, chưa cấu hình Storage. |

Quan hệ nghiệp vụ chính:

```mermaid
erDiagram
  STORES ||--o{ CATEGORIES : contains
  STORES ||--o{ PRODUCTS : owns
  CATEGORIES ||--o{ PRODUCTS : classifies
  PRODUCTS ||--o{ PRODUCT_VARIANTS : offers
  PRODUCTS ||--o{ PRODUCT_IMAGES : displays
  PRODUCT_VARIANTS ||--|| INVENTORY_STOCK : tracks
  PRODUCT_VARIANTS ||--o{ INVENTORY_MOVEMENTS : records
  AUTH_USERS ||--o{ CARTS : owns
  CARTS ||--o{ CART_ITEMS : contains
  PRODUCT_VARIANTS ||--o{ CART_ITEMS : selected
  AUTH_USERS ||--o{ CUSTOMER_ADDRESSES : saves
  AUTH_USERS ||--o{ ORDERS : places
  STORES ||--o{ ORDERS : receives
  ORDERS ||--o{ ORDER_ITEMS : contains
  ORDERS ||--o{ ORDER_STATUS_HISTORY : tracks
  AUTH_USERS ||--o{ FAVORITES : saves
  PRODUCTS ||--o{ FAVORITES : favorited
  AUTH_USERS ||--o{ REVIEWS : writes
  PRODUCTS ||--o{ REVIEWS : receives
  STORES ||--o{ CONVERSATIONS : hosts
  AUTH_USERS ||--o{ CONVERSATIONS : customer
  CONVERSATIONS ||--o{ MESSAGES : contains
  CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : includes
```

`checkout_cart()` snapshots shipping address and item prices, locks stock rows, validates availability, creates order/history/movement records, and empties the cart atomically. Overload with promotion code calls the base checkout, locks and validates the matching promotion, calculates the discount from server subtotal, reserves one use per customer and adjusts order total within the same transaction. Payment remains COD/ONLINE metadata only; no payment provider is connected. `update_order_status()` checks allowed transitions and restores stock on cancellation. `adjust_inventory()` validates store permission and prevents negative stock.

Trigger `handle_new_auth_user` tạo profile và cấp duy nhất `CUSTOMER` khi tài khoản mới được tạo. Staff/Owner chỉ được gán bởi Edge Function quản trị. `get_my_access_context()` chỉ trả dữ liệu phiên hiện tại. `has_permission(permission, store_id)` được các policy dùng để kiểm tra quyền ở database.

### Ma trận role/permission

| Nhóm quyền | Guest | Customer | Staff | Owner |
|---|:---:|:---:|:---:|:---:|
| Xem/tìm sản phẩm công khai | Có | Có | Có | Có |
| Giỏ hàng | Có* | Có | Không | Không |
| Đơn hàng, checkout, địa chỉ cá nhân | Không | Có | Không | Không |
| Yêu thích, đánh giá, chat gửi | Không | Có | Không | Không |
| Xem sản phẩm, tồn kho, xử lý đơn | Không | Không | Có | Có |
| Trả lời/ghim chat, ghi chú nội bộ | Không | Không | Có | Có |
| Chat theo phân công | Không | Không | Có | Có |
| Xem tất cả chat, phân công | Không | Không | Không | Có |
| Tạo/sửa/ngừng sản phẩm, đổi giá | Không | Không | Không | Có |
| Quản lý danh mục, nhân viên, banner, khuyến mãi | Không | Không | Không | Có |
| Báo cáo, cài đặt, audit log | Không | Không | Không | Có |

`*` Guest cart lưu trong localStorage trên trình duyệt; sau đăng nhập, SKU hợp lệ được gộp vào cart của Customer. Guest không thể checkout. Customer checkout gọi `checkout_cart()`; tổng tiền và tồn được tính/khóa ở database. Staff/Owner không được cart theo role mapping.

## Routes đang được khai báo

| Route | Bảo vệ |
|---|---|
| `/`, `/dang-nhap`, `/login`, `/dang-ky`, `/register`, `/quen-mat-khau`, `/forgot-password` | Công khai |
| `/reset-password`, `/auth/callback` | Dựa trên session từ Supabase Auth |
| `/account` | `account.access` |
| `/account/profile` | `profile.view.own` |
| `/account/orders`, `/account/orders/:id` | `order.view.own`; Customer gửi review sau đơn đã giao |
| `/account/favorites` | `favorite.manage` |
| `/account/messages` | `chat.send` |
| `/account/addresses` | `customer.address.manage` |
| `/management` | `management.access` |
| `/management/products`, `/management/products/:id` | `product.view` |
| `/management/categories` | `category.manage` |
| `/management/inventory` | `inventory.view` |
| `/management/orders`, `/management/orders/:id` | `order.manage` |
| `/management/messages` | `chat.view.assigned` |
| `/management/staff` | `staff.manage`; lời mời cần `staff.create` phía server |
| `/management/banners`, `/management/promotions` | `banner.manage`, `promotion.manage` |
| `/management/reports` | `report.revenue.view` |
| `/management/settings` | `store.settings.manage` |
| `/management/audit-logs` | `audit.view` |

Route tài khoản có hồ sơ, địa chỉ, favorites, chat text, đơn hàng, checkout COD + mã giảm giá và review submission sau khi giao hàng. Route commerce quản trị có catalog/SKU, danh mục, inventory, orders, chat, Staff lifecycle, báo cáo doanh thu, public contact settings, banners, promotions và audit log. Product preview là dialog; chưa có product detail page. Unknown path có trang 404. Review moderation chưa có UI.

## API/service đã có

### Supabase Auth (client)

- `signUp(email,password,metadata)`: profile metadata chỉ dùng tên/điện thoại; database trigger vẫn cấp CUSTOMER.
- `signInWithPassword`, Google OAuth, `resetPasswordForEmail`, `updateUser`, `signOut`, khôi phục session.
- `rpc('get_my_access_context')`: nạp role/permissions từ dữ liệu database sau đăng nhập.
- `profiles.update`: chỉ cột `full_name`, `phone` được cấp quyền update và chỉ policy hồ sơ của user hiện tại cho phép.
- Storefront service đọc store/category/product/variant/image công khai qua RLS; image path dùng public URL của bucket `VITE_SUPABASE_PRODUCT_BUCKET` (mặc định `product-images`).
- Customer favorite service đọc/thêm/xóa `favorites` theo phiên; trang favorites đọc catalog và cho bỏ lưu qua RLS.
- Cart service lưu cart Guest trong localStorage; cart Customer dùng `add_cart_item()` và RLS. Sau đăng nhập, các SKU hợp lệ trong cart Guest được hợp nhất.
- Commerce service quản lý category/product/SKU, đọc và điều chỉnh stock, đọc/cập nhật order, lưu address, checkout COD và tạo review. RPC/RLS xác minh store/user; review chỉ được insert cho mặt hàng trong order DELIVERED.
- Management service mời/cập nhật/vô hiệu hóa Staff qua RPC có audit, đọc 100 audit events gần nhất, cập nhật contact settings và gọi report doanh thu đã xác minh permission ở database. Profit report chưa tính được vì chưa có cost price.
- Banner/promotion management service CRUD đi qua RLS; homepage đọc banner đang hiệu lực. Checkout gửi code tới overload database, khóa row chương trình, áp dụng giới hạn theo người/lượt và lưu redemption; tổng tiền client không được dùng để tính discount.
- Chat service tạo conversation, tải/gửi text, read marker, internal note, pin/assign/status; subscription Postgres Changes được dọn khi rời component. Cần bật/kiểm tra Realtime trên project Supabase trước khi dùng live.

### Edge Functions

| Endpoint | Bảo vệ | Tác dụng |
|---|---|---|
| `GET /functions/v1/auth-context` | JWT Supabase | Trả context của user đã xác thực |
| `POST /functions/v1/login-with-identifier` | verify JWT tắt (endpoint đăng nhập), kiểm tra CORS | Tra cứu `profiles.username` phía server, đăng nhập qua Supabase Auth và trả session mà không lộ email |
| `POST /functions/v1/staff-invitations` | JWT + `staff.create` + store scope | Tạo trực tiếp (khi có mật khẩu) hoặc gửi email mời tài khoản role STAFF phía server, ghi audit log |
| `POST /functions/v1/bootstrap-owner` | `x-bootstrap-token` bí mật server, verify JWT tắt có chủ đích | Tạo store và mời Owner đầu tiên; guard database khóa yêu cầu cạnh tranh |

### Database RPC commerce

| RPC | Quyền kiểm tra | Tác dụng |
|---|---|---|
| `adjust_inventory(variant_id, delta, reason)` | `inventory.update` trong store của variant | Cập nhật tồn, ghi movement và audit log |
| `add_cart_item(store_id, variant_id, quantity)` | `cart.manage` trong store | Tạo cart active và cộng dòng SKU |
| `set_customer_address_default(address_id)` | `customer.address.manage` của chủ địa chỉ | Đặt địa chỉ mặc định thuộc tài khoản gọi |
| `checkout_cart(cart_id, address_id, note)` | `order.create`, `checkout.create` | Tạo order từ giá database, khóa/trừ tồn, ghi lịch sử và làm trống cart |
| `update_order_status(order_id, status, note)` | `order.manage` trong store | Kiểm tra state transition, ghi lịch sử/audit và trả tồn nếu hủy |
| `create_customer_conversation(store_id, initial_message)` | `chat.send` | Tạo conversation, member và message đầu tiên |
| `assign_conversation(conversation_id, staff_id)` | `chat.assign` | Chỉ gán Staff đang active thuộc cùng store |
| `set_conversation_status(conversation_id, status)` | `chat.close` và quyền truy cập hội thoại | Mở/đóng conversation |
| `list_store_staff(store_id)` | `staff.manage` trong store | Liệt kê Staff active để Owner phân công |
| `list_store_staff_admin(store_id)` | `staff.manage` | Liệt kê Staff trong store cho Owner management UI |
| `update_store_staff_profile(staff_id, name, phone)` | `staff.update` trong store của Staff | Sửa tên/điện thoại và ghi audit |
| `set_store_staff_active(staff_id, active)` | `staff.update` để kích hoạt, `staff.disable` để vô hiệu hóa | Thu hồi/khôi phục quyền Staff và ghi audit |
| `get_store_revenue_report(store_id, from, to)` | `report.revenue.view` | Doanh thu gộp theo ngày, tối đa 366 ngày; loại đơn hủy/hoàn tiền |
| `update_store_settings(store_id, contact, address, announcement)` | `store.settings.manage` | Ghi contact settings và audit event |
| `checkout_cart(cart_id, address_id, note, promotion_code)` | `order.create`, `checkout.create`; promotion code kiểm tra ở DB | Base checkout cộng với validate/redeem discount và cập nhật tổng đơn nguyên tử |
| `set_conversation_pinned`, `set_message_pinned` | `chat.pin`, `chat.message.pin` | Ghim hội thoại/tin nhắn qua kiểm tra quyền |

Các RPC đã được cấp execute cho authenticated và tự kiểm tra quyền/phạm vi dữ liệu. Frontend commerce/chat gọi các RPC tương ứng khi Supabase được cấu hình. Những endpoint REST `/api/*` chưa được tạo; Supabase Auth SDK, Data API có RLS, PostgreSQL RPC và Edge Functions là server interface hiện tại.

Lời mời Staff/Owner cần SMTP/email được cấu hình trong Supabase. Bootstrap guard tự mở lại sau 15 phút nếu bị treo và chưa có Owner; sau khi đã có Owner, endpoint từ chối các lần gọi sau.

## Bảo mật và vận hành

- RLS bật cho bảng auth/RBAC/audit và các bảng commerce trong ba migration. Profile chỉ đọc/sửa của chính user; không cấp quyền trực tiếp để sửa role.
- Không lấy quyền từ `user_metadata`, query string, localStorage hoặc form gửi lên.
- `staff-invitations` lấy bearer JWT, gọi `auth.getUser`, đọc role/permission bằng RPC rồi mới dùng service role.
- `bootstrap-owner` yêu cầu secret ngẫu nhiên tối thiểu 32 ký tự và kiểm tra guard trong PostgreSQL.
- Audit log không ghi mật khẩu, token, service key hay bootstrap secret.
- Refresh context định kỳ và khi tab quay lại để giảm thời gian giữ quyền cũ sau khi tài khoản bị disable.
- Migration bật RLS cho commerce và đăng ký một số bảng chat vào publication `supabase_realtime` nếu publication tồn tại; cần `supabase db push`, bật/kiểm tra Realtime và xác nhận chính sách channel trên project thật.
- Review submission đã có UI/RLS; moderation UI, upload Storage/attachments, thanh toán online và notifications chưa hoàn thiện. Báo cáo chỉ có doanh thu gộp đơn đã giao; không có cost price/profit report.
- Đơn hàng, tồn kho, reviews, RLS/RPC và realtime chưa được kiểm thử tích hợp trên Supabase thật.

## Kiểm thử

Unit tests chạy bằng `cd frontend; npm test`. Chúng kiểm tra permission helper, role helper, redirect cùng origin và validate auth form. Chưa chạy test migration SQL, Supabase live, PostgreSQL/RLS/RPC, SMTP hoặc Google OAuth vì chưa có project/credentials; làm theo checklist trong [README](../../README.md#ki%E1%BB%83m-tra-tr%C6%B0%E1%BB%9Bc-khi-v%E1%BA%ADn-h%C3%A0nh).
