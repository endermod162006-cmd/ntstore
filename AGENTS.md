# Hướng dẫn bắt buộc cho AI — T-clothes

**Quy tắc bắt buộc trước mọi lệnh:** Trước mọi yêu cầu, thao tác sửa mã nguồn hoặc chạy bất kỳ lệnh nào trong repository này, AI và người vận hành **bắt buộc phải đọc `AGENTS.md` và `AGENT.md` trước tiên**, sau đó đọc `README.md`, `PROJECT_STRUCTURE.md` và tài liệu/mã nguồn sở hữu phần sắp sửa. Khi viết prompt hướng dẫn AI làm việc với đồ án, luôn đặt yêu cầu đọc `AGENTS.md` và `AGENT.md` trước mọi lệnh ở đầu prompt và đưa quy trình chạy, kiểm tra, commit, merge, xác minh Vercel ở mục cuối vào prompt. Cập nhật sơ đồ này khi đường dẫn hoặc kiến trúc đổi.

## Sơ đồ đọc nhanh

| Việc cần tìm | Nguồn chính |
| --- | --- |
| Tổng quan, lệnh chạy, trạng thái hiện tại | `README.md`, `package.json`, `PROJECT_STRUCTURE.md` |
| Route và màn storefront, đăng nhập, account, management | `frontend/src/App.jsx` (kèm `SupportChatWidget` ở góc dưới storefront và route 16 trang footer); màn nghiệp vụ tại `frontend/src/pages/` (`BranchOperationsPages.jsx`, `CommercePages.jsx`, `WorkspacePages.jsx`, `ChatPage.jsx`, `FooterInfoPage.jsx`) |
| Session theo từng tab, Google OAuth, RBAC phân tầng & route guard | `frontend/src/auth/`, `frontend/src/utils/authStorage.js` (`storageKey` cô lập từng tab), `frontend/src/services/authService.js`, `frontend/src/services/supabaseClient.js`, `frontend/src/components/AuthPage.jsx`, `frontend/src/components/RoleBadge.jsx` |
| Chi nhánh, bán tại quầy (POS), phê duyệt, tồn kho, đơn online, báo cáo | `frontend/src/services/managementService.js`, `frontend/src/services/commerceService.js`, `frontend/src/services/cartService.js`, `frontend/src/services/storefrontService.js` (`loadPublicStoreInfo`), `frontend/src/pages/BranchOperationsPages.jsx`, `frontend/src/pages/CommercePages.jsx`, `frontend/src/pages/WorkspacePages.jsx` |
| Chat hỗ trợ khách hàng realtime & thu hồi tin | `frontend/src/components/SupportChatWidget.jsx`, `frontend/src/components/ChatThreadMessages.jsx`, `frontend/src/hooks/useSupportChat.js`, `frontend/src/pages/ChatPage.jsx`, `frontend/src/services/chatService.js`, `frontend/src/utils/chatHelpers.js` |
| Danh mục, chính sách footer và dữ liệu mẫu | `frontend/src/data/` (`categories.js`, `footerPages.js` chứa 16 trang chính sách/hướng dẫn footer, `products.js` không phải dữ liệu production) |
| CSS, hiệu ứng cuộn, slider & hệ màu | `frontend/src/styles/`, `frontend/src/utils/scrollReveal.js`, `frontend/src/utils/heroSlider.js` (`HERO_AUTOPLAY_INTERVAL_MS` 5s, tạm dừng hover/focus/tab, bàn phím/vuốt), `frontend/COLOR_SYSTEM.md` |
| Image API riêng | `backend/src/`, `backend/README.md`; `frontend/src/services/imageProcessingService.js`; proxy trong `frontend/vite.config.js` |
| Schema, chi nhánh, RBAC, chat realtime, đối soát kho, RLS, RPC | `supabase/migrations/` (gồm `20261215000100_branches_rbac_approvals_reporting.sql`, `20261215000200_service_role_table_grants.sql`, `20261216000100_realtime_support_chat_v2.sql`) |
| Supabase Edge Functions | `supabase/functions/` gồm `auth-context`, `login-with-identifier`, `staff-invitations`, `bootstrap-owner` |
| Cấu hình Auth và hướng dẫn deploy | `supabase/config.toml`, `docs/architecture/auth-rbac.md`, `docs/deployment/supabase-vercel.md`, `frontend/vercel.json` |
| Test | `frontend/tests/` (`auth-access.test.js`, `rbac-branches.test.js`, `chat.test.js`, `footer-pages.test.js`, `hero-slider.test.js`, `scroll-reveal.test.js`), `backend/tests/`; script ở `package.json` |

