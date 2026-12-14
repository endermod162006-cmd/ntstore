-- Branches, RBAC hierarchy (OWNER -> BRANCH_MANAGER -> SALES_STAFF),
-- branch-scoped inventory & legacy reconciliation, approval workflows
-- (in-store payment recording & restock requests), and unified revenue reporting.
begin;

-- ---------------------------------------------------------------------------
-- 1. Branches entity and idempotent seed (Ha Noi, TP. Ho Chi Minh)
-- ---------------------------------------------------------------------------
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,29}$'),
  name text not null check (char_length(trim(name)) between 2 and 120),
  address text not null default '' check (char_length(address) <= 300),
  phone text not null default '' check (char_length(phone) <= 30),
  is_active boolean not null default true,
  is_default_online boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 10000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, code),
  unique (id, store_id)
);

create unique index if not exists branches_store_lower_name_uidx
  on public.branches (store_id, lower(trim(name)));
create index if not exists branches_store_active_sort_idx
  on public.branches (store_id, is_active desc, sort_order asc, created_at asc);

drop trigger if exists branches_touch_updated_at on public.branches;
create trigger branches_touch_updated_at
  before update on public.branches
  for each row execute function public.touch_updated_at();

do $$
declare
  v_store record;
begin
  for v_store in select id from public.stores loop
    if not exists (
      select 1 from public.branches b
      where b.store_id = v_store.id
        and (b.code = 'HN' or lower(trim(b.name)) = lower('Hà Nội'))
    ) then
      insert into public.branches (store_id, code, name, address, phone, is_active, is_default_online, sort_order)
      values (v_store.id, 'HN', 'Hà Nội', 'Hà Nội', '', true, true, 1);
    end if;

    if not exists (
      select 1 from public.branches b
      where b.store_id = v_store.id
        and (b.code = 'HCM' or lower(trim(b.name)) = lower('TP. Hồ Chí Minh'))
    ) then
      insert into public.branches (store_id, code, name, address, phone, is_active, is_default_online, sort_order)
      values (v_store.id, 'HCM', 'TP. Hồ Chí Minh', 'TP. Hồ Chí Minh', '', true, false, 2);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Upgrade roles hierarchy & safely migrate legacy STAFF without guessing branch
-- ---------------------------------------------------------------------------
do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.roles'::regclass
      and contype = 'c'
  loop
    execute format('alter table public.roles drop constraint %I', v_constraint.conname);
  end loop;
end;
$$;

alter table public.roles
  add constraint roles_code_check
  check (code in ('CUSTOMER', 'STAFF', 'SALES_STAFF', 'BRANCH_MANAGER', 'OWNER'));

insert into public.roles (code, name, description) values
  ('CUSTOMER', 'Khách hàng', 'Tài khoản mua sắm công khai.'),
  ('BRANCH_MANAGER', 'Quản lý chi nhánh', 'Quản lý tồn kho, nhân viên, phê duyệt giao dịch và báo cáo của chi nhánh được phân công.'),
  ('SALES_STAFF', 'Nhân viên bán hàng', 'Nhân viên bán hàng tại chi nhánh được phân công; tạo yêu cầu thanh toán và nhập hàng chờ duyệt.'),
  ('OWNER', 'Chủ cửa hàng', 'Chủ cửa hàng quản lý toàn bộ hệ thống, chi nhánh và mọi quyền vận hành.')
on conflict (code) do update
  set name = excluded.name,
      description = excluded.description;

alter table public.user_roles
  add column if not exists branch_id uuid;

alter table public.user_roles
  drop constraint if exists user_role_store_scope;

alter table public.user_roles
  drop constraint if exists user_roles_branch_store_fkey;

alter table public.user_roles
  add constraint user_roles_branch_store_fkey
  foreign key (branch_id, store_id) references public.branches(id, store_id) on delete restrict;

create index if not exists user_roles_branch_role_idx
  on public.user_roles (store_id, branch_id, role_code, is_active);

-- Safely convert legacy STAFF accounts to SALES_STAFF with branch_id = NULL
-- so OWNER must assign an explicit branch before they perform branch operations.
update public.user_roles
set role_code = 'SALES_STAFF',
    branch_id = null,
    updated_at = now()
where role_code = 'STAFF';

delete from public.role_permissions where role_code = 'STAFF';
delete from public.roles where code = 'STAFF';

alter table public.roles
  drop constraint if exists roles_code_check;
alter table public.roles
  add constraint roles_code_check
  check (code in ('CUSTOMER', 'SALES_STAFF', 'BRANCH_MANAGER', 'OWNER'));

alter table public.user_roles
  add constraint user_role_store_scope check (
    (role_code = 'CUSTOMER' and store_id is null and branch_id is null)
    or (role_code = 'OWNER' and store_id is not null and branch_id is null)
    or (role_code = 'BRANCH_MANAGER' and store_id is not null and branch_id is not null)
    or (role_code = 'SALES_STAFF' and store_id is not null)
  );

-- ---------------------------------------------------------------------------
-- 3. Permission catalog & strict role_permissions mapping
-- ---------------------------------------------------------------------------
insert into public.permissions (code, description) values
  ('branch.view', 'Xem thông tin chi nhánh thuộc phạm vi.'),
  ('branch.manage', 'Tạo, chỉnh sửa và ngừng hoạt động chi nhánh.'),
  ('inventory.branch.restock', 'Nhập hàng trực tiếp vào kho chi nhánh không cần duyệt.'),
  ('inventory.reconcile', 'Đối soát và phân bổ tồn kho cũ sang chi nhánh.'),
  ('pos.transaction.create', 'Lập và gửi yêu cầu giao dịch / ghi nhận thanh toán tại quầy.'),
  ('pos.transaction.view', 'Xem giao dịch tại quầy thuộc chi nhánh hoặc phạm vi quản lý.'),
  ('pos.transaction.approve', 'Duyệt hoặc từ chối yêu cầu ghi nhận thanh toán tại quầy.'),
  ('stock.request.create', 'Lập và gửi yêu cầu nhập hàng cho chi nhánh.'),
  ('stock.request.view', 'Xem yêu cầu nhập hàng của chi nhánh.'),
  ('stock.request.approve', 'Duyệt hoặc từ chối yêu cầu nhập hàng.'),
  ('approval.view', 'Xem hàng chờ duyệt giao dịch và nhập hàng.')
on conflict (code) do update
  set description = excluded.description;

delete from public.role_permissions
where role_code in ('OWNER', 'BRANCH_MANAGER', 'SALES_STAFF');

insert into public.role_permissions (role_code, permission_code)
select mapping.role_code, mapping.permission_code
from (values
  -- SALES_STAFF: branch sales, drafts/requests (NO direct restock, NO approval, NO staff management, NO reports)
  ('SALES_STAFF', 'management.access'),
  ('SALES_STAFF', 'branch.view'),
  ('SALES_STAFF', 'category.view'),
  ('SALES_STAFF', 'product.view'),
  ('SALES_STAFF', 'inventory.view'),
  ('SALES_STAFF', 'order.manage'),
  ('SALES_STAFF', 'pos.transaction.create'),
  ('SALES_STAFF', 'pos.transaction.view'),
  ('SALES_STAFF', 'stock.request.create'),
  ('SALES_STAFF', 'stock.request.view'),
  ('SALES_STAFF', 'approval.view'),
  ('SALES_STAFF', 'chat.reply'),
  ('SALES_STAFF', 'chat.pin'),
  ('SALES_STAFF', 'chat.message.pin'),
  ('SALES_STAFF', 'chat.attachment.upload'),
  ('SALES_STAFF', 'chat.note.create'),
  ('SALES_STAFF', 'chat.view.assigned'),
  ('SALES_STAFF', 'chat.close'),

  -- BRANCH_MANAGER: branch-scoped operations, staff management of SALES_STAFF, approvals, direct restock, branch revenue report
  ('BRANCH_MANAGER', 'management.access'),
  ('BRANCH_MANAGER', 'branch.view'),
  ('BRANCH_MANAGER', 'category.view'),
  ('BRANCH_MANAGER', 'product.view'),
  ('BRANCH_MANAGER', 'inventory.view'),
  ('BRANCH_MANAGER', 'inventory.update'),
  ('BRANCH_MANAGER', 'inventory.branch.restock'),
  ('BRANCH_MANAGER', 'order.manage'),
  ('BRANCH_MANAGER', 'pos.transaction.create'),
  ('BRANCH_MANAGER', 'pos.transaction.view'),
  ('BRANCH_MANAGER', 'pos.transaction.approve'),
  ('BRANCH_MANAGER', 'stock.request.create'),
  ('BRANCH_MANAGER', 'stock.request.view'),
  ('BRANCH_MANAGER', 'stock.request.approve'),
  ('BRANCH_MANAGER', 'approval.view'),
  ('BRANCH_MANAGER', 'staff.create'),
  ('BRANCH_MANAGER', 'staff.update'),
  ('BRANCH_MANAGER', 'staff.disable'),
  ('BRANCH_MANAGER', 'staff.manage'),
  ('BRANCH_MANAGER', 'report.revenue.view'),
  ('BRANCH_MANAGER', 'chat.reply'),
  ('BRANCH_MANAGER', 'chat.pin'),
  ('BRANCH_MANAGER', 'chat.message.pin'),
  ('BRANCH_MANAGER', 'chat.attachment.upload'),
  ('BRANCH_MANAGER', 'chat.note.create'),
  ('BRANCH_MANAGER', 'chat.view.assigned'),
  ('BRANCH_MANAGER', 'chat.view.all'),
  ('BRANCH_MANAGER', 'chat.assign'),
  ('BRANCH_MANAGER', 'chat.close'),

  -- OWNER: full store + all branches (no bogus profit view without COGS)
  ('OWNER', 'management.access'),
  ('OWNER', 'branch.view'),
  ('OWNER', 'branch.manage'),
  ('OWNER', 'category.view'),
  ('OWNER', 'category.manage'),
  ('OWNER', 'product.view'),
  ('OWNER', 'product.create'),
  ('OWNER', 'product.update'),
  ('OWNER', 'product.archive'),
  ('OWNER', 'product.price.update'),
  ('OWNER', 'inventory.view'),
  ('OWNER', 'inventory.update'),
  ('OWNER', 'inventory.branch.restock'),
  ('OWNER', 'inventory.reconcile'),
  ('OWNER', 'order.manage'),
  ('OWNER', 'pos.transaction.create'),
  ('OWNER', 'pos.transaction.view'),
  ('OWNER', 'pos.transaction.approve'),
  ('OWNER', 'stock.request.create'),
  ('OWNER', 'stock.request.view'),
  ('OWNER', 'stock.request.approve'),
  ('OWNER', 'approval.view'),
  ('OWNER', 'staff.create'),
  ('OWNER', 'staff.update'),
  ('OWNER', 'staff.disable'),
  ('OWNER', 'staff.manage'),
  ('OWNER', 'banner.manage'),
  ('OWNER', 'promotion.manage'),
  ('OWNER', 'report.revenue.view'),
  ('OWNER', 'store.settings.manage'),
  ('OWNER', 'audit.view'),
  ('OWNER', 'chat.reply'),
  ('OWNER', 'chat.pin'),
  ('OWNER', 'chat.message.pin'),
  ('OWNER', 'chat.attachment.upload'),
  ('OWNER', 'chat.note.create'),
  ('OWNER', 'chat.view.assigned'),
  ('OWNER', 'chat.view.all'),
  ('OWNER', 'chat.assign'),
  ('OWNER', 'chat.close')
) as mapping(role_code, permission_code)
on conflict do nothing;

-- Reassert public signup trigger strictly assigns CUSTOMER and ignores any client metadata.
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

  insert into public.user_roles (user_id, role_code, store_id, branch_id)
  values (new.id, 'CUSTOMER', null, null)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. RBAC & branch authorization helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_store_owner(_store_id uuid default null)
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
    join public.stores s on s.id = ur.store_id
    where ur.user_id = auth.uid()
      and ur.role_code = 'OWNER'
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and s.is_active
      and (_store_id is null or ur.store_id = _store_id)
  );
$$;

create or replace function public.my_branch_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select ur.branch_id
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  join public.stores s on s.id = ur.store_id
  where ur.user_id = auth.uid()
    and ur.is_active
    and p.account_status = 'ACTIVE'
    and s.is_active
  limit 1;
$$;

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
    left join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where ur.user_id = auth.uid()
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and (ur.store_id is null or exists (select 1 from public.stores s where s.id = ur.store_id and s.is_active))
      and rp.permission_code = _permission
      and (_store_id is null or ur.store_id = _store_id or (ur.role_code = 'CUSTOMER' and ur.store_id is null))
      and (
        ur.role_code in ('CUSTOMER', 'OWNER')
        or _permission in ('management.access', 'branch.view', 'category.view', 'product.view')
        or (ur.branch_id is not null and coalesce(b.is_active, false))
      )
  );
$$;

create or replace function public.has_branch_permission(_permission text, _store_id uuid, _branch_id uuid default null)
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
    join public.stores s on s.id = ur.store_id
    join public.role_permissions rp on rp.role_code = ur.role_code
    left join public.branches b_own on b_own.id = ur.branch_id and b_own.store_id = ur.store_id
    where ur.user_id = auth.uid()
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and s.is_active
      and ur.store_id = _store_id
      and rp.permission_code = _permission
      and (
        (
          ur.role_code = 'OWNER'
          and (_branch_id is null or exists (
            select 1 from public.branches b_target
            where b_target.id = _branch_id and b_target.store_id = _store_id
          ))
        )
        or (
          ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF')
          and ur.branch_id is not null
          and coalesce(b_own.is_active, false)
          and _branch_id is not null
          and ur.branch_id = _branch_id
        )
      )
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
    'username', p.username,
    'phone', p.phone,
    'account_status', p.account_status,
    'role', ur.role_code,
    'store_id', ur.store_id,
    'branch_id', ur.branch_id,
    'branch_name', b.name,
    'branch_code', b.code,
    'branch_active', b.is_active,
    'needs_branch_assignment', (ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF') and ur.branch_id is null),
    'permissions', coalesce(
      (
        select jsonb_agg(rp.permission_code order by rp.permission_code)
        from public.role_permissions rp
        where rp.role_code = ur.role_code
          and public.has_permission(rp.permission_code, ur.store_id)
      ),
      '[]'::jsonb
    )
  )
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.id
  left join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
  where p.id = auth.uid()
    and ur.is_active
    and p.account_status = 'ACTIVE'
    and (ur.store_id is null or exists (select 1 from public.stores s where s.id = ur.store_id and s.is_active));
$$;

-- ---------------------------------------------------------------------------
-- 5. Branch inventory, legacy reconciliation & order branch tracking
-- ---------------------------------------------------------------------------
create table if not exists public.branch_inventory_stock (
  branch_id uuid not null,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, variant_id),
  foreign key (branch_id, store_id) references public.branches(id, store_id) on delete cascade
);
create index if not exists branch_inventory_stock_store_variant_idx
  on public.branch_inventory_stock (store_id, variant_id);

create table if not exists public.legacy_inventory_reconciliation (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  initial_quantity integer not null default 0 check (initial_quantity >= 0),
  allocated_quantity integer not null default 0 check (allocated_quantity >= 0),
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (allocated_quantity <= initial_quantity)
);

create table if not exists public.branch_inventory_movements (
  id bigint generated always as identity primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  branch_id uuid not null,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  delta integer not null check (delta <> 0),
  reason text not null check (
    reason in (
      'LEGACY_ALLOCATION',
      'RESTOCK_DIRECT',
      'RESTOCK_APPROVED',
      'CORRECTION',
      'ONLINE_ORDER',
      'ONLINE_CANCELLATION',
      'POS_SALE',
      'POS_REVERSAL',
      'RETURN'
    )
  ),
  reference_type text not null default '',
  reference_id uuid,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (branch_id, store_id) references public.branches(id, store_id) on delete restrict
);
create index if not exists branch_inventory_movements_branch_created_idx
  on public.branch_inventory_movements (store_id, branch_id, created_at desc);

