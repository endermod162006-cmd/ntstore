-- Commerce data foundation. Business writes use permission-checked RPCs where
-- atomicity or field-level security matters; row policies scope user/store data.
begin;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, slug),
  unique (id, store_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  category_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 180),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  price numeric(12,2) not null check (price > 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= price),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, store_id) references public.categories(id, store_id) on delete restrict,
  unique (store_id, slug),
  unique (id, store_id)
);

create index if not exists products_store_status_created_idx on public.products (store_id, status, created_at desc);
create index if not exists products_category_idx on public.products (category_id, status);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique check (char_length(trim(sku)) between 1 and 80),
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  price_override numeric(12,2) check (price_override is null or price_override > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null check (char_length(storage_path) between 1 and 500),
  alt_text text not null default '',
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  unique (product_id, storage_path)
);

create table if not exists public.inventory_stock (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  unique (variant_id, store_id)
);

create table if not exists public.inventory_movements (
  id bigint generated always as identity primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('RESTOCK', 'CORRECTION', 'ORDER', 'CANCELLATION', 'RETURN')),
  reference_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists inventory_movements_store_created_idx on public.inventory_movements (store_id, created_at desc);

create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'ORDERED', 'ABANDONED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, store_id)
);
create unique index if not exists carts_one_active_per_store_idx on public.carts (user_id, store_id) where status = 'ACTIVE';

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipient_name text not null check (char_length(trim(recipient_name)) between 2 and 120),
  phone text not null check (char_length(phone) between 8 and 30),
  address_line text not null check (char_length(trim(address_line)) between 4 and 300),
  ward text not null default '',
  district text not null default '',
  province text not null check (char_length(trim(province)) between 1 and 120),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customer_addresses_user_idx on public.customer_addresses (user_id, is_default desc, created_at desc);
create unique index if not exists customer_addresses_one_default_idx on public.customer_addresses (user_id) where is_default;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'PENDING' check (status in ('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED')),
  payment_status text not null default 'UNPAID' check (payment_status in ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  payment_method text not null default 'COD' check (payment_method in ('COD', 'ONLINE')),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  shipping_fee numeric(12,2) not null default 0 check (shipping_fee >= 0),
  total numeric(12,2) not null check (total >= 0),
  shipping_address jsonb not null check (jsonb_typeof(shipping_address) = 'object'),
  customer_note text not null default '' check (char_length(customer_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, store_id)
);
create index if not exists orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_store_status_created_idx on public.orders (store_id, status, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  sku text not null,
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  old_status text,
  new_status text not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  order_item_id uuid references public.order_items(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  content text not null default '' check (char_length(content) <= 2000),
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  assigned_staff_id uuid references auth.users(id) on delete set null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  is_pinned boolean not null default false,
  pinned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_store_assigned_updated_idx on public.conversations (store_id, assigned_staff_id, updated_at desc);
create index if not exists conversations_customer_updated_idx on public.conversations (customer_id, updated_at desc);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 5000),
  is_pinned boolean not null default false,
  pinned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at);

create table if not exists public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 1 and 500),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size between 1 and 5242880),
  created_at timestamptz not null default now()
);

