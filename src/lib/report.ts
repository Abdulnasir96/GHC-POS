import { supabase } from "@/lib/supabase/client";

export type Period = "day" | "week" | "month";
export const CATEGORY_LABEL: Record<string, string> = { bahan_baku: "Pembelian bahan baku", gaji: "Gaji staff", operasional: "Biaya operasional", lainnya: "Lainnya" };
export const METHOD_LABEL: Record<string, string> = { cash: "Tunai", qris: "QRIS", card: "Kartu", transfer: "Transfer", ewallet: "E-Wallet" };

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fd = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("id-ID", o);

export function rangeFor(period: Period, anchor: Date): { from: Date; to: Date; label: string } {
  const a = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  if (period === "day") {
    const to = new Date(a);
    to.setDate(to.getDate() + 1);
    return { from: a, to, label: fd(a, { day: "numeric", month: "long", year: "numeric" }) };
  }
  if (period === "week") {
    const from = new Date(a);
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    const last = new Date(to);
    last.setDate(last.getDate() - 1);
    return { from, to, label: `${fd(from, { day: "numeric", month: "short" })} - ${fd(last, { day: "numeric", month: "short", year: "numeric" })}` };
  }
  const from = new Date(a.getFullYear(), a.getMonth(), 1);
  const to = new Date(a.getFullYear(), a.getMonth() + 1, 1);
  return { from, to, label: fd(from, { month: "long", year: "numeric" }) };
}

export function shiftAnchor(period: Period, anchor: Date, dir: 1 | -1): Date {
  const d = new Date(anchor);
  if (period === "day") d.setDate(d.getDate() + dir);
  else if (period === "week") d.setDate(d.getDate() + 7 * dir);
  else { d.setDate(1); d.setMonth(d.getMonth() + dir); }
  return d;
}

export type Report = {
  label: string; fromYmd: string;
  orders: number; sales: number; discount: number; tax: number; service: number; gross: number; avg: number;
  cogs: number; grossProfit: number; opex: number; purchases: number; netProfit: number; totalExpenses: number;
  byMethod: { method: string; count: number; amount: number }[];
  topItems: { name: string; qty: number; revenue: number }[];
  byDay: { day: string; sales: number; orders: number }[];
  expenses: { id: string; category: string; amount: number; note: string | null; spent_at: string }[];
  expenseByCat: { category: string; amount: number }[];
  orderList: { no: string; time: string; subtotal: number; discount: number; tax: number; service: number; total: number; method: string }[];
};

type OrderRow = {
  id: string; order_no: string | null; subtotal: number; discount: number; tax: number; service: number; total: number; updated_at: string; paid_at: string | null;
  order_items: { product_id: string | null; name: string; qty: number; unit_price: number }[];
  payments: { method: string; amount: number }[];
};
type ExpenseRow = { id: string; category: string; amount: number; note: string | null; spent_at: string };