-- Snapshot current store-level stock into legacy_inventory_reconciliation WITHOUT
-- copying or doubling stock into branches. Branches start at 0 until allocated
-- explicitly by OWNER or claimed cleanly on demand from unallocated legacy pool.
insert into public.legacy_inventory_reconciliation (variant_id, store_id, initial_quantity, allocated_quantity)
select s.variant_id, s.store_id, s.quantity, 0
from public.inventory_stock s
on conflict (variant_id) do nothing;

insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
select b.id, v.id, p.store_id, 0
from public.branches b
join public.products p on p.store_id = b.store_id
join public.product_variants v on v.product_id = p.id
on conflict (branch_id, variant_id) do nothing;

create or replace function public.create_variant_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
begin
  select p.store_id into v_store_id from public.products p where p.id = new.product_id;
  insert into public.inventory_stock (variant_id, store_id, quantity)
    values (new.id, v_store_id, 0)
    on conflict (variant_id) do nothing;
  insert into public.legacy_inventory_reconciliation (variant_id, store_id, initial_quantity, allocated_quantity)
    values (new.id, v_store_id, 0, 0)
    on conflict (variant_id) do nothing;
  insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
    select b.id, new.id, v_store_id, 0
    from public.branches b
    where b.store_id = v_store_id
    on conflict (branch_id, variant_id) do nothing;
  return new;
end;
$$;

-- Historical orders stay unassigned (branch_id = NULL) rather than misattributed.
alter table public.orders
  add column if not exists branch_id uuid;
alter table public.orders
  add column if not exists delivered_at timestamptz;
alter table public.orders
  add column if not exists cancelled_at timestamptz;
alter table public.orders
  add column if not exists paid_at timestamptz;

alter table public.orders
  drop constraint if exists orders_branch_store_fkey;
alter table public.orders
  add constraint orders_branch_store_fkey
  foreign key (branch_id, store_id) references public.branches(id, store_id) on delete restrict;

create index if not exists orders_store_branch_created_idx
  on public.orders (store_id, branch_id, created_at desc);

-- Backfill single timestamps from existing order_status_history if historical rows exist.
update public.orders o
set delivered_at = h.first_delivered_at
from (
  select order_id, min(created_at) as first_delivered_at
  from public.order_status_history
  where new_status = 'DELIVERED'
  group by order_id
) h
where o.id = h.order_id
  and o.delivered_at is null;

update public.orders o
set cancelled_at = h.first_cancelled_at
from (
  select order_id, min(created_at) as first_cancelled_at
  from public.order_status_history
  where new_status in ('CANCELLED', 'REFUNDED')
  group by order_id
) h
where o.id = h.order_id
  and o.cancelled_at is null;

-- ---------------------------------------------------------------------------
-- 6. In-store POS payment recording & branch stock restock approval tables
-- ---------------------------------------------------------------------------
create table if not exists public.pos_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_code text not null unique,
  store_id uuid not null references public.stores(id) on delete restrict,
  branch_id uuid not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  customer_name text not null default 'Khách lẻ tại quầy' check (char_length(customer_name) <= 120),
  customer_phone text not null default '' check (char_length(customer_phone) <= 30),
  payment_recording_method text not null default 'CASH' check (
    payment_recording_method in ('CASH', 'BANK_TRANSFER_MANUAL', 'CARD_POS_TERMINAL')
  ),
  payment_reference text not null default '' check (char_length(payment_reference) <= 120),
  payment_recorded boolean not null default false,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'DRAFT' check (
    status in ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED')
  ),
  submitted_at timestamptz,
  submitted_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  rejected_at timestamptz,
  rejected_by uuid references auth.users(id) on delete set null,
  rejection_reason text not null default '' check (char_length(rejection_reason) <= 500),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, store_id) references public.branches(id, store_id) on delete restrict,
  check (discount_amount <= subtotal)
);
create index if not exists pos_transactions_store_branch_status_idx
  on public.pos_transactions (store_id, branch_id, status, created_at desc);
create index if not exists pos_transactions_completed_at_idx
  on public.pos_transactions (store_id, branch_id, completed_at desc)
  where status = 'COMPLETED';

create table if not exists public.pos_transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.pos_transactions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  product_name text not null,
  sku text not null,
  quantity integer not null check (quantity between 1 and 999),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  unique (transaction_id, variant_id)
);

create table if not exists public.pos_transaction_history (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.pos_transactions(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  old_status text,
  new_status text not null,
  action text not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists pos_transaction_history_tx_idx
  on public.pos_transaction_history (transaction_id, created_at asc, id asc);

create table if not exists public.stock_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text not null unique,
  store_id uuid not null references public.stores(id) on delete restrict,
  branch_id uuid not null,
  request_type text not null default 'STAFF_RESTOCK_REQUEST' check (
    request_type in ('STAFF_RESTOCK_REQUEST', 'MANAGER_DIRECT_RESTOCK')
  ),
  created_by uuid not null references auth.users(id) on delete restrict,
  supplier_name text not null default '' check (char_length(supplier_name) <= 160),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'DRAFT' check (
    status in ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED')
  ),
  submitted_at timestamptz,
  submitted_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  rejected_at timestamptz,
  rejected_by uuid references auth.users(id) on delete set null,
  rejection_reason text not null default '' check (char_length(rejection_reason) <= 500),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, store_id) references public.branches(id, store_id) on delete restrict
);
create index if not exists stock_requests_store_branch_status_idx
  on public.stock_requests (store_id, branch_id, status, created_at desc);

create table if not exists public.stock_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.stock_requests(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  product_name text not null,
  sku text not null,
  quantity integer not null check (quantity between 1 and 10000),
  unique (request_id, variant_id)
);

create table if not exists public.stock_request_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.stock_requests(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  old_status text,
  new_status text not null,
  action text not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists stock_request_history_req_idx
  on public.stock_request_history (request_id, created_at asc, id asc);

drop trigger if exists pos_transactions_touch_updated_at on public.pos_transactions;
create trigger pos_transactions_touch_updated_at
  before update on public.pos_transactions
  for each row execute function public.touch_updated_at();

drop trigger if exists stock_requests_touch_updated_at on public.stock_requests;
create trigger stock_requests_touch_updated_at
  before update on public.stock_requests
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Row Level Security & strict least-privilege grants
-- ---------------------------------------------------------------------------
alter table public.branches enable row level security;
alter table public.branch_inventory_stock enable row level security;
alter table public.branch_inventory_movements enable row level security;
alter table public.legacy_inventory_reconciliation enable row level security;
alter table public.pos_transactions enable row level security;
alter table public.pos_transaction_items enable row level security;
alter table public.pos_transaction_history enable row level security;
alter table public.stock_requests enable row level security;
alter table public.stock_request_items enable row level security;
alter table public.stock_request_history enable row level security;

revoke all on public.branches, public.branch_inventory_stock, public.branch_inventory_movements,
  public.legacy_inventory_reconciliation, public.pos_transactions, public.pos_transaction_items,
  public.pos_transaction_history, public.stock_requests, public.stock_request_items,
  public.stock_request_history from anon, authenticated;

grant select (id, store_id, code, name, address, phone, is_active, is_default_online, sort_order, created_at, updated_at)
  on public.branches to anon, authenticated;

grant select on public.branch_inventory_stock, public.branch_inventory_movements,
  public.legacy_inventory_reconciliation, public.pos_transactions, public.pos_transaction_items,
  public.pos_transaction_history, public.stock_requests, public.stock_request_items,
  public.stock_request_history to authenticated;

drop policy if exists branches_public_read on public.branches;
create policy branches_public_read on public.branches
  for select to anon, authenticated
  using (is_active = true and exists (select 1 from public.stores s where s.id = store_id and s.is_active));

drop policy if exists branches_management_read on public.branches;
create policy branches_management_read on public.branches
  for select to authenticated
  using (public.has_branch_permission('branch.view', store_id, id));

drop policy if exists branch_inventory_stock_read on public.branch_inventory_stock;
create policy branch_inventory_stock_read on public.branch_inventory_stock
  for select to authenticated
  using (public.has_branch_permission('inventory.view', store_id, branch_id));

drop policy if exists branch_inventory_movements_read on public.branch_inventory_movements;
create policy branch_inventory_movements_read on public.branch_inventory_movements
  for select to authenticated
  using (public.has_branch_permission('inventory.view', store_id, branch_id));

drop policy if exists legacy_reconciliation_owner_read on public.legacy_inventory_reconciliation;
create policy legacy_reconciliation_owner_read on public.legacy_inventory_reconciliation
  for select to authenticated
  using (public.has_permission('inventory.reconcile', store_id) and public.is_store_owner(store_id));

-- Lock down legacy store-wide inventory_stock & movements strictly to OWNER reconciliation.
drop policy if exists inventory_stock_read on public.inventory_stock;
create policy inventory_stock_read on public.inventory_stock
  for select to authenticated
  using (public.is_store_owner(store_id) and public.has_permission('inventory.reconcile', store_id));

drop policy if exists inventory_movements_read on public.inventory_movements;
create policy inventory_movements_read on public.inventory_movements
  for select to authenticated
  using (public.is_store_owner(store_id) and public.has_permission('inventory.reconcile', store_id));

-- Scope orders strictly by branch for BRANCH_MANAGER / SALES_STAFF; OWNER sees whole store including legacy NULL branch_id.
drop policy if exists orders_customer_or_store_read on public.orders;
create policy orders_customer_or_store_read on public.orders
  for select to authenticated
  using (
    (customer_id = auth.uid() and public.has_permission('order.view.own'))
    or (public.is_store_owner(store_id) and public.has_permission('order.manage', store_id))
    or (branch_id is not null and public.has_branch_permission('order.manage', store_id, branch_id))
  );

drop policy if exists order_items_customer_or_store_read on public.order_items;
create policy order_items_customer_or_store_read on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          (o.customer_id = auth.uid() and public.has_permission('order.view.own'))
          or (public.is_store_owner(o.store_id) and public.has_permission('order.manage', o.store_id))
          or (o.branch_id is not null and public.has_branch_permission('order.manage', o.store_id, o.branch_id))
        )
    )
  );

drop policy if exists order_history_customer_or_store_read on public.order_status_history;
create policy order_history_customer_or_store_read on public.order_status_history
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          (o.customer_id = auth.uid() and public.has_permission('order.view.own'))
          or (public.is_store_owner(o.store_id) and public.has_permission('order.manage', o.store_id))
          or (o.branch_id is not null and public.has_branch_permission('order.manage', o.store_id, o.branch_id))
        )
    )
  );

drop policy if exists pos_transactions_branch_read on public.pos_transactions;
create policy pos_transactions_branch_read on public.pos_transactions
  for select to authenticated
  using (public.has_branch_permission('pos.transaction.view', store_id, branch_id));

drop policy if exists pos_transaction_items_branch_read on public.pos_transaction_items;
create policy pos_transaction_items_branch_read on public.pos_transaction_items
  for select to authenticated
  using (
    exists (
      select 1 from public.pos_transactions t
      where t.id = transaction_id
        and public.has_branch_permission('pos.transaction.view', t.store_id, t.branch_id)
    )
  );

drop policy if exists pos_transaction_history_branch_read on public.pos_transaction_history;
create policy pos_transaction_history_branch_read on public.pos_transaction_history
  for select to authenticated
  using (
    exists (
      select 1 from public.pos_transactions t
      where t.id = transaction_id
        and public.has_branch_permission('pos.transaction.view', t.store_id, t.branch_id)
    )
  );

drop policy if exists stock_requests_branch_read on public.stock_requests;
create policy stock_requests_branch_read on public.stock_requests
  for select to authenticated
  using (public.has_branch_permission('stock.request.view', store_id, branch_id));

drop policy if exists stock_request_items_branch_read on public.stock_request_items;
create policy stock_request_items_branch_read on public.stock_request_items
  for select to authenticated
  using (
    exists (
      select 1 from public.stock_requests r
      where r.id = request_id
        and public.has_branch_permission('stock.request.view', r.store_id, r.branch_id)
    )
  );

