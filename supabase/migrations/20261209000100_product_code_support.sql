-- Add product_code column on products with per-store uniqueness and authenticated column grants.
begin;

alter table public.products
  add column if not exists product_code text;

alter table public.products drop constraint if exists products_code_format;
alter table public.products
  add constraint products_code_format check (
    product_code is null or product_code ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'
  );

create unique index if not exists products_store_code_unique_idx
  on public.products (store_id, upper(product_code))
  where product_code is not null;

grant insert (product_code) on public.products to authenticated;
grant update (product_code) on public.products to authenticated;
grant all privileges on all tables in schema public to service_role;

commit;
