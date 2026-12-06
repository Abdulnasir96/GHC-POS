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