drop policy if exists stock_request_history_branch_read on public.stock_request_history;
create policy stock_request_history_branch_read on public.stock_request_history
  for select to authenticated
  using (
    exists (
      select 1 from public.stock_requests r
      where r.id = request_id
        and public.has_branch_permission('stock.request.view', r.store_id, r.branch_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 8. Branch management RPCs (OWNER only for mutations)
-- ---------------------------------------------------------------------------
create or replace function public.list_store_branches(_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.has_permission('branch.view', _store_id) then
    raise exception 'Insufficient permission to view branches' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'store_id', b.store_id,
        'code', b.code,
        'name', b.name,
        'address', b.address,
        'phone', b.phone,
        'is_active', b.is_active,
        'is_default_online', b.is_default_online,
        'sort_order', b.sort_order,
        'created_at', b.created_at,
        'updated_at', b.updated_at,
        'staff_count', (
          select count(*)::integer from public.user_roles ur
          where ur.branch_id = b.id and ur.is_active
        ),
        'total_stock_units', (
          select coalesce(sum(bis.quantity), 0)::integer from public.branch_inventory_stock bis
          where bis.branch_id = b.id
        ),
        'orders_count', (
          select count(*)::integer from public.orders o where o.branch_id = b.id
        ),
        'pos_count', (
          select count(*)::integer from public.pos_transactions t where t.branch_id = b.id
        ),
        'stock_requests_count', (
          select count(*)::integer from public.stock_requests r where r.branch_id = b.id
        )
      )
      order by b.is_active desc, b.sort_order asc, b.name asc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.branches b
  where b.store_id = _store_id
    and public.has_branch_permission('branch.view', _store_id, b.id);

  return v_result;
end;
$$;

create or replace function public.create_store_branch(
  _store_id uuid,
  _code text,
  _name text,
  _address text default '',
  _phone text default '',
  _is_default_online boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(trim(coalesce(_code, '')));
  v_name text := trim(coalesce(_name, ''));
  v_address text := trim(coalesce(_address, ''));
  v_phone text := trim(coalesce(_phone, ''));
  v_branch_id uuid;
begin
  if auth.uid() is null or not public.is_store_owner(_store_id) or not public.has_permission('branch.manage', _store_id) then
    raise exception 'Only OWNER can create branches' using errcode = '42501';
  end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{1,29}$' or char_length(v_name) not between 2 and 120
     or char_length(v_address) > 300 or char_length(v_phone) > 30 then
    raise exception 'Invalid branch information' using errcode = '22023';
  end if;

  if _is_default_online then
    update public.branches set is_default_online = false where store_id = _store_id and is_default_online;
  end if;

  insert into public.branches (store_id, code, name, address, phone, is_active, is_default_online, sort_order, created_by)
  values (
    _store_id,
    v_code,
    v_name,
    v_address,
    v_phone,
    true,
    coalesce(_is_default_online, false),
    coalesce((select max(sort_order) + 1 from public.branches where store_id = _store_id), 1),
    auth.uid()
  )
  returning id into v_branch_id;

  -- Seed zero-quantity rows for all store variants without duplicating any stock.
  insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
  select v_branch_id, v.id, _store_id, 0
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where p.store_id = _store_id
  on conflict (branch_id, variant_id) do nothing;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), _store_id, 'branch.created', 'branch', v_branch_id::text,
    jsonb_build_object('code', v_code, 'name', v_name, 'is_default_online', coalesce(_is_default_online, false))
  );

  return v_branch_id;
end;
$$;

create or replace function public.update_store_branch(
  _branch_id uuid,
  _code text,
  _name text,
  _address text default '',
  _phone text default '',
  _is_default_online boolean default false
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_branch public.branches%rowtype;
  v_code text := upper(trim(coalesce(_code, '')));
  v_name text := trim(coalesce(_name, ''));
  v_address text := trim(coalesce(_address, ''));
  v_phone text := trim(coalesce(_phone, ''));
begin
  select * into v_branch from public.branches where id = _branch_id for update;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not public.is_store_owner(v_branch.store_id)
     or not public.has_permission('branch.manage', v_branch.store_id) then
    raise exception 'Only OWNER can update branches' using errcode = '42501';
  end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{1,29}$' or char_length(v_name) not between 2 and 120
     or char_length(v_address) > 300 or char_length(v_phone) > 30 then
    raise exception 'Invalid branch information' using errcode = '22023';
  end if;

  if _is_default_online then
    update public.branches set is_default_online = false
    where store_id = v_branch.store_id and id <> _branch_id and is_default_online;
  end if;

  update public.branches
  set code = v_code,
      name = v_name,
      address = v_address,
      phone = v_phone,
      is_default_online = coalesce(_is_default_online, false),
      updated_at = now()
  where id = _branch_id;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_branch.store_id, 'branch.updated', 'branch', _branch_id::text,
    jsonb_build_object('code', v_branch.code, 'name', v_branch.name, 'address', v_branch.address, 'phone', v_branch.phone),
    jsonb_build_object('code', v_code, 'name', v_name, 'address', v_address, 'phone', v_phone, 'is_default_online', coalesce(_is_default_online, false))
  );
end;
$$;

create or replace function public.set_store_branch_active(_branch_id uuid, _active boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_branch public.branches%rowtype;
begin
  select * into v_branch from public.branches where id = _branch_id for update;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not public.is_store_owner(v_branch.store_id)
     or not public.has_permission('branch.manage', v_branch.store_id) then
    raise exception 'Only OWNER can change branch status' using errcode = '42501';
  end if;

  update public.branches
  set is_active = coalesce(_active, false),
      is_default_online = case when coalesce(_active, false) then is_default_online else false end,
      updated_at = now()
  where id = _branch_id;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_branch.store_id,
    case when coalesce(_active, false) then 'branch.activated' else 'branch.deactivated' end,
    'branch', _branch_id::text,
    jsonb_build_object('is_active', v_branch.is_active),
    jsonb_build_object('is_active', coalesce(_active, false))
  );
end;
$$;

create or replace function public.delete_or_deactivate_branch(_branch_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_branch public.branches%rowtype;
  v_has_history boolean;
begin
  select * into v_branch from public.branches where id = _branch_id for update;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not public.is_store_owner(v_branch.store_id)
     or not public.has_permission('branch.manage', v_branch.store_id) then
    raise exception 'Only OWNER can delete or deactivate branches' using errcode = '42501';
  end if;

  v_has_history := (
    exists (select 1 from public.user_roles ur where ur.branch_id = _branch_id)
    or exists (select 1 from public.orders o where o.branch_id = _branch_id)
    or exists (select 1 from public.pos_transactions t where t.branch_id = _branch_id)
    or exists (select 1 from public.stock_requests r where r.branch_id = _branch_id)
    or exists (select 1 from public.branch_inventory_movements m where m.branch_id = _branch_id)
    or exists (select 1 from public.branch_inventory_stock bis where bis.branch_id = _branch_id and bis.quantity > 0)
  );

  if v_has_history then
    update public.branches
    set is_active = false, is_default_online = false, updated_at = now()
    where id = _branch_id;

    insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (
      auth.uid(), v_branch.store_id, 'branch.deactivated_preserve_history', 'branch', _branch_id::text,
      jsonb_build_object('code', v_branch.code, 'name', v_branch.name)
    );

    return jsonb_build_object(
      'action', 'deactivated',
      'branch_id', _branch_id,
      'message', 'Chi nhánh đã có nhân viên, tồn kho hoặc giao dịch nên được chuyển sang ngừng hoạt động để bảo toàn lịch sử.'
    );
  end if;

  delete from public.branches where id = _branch_id;
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value)
  values (
    auth.uid(), v_branch.store_id, 'branch.deleted', 'branch', _branch_id::text,
    jsonb_build_object('code', v_branch.code, 'name', v_branch.name)
  );

  return jsonb_build_object(
    'action', 'deleted',
    'branch_id', _branch_id,
    'message', 'Đã xóa chi nhánh chưa phát sinh dữ liệu.'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Staff hierarchy & branch assignment RPCs
-- ---------------------------------------------------------------------------
drop function if exists public.list_store_staff_admin(uuid);
create or replace function public.list_store_staff_admin(_store_id uuid)
returns table(
  staff_id uuid,
  full_name text,
  username text,
  phone text,
  email text,
  role_code text,
  branch_id uuid,
  branch_name text,
  branch_code text,
  is_active boolean,
  account_status text,
  joined_at timestamptz,
  needs_branch_assignment boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_actor_branch uuid;
begin
  if auth.uid() is null or not public.has_permission('staff.manage', _store_id) then
    raise exception 'Insufficient permission to manage staff' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();

  return query
    select ur.user_id,
      coalesce(p.full_name, ''),
      coalesce(p.username, ''),
      coalesce(p.phone, ''),
      au.email::text,
      ur.role_code,
      ur.branch_id,
      b.name,
      b.code,
      ur.is_active,
      p.account_status,
      ur.created_at,
      (ur.branch_id is null)
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join auth.users au on au.id = ur.user_id
    left join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where ur.store_id = _store_id
      and (
        (v_is_owner and ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF'))
        or (not v_is_owner and ur.role_code = 'SALES_STAFF' and ur.branch_id is not null and ur.branch_id = v_actor_branch)
      )
    order by
      case ur.role_code when 'BRANCH_MANAGER' then 1 else 2 end,
      coalesce(b.name, 'zzz'),
      ur.is_active desc,
      p.full_name,
      au.email;
end;
$$;

create or replace function public.assign_store_staff_branch_role(
  _staff_id uuid,
  _role_code text,
  _branch_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target public.user_roles%rowtype;
  v_branch public.branches%rowtype;
begin
  select * into v_target from public.user_roles where user_id = _staff_id for update;
  if not found or v_target.store_id is null then
    raise exception 'Staff account not found' using errcode = 'P0002';
  end if;
  if v_target.role_code = 'OWNER' or _role_code not in ('BRANCH_MANAGER', 'SALES_STAFF') then
    raise exception 'Invalid role assignment target' using errcode = '42501';
  end if;
  if auth.uid() is null or not public.is_store_owner(v_target.store_id)
     or not public.has_permission('staff.update', v_target.store_id) then
    raise exception 'Only OWNER can assign roles and branches' using errcode = '42501';
  end if;

  select * into v_branch from public.branches
  where id = _branch_id and store_id = v_target.store_id and is_active;
  if not found then
    raise exception 'Assigned branch is inactive or not in store' using errcode = '22023';
  end if;

  update public.user_roles
  set role_code = _role_code,
      branch_id = _branch_id,
      assigned_by = auth.uid(),
      updated_at = now()
  where user_id = _staff_id;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_target.store_id, 'staff.branch_role.assigned', 'user', _staff_id::text,
    jsonb_build_object('role_code', v_target.role_code, 'branch_id', v_target.branch_id),
    jsonb_build_object('role_code', _role_code, 'branch_id', _branch_id, 'branch_name', v_branch.name)
  );
end;
$$;

create or replace function public.update_store_staff_profile(_staff_id uuid, _full_name text, _phone text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target public.user_roles%rowtype;
  v_is_owner boolean;
  v_actor_branch uuid;
  v_old_name text;
  v_old_phone text;
begin
  select * into v_target from public.user_roles where user_id = _staff_id for update;
  if not found or v_target.store_id is null or v_target.role_code not in ('BRANCH_MANAGER', 'SALES_STAFF') then
    raise exception 'Staff account not found' using errcode = 'P0002';
  end if;

  v_is_owner := public.is_store_owner(v_target.store_id);
  v_actor_branch := public.my_branch_id();

  if not public.has_permission('staff.update', v_target.store_id) then
    raise exception 'Insufficient permission to update staff' using errcode = '42501';
  end if;
  if not v_is_owner and (
    v_target.role_code <> 'SALES_STAFF'
    or v_target.branch_id is null
    or v_target.branch_id is distinct from v_actor_branch
  ) then
    raise exception 'Branch manager can only update SALES_STAFF in their own branch' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(_full_name, ''))) not between 2 and 120
     or char_length(coalesce(_phone, '')) > 30 then
    raise exception 'Invalid staff profile' using errcode = '22023';
  end if;

  select full_name, coalesce(phone, '') into v_old_name, v_old_phone
  from public.profiles where id = _staff_id for update;

  update public.profiles
  set full_name = trim(_full_name),
      phone = nullif(trim(_phone), ''),
      updated_at = now()
  where id = _staff_id;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_target.store_id, 'staff.profile.updated', 'user', _staff_id::text,
    jsonb_build_object('full_name', v_old_name, 'phone', v_old_phone),
    jsonb_build_object('full_name', trim(_full_name), 'phone', trim(_phone))
  );
end;
$$;

create or replace function public.set_store_staff_active(_staff_id uuid, _active boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target public.user_roles%rowtype;
  v_is_owner boolean;
  v_actor_branch uuid;
begin
  if _staff_id = auth.uid() then
    raise exception 'Cannot change your own active role state' using errcode = '42501';
  end if;

  select * into v_target from public.user_roles where user_id = _staff_id for update;
  if not found or v_target.store_id is null or v_target.role_code not in ('BRANCH_MANAGER', 'SALES_STAFF') then
    raise exception 'Staff account not found' using errcode = 'P0002';
  end if;

  if (_active and not public.has_permission('staff.update', v_target.store_id))
     or (not _active and not public.has_permission('staff.disable', v_target.store_id)) then
    raise exception 'Insufficient permission to change staff status' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(v_target.store_id);
  v_actor_branch := public.my_branch_id();
  if not v_is_owner and (
    v_target.role_code <> 'SALES_STAFF'
    or v_target.branch_id is null
    or v_target.branch_id is distinct from v_actor_branch
  ) then
    raise exception 'Branch manager can only manage SALES_STAFF in their own branch' using errcode = '42501';
  end if;

  update public.user_roles set is_active = _active, updated_at = now() where user_id = _staff_id;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_target.store_id,
    case when _active then 'staff.enabled' else 'staff.disabled' end,
    'user', _staff_id::text,
    jsonb_build_object('is_active', v_target.is_active),
    jsonb_build_object('is_active', _active)
  );
end;
$$;

drop function if exists public.list_store_staff(uuid);
create or replace function public.list_store_staff(_store_id uuid)
returns table(staff_id uuid, full_name text, email text, role_code text, branch_id uuid, branch_name text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_actor_branch uuid;
begin
  if auth.uid() is null or not public.has_permission('staff.manage', _store_id) then
    raise exception 'Insufficient permission to list staff' using errcode = '42501';
  end if;
  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();

  return query
    select ur.user_id,
      coalesce(p.full_name, ''),
      au.email::text,
      ur.role_code,
      ur.branch_id,
      coalesce(b.name, 'Chưa phân công')
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join auth.users au on au.id = ur.user_id
    left join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where ur.store_id = _store_id
      and ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF')
      and ur.branch_id is not null
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and (v_is_owner or ur.branch_id = v_actor_branch)
    order by p.full_name, au.email;
end;
$$;

create or replace function public.assign_conversation(_conversation_id uuid, _staff_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_is_owner boolean;
  v_actor_branch uuid;
begin
  select store_id into v_store_id from public.conversations where id = _conversation_id for update;
  if v_store_id is null or not public.has_permission('chat.assign', v_store_id) then
    raise exception 'Insufficient permission to assign conversation' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(v_store_id);
  v_actor_branch := public.my_branch_id();

  if not exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where ur.user_id = _staff_id
      and ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF')
      and ur.store_id = v_store_id
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and b.is_active
      and (v_is_owner or ur.branch_id = v_actor_branch)
  ) then
    raise exception 'Staff account is not active or not assigned to an eligible branch' using errcode = '22023';
  end if;

  update public.conversations set assigned_staff_id = _staff_id, updated_at = now() where id = _conversation_id;
  insert into public.conversation_assignments (conversation_id, assigned_to, assigned_by)
    values (_conversation_id, _staff_id, auth.uid());
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (auth.uid(), v_store_id, 'chat.assigned', 'conversation', _conversation_id::text, jsonb_build_object('staff_id', _staff_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Branch inventory reconciliation, restock & adjustments
-- ---------------------------------------------------------------------------
create or replace function public.list_branch_inventory(_store_id uuid, _branch_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_actor_branch uuid;
  v_filter_branch uuid;
  v_stocks jsonb;
  v_movements jsonb;
  v_legacy jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not public.has_permission('inventory.view', _store_id) then
    raise exception 'Insufficient permission to view inventory' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();

  if v_is_owner then
    v_filter_branch := _branch_id;
  else
    if _branch_id is not null and _branch_id is distinct from v_actor_branch then
      raise exception 'Cross-branch inventory access denied' using errcode = '42501';
    end if;
    v_filter_branch := v_actor_branch;
    if v_filter_branch is null then
      raise exception 'Staff account has not been assigned to a branch' using errcode = '42501';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'branch_id', bis.branch_id,
        'branch_code', b.code,
        'branch_name', b.name,
        'branch_active', b.is_active,
        'variant_id', bis.variant_id,
        'product_id', p.id,
        'product_name', p.name,
        'sku', v.sku,
        'attributes', v.attributes,
        'unit_price', coalesce(v.price_override, p.price),
        'quantity', bis.quantity,
        'updated_at', bis.updated_at
      )
      order by b.sort_order asc, p.name asc, v.sku asc
    ),
    '[]'::jsonb
  )
  into v_stocks
  from public.branch_inventory_stock bis
  join public.branches b on b.id = bis.branch_id and b.store_id = bis.store_id
  join public.product_variants v on v.id = bis.variant_id
  join public.products p on p.id = v.product_id
  where bis.store_id = _store_id
    and (v_filter_branch is null or bis.branch_id = v_filter_branch);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'branch_id', m.branch_id,
        'branch_name', b.name,
        'variant_id', m.variant_id,
        'sku', v.sku,
        'product_name', p.name,
        'actor_id', m.actor_id,
        'actor_name', coalesce(pr.full_name, 'Hệ thống'),
        'delta', m.delta,
        'reason', m.reason,
        'reference_type', m.reference_type,
        'reference_id', m.reference_id,
        'note', m.note,
        'created_at', m.created_at
      )
      order by m.created_at desc, m.id desc
    ),
    '[]'::jsonb
  )
  into v_movements
  from (
    select m1.*
    from public.branch_inventory_movements m1
    where m1.store_id = _store_id
      and (v_filter_branch is null or m1.branch_id = v_filter_branch)
    order by m1.created_at desc, m1.id desc
    limit 120
  ) m
  join public.branches b on b.id = m.branch_id
  join public.product_variants v on v.id = m.variant_id
  join public.products p on p.id = v.product_id
  left join public.profiles pr on pr.id = m.actor_id;

  if v_is_owner then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'variant_id', s.variant_id,
          'product_name', p.name,
          'sku', v.sku,
          'initial_quantity', coalesce(r.initial_quantity, s.quantity),
          'allocated_quantity', coalesce(r.allocated_quantity, 0),
          'unallocated_quantity', s.quantity,
          'branch_total_quantity', coalesce((
            select sum(bis.quantity)::integer
            from public.branch_inventory_stock bis
            where bis.variant_id = s.variant_id
          ), 0),
          'updated_at', s.updated_at
        )
        order by p.name asc, v.sku asc
      ),
      '[]'::jsonb
    )
    into v_legacy
    from public.inventory_stock s
    join public.product_variants v on v.id = s.variant_id
    join public.products p on p.id = v.product_id
    left join public.legacy_inventory_reconciliation r on r.variant_id = s.variant_id
    where s.store_id = _store_id;
  end if;

  return jsonb_build_object(
    'stocks', v_stocks,
    'movements', v_movements,
    'legacy_unallocated', v_legacy
  );
