"use client";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { rupiah } from "@/lib/format";
import { CATEGORY_LABEL, METHOD_LABEL, exportExcel, exportPdf, loadReport, rangeFor, shiftAnchor, ymd, type Period, type Report } from "@/lib/report";

const PERIODS: { key: Period; label: string }[] = [
  { key: "day", label: "Harian" },
  { key: "week", label: "Mingguan" },
  { key: "month", label: "Bulanan" },
];

export default function ReportsPage() {
  const [period, setPeriod] = useState<Period>("day");
  const [anchor, setAnchor] = useState<Date>(() => new Date());
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const key = anchor.getTime();

  useEffect(() => {
    let alive = true;
    setR(null);
    setErr("");
    loadReport(period, new Date(key))
      .then((x) => { if (alive) setR(x); })
      .catch((e: unknown) => { if (alive) setErr(e instanceof Error ? e.message : "Gagal memuat laporan."); });
    return () => { alive = false; };
  }, [period, key]);

  async function doExport(kind: "pdf" | "xlsx") {
    if (!r) return;
    setBusy(true);
    try { if (kind === "pdf") await exportPdf(r); else await exportExcel(r); }
    catch (e) { setErr(e instanceof Error ? e.message : "Export gagal."); }
    finally { setBusy(false); }
  }

  const label = rangeFor(period, anchor).label;
  const maxDay = r ? Math.max(1, ...r.byDay.map((d) => d.sales)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <button key={p.key} onClick={() => setPeriod(p.key)} className={`min-h-[44px] rounded-xl px-4 text-sm font-medium ${period === p.key ? "bg-brand text-white" : "bg-white text-slate-600"}`}>{p.label}</button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setAnchor(shiftAnchor(period, anchor, -1))} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white" aria-label="Sebelumnya"><ChevronLeft size={18} /></button>
          <input type="date" value={ymd(anchor)} onChange={(e) => { const [y, m, d] = e.target.value.split("-").map(Number); if (y) setAnchor(new Date(y, m - 1, d)); }} className="h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm" />
          <button onClick={() => setAnchor(shiftAnchor(period, anchor, 1))} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white" aria-label="Berikutnya"><ChevronRight size={18} /></button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-cocoa">{label}</h2>
        <div className="flex gap-2">
          <button disabled={!r || busy} onClick={() => doExport("pdf")} className="flex h-11 items-center gap-1 rounded-xl bg-white px-4 text-sm font-medium disabled:opacity-50"><Download size={16} /> PDF</button>
          <button disabled={!r || busy} onClick={() => doExport("xlsx")} className="flex h-11 items-center gap-1 rounded-xl bg-white px-4 text-sm font-medium disabled:opacity-50"><Download size={16} /> Excel</button>
        </div>
      </div>

      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {!r && !err && <p className="text-slate-500">Memuat laporan...</p>}

      {r && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Penjualan bersih", rupiah(r.sales), ""], ["Transaksi", String(r.orders), `Rata-rata ${rupiah(r.avg)}`],
              ["HPP (estimasi)", rupiah(r.cogs), "Dari resep menu"], ["Laba kotor", rupiah(r.grossProfit), ""],
              ["Biaya operasional", rupiah(r.opex), "Gaji, operasional, lainnya"], ["Estimasi laba bersih", rupiah(r.netProfit), ""],
              ["Pajak + service", rupiah(r.tax + r.service), "Bukan pendapatan"], ["Beli bahan baku", rupiah(r.purchases), "Arus kas"],
            ].map(([l, v, s]) => (
              <div key={l} className="rounded-card bg-white p-3 shadow-sm">
                <p className="text-xs text-slate-500">{l}</p>
                <p className={`text-lg font-bold ${l === "Estimasi laba bersih" && r.netProfit < 0 ? "text-red-600" : "text-cocoa"}`}>{v}</p>
                {s && <p className="text-[11px] text-slate-400">{s}</p>}
              </div>
            ))}
          </div>

          {period !== "day" && r.byDay.length > 0 && (
            <section className="rounded-card bg-white p-4 shadow-sm">
              <h3 className="mb-3 font-semibold text-cocoa">Penjualan per hari</h3>
              <div className="flex h-36 items-end gap-1 overflow-x-auto">
                {r.byDay.map((d) => (
                  <div key={d.day} className="flex min-w-[22px] flex-1 flex-col items-center justify-end gap-1" title={`${d.day}: ${rupiah(d.sales)}`}>
                    <div className="w-full rounded-t bg-brand" style={{ height: `${Math.max(4, (d.sales / maxDay) * 100)}%` }} />
                    <span className="text-[10px] text-slate-500">{d.day.slice(8)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Block title="Metode pembayaran" empty="Belum ada pembayaran." rows={r.byMethod.map((m) => [METHOD_LABEL[m.method] ?? m.method, `${m.count}x`, rupiah(m.amount)])} />
            <Block title="Menu terlaris" empty="Belum ada penjualan." rows={r.topItems.map((i) => [i.name, `${i.qty}x`, rupiah(i.revenue)])} />
            <Block title="Pengeluaran per kategori" empty="Belum ada pengeluaran." rows={r.expenseByCat.map((e) => [CATEGORY_LABEL[e.category] ?? e.category, "", rupiah(e.amount)])} />
          </div>

          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            Catatan: HPP dihitung dari resep menu dengan harga beli bahan saat ini. Pembelian bahan baku tidak dikurangkan lagi pada laba bersih
            agar tidak terhitung dua kali. Pajak dan service charge tidak dihitung sebagai pendapatan.
          </p>
        </>
      )}
    </div>
  );
}

function Block({ title, rows, empty }: { title: string; rows: string[][]; empty: string }) {
  return (
    <section className="rounded-card bg-white p-4 shadow-sm">
      <h3 className="mb-2 font-semibold text-cocoa">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-slate-400">{empty}</p> : (
        <div className="divide-y divide-slate-100 text-sm">
          {rows.map((row, i) => (
            <div key={i} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 flex-1 truncate">{row[0]}</span>
              <span className="text-slate-500">{row[1]}</span>
              <span className="w-28 text-right font-medium">{row[2]}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
