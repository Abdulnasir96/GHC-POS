import { supabase } from "@/lib/supabase/client";

const TABLES: { name: string; order: string[] }[] = [
  { name: "settings", order: ["id"] }, { name: "printers", order: ["id"] }, { name: "categories", order: ["id"] },
  { name: "products", order: ["id"] }, { name: "product_variants", order: ["id"] }, { name: "suppliers", order: ["id"] },
  { name: "ingredients", order: ["id"] }, { name: "recipes", order: ["product_id", "ingredient_id"] },
  { name: "tables", order: ["id"] }, { name: "orders", order: ["id"] }, { name: "order_items", order: ["id"] },
  { name: "payments", order: ["id"] }, { name: "kitchen_tickets", order: ["id"] }, { name: "stock_movements", order: ["id"] },
  { name: "expenses", order: ["id"] }, { name: "profiles", order: ["id"] },
];

async function readAll(table: string, order: string[]): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let s = 0; ; s += 1000) {
    let q = supabase.from(table).select("*");
    for (const col of order) q = q.order(col);
    const { data, error } = await q.range(s, s + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = (data ?? []) as unknown[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function exportBackup(): Promise<number> {
  const tables: Record<string, unknown[]> = {};
  let total = 0;
  for (const t of TABLES) {
    tables[t.name] = await readAll(t.name, t.order);
    total += tables[t.name].length;
  }
  const file = { app: "ghc-pos", version: 1, exportedAt: new Date().toISOString(), tables };
  const blob = new Blob([JSON.stringify(file)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ghc-pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return total;
}
