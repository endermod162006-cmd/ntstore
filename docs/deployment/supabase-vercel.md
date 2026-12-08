# Thiết lập Supabase, Google OAuth và Vercel

Các bước dưới đây cấu hình dự án thật. Không ghi service-role key hoặc bootstrap secret vào Git, Vite env hay biến `VITE_*`.

## 1. Tạo Supabase project và áp dụng migration

1. Tạo Supabase project, lưu project URL và publishable key (hoặc anon key cũ) vào secret manager.
2. Cài Supabase CLI, đăng nhập và liên kết repository:

   ```powershell
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push
   ```

3. Xác nhận trong SQL Editor có các bảng auth/RBAC (`stores`, `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs`, `owner_bootstrap_guard`) cùng các bảng commerce (`categories`, `products`, `product_variants`, `product_images`, `inventory_stock`, `inventory_movements`, `carts`, `cart_items`, `customer_addresses`, `orders`, `order_items`, `order_status_history`, `favorites`, `reviews`, `conversations`, `conversation_members`, `messages`, `message_attachments`, `message_reads`, `conversation_assignments`, `internal_notes`, `store_settings`, `banners`, `promotions`, `promotion_redemptions`); kiểm tra RLS đã bật.
4. Cấu hình Supabase Auth → URL Configuration:
   - Site URL: URL storefront production.
   - Redirect URLs: `http://localhost:5173/auth/callback`, `http://localhost:5173/reset-password`, và URL production/preview tương ứng.
5. Cấu hình SMTP/email sender và template xác minh/khôi phục. Lời mời Owner/Staff cũng cần email gửi được.

`supabase db push` áp dụng theo thứ tự `20261207000100_auth_rbac_foundation.sql`, `20261207000200_commerce_schema_and_rls.sql`, rồi `20261207000300_store_operations.sql`. Migration thứ ba thêm Staff lifecycle, contact settings, banner/promotion và báo cáo doanh thu giới hạn Owner; checkout wrapper xác minh mã khuyến mãi trong cùng transaction tạo đơn. Hãy áp dụng trên môi trường development/staging trước production. Không chạy từng đoạn schema bằng tay trên production. Các migration chưa được thực thi trong workspace hiện tại vì chưa có project/credentials và PostgreSQL local.

## 2. Biến frontend

Trong development, sao chép `frontend/.env.example` thành `frontend/.env.local`, rồi điền:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
VITE_SUPABASE_PRODUCT_BUCKET=product-images
```

Khóa anon legacy có thể đặt vào `VITE_SUPABASE_ANON_KEY` nếu project chưa cấp publishable key. Chỉ dùng public key được Supabase thiết kế để đưa vào client. Không đưa `service_role` vào frontend.

Tạo public Storage bucket `product-images` (hoặc tên đã cấu hình trong `VITE_SUPABASE_PRODUCT_BUCKET`) để storefront lấy ảnh sản phẩm theo `product_images.storage_path`. Chỉ đưa ảnh công khai của sản phẩm vào bucket; giao diện upload và policy upload theo quyền quản trị chưa được triển khai.

Migration commerce đăng ký `conversations`, `messages`, `message_reads` và `conversation_assignments` vào publication `supabase_realtime` khi publication đã tồn tại. Sau `db push`, kiểm tra publication, quyền Realtime và subscription bằng hai tài khoản thử nghiệm. Internal notes không được gửi qua UI customer. Realtime hai phiên chưa được xác minh trên project live.

## 3. Bật Google OAuth

1. Trong Google Cloud Console, tạo OAuth client kiểu Web application.
2. Authorized redirect URI của Google là Supabase callback URL được hiển thị tại Supabase Auth → Providers → Google, dạng `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Bật Google provider trong Supabase Auth và nhập Google Client ID/Secret tại đó.
4. Thêm URL storefront local, production và preview cần dùng vào Supabase Auth Redirect URLs. App callback là `/auth/callback`.
5. Đăng nhập Google chỉ chuyển thành Customer khi tài khoản được tạo mới; không dùng metadata Google để cấp Staff/Owner.

## 4. Deploy Edge Functions

Deploy các endpoint cần dùng:

