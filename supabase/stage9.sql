-- GHC POS Tahap 9: pengetatan akses data. Aman dijalankan ulang.

-- Staff hanya melihat pesanan miliknya, atau pesanan yang masih aktif (untuk dapur dan meja).
-- Pesanan lunas milik kasir lain tidak terlihat oleh staff.
drop policy if exists orders_read on orders;
create policy orders_read on orders for select to authenticated using (
  is_admin()
  or cashier_id = auth.uid()
  or (has_permission('kitchen.view') and status in ('open', 'held', 'sent'))
);

-- Harga beli bahan, resep (HPP), dan supplier hanya untuk admin.
drop policy if exists ingredients_read on ingredients;
drop policy if exists recipes_read on recipes;
drop policy if exists suppliers_read on suppliers;