create table if not exists public.message_reads (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.conversation_assignments (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  assigned_to uuid references auth.users(id) on delete set null,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.internal_notes (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);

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
  insert into public.inventory_stock (variant_id, store_id, quantity) values (new.id, v_store_id, 0);
  return new;
end;
$$;
drop trigger if exists product_variant_stock_create on public.product_variants;
create trigger product_variant_stock_create after insert on public.product_variants
for each row execute function public.create_variant_stock();

create or replace function public.guard_product_price_and_archive()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (new.price is distinct from old.price or new.compare_at_price is distinct from old.compare_at_price)
     and not public.has_permission('product.price.update', old.store_id) then
    raise exception 'Insufficient permission to change product price' using errcode = '42501';
  end if;
  if new.status = 'ARCHIVED' and old.status <> 'ARCHIVED'
     and not public.has_permission('product.archive', old.store_id) then
    raise exception 'Insufficient permission to archive product' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists products_guard_price_archive on public.products;
create trigger products_guard_price_archive before update on public.products
for each row execute function public.guard_product_price_and_archive();

create or replace function public.set_product_creator()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end;
$$;
drop trigger if exists products_set_creator on public.products;
create trigger products_set_creator before insert on public.products
for each row execute function public.set_product_creator();

create or replace function public.guard_variant_price()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
begin
  if new.price_override is distinct from old.price_override then
    select p.store_id into v_store_id from public.products p where p.id = old.product_id;
    if not public.has_permission('product.price.update', v_store_id) then
      raise exception 'Insufficient permission to change variant price' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists variants_guard_price on public.product_variants;
create trigger variants_guard_price before update on public.product_variants
for each row execute function public.guard_variant_price();

create or replace function public.chat_can_access(_conversation_id uuid, _permission text default null)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = _conversation_id
      and (
        (c.customer_id = auth.uid() and public.has_permission('chat.send', c.store_id)
          and (_permission is null or _permission = 'chat.send')
          and (_permission is distinct from 'chat.send' or c.status = 'OPEN'))
        or (
          _permission is not null
          and public.has_permission(_permission, c.store_id)
          and (public.has_permission('chat.view.all', c.store_id)
            or (public.has_permission('chat.view.assigned', c.store_id) and c.assigned_staff_id = auth.uid()))
        )
        or (
          _permission is null
          and (public.has_permission('chat.view.all', c.store_id)
            or (public.has_permission('chat.view.assigned', c.store_id) and c.assigned_staff_id = auth.uid()))
        )
      )
  );
$$;

create or replace function public.adjust_inventory(_variant_id uuid, _delta integer, _reason text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_quantity integer;
begin
  if auth.uid() is null or _delta = 0 or _reason not in ('RESTOCK', 'CORRECTION', 'RETURN') then
    raise exception 'Invalid inventory adjustment' using errcode = '22023';
  end if;
  select p.store_id into v_store_id
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = _variant_id and v.is_active;
  if v_store_id is null or not public.has_permission('inventory.update', v_store_id) then
    raise exception 'Insufficient permission to update inventory' using errcode = '42501';
  end if;
  update public.inventory_stock
    set quantity = quantity + _delta, updated_at = now()
    where variant_id = _variant_id and store_id = v_store_id and quantity + _delta >= 0
    returning quantity into v_quantity;
  if v_quantity is null then raise exception 'Stock cannot be negative' using errcode = '23514'; end if;
  insert into public.inventory_movements (store_id, variant_id, actor_id, delta, reason)
  values (v_store_id, _variant_id, auth.uid(), _delta, _reason);
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (auth.uid(), v_store_id, 'inventory.adjusted', 'inventory_stock', _variant_id::text,
    jsonb_build_object('delta', _delta, 'quantity', v_quantity, 'reason', _reason));
  return v_quantity;
end;
$$;

create or replace function public.add_cart_item(_store_id uuid, _variant_id uuid, _quantity integer default 1)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cart_id uuid;
  v_variant_store_id uuid;
begin
  if auth.uid() is null or _quantity is null or _quantity not between 1 and 99
     or not public.has_permission('cart.manage', _store_id) then
    raise exception 'Cart update is not allowed' using errcode = '42501';
  end if;
  select p.store_id into v_variant_store_id
    from public.product_variants v join public.products p on p.id = v.product_id
    join public.categories c on c.id = p.category_id and c.store_id = p.store_id
    where v.id = _variant_id and v.is_active and p.status = 'PUBLISHED' and c.is_active
      and p.store_id = _store_id;
  if v_variant_store_id is null or not exists (select 1 from public.stores s where s.id = _store_id and s.is_active) then
    raise exception 'Product variant is unavailable' using errcode = '22023';
  end if;

  select id into v_cart_id from public.carts
    where user_id = auth.uid() and store_id = _store_id and status = 'ACTIVE' for update;
  if v_cart_id is null then
    begin
      insert into public.carts (user_id, store_id) values (auth.uid(), _store_id) returning id into v_cart_id;
    exception when unique_violation then
      select id into v_cart_id from public.carts
        where user_id = auth.uid() and store_id = _store_id and status = 'ACTIVE' for update;
    end;
  end if;
  insert into public.cart_items (cart_id, variant_id, quantity)
    values (v_cart_id, _variant_id, _quantity)
    on conflict (cart_id, variant_id) do update
      set quantity = least(99, public.cart_items.quantity + excluded.quantity), updated_at = now();
  return v_cart_id;
end;
$$;

create or replace function public.set_customer_address_default(_address_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_permission('customer.address.manage')
     or not exists (select 1 from public.customer_addresses where id = _address_id and user_id = auth.uid()) then
    raise exception 'Address is unavailable' using errcode = '42501';
  end if;
  update public.customer_addresses set is_default = false where user_id = auth.uid() and is_default;
  update public.customer_addresses set is_default = true, updated_at = now()
    where id = _address_id and user_id = auth.uid();
end;
$$;

create or replace function public.create_customer_conversation(_store_id uuid, _initial_message text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conversation_id uuid;
begin
  if auth.uid() is null or not public.has_permission('chat.send', _store_id)
     or char_length(trim(_initial_message)) not between 1 and 5000 then
    raise exception 'Cannot create conversation' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores s where s.id = _store_id and s.is_active) then
    raise exception 'Store is not active' using errcode = '22023';
  end if;
  insert into public.conversations (store_id, customer_id) values (_store_id, auth.uid()) returning id into v_conversation_id;
  insert into public.conversation_members (conversation_id, user_id) values (v_conversation_id, auth.uid());
  insert into public.messages (conversation_id, sender_id, body) values (v_conversation_id, auth.uid(), trim(_initial_message));
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id)
    values (auth.uid(), _store_id, 'chat.conversation.created', 'conversation', v_conversation_id::text);
  return v_conversation_id;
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
begin
  select store_id into v_store_id from public.conversations where id = _conversation_id for update;
  if v_store_id is null or not public.has_permission('chat.assign', v_store_id) then
    raise exception 'Insufficient permission to assign conversation' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
    where ur.user_id = _staff_id and ur.role_code = 'STAFF' and ur.store_id = v_store_id
      and ur.is_active and p.account_status = 'ACTIVE') then
    raise exception 'Staff account is not active in this store' using errcode = '22023';
  end if;
  update public.conversations set assigned_staff_id = _staff_id, updated_at = now() where id = _conversation_id;
  insert into public.conversation_assignments (conversation_id, assigned_to, assigned_by)
  values (_conversation_id, _staff_id, auth.uid());
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (auth.uid(), v_store_id, 'chat.assigned', 'conversation', _conversation_id::text, jsonb_build_object('staff_id', _staff_id));
end;
$$;

create or replace function public.set_conversation_status(_conversation_id uuid, _new_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_old_status text;
begin
  select store_id, status into v_store_id, v_old_status
    from public.conversations where id = _conversation_id for update;
  if v_store_id is null or not public.has_permission('chat.close', v_store_id)
     or not public.chat_can_access(_conversation_id, 'chat.close') then
    raise exception 'Insufficient permission to update conversation status' using errcode = '42501';
  end if;
  if _new_status not in ('OPEN', 'CLOSED') then
    raise exception 'Invalid conversation status' using errcode = '22023';
  end if;
  update public.conversations set status = _new_status, updated_at = now() where id = _conversation_id;
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
    values (auth.uid(), v_store_id, 'chat.status.changed', 'conversation', _conversation_id::text,
      jsonb_build_object('status', v_old_status), jsonb_build_object('status', _new_status));
end;
$$;

create or replace function public.list_store_staff(_store_id uuid)
returns table(staff_id uuid, full_name text, email text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_permission('staff.manage', _store_id) then
    raise exception 'Insufficient permission to list staff' using errcode = '42501';
  end if;
  return query
    select ur.user_id, coalesce(p.full_name, ''), au.email::text
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join auth.users au on au.id = ur.user_id
    where ur.store_id = _store_id and ur.role_code = 'STAFF' and ur.is_active
      and p.account_status = 'ACTIVE'
    order by p.full_name, au.email;
end;
$$;

create or replace function public.set_conversation_pinned(_conversation_id uuid, _pinned boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
begin
  select store_id into v_store_id from public.conversations where id = _conversation_id for update;
  if v_store_id is null or not public.chat_can_access(_conversation_id, 'chat.pin') then
    raise exception 'Insufficient permission to pin conversation' using errcode = '42501';
  end if;
  update public.conversations set is_pinned = _pinned, pinned_by = case when _pinned then auth.uid() else null end,
    updated_at = now() where id = _conversation_id;
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (auth.uid(), v_store_id, 'chat.conversation.pin_changed', 'conversation', _conversation_id::text,
      jsonb_build_object('is_pinned', _pinned));
end;
$$;

create or replace function public.set_message_pinned(_message_id uuid, _pinned boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conversation_id uuid;
  v_store_id uuid;
begin
  select m.conversation_id, c.store_id into v_conversation_id, v_store_id
    from public.messages m join public.conversations c on c.id = m.conversation_id where m.id = _message_id;
  if v_conversation_id is null or not public.chat_can_access(v_conversation_id, 'chat.message.pin') then
    raise exception 'Insufficient permission to pin message' using errcode = '42501';
  end if;
  update public.messages set is_pinned = _pinned, pinned_by = case when _pinned then auth.uid() else null end
    where id = _message_id;
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (auth.uid(), v_store_id, 'chat.message.pin_changed', 'message', _message_id::text,
      jsonb_build_object('is_pinned', _pinned));
end;
$$;

create or replace function public.checkout_cart(_cart_id uuid, _address_id uuid, _customer_note text default '')
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_address jsonb;
  v_order_id uuid;
  v_subtotal numeric(12,2);
  v_item record;
  v_invalid_count integer;
begin
  if auth.uid() is null or not public.has_permission('order.create') or not public.has_permission('checkout.create') then
    raise exception 'Checkout is not allowed' using errcode = '42501';
  end if;
  select c.store_id into v_store_id from public.carts c
    where c.id = _cart_id and c.user_id = auth.uid() and c.status = 'ACTIVE' for update;
  if v_store_id is null then raise exception 'Active cart not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.stores s where s.id = v_store_id and s.is_active) then
    raise exception 'Store is not active' using errcode = '22023';
  end if;
  if char_length(coalesce(_customer_note, '')) > 1000 then raise exception 'Note is too long' using errcode = '22023'; end if;
  select jsonb_build_object('recipient_name', a.recipient_name, 'phone', a.phone, 'address_line', a.address_line,
    'ward', a.ward, 'district', a.district, 'province', a.province)
    into v_address from public.customer_addresses a where a.id = _address_id and a.user_id = auth.uid();
  if v_address is null then raise exception 'Delivery address not found' using errcode = 'P0002'; end if;
  perform s.variant_id from public.inventory_stock s
    join public.cart_items ci on ci.variant_id = s.variant_id
    where ci.cart_id = _cart_id order by s.variant_id for update of s;
  perform p.id from public.cart_items ci
    join public.product_variants v on v.id = ci.variant_id
    join public.products p on p.id = v.product_id
    where ci.cart_id = _cart_id order by p.id, v.id for share of p, v;
  select count(*) into v_invalid_count from public.cart_items ci
    left join public.product_variants v on v.id = ci.variant_id
    left join public.products p on p.id = v.product_id
    left join public.inventory_stock s on s.variant_id = v.id
    where ci.cart_id = _cart_id and (v.id is null or p.store_id <> v_store_id or p.status <> 'PUBLISHED'
      or not v.is_active or s.variant_id is null or s.quantity < ci.quantity);
  if v_invalid_count > 0 then raise exception 'One or more cart items are unavailable or out of stock' using errcode = '23514'; end if;
  select coalesce(sum(ci.quantity * coalesce(v.price_override, p.price)), 0)::numeric(12,2) into v_subtotal
    from public.cart_items ci join public.product_variants v on v.id = ci.variant_id
    join public.products p on p.id = v.product_id where ci.cart_id = _cart_id;
  if v_subtotal <= 0 then raise exception 'Cart is empty' using errcode = '22023'; end if;
  insert into public.orders (store_id, customer_id, subtotal, shipping_fee, total, shipping_address, customer_note)
    values (v_store_id, auth.uid(), v_subtotal, 0, v_subtotal, v_address, coalesce(_customer_note, ''))
    returning id into v_order_id;
  insert into public.order_items (order_id, product_id, variant_id, product_name, sku, quantity, unit_price)
    select v_order_id, p.id, v.id, p.name, v.sku, ci.quantity, coalesce(v.price_override, p.price)
    from public.cart_items ci join public.product_variants v on v.id = ci.variant_id
    join public.products p on p.id = v.product_id where ci.cart_id = _cart_id;
  for v_item in select ci.variant_id, ci.quantity from public.cart_items ci where ci.cart_id = _cart_id order by ci.variant_id loop
    update public.inventory_stock set quantity = quantity - v_item.quantity, updated_at = now()
      where variant_id = v_item.variant_id and store_id = v_store_id and quantity >= v_item.quantity;
    if not found then raise exception 'Stock changed during checkout; retry the order' using errcode = '40001'; end if;
    insert into public.inventory_movements (store_id, variant_id, actor_id, delta, reason, reference_id)
      values (v_store_id, v_item.variant_id, auth.uid(), -v_item.quantity, 'ORDER', v_order_id);
  end loop;
  insert into public.order_status_history (order_id, actor_id, old_status, new_status, note)
    values (v_order_id, auth.uid(), null, 'PENDING', 'Order created from customer cart');
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (auth.uid(), v_store_id, 'order.created', 'order', v_order_id::text, jsonb_build_object('total', v_subtotal));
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
  if not found or not public.has_permission('order.manage', v_order.store_id) then
    raise exception 'Insufficient permission to update order' using errcode = '42501';
  end if;
  v_allowed := case v_order.status
    when 'PENDING' then _new_status in ('CONFIRMED', 'CANCELLED')
    when 'CONFIRMED' then _new_status in ('PROCESSING', 'CANCELLED')
    when 'PROCESSING' then _new_status in ('SHIPPED', 'CANCELLED')
    when 'SHIPPED' then _new_status = 'DELIVERED'
    else false end;
  if not v_allowed or char_length(coalesce(_note, '')) > 500 then
    raise exception 'Invalid order status transition' using errcode = '22023';
  end if;
  update public.orders set status = _new_status, updated_at = now() where id = _order_id;
  if _new_status = 'CANCELLED' then
    for v_item in select oi.variant_id, oi.quantity from public.order_items oi
      where oi.order_id = _order_id and oi.variant_id is not null order by oi.variant_id loop
      update public.inventory_stock set quantity = quantity + v_item.quantity, updated_at = now()
        where variant_id = v_item.variant_id and store_id = v_order.store_id;
      if found then
        insert into public.inventory_movements (store_id, variant_id, actor_id, delta, reason, reference_id)
          values (v_order.store_id, v_item.variant_id, auth.uid(), v_item.quantity, 'CANCELLATION', _order_id);
      end if;
    end loop;
  end if;
  insert into public.order_status_history (order_id, actor_id, old_status, new_status, note)
    values (_order_id, auth.uid(), v_order.status, _new_status, coalesce(_note, ''));
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
    values (auth.uid(), v_order.store_id, 'order.status.changed', 'order', _order_id::text,
      jsonb_build_object('status', v_order.status), jsonb_build_object('status', _new_status));
end;
$$;

create or replace function public.touch_commerce_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.guard_cart_item_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_cart_id uuid;
  v_status text;
begin
  if tg_op = 'UPDATE' and new.cart_id is distinct from old.cart_id then
    raise exception 'Cart items cannot be moved between carts' using errcode = '22023';
  end if;
  v_cart_id := case when tg_op = 'DELETE' then old.cart_id else new.cart_id end;
  select c.status into v_status from public.carts c where c.id = v_cart_id for update;
  if not found and tg_op = 'DELETE' then return old; end if;
  if v_status is distinct from 'ACTIVE' then
    raise exception 'Cart is not active' using errcode = '22023';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists cart_items_guard_parent on public.cart_items;
create trigger cart_items_guard_parent before insert or update or delete on public.cart_items
for each row execute function public.guard_cart_item_change();

create or replace function public.bump_conversation_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;
drop trigger if exists messages_bump_conversation on public.messages;
create trigger messages_bump_conversation after insert on public.messages
for each row execute function public.bump_conversation_updated_at();

do $$
declare table_name text;
begin
  foreach table_name in array array['categories', 'products', 'product_variants', 'inventory_stock', 'carts', 'cart_items', 'customer_addresses', 'orders', 'reviews', 'conversations'] loop
    execute format('drop trigger if exists %I_touch_updated_at on public.%I', table_name, table_name);
    execute format('create trigger %I_touch_updated_at before update on public.%I for each row execute function public.touch_commerce_updated_at()', table_name, table_name);
  end loop;
end;
$$;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.inventory_stock enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.favorites enable row level security;
alter table public.reviews enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.message_reads enable row level security;
alter table public.conversation_assignments enable row level security;
alter table public.internal_notes enable row level security;

drop policy if exists stores_public_read on public.stores;
create policy stores_public_read on public.stores for select to anon, authenticated using (is_active);
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories for select to anon, authenticated
  using (is_active and exists (select 1 from public.stores s where s.id = store_id and s.is_active));
create policy categories_manager_read on public.categories for select to authenticated using (public.has_permission('category.view', store_id));
create policy categories_owner_insert on public.categories for insert to authenticated with check (public.has_permission('category.manage', store_id));
create policy categories_owner_update on public.categories for update to authenticated using (public.has_permission('category.manage', store_id)) with check (public.has_permission('category.manage', store_id));

create policy products_public_read on public.products for select to anon, authenticated
  using (status = 'PUBLISHED'
    and exists (select 1 from public.stores s where s.id = store_id and s.is_active)
    and exists (select 1 from public.categories c where c.id = category_id and c.store_id = store_id and c.is_active));
create policy products_manager_read on public.products for select to authenticated using (public.has_permission('product.view', store_id));
create policy products_owner_insert on public.products for insert to authenticated with check (public.has_permission('product.create', store_id));
create policy products_owner_update on public.products for update to authenticated using (public.has_permission('product.update', store_id)) with check (public.has_permission('product.update', store_id));

create policy variants_public_read on public.product_variants for select to anon, authenticated using (
  is_active and exists (select 1 from public.products p where p.id = product_id and p.status = 'PUBLISHED'));
create policy variants_manager_read on public.product_variants for select to authenticated using (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.view', p.store_id)));
create policy variants_owner_insert on public.product_variants for insert to authenticated with check (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id)));
create policy variants_owner_update on public.product_variants for update to authenticated using (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id))) with check (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id)));

