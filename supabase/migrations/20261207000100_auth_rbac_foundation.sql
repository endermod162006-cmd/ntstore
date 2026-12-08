-- T-clothes auth/RBAC foundation. Apply with `supabase db push` to a new or existing project.
begin;

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 30),
  account_status text not null default 'ACTIVE' check (account_status in ('ACTIVE', 'DISABLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roles (
  code text primary key check (code in ('CUSTOMER', 'STAFF', 'OWNER')),
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  code text primary key,
  description text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_code text not null references public.roles(code) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_code, permission_code)
);

create table if not exists public.user_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role_code text not null references public.roles(code),
  store_id uuid references public.stores(id) on delete restrict,
  assigned_by uuid references auth.users(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_role_store_scope check (
    (role_code = 'CUSTOMER' and store_id is null)
    or (role_code in ('STAFF', 'OWNER') and store_id is not null)
  )
);

create table if not exists public.owner_bootstrap_guard (
  singleton_id smallint primary key default 1 check (singleton_id = 1),
  state text not null default 'READY' check (state in ('READY', 'IN_PROGRESS', 'COMPLETE')),
  updated_at timestamptz not null default now()
);

create index if not exists user_roles_store_role_idx on public.user_roles (store_id, role_code, is_active);
create index if not exists profiles_status_idx on public.profiles (account_status);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists stores_touch_updated_at on public.stores;
create trigger stores_touch_updated_at before update on public.stores
for each row execute function public.touch_updated_at();
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();
drop trigger if exists user_roles_touch_updated_at on public.user_roles;
create trigger user_roles_touch_updated_at before update on public.user_roles
for each row execute function public.touch_updated_at();

insert into public.roles (code, name, description) values
  ('CUSTOMER', 'Khách hàng', 'Tài khoản mua sắm công khai.'),
  ('STAFF', 'Nhân viên', 'Nhân viên được cửa hàng mời.'),
  ('OWNER', 'Chủ cửa hàng', 'Chủ cửa hàng được khởi tạo theo quy trình quản trị.')
on conflict (code) do update set name = excluded.name, description = excluded.description;

insert into public.permissions (code, description) values
  ('management.access', 'Truy cập khu vực quản lý.'),
  ('account.access', 'Truy cập khu vực tài khoản khách hàng.'),
  ('profile.view.own', 'Xem hồ sơ của chính mình.'),
  ('profile.update.own', 'Cập nhật trường hồ sơ được phép của chính mình.'),
  ('category.view', 'Xem danh mục sản phẩm.'),
  ('product.view', 'Xem sản phẩm đã công bố.'),
  ('product.create', 'Tạo sản phẩm.'),
  ('product.update', 'Chỉnh sửa thông tin sản phẩm.'),
  ('product.archive', 'Ngừng kinh doanh sản phẩm.'),
  ('product.price.update', 'Thay đổi giá bán.'),
  ('category.manage', 'Quản lý danh mục.'),
  ('inventory.view', 'Xem tồn kho chi tiết.'),
  ('inventory.update', 'Điều chỉnh tồn kho.'),
  ('cart.manage', 'Quản lý giỏ hàng.'),
  ('order.create', 'Tạo đơn hàng.'),
  ('order.view.own', 'Xem đơn hàng cá nhân.'),
  ('customer.address.manage', 'Quản lý địa chỉ giao hàng cá nhân.'),
  ('order.manage', 'Xử lý đơn hàng của cửa hàng.'),
  ('checkout.create', 'Tạo yêu cầu thanh toán.'),
  ('favorite.manage', 'Quản lý sản phẩm yêu thích.'),
  ('review.create', 'Đánh giá sản phẩm đã mua.'),
  ('chat.send', 'Gửi tin nhắn tới cửa hàng.'),
  ('chat.reply', 'Trả lời tin nhắn khách hàng.'),
  ('chat.pin', 'Ghim hội thoại.'),
  ('chat.message.pin', 'Ghim tin nhắn.'),
  ('chat.attachment.upload', 'Gửi tệp được phép trong hội thoại.'),
  ('chat.note.create', 'Tạo ghi chú nội bộ.'),
  ('chat.view.assigned', 'Xem hội thoại được phân công.'),
  ('chat.view.all', 'Xem toàn bộ hội thoại của cửa hàng.'),
  ('chat.assign', 'Phân công hội thoại.'),
  ('chat.close', 'Đánh dấu hội thoại đã xử lý.'),
  ('staff.create', 'Mời nhân viên.'),
  ('staff.update', 'Cập nhật thông tin nhân viên.'),
  ('staff.disable', 'Vô hiệu hóa nhân viên.'),
  ('staff.manage', 'Quản lý nhân viên.'),
  ('banner.manage', 'Quản lý banner.'),
  ('promotion.manage', 'Quản lý khuyến mãi.'),
  ('report.revenue.view', 'Xem báo cáo doanh thu.'),
  ('report.profit.view', 'Xem báo cáo lợi nhuận.'),
  ('store.settings.manage', 'Quản lý cài đặt cửa hàng.'),
  ('audit.view', 'Xem nhật ký hoạt động.')
