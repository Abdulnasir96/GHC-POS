"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import PrinterSettings from "@/components/PrinterSettings";
import BackupPanel from "@/components/BackupPanel";

type S = {
  restaurant_name: string; address: string; phone: string; receipt_footer: string;
  tax_percent: number; service_percent: number; order_prefix: string;
};
const EMPTY: S = { restaurant_name: "", address: "", phone: "", receipt_footer: "", tax_percent: 0, service_percent: 0, order_prefix: "GHC" };

export default function SettingsPage() {
  const [s, setS] = useState<S>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("settings")
        .select("restaurant_name,address,phone,receipt_footer,tax_percent,service_percent,order_prefix").eq("id", 1).single();
      if (data) {
        const d = data as Record<string, string | number | null>;
        setS({
          restaurant_name: String(d.restaurant_name ?? ""), address: String(d.address ?? ""), phone: String(d.phone ?? ""),
          receipt_footer: String(d.receipt_footer ?? ""), tax_percent: Number(d.tax_percent ?? 0),
          service_percent: Number(d.service_percent ?? 0), order_prefix: String(d.order_prefix ?? "GHC"),
        });
      }
      setLoading(false);
    })();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.from("settings").update({
      restaurant_name: s.restaurant_name.trim(), address: s.address.trim(), phone: s.phone.trim(),
      receipt_footer: s.receipt_footer.trim(), tax_percent: s.tax_percent, service_percent: s.service_percent,
      order_prefix: s.order_prefix.trim() || "GHC",
    }).eq("id", 1);
    setMsg(error ? { text: error.message, ok: false } : { text: "Pengaturan disimpan.", ok: true });
    setBusy(false);
  }

  if (loading) return <p className="text-slate-500">Memuat pengaturan...</p>;
  const input = "h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={save} className="space-y-3 rounded-card bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-cocoa">Restoran & Struk</h2>
        <div><label className="text-xs text-slate-500">Nama restoran</label><input className={input} value={s.restaurant_name} onChange={(e) => setS({ ...s, restaurant_name: e.target.value })} required /></div>
        <div><label className="text-xs text-slate-500">Alamat</label><input className={input} value={s.address} onChange={(e) => setS({ ...s, address: e.target.value })} /></div>
        <div><label className="text-xs text-slate-500">Nomor telepon</label><input className={input} value={s.phone} onChange={(e) => setS({ ...s, phone: e.target.value })} inputMode="tel" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-xs text-slate-500">Pajak (%)</label><input className={input} type="number" min={0} step="0.5" value={s.tax_percent} onChange={(e) => setS({ ...s, tax_percent: Number(e.target.value) || 0 })} /></div>
          <div><label className="text-xs text-slate-500">Service charge (%)</label><input className={input} type="number" min={0} step="0.5" value={s.service_percent} onChange={(e) => setS({ ...s, service_percent: Number(e.target.value) || 0 })} /></div>
        </div>
        <div><label className="text-xs text-slate-500">Awalan nomor transaksi</label><input className={input} value={s.order_prefix} onChange={(e) => setS({ ...s, order_prefix: e.target.value })} maxLength={6} /></div>
        <div><label className="text-xs text-slate-500">Teks bawah struk</label><input className={input} value={s.receipt_footer} onChange={(e) => setS({ ...s, receipt_footer: e.target.value })} /></div>
        {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <button disabled={busy} className="h-12 w-full rounded-xl bg-accent font-semibold text-white disabled:opacity-60">{busy ? "Menyimpan..." : "Simpan"}</button>
      </form>
      <div className="space-y-4">
        <div className="rounded-card bg-white p-5 shadow-sm"><PrinterSettings /></div>
        <BackupPanel />
      </div>
    </div>
  );
}
