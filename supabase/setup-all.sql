-- ============================================================
-- GHC POS: INSTALASI LENGKAP (project Supabase BARU / KOSONG)
-- Jalankan sekali di SQL Editor. Jangan dijalankan di project yang sudah berisi data.
-- Urutan: skema -> izin & data contoh -> stok & resep -> offline -> pengetatan akses
-- Foto menu: jalankan stage6-storage.sql terpisah.
-- ============================================================

-- ===== 1. SKEMA =====
-- GHC POS (GH Corner) — skema database Supabase. Jalankan di SQL Editor.
-- Aman dijalankan sekali pada project baru.

-- ========== ENUM ==========
create type table_status   as enum ('available','occupied','reserved','cleaning');
create type order_type     as enum ('dine_in','takeaway','delivery');
create type order_status   as enum ('open','held','sent','paid','cancelled');
create type payment_method as enum ('cash','qris','card','transfer','ewallet');
create type kot_status     as enum ('new','preparing','ready','completed');
create type move_type      as enum ('in','out','waste','adjust','sale');
create type printer_conn   as enum ('usb','lan','bluetooth');

-- ========== ROLE & PERMISSION ==========
create table roles (key text primary key, name text not null);
create table permissions (key text primary key, description text);
create table role_permissions (
  role_key text references roles(key) on delete cascade,
  permission_key text references permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);
insert into roles values ('admin','Admin'),('staff','Staff / Kasir');
insert into permissions values
  ('pos.use','Membuat pesanan & pembayaran'),('tables.manage','Mengelola meja'),
  ('kitchen.view','Melihat KDS'),('history.view','Melihat riwayat transaksi sendiri'),
  ('discount.apply','Memberi diskon'),('void.order','Membatalkan pesanan'),
  ('reports.view','Melihat laporan'),('finance.manage','Mengelola keuangan'),
  ('inventory.manage','Mengelola stok'),('products.manage','Mengelola menu'),
  ('staff.manage','Mengelola staff'),('settings.manage','Mengubah pengaturan');
insert into role_permissions select 'admin', key from permissions;
insert into role_permissions values ('staff','pos.use'),('staff','tables.manage'),('staff','kitchen.view'),('staff','history.view');

-- ========== PROFIL & STAFF ==========
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  username text unique,
  role_key text not null default 'staff' references roles(key),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table employees (
  profile_id uuid primary key references profiles(id) on delete cascade,
  phone text, monthly_salary numeric(14,2) default 0, hired_at date
);
create table login_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete set null,
  logged_in_at timestamptz not null default now(), device text
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role_key = 'admin' and is_active)
$$;
create or replace function is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_active)
$$;
create or replace function has_permission(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles pr join role_permissions rp on rp.role_key = pr.role_key
    where pr.id = auth.uid() and pr.is_active and rp.permission_key = p)
$$;

-- Profil otomatis saat akun dibuat; akun pertama menjadi admin.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, username, role_key)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.raw_user_meta_data->>'username',
          case when (select count(*) from profiles) = 0 then 'admin' else 'staff' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ========== PENGATURAN ==========
create table settings (
  id int primary key default 1 check (id = 1),
  restaurant_name text not null default 'GH Corner',
  logo_url text, address text, phone text,
  currency text not null default 'IDR',
  tax_percent numeric(5,2) not null default 10,
  service_percent numeric(5,2) not null default 0,
  receipt_footer text default 'Terima kasih sudah berkunjung',
  opening_hours jsonb default '{}'::jsonb,
  order_prefix text not null default 'GHC'
);
insert into settings default values;

-- ========== PRINTER ==========
create table printers (
  id uuid primary key default gen_random_uuid(),
  name text not null, role text not null check (role in ('cashier','kitchen')),
  connection printer_conn not null, paper_width int not null default 80 check (paper_width in (58,80)),
  address text, is_active boolean not null default true
);

-- ========== MENU ==========
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null, kind text not null default 'food' check (kind in ('food','drink')),
  printer_id uuid references printers(id) on delete set null, sort_order int default 0
);
create table products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete set null,
  name text not null, sku text unique, price numeric(14,2) not null check (price >= 0),
  image_url text, is_active boolean not null default true, created_at timestamptz default now()
);
create table product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  name text not null, kind text not null default 'variant' check (kind in ('variant','topping')),
  price_delta numeric(14,2) not null default 0
);

-- ========== INVENTORY ==========
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text, address text
);
create table ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null, category text,
  unit text not null check (unit in ('kg','gram','liter','ml','pcs')),
  stock numeric(14,3) not null default 0, min_stock numeric(14,3) not null default 0,
  unit_cost numeric(14,2) not null default 0,
  supplier_id uuid references suppliers(id) on delete set null
);
create table recipes (
  product_id uuid references products(id) on delete cascade,
  ingredient_id uuid references ingredients(id) on delete restrict,
  qty numeric(14,3) not null check (qty > 0),
  primary key (product_id, ingredient_id)
);