create policy product_images_public_read on public.product_images for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and p.status = 'PUBLISHED'));
create policy product_images_manager_read on public.product_images for select to authenticated using (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.view', p.store_id)));
create policy product_images_owner_insert on public.product_images for insert to authenticated with check (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id)));
create policy product_images_owner_update on public.product_images for update to authenticated using (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id))) with check (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id)));
create policy product_images_owner_delete on public.product_images for delete to authenticated using (
  exists (select 1 from public.products p where p.id = product_id and public.has_permission('product.update', p.store_id)));

create policy inventory_stock_read on public.inventory_stock for select to authenticated using (public.has_permission('inventory.view', store_id));
create policy inventory_movements_read on public.inventory_movements for select to authenticated using (public.has_permission('inventory.view', store_id));

create policy carts_own_select on public.carts for select to authenticated using (user_id = auth.uid() and public.has_permission('cart.manage', store_id));
create policy carts_own_insert on public.carts for insert to authenticated with check (user_id = auth.uid() and public.has_permission('cart.manage', store_id));
create policy carts_own_update on public.carts for update to authenticated using (user_id = auth.uid() and public.has_permission('cart.manage', store_id)) with check (user_id = auth.uid() and public.has_permission('cart.manage', store_id));
create policy carts_own_delete on public.carts for delete to authenticated using (user_id = auth.uid() and public.has_permission('cart.manage', store_id));
create policy cart_items_own_read on public.cart_items for select to authenticated using (
  exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid() and c.status = 'ACTIVE' and public.has_permission('cart.manage', c.store_id)));
