"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { METHOD_LABEL, loadReport, rangeFor, ymd, type Period, type Report } from "@/lib/report";

type Ing = { id: string; name: string; unit: string; stock: number; min_stock: number; unit_cost: number };
type Move = { id: string; type: string; qty: number; created_at: string; ingredients: { name: string; unit: string } | null };
type Data = { d: Report; w: Report; m: Report; ings: Ing[]; moves: Move[]; tablesTotal: number; tablesBusy: number };

const COLORS = ["#E8453C", "#F5A93A", "#7C8CF8", "#34D399", "#94A3B8"];
const TICK = { fontSize: 11, fill: "#9CA3AF" };
const TIP = { contentStyle: { background: "#2A2A2D", border: "none", borderRadius: 12, color: "#fff" }, itemStyle: { color: "#fff" }, labelStyle: { color: "#fff" } };
const MOVE_LABEL: Record<string, string> = { in: "Masuk", out: "Keluar", waste: "Waste", adjust: "Koreksi", sale: "Terjual" };
const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 3 });
const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}jt` : v >= 1e3 ? `${Math.round(v / 1e3)}rb` : String(v));

function series(period: Period, rep: Report, now: Date): { label: string; sales: number }[] {
  const { from, to } = rangeFor(period, now);
  const map = new Map(rep.byDay.map((x) => [x.day, x.sales] as const));
  const out: { label: string; sales: number }[] = [];
  for (const d = new Date(from); d < to; d.setDate(d.getDate() + 1)) {
    out.push({
      label: period === "week" ? d.toLocaleDateString("id-ID", { weekday: "short" }) : String(d.getDate()),
      sales: map.get(ymd(d)) ?? 0,
    });
  }
  return out;
}

export default function DashboardPage() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"week" | "month">("week");
  const [spin, setSpin] = useState(false);

  const load = useCallback(async () => {
    setSpin(true);
    try {
      const now = new Date();
      const [d, w, m, ing, mv, tb] = await Promise.all([
        loadReport("day", now), loadReport("week", now), loadReport("month", now),
        supabase.from("ingredients").select("id,name,unit,stock,min_stock,unit_cost"),
        supabase.from("stock_movements").select("id,type,qty,created_at,ingredients(name,unit)").order("created_at", { ascending: false }).limit(6),
        supabase.from("tables").select("status"),
      ]);
      const tables = (tb.data ?? []) as { status: string }[];
      setData({
        d, w, m,
        ings: ((ing.data ?? []) as Ing[]).map((x) => ({ ...x, stock: Number(x.stock), min_stock: Number(x.min_stock), unit_cost: Number(x.unit_cost) })),
        moves: ((mv.data ?? []) as unknown as Move[]).map((x) => ({ ...x, qty: Number(x.qty) })),
        tablesTotal: tables.length, tablesBusy: tables.filter((t) => t.status === "occupied").length,
      });
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal memuat dashboard.");
    } finally {
      setSpin(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  if (err && !data) return <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>;
  if (!data) return <p className="text-slate-500">Memuat dashboard...</p>;

  const { d, w, m, ings, moves } = data;
  const now = new Date();
  const chart = mode === "week" ? series("week", w, now) : series("month", m, now);
  const pie = m.byMethod.map((x) => ({ name: METHOD_LABEL[x.method] ?? x.method, value: x.amount }));
  const out = ings.filter((i) => i.stock <= 0);
  const low = ings.filter((i) => i.stock > 0 && i.stock <= i.min_stock);
  const toBuy = ings.filter((i) => i.stock <= i.min_stock).sort((a, b) => a.stock / (a.min_stock || 1) - b.stock / (b.min_stock || 1)).slice(0, 5);
  const value = ings.reduce((s, i) => s + Math.max(i.stock, 0) * i.unit_cost, 0);

  const cards: [string, string, string][] = [
    ["Penjualan hari ini", rupiah(d.sales), `${d.orders} transaksi`],
    ["Penjualan minggu ini", rupiah(w.sales), `${w.orders} transaksi`],
    ["Penjualan bulan ini", rupiah(m.sales), `${m.orders} transaksi`],
    ["Rata-rata transaksi", rupiah(m.avg), "Bulan ini"],
    ["Pengeluaran bulan ini", rupiah(m.totalExpenses), ""],
    ["Laba kotor", rupiah(m.grossProfit), "Bulan ini"],
    ["Estimasi laba bersih", rupiah(m.netProfit), "Bulan ini"],
    ["Meja terisi", `${data.tablesBusy} / ${data.tablesTotal}`, "Saat ini"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-cocoa">Ringkasan</h2>
        <button onClick={load} className="flex h-10 items-center gap-2 rounded-xl bg-white px-3 text-sm text-slate-600 shadow-sm">
          <RefreshCw size={14} className={spin ? "animate-spin" : ""} /> Muat ulang
        </button>
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([l, v, s]) => (
          <div key={l} className="rounded-card bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{l}</p>
            <p className={`mt-1 text-xl font-bold ${l === "Estimasi laba bersih" && m.netProfit < 0 ? "text-red-600" : "text-cocoa"}`}>{v}</p>
            {s && <p className="text-[11px] text-slate-400">{s}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="rounded-card bg-white p-4 shadow-sm lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-cocoa">Grafik penjualan</h3>
            <div className="flex gap-1">
              {(["week", "month"] as const).map((k) => (
                <button key={k} onClick={() => setMode(k)} className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${mode === k ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>
                  {k === "week" ? "Minggu ini" : "Bulan ini"}
                </button>
              ))}
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} interval={mode === "month" ? 2 : 0} />
                <YAxis tick={TICK} axisLine={false} tickLine={false} width={40} tickFormatter={(v: number) => short(v)} />
                <Tooltip {...TIP} formatter={(v) => rupiah(Number(v))} />
                <Bar dataKey="sales" name="Penjualan" fill="#E8453C" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-card bg-white p-4 shadow-sm">
          <h3 className="mb-2 font-semibold text-cocoa">Metode pembayaran</h3>
          {pie.length === 0 ? <p className="py-10 text-center text-sm text-slate-400">Belum ada pembayaran bulan ini.</p> : (
            <>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pie} dataKey="value" nameKey="name" innerRadius={40} outerRadius={70}>
                      {pie.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip {...TIP} formatter={(v) => rupiah(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {pie.map((p, i) => (
                  <li key={p.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><i className="h-3 w-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{p.name}</span>
                    <span className="font-medium">{rupiah(p.value)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="rounded-card bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold text-cocoa">Menu terlaris bulan ini</h3>
          <Link href="/reports" className="text-sm font-medium text-brand-dark">Laporan lengkap</Link>
        </div>
        {m.topItems.length === 0 ? <p className="py-4 text-sm text-slate-400">Belum ada penjualan bulan ini.</p> : (
          <div className="space-y-2">
            {m.topItems.slice(0, 5).map((i) => (
              <div key={i.name}>
                <div className="flex justify-between text-sm"><span className="truncate">{i.name}</span><span className="text-slate-500">{i.qty}x · {rupiah(i.revenue)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-accent" style={{ width: `${(i.qty / m.topItems[0].qty) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}
      </section>

      <h2 className="pt-2 text-lg font-semibold text-cocoa">Stok dapur</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Total bahan", String(ings.length)], ["Stok tersedia", String(ings.length - out.length - low.length)],
          ["Stok menipis", String(low.length)], ["Stok habis", String(out.length)], ["Nilai persediaan", rupiah(value)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-card bg-white p-3 shadow-sm"><p className="text-xs text-slate-500">{l}</p><p className="text-lg font-bold text-cocoa">{v}</p></div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-card bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold text-cocoa">Perlu dibeli</h3>
            <Link href="/inventory" className="text-sm font-medium text-brand-dark">Buka inventory</Link>
          </div>
          {toBuy.length === 0 ? <p className="py-4 text-sm text-slate-400">Semua stok aman.</p> : (
            <div className="divide-y divide-slate-100 text-sm">
              {toBuy.map((i) => (
                <div key={i.id} className="flex items-center justify-between py-2">
                  <span className="truncate">{i.name}</span>
                  <span className={i.stock <= 0 ? "font-semibold text-red-600" : "font-semibold text-amber-600"}>{num(i.stock)} / {num(i.min_stock)} {i.unit}</span>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="rounded-card bg-white p-4 shadow-sm">
          <h3 className="mb-2 font-semibold text-cocoa">Riwayat stok terbaru</h3>
          {moves.length === 0 ? <p className="py-4 text-sm text-slate-400">Belum ada pergerakan stok.</p> : (
            <div className="divide-y divide-slate-100 text-sm">
              {moves.map((x) => (
                <div key={x.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0 truncate">{x.ingredients?.name ?? "-"} <i className="text-xs text-slate-400">{MOVE_LABEL[x.type] ?? x.type}</i></span>
                  <span className={`font-semibold ${x.qty >= 0 ? "text-emerald-600" : "text-red-600"}`}>{x.qty >= 0 ? "+" : ""}{num(x.qty)} {x.ingredients?.unit ?? ""}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