```powershell
supabase functions deploy auth-context
supabase functions deploy staff-invitations
supabase functions deploy bootstrap-owner
```

Supabase cung cấp `SUPABASE_URL`, `SUPABASE_ANON_KEY` và `SUPABASE_SERVICE_ROLE_KEY` trong môi trường function. Sao chép `supabase/.env.example` thành `supabase/.env.local` (được Git ignore) rồi cập nhật các giá trị, hoặc cấu hình secrets trong dashboard:

```dotenv
APP_URL=https://<storefront-domain>
ALLOWED_ORIGINS=http://localhost:5173,https://<storefront-domain>
OWNER_BOOTSTRAP_SECRET=<random-secret-at-least-32-characters>
```

Nạp secrets bằng CLI, không commit file local:

```powershell
supabase secrets set --env-file supabase/.env.local
```

`bootstrap-owner` có `verify_jwt = false` vì đây là luồng bootstrap chưa có tài khoản. Nó vẫn yêu cầu `x-bootstrap-token` bí mật server, database guard và không cho chạy lại sau khi đã khởi tạo Owner. Chỉ gọi từ terminal quản trị tin cậy qua HTTPS; xóa `OWNER_BOOTSTRAP_SECRET` sau khi tạo Owner thành công. Nếu request bị gián đoạn trong lúc guard ở trạng thái `IN_PROGRESS`, guard có thể nhận yêu cầu lại sau 15 phút nếu database chưa có Owner.

## 5. Tạo Owner đầu tiên

1. Tạo secret ngẫu nhiên tối thiểu 32 ký tự; lưu tạm trong password manager/secret manager.
2. Gọi endpoint bootstrap một lần bằng `POST /functions/v1/bootstrap-owner`, header `apikey: <publishable-or-anon-key>`, `x-bootstrap-token: <secret>`, body JSON:

   ```json
   { "email": "owner@example.com", "fullName": "Chủ cửa hàng", "storeName": "T-clothes" }
   ```

3. Endpoint tạo store, mời tài khoản qua Supabase Auth, gán role `OWNER` bằng service role và ghi audit event. Owner nhận email rồi thiết lập mật khẩu.
4. Sau khi hoàn tất, xóa `OWNER_BOOTSTRAP_SECRET` khỏi Edge Function secrets. Không tạo Owner bằng đăng ký công khai hoặc tự sửa `user_roles` từ client.

## 6. Mời Staff

Đăng nhập Owner trên website, mở `/management/staff`, nhập email và họ tên. Frontend gửi request `POST /functions/v1/staff-invitations` kèm session JWT. Function xác minh user, yêu cầu permission `staff.create`, lấy `store_id` từ context phía server, rồi mới mời và gán `STAFF`. Không có input role/store trên form.

## 7. Deploy Vercel

1. Import repository vào Vercel và đặt **Root Directory** là `frontend`.
2. Build command: `npm run build`; output directory: `dist`; install command: `npm install` (hoặc `npm ci`).
3. Thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` vào Environment Variables cho Development/Preview/Production.
4. Thêm production/preview callback URL vào Supabase Auth Redirect URLs và domain vào `ALLOWED_ORIGINS`.
5. `frontend/vercel.json` rewrite client-side route để URL như `/account/profile` tải lại được.
6. Sau khi cập nhật environment variables, tạo deployment mới; biến Vite được nhúng lúc build.

## 8. Kiểm tra sau khi cấu hình

- Đăng ký email mới; xác nhận link email; kiểm tra user có đúng một role `CUSTOMER`.
- Đăng nhập, reload, logout; thử session thường và “Ghi nhớ đăng nhập”.
- Thử Google OAuth, quên mật khẩu và đặt lại mật khẩu từ email thật.
- Customer không mở được `/management` dù nhập URL trực tiếp.
- Owner bootstrap lần hai bị từ chối; Staff không thể truy cập Staff management hoặc mời thêm Staff.
- Owner mời Staff, Staff nhận email; Staff mở được route được cấp và không được sửa role/giá bằng client.
- Gọi trực tiếp Data API bằng anon/authenticated key để xác nhận RLS chặn profile khác và audit log không thuộc store.

Các bước này chưa được thực hiện trên project live trong workspace hiện tại.
