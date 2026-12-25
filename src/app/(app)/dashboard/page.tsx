"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Armchair, ArrowDownRight, ArrowUpRight, BarChart3, Boxes, CheckCircle2, ChefHat, Package, RefreshCw, ShoppingCart, TrendingUp, Wallet,
} from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { METHOD_LABEL, loadReport, rangeFor, ymd, type Period, type Report } from "@/lib/report";

type Ing = { id: string; name: string; unit: string; stock: number; min_stock: number; unit_cost: number };
type Move = { id: string; type: string; qty: number; created_at: string; ingredients: { name: string; unit: string } | null };
type Data = { d: Report; y: Report; w: Report; m: Report; ings: Ing[]; moves: Move[]; tablesTotal: number; tablesBusy: number };

const COLORS = ["#12853F", "#F5A93A", "#38BDF8", "#A78BFA", "#94A3B8"];
const TICK = { fontSize: 11, fill: "#8A9C92" };
const TIP = { contentStyle: { background: "#15231C", border: "none", borderRadius: 12, color: "#fff" }, itemStyle: { color: "#fff" }, labelStyle: { color: "#fff" } };
const MOVE_LABEL: Record<string, string> = { in: "Masuk", out: "Keluar", waste: "Waste", adjust: "Koreksi", sale: "Terjual" };
const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 3 });
const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}jt` : v >= 1e3 ? `${Math.round(v / 1e3)}rb` : String(v));

function series(period: Period, rep: Report, now: Date): { label: string; sales: number }[] {
  const { from, to } = rangeFor(period, now);
  const map = new Map(rep.byDay.map((x) => [x.day, x.sales] as const));
  const out: { label: string; sales: number }[] = [];
  for (const d = new Date(from); d < to; d.setDate(d.getDate() + 1)) {
    out.push({ label: period === "week" ? d.toLocaleDateString("id-ID", { weekday: "short" }) : String(d.getDate()), sales: map.get(ymd(d)) ?? 0 });
  }
  return out;
}

function Ring({ value, size = 84, stroke = 10, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(Math.max(value, 0), 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: "var(--soft3)" }} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ stroke: "var(--brand)" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-lg font-bold text-cocoa">{children}</div>
    </div>
  );
}

function Tile({ icon: Icon, tint, label, value }: { icon: LucideIcon; tint: string; label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-white p-4 shadow-sm">
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${tint}`}><Icon size={20} /></span>
      <p className="mt-3 text-xl font-bold text-cocoa">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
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
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      const [d, y, w, m, ing, mv, tb] = await Promise.all([
        loadReport("day", now), loadReport("day", yest), loadReport("week", now), loadReport("month", now),
        supabase.from("ingredients").select("id,name,unit,stock,min_stock,unit_cost"),
        supabase.from("stock_movements").select("id,type,qty,created_at,ingredients(name,unit)").order("created_at", { ascending: false }).limit(6),
        supabase.from("tables").select("status"),
      ]);
      const tables = (tb.data ?? []) as { status: string }[];
      setData({
        d, y, w, m,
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

  const { d, y, w, m, ings, moves } = data;
  const now = new Date();
  const chart = mode === "week" ? series("week", w, now) : series("month", m, now);
  const pie = m.byMethod.map((x) => ({ name: METHOD_LABEL[x.method] ?? x.method, value: x.amount }));
  const out = ings.filter((i) => i.stock <= 0);
  const low = ings.filter((i) => i.stock > 0 && i.stock <= i.min_stock);
  const toBuy = ings.filter((i) => i.stock <= i.min_stock).sort((a, b) => a.stock / (a.min_stock || 1) - b.stock / (b.min_stock || 1)).slice(0, 5);
  const value = ings.reduce((s, i) => s + Math.max(i.stock, 0) * i.unit_cost, 0);
  const delta = y.sales > 0 ? ((d.sales - y.sales) / y.sales) * 100 : null;
  const margin = m.sales > 0 ? Math.round((m.grossProfit / m.sales) * 100) : 0;
  const stockOk = ings.length > 0 ? Math.round(((ings.length - out.length - low.length) / ings.length) * 100) : 100;

  const quick: { href: string; label: string; icon: LucideIcon; tint: string }[] = [
    { href: "/pos", label: "Kasir", icon: ShoppingCart, tint: "bg-emerald-100 text-emerald-700" },
    { href: "/tables", label: "Meja", icon: Armchair, tint: "bg-sky-100 text-sky-700" },
    { href: "/kitchen", label: "Dapur", icon: ChefHat, tint: "bg-amber-100 text-amber-700" },
    { href: "/products", label: "Menu", icon: Package, tint: "bg-red-100 text-red-600" },
    { href: "/inventory", label: "Stok", icon: Boxes, tint: "bg-emerald-100 text-emerald-700" },
    { href: "/reports", label: "Laporan", icon: BarChart3, tint: "bg-sky-100 text-sky-700" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-cocoa">Ringkasan</h2>
        <button onClick={load} className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm text-slate-600 shadow-sm">
          <RefreshCw size={14} className={spin ? "animate-spin" : ""} /> Muat ulang
        </button>
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1FA654] to-[#0B5E2C] p-5 text-white shadow-lg">
        <span className="absolute -right-8 -top-8 h-36 w-36 rounded-full bg-[rgba(255,255,255,0.12)]" />
        <span className="absolute -bottom-10 right-12 h-28 w-28 rounded-full bg-[rgba(255,255,255,0.10)]" />
        <p className="relative text-sm text-white/80">Penjualan hari ini</p>
        <p className="relative mt-1 text-3xl font-bold">{rupiah(d.sales)}</p>
        <div className="relative mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-[rgba(255,255,255,0.2)] px-3 py-1">{d.orders} transaksi</span>
          {delta !== null && (
            <span className="flex items-center gap-1 rounded-full bg-[rgba(255,255,255,0.2)] px-3 py-1">
              {delta >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(Math.round(delta))}% vs kemarin
            </span>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-sm">
          <Ring value={margin}>{margin}%</Ring>
          <div className="min-w-0"><p className="text-sm font-semibold text-cocoa">Margin kotor</p><p className="text-xs text-slate-500">Bulan ini</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-sm">
          <Ring value={stockOk}>{stockOk}%</Ring>
          <div className="min-w-0"><p className="text-sm font-semibold text-cocoa">Stok aman</p><p className="text-xs text-slate-500">{low.length + out.length} bahan perlu dibeli</p></div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={CheckCircle2} tint="bg-emerald-100 text-emerald-700" label="Transaksi bulan ini" value={String(m.orders)} />
        <Tile icon={Armchair} tint="bg-sky-100 text-sky-700" label="Meja terisi" value={`${data.tablesBusy} / ${data.tablesTotal}`} />
        <Tile icon={Wallet} tint="bg-amber-100 text-amber-700" label="Pengeluaran bulan ini" value={rupiah(m.totalExpenses)} />
        <Tile icon={TrendingUp} tint={m.netProfit < 0 ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-700"} label="Estimasi laba bersih" value={rupiah(m.netProfit)} />
      </div>

      <section>
        <h3 className="mb-3 font-bold text-cocoa">Akses cepat</h3>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {quick.map((q) => (
            <Link key={q.href} href={q.href} className="flex flex-col items-center gap-2 rounded-3xl bg-white p-3 text-center text-xs font-medium text-slate-700 shadow-sm">
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${q.tint}`}><q.icon size={22} /></span>
              {q.label}
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="rounded-3xl bg-white p-4 shadow-sm lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-cocoa">Grafik penjualan</h3>
            <div className="flex gap-1">
              {(["week", "month"] as const).map((k) => (
                <button key={k} onClick={() => setMode(k)} className={`min-h-[36px] rounded-full px-3 text-xs font-medium ${mode === k ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>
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
                <Bar dataKey="sales" name="Penjualan" fill="#12853F" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-3xl bg-white p-4 shadow-sm">
          <h3 className="mb-2 font-bold text-cocoa">Metode pembayaran</h3>
          {pie.length === 0 ? <p className="py-10 text-center text-sm text-slate-400">Belum ada pembayaran bulan ini.</p> : (
            <>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pie} dataKey="value" nameKey="name" innerRadius={42} outerRadius={70} stroke="none">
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

      <section className="rounded-3xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-cocoa">Menu terlaris bulan ini</h3>
          <Link href="/reports" className="text-sm font-medium text-brand-dark">Laporan lengkap</Link>
        </div>
        {m.topItems.length === 0 ? <p className="py-4 text-sm text-slate-400">Belum ada penjualan bulan ini.</p> : (
          <div className="space-y-3">
            {m.topItems.slice(0, 5).map((i) => (
              <div key={i.name}>
                <div className="flex justify-between text-sm"><span className="truncate">{i.name}</span><span className="text-slate-500">{i.qty}x · {rupiah(i.revenue)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand" style={{ width: `${(i.qty / m.topItems[0].qty) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}
      </section>

      <h2 className="pt-1 text-lg font-bold text-cocoa">Stok dapur</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={Boxes} tint="bg-emerald-100 text-emerald-700" label="Total bahan" value={String(ings.length)} />
        <Tile icon={Boxes} tint="bg-amber-100 text-amber-700" label="Stok menipis" value={String(low.length)} />
        <Tile icon={Boxes} tint="bg-red-100 text-red-600" label="Stok habis" value={String(out.length)} />
        <Tile icon={Wallet} tint="bg-sky-100 text-sky-700" label="Nilai persediaan" value={rupiah(value)} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-3xl bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-bold text-cocoa">Perlu dibeli</h3>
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
        <section className="rounded-3xl bg-white p-4 shadow-sm">
          <h3 className="mb-2 font-bold text-cocoa">Riwayat stok terbaru</h3>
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
