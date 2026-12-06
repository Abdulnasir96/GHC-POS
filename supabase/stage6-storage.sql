-- Foto menu. Jalankan TERPISAH dari stage6.sql.
-- Jika muncul error izin, buat bucket lewat Storage > New bucket
-- (nama: product-images, centang Public), lalu tambahkan policy dari menu Policies.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists product_images_read on storage.objects;
create policy product_images_read on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists product_images_admin on storage.objects;
create policy product_images_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'product-images' and is_admin())
  with check (bucket_id = 'product-images' and is_admin());
