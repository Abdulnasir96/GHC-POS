"use client";
import { useEffect, useState } from "react";
import { DEFAULT_PREFS, getPrintPrefs, pairBluetooth, printTest, setPrintPrefs, type PrintPrefs } from "@/lib/print";

const METHODS: { key: PrintPrefs["method"]; title: string; desc: string }[] = [
  { key: "browser", title: "Browser", desc: "Dialog cetak Chrome. Cocok untuk printer USB/LAN/Wi-Fi yang terdaftar di HP atau komputer." },
  { key: "rawbt", title: "RawBT (Android)", desc: "Untuk printer thermal Bluetooth biasa, USB, atau LAN. Pasang aplikasi RawBT dan sambungkan printer di sana." },
  { key: "ble", title: "Bluetooth langsung (BLE)", desc: "Langsung dari Chrome Android, hanya untuk printer yang mendukung Bluetooth LE." },
];

export default function PrinterSettings({ onClose }: { onClose?: () => void }) {
  const [p, setP] = useState<PrintPrefs>(DEFAULT_PREFS);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setP(getPrintPrefs()); }, []);

  function update(patch: Partial<PrintPrefs>) {
    const next = { ...p, ...patch };
    setP(next);
    setPrintPrefs(next);
  }
  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    try { await fn(); setMsg({ text: ok, ok: true }); }
    catch (e) { setMsg({ text: e instanceof Error ? e.message : "Gagal.", ok: false }); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-cocoa">Pengaturan Printer</h3>
        {onClose && <button onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-slate-500">Tutup</button>}
      </div>
      <p className="text-xs text-slate-500">Pengaturan ini tersimpan di perangkat ini saja, sesuai printer yang terhubung ke perangkat tersebut.</p>

      <div className="space-y-2">
        {METHODS.map((m) => (
          <button key={m.key} onClick={() => update({ method: m.key })}
            className={`w-full rounded-xl border p-3 text-left ${p.method === m.key ? "border-brand bg-brand-soft" : "border-slate-200 bg-white"}`}>
            <p className="font-medium text-slate-800">{m.title}</p>
            <p className="text-xs text-slate-500">{m.desc}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {([58, 80] as const).map((w) => (
          <button key={w} onClick={() => update({ width: w })}
            className={`min-h-[44px] rounded-xl text-sm font-medium ${p.width === w ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>
            Kertas {w}mm
          </button>
        ))}
      </div>

      <label className="flex min-h-[44px] items-center justify-between rounded-xl bg-slate-50 px-3">
        <span className="text-sm">Cetak logo di bagian atas struk</span>
        <input type="checkbox" checked={p.logo} onChange={(e) => update({ logo: e.target.checked })} className="h-5 w-5" />
      </label>
      <label className="flex min-h-[44px] items-center justify-between rounded-xl bg-slate-50 px-3">
        <span className="text-sm">Teks tebal (lebih jelas terbaca)</span>
        <input type="checkbox" checked={p.bold} onChange={(e) => update({ bold: e.target.checked })} className="h-5 w-5" />
      </label>
      <div>
        <label className="mb-1 block text-xs text-slate-500" htmlFor="cols">Lebar teks per baris</label>
        <select id="cols" value={p.cols} onChange={(e) => update({ cols: Number(e.target.value) })} className="h-11 w-full rounded-xl border border-slate-300 px-3">
          <option value={0}>Otomatis</option>
          {[20, 24, 26, 28, 30, 32, 36, 40, 42, 48].map((n) => <option key={n} value={n}>{n} kolom</option>)}
        </select>
        <p className="mt-1 text-xs text-slate-500">Mengatur ukuran huruf. Angka lebih kecil berarti huruf lebih besar. Untuk printer RawBT/Bluetooth, angka ini juga menentukan lebar baris.</p>
      </div>
      <div>
        <label className="mb-1 block text-xs text-slate-500" htmlFor="area">Lebar area cetak (metode Browser)</label>
        <select id="area" value={p.areaMm} onChange={(e) => update({ areaMm: Number(e.target.value) })} className="h-11 w-full rounded-xl border border-slate-300 px-3">
          <option value={0}>Otomatis ({p.width === 80 ? 66 : 44} mm)</option>
          {[36, 40, 42, 44, 46, 48, 52, 56, 60, 62, 64, 66, 68, 70, 72].map((n) => <option key={n} value={n}>{n} mm</option>)}
        </select>
        <p className="mt-1 text-xs text-slate-500">Jika sisi kanan atau kiri struk masih terpotong, pilih angka lebih kecil lalu tekan Tes cetak. Di baris &quot;TES LEBAR&quot;, tanda &lt; dan &gt; harus tercetak utuh.</p>
      </div>

      <label className="flex min-h-[44px] items-center justify-between rounded-xl bg-slate-50 px-3">
        <span className="text-sm">Cetak KOT otomatis saat kirim ke dapur</span>
        <input type="checkbox" checked={p.autoKot} onChange={(e) => update({ autoKot: e.target.checked })} className="h-5 w-5" />
      </label>
      <label className="flex min-h-[44px] items-center justify-between rounded-xl bg-slate-50 px-3">
        <span className="text-sm">Cetak struk otomatis setelah bayar</span>
        <input type="checkbox" checked={p.autoReceipt} onChange={(e) => update({ autoReceipt: e.target.checked })} className="h-5 w-5" />
      </label>

      <div className="flex gap-2">
        {p.method === "ble" && (
          <button disabled={busy} onClick={() => act(async () => { const n = await pairBluetooth(); setMsg({ text: `Terpasang: ${n}`, ok: true }); }, "Printer terpasang.")}
            className="h-11 flex-1 rounded-xl bg-slate-100 text-sm font-medium disabled:opacity-60">Pasangkan printer</button>
        )}
        <button disabled={busy} onClick={() => act(printTest, "Perintah cetak dikirim.")}
          className="h-11 flex-1 rounded-xl bg-accent text-sm font-semibold text-white disabled:opacity-60">Tes cetak</button>
      </div>

      {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
    </div>
  );
}
