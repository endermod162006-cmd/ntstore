-- Fixed 3-level category taxonomy (4 roots -> 23 groups -> 105 fixed product types)
begin;

alter table public.categories
  add column if not exists parent_id uuid,
  add column if not exists level smallint not null default 1,
  add column if not exists sort_order integer not null default 0,
  add column if not exists is_fixed boolean not null default false;

alter table public.categories drop constraint if exists categories_level_check;
alter table public.categories add constraint categories_level_check check (level between 1 and 3);

alter table public.categories drop constraint if exists categories_sort_order_check;
alter table public.categories add constraint categories_sort_order_check check (sort_order >= 0);

alter table public.categories drop constraint if exists categories_parent_level_check;
alter table public.categories add constraint categories_parent_level_check check (
  (level = 1 and parent_id is null) or (level in (2, 3) and parent_id is not null)
);

alter table public.categories drop constraint if exists categories_parent_store_fk;
alter table public.categories add constraint categories_parent_store_fk
  foreign key (parent_id, store_id) references public.categories(id, store_id) on delete restrict;

create index if not exists categories_store_parent_sort_idx
  on public.categories (store_id, parent_id, sort_order, name);

create or replace function public.validate_category_hierarchy()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_parent_level smallint;
  v_parent_store_id uuid;
begin
  if new.level = 1 then
    if new.parent_id is not null then
      raise exception 'Root category cannot have a parent_id' using errcode = '23514';
    end if;
    return new;
  end if;

  select c.level, c.store_id into v_parent_level, v_parent_store_id
  from public.categories c
  where c.id = new.parent_id;

  if v_parent_level is null then
    raise exception 'Parent category does not exist' using errcode = '23503';
  end if;
  if v_parent_store_id <> new.store_id or v_parent_level <> new.level - 1 then
    raise exception 'Invalid parent category level or store scope' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists categories_validate_hierarchy on public.categories;
create trigger categories_validate_hierarchy
before insert or update on public.categories
for each row execute function public.validate_category_hierarchy();

create or replace function public.guard_fixed_categories()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_setting('tclothes.seeding_categories', true) = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.is_fixed then
      raise exception 'Fixed categories cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.is_fixed and (
      new.store_id is distinct from old.store_id
      or new.parent_id is distinct from old.parent_id
      or new.name is distinct from old.name
      or new.slug is distinct from old.slug
      or new.level is distinct from old.level
      or new.sort_order is distinct from old.sort_order
      or new.is_active is distinct from old.is_active
      or new.is_fixed is distinct from old.is_fixed
    ) then
      raise exception 'Fixed category structure cannot be modified' using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if exists (select 1 from public.categories c where c.store_id = new.store_id and c.is_fixed) then
      raise exception 'Categories are fixed; new unapproved categories cannot be added' using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists categories_guard_fixed on public.categories;
create trigger categories_guard_fixed
before insert or update or delete on public.categories
for each row execute function public.guard_fixed_categories();

