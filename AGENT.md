# AGENT.md — Bối cảnh và quy tắc dự án

Đọc tệp này trước khi đề xuất hoặc sửa mã. Tài liệu mô tả mục tiêu và kiến trúc đã định hướng; nó không chứng minh rằng các chức năng hay công nghệ đã được triển khai.

## 1. Tóm tắt nhanh

Đây là đồ án website thương mại điện tử theo mô hình monorepo. Sản phẩm dự kiến có quản lý sản phẩm, tồn kho, đơn hàng, tài khoản, phân quyền và nhắn tin giữa khách hàng với cửa hàng. Storefront trang chủ hiện đã được khởi tạo trong `frontend/`; backend, database và các dịch vụ bán hàng chưa được triển khai.

Frontend trang chủ đã chọn React + Vite, CSS thuần và Lucide icons; bảng màu dùng token trong `frontend/src/styles/tokens.css`, quy chuẩn đầy đủ tại `frontend/COLOR_SYSTEM.md`. Backend/DB vẫn chưa chốt; Node.js + Express hoặc Vercel Functions, Supabase PostgreSQL/Auth/Realtime/Storage và Vercel là các phương án đang cân nhắc. Không tự trình bày phần chưa triển khai như đã được cài hoặc xác nhận. Trước khi thêm framework hay phụ thuộc lớn ngoài storefront hiện có, kiểm tra cấu hình và quyết định trong repository; nếu chưa có, ghi lựa chọn vào tài liệu phù hợp hoặc hỏi người dùng khi quyết định ảnh hưởng đáng kể đến kiến trúc.

## 2. Cấu trúc và ranh giới trách nhiệm

- `frontend/`: website, routing, layout, component và hiển thị theo quyền.
- `backend/`: API, xác thực, kiểm tra quyền và nghiệp vụ sản phẩm, tồn kho, đơn hàng, chat.
- `database/`: schema, migration, dữ liệu mẫu và chính sách Row Level Security (RLS).
- `docs/`: yêu cầu, Use Case, ERD, đặc tả API và kiến trúc.
- `tests/`: kiểm thử tích hợp, quyền truy cập và luồng toàn hệ thống.
- `scripts/`: tác vụ phát triển, dữ liệu và triển khai có thể lặp lại.
- `.github/`: quy trình CI/CD.
- `README.md`: giới thiệu, trạng thái hiện tại và hướng dẫn dành cho người bắt đầu.
- `.env.example`: tên biến và giá trị minh họa; tuyệt đối không chứa khóa thật.
- `vercel.json`: tệp giữ chỗ hợp lệ (`{}`); chỉ thêm cấu hình triển khai thực khi đã xác định cấu trúc và Root Directory của Vercel.

Giữ thư mục rỗng bằng `.gitkeep` cho tới khi có nội dung thật. Không tạo cây thư mục con, service, module hay tệp cấu hình framework theo suy đoán. Nếu Supabase CLI được chọn, dùng cấu trúc migration/config mà CLI yêu cầu; tránh duy trì hai nơi chứa migration.

## 3. Kiến trúc giao diện và quyền

Dùng **một frontend chung**, không nhân bản thành bốn frontend theo vai trò. Tổ chức hai khu vực giao diện dự kiến:

- **Shop Layout**: khách chưa đăng nhập (Guest) và khách hàng (Customer).
- **Management Layout**: nhân viên (Staff) và chủ cửa hàng (Owner).

Tái sử dụng component và logic dùng chung khi hợp lý. Dùng Protected Route, Conditional Rendering hoặc Permission Gate để điều chỉnh trải nghiệm, nhưng coi đây chỉ là kiểm soát giao diện.

Ma trận quyền khởi điểm:

| Nghiệp vụ | Guest | Customer | Staff | Owner |
|---|---:|---:|---:|---:|
| Xem/tìm sản phẩm | Có | Có | Có | Có |
| Thêm giỏ hàng | Có | Có | Không | Không |
| Đặt hàng, nhắn cửa hàng | Không | Có | Không | Không |
| Trả lời khách, ghim hội thoại | Không | Không | Có | Có |
| Cập nhật tồn kho, xử lý đơn | Không | Không | Có | Có |
| Thêm/xóa sản phẩm, đổi giá | Không | Không | Không | Có |
| Quản lý nhân viên/quyền, xem báo cáo doanh thu | Không | Không | Không | Có |

Guest là trạng thái chưa đăng nhập, không phải vai trò tài khoản. Các vai trò tài khoản dự kiến là Customer, Staff và Owner. Đây là ma trận đề xuất; xác nhận với yêu cầu nghiệp vụ trước khi coi quyền là quyết định cuối cùng.

## 4. Quy tắc bắt buộc khi xây dựng website

### Nghiệp vụ và kiến trúc

1. Trước khi code một luồng, xác định người dùng, điều kiện truy cập, dữ liệu vào/ra, trạng thái lỗi và ảnh hưởng tới dữ liệu hiện có.
2. Giữ một frontend với hai layout; không tạo app riêng cho từng vai trò.
3. Tách trách nhiệm: giao diện ở frontend, quy tắc nghiệp vụ và kiểm tra quyền ở backend, dữ liệu và chính sách truy cập ở database.
4. Không phát minh nghiệp vụ chưa được yêu cầu. Nếu chi tiết còn thiếu nhưng không chặn công việc, chọn hành vi đơn giản, nhất quán và ghi giả định vào tài liệu; nếu nó ảnh hưởng dữ liệu, quyền hoặc kiến trúc, hỏi người dùng trước khi quyết định.
5. Chỉ thêm thư viện, framework và dịch vụ ngoài khi cần cho yêu cầu đã rõ; cập nhật hướng dẫn thiết lập khi thêm phụ thuộc.

