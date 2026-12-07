-- GHC POS: tes otomatis keamanan & stok. Jalankan SELURUH isi file ini di SQL Editor.
-- Data uji dibuat lalu dihapus otomatis (jejaknya tersisa di audit_logs).
-- Sebaiknya dijalankan saat restoran tidak sedang ramai.
create or replace function pg_temp.ghc_tests() returns table(tes text, hasil text)
language plpgsql as $$
declare
  adm uuid; stf uuid; n bigint; st text; sk numeric;
  oid uuid := gen_random_uuid(); pid uuid := gen_random_uuid();
  iid uuid := gen_random_uuid(); eid uuid := gen_random_uuid();
begin
  select id into adm from profiles where role_key = 'admin' and is_active limit 1;
  select id into stf from profiles where role_key = 'staff' and is_active limit 1;
  if adm is null then
    tes := 'Persiapan'; hasil := 'GAGAL: tidak ada akun admin aktif'; return next; return;
  end if;

  insert into expenses (id, category, amount, note) values (eid, 'lainnya', 1, 'TEST-GHC');
  insert into ingredients (id, name, unit, stock, min_stock, unit_cost) values (iid, 'TEST-BAHAN', 'kg', 10, 1, 1000);
  insert into products (id, name, price) values (pid, 'TEST-MENU', 1000);
  insert into recipes (product_id, ingredient_id, qty) values (pid, iid, 0.5);
  insert into orders (id, order_no, type, status, cashier_id)
    values (oid, 'TEST-' || substr(oid::text, 1, 8), 'takeaway', 'sent', adm);
  insert into order_items (id, order_id, product_id, name, qty, unit_price)
    values (gen_random_uuid(), oid, pid, 'TEST-MENU', 2, 1000);

  -- 1. Stok & pesanan lunas
  update orders set status = 'paid' where id = oid;
  select stock into sk from ingredients where id = iid;
  tes := 'Stok berkurang sesuai resep saat lunas';
  hasil := case when sk = 9 then 'LULUS' else 'GAGAL (stok=' || sk || ', seharusnya 9)' end;
  return next;

  update orders set status = 'sent' where id = oid;
  update orders set status = 'paid' where id = oid;
  select stock into sk from ingredients where id = iid;
  select status into st from orders where id = oid;
  tes := 'Pesanan lunas tidak bisa mundur dan stok tidak terpotong dua kali';
  hasil := case when st = 'paid' and sk = 9 then 'LULUS' else 'GAGAL (status=' || st || ', stok=' || sk || ')' end;
  return next;

  -- 2. Akun staff
  if stf is null then
    tes := 'Tes akun staff'; hasil := 'DILEWATI: buat dulu satu akun staff di menu Staff'; return next;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true);
    set local role authenticated;
    begin
      select count(*) into n from expenses;
      tes := 'Staff tidak bisa membaca pengeluaran'; hasil := case when n = 0 then 'LULUS' else 'GAGAL (' || n || ' baris terbaca)' end; return next;

      select count(*) into n from stock_movements;
      tes := 'Staff tidak bisa membaca riwayat stok'; hasil := case when n = 0 then 'LULUS' else 'GAGAL (' || n || ' baris terbaca)' end; return next;

      select count(*) into n from ingredients;
      tes := 'Staff tidak bisa membaca harga bahan baku'; hasil := case when n = 0 then 'LULUS' else 'GAGAL (' || n || ' baris terbaca)' end; return next;

      select count(*) into n from audit_logs;
      tes := 'Staff tidak bisa membaca audit log'; hasil := case when n = 0 then 'LULUS' else 'GAGAL (' || n || ' baris terbaca)' end; return next;

      select count(*) into n from orders where id = oid;
      tes := 'Staff tidak bisa melihat pesanan lunas milik kasir lain'; hasil := case when n = 0 then 'LULUS' else 'GAGAL (terbaca)' end; return next;

      select count(*) into n from products;
      tes := 'Staff bisa membaca daftar menu'; hasil := case when n >= 1 then 'LULUS' else 'GAGAL (menu tidak terbaca)' end; return next;

      update settings set restaurant_name = restaurant_name;
      get diagnostics n = row_count;
      tes := 'Staff tidak bisa mengubah pengaturan restoran'; hasil := case when n = 0 then 'LULUS' else 'GAGAL (berhasil mengubah)' end; return next;

      begin
        insert into expenses (category, amount) values ('lainnya', 1);
        tes := 'Staff tidak bisa menambah pengeluaran'; hasil := 'GAGAL (berhasil menambah)'; return next;
      exception when others then
        tes := 'Staff tidak bisa menambah pengeluaran'; hasil := 'LULUS'; return next;
      end;
    exception when others then
      tes := 'Tes akun staff'; hasil := 'ERROR: ' || sqlerrm; return next;
    end;
    reset role;
  end if;

  -- 3. Pengunjung tanpa login
  begin
    set local role anon;
    begin
      select count(*) into n from products;
      tes := 'Pengunjung tanpa login tidak bisa membaca menu'; hasil := case when n = 0 then 'LULUS' else 'GAGAL' end; return next;
    exception when others then
      tes := 'Pengunjung tanpa login tidak bisa membaca menu'; hasil := 'LULUS'; return next;
    end;
    reset role;
  end;

  -- 4. Admin
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    select count(*) into n from expenses where id = eid;
    tes := 'Admin bisa membaca pengeluaran'; hasil := case when n = 1 then 'LULUS' else 'GAGAL' end; return next;
    select count(*) into n from audit_logs;
    tes := 'Admin bisa membaca audit log'; hasil := case when n > 0 then 'LULUS' else 'GAGAL' end; return next;
  exception when others then
    tes := 'Tes admin'; hasil := 'ERROR: ' || sqlerrm; return next;
  end;
  reset role;

  -- Bersihkan data uji
  delete from expenses where id = eid;
  delete from orders where id = oid;
  delete from products where id = pid;
  delete from ingredients where id = iid;
  return;
end $$;

select * from pg_temp.ghc_tests();
