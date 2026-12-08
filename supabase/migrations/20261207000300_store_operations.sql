-- Owner operations: limited staff lifecycle, public contact settings, audit and revenue summary.
begin;

create table if not exists public.store_settings (
  store_id uuid primary key references public.stores(id) on delete cascade,
  contact_email text not null default '' check (char_length(contact_email) <= 254),
  contact_phone text not null default '' check (char_length(contact_phone) <= 30),
  address_line text not null default '' check (char_length(address_line) <= 300),
  announcement text not null default '' check (char_length(announcement) <= 500),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  image_url text not null check (char_length(trim(image_url)) between 8 and 2000 and image_url ~* '^https://'),
  image_alt text not null default '' check (char_length(image_alt) <= 200),
  target_url text not null default '/' check (char_length(target_url) <= 1000 and
    (target_url = '/' or (left(target_url, 1) = '/' and left(target_url, 2) <> '//') or target_url ~* '^https://[a-z0-9.-]+([:/?#]|$)')),
  sort_order integer not null default 0 check (sort_order between 0 and 10000),
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or starts_at < ends_at)
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  discount_type text not null check (discount_type in ('PERCENT', 'FIXED')),
  discount_value numeric(12,2) not null check (discount_value > 0 and (discount_type <> 'PERCENT' or discount_value <= 100)),
  minimum_subtotal numeric(12,2) not null default 0 check (minimum_subtotal >= 0),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, code),
  check (starts_at < ends_at)
);

create table if not exists public.promotion_redemptions (
  promotion_id uuid not null references public.promotions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  order_id uuid not null unique references public.orders(id) on delete restrict,
  discount_amount numeric(12,2) not null check (discount_amount > 0),
  redeemed_at timestamptz not null default now(),
  primary key (promotion_id, user_id)
);

alter table public.orders add column if not exists discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0);
alter table public.orders add column if not exists promotion_id uuid references public.promotions(id) on delete set null;

alter table public.banners enable row level security;
alter table public.promotions enable row level security;
alter table public.promotion_redemptions enable row level security;
revoke all on public.banners, public.promotions, public.promotion_redemptions from anon, authenticated;
grant select on public.banners, public.promotions to anon, authenticated;
grant insert (store_id, title, image_url, image_alt, target_url, sort_order, is_active, starts_at, ends_at),
  update (title, image_url, image_alt, target_url, sort_order, is_active, starts_at, ends_at, updated_at),
  delete on public.banners to authenticated;
grant insert (store_id, name, code, discount_type, discount_value, minimum_subtotal, max_redemptions, starts_at, ends_at, is_active),
  update (name, code, discount_type, discount_value, minimum_subtotal, max_redemptions, starts_at, ends_at, is_active, updated_at),
  delete on public.promotions to authenticated;
grant select on public.promotion_redemptions to authenticated;

create policy banners_public_read on public.banners for select to anon, authenticated using (
  is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
  and exists (select 1 from public.stores s where s.id = store_id and s.is_active)
);
create policy banners_owner_manage on public.banners for all to authenticated
  using (public.has_permission('banner.manage', store_id))
  with check (public.has_permission('banner.manage', store_id));
create policy promotions_public_read on public.promotions for select to anon, authenticated using (
  is_active and starts_at <= now() and ends_at > now()
  and exists (select 1 from public.stores s where s.id = store_id and s.is_active)
);
create policy promotions_owner_manage on public.promotions for all to authenticated
  using (public.has_permission('promotion.manage', store_id))
  with check (public.has_permission('promotion.manage', store_id));
create policy promotion_redemptions_customer_read on public.promotion_redemptions for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.promotions p
    where p.id = promotion_id and public.has_permission('promotion.manage', p.store_id)));

alter table public.store_settings enable row level security;
revoke all on public.store_settings from anon, authenticated;
grant select on public.store_settings to anon, authenticated;
create policy store_settings_public_read on public.store_settings
  for select to anon, authenticated
  using (exists (select 1 from public.stores s where s.id = store_id and s.is_active));