### Bảo mật và phân quyền

1. Mặc định từ chối khi không xác thực được người dùng hoặc không xác định được quyền.
2. Backend phải xác minh danh tính và quyền trên mọi thao tác cần bảo vệ; không tin role, user ID, giá, tổng tiền hay quyền do trình duyệt gửi lên.
3. Khi dùng Supabase, áp dụng RLS cho bảng có dữ liệu người dùng hoặc nghiệp vụ. Frontend không được dùng service-role key; chỉ dùng khóa được phép công khai theo thiết kế Supabase.
4. Chỉ thành viên hội thoại hoặc vai trò quản trị được phép mới đọc/ghi hội thoại và tin nhắn. Kiểm tra quyền ở cả API và RLS khi cả hai lớp được dùng.
5. Validate và chuẩn hóa dữ liệu ở ranh giới tin cậy. Không ghi token, mật khẩu, khóa hoặc nội dung bí mật vào log.
6. Tách cấu hình theo môi trường; `.env.example` chỉ chứa tên biến và giá trị mẫu an toàn. Không commit `.env`, service key hay thông tin đăng nhập.

### Dữ liệu, đơn hàng và realtime

1. Thay đổi schema phải có migration có thể xem xét và áp dụng theo thứ tự; không chỉnh sửa dữ liệu production bằng thao tác thủ công không được ghi lại.
2. Xác định ràng buộc, trạng thái hợp lệ và cách xử lý lỗi cho tồn kho và đơn hàng trước khi cập nhật nhiều bản ghi. Không tin giá hoặc số lượng do client tự khai báo.
3. Lưu lịch sử tin nhắn bền vững trong database. Realtime chỉ báo cập nhật; nó không thay thế lưu trữ, xác thực, phân quyền, lịch sử hay trạng thái đã đọc.
4. Nếu triển khai trên Vercel, không thiết kế tính năng realtime dựa vào một tiến trình Express luôn chạy. Chọn API/serverless tương thích với deployment và dùng dịch vụ realtime phù hợp.
5. Chỉ triển khai upload ảnh, typing indicator, ghim tin, phân công nhân viên hoặc ghi chú nội bộ khi yêu cầu và chính sách truy cập cho các chức năng đó đã được xác định.

### Giao diện và chất lượng

1. Dùng component, tên biến và thông báo nhất quán; giữ component tập trung vào một trách nhiệm rõ ràng.
2. Thiết kế trạng thái tải, rỗng, thành công và lỗi cho luồng tương tác; thông báo cho người dùng phải dễ hiểu và không tiết lộ chi tiết nội bộ.
3. Hỗ trợ màn hình nhỏ, điều hướng bàn phím, nhãn biểu mẫu và độ tương phản đủ dùng. Không chỉ dựa vào màu sắc để truyền đạt trạng thái.
4. Không để dữ liệu mẫu, tài khoản demo hoặc nhánh debug xuất hiện trong luồng production nếu chưa được yêu cầu.
5. Không tuyên bố đã chạy, kiểm thử hay triển khai nếu chưa thực sự thực hiện. Khi thay đổi code, nêu rõ cách kiểm tra phù hợp và giới hạn còn lại.

### Quy tắc khi AI chỉnh sửa repository

1. Đọc `README.md`, tệp này và các tệp liên quan trước khi sửa; kiểm tra trạng thái Git để tránh ghi đè thay đổi có sẵn.
2. Giữ phạm vi thay đổi theo yêu cầu. Không xóa, đổi tên hoặc định dạng lại diện rộng tệp không liên quan.
3. Nếu hành vi hoặc kiến trúc thay đổi, cập nhật tài liệu tương ứng cùng lúc; phân biệt rõ phần đã triển khai với phần dự kiến.
4. Trước khi hoàn tất, xem lại diff và báo các tệp đã tạo/sửa, quyết định đáng chú ý và việc kiểm tra đã thực hiện. Không bịa kết quả kiểm tra.
5. Cập nhật README khi có hướng dẫn cài đặt/chạy thật; không ghi lệnh chạy giả khi ứng dụng chưa được khởi tạo.

## 5. Chat và mô hình dữ liệu gợi ý

Các bảng chat dự kiến: `profiles`, `conversations`, `conversation_members`, `messages`. Khi dùng Supabase Auth, `profiles` liên kết với `auth.users`. Chỉ người có quyền được đọc và ghi từng hội thoại. Tập bảng và quy tắc này là gợi ý kiến trúc, cần được hoàn thiện bằng ERD, migration và chính sách RLS trước khi xây dựng.

Chức năng chat dự kiến gồm gửi/nhận realtime, lưu lịch sử và có thể hỗ trợ ảnh, trả lời, ghim hội thoại, đã đọc, đang nhập, phân công nhân viên và ghi chú nội bộ. Không coi các chức năng nâng cao là tự có khi bật Realtime.

## 6. Ưu tiên phát triển

1. Chốt nghiệp vụ, vai trò, quyền và công nghệ.
2. Thiết kế ERD, schema, migration và RLS.
3. Xây dựng xác thực/phân quyền.
4. Làm frontend dùng chung với Shop Layout và Management Layout.
5. Xây API và nghiệp vụ sản phẩm, tồn kho, đơn hàng.
6. Tích hợp chat, lưu trữ tệp nếu cần và chính sách truy cập.
7. Bổ sung kiểm thử chức năng, phân quyền và bảo mật; cấu hình triển khai theo môi trường đã chọn.