end;
$$;

create or replace function public.allocate_legacy_inventory_to_branch(
  _variant_id uuid,
  _branch_id uuid,
  _quantity integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_stock public.inventory_stock%rowtype;
  v_branch public.branches%rowtype;
  v_new_unallocated integer;
  v_new_branch_qty integer;
begin
  if auth.uid() is null or _quantity is null or _quantity <= 0 then
    raise exception 'Invalid allocation quantity' using errcode = '22023';
  end if;

  select * into v_stock from public.inventory_stock where variant_id = _variant_id for update;
  if not found then
    raise exception 'Variant stock not found' using errcode = 'P0002';
  end if;

  if not public.is_store_owner(v_stock.store_id)
     or not public.has_permission('inventory.reconcile', v_stock.store_id) then
    raise exception 'Only OWNER can reconcile legacy inventory to branches' using errcode = '42501';
  end if;

  select * into v_branch from public.branches
  where id = _branch_id and store_id = v_stock.store_id and is_active;
  if not found then
    raise exception 'Target branch must be active in the store' using errcode = '22023';
  end if;

  if v_stock.quantity < _quantity then
    raise exception 'Insufficient unallocated legacy stock' using errcode = '23514';
  end if;

  update public.inventory_stock
  set quantity = quantity - _quantity, updated_at = now()
  where variant_id = _variant_id
  returning quantity into v_new_unallocated;

  update public.legacy_inventory_reconciliation
  set allocated_quantity = allocated_quantity + _quantity, updated_at = now()
  where variant_id = _variant_id;

  insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
  values (_branch_id, _variant_id, v_stock.store_id, _quantity)
  on conflict (branch_id, variant_id) do update
    set quantity = public.branch_inventory_stock.quantity + excluded.quantity,
        updated_at = now()
  returning quantity into v_new_branch_qty;

  insert into public.branch_inventory_movements (
    store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, note
  ) values (
    v_stock.store_id, _branch_id, _variant_id, auth.uid(), _quantity,
    'LEGACY_ALLOCATION', 'legacy_inventory_reconciliation',
    'Phân bổ từ tồn kho cũ chưa gán chi nhánh'
  );

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), v_stock.store_id, 'inventory.legacy.allocated', 'branch_inventory_stock',
    _branch_id::text || ':' || _variant_id::text,
    jsonb_build_object(
      'branch_id', _branch_id,
      'variant_id', _variant_id,
      'allocated_quantity', _quantity,
      'remaining_unallocated', v_new_unallocated,
      'branch_quantity', v_new_branch_qty
    )
  );

  return jsonb_build_object(
    'variant_id', _variant_id,
    'branch_id', _branch_id,
    'remaining_unallocated', v_new_unallocated,
    'branch_quantity', v_new_branch_qty
  );
end;
$$;

create or replace function public.allocate_all_legacy_inventory_to_branch(
  _branch_id uuid,
  _percent integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_branch public.branches%rowtype;
  v_row record;
  v_qty integer;
  v_skus integer := 0;
  v_units integer := 0;
begin
  if auth.uid() is null or _percent is null or _percent not between 1 and 100 then
    raise exception 'Invalid allocation percentage' using errcode = '22023';
  end if;
  select * into v_branch from public.branches where id = _branch_id;
  if not found or not v_branch.is_active then
    raise exception 'Active target branch not found' using errcode = '22023';
  end if;
  if not public.is_store_owner(v_branch.store_id)
     or not public.has_permission('inventory.reconcile', v_branch.store_id) then
    raise exception 'Only OWNER can reconcile legacy inventory' using errcode = '42501';
  end if;

  for v_row in
    select s.variant_id, s.quantity
    from public.inventory_stock s
    where s.store_id = v_branch.store_id and s.quantity > 0
    order by s.variant_id
    for update of s
  loop
    v_qty := case when _percent = 100 then v_row.quantity else greatest(1, floor(v_row.quantity * _percent / 100.0)::integer) end;
    v_qty := least(v_qty, v_row.quantity);
    if v_qty <= 0 then continue; end if;

    update public.inventory_stock
    set quantity = quantity - v_qty, updated_at = now()
    where variant_id = v_row.variant_id;

    update public.legacy_inventory_reconciliation
    set allocated_quantity = allocated_quantity + v_qty, updated_at = now()
    where variant_id = v_row.variant_id;

    insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
    values (_branch_id, v_row.variant_id, v_branch.store_id, v_qty)
    on conflict (branch_id, variant_id) do update
      set quantity = public.branch_inventory_stock.quantity + excluded.quantity,
          updated_at = now();

    insert into public.branch_inventory_movements (
      store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, note
    ) values (
      v_branch.store_id, _branch_id, v_row.variant_id, auth.uid(), v_qty,
      'LEGACY_ALLOCATION', 'legacy_inventory_reconciliation',
      format('Phân bổ hàng loạt %s%% tồn kho cũ vào %s', _percent, v_branch.name)
    );

    v_skus := v_skus + 1;
    v_units := v_units + v_qty;
  end loop;

  if v_units > 0 then
    insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (
      auth.uid(), v_branch.store_id, 'inventory.legacy.batch_allocated', 'branch', _branch_id::text,
      jsonb_build_object('percent', _percent, 'skus_count', v_skus, 'units_count', v_units)
    );
  end if;

  return jsonb_build_object('branch_id', _branch_id, 'skus_count', v_skus, 'units_count', v_units);
end;
$$;

drop function if exists public.adjust_inventory(uuid, integer, text);
create or replace function public.adjust_inventory(
  _variant_id uuid,
  _delta integer,
  _reason text,
  _branch_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_target_branch_id uuid;
  v_is_owner boolean;
  v_quantity integer;
  v_mapped_reason text;
begin
  if auth.uid() is null or _delta is null or _delta = 0
     or _reason not in ('RESTOCK', 'RESTOCK_DIRECT', 'CORRECTION', 'RETURN') then
    raise exception 'Invalid inventory adjustment' using errcode = '22023';
  end if;

  select p.store_id into v_store_id
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.id = _variant_id and v.is_active;

  if v_store_id is null then
    raise exception 'Variant not found' using errcode = 'P0002';
  end if;

  v_is_owner := public.is_store_owner(v_store_id);
  v_target_branch_id := case when v_is_owner then coalesce(_branch_id, public.my_branch_id()) else coalesce(_branch_id, public.my_branch_id()) end;

  if v_target_branch_id is null then
    raise exception 'Branch is required for inventory adjustment' using errcode = '22023';
  end if;

  if not public.has_branch_permission('inventory.update', v_store_id, v_target_branch_id) then
    raise exception 'Insufficient permission to adjust branch inventory' using errcode = '42501';
  end if;

  if _delta > 0 and _reason in ('RESTOCK', 'RESTOCK_DIRECT')
     and not public.has_branch_permission('inventory.branch.restock', v_store_id, v_target_branch_id) then
    raise exception 'Insufficient permission for direct restock' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.branches b
    where b.id = v_target_branch_id and b.store_id = v_store_id and b.is_active
  ) then
    raise exception 'Target branch is inactive' using errcode = '22023';
  end if;

  insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
  values (v_target_branch_id, _variant_id, v_store_id, 0)
  on conflict (branch_id, variant_id) do nothing;

  update public.branch_inventory_stock
  set quantity = quantity + _delta, updated_at = now()
  where branch_id = v_target_branch_id
    and variant_id = _variant_id
    and store_id = v_store_id
    and quantity + _delta >= 0
  returning quantity into v_quantity;

  if v_quantity is null then
    raise exception 'Branch stock cannot be negative' using errcode = '23514';
  end if;

  v_mapped_reason := case when _reason = 'RESTOCK' then 'RESTOCK_DIRECT' else _reason end;

  insert into public.branch_inventory_movements (
    store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, note
  ) values (
    v_store_id, v_target_branch_id, _variant_id, auth.uid(), _delta, v_mapped_reason,
    'direct_adjustment', 'Điều chỉnh tồn kho chi nhánh trực tiếp'
  );

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), v_store_id, 'branch_inventory.adjusted', 'branch_inventory_stock',
    v_target_branch_id::text || ':' || _variant_id::text,
    jsonb_build_object(
      'branch_id', v_target_branch_id,
      'variant_id', _variant_id,
      'delta', _delta,
      'quantity', v_quantity,
      'reason', v_mapped_reason
    )
  );

  return v_quantity;
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. Checkout & Order RPCs updated for branch assignment + COD stock control
-- ---------------------------------------------------------------------------
drop function if exists public.checkout_cart(uuid, uuid, text);
drop function if exists public.checkout_cart(uuid, uuid, text, text);

create or replace function public.checkout_cart(
  _cart_id uuid,
  _address_id uuid,
  _customer_note text default '',
  _promotion_code text default null,
  _branch_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_branch_id uuid;
  v_address jsonb;
  v_order_id uuid;
  v_subtotal numeric(12,2);
  v_discount numeric(12,2) := 0;
  v_total numeric(12,2);
  v_promotion public.promotions%rowtype;
  v_redemption_count integer;
  v_item record;
  v_invalid_count integer;
  v_branch_qty integer;
  v_unalloc_qty integer;
  v_needed_from_legacy integer;
begin
  if auth.uid() is null or not public.has_permission('order.create') or not public.has_permission('checkout.create') then
    raise exception 'Checkout is not allowed' using errcode = '42501';
  end if;

  select c.store_id into v_store_id
  from public.carts c
  where c.id = _cart_id and c.user_id = auth.uid() and c.status = 'ACTIVE'
  for update;

  if v_store_id is null then
    raise exception 'Active cart not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.stores s where s.id = v_store_id and s.is_active) then
    raise exception 'Store is not active' using errcode = '22023';
  end if;
  if char_length(coalesce(_customer_note, '')) > 1000 then
    raise exception 'Note is too long' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'recipient_name', a.recipient_name,
    'phone', a.phone,
    'address_line', a.address_line,
    'ward', a.ward,
    'district', a.district,
    'province', a.province
  )
  into v_address
  from public.customer_addresses a
  where a.id = _address_id and a.user_id = auth.uid();

  if v_address is null then
    raise exception 'Delivery address not found' using errcode = 'P0002';
  end if;

  -- Lock products, variants, legacy unallocated pool and all branch stocks in deterministic order to avoid deadlocks.
  perform p.id
  from public.cart_items ci
  join public.product_variants v on v.id = ci.variant_id
  join public.products p on p.id = v.product_id
  where ci.cart_id = _cart_id
  order by p.id, v.id
  for share of p, v;

  perform s.variant_id
  from public.inventory_stock s
  join public.cart_items ci on ci.variant_id = s.variant_id
  where ci.cart_id = _cart_id
  order by s.variant_id
  for update of s;

  perform bis.branch_id, bis.variant_id
  from public.branch_inventory_stock bis
  join public.cart_items ci on ci.variant_id = bis.variant_id
  where ci.cart_id = _cart_id and bis.store_id = v_store_id
  order by bis.variant_id, bis.branch_id
  for update of bis;

  -- Validate product availability
  select count(*) into v_invalid_count
  from public.cart_items ci
  left join public.product_variants v on v.id = ci.variant_id
  left join public.products p on p.id = v.product_id
  where ci.cart_id = _cart_id
    and (v.id is null or p.store_id <> v_store_id or p.status <> 'PUBLISHED' or not v.is_active);

  if v_invalid_count > 0 then
    raise exception 'One or more cart items are unavailable' using errcode = '23514';
  end if;

  -- Determine target active fulfillment branch
  if _branch_id is not null then
    select b.id into v_branch_id
    from public.branches b
    where b.id = _branch_id and b.store_id = v_store_id and b.is_active;
    if v_branch_id is null then
      raise exception 'Selected fulfillment branch is unavailable' using errcode = '22023';
    end if;
  else
    -- Prefer active branch that already holds full stock for every cart item.
    select b.id into v_branch_id
    from public.branches b
    where b.store_id = v_store_id
      and b.is_active
      and exists (select 1 from public.cart_items ci where ci.cart_id = _cart_id)
      and not exists (
        select 1
        from public.cart_items ci
        left join public.branch_inventory_stock bis
          on bis.branch_id = b.id and bis.variant_id = ci.variant_id
        where ci.cart_id = _cart_id
          and coalesce(bis.quantity, 0) < ci.quantity
      )
    order by b.is_default_online desc, b.sort_order asc, b.created_at asc
    limit 1;

    -- Fallback: pick active branch covering items combined with remaining unallocated legacy pool.
    if v_branch_id is null then
      select b.id into v_branch_id
      from public.branches b
      where b.store_id = v_store_id
        and b.is_active
        and exists (select 1 from public.cart_items ci where ci.cart_id = _cart_id)
        and not exists (
          select 1
          from public.cart_items ci
          left join public.branch_inventory_stock bis
            on bis.branch_id = b.id and bis.variant_id = ci.variant_id
          left join public.inventory_stock s
            on s.variant_id = ci.variant_id and s.store_id = v_store_id
          where ci.cart_id = _cart_id
            and (coalesce(bis.quantity, 0) + coalesce(s.quantity, 0)) < ci.quantity
        )
      order by b.is_default_online desc, b.sort_order asc, b.created_at asc
      limit 1;
    end if;
  end if;

  if v_branch_id is null then
    raise exception 'No active branch has sufficient stock for cart items' using errcode = '23514';
  end if;

  -- Check target branch capacity (branch stock + remaining unallocated legacy pool)
  select count(*) into v_invalid_count
  from public.cart_items ci
  left join public.branch_inventory_stock bis
    on bis.branch_id = v_branch_id and bis.variant_id = ci.variant_id
  left join public.inventory_stock s
    on s.variant_id = ci.variant_id and s.store_id = v_store_id
  where ci.cart_id = _cart_id
    and (coalesce(bis.quantity, 0) + coalesce(s.quantity, 0)) < ci.quantity;

  if v_invalid_count > 0 then
    raise exception 'One or more cart items are out of stock in the selected branch' using errcode = '23514';
  end if;

  select coalesce(sum(ci.quantity * coalesce(v.price_override, p.price)), 0)::numeric(12,2)
  into v_subtotal
  from public.cart_items ci
  join public.product_variants v on v.id = ci.variant_id
  join public.products p on p.id = v.product_id
  where ci.cart_id = _cart_id;

  if v_subtotal <= 0 then
    raise exception 'Cart is empty' using errcode = '22023';
  end if;

  v_total := v_subtotal;

  insert into public.orders (store_id, branch_id, customer_id, subtotal, shipping_fee, total, shipping_address, customer_note)
  values (v_store_id, v_branch_id, auth.uid(), v_subtotal, 0, v_total, v_address, coalesce(_customer_note, ''))
  returning id into v_order_id;

  -- Optional promotion code validation & discount application
  if nullif(trim(coalesce(_promotion_code, '')), '') is not null then
    select * into v_promotion
    from public.promotions p
    where p.store_id = v_store_id and p.code = upper(trim(_promotion_code))
    for update;

    if v_promotion.id is null or not v_promotion.is_active
       or now() < v_promotion.starts_at or now() >= v_promotion.ends_at
       or v_subtotal < v_promotion.minimum_subtotal then
      raise exception 'Promotion is invalid or unavailable' using errcode = '22023';
    end if;

    if exists (
      select 1 from public.promotion_redemptions r
      where r.promotion_id = v_promotion.id and r.user_id = auth.uid()
    ) then
      raise exception 'Promotion has already been used by this customer' using errcode = '23505';
    end if;

    select count(*) into v_redemption_count
    from public.promotion_redemptions where promotion_id = v_promotion.id;

    if v_promotion.max_redemptions is not null and v_redemption_count >= v_promotion.max_redemptions then
      raise exception 'Promotion redemption limit reached' using errcode = '23514';
    end if;

    v_discount := case
      when v_promotion.discount_type = 'PERCENT' then round(v_subtotal * v_promotion.discount_value / 100, 2)
      else least(v_subtotal, v_promotion.discount_value)
    end;

    if v_discount <= 0 then
      raise exception 'Promotion discount is zero' using errcode = '22023';
    end if;

    v_total := greatest(0, v_subtotal - v_discount);

    update public.orders
    set promotion_id = v_promotion.id,
        discount_amount = v_discount,
        total = v_total
    where id = v_order_id;

    insert into public.promotion_redemptions (promotion_id, user_id, order_id, discount_amount)
    values (v_promotion.id, auth.uid(), v_order_id, v_discount);

    insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (
      auth.uid(), v_store_id, 'promotion.redeemed', 'promotion', v_promotion.id::text,
      jsonb_build_object('order_id', v_order_id, 'discount_amount', v_discount)
    );
  end if;

  insert into public.order_items (order_id, product_id, variant_id, product_name, sku, quantity, unit_price)
  select v_order_id, p.id, v.id, p.name, v.sku, ci.quantity, coalesce(v.price_override, p.price)
  from public.cart_items ci
  join public.product_variants v on v.id = ci.variant_id
  join public.products p on p.id = v.product_id
  where ci.cart_id = _cart_id;

  -- Deduct strictly from assigned branch_inventory_stock, claiming missing units
  -- from unallocated legacy pool first when unallocated stock still exists (zero doubling).
  for v_item in
    select ci.variant_id, ci.quantity
    from public.cart_items ci
    where ci.cart_id = _cart_id
    order by ci.variant_id
  loop
    insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
    values (v_branch_id, v_item.variant_id, v_store_id, 0)
    on conflict (branch_id, variant_id) do nothing;

    select quantity into v_branch_qty
    from public.branch_inventory_stock
    where branch_id = v_branch_id and variant_id = v_item.variant_id
    for update;

    if v_branch_qty < v_item.quantity then
      v_needed_from_legacy := v_item.quantity - v_branch_qty;
      select quantity into v_unalloc_qty
      from public.inventory_stock
      where variant_id = v_item.variant_id and store_id = v_store_id
      for update;

      if coalesce(v_unalloc_qty, 0) < v_needed_from_legacy then
        raise exception 'Stock changed during checkout; retry the order' using errcode = '40001';
      end if;

      update public.inventory_stock
      set quantity = quantity - v_needed_from_legacy, updated_at = now()
      where variant_id = v_item.variant_id and store_id = v_store_id;

      update public.legacy_inventory_reconciliation
      set allocated_quantity = allocated_quantity + v_needed_from_legacy, updated_at = now()
      where variant_id = v_item.variant_id;

      update public.branch_inventory_stock
      set quantity = quantity + v_needed_from_legacy, updated_at = now()
      where branch_id = v_branch_id and variant_id = v_item.variant_id;

      insert into public.branch_inventory_movements (
        store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, reference_id, note
      ) values (
        v_store_id, v_branch_id, v_item.variant_id, auth.uid(), v_needed_from_legacy,
        'LEGACY_ALLOCATION', 'order', v_order_id, 'Phân bổ tự động phần tồn kho cũ cho đơn online'
      );
    end if;

    update public.branch_inventory_stock
    set quantity = quantity - v_item.quantity, updated_at = now()
    where branch_id = v_branch_id and variant_id = v_item.variant_id and quantity >= v_item.quantity;

    if not found then
      raise exception 'Stock changed during checkout; retry the order' using errcode = '40001';
    end if;

    insert into public.branch_inventory_movements (
      store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, reference_id, note
    ) values (
      v_store_id, v_branch_id, v_item.variant_id, auth.uid(), -v_item.quantity,
      'ONLINE_ORDER', 'order', v_order_id, 'Trừ tồn kho chi nhánh khi đặt đơn COD'
    );
  end loop;

  insert into public.order_status_history (order_id, actor_id, old_status, new_status, note)
  values (v_order_id, auth.uid(), null, 'PENDING', 'Order created from customer cart');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), v_store_id, 'order.created', 'order', v_order_id::text,
    jsonb_build_object('total', v_total, 'branch_id', v_branch_id)
  );

  delete from public.cart_items where cart_id = _cart_id;
  update public.carts set status = 'ORDERED', updated_at = now() where id = _cart_id;

  return v_order_id;