create policy cart_items_own_insert on public.cart_items for insert to authenticated with check (
  exists (select 1 from public.carts c join public.product_variants v on v.id = variant_id join public.products p on p.id = v.product_id
    where c.id = cart_id and c.user_id = auth.uid() and c.store_id = p.store_id and c.status = 'ACTIVE'
      and v.is_active and p.status = 'PUBLISHED' and public.has_permission('cart.manage', c.store_id)));
create policy cart_items_own_update on public.cart_items for update to authenticated using (
  exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid() and c.status = 'ACTIVE' and public.has_permission('cart.manage', c.store_id))) with check (
  exists (select 1 from public.carts c join public.product_variants v on v.id = variant_id join public.products p on p.id = v.product_id
    where c.id = cart_id and c.user_id = auth.uid() and c.store_id = p.store_id and c.status = 'ACTIVE'
      and v.is_active and p.status = 'PUBLISHED' and public.has_permission('cart.manage', c.store_id)));
create policy cart_items_own_delete on public.cart_items for delete to authenticated using (
  exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid() and c.status = 'ACTIVE' and public.has_permission('cart.manage', c.store_id)));

create policy addresses_own_select on public.customer_addresses for select to authenticated using (user_id = auth.uid() and public.has_permission('customer.address.manage'));
create policy addresses_own_insert on public.customer_addresses for insert to authenticated with check (user_id = auth.uid() and public.has_permission('customer.address.manage'));
create policy addresses_own_update on public.customer_addresses for update to authenticated using (user_id = auth.uid() and public.has_permission('customer.address.manage')) with check (user_id = auth.uid() and public.has_permission('customer.address.manage'));
create policy addresses_own_delete on public.customer_addresses for delete to authenticated using (user_id = auth.uid() and public.has_permission('customer.address.manage'));

