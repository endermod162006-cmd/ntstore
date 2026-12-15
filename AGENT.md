# AGENT.md — Bối cảnh và quy tắc xây dựng T-clothes

**Bắt buộc trước mọi lệnh:** Trước khi chạy bất kỳ lệnh nào hoặc sửa bất kỳ tệp nào trong repository, luôn đọc `AGENTS.md` và `AGENT.md` trước tiên, sau đó đọc `README.md`, `PROJECT_STRUCTURE.md` và tài liệu liên quan. `AGENTS.md` là sơ đồ đọc nhanh và quy trình khởi động, kiểm tra, commit, merge, xác minh Vercel; các quy tắc ở đó áp dụng cho mọi prompt giao việc trong repo. Nội dung bên dưới phân biệt rõ mã nguồn hiện có với giới hạn vận hành thực tế.

## 1. Tổng quan nhanh

T-clothes là một đồ án thương mại điện tử thời trang cho cả gia đình. Repository dùng **một frontend React/Vite** cho storefront, tài khoản và khu vực quản trị theo mô hình đa chi nhánh (`OWNER` → `BRANCH_MANAGER` → `SALES_STAFF`, cùng `CUSTOMER` và Guest).

### Đã có trong mã nguồn

- Storefront React + Vite, CSS Variables, Lucide React; catalog và chi nhánh đọc từ Supabase khi cấu hình và dùng mẫu chỉ trong development chưa cấu hình.
- React Router với `AuthProvider`, luồng email/mật khẩu, Google OAuth, khôi phục/reset password, callback và session.
- Supabase Auth + PostgreSQL RBAC/RLS/RPC phân cấp: `OWNER` (toàn cửa hàng & chi nhánh) → `BRANCH_MANAGER` (chỉ chi nhánh được gán) → `SALES_STAFF` (chỉ chi nhánh được gán), `CUSTOMER`, Guest.
- Hệ thống chi nhánh `branches` thuộc `stores` (tạo sẵn idempotent `"Hà Nội"` [`HN`] và `"TP. Hồ Chí Minh"` [`HCM`]), giới hạn dữ liệu ở phía database (`has_branch_permission`, RLS, RPC), ngừng hoạt động bảo toàn lịch sử.
- Tồn kho chi nhánh (`branch_inventory_stock`, `branch_inventory_movements`) + đối soát tồn kho cũ (`legacy_inventory_reconciliation`) giữ nguyên tổng tồn không nhân đôi; `checkout_cart` gán chi nhánh xử lý và trừ đúng tồn kho chi nhánh khi đặt đơn COD.
- Luồng giao dịch tại quầy / ghi nhận thanh toán (`pos_transactions`) tách biệt hoàn toàn với checkout online (`orders`), cùng luồng đề xuất nhập hàng (`stock_requests`): trạng thái `DRAFT → PENDING_APPROVAL → APPROVED/REJECTED/CANCELLED → COMPLETED`, lưu lịch sử thay đổi, người tạo/duyệt, lý do từ chối, khóa nguyên tử chống tự duyệt và duyệt trùng; `BRANCH_MANAGER` nhập hàng trực tiếp có audit log.
- Báo cáo doanh thu hợp nhất `get_store_revenue_report` (múi giờ `Asia/Ho_Chi_Minh`, một nguồn số liệu duy nhất, không nhân bản theo lịch sử trạng thái; lọc ngày & chi nhánh; không hiển thị lợi nhuận khi chưa có giá vốn).
- UI nghiệp vụ đầy đủ tại `BranchOperationsPages.jsx`, `CommercePages.jsx`, `WorkspacePages.jsx`, `ChatPage.jsx`.

### Chưa hoàn thiện hoặc giới hạn phạm vi

