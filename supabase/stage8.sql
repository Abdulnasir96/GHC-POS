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