on conflict (code) do update set description = excluded.description;

-- Role policy is explicit: OWNER does not inherit CUSTOMER permissions.
insert into public.role_permissions (role_code, permission_code)
select mapping.role_code, mapping.permission_code
from (values
  ('CUSTOMER', 'account.access'),
  ('CUSTOMER', 'profile.view.own'),
  ('CUSTOMER', 'profile.update.own'),
  ('CUSTOMER', 'category.view'),
  ('CUSTOMER', 'product.view'),
  ('CUSTOMER', 'cart.manage'),
  ('CUSTOMER', 'order.create'),
  ('CUSTOMER', 'order.view.own'),
  ('CUSTOMER', 'checkout.create'),
  ('CUSTOMER', 'favorite.manage'),
  ('CUSTOMER', 'review.create'),
  ('CUSTOMER', 'chat.send'),
  ('CUSTOMER', 'chat.attachment.upload'),
  ('CUSTOMER', 'customer.address.manage'),
  ('STAFF', 'management.access'),
  ('STAFF', 'category.view'),
  ('STAFF', 'product.view'),
  ('STAFF', 'inventory.view'),
  ('STAFF', 'inventory.update'),
  ('STAFF', 'order.manage'),
  ('STAFF', 'chat.reply'),
  ('STAFF', 'chat.pin'),
  ('STAFF', 'chat.message.pin'),
  ('STAFF', 'chat.attachment.upload'),
  ('STAFF', 'chat.note.create'),
  ('STAFF', 'chat.view.assigned'),
  ('STAFF', 'chat.close'),
  ('OWNER', 'management.access'),
  ('OWNER', 'category.view'),
  ('OWNER', 'product.view'),
  ('OWNER', 'product.create'),
  ('OWNER', 'product.update'),
  ('OWNER', 'product.archive'),
  ('OWNER', 'product.price.update'),
  ('OWNER', 'category.manage'),
  ('OWNER', 'inventory.view'),
  ('OWNER', 'inventory.update'),
  ('OWNER', 'order.manage'),
  ('OWNER', 'chat.reply'),
  ('OWNER', 'chat.pin'),
  ('OWNER', 'chat.message.pin'),
  ('OWNER', 'chat.attachment.upload'),
  ('OWNER', 'chat.note.create'),
  ('OWNER', 'chat.view.assigned'),
  ('OWNER', 'chat.view.all'),
  ('OWNER', 'chat.assign'),
  ('OWNER', 'chat.close'),
  ('OWNER', 'staff.create'),
  ('OWNER', 'staff.update'),
  ('OWNER', 'staff.disable'),
  ('OWNER', 'staff.manage'),
  ('OWNER', 'banner.manage'),
  ('OWNER', 'promotion.manage'),
  ('OWNER', 'report.revenue.view'),
  ('OWNER', 'report.profit.view'),
  ('OWNER', 'store.settings.manage'),
  ('OWNER', 'audit.view')
) as mapping(role_code, permission_code)
on conflict do nothing;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 120),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do nothing;

  -- Never read role claims from user-controlled auth metadata. Public signups are CUSTOMER only.
  insert into public.user_roles (user_id, role_code, store_id)
  values (new.id, 'CUSTOMER', null)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_tclothes on auth.users;
create trigger on_auth_user_created_tclothes
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Backfill accounts that existed before this migration without changing an existing assignment.
insert into public.profiles (id, full_name, phone)
select u.id,
  left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(u.email, ''), '@', 1)), 120),
  nullif(trim(u.raw_user_meta_data ->> 'phone'), '')
from auth.users u
on conflict (id) do nothing;

insert into public.user_roles (user_id, role_code, store_id)
select p.id, 'CUSTOMER', null
from public.profiles p
on conflict (user_id) do nothing;

insert into public.owner_bootstrap_guard (singleton_id, state)
values (1, case when exists (select 1 from public.user_roles where role_code = 'OWNER' and is_active) then 'COMPLETE' else 'READY' end)
on conflict (singleton_id) do nothing;

