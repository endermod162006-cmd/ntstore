-- Add username support for login and staff administration without exposing emails publicly.
begin;

alter table public.profiles
  add column if not exists username text;

alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles
  add constraint profiles_username_format check (
    username is null or (username ~ '^[a-z0-9][a-z0-9._-]{2,49}$' and username !~ '^[0-9]+$')
  );

create unique index if not exists profiles_username_unique_idx
  on public.profiles (lower(username))
  where username is not null;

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
  group by p.id, p.full_name, p.username, p.phone, p.account_status, ur.role_code, ur.store_id;
$$;

drop function if exists public.list_store_staff_admin(uuid);
create function public.list_store_staff_admin(_store_id uuid)
returns table(
  staff_id uuid,
  full_name text,
  username text,
  phone text,
  email text,
  is_active boolean,
  account_status text,
  joined_at timestamptz
)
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
    select ur.user_id, coalesce(p.full_name, ''), coalesce(p.username, ''), coalesce(p.phone, ''), au.email::text,
      ur.is_active, p.account_status, ur.created_at
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join auth.users au on au.id = ur.user_id
    where ur.store_id = _store_id and ur.role_code = 'STAFF'
    order by ur.is_active desc, p.full_name, au.email;
end;
$$;

revoke all on function public.get_my_access_context() from public;
grant execute on function public.get_my_access_context() to authenticated;
revoke all on function public.list_store_staff_admin(uuid) from public;
grant execute on function public.list_store_staff_admin(uuid) to authenticated;

commit;