create policy orders_customer_or_store_read on public.orders for select to authenticated using (
  (customer_id = auth.uid() and public.has_permission('order.view.own')) or public.has_permission('order.manage', store_id));
create policy order_items_customer_or_store_read on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and ((o.customer_id = auth.uid() and public.has_permission('order.view.own')) or public.has_permission('order.manage', o.store_id))));
create policy order_history_customer_or_store_read on public.order_status_history for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and ((o.customer_id = auth.uid() and public.has_permission('order.view.own')) or public.has_permission('order.manage', o.store_id))));

create policy favorites_own_select on public.favorites for select to authenticated using (user_id = auth.uid() and public.has_permission('favorite.manage'));
create policy favorites_own_insert on public.favorites for insert to authenticated with check (user_id = auth.uid() and public.has_permission('favorite.manage')
  and exists (select 1 from public.products p where p.id = product_id and p.status = 'PUBLISHED'));
create policy favorites_own_delete on public.favorites for delete to authenticated using (user_id = auth.uid() and public.has_permission('favorite.manage'));
create policy reviews_public_read on public.reviews for select to anon, authenticated using (status = 'APPROVED');
create policy reviews_own_read on public.reviews for select to authenticated using (user_id = auth.uid() and public.has_permission('review.create'));
create policy reviews_customer_insert on public.reviews for insert to authenticated with check (user_id = auth.uid() and public.has_permission('review.create')
  and order_item_id is not null and exists (select 1 from public.order_items oi join public.orders o on o.id = oi.order_id
    where oi.id = reviews.order_item_id and oi.product_id = reviews.product_id and o.customer_id = auth.uid() and o.status = 'DELIVERED'));