end;
$$;

create or replace function public.update_order_status(_order_id uuid, _new_status text, _note text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
  v_allowed boolean;
  v_item record;
begin
  select * into v_order from public.orders where id = _order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if not (
    (public.is_store_owner(v_order.store_id) and public.has_permission('order.manage', v_order.store_id))
    or (v_order.branch_id is not null and public.has_branch_permission('order.manage', v_order.store_id, v_order.branch_id))
  ) then
    raise exception 'Insufficient permission to update order' using errcode = '42501';
  end if;

  v_allowed := case v_order.status
    when 'PENDING' then _new_status in ('CONFIRMED', 'CANCELLED')
    when 'CONFIRMED' then _new_status in ('PROCESSING', 'CANCELLED')
    when 'PROCESSING' then _new_status in ('SHIPPED', 'CANCELLED')
    when 'SHIPPED' then _new_status = 'DELIVERED'
    else false
  end;

  if not v_allowed or char_length(coalesce(_note, '')) > 500 then
    raise exception 'Invalid order status transition' using errcode = '22023';
  end if;

  update public.orders
  set status = _new_status,
      delivered_at = case when _new_status = 'DELIVERED' and delivered_at is null then now() else delivered_at end,
      cancelled_at = case when _new_status in ('CANCELLED', 'REFUNDED') and cancelled_at is null then now() else cancelled_at end,
      updated_at = now()
  where id = _order_id;

  if _new_status = 'CANCELLED' then
    for v_item in
      select oi.variant_id, oi.quantity
      from public.order_items oi
      where oi.order_id = _order_id and oi.variant_id is not null
      order by oi.variant_id
    loop
      if v_order.branch_id is not null then
        update public.branch_inventory_stock
        set quantity = quantity + v_item.quantity, updated_at = now()
        where branch_id = v_order.branch_id and variant_id = v_item.variant_id and store_id = v_order.store_id;
        if found then
          insert into public.branch_inventory_movements (
            store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, reference_id, note
          ) values (
            v_order.store_id, v_order.branch_id, v_item.variant_id, auth.uid(), v_item.quantity,
            'ONLINE_CANCELLATION', 'order', _order_id, 'Hoàn tồn kho chi nhánh khi hủy đơn'
          );
        end if;
      else
        update public.inventory_stock
        set quantity = quantity + v_item.quantity, updated_at = now()
        where variant_id = v_item.variant_id and store_id = v_order.store_id;
        if found then
          insert into public.inventory_movements (store_id, variant_id, actor_id, delta, reason, reference_id)
          values (v_order.store_id, v_item.variant_id, auth.uid(), v_item.quantity, 'CANCELLATION', _order_id);
        end if;
      end if;
    end loop;
  end if;

  insert into public.order_status_history (order_id, actor_id, old_status, new_status, note)
  values (_order_id, auth.uid(), v_order.status, _new_status, coalesce(_note, ''));

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_order.store_id, 'order.status.changed', 'order', _order_id::text,
    jsonb_build_object('status', v_order.status, 'branch_id', v_order.branch_id),
    jsonb_build_object('status', _new_status, 'branch_id', v_order.branch_id)
  );
end;
$$;

-- Only OWNER or same-branch BRANCH_MANAGER can mark a DELIVERED COD order as PAID (recorded cash collection).
create or replace function public.record_cod_order_payment(_order_id uuid, _note text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = _order_id for update;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if not (
    (public.is_store_owner(v_order.store_id) and public.has_permission('pos.transaction.approve', v_order.store_id))
    or (v_order.branch_id is not null and public.has_branch_permission('pos.transaction.approve', v_order.store_id, v_order.branch_id))
  ) then
    raise exception 'Only OWNER or branch manager can record COD collection' using errcode = '42501';
  end if;

  if v_order.payment_method <> 'COD' or v_order.status <> 'DELIVERED' or v_order.payment_status = 'PAID' then
    raise exception 'Order is not eligible for COD payment confirmation' using errcode = '22023';
  end if;

  update public.orders
  set payment_status = 'PAID',
      paid_at = now(),
      updated_at = now()
  where id = _order_id;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_order.store_id, 'order.cod_payment.recorded', 'order', _order_id::text,
    jsonb_build_object('payment_status', v_order.payment_status),
    jsonb_build_object('payment_status', 'PAID', 'note', coalesce(trim(_note), ''), 'branch_id', v_order.branch_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 12. POS Payment Recording Workflow RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_pos_transaction_draft(
  _store_id uuid,
  _branch_id uuid,
  _customer_name text default 'Khách lẻ tại quầy',
  _customer_phone text default '',
  _payment_recording_method text default 'CASH',
  _payment_reference text default '',
  _discount_amount numeric default 0,
  _note text default '',
  _items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_target_branch_id uuid;
  v_tx_id uuid;
  v_code text;
  v_elem jsonb;
  v_variant_id uuid;
  v_qty integer;
  v_unit_price numeric(12,2);
  v_product_id uuid;
  v_product_name text;
  v_sku text;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := coalesce(_discount_amount, 0);
  v_item_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_target_branch_id := case when v_is_owner then _branch_id else coalesce(_branch_id, public.my_branch_id()) end;

  if v_target_branch_id is null or not public.has_branch_permission('pos.transaction.create', _store_id, v_target_branch_id) then
    raise exception 'Insufficient permission to create POS transaction in this branch' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.branches b
    where b.id = v_target_branch_id and b.store_id = _store_id and b.is_active
  ) then
    raise exception 'Target branch is inactive' using errcode = '22023';
  end if;

  if coalesce(_payment_recording_method, 'CASH') not in ('CASH', 'BANK_TRANSFER_MANUAL', 'CARD_POS_TERMINAL') then
    raise exception 'Invalid payment recording method' using errcode = '22023';
  end if;
  if v_discount < 0 or char_length(coalesce(_note, '')) > 500 or char_length(coalesce(_payment_reference, '')) > 120 then
    raise exception 'Invalid transaction fields' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(_items, '[]'::jsonb)) = 0 then
    raise exception 'At least one item is required' using errcode = '22023';
  end if;

  v_code := 'POS-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.pos_transactions (
    transaction_code, store_id, branch_id, created_by, customer_name, customer_phone,
    payment_recording_method, payment_reference, payment_recorded, subtotal, discount_amount,
    total_amount, note, status
  ) values (
    v_code, _store_id, v_target_branch_id, auth.uid(),
    coalesce(nullif(trim(_customer_name), ''), 'Khách lẻ tại quầy'),
    trim(coalesce(_customer_phone, '')),
    coalesce(_payment_recording_method, 'CASH'),
    trim(coalesce(_payment_reference, '')),
    false, 0, 0, 0, trim(coalesce(_note, '')), 'DRAFT'
  )
  returning id into v_tx_id;

  for v_elem in select * from jsonb_array_elements(_items) loop
    v_variant_id := (v_elem ->> 'variant_id')::uuid;
    v_qty := (v_elem ->> 'quantity')::integer;
    if v_variant_id is null or v_qty is null or v_qty not between 1 and 999 then
      raise exception 'Invalid POS item quantity' using errcode = '22023';
    end if;

    select p.id, p.name, v.sku, coalesce(v.price_override, p.price)
    into v_product_id, v_product_name, v_sku, v_unit_price
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = v_variant_id and p.store_id = _store_id and v.is_active and p.status = 'PUBLISHED';

    if v_product_id is null then
      raise exception 'POS variant is unavailable' using errcode = '22023';
    end if;

    insert into public.pos_transaction_items (
      transaction_id, product_id, variant_id, product_name, sku, quantity, unit_price, line_total
    ) values (
      v_tx_id, v_product_id, v_variant_id, v_product_name, v_sku, v_qty, v_unit_price, round(v_unit_price * v_qty, 2)
    );

    v_subtotal := v_subtotal + round(v_unit_price * v_qty, 2);
    v_item_count := v_item_count + 1;
  end loop;

  if v_item_count = 0 or v_discount > v_subtotal then
    raise exception 'Invalid discount or empty POS transaction' using errcode = '22023';
  end if;

  update public.pos_transactions
  set subtotal = v_subtotal,
      discount_amount = v_discount,
      total_amount = greatest(0, v_subtotal - v_discount),
      updated_at = now()
  where id = v_tx_id;

  insert into public.pos_transaction_history (transaction_id, actor_id, old_status, new_status, action, note)
  values (v_tx_id, auth.uid(), null, 'DRAFT', 'CREATED', 'Tạo nháp giao dịch tại quầy (chưa ghi nhận thanh toán/trừ kho)');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), _store_id, 'pos.draft_created', 'pos_transaction', v_tx_id::text,
    jsonb_build_object('code', v_code, 'branch_id', v_target_branch_id, 'total_amount', greatest(0, v_subtotal - v_discount))
  );

  return v_tx_id;
end;
$$;

create or replace function public.submit_pos_transaction(_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx public.pos_transactions%rowtype;
  v_shortage_count integer;
begin
  select * into v_tx from public.pos_transactions where id = _transaction_id for update;
  if not found then
    raise exception 'POS transaction not found' using errcode = 'P0002';
  end if;

  if not public.has_branch_permission('pos.transaction.create', v_tx.store_id, v_tx.branch_id) then
    raise exception 'Insufficient permission to submit POS transaction' using errcode = '42501';
  end if;

  if not public.is_store_owner(v_tx.store_id) and v_tx.created_by <> auth.uid() then
    raise exception 'Only the creator or OWNER can submit this draft' using errcode = '42501';
  end if;

  if v_tx.status <> 'DRAFT' then
    raise exception 'Only DRAFT transactions can be submitted (prevents duplicate submission)' using errcode = '22023';
  end if;

  if not exists (select 1 from public.pos_transaction_items where transaction_id = _transaction_id) then
    raise exception 'Transaction has no items' using errcode = '22023';
  end if;

  select count(*) into v_shortage_count
  from public.pos_transaction_items i
  left join public.branch_inventory_stock bis
    on bis.branch_id = v_tx.branch_id and bis.variant_id = i.variant_id
  where i.transaction_id = _transaction_id
    and coalesce(bis.quantity, 0) < i.quantity;

  if v_shortage_count > 0 then
    raise exception 'Branch inventory is insufficient to submit POS sale' using errcode = '23514';
  end if;

  update public.pos_transactions
  set status = 'PENDING_APPROVAL',
      submitted_at = now(),
      submitted_by = auth.uid(),
      updated_at = now()
  where id = _transaction_id;

  insert into public.pos_transaction_history (transaction_id, actor_id, old_status, new_status, action, note)
  values (_transaction_id, auth.uid(), 'DRAFT', 'PENDING_APPROVAL', 'SUBMITTED', 'Gửi yêu cầu ghi nhận thanh toán chờ quản lý chi nhánh hoặc chủ cửa hàng duyệt');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), v_tx.store_id, 'pos.submitted', 'pos_transaction', _transaction_id::text,
    jsonb_build_object('code', v_tx.transaction_code, 'branch_id', v_tx.branch_id)
  );
end;
$$;

