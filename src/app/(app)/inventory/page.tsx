"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";

type Ing = { id: string; name: string; category: string | null; unit: string; stock: number; min_stock: number; unit_cost: number; supplier_id: string | null };
type Sup = { id: string; name: string; phone: string | null; address: string | null };
type Move = { id: string; type: string; qty: number; unit_cost: number | null; note: string | null; created_at: string; ingredients: { name: string; unit: string } | null };
type IForm = { name: string; category: string; unit: string; stock: number; min_stock: number; unit_cost: number; supplier_id: string };
type MForm = { type: "in" | "out" | "waste" | "adjust"; qty: string; unit_cost: number; note: string; expense: boolean };
type Modal = { kind: "ing"; ing: Ing | null } | { kind: "move"; ing: Ing } | null;

const UNITS = ["kg", "gram", "liter", "ml", "pcs"];
const MOVE_LABEL: Record<string, string> = { in: "Masuk", out: "Keluar", waste: "Waste", adjust: "Koreksi", sale: "Terjual" };
const field = "h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand";
const num = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 3 });
const state = (i: Ing) => (i.stock <= 0 ? "out" : i.stock <= i.min_stock ? "low" : "ok");
const EMPTY_I: IForm = { name: "", category: "", unit: "kg", stock: 0, min_stock: 0, unit_cost: 0, supplier_id: "" };