async function fetchAll<T>(build: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let s = 0; ; s += 1000) {
    const { data, error } = await build(s, s + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function loadReport(period: Period, anchor: Date): Promise<Report> {
  const { from, to, label } = rangeFor(period, anchor);
  const [orders, expenses, rec, ings] = await Promise.all([
    fetchAll<OrderRow>((a, b) =>
      supabase.from("orders")
        .select("id,order_no,subtotal,discount,tax,service,total,updated_at,paid_at,order_items(product_id,name,qty,unit_price),payments(method,amount)")
        .eq("status", "paid").gte("paid_at", from.toISOString()).lt("paid_at", to.toISOString())
        .order("paid_at").order("id").range(a, b)),
    fetchAll<ExpenseRow>((a, b) =>
      supabase.from("expenses").select("id,category,amount,note,spent_at")
        .gte("spent_at", ymd(from)).lt("spent_at", ymd(to)).order("spent_at").order("id").range(a, b)),
    fetchAll<{ product_id: string; ingredient_id: string; qty: number }>((a, b) =>
      supabase.from("recipes").select("product_id,ingredient_id,qty").order("product_id").order("ingredient_id").range(a, b)),
    fetchAll<{ id: string; unit_cost: number }>((a, b) => supabase.from("ingredients").select("id,unit_cost").order("id").range(a, b)),
  ]);

  const unit = new Map(ings.map((i) => [i.id, Number(i.unit_cost)] as const));
  const cost = new Map<string, number>();
  rec.forEach((r) => cost.set(r.product_id, (cost.get(r.product_id) ?? 0) + Number(r.qty) * (unit.get(r.ingredient_id) ?? 0)));

  let sales = 0, discount = 0, tax = 0, service = 0, gross = 0, cogs = 0;
  const method = new Map<string, { count: number; amount: number }>();
  const items = new Map<string, { qty: number; revenue: number }>();
  const days = new Map<string, { sales: number; orders: number }>();
  const orderList: Report["orderList"] = [];

  orders.forEach((o) => {
    const net = Number(o.subtotal) - Number(o.discount);
    sales += net; discount += Number(o.discount); tax += Number(o.tax); service += Number(o.service); gross += Number(o.total);
    const dk = ymd(new Date(o.paid_at ?? o.updated_at));
    const d = days.get(dk) ?? { sales: 0, orders: 0 };
    days.set(dk, { sales: d.sales + net, orders: d.orders + 1 });
    o.order_items.forEach((i) => {
      cogs += Number(i.qty) * (i.product_id ? cost.get(i.product_id) ?? 0 : 0);
      const cur = items.get(i.name) ?? { qty: 0, revenue: 0 };
      items.set(i.name, { qty: cur.qty + Number(i.qty), revenue: cur.revenue + Number(i.qty) * Number(i.unit_price) });
    });
    o.payments.forEach((p) => {
      const m = method.get(p.method) ?? { count: 0, amount: 0 };
      method.set(p.method, { count: m.count + 1, amount: m.amount + Number(p.amount) });
    });
    orderList.push({
      no: o.order_no ?? "", time: new Date(o.paid_at ?? o.updated_at).toLocaleString("id-ID"), subtotal: Number(o.subtotal),
      discount: Number(o.discount), tax: Number(o.tax), service: Number(o.service), total: Number(o.total),
      method: o.payments.map((p) => METHOD_LABEL[p.method] ?? p.method).join(", "),
    });
  });

  const exp = expenses.map((e) => ({ ...e, amount: Number(e.amount) }));
  const byCat = new Map<string, number>();
  exp.forEach((e) => byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount));
  const purchases = byCat.get("bahan_baku") ?? 0;
  const totalExpenses = exp.reduce((s, e) => s + e.amount, 0);
  const opex = totalExpenses - purchases;
  const grossProfit = sales - cogs;

  return {
    label, fromYmd: ymd(from), orders: orders.length, sales, discount, tax, service, gross,
    avg: orders.length > 0 ? sales / orders.length : 0, cogs, grossProfit, opex, purchases, totalExpenses, netProfit: grossProfit - opex,
    byMethod: [...method.entries()].map(([m, v]) => ({ method: m, ...v })).sort((a, b) => b.amount - a.amount),
    topItems: [...items.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.qty - a.qty).slice(0, 10),
    byDay: [...days.entries()].map(([day, v]) => ({ day, ...v })).sort((a, b) => a.day.localeCompare(b.day)),
    expenses: exp, expenseByCat: [...byCat.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    orderList,
  };
}

const rp = (n: number) => "Rp " + Math.round(n).toLocaleString("id-ID");

export async function exportExcel(r: Report): Promise<void> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: (string | number)[][]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  add("Laba Rugi", [
    ["Laporan GH Corner", r.label], [],
    ["Penjualan bersih (setelah diskon)", r.sales], ["Jumlah transaksi", r.orders], ["Rata-rata transaksi", Math.round(r.avg)],
    ["Diskon diberikan", r.discount], ["Pajak", r.tax], ["Service charge", r.service], ["Total diterima", r.gross], [],
    ["HPP bahan baku (estimasi dari resep)", r.cogs], ["Laba kotor", r.grossProfit],
    ["Biaya operasional (gaji, operasional, lainnya)", r.opex], ["Estimasi laba bersih", r.netProfit], [],
    ["Pembelian bahan baku (informasi kas)", r.purchases], ["Total pengeluaran tercatat", r.totalExpenses],
  ]);
  add("Metode Bayar", [["Metode", "Transaksi", "Jumlah"], ...r.byMethod.map((m) => [METHOD_LABEL[m.method] ?? m.method, m.count, m.amount])]);
  add("Menu Terlaris", [["Menu", "Terjual", "Pendapatan"], ...r.topItems.map((i) => [i.name, i.qty, i.revenue])]);
  add("Harian", [["Tanggal", "Transaksi", "Penjualan"], ...r.byDay.map((d) => [d.day, d.orders, d.sales])]);
  add("Pengeluaran", [["Tanggal", "Kategori", "Catatan", "Jumlah"], ...r.expenses.map((e) => [e.spent_at, CATEGORY_LABEL[e.category] ?? e.category, e.note ?? "", e.amount])]);
  add("Transaksi", [["No", "Waktu", "Subtotal", "Diskon", "Pajak", "Service", "Total", "Pembayaran"],
    ...r.orderList.map((o) => [o.no, o.time, o.subtotal, o.discount, o.tax, o.service, o.total, o.method])]);
  XLSX.writeFile(wb, `laporan-ghc-${r.fromYmd}.xlsx`);
}

export async function exportPdf(r: Report): Promise<void> {
  const { default: JsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new JsPDF();
  doc.setFontSize(16);
  doc.text("Laporan GH Corner", 14, 16);
  doc.setFontSize(10);
  doc.text(r.label, 14, 22);
  let y = 28;
  const table = (head: string[], body: string[][]) => {
    autoTable(doc, { startY: y, head: [head], body, theme: "grid", styles: { fontSize: 9 }, headStyles: { fillColor: [95, 181, 193] } });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  };
  table(["Laba Rugi", "Jumlah"], [
    ["Penjualan bersih", rp(r.sales)], ["Jumlah transaksi", String(r.orders)], ["Rata-rata transaksi", rp(r.avg)],
    ["HPP bahan baku (estimasi)", rp(r.cogs)], ["Laba kotor", rp(r.grossProfit)],
    ["Biaya operasional", rp(r.opex)], ["Estimasi laba bersih", rp(r.netProfit)],
    ["Pembelian bahan baku (kas)", rp(r.purchases)], ["Pajak", rp(r.tax)], ["Service charge", rp(r.service)],
  ]);
  if (r.byMethod.length > 0) table(["Metode bayar", "Transaksi", "Jumlah"], r.byMethod.map((m) => [METHOD_LABEL[m.method] ?? m.method, String(m.count), rp(m.amount)]));
  if (r.topItems.length > 0) table(["Menu terlaris", "Terjual", "Pendapatan"], r.topItems.map((i) => [i.name, String(i.qty), rp(i.revenue)]));
  if (r.expenses.length > 0) table(["Tanggal", "Kategori", "Catatan / Jumlah"], r.expenses.map((e) => [e.spent_at, CATEGORY_LABEL[e.category] ?? e.category, `${e.note ?? ""} ${rp(e.amount)}`.trim()]));
  doc.save(`laporan-ghc-${r.fromYmd}.pdf`);
}