create or replace function public.list_store_staff_admin(_store_id uuid)
returns table(staff_id uuid, full_name text, phone text, email text, is_active boolean, account_status text, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_permission('staff.manage', _store_id) then
    raise exception 'Insufficient permission to manage staff' using errcode = '42501';
  end if;
  return query
    select ur.user_id, coalesce(p.full_name, ''), coalesce(p.phone, ''), au.email::text,
      ur.is_active, p.account_status, ur.created_at
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join auth.users au on au.id = ur.user_id
    where ur.store_id = _store_id and ur.role_code = 'STAFF'
    order by ur.is_active desc, p.full_name, au.email;
end;
$$;

create or replace function public.update_store_staff_profile(_staff_id uuid, _full_name text, _phone text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_old_name text;
  v_old_phone text;
begin
  select ur.store_id into v_store_id from public.user_roles ur
    where ur.user_id = _staff_id and ur.role_code = 'STAFF' and ur.is_active for update;
  if v_store_id is null or not public.has_permission('staff.update', v_store_id) then
    raise exception 'Insufficient permission to update staff' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(_full_name, ''))) not between 2 and 120
     or char_length(coalesce(_phone, '')) > 30 then
    raise exception 'Invalid staff profile' using errcode = '22023';
  end if;
  select full_name, coalesce(phone, '') into v_old_name, v_old_phone from public.profiles where id = _staff_id for update;
  update public.profiles set full_name = trim(_full_name), phone = nullif(trim(_phone), ''), updated_at = now()
    where id = _staff_id;
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
    values (auth.uid(), v_store_id, 'staff.profile.updated', 'user', _staff_id::text,
      jsonb_build_object('full_name', v_old_name, 'phone', v_old_phone),
      jsonb_build_object('full_name', trim(_full_name), 'phone', trim(_phone)));
end;
$$;