create policy conversations_member_read on public.conversations for select to authenticated using (public.chat_can_access(id));
create policy conversation_members_read on public.conversation_members for select to authenticated using (public.chat_can_access(conversation_id));
create policy messages_member_read on public.messages for select to authenticated using (public.chat_can_access(conversation_id));
create policy messages_member_insert on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and (public.chat_can_access(conversation_id, 'chat.send') or public.chat_can_access(conversation_id, 'chat.reply')));
create policy attachments_member_read on public.message_attachments for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and public.chat_can_access(m.conversation_id)));
create policy attachments_member_insert on public.message_attachments for insert to authenticated with check (
  exists (select 1 from public.messages m where m.id = message_id and m.sender_id = auth.uid()
    and public.has_permission('chat.attachment.upload') and public.chat_can_access(m.conversation_id)));
create policy message_reads_member_select on public.message_reads for select to authenticated using (user_id = auth.uid() and exists (
  select 1 from public.messages m where m.id = message_id and public.chat_can_access(m.conversation_id)));
create policy message_reads_member_insert on public.message_reads for insert to authenticated with check (user_id = auth.uid() and exists (
  select 1 from public.messages m where m.id = message_id and public.chat_can_access(m.conversation_id)));
create policy message_reads_member_update on public.message_reads for update to authenticated using (user_id = auth.uid() and exists (
  select 1 from public.messages m where m.id = message_id and public.chat_can_access(m.conversation_id))) with check (user_id = auth.uid() and exists (
  select 1 from public.messages m where m.id = message_id and public.chat_can_access(m.conversation_id)));