-- ========== MEJA ==========
create table tables (
  id uuid primary key default gen_random_uuid(),
  number text not null unique, capacity int not null default 4,
  status table_status not null default 'available',
  pos_x int default 0, pos_y int default 0,
  merged_into uuid references tables(id) on delete set null,
  occupied_since timestamptz
);

-- ========== PESANAN ==========
create sequence order_seq;
create table orders (
  id uuid primary key,                       -- UUID dibuat di perangkat (aman untuk offline)
  order_no text unique,
  table_id uuid references tables(id) on delete set null,
  type order_type not null default 'dine_in',
  status order_status not null default 'open',
  subtotal numeric(14,2) not null default 0, discount numeric(14,2) not null default 0,
  tax numeric(14,2) not null default 0, service numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0, note text,
  cashier_id uuid references profiles(id),
  device_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table order_items (
  id uuid primary key,
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  name text not null, qty int not null check (qty > 0),
  unit_price numeric(14,2) not null, discount numeric(14,2) not null default 0,
  options jsonb default '[]'::jsonb, note text
);
create table payments (
  id uuid primary key,                       -- UUID unik: mencegah pembayaran tercatat dua kali
  order_id uuid not null references orders(id) on delete restrict,
  method payment_method not null, amount numeric(14,2) not null check (amount > 0),
  received numeric(14,2), change_amount numeric(14,2) default 0,
  created_by uuid references profiles(id), created_at timestamptz default now()
);
create table kitchen_tickets (
  id uuid primary key,
  order_id uuid not null references orders(id) on delete cascade,
  station text not null default 'kitchen' check (station in ('kitchen','bar')),
  status kot_status not null default 'new',
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now()
);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references ingredients(id) on delete cascade,
  type move_type not null, qty numeric(14,3) not null, unit_cost numeric(14,2),
  note text, order_id uuid references orders(id) on delete set null,
  created_by uuid references profiles(id), created_at timestamptz default now()
);
create table expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('bahan_baku','gaji','operasional','lainnya')),
  amount numeric(14,2) not null check (amount > 0), note text,
  spent_at date not null default current_date, created_by uuid references profiles(id)
);

create or replace function assign_order_no() returns trigger language plpgsql as $$
begin
  if new.order_no is null then
    new.order_no := (select order_prefix from settings limit 1) || '-' ||
                    to_char(now(),'YYMMDD') || '-' || lpad(nextval('order_seq')::text, 4, '0');
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger orders_before before insert or update on orders
  for each row execute function assign_order_no();

