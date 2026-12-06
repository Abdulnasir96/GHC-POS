"use client";
import { useEffect, useState } from "react";
import { discardFailed, getSyncInfo, listFailed, refreshSyncInfo, retryFailed, subscribeSync, syncNow, type SyncInfo } from "@/lib/offline";

type State = "online" | "offline" | "syncing" | "error";
const LABEL: Record<State, string> = {
  online: "ONLINE – Connected",
  offline: "OFFLINE – Local Mode",
  syncing: "SYNCING – Synchronizing",
  error: "SYNC ERROR – Pending Sync",
};
const COLOR: Record<State, string> = {
  online: "bg-emerald-100 text-emerald-700",
  offline: "bg-slate-200 text-slate-700",
  syncing: "bg-sky-100 text-sky-700",
  error: "bg-red-100 text-red-700",
};

export default function SyncStatus() {
  const [i, setI] = useState<SyncInfo>(getSyncInfo());
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);

  useEffect(() => {
    setI(getSyncInfo());
    const off = subscribeSync(setI);
    void refreshSyncInfo();
    return off;
  }, []);
  useEffect(() => { if (open) listFailed().then(setFailed); }, [open, i]);

  const state: State = i.syncing ? "syncing" : i.failed > 0 || i.lastError ? "error" : !i.online ? "offline" : "online";

  return (
    <>
      <button onClick={() => setOpen(true)} className={`rounded-full px-3 py-1 text-xs font-semibold ${COLOR[state]}`}>
        {LABEL[state]}{i.pending + i.failed > 0 ? ` · ${i.pending + i.failed}` : ""}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-t-card bg-white p-5 sm:rounded-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-cocoa">Status sinkronisasi</h3>
            <p className="mt-1 text-sm text-slate-600">{LABEL[state]}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Menunggu dikirim</p><p className="text-xl font-bold">{i.pending}</p></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Gagal</p><p className="text-xl font-bold">{i.failed}</p></div>
            </div>
            {i.lastError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{i.lastError}</p>}
            {failed.length > 0 && (
              <ul className="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-xl bg-red-50 p-3 text-xs text-red-700">
                {failed.slice(0, 5).map((f, n) => <li key={n}>{f}</li>)}
              </ul>
            )}
            <div className="mt-4 grid gap-2">
              <button onClick={() => { void syncNow(); }} disabled={!i.online || i.syncing} className="h-12 rounded-xl bg-brand font-semibold text-white disabled:opacity-50">Sinkronkan sekarang</button>
              {i.failed > 0 && (
                <>
                  <button onClick={() => { void retryFailed(); }} className="h-11 rounded-xl bg-slate-100 text-sm font-medium">Coba lagi yang gagal</button>
                  <button onClick={async () => { if (window.confirm("Buang data yang gagal? Transaksi terkait akan hilang dari antrean dan tidak bisa dikembalikan.")) await discardFailed(); }} className="h-11 rounded-xl bg-red-50 text-sm font-medium text-red-700">Buang yang gagal</button>
                </>
              )}
              <button onClick={() => setOpen(false)} className="h-11 rounded-xl text-sm text-slate-500">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
