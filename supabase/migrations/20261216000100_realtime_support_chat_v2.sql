-- Migration: Realtime Customer Support Chat v2 (branch-scoped RBAC, masked customer projection, recall & audit trail)
begin;

-- ---------------------------------------------------------------------------
-- 1. Schema extensions for branches, read tracking, message recall & deduplication
-- ---------------------------------------------------------------------------
alter table public.conversations
  add column if not exists branch_id uuid references public.branches(id) on delete set null,
  add column if not exists last_message_at timestamptz not null default now(),
  add column if not exists customer_last_read_at timestamptz,
  add column if not exists staff_last_read_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'conversations_branch_store_fk'
  ) then
    alter table public.conversations
      add constraint conversations_branch_store_fk
      foreign key (branch_id, store_id) references public.branches(id, store_id) on delete set null;
  end if;
end;
$$;

create index if not exists conversations_store_branch_activity_idx
  on public.conversations (store_id, branch_id, is_pinned desc, last_message_at desc);

alter table public.messages
  add column if not exists sender_kind text not null default 'CUSTOMER'
    check (sender_kind in ('CUSTOMER', 'STAFF')),
  add column if not exists client_message_id uuid,
  add column if not exists recalled_at timestamptz,
  add column if not exists recalled_by uuid references auth.users(id) on delete set null,
  add column if not exists recalled_by_role text,
  add column if not exists recall_reason text not null default '';

create unique index if not exists messages_conv_client_msg_uidx
  on public.messages (conversation_id, client_message_id)
  where client_message_id is not null;

update public.messages m
set sender_kind = case when c.customer_id = m.sender_id then 'CUSTOMER' else 'STAFF' end
from public.conversations c
where c.id = m.conversation_id;

update public.conversations c
set last_message_at = coalesce(
  (select max(m.created_at) from public.messages m where m.conversation_id = c.id),
  c.updated_at,
  c.created_at,
  now()
);

-- Immutable recall audit archive (keeps original body & actor without deleting message row)
create table if not exists public.chat_message_recalls (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  original_sender_id uuid references auth.users(id) on delete set null,
  original_body text not null,
  recalled_by uuid references auth.users(id) on delete set null,
  recalled_by_role text not null,
  recall_reason text not null default '',
  recalled_at timestamptz not null default now()
);
create index if not exists chat_message_recalls_conv_idx
  on public.chat_message_recalls (conversation_id, recalled_at desc);