create or replace function public.seed_fixed_categories(_store_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform set_config('tclothes.seeding_categories', 'on', true);

  -- Level 1: 4 root categories
  insert into public.categories (store_id, parent_id, name, slug, description, level, sort_order, is_active, is_fixed)
  select _store_id, null, v.name, v.slug, v.description, 1, v.sort_order, true, true
  from (values
    ('women', 'Thời trang nữ', 'Đầm, áo, quần và những lựa chọn dễ phối', 1),
    ('men', 'Thời trang nam', 'Tối giản, thoải mái cho mọi ngày', 2),
    ('kids', 'Thời trang trẻ em', 'Thoải mái để bé tự do khám phá', 3),
    ('baby', 'Thời trang em bé', 'Mềm mại và dịu nhẹ cho những ngày đầu đời', 4)
  ) as v(slug, name, description, sort_order)
  on conflict (store_id, slug) do update set
    parent_id = null,
    name = excluded.name,
    description = excluded.description,
    level = 1,
    sort_order = excluded.sort_order,
    is_active = true,
    is_fixed = true,
    updated_at = now();

  -- Level 2: 23 category groups
  insert into public.categories (store_id, parent_id, name, slug, description, level, sort_order, is_active, is_fixed)
  select _store_id, p.id, v.name, v.slug, '', 2, v.sort_order, true, true
  from (values
    ('women-ao-nu', 'women', 'Áo nữ', 1),
    ('women-quan-nu', 'women', 'Quần nữ', 2),
    ('women-vay-va-dam', 'women', 'Váy và đầm', 3),
    ('women-chan-vay', 'women', 'Chân váy', 4),
    ('women-ao-khoac', 'women', 'Áo khoác', 5),
    ('women-giay-dep', 'women', 'Giày dép', 6),
    ('women-tui-xach', 'women', 'Túi xách', 7),
    ('women-phu-kien', 'women', 'Phụ kiện', 8),
    ('men-ao-nam', 'men', 'Áo nam', 1),
    ('men-quan-nam', 'men', 'Quần nam', 2),
    ('men-ao-khoac', 'men', 'Áo khoác', 3),
    ('men-vest-va-suit', 'men', 'Vest và suit', 4),
    ('men-giay-dep', 'men', 'Giày dép', 5),
    ('men-tui-va-balo', 'men', 'Túi và balo', 6),
    ('men-phu-kien', 'men', 'Phụ kiện', 7),
    ('kids-be-trai', 'kids', 'Bé trai', 1),
    ('kids-be-gai', 'kids', 'Bé gái', 2),
    ('kids-ao-khoac', 'kids', 'Áo khoác', 3),
    ('baby-do-so-sinh', 'baby', 'Đồ sơ sinh', 1),
    ('baby-bodysuit', 'baby', 'Bodysuit', 2),
    ('baby-romper-jumpsuit', 'baby', 'Romper & Jumpsuit', 3),
    ('baby-ao-em-be', 'baby', 'Áo em bé', 4),
    ('baby-quan-em-be', 'baby', 'Quần em bé', 5)
  ) as v(slug, parent_slug, name, sort_order)
  join public.categories p on p.store_id = _store_id and p.slug = v.parent_slug
  on conflict (store_id, slug) do update set
    parent_id = excluded.parent_id,
    name = excluded.name,
    level = 2,
    sort_order = excluded.sort_order,
    is_active = true,
    is_fixed = true,
    updated_at = now();

  -- Level 3: 105 fixed product types
  insert into public.categories (store_id, parent_id, name, slug, description, level, sort_order, is_active, is_fixed)
  select _store_id, p.id, v.name, v.slug, '', 3, v.sort_order, true, true
  from (values
    ('women-ao-nu-ao-thun', 'women-ao-nu', 'Áo thun', 1),
    ('women-ao-nu-ao-so-mi', 'women-ao-nu', 'Áo sơ mi', 2),
    ('women-ao-nu-ao-polo', 'women-ao-nu', 'Áo polo', 3),
    ('women-ao-nu-ao-croptop', 'women-ao-nu', 'Áo croptop', 4),
    ('women-ao-nu-ao-hai-day', 'women-ao-nu', 'Áo hai dây', 5),
    ('women-ao-nu-ao-ba-lo', 'women-ao-nu', 'Áo ba lỗ', 6),
    ('women-quan-nu-quan-jeans', 'women-quan-nu', 'Quần jeans', 1),
    ('women-quan-nu-quan-tay', 'women-quan-nu', 'Quần tây', 2),
    ('women-quan-nu-quan-short', 'women-quan-nu', 'Quần short', 3),
    ('women-quan-nu-quan-legging', 'women-quan-nu', 'Quần legging', 4),
    ('women-quan-nu-quan-ong-rong', 'women-quan-nu', 'Quần ống rộng', 5),
    ('women-quan-nu-quan-jogger', 'women-quan-nu', 'Quần jogger', 6),
    ('women-vay-va-dam-dam-dai', 'women-vay-va-dam', 'Đầm dài', 1),
    ('women-vay-va-dam-dam-ngan', 'women-vay-va-dam', 'Đầm ngắn', 2),
    ('women-vay-va-dam-dam-cong-so', 'women-vay-va-dam', 'Đầm công sở', 3),
    ('women-vay-va-dam-dam-du-tiec', 'women-vay-va-dam', 'Đầm dự tiệc', 4),
    ('women-vay-va-dam-dam-maxi', 'women-vay-va-dam', 'Đầm maxi', 5),
    ('women-chan-vay-chan-vay-chu-a', 'women-chan-vay', 'Chân váy chữ A', 1),
    ('women-chan-vay-chan-vay-ngan', 'women-chan-vay', 'Chân váy ngắn', 2),
    ('women-chan-vay-chan-vay-dai', 'women-chan-vay', 'Chân váy dài', 3),
    ('women-ao-khoac-ao-blazer', 'women-ao-khoac', 'Áo blazer', 1),
    ('women-ao-khoac-ao-cardigan', 'women-ao-khoac', 'Áo cardigan', 2),
    ('women-ao-khoac-ao-khoac-jeans', 'women-ao-khoac', 'Áo khoác jeans', 3),
    ('women-ao-khoac-ao-khoac-da', 'women-ao-khoac', 'Áo khoác da', 4),
    ('women-ao-khoac-ao-khoac-chong-nang', 'women-ao-khoac', 'Áo khoác chống nắng', 5),
    ('women-giay-dep-giay-cao-got', 'women-giay-dep', 'Giày cao gót', 1),
    ('women-giay-dep-sneaker', 'women-giay-dep', 'Sneaker', 2),
    ('women-giay-dep-sandal', 'women-giay-dep', 'Sandal', 3),
    ('women-giay-dep-dep', 'women-giay-dep', 'Dép', 4),
    ('women-giay-dep-boots', 'women-giay-dep', 'Boots', 5),
    ('women-tui-xach-tui-deo-cheo', 'women-tui-xach', 'Túi đeo chéo', 1),
    ('women-tui-xach-tui-xach-tay', 'women-tui-xach', 'Túi xách tay', 2),
    ('women-tui-xach-tui-tote', 'women-tui-xach', 'Túi tote', 3),
    ('women-tui-xach-balo', 'women-tui-xach', 'Balo', 4),
    ('women-phu-kien-mu', 'women-phu-kien', 'Mũ', 1),
    ('women-phu-kien-kinh', 'women-phu-kien', 'Kính', 2),
    ('women-phu-kien-that-lung', 'women-phu-kien', 'Thắt lưng', 3),
    ('women-phu-kien-trang-suc', 'women-phu-kien', 'Trang sức', 4),
    ('women-phu-kien-khan-choang', 'women-phu-kien', 'Khăn choàng', 5),
    ('women-phu-kien-tat', 'women-phu-kien', 'Tất', 6),
    ('men-ao-nam-ao-thun', 'men-ao-nam', 'Áo thun', 1),
    ('men-ao-nam-ao-polo', 'men-ao-nam', 'Áo polo', 2),
    ('men-ao-nam-ao-so-mi', 'men-ao-nam', 'Áo sơ mi', 3),
    ('men-ao-nam-ao-ba-lo', 'men-ao-nam', 'Áo ba lỗ', 4),
    ('men-ao-nam-ao-len', 'men-ao-nam', 'Áo len', 5),
    ('men-quan-nam-quan-jeans', 'men-quan-nam', 'Quần jeans', 1),
    ('men-quan-nam-quan-tay', 'men-quan-nam', 'Quần tây', 2),
    ('men-quan-nam-quan-kaki', 'men-quan-nam', 'Quần kaki', 3),
    ('men-quan-nam-quan-short', 'men-quan-nam', 'Quần short', 4),
    ('men-quan-nam-quan-jogger', 'men-quan-nam', 'Quần jogger', 5),
    ('men-quan-nam-quan-cargo', 'men-quan-nam', 'Quần cargo', 6),
    ('men-ao-khoac-ao-bomber', 'men-ao-khoac', 'Áo bomber', 1),
    ('men-ao-khoac-ao-hoodie', 'men-ao-khoac', 'Áo hoodie', 2),
    ('men-ao-khoac-ao-khoac-jeans', 'men-ao-khoac', 'Áo khoác jeans', 3),
    ('men-ao-khoac-ao-khoac-da', 'men-ao-khoac', 'Áo khoác da', 4),
    ('men-ao-khoac-ao-khoac-gio', 'men-ao-khoac', 'Áo khoác gió', 5),
    ('men-vest-va-suit-ao-vest', 'men-vest-va-suit', 'Áo vest', 1),
    ('men-vest-va-suit-bo-suit', 'men-vest-va-suit', 'Bộ suit', 2),
    ('men-vest-va-suit-ao-blazer', 'men-vest-va-suit', 'Áo blazer', 3),
    ('men-vest-va-suit-ao-ghi-le', 'men-vest-va-suit', 'Áo ghi lê', 4),
    ('men-giay-dep-sneaker', 'men-giay-dep', 'Sneaker', 1),
    ('men-giay-dep-giay-tay', 'men-giay-dep', 'Giày tây', 2),
    ('men-giay-dep-giay-luoi', 'men-giay-dep', 'Giày lười', 3),
    ('men-giay-dep-sandal', 'men-giay-dep', 'Sandal', 4),
    ('men-giay-dep-dep', 'men-giay-dep', 'Dép', 5),
    ('men-giay-dep-boots', 'men-giay-dep', 'Boots', 6),
    ('men-tui-va-balo-balo', 'men-tui-va-balo', 'Balo', 1),
    ('men-tui-va-balo-tui-deo-cheo', 'men-tui-va-balo', 'Túi đeo chéo', 2),
    ('men-tui-va-balo-tui-cong-so', 'men-tui-va-balo', 'Túi công sở', 3),
    ('men-tui-va-balo-vi', 'men-tui-va-balo', 'Ví', 4),
    ('men-phu-kien-mu', 'men-phu-kien', 'Mũ', 1),
    ('men-phu-kien-kinh', 'men-phu-kien', 'Kính', 2),
    ('men-phu-kien-ca-vat', 'men-phu-kien', 'Cà vạt', 3),
    ('men-phu-kien-that-lung', 'men-phu-kien', 'Thắt lưng', 4),
    ('men-phu-kien-dong-ho', 'men-phu-kien', 'Đồng hồ', 5),
    ('men-phu-kien-tat', 'men-phu-kien', 'Tất', 6),
    ('kids-be-trai-ao-thun', 'kids-be-trai', 'Áo thun', 1),
    ('kids-be-trai-ao-so-mi', 'kids-be-trai', 'Áo sơ mi', 2),
    ('kids-be-trai-ao-polo', 'kids-be-trai', 'Áo polo', 3),
    ('kids-be-trai-quan-jeans', 'kids-be-trai', 'Quần jeans', 4),
    ('kids-be-trai-quan-short', 'kids-be-trai', 'Quần short', 5),
    ('kids-be-trai-quan-dai', 'kids-be-trai', 'Quần dài', 6),
    ('kids-be-gai-ao-thun', 'kids-be-gai', 'Áo thun', 1),
    ('kids-be-gai-ao-kieu', 'kids-be-gai', 'Áo kiểu', 2),
    ('kids-be-gai-dam', 'kids-be-gai', 'Đầm', 3),
    ('kids-be-gai-chan-vay', 'kids-be-gai', 'Chân váy', 4),
    ('kids-be-gai-quan-jeans', 'kids-be-gai', 'Quần jeans', 5),
    ('kids-be-gai-quan-legging', 'kids-be-gai', 'Quần legging', 6),
    ('kids-ao-khoac-ao-hoodie', 'kids-ao-khoac', 'Áo hoodie', 1),
    ('kids-ao-khoac-ao-khoac-gio', 'kids-ao-khoac', 'Áo khoác gió', 2),
    ('kids-ao-khoac-ao-khoac-len', 'kids-ao-khoac', 'Áo khoác len', 3),
    ('baby-do-so-sinh-ao-so-sinh', 'baby-do-so-sinh', 'Áo sơ sinh', 1),
    ('baby-do-so-sinh-quan-so-sinh', 'baby-do-so-sinh', 'Quần sơ sinh', 2),
    ('baby-do-so-sinh-bo-so-sinh', 'baby-do-so-sinh', 'Bộ sơ sinh', 3),
    ('baby-bodysuit-bodysuit-dai-tay', 'baby-bodysuit', 'Bodysuit dài tay', 1),
    ('baby-bodysuit-bodysuit-ngan-tay', 'baby-bodysuit', 'Bodysuit ngắn tay', 2),
    ('baby-bodysuit-bodysuit-sat-nach', 'baby-bodysuit', 'Bodysuit sát nách', 3),
    ('baby-romper-jumpsuit-do-lien-than-dai', 'baby-romper-jumpsuit', 'Đồ liền thân dài', 1),
    ('baby-romper-jumpsuit-do-lien-than-ngan', 'baby-romper-jumpsuit', 'Đồ liền thân ngắn', 2),
    ('baby-ao-em-be-ao-thun', 'baby-ao-em-be', 'Áo thun', 1),
    ('baby-ao-em-be-ao-len', 'baby-ao-em-be', 'Áo len', 2),
    ('baby-ao-em-be-ao-cai-khuy', 'baby-ao-em-be', 'Áo cài khuy', 3),
    ('baby-quan-em-be-quan-dai', 'baby-quan-em-be', 'Quần dài', 1),
    ('baby-quan-em-be-quan-short', 'baby-quan-em-be', 'Quần short', 2),
    ('baby-quan-em-be-quan-dong-bim', 'baby-quan-em-be', 'Quần đóng bỉm', 3)
  ) as v(slug, parent_slug, name, sort_order)
  join public.categories p on p.store_id = _store_id and p.slug = v.parent_slug
  on conflict (store_id, slug) do update set
    parent_id = excluded.parent_id,
    name = excluded.name,
    level = 3,
    sort_order = excluded.sort_order,
    is_active = true,
    is_fixed = true,
    updated_at = now();

  perform set_config('tclothes.seeding_categories', 'off', true);
end;
$$;

create or replace function public.handle_store_fixed_categories()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.seed_fixed_categories(new.id);
  return new;
end;
$$;

drop trigger if exists stores_seed_fixed_categories on public.stores;
create trigger stores_seed_fixed_categories
after insert on public.stores
for each row execute function public.handle_store_fixed_categories();

revoke all on function public.validate_category_hierarchy() from public;
revoke all on function public.guard_fixed_categories() from public;
revoke all on function public.seed_fixed_categories(uuid) from public;
revoke all on function public.handle_store_fixed_categories() from public;
grant execute on function public.seed_fixed_categories(uuid) to service_role;

do $$
declare
  v_store record;
begin
  for v_store in select id from public.stores loop
    perform public.seed_fixed_categories(v_store.id);
  end loop;
end;
$$;

-- Assign existing demo products in Supabase to their matching fixed Level-3 product types
update public.products as p
set category_id = c.id,
    updated_at = now()
from (values
    ('demo-women-01', 'women-vay-va-dam-dam-dai'),
    ('demo-women-02', 'women-ao-khoac-ao-cardigan'),
    ('demo-women-03', 'women-ao-nu-ao-so-mi'),
    ('demo-women-04', 'women-chan-vay-chan-vay-chu-a'),
    ('demo-women-05', 'women-ao-khoac-ao-blazer'),
    ('demo-women-06', 'women-ao-khoac-ao-cardigan'),
    ('demo-women-07', 'women-vay-va-dam-dam-dai'),
    ('demo-women-08', 'women-ao-nu-ao-hai-day'),
    ('demo-women-09', 'women-ao-nu-ao-polo'),
    ('demo-women-10', 'women-ao-nu-ao-so-mi'),
    ('demo-women-11', 'women-ao-nu-ao-so-mi'),
    ('demo-women-12', 'women-chan-vay-chan-vay-ngan'),
    ('demo-women-13', 'women-vay-va-dam-dam-ngan'),
    ('demo-women-14', 'women-vay-va-dam-dam-ngan'),
    ('demo-women-15', 'women-chan-vay-chan-vay-dai'),
    ('demo-women-16', 'women-quan-nu-quan-short'),
    ('demo-women-17', 'women-chan-vay-chan-vay-dai'),
    ('demo-women-18', 'women-ao-nu-ao-so-mi'),
    ('demo-women-19', 'women-vay-va-dam-dam-ngan'),
    ('demo-women-20', 'women-vay-va-dam-dam-ngan'),
    ('demo-men-01', 'men-ao-nam-ao-polo'),
    ('demo-men-02', 'men-ao-nam-ao-so-mi'),
    ('demo-men-03', 'men-ao-khoac-ao-hoodie'),
    ('demo-men-04', 'men-ao-khoac-ao-bomber'),
    ('demo-men-05', 'men-ao-nam-ao-len'),
    ('demo-men-06', 'men-quan-nam-quan-cargo'),
    ('demo-men-07', 'men-ao-nam-ao-thun'),
    ('demo-men-08', 'men-ao-khoac-ao-khoac-jeans'),
    ('demo-men-09', 'men-ao-nam-ao-polo'),
    ('demo-men-10', 'men-ao-nam-ao-so-mi'),
    ('demo-men-11', 'men-quan-nam-quan-tay'),
    ('demo-men-12', 'men-quan-nam-quan-jeans'),
    ('demo-men-13', 'men-quan-nam-quan-short'),
    ('demo-men-14', 'men-quan-nam-quan-kaki'),
    ('demo-men-15', 'men-quan-nam-quan-jogger'),
    ('demo-men-16', 'men-ao-khoac-ao-khoac-gio'),
    ('demo-men-17', 'men-ao-nam-ao-thun'),
    ('demo-men-18', 'men-ao-nam-ao-polo'),
    ('demo-men-19', 'men-ao-nam-ao-thun'),
    ('demo-men-20', 'men-ao-nam-ao-thun'),
    ('demo-kids-01', 'kids-be-gai-dam'),
    ('demo-kids-02', 'kids-ao-khoac-ao-hoodie'),
    ('demo-kids-03', 'kids-ao-khoac-ao-khoac-len'),
    ('demo-kids-04', 'kids-be-trai-ao-polo'),
    ('demo-kids-05', 'kids-be-gai-quan-jeans'),
    ('demo-kids-06', 'kids-ao-khoac-ao-khoac-gio'),
    ('demo-kids-07', 'kids-be-trai-ao-thun'),
    ('demo-kids-08', 'kids-be-gai-dam'),
    ('demo-kids-10', 'kids-be-trai-ao-polo'),
    ('demo-kids-11', 'kids-be-trai-ao-polo'),
    ('demo-kids-12', 'kids-be-gai-chan-vay'),
    ('demo-kids-13', 'kids-be-gai-ao-kieu'),
    ('demo-kids-15', 'kids-be-gai-chan-vay'),
    ('demo-kids-16', 'kids-be-gai-chan-vay'),
    ('demo-kids-17', 'kids-be-gai-dam'),
    ('demo-kids-18', 'kids-be-gai-dam'),
    ('demo-baby-01', 'baby-romper-jumpsuit-do-lien-than-dai'),
    ('demo-baby-02', 'baby-do-so-sinh-bo-so-sinh'),
    ('demo-baby-03', 'baby-romper-jumpsuit-do-lien-than-dai'),
    ('demo-baby-04', 'baby-bodysuit-bodysuit-dai-tay'),
    ('demo-baby-05', 'baby-do-so-sinh-bo-so-sinh'),
    ('demo-baby-12', 'baby-bodysuit-bodysuit-ngan-tay'),
    ('demo-baby-13', 'baby-romper-jumpsuit-do-lien-than-ngan'),
    ('demo-baby-14', 'baby-do-so-sinh-bo-so-sinh'),
    ('demo-baby-15', 'baby-do-so-sinh-bo-so-sinh'),
    ('demo-baby-18', 'baby-bodysuit-bodysuit-dai-tay'),
    ('demo-baby-20', 'baby-do-so-sinh-bo-so-sinh')
) as m(product_slug, category_slug)
join public.categories c on c.slug = m.category_slug
where p.slug = m.product_slug
  and c.store_id = p.store_id
  and p.category_id is distinct from c.id;

commit;