create policy assignments_manager_read on public.conversation_assignments for select to authenticated using (public.chat_can_access(conversation_id));
create policy internal_notes_manager_read on public.internal_notes for select to authenticated using (public.chat_can_access(conversation_id, 'chat.note.create'));
create policy internal_notes_manager_insert on public.internal_notes for insert to authenticated with check (
  author_id = auth.uid() and public.chat_can_access(conversation_id, 'chat.note.create'));

revoke all on public.categories, public.products, public.product_variants, public.product_images,
  public.inventory_stock, public.inventory_movements, public.carts, public.cart_items,
  public.customer_addresses, public.orders, public.order_items, public.order_status_history,
  public.favorites, public.reviews, public.conversations, public.conversation_members,
  public.messages, public.message_attachments, public.message_reads,
  public.conversation_assignments, public.internal_notes from anon, authenticated;

grant select (id, name, slug, is_active) on public.stores to anon, authenticated;
grant select on public.categories, public.products, public.product_variants, public.product_images to anon, authenticated;
grant select (id, product_id, rating, content, created_at) on public.reviews to anon, authenticated;
grant insert (store_id, name, slug, description, is_active) on public.categories to authenticated;
grant update (name, slug, description, is_active, updated_at) on public.categories to authenticated;
grant insert (store_id, category_id, name, slug, description, price, compare_at_price, status) on public.products to authenticated;
grant update (category_id, name, slug, description, price, compare_at_price, status, updated_at) on public.products to authenticated;
grant insert (product_id, sku, attributes, price_override, is_active) on public.product_variants to authenticated;
grant update (sku, attributes, price_override, is_active, updated_at) on public.product_variants to authenticated;
grant insert, update, delete on public.product_images to authenticated;
grant select on public.inventory_stock, public.inventory_movements to authenticated;
grant select on public.carts to authenticated;
grant insert (user_id, store_id) on public.carts to authenticated;
grant update (updated_at) on public.carts to authenticated;
grant delete on public.carts to authenticated;
grant select, insert, update, delete on public.cart_items, public.customer_addresses, public.favorites to authenticated;
grant insert (user_id, product_id, order_item_id, rating, content) on public.reviews to authenticated;
grant select, insert, update on public.message_reads to authenticated;
grant select on public.orders, public.order_items, public.order_status_history, public.conversations,
  public.conversation_members, public.messages, public.message_attachments, public.conversation_assignments,
  public.internal_notes to authenticated;
