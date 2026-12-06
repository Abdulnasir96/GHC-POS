"use client";
import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { CATEGORY_LABEL, loadReport, ymd, type Report } from "@/lib/report";

const field = "h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand";

export default function FinancePage() {
  const [month, setMonth] = useState(() => ymd(new Date()).slice(0, 7));
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [f, setF] = useState({ category: "operasional", amount: "", note: "", date: ymd(new Date()) });

  const load = useCallback(async () => {
    const [y, m] = month.split("-").map(Number);
    if (!y) return;
    try {
      setErr("");
      setR(await loadReport("month", new Date(y, m - 1, 1)));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal memuat data.");
    }
  }, [month]);
  useEffect(() => { setR(null); load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const amount = Math.round(Number(f.amount));
    if (!amount || amount <= 0) { setMsg({ text: "Jumlah harus lebih dari 0.", ok: false }); return; }
    setBusy(true);
    setMsg(null);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("expenses").insert({
      category: f.category, amount, note: f.note.trim() || null, spent_at: f.date, created_by: u.user?.id ?? null,
    });
    setBusy(false);
    if (error) { setMsg({ text: error.message, ok: false }); return; }
    setF({ ...f, amount: "", note: "" });
    setMsg({ text: "Pengeluaran dicatat.", ok: true });
    load();
  }

  async function del(id: string) {
    if (!window.confirm("Hapus pengeluaran ini?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) setMsg({ text: error.message, ok: false });
    else load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-cocoa">Keuangan</h2>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Pemasukan (total diterima)", r ? rupiah(r.gross) : "..."], ["Total pengeluaran", r ? rupiah(r.totalExpenses) : "..."],
          ["Selisih kas", r ? rupiah(r.gross - r.totalExpenses) : "..."], ["Estimasi laba bersih", r ? rupiah(r.netProfit) : "..."],
        ].map(([l, v]) => (
          <div key={l} className="rounded-card bg-white p-3 shadow-sm"><p className="text-xs text-slate-500">{l}</p><p className="text-lg font-bold text-cocoa">{v}</p></div>
        ))}
      </div>
      <p className="text-xs text-slate-500">Laporan laba rugi lengkap dan export PDF/Excel ada di menu Reports.</p>

      <form onSubmit={add} className="grid gap-2 rounded-card bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={field}>
          {Object.entries(CATEGORY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input type="number" inputMode="numeric" min={1} placeholder="Jumlah (Rp)" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required className={field} />
        <input placeholder="Catatan (mis. listrik, gaji Barok)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={field} />
        <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required className={field} />
        <button disabled={busy} className="h-11 rounded-xl bg-accent font-semibold text-white disabled:opacity-60">{busy ? "Menyimpan..." : "Catat pengeluaran"}</button>
      </form>
      {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}

      {r && r.expenseByCat.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {r.expenseByCat.map((c) => (
            <span key={c.category} className="rounded-full bg-white px-3 py-1 text-sm shadow-sm">{CATEGORY_LABEL[c.category] ?? c.category}: <b>{rupiah(c.amount)}</b></span>
          ))}
        </div>
      )}

      {r && (r.expenses.length === 0 ? (
        <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada pengeluaran bulan ini.</p>
      ) : (
        <div className="divide-y divide-slate-100 rounded-card bg-white shadow-sm">
          {[...r.expenses].reverse().map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{CATEGORY_LABEL[e.category] ?? e.category}{e.note ? ` · ${e.note}` : ""}</p>
                <p className="text-xs text-slate-500">{new Date(e.spent_at + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</p>
              </div>
              <div className="flex items-center gap-3">
                <p className="font-semibold text-red-600">-{rupiah(e.amount)}</p>
                <button onClick={() => del(e.id)} className="text-slate-400" aria-label="Hapus"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
