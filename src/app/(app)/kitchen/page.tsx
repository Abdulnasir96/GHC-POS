"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { printKotTicket } from "@/lib/print";
import PrinterButton from "@/components/PrinterButton";

type Status = "new" | "preparing" | "ready" | "completed";
type Station = "kitchen" | "bar";
type Ticket = {
  id: string; station: Station; status: Status; created_at: string;
  items: { name: string; qty: number; note?: string }[];
  orders: { order_no: string | null; type: string; tables: { number: string } | null } | null;
};

const SELECT = "id,station,status,items,created_at,orders(order_no,type,tables(number))";
const NEXT: Record<Status, { to: Status; label: string } | null> = {
  new: { to: "preparing", label: "Mulai Masak" },
  preparing: { to: "ready", label: "Siap Disajikan" },
  ready: { to: "completed", label: "Selesai" },
  completed: null,
};
const BADGE: Record<Status, string> = {
  new: "border-sky-300 bg-sky-50",
  preparing: "border-amber-300 bg-amber-50",
  ready: "border-emerald-300 bg-emerald-50",
  completed: "border-slate-200 bg-white",
};
const LABEL: Record<Status, string> = { new: "New", preparing: "Preparing", ready: "Ready", completed: "Completed" };
const TYPE: Record<string, string> = { dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery" };

export default function KitchenPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [tab, setTab] = useState<"active" | "done">("active");
  const [station, setStation] = useState<"all" | Station>("all");
  const [loading, setLoading] = useState(true);
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState("");
  const [err, setErr] = useState("");
  const audio = useRef<AudioContext | null>(null);
  const soundRef = useRef(false);

  const load = useCallback(async () => {
    const active = tab === "active";
    const { data, error } = await supabase
      .from("kitchen_tickets")
      .select(SELECT)
      .in("status", active ? ["new", "preparing", "ready"] : ["completed"])
      .order("created_at", { ascending: active })
      .limit(60);
    setErr(error ? error.message : "");
    setTickets((data ?? []) as unknown as Ticket[]);
    setLoading(false);
  }, [tab]);

  function beep() {
    const ctx = audio.current;
    if (!ctx || !soundRef.current) return;
    [0, 0.3].forEach((delay) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.2;
      o.connect(g);
      g.connect(ctx.destination);
      o.start(ctx.currentTime + delay);
      o.stop(ctx.currentTime + delay + 0.2);
    });
  }

  function toggleSound() {
    if (!audio.current) audio.current = new AudioContext();
    const next = !sound;
    setSound(next);
    soundRef.current = next;
    if (next) beep();
  }

  useEffect(() => {
    load();
    const poll = setInterval(load, 20000);
    const tick = setInterval(() => setNow(Date.now()), 15000);
    const ch = supabase
      .channel(`kds-${tab}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "kitchen_tickets" }, () => {
        beep();
        setToast("Pesanan baru masuk!");
        setTimeout(() => setToast(""), 4000);
        load();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "kitchen_tickets" }, () => { load(); })
      .subscribe();
    return () => { clearInterval(poll); clearInterval(tick); supabase.removeChannel(ch); };
  }, [load, tab]);

  async function advance(t: Ticket) {
    const n = NEXT[t.status];
    if (!n) return;
    setTickets((cur) => cur.map((x) => (x.id === t.id ? { ...x, status: n.to } : x)));
    await supabase.from("kitchen_tickets").update({ status: n.to, updated_at: new Date().toISOString() }).eq("id", t.id);
    load();
  }

  function reprint(t: Ticket) {
    const label = t.orders?.tables?.number ? `Meja ${t.orders.tables.number}` : TYPE[t.orders?.type ?? ""] ?? "Pesanan";
    printKotTicket({
      orderNo: t.orders?.order_no ?? "", label, station: t.station, time: new Date(t.created_at),
      items: t.items.map((i) => ({ name: i.name, qty: i.qty, note: i.note ?? "" })),
    }).catch((e: unknown) => { setToast(e instanceof Error ? e.message : "Gagal mencetak."); setTimeout(() => setToast(""), 4000); });
  }

  const shown = tickets.filter((t) => station === "all" || t.station === station);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([["active", "Aktif"], ["done", "Selesai"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => { setLoading(true); setTab(k); }}
            className={`min-h-[44px] rounded-xl px-4 text-sm font-medium ${tab === k ? "bg-brand text-white" : "bg-white text-slate-600"}`}>{l}</button>
        ))}
        <span className="mx-1 hidden h-6 w-px bg-slate-300 sm:block" />
        {([["all", "Semua"], ["kitchen", "Dapur"], ["bar", "Bar"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setStation(k)}
            className={`min-h-[44px] rounded-xl px-4 text-sm font-medium ${station === k ? "bg-cocoa text-white" : "bg-white text-slate-600"}`}>{l}</button>
        ))}
        <div className="ml-auto flex gap-2">
          <button onClick={toggleSound} className="flex h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm font-medium text-slate-600 shadow-sm">
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />} Suara {sound ? "aktif" : "mati"}
          </button>
          <PrinterButton />
        </div>
      </div>

      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Gagal memuat pesanan: {err}</p>}
      {toast && <p role="status" className="rounded-xl bg-sky-100 p-3 text-sm font-medium text-sky-800">{toast}</p>}

      {loading ? (
        <p className="text-slate-500">Memuat pesanan...</p>
      ) : shown.length === 0 ? (
        <p className="rounded-card bg-white p-10 text-center text-slate-500">{tab === "active" ? "Belum ada pesanan masuk." : "Belum ada pesanan selesai."}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((t) => {
            const mins = Math.max(0, Math.floor((now - new Date(t.created_at).getTime()) / 60000));
            const late = t.status !== "completed" && mins >= 20 ? "text-red-600" : t.status !== "completed" && mins >= 10 ? "text-amber-600" : "text-slate-500";
            const n = NEXT[t.status];
            return (
              <div key={t.id} className={`rounded-card border-2 p-4 ${BADGE[t.status]}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xl font-bold text-cocoa">{t.orders?.tables?.number ? `Meja ${t.orders.tables.number}` : TYPE[t.orders?.type ?? ""] ?? "Pesanan"}</p>
                    <p className="text-xs text-slate-500">{t.orders?.order_no ?? ""} · {t.station === "bar" ? "Bar" : "Dapur"}</p>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-700">{LABEL[t.status]}</span>
                    <p className={`mt-1 text-sm font-semibold ${late}`}>{mins} menit</p>
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {t.items.map((i, idx) => (
                    <li key={idx} className="text-sm">
                      <span className="font-bold">{i.qty}x</span> {i.name}
                      {i.note && <p className="text-xs font-medium text-red-600">Catatan: {i.note}</p>}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex gap-2">
                  {n && (
                    <button onClick={() => advance(t)} className="h-12 flex-1 rounded-xl bg-accent font-semibold text-white">{n.label}</button>
                  )}
                  <button onClick={() => reprint(t)} className="h-12 rounded-xl bg-white px-4 text-sm font-medium text-slate-600">Cetak</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