grant insert on public.messages, public.message_attachments, public.internal_notes to authenticated;

revoke all on function public.create_variant_stock() from public;
revoke all on function public.guard_product_price_and_archive() from public;
revoke all on function public.set_product_creator() from public;
revoke all on function public.guard_variant_price() from public;
revoke all on function public.touch_commerce_updated_at() from public;
revoke all on function public.guard_cart_item_change() from public;
revoke all on function public.bump_conversation_updated_at() from public;
revoke all on function public.chat_can_access(uuid, text) from public;
revoke all on function public.adjust_inventory(uuid, integer, text) from public;
revoke all on function public.add_cart_item(uuid, uuid, integer) from public;
revoke all on function public.set_customer_address_default(uuid) from public;
revoke all on function public.checkout_cart(uuid, uuid, text) from public;
revoke all on function public.update_order_status(uuid, text, text) from public;
revoke all on function public.create_customer_conversation(uuid, text) from public;
revoke all on function public.assign_conversation(uuid, uuid) from public;
revoke all on function public.set_conversation_status(uuid, text) from public;
revoke all on function public.list_store_staff(uuid) from public;
revoke all on function public.set_conversation_pinned(uuid, boolean) from public;
revoke all on function public.set_message_pinned(uuid, boolean) from public;
grant execute on function public.chat_can_access(uuid, text) to authenticated;
grant execute on function public.adjust_inventory(uuid, integer, text) to authenticated;
grant execute on function public.add_cart_item(uuid, uuid, integer) to authenticated;
grant execute on function public.set_customer_address_default(uuid) to authenticated;
grant execute on function public.checkout_cart(uuid, uuid, text) to authenticated;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;
grant execute on function public.create_customer_conversation(uuid, text) to authenticated;
grant execute on function public.assign_conversation(uuid, uuid) to authenticated;
grant execute on function public.set_conversation_status(uuid, text) to authenticated;
grant execute on function public.list_store_staff(uuid) to authenticated;
grant execute on function public.set_conversation_pinned(uuid, boolean) to authenticated;
grant execute on function public.set_message_pinned(uuid, boolean) to authenticated;

do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    for v_table in select unnest(array['messages', 'conversations', 'message_reads', 'conversation_assignments']) loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end;
$$;

commit;