create or replace function public.cancel_pos_transaction(_transaction_id uuid, _note text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx public.pos_transactions%rowtype;
  v_can_approve boolean;
begin
  select * into v_tx from public.pos_transactions where id = _transaction_id for update;
  if not found then
    raise exception 'POS transaction not found' using errcode = 'P0002';
  end if;

  v_can_approve := public.has_branch_permission('pos.transaction.approve', v_tx.store_id, v_tx.branch_id);
  if not (
    v_can_approve
    or (v_tx.created_by = auth.uid() and public.has_branch_permission('pos.transaction.create', v_tx.store_id, v_tx.branch_id))
  ) then
    raise exception 'Insufficient permission to cancel POS transaction' using errcode = '42501';
  end if;

  if v_tx.status not in ('DRAFT', 'PENDING_APPROVAL') then
    raise exception 'Only DRAFT or PENDING_APPROVAL transactions can be cancelled' using errcode = '22023';
  end if;

  update public.pos_transactions
  set status = 'CANCELLED',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      updated_at = now()
  where id = _transaction_id;

  insert into public.pos_transaction_history (transaction_id, actor_id, old_status, new_status, action, note)
  values (_transaction_id, auth.uid(), v_tx.status, 'CANCELLED', 'CANCELLED', coalesce(nullif(trim(_note), ''), 'Đã hủy yêu cầu giao dịch'));

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_tx.store_id, 'pos.cancelled', 'pos_transaction', _transaction_id::text,
    jsonb_build_object('status', v_tx.status),
    jsonb_build_object('status', 'CANCELLED', 'note', coalesce(trim(_note), ''))
  );
end;
$$;

create or replace function public.approve_pos_transaction(_transaction_id uuid, _note text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx public.pos_transactions%rowtype;
  v_is_owner boolean;
  v_item record;
begin
  select * into v_tx from public.pos_transactions where id = _transaction_id for update;
  if not found then
    raise exception 'POS transaction not found' using errcode = 'P0002';
  end if;

  if not public.has_branch_permission('pos.transaction.approve', v_tx.store_id, v_tx.branch_id) then
    raise exception 'Insufficient permission to approve POS transaction' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(v_tx.store_id);
  if not v_is_owner and (v_tx.created_by = auth.uid() or v_tx.submitted_by = auth.uid()) then
    raise exception 'Self-approval is forbidden: creator cannot approve their own request' using errcode = '42501';
  end if;

  if v_tx.status <> 'PENDING_APPROVAL' then
    raise exception 'POS transaction is not pending approval (already processed or still draft)' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.branches b where b.id = v_tx.branch_id and b.store_id = v_tx.store_id and b.is_active
  ) then
    raise exception 'Branch is inactive' using errcode = '22023';
  end if;

  -- Lock and deduct branch stock atomically in deterministic order.
  perform bis.variant_id
  from public.branch_inventory_stock bis
  join public.pos_transaction_items i on i.variant_id = bis.variant_id
  where i.transaction_id = _transaction_id and bis.branch_id = v_tx.branch_id
  order by bis.variant_id
  for update of bis;

  for v_item in
    select i.variant_id, i.quantity
    from public.pos_transaction_items i
    where i.transaction_id = _transaction_id
    order by i.variant_id
  loop
    update public.branch_inventory_stock
    set quantity = quantity - v_item.quantity, updated_at = now()
    where branch_id = v_tx.branch_id
      and variant_id = v_item.variant_id
      and quantity >= v_item.quantity;

    if not found then
      raise exception 'Insufficient branch stock at approval time' using errcode = '23514';
    end if;

    insert into public.branch_inventory_movements (
      store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, reference_id, note
    ) values (
      v_tx.store_id, v_tx.branch_id, v_item.variant_id, auth.uid(), -v_item.quantity,
      'POS_SALE', 'pos_transaction', _transaction_id,
      'Trừ tồn kho chi nhánh khi duyệt giao dịch ' || v_tx.transaction_code
    );
  end loop;

  insert into public.pos_transaction_history (transaction_id, actor_id, old_status, new_status, action, note)
  values (_transaction_id, auth.uid(), 'PENDING_APPROVAL', 'APPROVED', 'APPROVED', coalesce(nullif(trim(_note), ''), 'Quản lý/Chủ cửa hàng đã duyệt giao dịch'));

  update public.pos_transactions
  set status = 'COMPLETED',
      payment_recorded = true,
      approved_at = now(),
      approved_by = auth.uid(),
      completed_at = now(),
      updated_at = now()
  where id = _transaction_id;

  insert into public.pos_transaction_history (transaction_id, actor_id, old_status, new_status, action, note)
  values (_transaction_id, auth.uid(), 'APPROVED', 'COMPLETED', 'COMPLETED', 'Đã ghi nhận thanh toán và trừ tồn kho chi nhánh hoàn tất');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_tx.store_id, 'pos.approved_and_completed', 'pos_transaction', _transaction_id::text,
    jsonb_build_object('status', 'PENDING_APPROVAL', 'payment_recorded', false),
    jsonb_build_object('status', 'COMPLETED', 'payment_recorded', true, 'branch_id', v_tx.branch_id, 'total_amount', v_tx.total_amount)
  );
end;
$$;

create or replace function public.reject_pos_transaction(_transaction_id uuid, _reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx public.pos_transactions%rowtype;
  v_reason text := trim(coalesce(_reason, ''));
begin
  if char_length(v_reason) < 3 or char_length(v_reason) > 500 then
    raise exception 'Rejection reason (3-500 chars) is required' using errcode = '22023';
  end if;

  select * into v_tx from public.pos_transactions where id = _transaction_id for update;
  if not found then
    raise exception 'POS transaction not found' using errcode = 'P0002';
  end if;

  if not public.has_branch_permission('pos.transaction.approve', v_tx.store_id, v_tx.branch_id) then
    raise exception 'Insufficient permission to reject POS transaction' using errcode = '42501';
  end if;

  if not public.is_store_owner(v_tx.store_id) and (v_tx.created_by = auth.uid() or v_tx.submitted_by = auth.uid()) then
    raise exception 'Creator cannot review their own request' using errcode = '42501';
  end if;

  if v_tx.status <> 'PENDING_APPROVAL' then
    raise exception 'Only PENDING_APPROVAL transactions can be rejected' using errcode = '22023';
  end if;

  update public.pos_transactions
  set status = 'REJECTED',
      rejected_at = now(),
      rejected_by = auth.uid(),
      rejection_reason = v_reason,
      updated_at = now()
  where id = _transaction_id;

  insert into public.pos_transaction_history (transaction_id, actor_id, old_status, new_status, action, note)
  values (_transaction_id, auth.uid(), 'PENDING_APPROVAL', 'REJECTED', 'REJECTED', v_reason);

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_tx.store_id, 'pos.rejected', 'pos_transaction', _transaction_id::text,
    jsonb_build_object('status', 'PENDING_APPROVAL'),
    jsonb_build_object('status', 'REJECTED', 'reason', v_reason)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 13. Branch Stock Restock Request & Direct Manager Restock RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_stock_request_draft(
  _store_id uuid,
  _branch_id uuid,
  _supplier_name text default '',
  _note text default '',
  _items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_target_branch_id uuid;
  v_req_id uuid;
  v_code text;
  v_elem jsonb;
  v_variant_id uuid;
  v_qty integer;
  v_product_id uuid;
  v_product_name text;
  v_sku text;
  v_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_target_branch_id := case when v_is_owner then _branch_id else coalesce(_branch_id, public.my_branch_id()) end;

  if v_target_branch_id is null or not public.has_branch_permission('stock.request.create', _store_id, v_target_branch_id) then
    raise exception 'Insufficient permission to create stock request in this branch' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.branches b where b.id = v_target_branch_id and b.store_id = _store_id and b.is_active
  ) then
    raise exception 'Target branch is inactive' using errcode = '22023';
  end if;
  if char_length(coalesce(_supplier_name, '')) > 160 or char_length(coalesce(_note, '')) > 500
     or jsonb_typeof(coalesce(_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(_items, '[]'::jsonb)) = 0 then
    raise exception 'Invalid stock request payload' using errcode = '22023';
  end if;

  v_code := 'IMP-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.stock_requests (
    request_code, store_id, branch_id, request_type, created_by, supplier_name, note, status
  ) values (
    v_code, _store_id, v_target_branch_id, 'STAFF_RESTOCK_REQUEST', auth.uid(),
    trim(coalesce(_supplier_name, '')), trim(coalesce(_note, '')), 'DRAFT'
  )
  returning id into v_req_id;

  for v_elem in select * from jsonb_array_elements(_items) loop
    v_variant_id := (v_elem ->> 'variant_id')::uuid;
    v_qty := (v_elem ->> 'quantity')::integer;
    if v_variant_id is null or v_qty is null or v_qty not between 1 and 10000 then
      raise exception 'Invalid restock item quantity' using errcode = '22023';
    end if;

    select p.id, p.name, v.sku into v_product_id, v_product_name, v_sku
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = v_variant_id and p.store_id = _store_id and v.is_active;

    if v_product_id is null then
      raise exception 'Variant unavailable for stock request' using errcode = '22023';
    end if;

    insert into public.stock_request_items (request_id, product_id, variant_id, product_name, sku, quantity)
    values (v_req_id, v_product_id, v_variant_id, v_product_name, v_sku, v_qty);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Empty stock request' using errcode = '22023';
  end if;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (v_req_id, auth.uid(), null, 'DRAFT', 'CREATED', 'Tạo nháp yêu cầu nhập hàng (chưa cộng tồn kho)');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), _store_id, 'stock_request.draft_created', 'stock_request', v_req_id::text,
    jsonb_build_object('code', v_code, 'branch_id', v_target_branch_id)
  );

  return v_req_id;
end;
$$;

create or replace function public.submit_stock_request(_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.stock_requests%rowtype;
begin
  select * into v_req from public.stock_requests where id = _request_id for update;
  if not found then
    raise exception 'Stock request not found' using errcode = 'P0002';
  end if;
  if not public.has_branch_permission('stock.request.create', v_req.store_id, v_req.branch_id) then
    raise exception 'Insufficient permission to submit stock request' using errcode = '42501';
  end if;
  if not public.is_store_owner(v_req.store_id) and v_req.created_by <> auth.uid() then
    raise exception 'Only the creator or OWNER can submit this request' using errcode = '42501';
  end if;
  if v_req.status <> 'DRAFT' then
    raise exception 'Only DRAFT stock requests can be submitted' using errcode = '22023';
  end if;

  update public.stock_requests
  set status = 'PENDING_APPROVAL',
      submitted_at = now(),
      submitted_by = auth.uid(),
      updated_at = now()
  where id = _request_id;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (_request_id, auth.uid(), 'DRAFT', 'PENDING_APPROVAL', 'SUBMITTED', 'Gửi yêu cầu nhập hàng chờ quản lý chi nhánh hoặc chủ cửa hàng duyệt');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (auth.uid(), v_req.store_id, 'stock_request.submitted', 'stock_request', _request_id::text, jsonb_build_object('code', v_req.request_code));
end;
$$;

create or replace function public.cancel_stock_request(_request_id uuid, _note text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.stock_requests%rowtype;
begin
  select * into v_req from public.stock_requests where id = _request_id for update;
  if not found then
    raise exception 'Stock request not found' using errcode = 'P0002';
  end if;
  if not (
    public.has_branch_permission('stock.request.approve', v_req.store_id, v_req.branch_id)
    or (v_req.created_by = auth.uid() and public.has_branch_permission('stock.request.create', v_req.store_id, v_req.branch_id))
  ) then
    raise exception 'Insufficient permission to cancel stock request' using errcode = '42501';
  end if;
  if v_req.status not in ('DRAFT', 'PENDING_APPROVAL') then
    raise exception 'Only DRAFT or PENDING_APPROVAL stock requests can be cancelled' using errcode = '22023';
  end if;

  update public.stock_requests
  set status = 'CANCELLED',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      updated_at = now()
  where id = _request_id;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (_request_id, auth.uid(), v_req.status, 'CANCELLED', 'CANCELLED', coalesce(nullif(trim(_note), ''), 'Đã hủy yêu cầu nhập hàng'));

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_req.store_id, 'stock_request.cancelled', 'stock_request', _request_id::text,
    jsonb_build_object('status', v_req.status),
    jsonb_build_object('status', 'CANCELLED')
  );
end;
$$;

create or replace function public.approve_stock_request(_request_id uuid, _note text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.stock_requests%rowtype;
  v_item record;
begin
  select * into v_req from public.stock_requests where id = _request_id for update;
  if not found then
    raise exception 'Stock request not found' using errcode = 'P0002';
  end if;

  if not public.has_branch_permission('stock.request.approve', v_req.store_id, v_req.branch_id) then
    raise exception 'Insufficient permission to approve stock request' using errcode = '42501';
  end if;

  if not public.is_store_owner(v_req.store_id) and (v_req.created_by = auth.uid() or v_req.submitted_by = auth.uid()) then
    raise exception 'Self-approval is forbidden: creator cannot approve their own stock request' using errcode = '42501';
  end if;

  if v_req.status <> 'PENDING_APPROVAL' then
    raise exception 'Stock request is not pending approval' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.branches b where b.id = v_req.branch_id and b.store_id = v_req.store_id and b.is_active
  ) then
    raise exception 'Branch is inactive' using errcode = '22023';
  end if;

  for v_item in
    select i.variant_id, i.quantity
    from public.stock_request_items i
    where i.request_id = _request_id
    order by i.variant_id
  loop
    insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
    values (v_req.branch_id, v_item.variant_id, v_req.store_id, v_item.quantity)
    on conflict (branch_id, variant_id) do update
      set quantity = public.branch_inventory_stock.quantity + excluded.quantity,
          updated_at = now();

    insert into public.branch_inventory_movements (
      store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, reference_id, note
    ) values (
      v_req.store_id, v_req.branch_id, v_item.variant_id, auth.uid(), v_item.quantity,
      'RESTOCK_APPROVED', 'stock_request', _request_id,
      'Cộng tồn kho chi nhánh từ phiếu duyệt nhập hàng ' || v_req.request_code
    );
  end loop;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (_request_id, auth.uid(), 'PENDING_APPROVAL', 'APPROVED', 'APPROVED', coalesce(nullif(trim(_note), ''), 'Đã duyệt yêu cầu nhập hàng'));

  update public.stock_requests
  set status = 'COMPLETED',
      approved_at = now(),
      approved_by = auth.uid(),
      completed_at = now(),
      updated_at = now()
  where id = _request_id;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (_request_id, auth.uid(), 'APPROVED', 'COMPLETED', 'COMPLETED', 'Đã cộng tồn kho chi nhánh hoàn tất');

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_req.store_id, 'stock_request.approved_and_completed', 'stock_request', _request_id::text,
    jsonb_build_object('status', 'PENDING_APPROVAL'),
    jsonb_build_object('status', 'COMPLETED', 'branch_id', v_req.branch_id)
  );
end;
$$;

create or replace function public.reject_stock_request(_request_id uuid, _reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.stock_requests%rowtype;
  v_reason text := trim(coalesce(_reason, ''));
begin
  if char_length(v_reason) < 3 or char_length(v_reason) > 500 then
    raise exception 'Rejection reason (3-500 chars) is required' using errcode = '22023';
  end if;

  select * into v_req from public.stock_requests where id = _request_id for update;
  if not found then
    raise exception 'Stock request not found' using errcode = 'P0002';
  end if;

  if not public.has_branch_permission('stock.request.approve', v_req.store_id, v_req.branch_id) then
    raise exception 'Insufficient permission to reject stock request' using errcode = '42501';
  end if;

  if not public.is_store_owner(v_req.store_id) and (v_req.created_by = auth.uid() or v_req.submitted_by = auth.uid()) then
    raise exception 'Creator cannot review their own stock request' using errcode = '42501';
  end if;

  if v_req.status <> 'PENDING_APPROVAL' then
    raise exception 'Only PENDING_APPROVAL stock requests can be rejected' using errcode = '22023';
  end if;

  update public.stock_requests
  set status = 'REJECTED',
      rejected_at = now(),
      rejected_by = auth.uid(),
      rejection_reason = v_reason,
      updated_at = now()
  where id = _request_id;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (_request_id, auth.uid(), 'PENDING_APPROVAL', 'REJECTED', 'REJECTED', v_reason);

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(), v_req.store_id, 'stock_request.rejected', 'stock_request', _request_id::text,
    jsonb_build_object('status', 'PENDING_APPROVAL'),
    jsonb_build_object('status', 'REJECTED', 'reason', v_reason)
  );