- Thanh toán ngân hàng tự động / ví điện tử thật chưa tích hợp; thanh toán online giữ ở mức COD và giao dịch tại quầy chỉ là **ghi nhận thanh toán thủ công sau duyệt**, không giả lập giao dịch ngân hàng đã thu tiền.
- Báo cáo không hiển thị lợi nhuận do chưa lưu giá vốn (COGS) và chi phí vận hành.
- Review submission có UI khi đơn đã giao; moderation UI và thông báo realtime đơn hàng/duyệt chưa mở rộng. Image API `backend/` cần triển khai riêng khi lên production.

Không nói một chức năng “đang hoạt động trên production” chỉ vì đã có code; phải đối chiếu deployment SHA và kiểm tra trực tiếp dịch vụ tương ứng.

## 2. Cây thư mục thực tế

- `frontend/src/App.jsx`: route public, account và management (bao gồm `/management/branches`, `/management/pos`, `/management/approvals`).
- `frontend/src/auth/`: AuthProvider (kèm `branchId`, `branchName`, `needsBranchAssignment`), permission constants/helpers, gates và protected route.
- `frontend/src/components/`: `AuthPage`, `AuthField`, `BrandMark`, `RoleBadge`, `SupportChatWidget`, `ChatThreadMessages`.
- `frontend/src/hooks/`: `useSupportChat` quản lý danh sách hội thoại, realtime, gửi lạc quan + thử lại bằng `client_message_id`, thu hồi và đếm chưa đọc dùng chung giữa widget trang chủ và trang chat đầy đủ.
- `frontend/src/data/`: danh mục cố định 105 loại sản phẩm (`categories.js`) và sản phẩm minh họa; không coi là dữ liệu production.
- `frontend/src/layouts/`: AccountLayout, ManagementLayout (hiển thị chi nhánh và cảnh báo nếu chưa phân công chi nhánh).
- `frontend/src/pages/BranchOperationsPages.jsx`: quản lý chi nhánh, bán tại quầy (POS), hàng chờ duyệt, phiếu nhập và báo cáo doanh thu hợp nhất.
- `frontend/src/pages/WorkspacePages.jsx`: dashboard, hồ sơ, quản lý/phân công nhân sự theo chi nhánh và router dispatch module.
- `frontend/src/pages/CommercePages.jsx`, `ChatPage.jsx`: tồn kho chi nhánh & đối soát tồn cũ, đơn hàng gắn chi nhánh, checkout COD chọn/tự gán chi nhánh, catalog và hộp thư hỗ trợ realtime `/account/messages` và `/management/messages`.
- `frontend/src/services/`: Supabase client, auth, storefront, cart, commerce, `chatService` (Realtime + RPC bảo mật), management (`branches`, `POS`, `stock_requests`, `revenue`).
- `frontend/src/styles/`: `tokens.css`, `app.css` (slider trang chủ `HeroSliderShowcase` / `ManagedBannerSlider` tự chuyển 5 giây qua `frontend/src/utils/heroSlider.js`, hiệu ứng xuất hiện thẻ trang chủ, hỗ trợ `prefers-reduced-motion` và widget chat góc dưới), `workspace.css` và các stylesheet storefront/auth; `COLOR_SYSTEM.md` là quy chuẩn màu.
- `frontend/tests/`: unit test (`auth-access.test.js`, `rbac-branches.test.js`, `chat.test.js`, `hero-slider.test.js`, `footer-pages.test.js`, `scroll-reveal.test.js`, `fixed-categories.test.js`, `demo-catalog.test.js`, `image-studio.test.js`, `product-code.test.js`).
- `supabase/migrations/`: nguồn schema duy nhất (`20261207000100` → `20261216000100`).
- `supabase/functions/`: endpoint Edge Function (`auth-context`, `login-with-identifier`, `staff-invitations`, `bootstrap-owner`).
- `docs/architecture/`, `docs/deployment/`: kiến trúc RBAC/chi nhánh/phê duyệt và hướng dẫn Supabase/Vercel.
- `PROJECT_STRUCTURE.md`: cây chi tiết và trạng thái module.

Chỉ tạo thư mục/module khi có mã nguồn hoặc nhu cầu cụ thể; tránh `.gitkeep`/placeholder thừa.

