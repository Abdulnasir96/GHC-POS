-- GHC POS Tahap 4: perbaikan izin + data contoh. Aman dijalankan ulang.

-- 1. Izin akses tabel untuk pengguna login (RLS tetap menjadi penjaga utama)
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- 2. Staff boleh mengubah pesanan miliknya menjadi 'paid'
drop policy if exists orders_update on orders;
create policy orders_update on orders for update to authenticated
  using (is_admin() or (has_permission('pos.use') and cashier_id = auth.uid() and status <> 'paid'))
  with check (is_admin() or (has_permission('pos.use') and cashier_id = auth.uid()));

-- 3. Data contoh (hanya jika menu masih kosong)
do $$
declare cm uuid; cd uuid; cs uuid;
begin
  if not exists (select 1 from categories) then
    insert into categories (name, kind, sort_order) values ('Makanan','food',1) returning id into cm;
    insert into categories (name, kind, sort_order) values ('Minuman','drink',2) returning id into cd;
    insert into categories (name, kind, sort_order) values ('Camilan','food',3) returning id into cs;
    insert into products (category_id, name, price) values
      (cm,'Nasi Goreng',25000),(cm,'Mie Goreng',23000),(cm,'Ayam Bakar',30000),
      (cd,'Es Teh',6000),(cd,'Kopi Susu',15000),(cd,'Jus Jeruk',12000),
      (cs,'Kentang Goreng',15000),(cs,'Pisang Goreng',12000);
  end if;
  if not exists (select 1 from tables) then
    insert into tables (number, capacity) values
      ('T1',2),('T2',2),('T3',4),('T4',4),('T5',4),('T6',6),('T7',6),('T8',8);
  end if;
end $$;