end;
$$;

create or replace function public.direct_restock_branch_inventory(
  _store_id uuid,
  _branch_id uuid,
  _supplier_name text default '',
  _note text default '',
  _items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_target_branch_id uuid;
  v_req_id uuid;
  v_code text;
  v_elem jsonb;
  v_variant_id uuid;
  v_qty integer;
  v_product_id uuid;
  v_product_name text;
  v_sku text;
  v_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_target_branch_id := case when v_is_owner then _branch_id else coalesce(_branch_id, public.my_branch_id()) end;

  if v_target_branch_id is null
     or not public.has_branch_permission('inventory.branch.restock', _store_id, v_target_branch_id) then
    raise exception 'Only BRANCH_MANAGER (own branch) or OWNER can restock directly' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.branches b where b.id = v_target_branch_id and b.store_id = _store_id and b.is_active
  ) then
    raise exception 'Target branch is inactive' using errcode = '22023';
  end if;

  if char_length(coalesce(_supplier_name, '')) > 160 or char_length(coalesce(_note, '')) > 500
     or jsonb_typeof(coalesce(_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(_items, '[]'::jsonb)) = 0 then
    raise exception 'Invalid direct restock payload' using errcode = '22023';
  end if;

  v_code := 'DIR-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.stock_requests (
    request_code, store_id, branch_id, request_type, created_by, supplier_name, note, status,
    approved_at, approved_by, completed_at
  ) values (
    v_code, _store_id, v_target_branch_id, 'MANAGER_DIRECT_RESTOCK', auth.uid(),
    trim(coalesce(_supplier_name, '')), trim(coalesce(_note, '')), 'COMPLETED',
    now(), auth.uid(), now()
  )
  returning id into v_req_id;

  for v_elem in select * from jsonb_array_elements(_items) loop
    v_variant_id := (v_elem ->> 'variant_id')::uuid;
    v_qty := (v_elem ->> 'quantity')::integer;
    if v_variant_id is null or v_qty is null or v_qty not between 1 and 10000 then
      raise exception 'Invalid restock quantity' using errcode = '22023';
    end if;

    select p.id, p.name, v.sku into v_product_id, v_product_name, v_sku
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = v_variant_id and p.store_id = _store_id and v.is_active;

    if v_product_id is null then
      raise exception 'Variant unavailable for direct restock' using errcode = '22023';
    end if;

    insert into public.stock_request_items (request_id, product_id, variant_id, product_name, sku, quantity)
    values (v_req_id, v_product_id, v_variant_id, v_product_name, v_sku, v_qty);

    insert into public.branch_inventory_stock (branch_id, variant_id, store_id, quantity)
    values (v_target_branch_id, v_variant_id, _store_id, v_qty)
    on conflict (branch_id, variant_id) do update
      set quantity = public.branch_inventory_stock.quantity + excluded.quantity,
          updated_at = now();

    insert into public.branch_inventory_movements (
      store_id, branch_id, variant_id, actor_id, delta, reason, reference_type, reference_id, note
    ) values (
      _store_id, v_target_branch_id, v_variant_id, auth.uid(), v_qty,
      'RESTOCK_DIRECT', 'stock_request', v_req_id,
      coalesce(nullif(trim(_note), ''), 'Nhập hàng trực tiếp bởi quản lý/chủ cửa hàng (' || v_code || ')')
    );

    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Empty direct restock' using errcode = '22023';
  end if;

  insert into public.stock_request_history (request_id, actor_id, old_status, new_status, action, note)
  values (v_req_id, auth.uid(), null, 'COMPLETED', 'DIRECT_RESTOCK', coalesce(nullif(trim(_note), ''), 'Nhập hàng trực tiếp không qua chờ duyệt'));

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(), _store_id, 'stock.direct_restocked', 'stock_request', v_req_id::text,
    jsonb_build_object('code', v_code, 'branch_id', v_target_branch_id, 'items_count', v_count, 'supplier', trim(coalesce(_supplier_name, '')))
  );

  return v_req_id;
end;
$$;

-- List RPCs returning enriched branch names, creator/approver names, items, and history
create or replace function public.list_pos_transactions(
  _store_id uuid,
  _branch_id uuid default null,
  _status text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_actor_branch uuid;
  v_filter_branch uuid;
  v_result jsonb;
begin
  if auth.uid() is null or not public.has_permission('pos.transaction.view', _store_id) then
    raise exception 'Insufficient permission to view POS transactions' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();
  if v_is_owner then
    v_filter_branch := _branch_id;
  else
    if _branch_id is not null and _branch_id is distinct from v_actor_branch then
      raise exception 'Cross-branch POS read denied' using errcode = '42501';
    end if;
    v_filter_branch := v_actor_branch;
    if v_filter_branch is null then
      raise exception 'Branch assignment required' using errcode = '42501';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'transaction_code', t.transaction_code,
        'store_id', t.store_id,
        'branch_id', t.branch_id,
        'branch_name', b.name,
        'branch_code', b.code,
        'created_by', t.created_by,
        'creator_name', coalesce(p_create.full_name, 'Không rõ'),
        'customer_name', t.customer_name,
        'customer_phone', t.customer_phone,
        'payment_recording_method', t.payment_recording_method,
        'payment_reference', t.payment_reference,
        'payment_recorded', t.payment_recorded,
        'subtotal', t.subtotal,
        'discount_amount', t.discount_amount,
        'total_amount', t.total_amount,
        'note', t.note,
        'status', t.status,
        'submitted_at', t.submitted_at,
        'approved_at', t.approved_at,
        'approved_by', t.approved_by,
        'approver_name', p_approve.full_name,
        'rejected_at', t.rejected_at,
        'rejected_by', t.rejected_by,
        'rejector_name', p_reject.full_name,
        'rejection_reason', t.rejection_reason,
        'cancelled_at', t.cancelled_at,
        'cancelled_by', t.cancelled_by,
        'completed_at', t.completed_at,
        'created_at', t.created_at,
        'items', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', i.id,
              'variant_id', i.variant_id,
              'product_name', i.product_name,
              'sku', i.sku,
              'quantity', i.quantity,
              'unit_price', i.unit_price,
              'line_total', i.line_total
            ) order by i.sku
          )
          from public.pos_transaction_items i where i.transaction_id = t.id
        ), '[]'::jsonb),
        'history', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', h.id,
              'actor_id', h.actor_id,
              'actor_name', coalesce(p_hist.full_name, 'Hệ thống'),
              'old_status', h.old_status,
              'new_status', h.new_status,
              'action', h.action,
              'note', h.note,
              'created_at', h.created_at
            ) order by h.created_at asc, h.id asc
          )
          from public.pos_transaction_history h
          left join public.profiles p_hist on p_hist.id = h.actor_id
          where h.transaction_id = t.id
        ), '[]'::jsonb)
      )
      order by t.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.pos_transactions t
  join public.branches b on b.id = t.branch_id
  left join public.profiles p_create on p_create.id = t.created_by
  left join public.profiles p_approve on p_approve.id = t.approved_by
  left join public.profiles p_reject on p_reject.id = t.rejected_by
  where t.store_id = _store_id
    and (v_filter_branch is null or t.branch_id = v_filter_branch)
    and (_status is null or t.status = _status);

  return v_result;
end;
$$;

create or replace function public.list_stock_requests(
  _store_id uuid,
  _branch_id uuid default null,
  _status text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_actor_branch uuid;
  v_filter_branch uuid;
  v_result jsonb;
begin
  if auth.uid() is null or not public.has_permission('stock.request.view', _store_id) then
    raise exception 'Insufficient permission to view stock requests' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();
  if v_is_owner then
    v_filter_branch := _branch_id;
  else
    if _branch_id is not null and _branch_id is distinct from v_actor_branch then
      raise exception 'Cross-branch stock request read denied' using errcode = '42501';
    end if;
    v_filter_branch := v_actor_branch;
    if v_filter_branch is null then
      raise exception 'Branch assignment required' using errcode = '42501';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'request_code', r.request_code,
        'store_id', r.store_id,
        'branch_id', r.branch_id,
        'branch_name', b.name,
        'branch_code', b.code,
        'request_type', r.request_type,
        'created_by', r.created_by,
        'creator_name', coalesce(p_create.full_name, 'Không rõ'),
        'supplier_name', r.supplier_name,
        'note', r.note,
        'status', r.status,
        'submitted_at', r.submitted_at,
        'approved_at', r.approved_at,
        'approved_by', r.approved_by,
        'approver_name', p_approve.full_name,
        'rejected_at', r.rejected_at,
        'rejected_by', r.rejected_by,
        'rejector_name', p_reject.full_name,
        'rejection_reason', r.rejection_reason,
        'cancelled_at', r.cancelled_at,
        'cancelled_by', r.cancelled_by,
        'completed_at', r.completed_at,
        'created_at', r.created_at,
        'items', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', i.id,
              'variant_id', i.variant_id,
              'product_name', i.product_name,
              'sku', i.sku,
              'quantity', i.quantity
            ) order by i.sku
          )
          from public.stock_request_items i where i.request_id = r.id
        ), '[]'::jsonb),
        'history', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', h.id,
              'actor_id', h.actor_id,
              'actor_name', coalesce(p_hist.full_name, 'Hệ thống'),
              'old_status', h.old_status,
              'new_status', h.new_status,
              'action', h.action,
              'note', h.note,
              'created_at', h.created_at
            ) order by h.created_at asc, h.id asc
          )
          from public.stock_request_history h
          left join public.profiles p_hist on p_hist.id = h.actor_id
          where h.request_id = r.id
        ), '[]'::jsonb)
      )
      order by r.created_at desc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.stock_requests r
  join public.branches b on b.id = r.branch_id
  left join public.profiles p_create on p_create.id = r.created_by
  left join public.profiles p_approve on p_approve.id = r.approved_by
  left join public.profiles p_reject on p_reject.id = r.rejected_by
  where r.store_id = _store_id
    and (v_filter_branch is null or r.branch_id = v_filter_branch)
    and (_status is null or r.status = _status);

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 14. Upgraded Single-Source-of-Truth Revenue Reporting RPC
-- ---------------------------------------------------------------------------
drop function if exists public.get_store_revenue_report(uuid, timestamptz, timestamptz);