## 3. Quy tắc kiến trúc

1. Dùng chung một frontend và shared components; không tạo bốn ứng dụng theo Guest/Customer/Staff/Owner.
2. Tách trình bày, nghiệp vụ server và dữ liệu/policy. Màn hình không thay thế API/RLS.
3. React Router là nguồn route; không tự quản lý `pushState` song song với router.
4. Giữ stack React/Vite, React Router, Supabase Auth/PostgreSQL và CSS token đã có. Chỉ thêm thư viện khi yêu cầu cần và cập nhật README.
5. `supabase/migrations/` là nguồn schema duy nhất hiện tại. Mỗi thay đổi schema được ghi migration theo thứ tự và review trước khi áp dụng.
6. Giữ lại thay đổi có sẵn của người dùng. Trước khi chỉnh sửa, kiểm tra `git status` và diff; không xóa/ghi đè logo, asset hay thay đổi UI chưa commit ngoài phạm vi yêu cầu.

## 4. Quy tắc role và permission

Các role:

- `CUSTOMER`: đăng ký công khai và Google OAuth mặc định; chỉ dùng các quyền mua sắm/tài khoản được seed rõ (`store_id = null, branch_id = null`).
- `SALES_STAFF`: nhân viên bán hàng gắn `store_id` và `branch_id` được phân công (nhân viên cũ chuyển đổi không gán bừa chi nhánh, bị khóa thao tác nghiệp vụ chi nhánh cho tới khi `OWNER` phân công). Được xem tồn kho chi nhánh, xử lý đơn online thuộc chi nhánh, trả lời chat, tạo nháp/gửi duyệt yêu cầu ghi nhận thanh toán tại quầy và yêu cầu nhập hàng; bị cấm tự duyệt hoặc chỉnh tồn kho trực tiếp.
- `BRANCH_MANAGER`: quản lý duy nhất chi nhánh được gán (`branch_id NOT NULL`). Được tạo/sửa/khóa `SALES_STAFF` thuộc chi nhánh đó, duyệt/từ chối giao dịch & phiếu nhập hàng của nhân viên (bị cấm tự duyệt), nhập hàng trực tiếp có audit log và xem báo cáo doanh thu chi nhánh mình. Không được tạo/sửa `OWNER` hoặc `BRANCH_MANAGER` khác, không được quản lý chi nhánh và không thể truy cập dữ liệu chi nhánh khác.
- `OWNER`: quản lý toàn bộ cửa hàng và mọi chi nhánh (`branch_id = null`). Được thêm/sửa/ngừng hoạt động chi nhánh, phân công vai trò/chi nhánh nhân sự, đối soát tồn kho cũ, duyệt giao dịch, xem báo cáo hợp nhất toàn cửa hàng & so sánh từng chi nhánh, cấu hình catalog/banner/promotion/cài đặt/audit logs.
- Guest là trạng thái chưa đăng nhập, không lưu vào bảng role.

Quy tắc bắt buộc:

1. Permission code khai báo tập trung ở `frontend/src/auth/permissions.js` và mapping có thẩm quyền trong migration/RPC. Không rải string quyền tùy ý.
2. Frontend chỉ dùng permissions và thông tin chi nhánh nhận từ `get_my_access_context()` để dựng menu và guard. Không coi localStorage, metadata hoặc state client là nguồn cấp quyền.
3. Mỗi route/chức năng được bảo vệ bằng permission cụ thể; mặc định từ chối khi thiếu permission hoặc thiếu chi nhánh hợp lệ.
4. Mọi thao tác đặc quyền xác minh JWT, role, permission, `store_id` và `branch_id` ở server/database (`has_permission`, `has_branch_permission`, `is_store_owner`, `my_branch_id`). Không tin `userId`, `role`, `storeId`, `branchId`, giá hoặc số lượng do client gửi.
5. RLS áp dụng cho dữ liệu sở hữu bởi user/store/branch; các bảng `branch_inventory_stock`, `pos_transactions`, `stock_requests` thu hồi DML trực tiếp và chỉ cho mutate qua `SECURITY DEFINER` RPC nguyên tử (`FOR UPDATE`). Không dùng service-role key trong trình duyệt; Edge Function chỉ nhận secret qua server environment.
6. Đăng ký public và Google OAuth chỉ cấp `CUSTOMER` từ trigger database (`handle_new_auth_user`). Không thêm role selector công khai hoặc tin `user_metadata`.
7. Nhân sự nội bộ (`BRANCH_MANAGER` / `SALES_STAFF`) được tạo/mời qua `staff-invitations` với kiểm tra cấp bậc và chi nhánh ở server; `OWNER` đầu tiên qua `bootstrap-owner`.
8. Không để Owner mặc nhiên kế thừa quyền Customer; mapping mỗi role được seed tường minh.
9. Field cần giới hạn phải bảo vệ ở DB bằng column grant, RLS hoặc function trigger/RPC; chỉ ẩn input không đủ.
10. Log audit và `pos_transaction_history` / `stock_request_history` không ghi mật khẩu, bearer token, OAuth secret, service key hoặc bootstrap secret.

## 5. Ma trận chức năng đích

| Chức năng | Guest | Customer | Sales Staff | Branch Manager | Owner |
|---|:---:|:---:|:---:|:---:|:---:|
| Xem/tìm sản phẩm công khai | Có | Có | Có | Có | Có |
| Cart | Có | Có | Không | Không | Không |
| Checkout COD / favorites / review / chat gửi | Không | Có | Không | Không | Không |
| Xem tồn kho / xử lý đơn online | Không | Không | Chi nhánh mình | Chi nhánh mình | Toàn cửa hàng |
| Lập nháp & gửi duyệt thanh toán quầy / nhập hàng | Không | Không | Chi nhánh mình | Chi nhánh mình | Có |
| Duyệt/từ chối yêu cầu (chống tự duyệt) & nhập thẳng | Không | Không | Không | Chi nhánh mình | Toàn cửa hàng |
| Tạo & quản lý nhân sự | Không | Không | Không | `SALES_STAFF` cùng CN | Toàn cửa hàng |
| Báo cáo doanh thu hợp nhất & so sánh chi nhánh | Không | Không | Không | Chi nhánh mình | Toàn cửa hàng |
| Quản lý chi nhánh, đối soát tồn cũ, catalog, banner, settings, audit | Không | Không | Không | Không | Có |

Ma trận phản ánh đầy đủ cấu hình role/RLS/RPC và Edge Function hiện tại sau các migration tới `20261215000200`. Thanh toán ngân hàng trực tuyến và báo cáo lợi nhuận (COGS) chưa triển khai.

## 6. Bảo mật và xác thực