-- Customer-safe realtime projection tables (zero internal staff UUIDs, roles, or notes)
create table if not exists public.chat_customer_threads (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  branch_name text not null default '',
  status text not null check (status in ('OPEN', 'CLOSED')),
  staff_last_read_at timestamptz,
  last_message_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chat_customer_threads_customer_idx
  on public.chat_customer_threads (customer_id, last_message_at desc);

create table if not exists public.chat_customer_events (
  message_id uuid primary key references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  sender_kind text not null check (sender_kind in ('CUSTOMER', 'STAFF')),
  is_from_customer boolean not null default false,
  body text not null,
  is_recalled boolean not null default false,
  is_pinned boolean not null default false,
  client_message_id uuid,
  recalled_at timestamptz,
  created_at timestamptz not null
);
create index if not exists chat_customer_events_conv_created_idx
  on public.chat_customer_events (conversation_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 2. Branch-aware Role & Chat Access Authorization Helpers
-- ---------------------------------------------------------------------------
create or replace function public.chat_caller_role(_store_id uuid default null)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select ur.role_code
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  left join public.stores s on s.id = ur.store_id
  where ur.user_id = auth.uid()
    and ur.is_active
    and p.account_status = 'ACTIVE'
    and (ur.store_id is null or coalesce(s.is_active, false))
    and (
      _store_id is null
      or ur.store_id = _store_id
      or (ur.role_code = 'CUSTOMER' and ur.store_id is null)
    )
  limit 1;
$$;

create or replace function public.chat_role_label(_role_code text)
returns text
language sql
immutable
as $$
  select case _role_code
    when 'OWNER' then 'Chủ cửa hàng'
    when 'BRANCH_MANAGER' then 'Quản lý chi nhánh'
    when 'SALES_STAFF' then 'Nhân viên bán hàng'
    when 'CUSTOMER' then 'Khách hàng'
    else 'Thành viên'
  end;
$$;

create or replace function public.chat_is_internal_member(_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.conversations c
    join public.user_roles ur on ur.user_id = auth.uid()
      and ur.store_id = c.store_id
      and ur.is_active
    join public.profiles p on p.id = ur.user_id and p.account_status = 'ACTIVE'
    join public.stores s on s.id = c.store_id and s.is_active
    left join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where c.id = _conversation_id
      and (
        (ur.role_code = 'OWNER' and public.has_permission('chat.view.all', c.store_id))
        or (
          ur.role_code = 'BRANCH_MANAGER'
          and ur.branch_id is not null
          and coalesce(b.is_active, false)
          and c.branch_id is not null
          and c.branch_id = ur.branch_id
          and public.has_branch_permission('chat.view.all', c.store_id, c.branch_id)
        )
        or (
          ur.role_code = 'SALES_STAFF'
          and ur.branch_id is not null
          and coalesce(b.is_active, false)
          and (
            c.assigned_staff_id = auth.uid()
            or (c.branch_id is not null and c.branch_id = ur.branch_id and c.assigned_staff_id is null and c.status = 'OPEN')
          )
          and public.has_permission('chat.view.assigned', c.store_id)
        )
      )
  );
$$;

create or replace function public.chat_can_access(_conversation_id uuid, _permission text default null)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.conversations c
    join public.user_roles ur on ur.user_id = auth.uid()
      and ur.is_active
      and (ur.store_id = c.store_id or (ur.role_code = 'CUSTOMER' and ur.store_id is null))
    join public.profiles p on p.id = ur.user_id and p.account_status = 'ACTIVE'
    join public.stores s on s.id = c.store_id and s.is_active
    left join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where c.id = _conversation_id
      and (
        -- Customer can access only their own conversation; sending/recalling requires OPEN status
        (
          ur.role_code = 'CUSTOMER'
          and c.customer_id = auth.uid()
          and public.has_permission('chat.send', c.store_id)
          and (_permission is null or _permission in ('chat.send', 'chat.recall'))
          and (_permission not in ('chat.send', 'chat.recall') or c.status = 'OPEN')
        )
        -- OWNER can view and act across the entire store & all branches
        or (
          ur.role_code = 'OWNER'
          and (
            _permission is null
            or _permission in ('chat.recall', 'chat.claim')
            or public.has_permission(_permission, c.store_id)
          )
        )
        -- BRANCH_MANAGER is strictly restricted to their own active assigned branch
        or (
          ur.role_code = 'BRANCH_MANAGER'
          and ur.branch_id is not null
          and coalesce(b.is_active, false)
          and c.branch_id is not null
          and c.branch_id = ur.branch_id
          and (
            _permission is null
            or _permission in ('chat.recall', 'chat.claim')
            or public.has_branch_permission(_permission, c.store_id, c.branch_id)
          )
        )
        -- SALES_STAFF is strictly restricted to assigned conversations or open unassigned queue of their active branch
        or (
          ur.role_code = 'SALES_STAFF'
          and ur.branch_id is not null
          and coalesce(b.is_active, false)
          and (
            (
              c.assigned_staff_id = auth.uid()
              and coalesce(c.branch_id, ur.branch_id) = ur.branch_id
              and (_permission is null or _permission = 'chat.recall' or public.has_permission(_permission, c.store_id))
            )
            or (
              c.assigned_staff_id is null
              and c.branch_id = ur.branch_id
              and c.status = 'OPEN'
              and coalesce(_permission, 'chat.view.assigned') in ('chat.view.assigned', 'chat.claim')
            )
          )
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Integrity & Customer Projection Sync Triggers
-- ---------------------------------------------------------------------------
create or replace function public.guard_message_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_setting('app.chat_rpc_active', true) = 'true' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.conversation_id is distinct from old.conversation_id
       or new.sender_id is distinct from old.sender_id
       or new.sender_kind is distinct from old.sender_kind
       or new.created_at is distinct from old.created_at
       or new.body is distinct from old.body
       or new.recalled_at is distinct from old.recalled_at
       or new.recalled_by is distinct from old.recalled_by
       or new.recalled_by_role is distinct from old.recalled_by_role then
      raise exception 'Direct modification of message content or sender is not allowed' using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Only allow cascading deletes when the parent conversation itself is deleted
    if exists (select 1 from public.conversations c where c.id = old.conversation_id) then
      raise exception 'Hard deleting individual chat messages is disabled; use recall instead' using errcode = '42501';
    end if;
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_guard_mutation on public.messages;
create trigger messages_guard_mutation
  before update or delete on public.messages
  for each row execute function public.guard_message_mutation();

create or replace function public.sync_customer_thread_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_branch_name text := '';
begin
  if new.branch_id is not null then
    select coalesce(b.name, '') into v_branch_name from public.branches b where b.id = new.branch_id;
  end if;

  insert into public.chat_customer_threads (
    conversation_id, customer_id, store_id, branch_id, branch_name, status, staff_last_read_at, last_message_at, updated_at
  ) values (
    new.id, new.customer_id, new.store_id, new.branch_id, v_branch_name, new.status, new.staff_last_read_at, new.last_message_at, new.updated_at
  )
  on conflict (conversation_id) do update
    set branch_id = excluded.branch_id,
        branch_name = excluded.branch_name,
        status = excluded.status,
        staff_last_read_at = excluded.staff_last_read_at,
        last_message_at = excluded.last_message_at,
        updated_at = excluded.updated_at;

  return new;
end;
$$;

drop trigger if exists conversations_sync_customer_thread on public.conversations;
create trigger conversations_sync_customer_thread
  after insert or update on public.conversations
  for each row execute function public.sync_customer_thread_row();

create or replace function public.sync_customer_event_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv public.conversations%rowtype;
begin
  select * into v_conv from public.conversations where id = new.conversation_id;
  if v_conv.id is null then return new; end if;

  insert into public.chat_customer_events (
    message_id, conversation_id, customer_id, store_id, sender_kind, is_from_customer,
    body, is_recalled, is_pinned, client_message_id, recalled_at, created_at
  ) values (
    new.id,
    new.conversation_id,
    v_conv.customer_id,
    v_conv.store_id,
    new.sender_kind,
    (new.sender_kind = 'CUSTOMER'),
    new.body,
    (new.recalled_at is not null),
    new.is_pinned,
    case when new.sender_kind = 'CUSTOMER' then new.client_message_id else null end,
    new.recalled_at,
    new.created_at
  )
  on conflict (message_id) do update
    set body = excluded.body,
        is_recalled = excluded.is_recalled,
        is_pinned = excluded.is_pinned,
        recalled_at = excluded.recalled_at;

  return new;
end;
$$;

drop trigger if exists messages_sync_customer_event on public.messages;
create trigger messages_sync_customer_event
  after insert or update on public.messages
  for each row execute function public.sync_customer_event_row();

create or replace function public.bump_conversation_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.conversations
  set updated_at = now(),
      last_message_at = greatest(last_message_at, new.created_at)
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_bump_conversation on public.messages;
create trigger messages_bump_conversation
  after insert or update of recalled_at, is_pinned on public.messages
  for each row execute function public.bump_conversation_updated_at();

-- Backfill projection tables for existing rows
insert into public.chat_customer_threads (
  conversation_id, customer_id, store_id, branch_id, branch_name, status, staff_last_read_at, last_message_at, updated_at
)
select c.id, c.customer_id, c.store_id, c.branch_id, coalesce(b.name, ''), c.status, c.staff_last_read_at, c.last_message_at, c.updated_at
from public.conversations c
left join public.branches b on b.id = c.branch_id
on conflict (conversation_id) do update
  set branch_id = excluded.branch_id,
      branch_name = excluded.branch_name,
      status = excluded.status,
      staff_last_read_at = excluded.staff_last_read_at,
      last_message_at = excluded.last_message_at,
      updated_at = excluded.updated_at;

insert into public.chat_customer_events (
  message_id, conversation_id, customer_id, store_id, sender_kind, is_from_customer,
  body, is_recalled, is_pinned, client_message_id, recalled_at, created_at
)
select
  m.id, m.conversation_id, c.customer_id, c.store_id, m.sender_kind, (m.sender_kind = 'CUSTOMER'),
  m.body, (m.recalled_at is not null), m.is_pinned,
  case when m.sender_kind = 'CUSTOMER' then m.client_message_id else null end,
  m.recalled_at, m.created_at
from public.messages m
join public.conversations c on c.id = m.conversation_id
on conflict (message_id) do update
  set body = excluded.body,
      is_recalled = excluded.is_recalled,
      is_pinned = excluded.is_pinned,
      recalled_at = excluded.recalled_at;

-- ---------------------------------------------------------------------------
-- 4. Hardened Chat RPCs (Create, Send w/ Dedup, Claim, Assign w/ Branch, Recall, Read, List)
-- ---------------------------------------------------------------------------
create or replace function public.create_customer_conversation_v2(
  _store_id uuid,
  _initial_message text,
  _branch_id uuid default null,
  _client_message_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean_body text := trim(coalesce(_initial_message, ''));
  v_conversation_id uuid;
  v_message public.messages%rowtype;
  v_branch_name text := '';
begin
  if auth.uid() is null or not public.has_permission('chat.send', _store_id) then
    raise exception 'Insufficient permission to start support chat' using errcode = '42501';
  end if;
  if char_length(v_clean_body) not between 1 and 5000 then
    raise exception 'Tin nhắn cần từ 1 đến 5000 ký tự.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.stores s where s.id = _store_id and s.is_active) then
    raise exception 'Cửa hàng hiện chưa mở hỗ trợ.' using errcode = '22023';
  end if;
  if _branch_id is not null then
    select name into v_branch_name from public.branches
      where id = _branch_id and store_id = _store_id and is_active = true;
    if not found then
      raise exception 'Chi nhánh được chọn hiện không khả dụng.' using errcode = '22023';
    end if;
  end if;

  if _client_message_id is not null then
    select m.* into v_message
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where c.customer_id = auth.uid()
      and c.store_id = _store_id
      and m.client_message_id = _client_message_id
    limit 1;
    if v_message.id is not null then
      return jsonb_build_object(
        'conversation_id', v_message.conversation_id,
        'message', jsonb_build_object(
          'id', v_message.id,
          'conversation_id', v_message.conversation_id,
          'is_own', true,
          'sender_kind', 'CUSTOMER',
          'sender_label', 'Bạn',
          'sender_role_label', 'Khách hàng',
          'body', v_message.body,
          'is_recalled', (v_message.recalled_at is not null),
          'is_pinned', v_message.is_pinned,
          'recalled_at', v_message.recalled_at,
          'client_message_id', v_message.client_message_id,
          'created_at', v_message.created_at
        )
      );
    end if;
  end if;

  insert into public.conversations (store_id, branch_id, customer_id, customer_last_read_at, last_message_at)
  values (_store_id, _branch_id, auth.uid(), now(), now())
  returning id into v_conversation_id;

  insert into public.conversation_members (conversation_id, user_id)
  values (v_conversation_id, auth.uid())
  on conflict do nothing;

  insert into public.messages (conversation_id, sender_id, sender_kind, body, client_message_id)
  values (v_conversation_id, auth.uid(), 'CUSTOMER', v_clean_body, _client_message_id)
  returning * into v_message;

  insert into public.message_reads (message_id, user_id, read_at)
  values (v_message.id, auth.uid(), now())
  on conflict do nothing;

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (
    auth.uid(),
    _store_id,
    'chat.conversation.created',
    'conversation',
    v_conversation_id::text,
    jsonb_build_object('branch_id', _branch_id, 'branch_name', coalesce(nullif(v_branch_name, ''), 'Điều phối chung'))
  );

  return jsonb_build_object(
    'conversation_id', v_conversation_id,
    'message', jsonb_build_object(
      'id', v_message.id,
      'conversation_id', v_conversation_id,
      'is_own', true,
      'sender_kind', 'CUSTOMER',
      'sender_label', 'Bạn',
      'sender_role_label', 'Khách hàng',
      'body', v_message.body,
      'is_recalled', false,
      'is_pinned', false,
      'recalled_at', null,
      'client_message_id', v_message.client_message_id,
      'created_at', v_message.created_at
    )
  );
end;
$$;

create or replace function public.create_customer_conversation(_store_id uuid, _initial_message text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  v_result := public.create_customer_conversation_v2(_store_id, _initial_message, null, null);
  return (v_result ->> 'conversation_id')::uuid;
end;
$$;

create or replace function public.send_chat_message_v2(
  _conversation_id uuid,
  _body text,
  _client_message_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean_body text := trim(coalesce(_body, ''));
  v_conv public.conversations%rowtype;
  v_role text;
  v_sender_kind text;
  v_sender_name text := '';
  v_message public.messages%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if char_length(v_clean_body) not between 1 and 5000 then
    raise exception 'Tin nhắn cần từ 1 đến 5000 ký tự.' using errcode = '22023';
  end if;

  select * into v_conv from public.conversations where id = _conversation_id for update;
  if v_conv.id is null then
    raise exception 'Hội thoại không tồn tại.' using errcode = 'P0002';
  end if;

  v_role := public.chat_caller_role(v_conv.store_id);
  if v_role = 'CUSTOMER' then
    if not public.chat_can_access(_conversation_id, 'chat.send') then
      raise exception 'Bạn không có quyền gửi tin vào hội thoại này hoặc hội thoại đã đóng.' using errcode = '42501';
    end if;
    v_sender_kind := 'CUSTOMER';
  elsif v_role in ('OWNER', 'BRANCH_MANAGER', 'SALES_STAFF') then
    -- SALES_STAFF claiming an unassigned open conversation in their branch is checked atomically
    if v_role = 'SALES_STAFF' and v_conv.assigned_staff_id is null then
      if public.chat_can_access(_conversation_id, 'chat.claim') then
        update public.conversations
        set assigned_staff_id = auth.uid(), updated_at = now()
        where id = _conversation_id and assigned_staff_id is null;
        insert into public.conversation_assignments (conversation_id, assigned_to, assigned_by)
        values (_conversation_id, auth.uid(), auth.uid());
      end if;
    end if;
    if not public.chat_can_access(_conversation_id, 'chat.reply') then
      raise exception 'Bạn chưa được phân công hoặc không thuộc chi nhánh của hội thoại này.' using errcode = '42501';
    end if;
    v_sender_kind := 'STAFF';
  else
    raise exception 'Insufficient permission to send message' using errcode = '42501';
  end if;

  if _client_message_id is not null then
    select * into v_message from public.messages
    where conversation_id = _conversation_id and client_message_id = _client_message_id;
    if v_message.id is not null then
      select coalesce(full_name, '') into v_sender_name from public.profiles where id = v_message.sender_id;
      return jsonb_build_object(
        'id', v_message.id,
        'conversation_id', v_message.conversation_id,
        'sender_id', case when v_role = 'CUSTOMER' then null else v_message.sender_id end,
        'sender_kind', v_message.sender_kind,
        'is_own', (v_message.sender_id = auth.uid()),
        'sender_label', case
          when v_role = 'CUSTOMER' then case when v_message.sender_kind = 'CUSTOMER' then 'Bạn' else 'Hỗ trợ T-clothes' end
          else coalesce(nullif(v_sender_name, ''), public.chat_role_label(v_role))
        end,
        'sender_role_label', case
          when v_role = 'CUSTOMER' then case when v_message.sender_kind = 'CUSTOMER' then 'Khách hàng' else 'Hỗ trợ T-clothes' end
          else public.chat_role_label(v_role)
        end,
        'body', v_message.body,
        'is_pinned', v_message.is_pinned,
        'is_recalled', (v_message.recalled_at is not null),
        'recalled_at', v_message.recalled_at,
        'client_message_id', v_message.client_message_id,
        'created_at', v_message.created_at,
        'is_read_by_recipient', false
      );
    end if;
  end if;

  insert into public.conversation_members (conversation_id, user_id)
  values (_conversation_id, auth.uid())
  on conflict do nothing;

  insert into public.messages (conversation_id, sender_id, sender_kind, body, client_message_id)
  values (_conversation_id, auth.uid(), v_sender_kind, v_clean_body, _client_message_id)
  returning * into v_message;

  insert into public.message_reads (message_id, user_id, read_at)
  values (v_message.id, auth.uid(), now())
  on conflict do nothing;

  if v_sender_kind = 'CUSTOMER' then
    update public.conversations
    set customer_last_read_at = now(), last_message_at = greatest(last_message_at, v_message.created_at), updated_at = now()
    where id = _conversation_id;
  else
    insert into public.message_reads (message_id, user_id, read_at)
    select m.id, auth.uid(), now()
    from public.messages m
    where m.conversation_id = _conversation_id
      and m.sender_kind = 'CUSTOMER'
    on conflict (message_id, user_id) do update set read_at = now();

    update public.conversations
    set staff_last_read_at = now(), last_message_at = greatest(last_message_at, v_message.created_at), updated_at = now()
    where id = _conversation_id;
  end if;

  select coalesce(full_name, '') into v_sender_name from public.profiles where id = auth.uid();

  return jsonb_build_object(
    'id', v_message.id,
    'conversation_id', v_message.conversation_id,
    'sender_id', case when v_role = 'CUSTOMER' then null else v_message.sender_id end,
    'sender_kind', v_message.sender_kind,
    'is_own', true,
    'sender_label', case
      when v_role = 'CUSTOMER' then 'Bạn'
      else coalesce(nullif(v_sender_name, ''), public.chat_role_label(v_role))
    end,
    'sender_role_label', case
      when v_role = 'CUSTOMER' then 'Khách hàng'
      else public.chat_role_label(v_role)
    end,
    'body', v_message.body,
    'is_pinned', false,
    'is_recalled', false,
    'recalled_at', null,
    'client_message_id', v_message.client_message_id,
    'created_at', v_message.created_at,
    'is_read_by_recipient', false
  );
end;
$$;

create or replace function public.recall_chat_message_v2(_message_id uuid, _reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_msg public.messages%rowtype;
  v_conv public.conversations%rowtype;
  v_role text;
  v_clean_reason text := left(trim(coalesce(_reason, '')), 300);
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_msg from public.messages where id = _message_id for update;
  if v_msg.id is null then
    raise exception 'Tin nhắn không tồn tại.' using errcode = 'P0002';
  end if;

  select * into v_conv from public.conversations where id = v_msg.conversation_id for update;
  if v_conv.id is null then
    raise exception 'Hội thoại không tồn tại.' using errcode = 'P0002';
  end if;

  v_role := public.chat_caller_role(v_conv.store_id);
  if v_role = 'OWNER' then
    v_allowed := public.is_store_owner(v_conv.store_id);
  elsif v_role = 'BRANCH_MANAGER' then
    v_allowed := public.chat_can_access(v_conv.id, 'chat.recall')
      and v_conv.branch_id = public.my_branch_id();
  elsif v_role = 'SALES_STAFF' then
    v_allowed := public.chat_can_access(v_conv.id, 'chat.recall')
      and v_msg.sender_id = auth.uid()
      and v_conv.status = 'OPEN';
  elsif v_role = 'CUSTOMER' then
    v_allowed := public.chat_can_access(v_conv.id, 'chat.recall')
      and v_msg.sender_id = auth.uid()
      and v_msg.sender_kind = 'CUSTOMER'
      and v_conv.status = 'OPEN';
  end if;

  if not v_allowed then
    raise exception 'Bạn không có quyền thu hồi tin nhắn này.' using errcode = '42501';
  end if;

  if v_msg.recalled_at is not null then
    return jsonb_build_object(
      'id', v_msg.id,
      'conversation_id', v_msg.conversation_id,
      'body', v_msg.body,
      'is_recalled', true,
      'recalled_at', v_msg.recalled_at,
      'recalled_by_role', case when v_role = 'CUSTOMER' then null else v_msg.recalled_by_role end
    );
  end if;

  perform set_config('app.chat_rpc_active', 'true', true);

  insert into public.chat_message_recalls (
    message_id, conversation_id, store_id, branch_id, original_sender_id,
    original_body, recalled_by, recalled_by_role, recall_reason
  ) values (
    v_msg.id, v_conv.id, v_conv.store_id, v_conv.branch_id, v_msg.sender_id,
    v_msg.body, auth.uid(), v_role, v_clean_reason
  )
  on conflict (message_id) do nothing;

  update public.messages
  set body = 'Tin nhắn đã thu hồi',
      recalled_at = now(),
      recalled_by = auth.uid(),
      recalled_by_role = v_role,
      recall_reason = v_clean_reason,
      edited_at = now()
  where id = v_msg.id
  returning * into v_msg;

  perform set_config('app.chat_rpc_active', 'false', true);

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(),
    v_conv.store_id,
    'chat.message.recalled',
    'message',
    v_msg.id::text,
    jsonb_build_object('conversation_id', v_conv.id, 'original_sender_id', v_msg.sender_id),
    jsonb_build_object('recalled_by_role', v_role, 'reason', v_clean_reason)
  );

  return jsonb_build_object(
    'id', v_msg.id,
    'conversation_id', v_msg.conversation_id,
    'body', v_msg.body,
    'is_recalled', true,
    'recalled_at', v_msg.recalled_at,
    'recalled_by_role', case when v_role = 'CUSTOMER' then null else v_msg.recalled_by_role end
  );
end;
$$;

create or replace function public.claim_conversation_v2(_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv public.conversations%rowtype;
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into v_conv from public.conversations where id = _conversation_id for update;
  if v_conv.id is null or not public.chat_can_access(_conversation_id, 'chat.claim') then
    raise exception 'Bạn không có quyền nhận hội thoại này.' using errcode = '42501';
  end if;
  v_role := public.chat_caller_role(v_conv.store_id);
  if v_role not in ('OWNER', 'BRANCH_MANAGER', 'SALES_STAFF') then
    raise exception 'Insufficient permission' using errcode = '42501';
  end if;
  if v_conv.assigned_staff_id is not null and v_conv.assigned_staff_id <> auth.uid() and v_role = 'SALES_STAFF' then
    raise exception 'Hội thoại vừa được nhân viên khác nhận hỗ trợ.' using errcode = '23505';
  end if;

  update public.conversations
  set assigned_staff_id = auth.uid(), updated_at = now()
  where id = _conversation_id;

  insert into public.conversation_assignments (conversation_id, assigned_to, assigned_by)
  values (_conversation_id, auth.uid(), auth.uid());

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
  values (auth.uid(), v_conv.store_id, 'chat.claimed', 'conversation', _conversation_id::text, jsonb_build_object('staff_id', auth.uid()));
end;
$$;

create or replace function public.assign_conversation_v2(
  _conversation_id uuid,
  _branch_id uuid default null,
  _staff_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv public.conversations%rowtype;
  v_is_owner boolean;
  v_actor_branch uuid;
  v_target_branch uuid;
  v_staff_branch uuid;
begin
  select * into v_conv from public.conversations where id = _conversation_id for update;
  if v_conv.id is null or not public.chat_can_access(_conversation_id, 'chat.assign') then
    raise exception 'Bạn không có quyền phân công hội thoại này.' using errcode = '42501';
  end if;

  v_is_owner := public.is_store_owner(v_conv.store_id);
  v_actor_branch := public.my_branch_id();
  v_target_branch := coalesce(_branch_id, v_conv.branch_id);

  if not v_is_owner and _branch_id is not null and _branch_id <> v_actor_branch then
    raise exception 'Quản lý chi nhánh không được chuyển hội thoại sang chi nhánh khác.' using errcode = '42501';
  end if;

  if v_target_branch is not null then
    if not exists (
      select 1 from public.branches b where b.id = v_target_branch and b.store_id = v_conv.store_id and b.is_active
    ) then
      raise exception 'Chi nhánh được phân công không hợp lệ hoặc đã ngừng hoạt động.' using errcode = '22023';
    end if;
  end if;

  if _staff_id is not null then
    select ur.branch_id into v_staff_branch
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where ur.user_id = _staff_id
      and ur.store_id = v_conv.store_id
      and ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF')
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and b.is_active
      and (v_is_owner or ur.branch_id = v_actor_branch);

    if not found then
      raise exception 'Nhân sự được chọn chưa gán chi nhánh hoạt động hoặc không thuộc phạm vi quản lý.' using errcode = '22023';
    end if;

    if v_target_branch is null then
      v_target_branch := v_staff_branch;
    elsif v_target_branch <> v_staff_branch then
      if v_is_owner and _branch_id is null then
        v_target_branch := v_staff_branch;
      else
        raise exception 'Nhân sự được chọn không thuộc chi nhánh của hội thoại.' using errcode = '22023';
      end if;
    end if;
  end if;

  update public.conversations
  set branch_id = v_target_branch,
      assigned_staff_id = _staff_id,
      updated_at = now()
  where id = _conversation_id;

  insert into public.conversation_assignments (conversation_id, assigned_to, assigned_by)
  values (_conversation_id, _staff_id, auth.uid());

  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, old_value, new_value)
  values (
    auth.uid(),
    v_conv.store_id,
    'chat.assigned',
    'conversation',
    _conversation_id::text,
    jsonb_build_object('branch_id', v_conv.branch_id, 'staff_id', v_conv.assigned_staff_id),
    jsonb_build_object('branch_id', v_target_branch, 'staff_id', _staff_id)
  );
end;
$$;

create or replace function public.assign_conversation(_conversation_id uuid, _staff_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.assign_conversation_v2(_conversation_id, null, _staff_id);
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
  perform set_config('app.chat_rpc_active', 'true', true);
  update public.messages set is_pinned = _pinned, pinned_by = case when _pinned then auth.uid() else null end
    where id = _message_id;
  perform set_config('app.chat_rpc_active', 'false', true);
  insert into public.audit_logs (actor_id, store_id, action, resource_type, resource_id, new_value)
    values (auth.uid(), v_store_id, 'chat.message.pin_changed', 'message', _message_id::text,
      jsonb_build_object('is_pinned', _pinned));
end;
$$;

create or replace function public.mark_chat_conversation_read_v2(_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv public.conversations%rowtype;
  v_role text;
  v_target_kind text;
  v_marked integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into v_conv from public.conversations where id = _conversation_id;
  if v_conv.id is null or not public.chat_can_access(_conversation_id, null) then
    raise exception 'Insufficient permission' using errcode = '42501';
  end if;

  v_role := public.chat_caller_role(v_conv.store_id);
  v_target_kind := case when v_role = 'CUSTOMER' then 'STAFF' else 'CUSTOMER' end;

  insert into public.message_reads (message_id, user_id, read_at)
  select m.id, auth.uid(), now()
  from public.messages m
  where m.conversation_id = _conversation_id
    and m.sender_kind = v_target_kind
    and m.sender_id <> auth.uid()
    and not exists (
      select 1 from public.message_reads mr where mr.message_id = m.id and mr.user_id = auth.uid()
    )
  on conflict (message_id, user_id) do update set read_at = now();
  get diagnostics v_marked = row_count;

  if v_role = 'CUSTOMER' then
    update public.conversations set customer_last_read_at = now() where id = _conversation_id;
  else
    update public.conversations set staff_last_read_at = now() where id = _conversation_id;
  end if;

  return v_marked;
end;
$$;

create or replace function public.list_chat_assignable_staff(_store_id uuid, _branch_id uuid default null)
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
  if auth.uid() is null or not public.has_permission('chat.assign', _store_id) then
    raise exception 'Insufficient permission to list chat assignees' using errcode = '42501';
  end if;
  v_is_owner := public.is_store_owner(_store_id);
  v_actor_branch := public.my_branch_id();

  return query
    select ur.user_id,
      coalesce(nullif(p.full_name, ''), split_part(au.email::text, '@', 1)),
      au.email::text,
      ur.role_code,
      ur.branch_id,
      b.name
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    join auth.users au on au.id = ur.user_id
    join public.branches b on b.id = ur.branch_id and b.store_id = ur.store_id
    where ur.store_id = _store_id
      and ur.role_code in ('BRANCH_MANAGER', 'SALES_STAFF')
      and ur.is_active
      and p.account_status = 'ACTIVE'
      and b.is_active
      and (v_is_owner or ur.branch_id = v_actor_branch)
      and (_branch_id is null or ur.branch_id = _branch_id)
    order by b.sort_order asc, p.full_name asc, au.email asc;
end;
$$;

create or replace function public.list_chat_conversations_v2()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_rows jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_role := public.chat_caller_role(null);
  if v_role is null then
    return '[]'::jsonb;
  end if;

  if v_role = 'CUSTOMER' then
    select coalesce(jsonb_agg(item order by is_pinned desc, sort_at desc), '[]'::jsonb)
    into v_rows
    from (
      select
        c.id,
        c.store_id,
        c.branch_id,
        coalesce(b.name, 'Hỗ trợ chung') as branch_name,
        c.status,
        false as is_pinned,
        c.last_message_at as sort_at,
        c.last_message_at,
        c.updated_at,
        c.created_at,
        c.staff_last_read_at,
        (
          select count(*)::integer
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_kind = 'STAFF'
            and not exists (
              select 1 from public.message_reads mr where mr.message_id = m.id and mr.user_id = auth.uid()
            )
        ) as unread_count,
        (
          select jsonb_build_object(
            'id', lm.id,
            'body', lm.body,
            'is_recalled', (lm.recalled_at is not null),
            'is_own', (lm.sender_kind = 'CUSTOMER'),
            'sender_kind', lm.sender_kind,
            'sender_label', case when lm.sender_kind = 'CUSTOMER' then 'Bạn' else 'Hỗ trợ T-clothes' end,
            'created_at', lm.created_at
          )
          from public.messages lm
          where lm.conversation_id = c.id
          order by lm.created_at desc
          limit 1
        ) as latest_message
      from public.conversations c
      left join public.branches b on b.id = c.branch_id
      where c.customer_id = auth.uid()
        and public.has_permission('chat.send', c.store_id)
    ) item;
    return v_rows;
  end if;

  select coalesce(jsonb_agg(item order by is_pinned desc, sort_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      c.id,
      c.store_id,
      c.branch_id,
      coalesce(b.name, 'Chưa phân chi nhánh') as branch_name,
      c.customer_id,
      coalesce(nullif(cp.full_name, ''), split_part(cau.email::text, '@', 1), 'Khách hàng') as customer_name,
      coalesce(cau.email::text, '') as customer_email,
      c.assigned_staff_id,
      case
        when c.assigned_staff_id is not null
        then coalesce(nullif(sp.full_name, ''), split_part(sau.email::text, '@', 1), '')
        else ''
      end as assigned_staff_name,
      case
        when c.assigned_staff_id is not null then public.chat_role_label(sur.role_code)
        else ''
      end as assigned_staff_role,
      c.status,
      c.is_pinned,
      c.last_message_at as sort_at,
      c.last_message_at,
      c.updated_at,
      c.created_at,
      c.customer_last_read_at,
      c.staff_last_read_at,
      (
        select count(*)::integer
        from public.messages m
        where m.conversation_id = c.id
          and m.sender_kind = 'CUSTOMER'
          and not exists (
            select 1 from public.message_reads mr where mr.message_id = m.id and mr.user_id = auth.uid()
          )
      ) as unread_count,
      (
        select jsonb_build_object(
          'id', lm.id,
          'body', lm.body,
          'is_recalled', (lm.recalled_at is not null),
          'is_own', (lm.sender_id = auth.uid()),
          'sender_kind', lm.sender_kind,
          'sender_label', case
            when lm.sender_kind = 'CUSTOMER' then coalesce(nullif(cp.full_name, ''), 'Khách hàng')
            else coalesce(nullif(lmp.full_name, ''), public.chat_role_label(lmr.role_code))
          end,
          'created_at', lm.created_at
        )
        from public.messages lm
        left join public.profiles lmp on lmp.id = lm.sender_id
        left join public.user_roles lmr on lmr.user_id = lm.sender_id
        where lm.conversation_id = c.id
        order by lm.created_at desc
        limit 1
      ) as latest_message
    from public.conversations c
    left join public.branches b on b.id = c.branch_id
    left join public.profiles cp on cp.id = c.customer_id
    left join auth.users cau on cau.id = c.customer_id
    left join public.profiles sp on sp.id = c.assigned_staff_id
    left join auth.users sau on sau.id = c.assigned_staff_id
    left join public.user_roles sur on sur.user_id = c.assigned_staff_id
    where public.chat_can_access(c.id, null)
  ) item;

  return v_rows;
end;
$$;

create or replace function public.list_chat_messages_v2(_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_conv public.conversations%rowtype;
  v_role text;
  v_rows jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into v_conv from public.conversations where id = _conversation_id;
  if v_conv.id is null or not public.chat_can_access(_conversation_id, null) then
    raise exception 'Bạn không có quyền xem tin nhắn của hội thoại này.' using errcode = '42501';
  end if;

  v_role := public.chat_caller_role(v_conv.store_id);

  if v_role = 'CUSTOMER' then
    select coalesce(jsonb_agg(item order by created_at asc), '[]'::jsonb)
    into v_rows
    from (
      select
        m.id,
        m.conversation_id,
        m.sender_kind,
        (m.sender_kind = 'CUSTOMER') as is_own,
        case when m.sender_kind = 'CUSTOMER' then 'Bạn' else 'Hỗ trợ T-clothes' end as sender_label,
        case when m.sender_kind = 'CUSTOMER' then 'Khách hàng' else 'Hỗ trợ T-clothes' end as sender_role_label,
        m.body,
        m.is_pinned,
        (m.recalled_at is not null) as is_recalled,
        m.recalled_at,
        case when m.sender_kind = 'CUSTOMER' then m.client_message_id else null end as client_message_id,
        m.created_at,
        case
          when m.sender_kind = 'CUSTOMER'
          then (v_conv.staff_last_read_at is not null and m.created_at <= v_conv.staff_last_read_at)
          else exists (select 1 from public.message_reads mr where mr.message_id = m.id and mr.user_id = auth.uid())
        end as is_read_by_recipient
      from public.messages m
      where m.conversation_id = _conversation_id
    ) item;
    return v_rows;
  end if;

  select coalesce(jsonb_agg(item order by created_at asc), '[]'::jsonb)
  into v_rows
  from (
    select
      m.id,
      m.conversation_id,
      m.sender_id,
      m.sender_kind,
      (m.sender_id = auth.uid()) as is_own,
      coalesce(nullif(sp.full_name, ''), split_part(sau.email::text, '@', 1), public.chat_role_label(sr.role_code)) as sender_label,
      public.chat_role_label(coalesce(sr.role_code, case when m.sender_kind = 'CUSTOMER' then 'CUSTOMER' else 'SALES_STAFF' end)) as sender_role_label,
      coalesce(sb.name, '') as sender_branch_name,
      m.body,
      m.is_pinned,
      (m.recalled_at is not null) as is_recalled,
      m.recalled_at,
      m.recalled_by,
      m.recalled_by_role,
      case when m.recalled_by is not null then coalesce(nullif(rp.full_name, ''), public.chat_role_label(m.recalled_by_role)) else '' end as recalled_by_name,
      m.client_message_id,
      m.created_at,
      case
        when m.sender_kind = 'STAFF'
        then (
          (v_conv.customer_last_read_at is not null and m.created_at <= v_conv.customer_last_read_at)
          or exists (
            select 1 from public.message_reads mr
            where mr.message_id = m.id and mr.user_id = v_conv.customer_id
          )
        )
        else (
          (v_conv.staff_last_read_at is not null and m.created_at <= v_conv.staff_last_read_at)
          or exists (
            select 1 from public.message_reads mr
            where mr.message_id = m.id and mr.user_id <> v_conv.customer_id
          )
        )
      end as is_read_by_recipient
    from public.messages m
    left join public.profiles sp on sp.id = m.sender_id
    left join auth.users sau on sau.id = m.sender_id
    left join public.user_roles sr on sr.user_id = m.sender_id
    left join public.branches sb on sb.id = sr.branch_id
    left join public.profiles rp on rp.id = m.recalled_by
    where m.conversation_id = _conversation_id
  ) item;

  return v_rows;
end;
$$;

create or replace function public.list_chat_internal_notes_v2(_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  if auth.uid() is null or not public.chat_can_access(_conversation_id, 'chat.note.create') then
    raise exception 'Insufficient permission to view internal notes' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(item order by created_at asc), '[]'::jsonb)
  into v_rows
  from (
    select
      n.id,
      n.author_id,
      coalesce(nullif(p.full_name, ''), public.chat_role_label(ur.role_code)) as author_name,
      public.chat_role_label(ur.role_code) as author_role_label,
      n.body,
      n.created_at
    from public.internal_notes n
    left join public.profiles p on p.id = n.author_id
    left join public.user_roles ur on ur.user_id = n.author_id
    where n.conversation_id = _conversation_id
  ) item;
  return v_rows;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Tighten RLS, Grants, Service-Role Access & Realtime Publication
-- ---------------------------------------------------------------------------
drop policy if exists conversations_member_read on public.conversations;
create policy conversations_member_read on public.conversations
  for select to authenticated
  using (public.chat_is_internal_member(id));

drop policy if exists conversation_members_read on public.conversation_members;
create policy conversation_members_read on public.conversation_members
  for select to authenticated
  using (public.chat_is_internal_member(conversation_id));

drop policy if exists messages_member_read on public.messages;
create policy messages_member_read on public.messages
  for select to authenticated
  using (public.chat_is_internal_member(conversation_id));

-- Force message writes through send_chat_message_v2 / create_customer_conversation_v2
drop policy if exists messages_member_insert on public.messages;
revoke insert, update, delete on public.messages from authenticated;
revoke insert, update, delete on public.conversations from authenticated;

drop policy if exists assignments_manager_read on public.conversation_assignments;
create policy assignments_manager_read on public.conversation_assignments
  for select to authenticated
  using (public.chat_is_internal_member(conversation_id));

drop policy if exists message_reads_member_select on public.message_reads;
create policy message_reads_member_select on public.message_reads
  for select to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_id and public.chat_is_internal_member(m.conversation_id)
    )
  );

alter table public.chat_message_recalls enable row level security;
drop policy if exists chat_recalls_manager_owner_read on public.chat_message_recalls;
create policy chat_recalls_manager_owner_read on public.chat_message_recalls
  for select to authenticated
  using (
    public.is_store_owner(store_id)
    or (branch_id is not null and public.has_branch_permission('chat.assign', store_id, branch_id))
  );

alter table public.chat_customer_threads enable row level security;
drop policy if exists chat_customer_threads_own_read on public.chat_customer_threads;
create policy chat_customer_threads_own_read on public.chat_customer_threads
  for select to authenticated
  using (customer_id = auth.uid() and public.has_permission('chat.send', store_id));

alter table public.chat_customer_events enable row level security;
drop policy if exists chat_customer_events_own_read on public.chat_customer_events;
create policy chat_customer_events_own_read on public.chat_customer_events
  for select to authenticated
  using (customer_id = auth.uid() and public.has_permission('chat.send', store_id));

revoke all on public.chat_message_recalls, public.chat_customer_threads, public.chat_customer_events from anon, authenticated;
grant select on public.chat_message_recalls, public.chat_customer_threads, public.chat_customer_events to authenticated;
grant select, insert, update, delete on public.chat_message_recalls, public.chat_customer_threads, public.chat_customer_events to service_role;

revoke all on function public.chat_caller_role(uuid) from public;
revoke all on function public.chat_role_label(text) from public;
revoke all on function public.chat_is_internal_member(uuid) from public;
revoke all on function public.guard_message_mutation() from public;
revoke all on function public.sync_customer_thread_row() from public;
revoke all on function public.sync_customer_event_row() from public;
revoke all on function public.create_customer_conversation_v2(uuid, text, uuid, uuid) from public;
revoke all on function public.send_chat_message_v2(uuid, text, uuid) from public;
revoke all on function public.recall_chat_message_v2(uuid, text) from public;
revoke all on function public.claim_conversation_v2(uuid) from public;
revoke all on function public.assign_conversation_v2(uuid, uuid, uuid) from public;
revoke all on function public.mark_chat_conversation_read_v2(uuid) from public;
revoke all on function public.list_chat_assignable_staff(uuid, uuid) from public;
revoke all on function public.list_chat_conversations_v2() from public;
revoke all on function public.list_chat_messages_v2(uuid) from public;
revoke all on function public.list_chat_internal_notes_v2(uuid) from public;

grant execute on function public.chat_caller_role(uuid) to authenticated;
grant execute on function public.chat_role_label(text) to authenticated;
grant execute on function public.chat_is_internal_member(uuid) to authenticated;
grant execute on function public.create_customer_conversation_v2(uuid, text, uuid, uuid) to authenticated;
grant execute on function public.send_chat_message_v2(uuid, text, uuid) to authenticated;
grant execute on function public.recall_chat_message_v2(uuid, text) to authenticated;
grant execute on function public.claim_conversation_v2(uuid) to authenticated;
grant execute on function public.assign_conversation_v2(uuid, uuid, uuid) to authenticated;
grant execute on function public.mark_chat_conversation_read_v2(uuid) to authenticated;
grant execute on function public.list_chat_assignable_staff(uuid, uuid) to authenticated;
grant execute on function public.list_chat_conversations_v2() to authenticated;
grant execute on function public.list_chat_messages_v2(uuid) to authenticated;
grant execute on function public.list_chat_internal_notes_v2(uuid) to authenticated;

-- Ensure full row columns are published on updates (recalls, status changes, read timestamps)
alter table public.conversations replica identity full;
alter table public.messages replica identity full;
alter table public.message_reads replica identity full;
alter table public.chat_customer_threads replica identity full;
alter table public.chat_customer_events replica identity full;

do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    for v_table in select unnest(array[
      'messages',
      'conversations',
      'message_reads',
      'conversation_assignments',
      'chat_customer_threads',
      'chat_customer_events'
    ]) loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end;
$$;

commit;