create or replace function public.get_store_revenue_report(
  _store_id uuid,
  _from timestamptz,
  _to timestamptz,
  _branch_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_owner boolean;
  v_actor_branch uuid;
  v_effective_branch uuid;
  v_summary jsonb;
  v_branches jsonb;
  v_daily jsonb;
begin
  if auth.uid() is null or not public.has_permission('report.revenue.view', _store_id) then
    raise exception 'Insufficient permission to view revenue report' using errcode = '42501';
  end if;
  if _from is null or _to is null or _from >= _to or _to - _from > interval '366 days' then
    raise exception 'Invalid report period' using errcode = '22023';
  end if;

  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();

  if v_is_owner then
    v_effective_branch := _branch_id;
    if v_effective_branch is not null and not exists (
      select 1 from public.branches b where b.id = v_effective_branch and b.store_id = _store_id
    ) then
      raise exception 'Requested branch does not belong to this store' using errcode = '22023';
    end if;
  else
    if _branch_id is not null and _branch_id is distinct from v_actor_branch then
      raise exception 'Branch manager cannot view revenue of another branch' using errcode = '42501';
    end if;
    v_effective_branch := v_actor_branch;
    if v_effective_branch is null then
      raise exception 'Branch assignment required for branch report' using errcode = '42501';
    end if;
  end if;

  -- Every order (created_at in [_from, _to)) and completed POS transaction (completed_at in [_from, _to))
  -- is aggregated directly without joining 1:N status histories (zero duplicate counting).
  with scoped_orders as (
    select o.id,
      o.branch_id,
      (o.created_at at time zone 'Asia/Ho_Chi_Minh')::date as report_day,
      (o.subtotal + o.shipping_fee)::numeric(12,2) as gross_value,
      o.discount_amount::numeric(12,2) as discount_amount,
      o.total::numeric(12,2) as total,
      o.status,
      o.payment_status
    from public.orders o
    where o.store_id = _store_id
      and o.created_at >= _from
      and o.created_at < _to
      and (
        (v_effective_branch is not null and o.branch_id = v_effective_branch)
        or (v_effective_branch is null and v_is_owner)
      )
  ),
  scoped_pos as (
    select t.id,
      t.branch_id,
      (t.completed_at at time zone 'Asia/Ho_Chi_Minh')::date as report_day,
      t.subtotal::numeric(12,2) as gross_value,
      t.discount_amount::numeric(12,2) as discount_amount,
      t.total_amount::numeric(12,2) as total,
      t.payment_recorded
    from public.pos_transactions t
    where t.store_id = _store_id
      and t.status = 'COMPLETED'
      and t.completed_at >= _from
      and t.completed_at < _to
      and (v_effective_branch is null or t.branch_id = v_effective_branch)
  )
  select jsonb_build_object(
    'online_orders_count', (select count(*)::bigint from scoped_orders where status not in ('CANCELLED', 'REFUNDED')),
    'pos_transactions_count', (select count(*)::bigint from scoped_pos),
    'valid_orders_count', (
      (select count(*)::bigint from scoped_orders where status not in ('CANCELLED', 'REFUNDED'))
      + (select count(*)::bigint from scoped_pos)
    ),
    'cancelled_refunded_count', (select count(*)::bigint from scoped_orders where status in ('CANCELLED', 'REFUNDED')),
    'gross_sales', (
      coalesce((select sum(gross_value) from scoped_orders), 0)
      + coalesce((select sum(gross_value) from scoped_pos), 0)
    )::numeric(12,2),
    'discount_total', (
      coalesce((select sum(discount_amount) from scoped_orders where status not in ('CANCELLED', 'REFUNDED')), 0)
      + coalesce((select sum(discount_amount) from scoped_pos), 0)
    )::numeric(12,2),
    'cancelled_refunded_amount', coalesce(
      (select sum(gross_value) from scoped_orders where status in ('CANCELLED', 'REFUNDED')), 0
    )::numeric(12,2),
    'net_revenue', (
      coalesce((select sum(total) from scoped_orders where status not in ('CANCELLED', 'REFUNDED')), 0)
      + coalesce((select sum(total) from scoped_pos), 0)
    )::numeric(12,2),
    'collected_amount', (
      coalesce((select sum(total) from scoped_orders where status not in ('CANCELLED', 'REFUNDED') and payment_status = 'PAID'), 0)
      + coalesce((select sum(total) from scoped_pos where payment_recorded), 0)
    )::numeric(12,2),
    'uncollected_online_cod', coalesce(
      (select sum(total) from scoped_orders where status not in ('CANCELLED', 'REFUNDED') and payment_status <> 'PAID'), 0
    )::numeric(12,2)
  )
  into v_summary;

  with branch_list as (
    select b.id as branch_id, b.code, b.name, b.is_active, b.sort_order
    from public.branches b
    where b.store_id = _store_id
      and (v_effective_branch is null or b.id = v_effective_branch)
  ),
  order_agg as (
    select o.branch_id,
      count(*) filter (where o.status not in ('CANCELLED', 'REFUNDED'))::bigint as online_orders_count,
      count(*) filter (where o.status in ('CANCELLED', 'REFUNDED'))::bigint as cancelled_refunded_count,
      coalesce(sum(o.subtotal + o.shipping_fee), 0)::numeric(12,2) as gross_sales,
      coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') then o.discount_amount else 0 end), 0)::numeric(12,2) as discount_total,
      coalesce(sum(case when o.status in ('CANCELLED', 'REFUNDED') then (o.subtotal + o.shipping_fee) else 0 end), 0)::numeric(12,2) as cancelled_refunded_amount,
      coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') then o.total else 0 end), 0)::numeric(12,2) as net_revenue,
      coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') and o.payment_status = 'PAID' then o.total else 0 end), 0)::numeric(12,2) as collected_amount
    from public.orders o
    where o.store_id = _store_id
      and o.created_at >= _from
      and o.created_at < _to
      and (v_effective_branch is null or o.branch_id = v_effective_branch)
    group by o.branch_id
  ),
  pos_agg as (
    select t.branch_id,
      count(*)::bigint as pos_transactions_count,
      coalesce(sum(t.subtotal), 0)::numeric(12,2) as gross_sales,
      coalesce(sum(t.discount_amount), 0)::numeric(12,2) as discount_total,
      coalesce(sum(t.total_amount), 0)::numeric(12,2) as net_revenue,
      coalesce(sum(case when t.payment_recorded then t.total_amount else 0 end), 0)::numeric(12,2) as collected_amount
    from public.pos_transactions t
    where t.store_id = _store_id
      and t.status = 'COMPLETED'
      and t.completed_at >= _from
      and t.completed_at < _to
      and (v_effective_branch is null or t.branch_id = v_effective_branch)
    group by t.branch_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'branch_id', bl.branch_id,
        'branch_code', bl.code,
        'branch_name', bl.name,
        'is_active', bl.is_active,
        'online_orders_count', coalesce(oa.online_orders_count, 0),
        'pos_transactions_count', coalesce(pa.pos_transactions_count, 0),
        'valid_orders_count', coalesce(oa.online_orders_count, 0) + coalesce(pa.pos_transactions_count, 0),
        'cancelled_refunded_count', coalesce(oa.cancelled_refunded_count, 0),
        'gross_sales', (coalesce(oa.gross_sales, 0) + coalesce(pa.gross_sales, 0))::numeric(12,2),
        'discount_total', (coalesce(oa.discount_total, 0) + coalesce(pa.discount_total, 0))::numeric(12,2),
        'cancelled_refunded_amount', coalesce(oa.cancelled_refunded_amount, 0)::numeric(12,2),
        'net_revenue', (coalesce(oa.net_revenue, 0) + coalesce(pa.net_revenue, 0))::numeric(12,2),
        'collected_amount', (coalesce(oa.collected_amount, 0) + coalesce(pa.collected_amount, 0))::numeric(12,2)
      )
      order by bl.sort_order asc, bl.name asc
    ),
    '[]'::jsonb
  )
  into v_branches
  from branch_list bl
  left join order_agg oa on oa.branch_id = bl.branch_id
  left join pos_agg pa on pa.branch_id = bl.branch_id;

  -- Append legacy unassigned historical bucket for OWNER only when querying whole store and legacy rows exist.
  if v_is_owner and v_effective_branch is null and exists (
    select 1 from public.orders o
    where o.store_id = _store_id and o.branch_id is null and o.created_at >= _from and o.created_at < _to
  ) then
    v_branches := v_branches || jsonb_build_array((
      select jsonb_build_object(
        'branch_id', null,
        'branch_code', 'LEGACY',
        'branch_name', 'Đơn lịch sử trước phân chi nhánh',
        'is_active', false,
        'online_orders_count', count(*) filter (where o.status not in ('CANCELLED', 'REFUNDED'))::bigint,
        'pos_transactions_count', 0,
        'valid_orders_count', count(*) filter (where o.status not in ('CANCELLED', 'REFUNDED'))::bigint,
        'cancelled_refunded_count', count(*) filter (where o.status in ('CANCELLED', 'REFUNDED'))::bigint,
        'gross_sales', coalesce(sum(o.subtotal + o.shipping_fee), 0)::numeric(12,2),
        'discount_total', coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') then o.discount_amount else 0 end), 0)::numeric(12,2),
        'cancelled_refunded_amount', coalesce(sum(case when o.status in ('CANCELLED', 'REFUNDED') then (o.subtotal + o.shipping_fee) else 0 end), 0)::numeric(12,2),
        'net_revenue', coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') then o.total else 0 end), 0)::numeric(12,2),
        'collected_amount', coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') and o.payment_status = 'PAID' then o.total else 0 end), 0)::numeric(12,2)
      )
      from public.orders o
      where o.store_id = _store_id and o.branch_id is null and o.created_at >= _from and o.created_at < _to
    ));
  end if;

  with day_orders as (
    select (o.created_at at time zone 'Asia/Ho_Chi_Minh')::date as report_day,
      count(*) filter (where o.status not in ('CANCELLED', 'REFUNDED'))::bigint as online_orders_count,
      count(*) filter (where o.status in ('CANCELLED', 'REFUNDED'))::bigint as cancelled_refunded_count,
      coalesce(sum(o.subtotal + o.shipping_fee), 0)::numeric(12,2) as gross_sales,
      coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') then o.discount_amount else 0 end), 0)::numeric(12,2) as discount_total,
      coalesce(sum(case when o.status in ('CANCELLED', 'REFUNDED') then (o.subtotal + o.shipping_fee) else 0 end), 0)::numeric(12,2) as cancelled_refunded_amount,
      coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') then o.total else 0 end), 0)::numeric(12,2) as net_revenue,
      coalesce(sum(case when o.status not in ('CANCELLED', 'REFUNDED') and o.payment_status = 'PAID' then o.total else 0 end), 0)::numeric(12,2) as collected_amount
    from public.orders o
    where o.store_id = _store_id
      and o.created_at >= _from
      and o.created_at < _to
      and ((v_effective_branch is not null and o.branch_id = v_effective_branch) or (v_effective_branch is null and v_is_owner))
    group by 1
  ),
  day_pos as (
    select (t.completed_at at time zone 'Asia/Ho_Chi_Minh')::date as report_day,
      count(*)::bigint as pos_transactions_count,
      coalesce(sum(t.subtotal), 0)::numeric(12,2) as gross_sales,
      coalesce(sum(t.discount_amount), 0)::numeric(12,2) as discount_total,
      coalesce(sum(t.total_amount), 0)::numeric(12,2) as net_revenue,
      coalesce(sum(case when t.payment_recorded then t.total_amount else 0 end), 0)::numeric(12,2) as collected_amount
    from public.pos_transactions t
    where t.store_id = _store_id
      and t.status = 'COMPLETED'
      and t.completed_at >= _from
      and t.completed_at < _to
      and (v_effective_branch is null or t.branch_id = v_effective_branch)
    group by 1
  ),
  all_days as (
    select report_day from day_orders
    union
    select report_day from day_pos
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'report_day', d.report_day,
        'online_orders_count', coalesce(o.online_orders_count, 0),
        'pos_transactions_count', coalesce(p.pos_transactions_count, 0),
        'valid_orders_count', coalesce(o.online_orders_count, 0) + coalesce(p.pos_transactions_count, 0),
        'cancelled_refunded_count', coalesce(o.cancelled_refunded_count, 0),
        'gross_sales', (coalesce(o.gross_sales, 0) + coalesce(p.gross_sales, 0))::numeric(12,2),
        'discount_total', (coalesce(o.discount_total, 0) + coalesce(p.discount_total, 0))::numeric(12,2),
        'cancelled_refunded_amount', coalesce(o.cancelled_refunded_amount, 0)::numeric(12,2),
        'net_revenue', (coalesce(o.net_revenue, 0) + coalesce(p.net_revenue, 0))::numeric(12,2),
        'collected_amount', (coalesce(o.collected_amount, 0) + coalesce(p.collected_amount, 0))::numeric(12,2)
      )
      order by d.report_day desc
    ),
    '[]'::jsonb
  )
  into v_daily
  from all_days d
  left join day_orders o on o.report_day = d.report_day
  left join day_pos p on p.report_day = d.report_day;

  return jsonb_build_object(
    'scope', case when v_effective_branch is null then 'STORE' else 'BRANCH' end,
    'branch_id', v_effective_branch,
    'timezone', 'Asia/Ho_Chi_Minh',
    'from', _from,
    'to', _to,
    'profit_supported', false,
    'profit_notice', 'Chưa hiển thị lợi nhuận vì hệ thống chưa lưu giá vốn (COGS) và chi phí vận hành theo từng giao dịch.',
    'definitions', jsonb_build_object(
      'online_recognition', 'Đơn hàng online tính theo ngày tạo đơn (orders.created_at) múi giờ Việt Nam (UTC+7); mỗi đơn tính đúng 1 lần, không join bảng lịch sử trạng thái.',
      'pos_recognition', 'Giao dịch tại quầy chỉ tính các giao dịch đã được quản lý/chủ cửa hàng duyệt và hoàn tất (status = COMPLETED, completed_at theo UTC+7).',
      'valid_orders_count', 'Số đơn online không hủy/hoàn + số giao dịch tại quầy COMPLETED.',
      'gross_sales', 'Tổng giá trị hàng bán + phí ship phát sinh trước giảm giá và trước hoàn/hủy.',
      'discount_total', 'Tổng giảm giá khuyến mãi / giảm giá tại quầy áp dụng trên các đơn hợp lệ.',
      'cancelled_refunded_amount', 'Tổng giá trị đơn online có trạng thái CANCELLED hoặc REFUNDED phát sinh trong kỳ.',
      'net_revenue', 'Doanh thu thuần = gross_sales - discount_total - cancelled_refunded_amount.',
      'collected_amount', 'Số tiền đã thực thu = đơn online có payment_status = PAID (chưa hủy/hoàn) + giao dịch tại quầy đã ghi nhận thanh toán (payment_recorded = true).'
    ),
    'summary', v_summary,
    'branches', v_branches,
    'daily', v_daily
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 15. Function privileges
-- ---------------------------------------------------------------------------
revoke all on function public.is_store_owner(uuid) from public;
revoke all on function public.my_branch_id() from public;
revoke all on function public.has_permission(text, uuid) from public;
revoke all on function public.has_branch_permission(text, uuid, uuid) from public;
revoke all on function public.get_my_access_context() from public;
revoke all on function public.list_store_branches(uuid) from public;
revoke all on function public.create_store_branch(uuid, text, text, text, text, boolean) from public;
revoke all on function public.update_store_branch(uuid, text, text, text, text, boolean) from public;
revoke all on function public.set_store_branch_active(uuid, boolean) from public;
revoke all on function public.delete_or_deactivate_branch(uuid) from public;
revoke all on function public.list_store_staff_admin(uuid) from public;
revoke all on function public.assign_store_staff_branch_role(uuid, text, uuid) from public;
revoke all on function public.update_store_staff_profile(uuid, text, text) from public;
revoke all on function public.set_store_staff_active(uuid, boolean) from public;
revoke all on function public.list_store_staff(uuid) from public;
revoke all on function public.assign_conversation(uuid, uuid) from public;
revoke all on function public.list_branch_inventory(uuid, uuid) from public;
revoke all on function public.allocate_legacy_inventory_to_branch(uuid, uuid, integer) from public;
revoke all on function public.allocate_all_legacy_inventory_to_branch(uuid, integer) from public;
revoke all on function public.adjust_inventory(uuid, integer, text, uuid) from public;
revoke all on function public.checkout_cart(uuid, uuid, text, text, uuid) from public;
revoke all on function public.update_order_status(uuid, text, text) from public;
revoke all on function public.record_cod_order_payment(uuid, text) from public;
revoke all on function public.create_pos_transaction_draft(uuid, uuid, text, text, text, text, numeric, text, jsonb) from public;
revoke all on function public.submit_pos_transaction(uuid) from public;
revoke all on function public.cancel_pos_transaction(uuid, text) from public;
revoke all on function public.approve_pos_transaction(uuid, text) from public;
revoke all on function public.reject_pos_transaction(uuid, text) from public;
revoke all on function public.create_stock_request_draft(uuid, uuid, text, text, jsonb) from public;
revoke all on function public.submit_stock_request(uuid) from public;
revoke all on function public.cancel_stock_request(uuid, text) from public;
revoke all on function public.approve_stock_request(uuid, text) from public;
revoke all on function public.reject_stock_request(uuid, text) from public;
revoke all on function public.direct_restock_branch_inventory(uuid, uuid, text, text, jsonb) from public;
revoke all on function public.list_pos_transactions(uuid, uuid, text) from public;
revoke all on function public.list_stock_requests(uuid, uuid, text) from public;
revoke all on function public.get_store_revenue_report(uuid, timestamptz, timestamptz, uuid) from public;

grant execute on function public.is_store_owner(uuid) to authenticated;
grant execute on function public.my_branch_id() to authenticated;
grant execute on function public.has_permission(text, uuid) to authenticated;
grant execute on function public.has_branch_permission(text, uuid, uuid) to authenticated;
grant execute on function public.get_my_access_context() to authenticated;
grant execute on function public.list_store_branches(uuid) to authenticated;
grant execute on function public.create_store_branch(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.update_store_branch(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.set_store_branch_active(uuid, boolean) to authenticated;
grant execute on function public.delete_or_deactivate_branch(uuid) to authenticated;
grant execute on function public.list_store_staff_admin(uuid) to authenticated;
grant execute on function public.assign_store_staff_branch_role(uuid, text, uuid) to authenticated;
grant execute on function public.update_store_staff_profile(uuid, text, text) to authenticated;
grant execute on function public.set_store_staff_active(uuid, boolean) to authenticated;
grant execute on function public.list_store_staff(uuid) to authenticated;
grant execute on function public.assign_conversation(uuid, uuid) to authenticated;
grant execute on function public.list_branch_inventory(uuid, uuid) to authenticated;
grant execute on function public.allocate_legacy_inventory_to_branch(uuid, uuid, integer) to authenticated;
grant execute on function public.allocate_all_legacy_inventory_to_branch(uuid, integer) to authenticated;
grant execute on function public.adjust_inventory(uuid, integer, text, uuid) to authenticated;
grant execute on function public.checkout_cart(uuid, uuid, text, text, uuid) to authenticated;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;
grant execute on function public.record_cod_order_payment(uuid, text) to authenticated;
grant execute on function public.create_pos_transaction_draft(uuid, uuid, text, text, text, text, numeric, text, jsonb) to authenticated;
grant execute on function public.submit_pos_transaction(uuid) to authenticated;
grant execute on function public.cancel_pos_transaction(uuid, text) to authenticated;
grant execute on function public.approve_pos_transaction(uuid, text) to authenticated;
grant execute on function public.reject_pos_transaction(uuid, text) to authenticated;
grant execute on function public.create_stock_request_draft(uuid, uuid, text, text, jsonb) to authenticated;
grant execute on function public.submit_stock_request(uuid) to authenticated;
grant execute on function public.cancel_stock_request(uuid, text) to authenticated;
grant execute on function public.approve_stock_request(uuid, text) to authenticated;
grant execute on function public.reject_stock_request(uuid, text) to authenticated;
grant execute on function public.direct_restock_branch_inventory(uuid, uuid, text, text, jsonb) to authenticated;
grant execute on function public.list_pos_transactions(uuid, uuid, text) to authenticated;
grant execute on function public.list_stock_requests(uuid, uuid, text) to authenticated;
grant execute on function public.get_store_revenue_report(uuid, timestamptz, timestamptz, uuid) to authenticated;

commit;
