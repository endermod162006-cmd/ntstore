# AGENT.md — Bối cảnh và quy tắc xây dựng T-clothes

Đọc `AGENTS.md` trước mọi công việc, sau đó đọc `README.md`, `PROJECT_STRUCTURE.md` và tài liệu liên quan trước khi sửa repository. `AGENTS.md` là sơ đồ đọc nhanh và quy trình khởi động, kiểm tra, commit, merge, xác minh Vercel; các quy tắc ở đó áp dụng cho mọi prompt giao việc trong repo. Nội dung bên dưới phân biệt rõ mã nguồn hiện có với module đang ở trạng thái kế hoạch; nếu mô tả trạng thái cũ khác mã nguồn/live, kiểm tra lại nguồn sở hữu.

## 1. Tổng quan nhanh

T-clothes là một đồ án thương mại điện tử thời trang cho cả gia đình. Repository dùng **một frontend React/Vite** cho storefront, tài khoản và khu vực quản trị. Mục tiêu nghiệp vụ gồm catalog, cart, checkout, đơn hàng, tồn kho, phân quyền, nhân viên và chat.

### Đã có trong mã nguồn

- Storefront React + Vite, CSS Variables, Lucide React; catalog dùng Supabase khi cấu hình và chỉ dùng mẫu trong development chưa cấu hình.
- React Router với AuthProvider, luồng email/mật khẩu, Google OAuth, khôi phục/reset password, callback và session.
- Supabase Auth + PostgreSQL RBAC/RLS migration tại `supabase/migrations/`.
- Commerce schema/RLS cho catalog, cart, địa chỉ, order, inventory, favorites, reviews và chat; RPC cho checkout, tồn kho, chuyển trạng thái đơn và thao tác hội thoại.
- Storefront service đọc catalog, Customer favorites và Guest/Customer cart; checkout tạo đơn COD khi Supabase sẵn sàng.
- UI nghiệp vụ cho quản lý sản phẩm/SKU, danh mục, tồn kho, đơn hàng, banner/promotion, nhân viên, báo cáo doanh thu, cài đặt liên hệ, nhật ký, địa chỉ, favorites/reviews và chat text đã được nối với service/database; storefront dùng banner hoạt động và checkout xác minh mã giảm giá ở database.
- `PermissionGate`, `ProtectedRoute`, AccountLayout, ManagementLayout và route kiểm tra permission.
- Function mời Staff có xác minh JWT, permission và store scope; function khởi tạo Owner có secret riêng và database guard.
- Customer tự cập nhật họ tên/số điện thoại qua policy giới hạn cột; form mời Staff chỉ dành cho Owner.

### Chưa hoàn thiện hoặc chưa có dịch vụ live

- Frontend đã có website Vercel production theo `README.md`; Supabase project đang được sử dụng. Trạng thái áp dụng từng migration, Google OAuth, SMTP, Edge Function secrets và Storage trên môi trường live phải kiểm tra lại trước khi khẳng định.
- Review submission có UI khi đơn đã giao; moderation UI chưa có. Upload ảnh/tệp, payments và notifications chưa hoàn thiện. Báo cáo mới tổng hợp doanh thu gộp; chưa có cost price để tính lợi nhuận.
- Chat text/realtime và các trang commerce chưa có bằng chứng kiểm thử tích hợp hai phiên trên Supabase live trong tài liệu; không khẳng định hoạt động production trước khi chạy checklist.
- Dashboard hiện hiển thị role/permission/store context, chưa phải dashboard số liệu bán hàng.

Không nói một chức năng “đang hoạt động” chỉ vì đã có route, permission code, mock data hoặc schema dự kiến. Báo cụ thể điều đã chạy và chưa chạy.

## 2. Cây thư mục thực tế

- `frontend/src/App.jsx`: route public, account và management.
- `frontend/src/auth/`: AuthProvider, permission constants/helpers, gates và protected route.
- `frontend/src/components/`: AuthPage, AuthField, BrandMark.
- `frontend/src/data/`: sản phẩm minh họa; không coi là dữ liệu production.
- `frontend/src/layouts/`: AccountLayout, ManagementLayout.
- `frontend/src/pages/WorkspacePages.jsx`: dashboard, hồ sơ, lời mời Staff và router dispatch module.
- `frontend/src/pages/CommercePages.jsx`, `ChatPage.jsx`: UI commerce/account và hội thoại text.
- `frontend/src/services/`: Supabase client, auth, catalog, favorites, cart, commerce, chat và management service.
- `frontend/src/styles/tokens.css`: token dùng chung; `COLOR_SYSTEM.md` là quy chuẩn màu.
- `frontend/tests/`: unit test permission, redirect và validate.
- `supabase/migrations/`: nguồn migration đang dùng; không nhân bản migration sang `database/`.
- `supabase/migrations/20261207000200_commerce_schema_and_rls.sql`: schema/RLS commerce và RPC; cần kiểm thử bằng Supabase/PostgreSQL trước khi dùng production.
- `supabase/migrations/20261207000300_store_operations.sql`: Staff lifecycle, settings, banner/promotion và revenue RPC; cần kiểm thử trên PostgreSQL/Supabase trước production.
- `supabase/functions/`: endpoint Edge Function cần quyền server.
- `docs/architecture/`, `docs/deployment/`: kiến trúc RBAC và hướng dẫn Supabase/Vercel.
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

