-- Storage RLS policies for product-images bucket scoped by store permission.
-- Object paths follow: <store_id>/<product_id>/<filename>
begin;

drop policy if exists product_images_bucket_public_read on storage.objects;
create policy product_images_bucket_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists product_images_bucket_store_insert on storage.objects;
create policy product_images_bucket_store_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and array_length(storage.foldername(name), 1) >= 2
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    and public.has_permission('product.update', ((storage.foldername(name))[1])::uuid)
  );

drop policy if exists product_images_bucket_store_update on storage.objects;
create policy product_images_bucket_store_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-images'
    and array_length(storage.foldername(name), 1) >= 2
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    and public.has_permission('product.update', ((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'product-images'
    and array_length(storage.foldername(name), 1) >= 2
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    and public.has_permission('product.update', ((storage.foldername(name))[1])::uuid)
  );

drop policy if exists product_images_bucket_store_delete on storage.objects;
create policy product_images_bucket_store_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'product-images'
    and array_length(storage.foldername(name), 1) >= 2
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    and public.has_permission('product.update', ((storage.foldername(name))[1])::uuid)
  );

commit;