- Supabase Auth quản lý password và session; không tự lưu mật khẩu hoặc token vào bảng profile.
- Email signup, Google OAuth, reset callback và email invitation cần cấu hình redirect allow list/SMTP trong Supabase.
- `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (hoặc anon key legacy) là biến client. Không bao giờ đặt service-role hoặc OAuth secret trong `VITE_*`.
- Catalog ảnh dùng public Storage bucket `product-images` (hoặc `VITE_SUPABASE_PRODUCT_BUCKET`); upload chỉ được mở khi đã có UI/policy phù hợp.
- `bootstrap-owner` tắt verify-JWT có chủ đích vì chưa có Owner, nhưng phải giữ `OWNER_BOOTSTRAP_SECRET` đủ mạnh, HTTPS, database guard và endpoint một lần. Xóa secret sau bootstrap.
- Staff endpoint phải xác minh user qua Supabase Auth và RPC trước khi dùng service role; store scope chỉ lấy từ database context.
- UI hiển thị trạng thái loading, anonymous, authenticated, inactive, error và unconfigured; không vẽ giao diện quản trị trong lúc chưa nạp quyền (`ProtectedRoute` hiển thị thẻ tải chờ xác minh). Các màn `ShopLayout`, `AccountLayout` và `ManagementLayout` hiển thị nhãn vai trò/chi nhánh bằng `RoleBadge` (từ `get_my_access_context()`, không suy từ email/metadata/localStorage) cùng nút `Đăng xuất` rõ trên desktop và mobile. Mỗi tab lưu phiên riêng trong `sessionStorage` với `storageKey` cô lập `BroadcastChannel` (`authStorage.js`, không đọc `localStorage`, cô lập cả khi nhân bản tab và giữ nguyên qua OAuth redirect); khi đăng xuất chỉ kết thúc phiên cục bộ (`signOut({ scope: 'local' })`), xóa cache/token của tab hiện tại, chặn phản hồi `get_my_access_context()` cũ ghi đè phiên mới và kiểm tra `pageshow` bfcache để ngăn quay lại xem dữ liệu cũ.
- Sanitise lỗi hiển thị; không đưa chi tiết SQL/service nội bộ ra giao diện.

## 7. UI và accessibility

1. Tuân thủ `frontend/COLOR_SYSTEM.md` và `frontend/src/styles/tokens.css`; không tạo palette riêng theo role.
2. Dùng logo T-clothes duy nhất từ `frontend/src/components/BrandMark.jsx` và asset `frontend/src/assets/brand/`. Không dùng logo T-compapy trên website.
3. Ưu tiên spacing theo bội số 8px, cùng hệ bo góc/typography, responsive Desktop/Tablet/Mobile.
4. Có loading/empty/error/success/disabled states phù hợp. Trạng thái không chỉ thể hiện bằng màu.
5. Form có label, error association, bàn phím và focus rõ; target độ tương phản WCAG AA.
6. Không hiển thị Google/Apple hoặc phương thức thanh toán (Visa, Mastercard, MoMo) như đã bật khi chưa cấu hình thật; footer chỉ hiển thị COD và thông tin liên hệ/chi nhánh/tin tức từ `loadPublicStoreInfo()`.
7. Dữ liệu demo phải gắn nhãn; không dùng để tạo số liệu quản lý hoặc quyết định tồn kho/đơn hàng.
8. Nội dung 16 trang thông tin & chính sách ở footer lưu tại `frontend/src/data/footerPages.js` (`FOOTER_GROUPS`, `FOOTER_PAGES`) và hiển thị qua layout dùng chung `frontend/src/pages/FooterInfoPage.jsx`. Để thêm hoặc sửa một trang chính sách, chỉ cần cập nhật `FOOTER_GROUPS`/`FOOTER_PAGES` (`App.jsx` tự đăng ký route từ `getAllFooterPages()` và cập nhật tiêu đề trang qua `getFooterPageByPath()`), giữ đồng bộ với `COD`, chi nhánh, chat hỗ trợ, không dùng chữ "Đang cập nhật" hay thông tin bịa đặt và chạy `frontend/tests/footer-pages.test.js`.

## 8. Test và quy trình làm việc

Sau thay đổi liên quan, chạy các lệnh phù hợp trong `frontend/`:

```powershell
npm test
npm run build
```

Test hiện có là unit test; không thay cho kiểm thử live Supabase, migration SQL, RLS, RPC, OAuth, email hoặc browser/device. Không tuyên bố các kiểm tra chưa chạy.

Trước khi hoàn tất:

1. Xem `git diff` và `git status`; phân biệt thay đổi người dùng có từ trước.
2. Cập nhật README/PROJECT_STRUCTURE/docs khi trạng thái kiến trúc hoặc cách chạy đổi.
3. Nêu files changed, quyết định quan trọng, test đã chạy, phần chưa thể kiểm chứng và việc cần cấu hình ngoài repository.
4. Theo quy trình commit, push `nhtamcons`, merge/push `main` và xác minh Vercel trong `AGENTS.md`; không đưa thay đổi có sẵn của người dùng vào commit ngoài phạm vi.
