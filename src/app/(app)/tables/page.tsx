"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { durasi, rupiah } from "@/lib/format";
import { commitLocal, hasPending, listLocalOrders, loadTables, syncNow } from "@/lib/offline";

type Status = "available" | "occupied" | "reserved" | "cleaning";
type TableRow = { id: string; number: string; capacity: number; status: Status; occupied_since: string | null };

const STYLE: Record<Status, { label: string; box: string; dot: string }> = {
  available: { label: "Available", box: "border-emerald-300 bg-emerald-50", dot: "bg-emerald-500" },
  occupied: { label: "Occupied", box: "border-red-300 bg-red-50", dot: "bg-red-500" },
  reserved: { label: "Reserved", box: "border-yellow-300 bg-yellow-50", dot: "bg-yellow-400" },
  cleaning: { label: "Cleaning", box: "border-slate-300 bg-slate-100", dot: "bg-slate-400" },
};

export default function TablesPage() {
  const [tables, setTables] = useState<TableRow[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [num, setNum] = useState("");
  const [cap, setCap] = useState("4");
  const [msg, setMsg] = useState("");
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    const r = await loadTables();
    setTables(r.tables as TableRow[]);
    const sums: Record<string, number> = {};
    if (!r.offline) {
      const { data } = await supabase.from("orders").select("table_id,total").in("status", ["open", "held", "sent"]).not("table_id", "is", null);
      ((data ?? []) as { table_id: string; total: number }[]).forEach((x) => {
        sums[x.table_id] = (sums[x.table_id] ?? 0) + Number(x.total);
      });
    }
    for (const lo of await listLocalOrders()) {
      if (lo.tableId && (r.offline || (await hasPending(lo.id)))) sums[lo.tableId] = lo.total;
    }
    setTotals(sums);
    setOffline(r.offline);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: p } = await supabase.from("profiles").select("role_key").eq("id", data.user.id).single();
      setIsAdmin(p?.role_key === "admin");
    });
    const tick = setInterval(() => setNow(Date.now()), 30000);
    const ch = supabase
      .channel("tables-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "tables" }, () => { load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => { load(); })
      .subscribe();
    return () => { clearInterval(tick); supabase.removeChannel(ch); };
  }, [load]);

  async function setStatus(id: string, status: Status) {
    await commitLocal({
      ops: [{
        group: "misc:tables", kind: "update", table: "tables", match: { id },
        patch: { status, occupied_since: status === "occupied" ? new Date().toISOString() : null },
      }],
    });
    void syncNow();
    load();
  }

  async function addTable(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("tables").insert({ number: num.trim(), capacity: Number(cap) || 4 });
    if (error) setMsg(error.message.includes("duplicate") ? "Nomor meja sudah ada." : error.message);
    else { setNum(""); setMsg(""); load(); }
  }

  if (loading) return <p className="text-slate-500">Memuat meja...</p>;

  return (
    <div className="space-y-4">
      {offline && <p className="rounded-xl bg-slate-200 p-3 text-sm text-slate-700">Mode offline: menampilkan data tersimpan di perangkat. Perubahan akan dikirim saat online.</p>}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {(Object.keys(STYLE) as Status[]).map((s) => (
          <span key={s} className="flex items-center gap-2"><i className={`h-3 w-3 rounded-full ${STYLE[s].dot}`} /> {STYLE[s].label}</span>
        ))}
      </div>

      {isAdmin && (
        <form onSubmit={addTable} className="flex flex-wrap items-end gap-2 rounded-card bg-white p-4 shadow-sm">
          <div>
            <label className="block text-xs text-slate-500" htmlFor="n">Nomor meja</label>
            <input id="n" value={num} onChange={(e) => setNum(e.target.value)} required className="h-11 w-28 rounded-xl border border-slate-300 px-3" />
          </div>
          <div>
            <label className="block text-xs text-slate-500" htmlFor="c">Kursi</label>
            <input id="c" type="number" min={1} value={cap} onChange={(e) => setCap(e.target.value)} className="h-11 w-20 rounded-xl border border-slate-300 px-3" />
          </div>
          <button className="flex h-11 items-center gap-1 rounded-xl bg-brand px-4 font-medium text-white"><Plus size={16} /> Tambah meja</button>
          {msg && <p className="w-full text-sm text-red-600">{msg}</p>}
        </form>
      )}

      {tables.length === 0 ? (
        <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada meja. Jalankan stage4.sql{isAdmin ? " atau tambahkan meja di atas." : "."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {tables.map((t) => {
            const st = STYLE[t.status];
            const openable = t.status === "available" || t.status === "occupied" || t.status === "reserved";
            const body = (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xl font-bold text-cocoa">{t.number}</span>
                  <i className={`h-3 w-3 rounded-full ${st.dot}`} />
                </div>
                <p className="text-xs text-slate-500">{t.capacity} kursi · {st.label}</p>
                {t.status === "occupied" && (
                  <p className="mt-2 text-sm font-semibold">{rupiah(totals[t.id] ?? 0)} <span className="font-normal text-slate-500">· {durasi(t.occupied_since, now)}</span></p>
                )}
              </>
            );
            return (
              <div key={t.id} className={`flex flex-col rounded-card border-2 p-3 ${st.box}`}>
                {openable ? (
                  <Link href={`/pos?table=${t.id}`} className="block min-h-[64px]">{body}</Link>
                ) : (
                  <div className="min-h-[64px]">{body}</div>
                )}
                {t.status === "available" && (
                  <button onClick={() => setStatus(t.id, "reserved")} className="mt-2 min-h-[40px] rounded-lg bg-white text-sm text-slate-700">Reservasi</button>
                )}
                {t.status === "reserved" && (
                  <button onClick={() => setStatus(t.id, "available")} className="mt-2 min-h-[40px] rounded-lg bg-white text-sm text-slate-700">Batalkan reservasi</button>
                )}
                {t.status === "cleaning" && (
                  <button onClick={() => setStatus(t.id, "available")} className="mt-2 min-h-[40px] rounded-lg bg-white text-sm text-slate-700">Selesai dibersihkan</button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
