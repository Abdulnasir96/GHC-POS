// Memulihkan data dari file backup JSON ke database Supabase yang BARU / KOSONG.
// Pemakaian (dari folder project):
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/restore-backup.mjs backup.json
// Catatan: akun login (auth) tidak ikut dipulihkan. Buat ulang akun admin/staff;
// transaksi lama yang kasirnya tidak ditemukan akan tersimpan tanpa nama kasir.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const [file] = process.argv.slice(2);
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!file || !url || !key) {
  console.error("Pemakaian: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/restore-backup.mjs backup.json");
  process.exit(1);
}

const backup = JSON.parse(readFileSync(file, "utf8"));
if (backup.app !== "ghc-pos") { console.error("File ini bukan backup GHC POS."); process.exit(1); }
const t = backup.tables ?? {};
const sb = createClient(url, key, { auth: { persistSession: false } });

async function put(table, rows, onConflict = "id") {
  if (!rows || rows.length === 0) return;
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await sb.from(table).upsert(rows.slice(i, i + 200), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  console.log(`${table}: ${rows.length} baris`);
}

const { data: profs, error: pe } = await sb.from("profiles").select("id");
if (pe) throw new Error(`profiles: ${pe.message}`);
const known = new Set((profs ?? []).map((p) => p.id));
const fix = (rows, cols) => (rows ?? []).map((r) => {
  const c = { ...r };
  for (const k of cols) if (c[k] && !known.has(c[k])) c[k] = null;
  return c;
});

await put("settings", t.settings);
await put("printers", t.printers);
await put("categories", t.categories);
await put("products", t.products);
await put("product_variants", t.product_variants);
await put("suppliers", t.suppliers);
await put("ingredients", t.ingredients);
await put("recipes", t.recipes, "product_id,ingredient_id");
await put("tables", t.tables);
await put("orders", fix(t.orders, ["cashier_id"]));
await put("order_items", t.order_items);
await put("payments", fix(t.payments, ["created_by"]));
await put("kitchen_tickets", t.kitchen_tickets);
await put("stock_movements", fix(t.stock_movements, ["created_by"]));
await put("ingredients", t.ingredients); // kembalikan nilai stok akhir (riwayat stok mengubah stok saat dimasukkan)
await put("expenses", fix(t.expenses, ["created_by"]));
console.log("Selesai.");