-- ========== AUDIT LOG ==========
create table audit_logs (
  id bigserial primary key, actor uuid, action text not null, table_name text not null,
  row_id text, old_data jsonb, new_data jsonb, created_at timestamptz default now()
);
create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_logs(actor, action, table_name, row_id, old_data, new_data)
  values (auth.uid(), tg_op, tg_table_name,
          coalesce((to_jsonb(new)->>'id'), (to_jsonb(old)->>'id')),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['orders','payments','products','ingredients','expenses','profiles','settings','stock_movements'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function audit_trigger()', t);
  end loop;
end $$;

-- ========== ROW LEVEL SECURITY ==========
do $$ declare t text; begin
  foreach t in array array['roles','permissions','role_permissions','profiles','employees','login_history','settings','printers',
    'categories','products','product_variants','suppliers','ingredients','recipes','tables','orders','order_items','payments',
    'kitchen_tickets','stock_movements','expenses','audit_logs'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Data referensi: dibaca semua pengguna aktif, diubah admin saja.
do $$ declare t text; begin
  foreach t in array array['roles','permissions','role_permissions','settings','printers','categories','products',
    'product_variants','suppliers','ingredients','recipes'] loop
    execute format('create policy "%1$s_read" on %1$I for select to authenticated using (is_active_user())', t);
    execute format('create policy "%1$s_admin" on %1$I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- Profil & staff
create policy profiles_self_or_admin on profiles for select to authenticated using (id = auth.uid() or is_admin());
create policy profiles_admin_write on profiles for all to authenticated using (is_admin()) with check (is_admin());
create policy employees_admin on employees for all to authenticated using (is_admin()) with check (is_admin());
create policy login_history_insert on login_history for insert to authenticated with check (profile_id = auth.uid());
create policy login_history_read on login_history for select to authenticated using (is_admin() or profile_id = auth.uid());

-- Meja, pesanan, pembayaran, dapur: staff boleh bekerja, hanya admin yang menghapus.
create policy tables_read on tables for select to authenticated using (is_active_user());
create policy tables_write on tables for update to authenticated using (has_permission('tables.manage')) with check (has_permission('tables.manage'));
create policy tables_admin on tables for all to authenticated using (is_admin()) with check (is_admin());

create policy orders_read on orders for select to authenticated using (is_admin() or cashier_id = auth.uid() or has_permission('kitchen.view'));
create policy orders_insert on orders for insert to authenticated with check (has_permission('pos.use') and cashier_id = auth.uid());
create policy orders_update on orders for update to authenticated using (is_admin() or (has_permission('pos.use') and cashier_id = auth.uid() and status <> 'paid'));
create policy orders_delete on orders for delete to authenticated using (is_admin());

create policy items_read on order_items for select to authenticated using (exists (select 1 from orders o where o.id = order_id));
create policy items_write on order_items for all to authenticated
  using (exists (select 1 from orders o where o.id = order_id and (is_admin() or (o.cashier_id = auth.uid() and o.status <> 'paid'))))
  with check (exists (select 1 from orders o where o.id = order_id and (is_admin() or o.cashier_id = auth.uid())));

create policy payments_read on payments for select to authenticated using (is_admin() or created_by = auth.uid());
create policy payments_insert on payments for insert to authenticated with check (has_permission('pos.use') and created_by = auth.uid());

create policy kot_read on kitchen_tickets for select to authenticated using (has_permission('kitchen.view') or is_admin());
create policy kot_insert on kitchen_tickets for insert to authenticated with check (has_permission('pos.use'));
create policy kot_update on kitchen_tickets for update to authenticated using (has_permission('kitchen.view') or is_admin());

-- Stok: staff boleh mencatat pengurangan karena penjualan; admin penuh.
create policy stock_read on stock_movements for select to authenticated using (is_admin());
create policy stock_sale_insert on stock_movements for insert to authenticated with check (type = 'sale' and has_permission('pos.use'));
create policy stock_admin on stock_movements for all to authenticated using (is_admin()) with check (is_admin());

-- Keuangan & audit: admin saja
create policy expenses_admin on expenses for all to authenticated using (is_admin()) with check (is_admin());
create policy audit_admin_read on audit_logs for select to authenticated using (is_admin());

-- Realtime untuk KDS, meja, dan pesanan
alter publication supabase_realtime add table orders, kitchen_tickets, tables, order_items;

-- ===== 2. IZIN & DATA CONTOH =====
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

-- ===== 3. STOK & RESEP =====
-- GHC POS Tahap 6: stok otomatis dan resep. Aman dijalankan ulang.

-- 1. Setiap pergerakan stok (qty bertanda: + masuk, - keluar) otomatis mengubah stok bahan
create or replace function apply_stock_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update ingredients
  set stock = stock + new.qty,
      unit_cost = case when new.type = 'in' and coalesce(new.unit_cost, 0) > 0 then new.unit_cost else unit_cost end
  where id = new.ingredient_id;
  return new;
end $$;
drop trigger if exists stock_movements_apply on stock_movements;
create trigger stock_movements_apply after insert on stock_movements
  for each row execute function apply_stock_movement();

-- 2. Saat pesanan menjadi 'paid', stok bahan berkurang sesuai resep (hanya sekali per pesanan)
create or replace function deduct_stock_on_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    insert into stock_movements (ingredient_id, type, qty, note, order_id, created_by)
    select r.ingredient_id, 'sale', -(r.qty * oi.qty), 'Penjualan ' || coalesce(new.order_no, ''), new.id, new.cashier_id
    from order_items oi
    join recipes r on r.product_id = oi.product_id
    where oi.order_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists orders_deduct_stock on orders;
create trigger orders_deduct_stock after update on orders
  for each row execute function deduct_stock_on_paid();

-- 3. Hapus kategori tidak menghapus menu (menu jadi tanpa kategori) - sudah diatur di skema

-- ===== 4. OFFLINE & SINKRONISASI =====
-- GHC POS Tahap 8: mode offline & sinkronisasi. Aman dijalankan ulang.

-- 1. Waktu pembayaran sebenarnya (penting untuk transaksi yang dibuat saat offline)
alter table orders add column if not exists paid_at timestamptz;
update orders set paid_at = updated_at where status = 'paid' and paid_at is null;
create index if not exists orders_paid_at_idx on orders (paid_at);

-- 2. Pesanan yang sudah lunas tidak bisa mundur (menjaga sinkronisasi ulang tetap aman)
create or replace function orders_guard() returns trigger language plpgsql as $$
begin
  if old.status = 'paid' then
    new.status := 'paid';
    new.paid_at := old.paid_at;
  end if;
  if new.status = 'paid' and new.paid_at is null then
    new.paid_at := now();
  end if;
  return new;
end $$;
drop trigger if exists orders_guard_trg on orders;
create trigger orders_guard_trg before update on orders
  for each row execute function orders_guard();

-- ===== 5. PENGETATAN AKSES =====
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
