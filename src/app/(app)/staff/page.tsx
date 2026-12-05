"use client";
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";

type Staff = { id: string; full_name: string; username: string | null; role_key: string; is_active: boolean };
type Stat = { total: number; count: number };

async function callApi(method: "POST" | "PATCH", body: Record<string, unknown>) {
  const res = await fetch("/api/staff", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(json.error ?? "Permintaan gagal.");
}

export default function StaffPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [stats, setStats] = useState<Record<string, Stat>>({});
  const [lastLogin, setLastLogin] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [nu, setNu] = useState({ username: "", full_name: "", password: "", role_key: "staff" });

  const [editId, setEditId] = useState<string | null>(null);
  const [ed, setEd] = useState({ full_name: "", role_key: "staff", password: "" });

  const load = useCallback(async () => {
    const [p, o, l] = await Promise.all([
      supabase.from("profiles").select("id,full_name,username,role_key,is_active").order("created_at"),
      supabase.from("orders").select("cashier_id,total").eq("status", "paid"),
      supabase.from("login_history").select("profile_id,logged_in_at").order("logged_in_at", { ascending: false }).limit(500),
    ]);
    setStaff((p.data ?? []) as Staff[]);
    const s: Record<string, Stat> = {};
    ((o.data ?? []) as { cashier_id: string | null; total: number }[]).forEach((r) => {
      if (!r.cashier_id) return;
      const cur = s[r.cashier_id] ?? { total: 0, count: 0 };
      s[r.cashier_id] = { total: cur.total + Number(r.total), count: cur.count + 1 };
    });
    setStats(s);
    const ll: Record<string, string> = {};
    ((l.data ?? []) as { profile_id: string | null; logged_in_at: string }[]).forEach((r) => {
      if (r.profile_id && !ll[r.profile_id]) ll[r.profile_id] = r.logged_in_at;
    });
    setLastLogin(ll);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<void>, okText: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ text: okText, ok: true });
      await load();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Gagal.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    run(async () => {
      await callApi("POST", nu);
      setNu({ username: "", full_name: "", password: "", role_key: "staff" });
      setShowAdd(false);
    }, "Staff berhasil ditambahkan.");
  }

  function openEdit(s: Staff) {
    setEditId(s.id);
    setEd({ full_name: s.full_name, role_key: s.role_key, password: "" });
  }

  function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editId) return;
    const body: Record<string, unknown> = { id: editId, full_name: ed.full_name, role_key: ed.role_key };
    if (ed.password) body.password = ed.password;
    run(async () => {
      await callApi("PATCH", body);
      setEditId(null);
    }, "Data staff diperbarui.");
  }

  const toggle = (s: Staff) =>
    run(() => callApi("PATCH", { id: s.id, is_active: !s.is_active }), s.is_active ? "Akun dinonaktifkan." : "Akun diaktifkan.");

  if (loading) return <p className="text-slate-500">Memuat staff...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-cocoa">Manajemen Staff</h2>
        <button onClick={() => setShowAdd((v) => !v)} className="flex h-11 items-center gap-1 rounded-xl bg-brand px-4 font-medium text-white">
          {showAdd ? <X size={16} /> : <Plus size={16} />} {showAdd ? "Tutup" : "Tambah staff"}
        </button>
      </div>

      {msg && (
        <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>
      )}

      {showAdd && (
        <form onSubmit={submitAdd} className="grid gap-3 rounded-card bg-white p-4 shadow-sm sm:grid-cols-2">
          <input placeholder="Nama lengkap" value={nu.full_name} onChange={(e) => setNu({ ...nu, full_name: e.target.value })} required className="h-11 rounded-xl border border-slate-300 px-3" />
          <input placeholder="Username (huruf kecil)" value={nu.username} onChange={(e) => setNu({ ...nu, username: e.target.value })} autoCapitalize="none" required className="h-11 rounded-xl border border-slate-300 px-3" />
          <input placeholder="Password (min. 8 karakter)" type="password" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} required minLength={8} className="h-11 rounded-xl border border-slate-300 px-3" />
          <select value={nu.role_key} onChange={(e) => setNu({ ...nu, role_key: e.target.value })} className="h-11 rounded-xl border border-slate-300 px-3">
            <option value="staff">Staff / Kasir</option>
            <option value="admin">Admin</option>
          </select>
          <button disabled={busy} className="h-11 rounded-xl bg-accent font-semibold text-white disabled:opacity-60 sm:col-span-2">{busy ? "Menyimpan..." : "Simpan"}</button>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {staff.map((s) => {
          const st = stats[s.id];
          const ll = lastLogin[s.id];
          return (
            <div key={s.id} className="rounded-card bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-cocoa">{s.full_name || "(tanpa nama)"}</p>
                  <p className="text-xs text-slate-500">@{s.username ?? "-"} · {s.role_key === "admin" ? "Admin" : "Staff / Kasir"}</p>
                </div>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${s.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                  {s.is_active ? "Aktif" : "Nonaktif"}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><p className="text-xs text-slate-500">Total penjualan</p><p className="font-semibold">{rupiah(st?.total ?? 0)}</p></div>
                <div><p className="text-xs text-slate-500">Transaksi</p><p className="font-semibold">{st?.count ?? 0}</p></div>
              </div>
              <p className="mt-2 text-xs text-slate-500">Login terakhir: {ll ? new Date(ll).toLocaleString("id-ID") : "belum pernah"}</p>

              {editId === s.id ? (
                <form onSubmit={submitEdit} className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  <input value={ed.full_name} onChange={(e) => setEd({ ...ed, full_name: e.target.value })} placeholder="Nama lengkap" className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
                  <select value={ed.role_key} onChange={(e) => setEd({ ...ed, role_key: e.target.value })} className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
                    <option value="staff">Staff / Kasir</option>
                    <option value="admin">Admin</option>
                  </select>
                  <input type="password" value={ed.password} onChange={(e) => setEd({ ...ed, password: e.target.value })} placeholder="Password baru (kosongkan jika tidak diganti)" className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
                  <div className="flex gap-2">
                    <button disabled={busy} className="h-10 flex-1 rounded-lg bg-brand text-sm font-medium text-white disabled:opacity-60">Simpan</button>
                    <button type="button" onClick={() => setEditId(null)} className="h-10 flex-1 rounded-lg bg-slate-100 text-sm">Batal</button>
                  </div>
                </form>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button onClick={() => openEdit(s)} className="flex h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-slate-100 text-sm"><Pencil size={14} /> Edit</button>
                  <button onClick={() => toggle(s)} disabled={busy} className="h-10 flex-1 rounded-lg bg-slate-100 text-sm disabled:opacity-60">
                    {s.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
