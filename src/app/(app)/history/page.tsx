"use client";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { printReceipt } from "@/lib/print";
import { METHOD_LABEL, ymd } from "@/lib/report";

type Row = {
  id: string; order_no: string | null; total: number; paid_at: string | null; type: string;
  tables: { number: string } | null; profiles: { full_name: string } | null;
  payments: { method: string }[]; order_items: { name: string; qty: number; unit_price: number }[];
};
const TYPE: Record<string, string> = { dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery" };

export default function HistoryPage() {
  const [day, setDay] = useState(() => ymd(new Date()));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [y, m, d] = day.split("-").map(Number);
    if (!y) return;
    setLoading(true);
    setErr("");
    const from = new Date(y, m - 1, d);
    const to = new Date(y, m - 1, d + 1);
    const { data, error } = await supabase
      .from("orders")
      .select("id,order_no,total,paid_at,type,tables(number),profiles(full_name),payments(method),order_items(name,qty,unit_price)")
      .eq("status", "paid").gte("paid_at", from.toISOString()).lt("paid_at", to.toISOString())
      .order("paid_at", { ascending: false }).limit(200);
    if (error) setErr(navigator.onLine ? error.message : "Riwayat membutuhkan koneksi internet.");
    setRows(((data ?? []) as unknown as Row[]).map((r) => ({ ...r, total: Number(r.total) })));
    setLoading(false);
  }, [day]);
  useEffect(() => { load(); }, [load]);

  function shift(n: number) {
    const [y, m, d] = day.split("-").map(Number);
    setDay(ymd(new Date(y, m - 1, d + n)));
  }

  const sum = rows.reduce((s, r) => s + r.total, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        <button onClick={() => shift(-1)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white" aria-label="Hari sebelumnya"><ChevronLeft size={18} /></button>
        <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
        <button onClick={() => shift(1)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white" aria-label="Hari berikutnya"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-card bg-white p-3 shadow-sm"><p className="text-xs text-slate-500">Transaksi</p><p className="text-lg font-bold text-cocoa">{rows.length}</p></div>
        <div className="rounded-card bg-white p-3 shadow-sm"><p className="text-xs text-slate-500">Total</p><p className="text-lg font-bold text-cocoa">{rupiah(sum)}</p></div>
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {loading ? <p className="text-slate-500">Memuat riwayat...</p> : rows.length === 0 ? (
        <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada transaksi pada tanggal ini.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="rounded-card bg-white p-3 shadow-sm">
              <button onClick={() => setOpen(open === r.id ? null : r.id)} className="flex w-full items-center justify-between gap-2 text-left">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.order_no ?? "-"}</p>
                  <p className="text-xs text-slate-500">
                    {r.paid_at ? new Date(r.paid_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : ""}
                    {" · "}{r.tables?.number ? `Meja ${r.tables.number}` : TYPE[r.type] ?? r.type}
                    {" · "}{r.payments.map((p) => METHOD_LABEL[p.method] ?? p.method).join(", ")}
                    {r.profiles?.full_name ? ` · ${r.profiles.full_name}` : ""}
                  </p>
                </div>
                <p className="font-bold text-cocoa">{rupiah(r.total)}</p>
              </button>
              {open === r.id && (
                <div className="mt-3 border-t border-slate-100 pt-3 text-sm">
                  {r.order_items.map((i, n) => (
                    <div key={n} className="flex justify-between py-0.5"><span>{i.qty}x {i.name}</span><span className="text-slate-500">{rupiah(i.qty * Number(i.unit_price))}</span></div>
                  ))}
                  <button onClick={() => printReceipt(r.id).catch((e: unknown) => setErr(e instanceof Error ? e.message : "Cetak gagal."))}
                    className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand font-medium text-white"><Printer size={16} /> Cetak ulang struk</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