Luồng chính: trình duyệt → React/Vite → Supabase Auth (email hoặc Google), Data API/RPC (`OWNER` → `BRANCH_MANAGER` → `SALES_STAFF`, `CUSTOMER`, Guest) và Edge Functions. Image API Node trong `backend/` là dịch vụ riêng cho xử lý ảnh; `npm run dev` ở gốc chạy image API và Vite. Vercel build `frontend/`; Supabase và image API cần cấu hình, triển khai riêng. Sơ đồ route thực tế nằm ở cuối `frontend/src/App.jsx`; không coi sơ đồ này là bằng chứng một chức năng đã hoạt động trên production.

## Bắt đầu mỗi công việc

1. Đọc `AGENTS.md` và `AGENT.md` trước mọi lệnh, rồi kiểm tra `git status` và diff trước khi sửa; giữ nguyên thay đổi đã có của người dùng.
2. Trong prompt giao việc, yêu cầu khởi động và kiểm tra **toàn bộ dịch vụ liên quan**: `npm --prefix frontend ci` và `npm --prefix backend install` nếu thiếu dependencies, sau đó `npm run dev` từ gốc để chạy Vite + image API. Không mở thêm bản Vite nếu cổng đã có server. Kiểm tra `GET /api/health` và tải trang local.
3. Với công việc cần đăng nhập hoặc dữ liệu, kiểm tra `frontend/.env.local` có `VITE_SUPABASE_URL` và publishable/anon key hợp lệ, kết nối tới project Supabase đích, migration/function cần thiết đã triển khai và Google provider cùng redirect URL đã cấu hình. Nếu dùng Supabase local, chạy `supabase start` sau khi kiểm tra Docker/CLI và dùng URL/key local do CLI cấp. `npm run dev` không tự khởi động Supabase. Không đưa secret hoặc nội dung `.env.local` vào prompt, log, commit hay Vite client env.
4. Kiểm tra luồng Google OAuth thật khi công việc chạm xác thực: nút đăng nhập, chuyển tới Google, callback `/auth/callback`, session và quyền sau đăng nhập. Không gọi kiểm tra này là đạt nếu chỉ build hoặc mở trang đăng nhập.

## Hoàn tất mọi thay đổi được giao

1. Chạy test/build phù hợp (`npm test`, `npm run build` ở gốc cho thay đổi code) và kiểm tra diff. Nêu rõ phần không thể chạy vì thiếu dịch vụ hoặc quyền.
2. Commit **chỉ các file của công việc** trên nhánh `nhtamcons`, không gom các thay đổi có sẵn khác. Push `nhtamcons`, gộp commit đã kiểm tra vào `main` rồi push `main`; giải quyết xung đột bằng cách giữ các thay đổi hợp lệ của cả hai phía. Nếu một bước bị chặn bởi quyền truy cập, conflict chưa thể giải quyết hoặc kiểm tra thất bại, dừng ở bước đó và báo trạng thái chính xác; không tuyên bố đã merge/deploy.
3. Sau khi push `main`, đợi Vercel production deployment hoàn tất. Đối chiếu deployment Git SHA với commit trên `main`, mở `https://tclothestore.vercel.app/` và các route liên quan, kiểm tra nội dung/hành vi đã sửa. Chỉ kết luận site đã cập nhật khi deployment và kiểm tra live đều xác nhận. Với thay đổi chỉ ở tài liệu, đối chiếu deployment SHA và site còn tải được; nội dung tài liệu sẽ không xuất hiện trên website.
4. Báo commit SHA của `nhtamcons`/`main`, kết quả push, deployment SHA/URL, test và giới hạn kiểm tra. Không tự sửa hoặc commit file ngoài phạm vi để làm sạch working tree.

Các quy tắc chi tiết về kiến trúc, quyền, bảo mật và giao diện trong `AGENT.md` vẫn áp dụng. Để thêm hoặc sửa nội dung các trang thông tin/chính sách ở footer, cập nhật `FOOTER_GROUPS` và `FOOTER_PAGES` trong `frontend/src/data/footerPages.js` (mục `FooterInfoPage.jsx` hiển thị layout dùng chung, `App.jsx` tự động sinh `<Route>` từ `getAllFooterPages()` và dữ liệu thật từ `loadPublicStoreInfo()`), rồi chạy `frontend/tests/footer-pages.test.js`. Khi trạng thái trong tài liệu khác mã nguồn hoặc môi trường live, kiểm tra nguồn sở hữu và ghi nhận kết quả thực tế.