export default function InventoryPage() {
  const [ings, setIngs] = useState<Ing[]>([]);
  const [sups, setSups] = useState<Sup[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [tab, setTab] = useState<"stock" | "buy" | "history" | "supplier">("stock");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [iform, setIform] = useState<IForm>(EMPTY_I);
  const [mform, setMform] = useState<MForm>({ type: "in", qty: "", unit_cost: 0, note: "", expense: true });
  const [sform, setSform] = useState({ name: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    const [i, s, m] = await Promise.all([
      supabase.from("ingredients").select("id,name,category,unit,stock,min_stock,unit_cost,supplier_id").order("name"),
      supabase.from("suppliers").select("id,name,phone,address").order("name"),
      supabase.from("stock_movements").select("id,type,qty,unit_cost,note,created_at,ingredients(name,unit)").order("created_at", { ascending: false }).limit(100),
    ]);
    setIngs(((i.data ?? []) as Ing[]).map((x) => ({ ...x, stock: Number(x.stock), min_stock: Number(x.min_stock), unit_cost: Number(x.unit_cost) })));
    setSups((s.data ?? []) as Sup[]);
    setMoves(((m.data ?? []) as unknown as Move[]).map((x) => ({ ...x, qty: Number(x.qty) })));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setMsg(null);
    try { await fn(); setMsg({ text: ok, ok: true }); setModal(null); await load(); }
    catch (e) { setMsg({ text: e instanceof Error ? e.message : "Gagal.", ok: false }); }
    finally { setBusy(false); }
  }
  const uid = async () => (await supabase.auth.getUser()).data.user?.id ?? null;

  function openIng(ing: Ing | null) {
    setIform(ing ? { name: ing.name, category: ing.category ?? "", unit: ing.unit, stock: ing.stock, min_stock: ing.min_stock, unit_cost: ing.unit_cost, supplier_id: ing.supplier_id ?? "" } : EMPTY_I);
    setModal({ kind: "ing", ing });
  }
  function openMove(ing: Ing) {
    setMform({ type: "in", qty: "", unit_cost: ing.unit_cost, note: "", expense: true });
    setModal({ kind: "move", ing });
  }

  function saveIng(e: React.FormEvent) {
    e.preventDefault();
    if (!modal || modal.kind !== "ing") return;
    const editing = modal.ing;
    run(async () => {
      const payload = {
        name: iform.name.trim(), category: iform.category.trim() || null, unit: iform.unit,
        min_stock: iform.min_stock, unit_cost: iform.unit_cost, supplier_id: iform.supplier_id || null,
      };
      if (editing) {
        const { error } = await supabase.from("ingredients").update(payload).eq("id", editing.id);
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await supabase.from("ingredients").insert(payload).select("id").single();
        if (error || !data) throw new Error(error?.message ?? "Gagal menyimpan bahan.");
        if (iform.stock > 0) {
          const { error: me } = await supabase.from("stock_movements").insert({
            ingredient_id: String(data.id), type: "in", qty: iform.stock, unit_cost: iform.unit_cost, note: "Stok awal", created_by: await uid(),
          });
          if (me) throw new Error(me.message);
        }
      }
    }, "Bahan disimpan.");
  }

  function saveMove(e: React.FormEvent) {
    e.preventDefault();
    if (!modal || modal.kind !== "move") return;
    const ing = modal.ing;
    run(async () => {
      const q = Number(mform.qty);
      if (!q) throw new Error("Jumlah wajib diisi.");
      const delta = mform.type === "in" ? Math.abs(q) : mform.type === "adjust" ? q : -Math.abs(q);
      if (delta < 0 && ing.stock + delta < 0) throw new Error("Stok tidak cukup untuk pengurangan ini.");
      const by = await uid();
      const { error } = await supabase.from("stock_movements").insert({
        ingredient_id: ing.id, type: mform.type, qty: delta,
        unit_cost: mform.type === "in" ? mform.unit_cost || null : null, note: mform.note.trim() || null, created_by: by,
      });
      if (error) throw new Error(error.message);
      if (mform.type === "in" && mform.expense && mform.unit_cost > 0) {
        const { error: xe } = await supabase.from("expenses").insert({
          category: "bahan_baku", amount: Math.round(Math.abs(q) * mform.unit_cost), note: `Beli ${ing.name}`, created_by: by,
        });
        if (xe) throw new Error(xe.message);
      }
    }, "Stok diperbarui.");
  }

  function addSup(e: React.FormEvent) {
    e.preventDefault();
    run(async () => {
      const { error } = await supabase.from("suppliers").insert({ name: sform.name.trim(), phone: sform.phone.trim() || null, address: sform.address.trim() || null });
      if (error) throw new Error(error.message);
      setSform({ name: "", phone: "", address: "" });
    }, "Supplier ditambahkan.");
  }
  async function delSup(s: Sup) {
    if (!window.confirm(`Hapus supplier ${s.name}?`)) return;
    await supabase.from("suppliers").delete().eq("id", s.id);
    load();
  }

  if (loading) return <p className="text-slate-500">Memuat stok...</p>;

  const out = ings.filter((i) => state(i) === "out").length;
  const low = ings.filter((i) => state(i) === "low").length;
  const ok = ings.length - out - low;
  const value = ings.reduce((s, i) => s + Math.max(i.stock, 0) * i.unit_cost, 0);
  const supName = (id: string | null) => sups.find((s) => s.id === id)?.name ?? "";
  const shown = ings.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()));
  const toBuy = ings.filter((i) => state(i) !== "ok");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Total bahan", String(ings.length)], ["Stok tersedia", String(ok)], ["Stok menipis", String(low)],
          ["Stok habis", String(out)], ["Nilai persediaan", rupiah(value)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-card bg-white p-3 shadow-sm"><p className="text-xs text-slate-500">{l}</p><p className="text-lg font-bold text-cocoa">{v}</p></div>
        ))}
      </div>
      {toBuy.length > 0 && (
        <button onClick={() => setTab("buy")} className="w-full rounded-xl bg-amber-100 p-3 text-left text-sm font-medium text-amber-800">
          ⚠ {toBuy.length} bahan di bawah batas minimum. Lihat daftar belanja
        </button>
      )}

      <div className="flex flex-wrap gap-2">
        {([["stock", "Bahan"], ["buy", "Perlu dibeli"], ["history", "Riwayat"], ["supplier", "Supplier"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`min-h-[44px] rounded-xl px-4 text-sm font-medium ${tab === k ? "bg-brand text-white" : "bg-white text-slate-600"}`}>{l}</button>
        ))}
        {tab === "stock" && <button onClick={() => openIng(null)} className="ml-auto flex h-11 items-center gap-1 rounded-xl bg-accent px-4 font-medium text-white"><Plus size={16} /> Tambah bahan</button>}
      </div>
      {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}

      {tab === "stock" && (
        <>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari bahan..." className={`${field} bg-white`} />
          {shown.length === 0 ? <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada bahan baku.</p> : (
            <div className="grid gap-3 md:grid-cols-2">
              {shown.map((i) => {
                const st = state(i);
                return (
                  <div key={i.id} className="rounded-card bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-cocoa">{i.name}</p>
                        <p className="text-xs text-slate-500">{i.category ?? "Tanpa kategori"}{supName(i.supplier_id) ? ` · ${supName(i.supplier_id)}` : ""}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${st === "out" ? "bg-red-100 text-red-700" : st === "low" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
                        {st === "out" ? "Habis" : st === "low" ? "Menipis" : "Aman"}
                      </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold">{num(i.stock)} <span className="text-sm font-normal text-slate-500">{i.unit}</span></p>
                    <p className="text-xs text-slate-500">Minimum {num(i.min_stock)} {i.unit} · {rupiah(i.unit_cost)}/{i.unit}</p>
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => openMove(i)} className="h-10 flex-1 rounded-lg bg-brand text-sm font-medium text-white">Ubah stok</button>
                      <button onClick={() => openIng(i)} className="h-10 flex-1 rounded-lg bg-slate-100 text-sm">Edit</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === "buy" && (
        toBuy.length === 0 ? <p className="rounded-card bg-white p-8 text-center text-slate-500">Semua stok aman.</p> : (
          <div className="space-y-2">
            {toBuy.map((i) => {
              const need = Math.max(i.min_stock * 2 - i.stock, 0);
              return (
                <div key={i.id} className="flex items-center justify-between gap-2 rounded-card bg-white p-4 shadow-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{i.name}</p>
                    <p className="text-xs text-slate-500">Sisa {num(i.stock)} {i.unit} · min {num(i.min_stock)}{supName(i.supplier_id) ? ` · ${supName(i.supplier_id)}` : ""}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-semibold text-cocoa">Beli ±{num(need)} {i.unit}</p>
                    <p className="text-xs text-slate-500">≈ {rupiah(need * i.unit_cost)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === "history" && (
        moves.length === 0 ? <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada riwayat stok.</p> : (
          <div className="divide-y divide-slate-100 rounded-card bg-white shadow-sm">
            {moves.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{m.ingredients?.name ?? "-"} <span className="text-xs text-slate-500">· {MOVE_LABEL[m.type] ?? m.type}</span></p>
                  <p className="truncate text-xs text-slate-500">{new Date(m.created_at).toLocaleString("id-ID")}{m.note ? ` · ${m.note}` : ""}</p>
                </div>
                <p className={`font-semibold ${m.qty >= 0 ? "text-emerald-600" : "text-red-600"}`}>{m.qty >= 0 ? "+" : ""}{num(m.qty)} {m.ingredients?.unit ?? ""}</p>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "supplier" && (
        <div className="space-y-3">
          <form onSubmit={addSup} className="grid gap-2 rounded-card bg-white p-4 shadow-sm sm:grid-cols-4">
            <input placeholder="Nama supplier" value={sform.name} onChange={(e) => setSform({ ...sform, name: e.target.value })} required className={field} />
            <input placeholder="Telepon" value={sform.phone} onChange={(e) => setSform({ ...sform, phone: e.target.value })} inputMode="tel" className={field} />
            <input placeholder="Alamat" value={sform.address} onChange={(e) => setSform({ ...sform, address: e.target.value })} className={field} />
            <button disabled={busy} className="h-11 rounded-xl bg-brand font-medium text-white disabled:opacity-60">Tambah</button>
          </form>
          {sups.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-card bg-white p-3 text-sm shadow-sm">
              <div><p className="font-semibold">{s.name}</p><p className="text-xs text-slate-500">{[s.phone, s.address].filter(Boolean).join(" · ")}</p></div>
              <button onClick={() => delSup(s)} className="rounded-lg px-3 py-2 text-red-600">Hapus</button>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-card bg-white p-5 sm:rounded-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-cocoa">{modal.kind === "ing" ? (modal.ing ? "Edit bahan" : "Bahan baru") : `Ubah stok: ${modal.ing.name}`}</h3>
              <button onClick={() => setModal(null)} aria-label="Tutup"><X /></button>
            </div>
            {modal.kind === "ing" ? (
              <form onSubmit={saveIng} className="space-y-3">
                <div><label className="text-xs text-slate-500">Nama bahan</label><input className={field} value={iform.name} onChange={(e) => setIform({ ...iform, name: e.target.value })} required /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="text-xs text-slate-500">Kategori</label><input className={field} value={iform.category} onChange={(e) => setIform({ ...iform, category: e.target.value })} placeholder="mis. Sayur" /></div>
                  <div><label className="text-xs text-slate-500">Satuan</label>
                    <select className={field} value={iform.unit} onChange={(e) => setIform({ ...iform, unit: e.target.value })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {!modal.ing && <div><label className="text-xs text-slate-500">Stok awal</label><input className={field} type="number" step="any" min={0} value={iform.stock || ""} onChange={(e) => setIform({ ...iform, stock: Number(e.target.value) || 0 })} /></div>}
                  <div><label className="text-xs text-slate-500">Stok minimum</label><input className={field} type="number" step="any" min={0} value={iform.min_stock || ""} onChange={(e) => setIform({ ...iform, min_stock: Number(e.target.value) || 0 })} /></div>
                  <div><label className="text-xs text-slate-500">Harga beli / {iform.unit} (Rp)</label><input className={field} type="number" min={0} value={iform.unit_cost || ""} onChange={(e) => setIform({ ...iform, unit_cost: Number(e.target.value) || 0 })} /></div>
                </div>
                <div><label className="text-xs text-slate-500">Supplier</label>
                  <select className={field} value={iform.supplier_id} onChange={(e) => setIform({ ...iform, supplier_id: e.target.value })}>
                    <option value="">Tanpa supplier</option>{sups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select></div>
                <button disabled={busy} className="h-12 w-full rounded-xl bg-accent font-semibold text-white disabled:opacity-60">{busy ? "Menyimpan..." : "Simpan"}</button>
              </form>
            ) : (
              <form onSubmit={saveMove} className="space-y-3">
                <p className="text-sm text-slate-500">Stok sekarang: <b>{num(modal.ing.stock)} {modal.ing.unit}</b></p>
                <div className="grid grid-cols-2 gap-2">
                  {(["in", "out", "waste", "adjust"] as const).map((t) => (
                    <button type="button" key={t} onClick={() => setMform({ ...mform, type: t })} className={`min-h-[44px] rounded-xl text-sm font-medium ${mform.type === t ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>
                      {t === "in" ? "Stok masuk" : t === "out" ? "Stok keluar" : t === "waste" ? "Waste / terbuang" : "Koreksi (+/-)"}
                    </button>
                  ))}
                </div>
                <div><label className="text-xs text-slate-500">Jumlah ({modal.ing.unit})</label><input className={field} type="number" step="any" value={mform.qty} onChange={(e) => setMform({ ...mform, qty: e.target.value })} required /></div>
                {mform.type === "in" && (
                  <>
                    <div><label className="text-xs text-slate-500">Harga beli / {modal.ing.unit} (Rp)</label><input className={field} type="number" min={0} value={mform.unit_cost || ""} onChange={(e) => setMform({ ...mform, unit_cost: Number(e.target.value) || 0 })} /></div>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mform.expense} onChange={(e) => setMform({ ...mform, expense: e.target.checked })} className="h-5 w-5" /> Catat sebagai pengeluaran (bahan baku)</label>
                  </>
                )}
                <div><label className="text-xs text-slate-500">Catatan</label><input className={field} value={mform.note} onChange={(e) => setMform({ ...mform, note: e.target.value })} /></div>
                <button disabled={busy} className="h-12 w-full rounded-xl bg-accent font-semibold text-white disabled:opacity-60">{busy ? "Menyimpan..." : "Simpan"}</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