- `CUSTOMER`: đăng ký công khai, chỉ dùng các quyền mua sắm/tài khoản được seed rõ.
- `STAFF`: được Owner mời; quyền thao tác tồn kho, đơn hàng, chat được phân công.
- `OWNER`: quyền quản lý cửa hàng được khai báo riêng.
- Guest là trạng thái chưa đăng nhập, không lưu vào bảng role.

Quy tắc bắt buộc:

1. Permission code khai báo tập trung ở `frontend/src/auth/permissions.js` và mapping có thẩm quyền trong migration/RPC. Không rải string quyền tùy ý.
2. Frontend chỉ dùng permissions nhận từ `get_my_access_context()` để dựng menu và guard. Không coi localStorage, metadata hoặc state client là nguồn cấp quyền.
3. Mỗi route/chức năng được bảo vệ bằng permission cụ thể; mặc định từ chối khi thiếu permission.
4. Mọi thao tác đặc quyền xác minh JWT, role, permission và `store_id` ở server/database. Không tin `userId`, `role`, `storeId`, giá hoặc số lượng do client gửi.
5. RLS áp dụng cho dữ liệu sở hữu bởi user/store. Không dùng service-role key trong trình duyệt; Edge Function chỉ nhận secret qua server environment.
6. Đăng ký public chỉ cấp `CUSTOMER` từ trigger database. Không thêm role selector. Không mở API public tự nâng thành Staff/Owner.
7. Staff được mời qua `staff-invitations`; Owner đầu tiên qua `bootstrap-owner`. Không sửa role qua form/browser Data API.
8. Không để Owner mặc nhiên kế thừa quyền Customer; mapping mỗi role được seed tường minh.
9. Field cần giới hạn phải bảo vệ ở DB bằng column grant, RLS hoặc function trigger/RPC; chỉ ẩn input không đủ.
10. Log audit không ghi mật khẩu, bearer token, OAuth secret, service key hoặc bootstrap secret.

## 5. Ma trận chức năng đích

| Chức năng | Guest | Customer | Staff | Owner |
|---|:---:|:---:|:---:|:---:|
| Xem/tìm sản phẩm | Có | Có | Có | Có |
| Cart | Có | Có | Không | Không |
| Đặt hàng/checkout/favorites/review/chat gửi | Không | Có | Không | Không |
| Xem tồn kho/xử lý đơn | Không | Không | Có | Có |
| Trả lời/ghim chat, internal note | Không | Không | Có | Có |
| Chat theo phân công | Không | Không | Có | Có |
| Xem tất cả/phân công chat | Không | Không | Không | Có |
| CRUD sản phẩm/giá/danh mục/banner/promotion | Không | Không | Không | Có |
| Mời/quản lý Staff, báo cáo, settings, audit | Không | Không | Không | Có |

Ma trận là đặc tả nghiệp vụ; chỉ các quyền có mapping/RLS/service đã triển khai mới được bật. Commerce UI/service đã nối catalog/SKU, inventory, orders, address, COD checkout, favorites, eligible reviews và chat text. Migration/RLS và các luồng này chưa qua kiểm thử Supabase live; các giới hạn liệt kê tại mục 1 vẫn phải được giữ chính xác.

## 6. Bảo mật và xác thực

- Supabase Auth quản lý password và session; không tự lưu mật khẩu hoặc token vào bảng profile.
- Email signup, Google OAuth, reset callback và email invitation cần cấu hình redirect allow list/SMTP trong Supabase.
- `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (hoặc anon key legacy) là biến client. Không bao giờ đặt service-role hoặc OAuth secret trong `VITE_*`.
- Catalog ảnh dùng public Storage bucket `product-images` (hoặc `VITE_SUPABASE_PRODUCT_BUCKET`); upload chỉ được mở khi đã có UI/policy phù hợp.
- `bootstrap-owner` tắt verify-JWT có chủ đích vì chưa có Owner, nhưng phải giữ `OWNER_BOOTSTRAP_SECRET` đủ mạnh, HTTPS, database guard và endpoint một lần. Xóa secret sau bootstrap.
- Staff endpoint phải xác minh user qua Supabase Auth và RPC trước khi dùng service role; store scope chỉ lấy từ database context.
- UI hiển thị trạng thái loading, anonymous, authenticated, inactive, error và unconfigured; không vẽ giao diện quản trị trong lúc chưa nạp quyền.
- Sanitise lỗi hiển thị; không đưa chi tiết SQL/service nội bộ ra giao diện.

## 7. UI và accessibility

1. Tuân thủ `frontend/COLOR_SYSTEM.md` và `frontend/src/styles/tokens.css`; không tạo palette riêng theo role.
2. Dùng logo T-clothes duy nhất từ `frontend/src/components/BrandMark.jsx` và asset `frontend/src/assets/brand/`. Không dùng logo T-compapy trên website.
3. Ưu tiên spacing theo bội số 8px, cùng hệ bo góc/typography, responsive Desktop/Tablet/Mobile.
4. Có loading/empty/error/success/disabled states phù hợp. Trạng thái không chỉ thể hiện bằng màu.
5. Form có label, error association, bàn phím và focus rõ; target độ tương phản WCAG AA.
6. Không hiển thị Google/Apple hoặc tính năng thanh toán như đã bật khi chưa cấu hình thật.
7. Dữ liệu demo phải gắn nhãn; không dùng để tạo số liệu quản lý hoặc quyết định tồn kho/đơn hàng.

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
