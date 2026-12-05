"use client";
import { useEffect, useState } from "react";

export type SyncState = "online" | "offline" | "syncing" | "error";
const LABEL: Record<SyncState, string> = {
  online: "ONLINE – Connected",
  offline: "OFFLINE – Local Mode",
  syncing: "SYNCING – Synchronizing",
  error: "SYNC ERROR – Pending Sync",
};
const COLOR: Record<SyncState, string> = {
  online: "bg-emerald-100 text-emerald-700",
  offline: "bg-slate-200 text-slate-700",
  syncing: "bg-sky-100 text-sky-700",
  error: "bg-red-100 text-red-700",
};

export default function SyncStatus({ state }: { state?: SyncState }) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const s: SyncState = state ?? (online ? "online" : "offline");
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${COLOR[s]}`}>{LABEL[s]}</span>;
}