create or replace function public.has_permission(_permission text, _store_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join public.role_permissions rp on rp.role_code = ur.role_code
    where ur.user_id = auth.uid()
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and (ur.store_id is null or exists (select 1 from public.stores s where s.id = ur.store_id and s.is_active))
      and rp.permission_code = _permission
      and (_store_id is null or ur.store_id = _store_id or (ur.role_code = 'CUSTOMER' and ur.store_id is null))
  );
$$;

create or replace function public.get_my_access_context()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'user_id', p.id,
    'full_name', p.full_name,
    'phone', p.phone,
    'account_status', p.account_status,
    'role', ur.role_code,
    'store_id', ur.store_id,
    'permissions', coalesce(
      jsonb_agg(rp.permission_code order by rp.permission_code) filter (where rp.permission_code is not null),
      '[]'::jsonb
    )
  )
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.id and ur.is_active
  left join public.role_permissions rp on rp.role_code = ur.role_code
  where p.id = auth.uid()
    and (ur.store_id is null or exists (select 1 from public.stores s where s.id = ur.store_id and s.is_active))
  group by p.id, p.full_name, p.phone, p.account_status, ur.role_code, ur.store_id;
$$;

create or replace function public.claim_owner_bootstrap()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then return false; end if;
  update public.owner_bootstrap_guard
  set state = 'IN_PROGRESS', updated_at = now()
  where singleton_id = 1
    and (state = 'READY' or (state = 'IN_PROGRESS' and updated_at < now() - interval '15 minutes'))
    and not exists (select 1 from public.user_roles where role_code = 'OWNER' and is_active);
  return found;
end;
$$;

create or replace function public.complete_owner_bootstrap()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then return false; end if;
  update public.owner_bootstrap_guard
  set state = 'COMPLETE', updated_at = now()
  where singleton_id = 1
    and state = 'IN_PROGRESS'
    and exists (select 1 from public.user_roles where role_code = 'OWNER' and is_active);
  return found;
end;
$$;

create or replace function public.release_owner_bootstrap()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then return false; end if;
  update public.owner_bootstrap_guard
  set state = 'READY', updated_at = now()
  where singleton_id = 1
    and state = 'IN_PROGRESS'
    and not exists (select 1 from public.user_roles where role_code = 'OWNER' and is_active);
  return found;
end;
$$;

revoke all on function public.has_permission(text, uuid) from public;
revoke all on function public.get_my_access_context() from public;
revoke all on function public.claim_owner_bootstrap() from public;
revoke all on function public.complete_owner_bootstrap() from public;
revoke all on function public.release_owner_bootstrap() from public;
grant execute on function public.has_permission(text, uuid) to authenticated;
grant execute on function public.get_my_access_context() to authenticated;
grant execute on function public.claim_owner_bootstrap() to service_role;
grant execute on function public.complete_owner_bootstrap() to service_role;
grant execute on function public.release_owner_bootstrap() to service_role;

alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.owner_bootstrap_guard enable row level security;

drop policy if exists stores_public_read on public.stores;
create policy stores_public_read on public.stores
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists profiles_read_own on public.profiles;
create policy profiles_read_own on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and account_status = 'ACTIVE' and public.has_permission('profile.update.own'))
  with check (id = auth.uid() and account_status = 'ACTIVE' and public.has_permission('profile.update.own'));

drop policy if exists roles_read_all on public.roles;
create policy roles_read_all on public.roles
  for select to anon, authenticated using (true);

drop policy if exists permissions_read_all on public.permissions;
create policy permissions_read_all on public.permissions
  for select to anon, authenticated using (true);

drop policy if exists role_permissions_read_all on public.role_permissions;
create policy role_permissions_read_all on public.role_permissions
  for select to anon, authenticated using (true);

drop policy if exists user_roles_read_own on public.user_roles;
create policy user_roles_read_own on public.user_roles
  for select to authenticated
  using (user_id = auth.uid());

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  store_id uuid references public.stores(id) on delete set null,
  action text not null check (char_length(action) between 1 and 120),
  resource_type text not null check (char_length(resource_type) between 1 and 120),
  resource_id text,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_store_created_idx on public.audit_logs (store_id, created_at desc);
alter table public.audit_logs enable row level security;
drop policy if exists audit_logs_owner_read on public.audit_logs;
create policy audit_logs_owner_read on public.audit_logs
  for select to authenticated
  using (public.has_permission('audit.view', store_id));

revoke all on public.stores, public.profiles, public.roles, public.permissions,
  public.role_permissions, public.user_roles, public.audit_logs, public.owner_bootstrap_guard from anon, authenticated;
grant select, update (full_name, phone) on public.profiles to authenticated;
grant select on public.audit_logs to authenticated;

commit;