create or replace function public.set_store_staff_active(_staff_id uuid, _active boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_old_active boolean;
begin
  select ur.store_id, ur.is_active into v_store_id, v_old_active from public.user_roles ur
    where ur.user_id = _staff_id and ur.role_code = 'STAFF' for update;
  if v_store_id is null then raise exception 'Staff account not found' using errcode = 'P0002'; end if;
  if (_active and not public.has_permission('staff.update', v_store_id))
     or (not _active and not public.has_permission('staff.disable', v_store_id)) then
    raise exception 'Insufficient permission to change staff status' using errcode = '42501';
  end if;
  update public.user_roles set is_active = _active, updated_at = now() where user_id = _staff_id;
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
    values (auth.uid(), v_store_id, case when _active then 'staff.enabled' else 'staff.disabled' end,
      'user', _staff_id::text, jsonb_build_object('is_active', v_old_active), jsonb_build_object('is_active', _active));
end;
$$;

create or replace function public.update_store_settings(
  _store_id uuid, _contact_email text, _contact_phone text, _address_line text, _announcement text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old public.store_settings%rowtype;
begin
  if auth.uid() is null or not public.has_permission('store.settings.manage', _store_id) then
    raise exception 'Insufficient permission to update store settings' using errcode = '42501';
  end if;
  if char_length(coalesce(_contact_email, '')) > 254 or char_length(coalesce(_contact_phone, '')) > 30
     or char_length(coalesce(_address_line, '')) > 300 or char_length(coalesce(_announcement, '')) > 500 then
    raise exception 'Store settings are too long' using errcode = '22023';
  end if;
  select * into v_old from public.store_settings where store_id = _store_id for update;
  insert into public.store_settings(store_id, contact_email, contact_phone, address_line, announcement, updated_by)
    values (_store_id, trim(coalesce(_contact_email, '')), trim(coalesce(_contact_phone, '')),
      trim(coalesce(_address_line, '')), trim(coalesce(_announcement, '')), auth.uid())
    on conflict (store_id) do update set contact_email = excluded.contact_email,
      contact_phone = excluded.contact_phone, address_line = excluded.address_line,
      announcement = excluded.announcement, updated_by = auth.uid(), updated_at = now();
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
    values (auth.uid(), _store_id, 'store.settings.updated', 'store_settings', _store_id::text,
      case when v_old.store_id is null then null else jsonb_build_object('contact_email', v_old.contact_email,
        'contact_phone', v_old.contact_phone, 'address_line', v_old.address_line, 'announcement', v_old.announcement) end,
      jsonb_build_object('contact_email', trim(coalesce(_contact_email, '')), 'contact_phone', trim(coalesce(_contact_phone, '')),
        'address_line', trim(coalesce(_address_line, '')), 'announcement', trim(coalesce(_announcement, ''))));
end;
$$;

create or replace function public.get_store_revenue_report(_store_id uuid, _from timestamptz, _to timestamptz)
returns table(report_day date, orders_count bigint, gross_revenue numeric)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_permission('report.revenue.view', _store_id) then
    raise exception 'Insufficient permission to view revenue report' using errcode = '42501';
  end if;
  if _from is null or _to is null or _from >= _to or _to - _from > interval '366 days' then
    raise exception 'Invalid report period' using errcode = '22023';
  end if;
  return query
    select (h.created_at at time zone 'Asia/Ho_Chi_Minh')::date,
      count(*)::bigint, coalesce(sum(o.total), 0)::numeric
    from public.orders o
    join public.order_status_history h on h.order_id = o.id and h.new_status = 'DELIVERED'
    where o.store_id = _store_id and h.created_at >= _from and h.created_at < _to
      and o.status = 'DELIVERED'
    group by (h.created_at at time zone 'Asia/Ho_Chi_Minh')::date
    order by 1 desc;
end;
$$;

create or replace function public.checkout_cart(
  _cart_id uuid, _address_id uuid, _customer_note text, _promotion_code text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_promotion public.promotions%rowtype;
  v_redemption_count integer;
  v_discount numeric(12,2);
begin
  v_order_id := public.checkout_cart(_cart_id, _address_id, _customer_note);
  if nullif(trim(coalesce(_promotion_code, '')), '') is null then return v_order_id; end if;

  select * into v_order from public.orders where id = v_order_id for update;
  select * into v_promotion from public.promotions p
    where p.store_id = v_order.store_id and p.code = upper(trim(_promotion_code)) for update;
  if v_promotion.id is null or not v_promotion.is_active
     or now() < v_promotion.starts_at or now() >= v_promotion.ends_at
     or v_order.subtotal < v_promotion.minimum_subtotal then
    raise exception 'Promotion is invalid or unavailable' using errcode = '22023';
  end if;
  if exists (select 1 from public.promotion_redemptions r
    where r.promotion_id = v_promotion.id and r.user_id = v_order.customer_id) then
    raise exception 'Promotion has already been used by this customer' using errcode = '23505';
  end if;
  select count(*) into v_redemption_count from public.promotion_redemptions where promotion_id = v_promotion.id;
  if v_promotion.max_redemptions is not null and v_redemption_count >= v_promotion.max_redemptions then
    raise exception 'Promotion redemption limit reached' using errcode = '23514';
  end if;
  v_discount := case when v_promotion.discount_type = 'PERCENT'
    then round(v_order.subtotal * v_promotion.discount_value / 100, 2)
    else least(v_order.subtotal, v_promotion.discount_value) end;
  if v_discount <= 0 then raise exception 'Promotion discount is zero' using errcode = '22023'; end if;
  update public.orders set promotion_id = v_promotion.id, discount_amount = v_discount,
    total = greatest(0, subtotal + shipping_fee - v_discount) where id = v_order_id;
  insert into public.promotion_redemptions(promotion_id, user_id, order_id, discount_amount)
    values (v_promotion.id, v_order.customer_id, v_order_id, v_discount);
  insert into public.audit_logs(actor_id, store_id, action, resource_type, resource_id, new_value)
    values (auth.uid(), v_order.store_id, 'promotion.redeemed', 'promotion', v_promotion.id::text,
      jsonb_build_object('order_id', v_order_id, 'discount_amount', v_discount));
  return v_order_id;
end;
$$;

revoke all on function public.list_store_staff_admin(uuid) from public;
revoke all on function public.update_store_staff_profile(uuid, text, text) from public;
revoke all on function public.set_store_staff_active(uuid, boolean) from public;
revoke all on function public.update_store_settings(uuid, text, text, text, text) from public;
revoke all on function public.get_store_revenue_report(uuid, timestamptz, timestamptz) from public;
revoke all on function public.checkout_cart(uuid, uuid, text, text) from public;
grant execute on function public.list_store_staff_admin(uuid) to authenticated;
grant execute on function public.update_store_staff_profile(uuid, text, text) to authenticated;
grant execute on function public.set_store_staff_active(uuid, boolean) to authenticated;
grant execute on function public.update_store_settings(uuid, text, text, text, text) to authenticated;
grant execute on function public.get_store_revenue_report(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.checkout_cart(uuid, uuid, text, text) to authenticated;

commit;
