"use client";
import { useState } from "react";
import { exportBackup } from "@/lib/backup";

export default function BackupPanel() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const n = await exportBackup();
      setMsg({ text: `Backup selesai (${n} baris). Simpan file di tempat aman, misalnya Google Drive.`, ok: true });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Backup gagal.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-card bg-white p-5 shadow-sm">
      <h3 className="text-lg font-semibold text-cocoa">Backup data</h3>
      <p className="mt-1 text-xs text-slate-500">
        Mengunduh seluruh data (menu, pesanan, pembayaran, stok, pengeluaran) ke satu file JSON. Lakukan secara rutin, misalnya tiap akhir pekan.
        Cara memulihkan ada di docs/BACKUP-RECOVERY.md.
      </p>
      <button onClick={run} disabled={busy} className="mt-3 h-12 w-full rounded-xl bg-brand font-semibold text-white disabled:opacity-60">
        {busy ? "Menyiapkan backup..." : "Unduh backup (JSON)"}
      </button>
      {msg && <p role="status" className={`mt-3 rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
    </div>
  );
}
