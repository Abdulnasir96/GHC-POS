"use client";
import { useCallback, useEffect, useState } from "react";
import { Camera, Plus, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import MenuImport from "@/components/MenuImport";

type Category = { id: string; name: string; kind: "food" | "drink" };
type Product = { id: string; category_id: string | null; name: string; price: number; image_url: string | null; is_active: boolean };
type Ingredient = { id: string; name: string; unit: string; unit_cost: number };
type RecipeRow = { ingredient_id: string; qty: number };
type VariantRow = { name: string; kind: "variant" | "topping"; price_delta: number };
type Form = {
  id: string | null; name: string; category_id: string; price: number; image_url: string | null;
  is_active: boolean; variants: VariantRow[]; recipe: RecipeRow[];
};
const EMPTY: Form = { id: null, name: "", category_id: "", price: 0, image_url: null, is_active: true, variants: [], recipe: [] };
const field = "h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand";

function resize(file: File, max = 640): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext("2d");
      if (!ctx) { reject(new Error("Canvas tidak tersedia.")); return; }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal memproses gambar."))), "image/jpeg", 0.8);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("File gambar tidak valid.")); };
    img.src = url;
  });
}

export default function ProductsPage() {
  const [cats, setCats] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [ings, setIngs] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<(RecipeRow & { product_id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [newCat, setNewCat] = useState<{ name: string; kind: "food" | "drink" }>({ name: "", kind: "food" });

  const load = useCallback(async () => {
    const [c, p, i, r] = await Promise.all([
      supabase.from("categories").select("id,name,kind").order("sort_order"),
      supabase.from("products").select("id,category_id,name,price,image_url,is_active").order("name"),
      supabase.from("ingredients").select("id,name,unit,unit_cost").order("name"),
      supabase.from("recipes").select("product_id,ingredient_id,qty"),
    ]);
    setCats((c.data ?? []) as Category[]);
    setProducts(((p.data ?? []) as Product[]).map((x) => ({ ...x, price: Number(x.price) })));
    setIngs(((i.data ?? []) as Ingredient[]).map((x) => ({ ...x, unit_cost: Number(x.unit_cost) })));
    setRecipes(((r.data ?? []) as (RecipeRow & { product_id: string })[]).map((x) => ({ ...x, qty: Number(x.qty) })));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const unitCost = (id: string) => ings.find((i) => i.id === id)?.unit_cost ?? 0;
  const costOf = (rows: RecipeRow[]) => rows.reduce((s, r) => s + r.qty * unitCost(r.ingredient_id), 0);
  const upd = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function openEdit(p: Product) {
    const { data } = await supabase.from("product_variants").select("name,kind,price_delta").eq("product_id", p.id);
    setForm({
      id: p.id, name: p.name, category_id: p.category_id ?? "", price: p.price, image_url: p.image_url, is_active: p.is_active,
      variants: ((data ?? []) as VariantRow[]).map((v) => ({ ...v, price_delta: Number(v.price_delta) })),
      recipe: recipes.filter((r) => r.product_id === p.id).map((r) => ({ ingredient_id: r.ingredient_id, qty: r.qty })),
    });
  }

  async function upload(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const blob = await resize(file);
      const path = `${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from("product-images").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw new Error(error.message + " (pastikan stage6-storage.sql sudah dijalankan)");
      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      upd({ image_url: data.publicUrl });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Upload gagal.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setMsg(null);
    try {
      const payload = {
        name: form.name.trim(), category_id: form.category_id || null, price: form.price,
        image_url: form.image_url, is_active: form.is_active,
      };
      let pid = form.id;
      if (pid) {
        const { error } = await supabase.from("products").update(payload).eq("id", pid);
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await supabase.from("products").insert(payload).select("id").single();
        if (error || !data) throw new Error(error?.message ?? "Gagal menyimpan menu.");
        pid = String(data.id);
      }
      const id = pid as string;
      const d1 = await supabase.from("product_variants").delete().eq("product_id", id);
      if (d1.error) throw new Error(d1.error.message);
      const vs = form.variants.filter((v) => v.name.trim());
      if (vs.length > 0) {
        const { error } = await supabase.from("product_variants").insert(
          vs.map((v) => ({ product_id: id, name: v.name.trim(), kind: v.kind, price_delta: v.price_delta }))
        );
        if (error) throw new Error(error.message);
      }
      const d2 = await supabase.from("recipes").delete().eq("product_id", id);
      if (d2.error) throw new Error(d2.error.message);
      const seen = new Set<string>();
      const rs = form.recipe.filter((r) => {
        if (!r.ingredient_id || r.qty <= 0 || seen.has(r.ingredient_id)) return false;
        seen.add(r.ingredient_id);
        return true;
      });
      if (rs.length > 0) {
        const { error } = await supabase.from("recipes").insert(rs.map((r) => ({ product_id: id, ingredient_id: r.ingredient_id, qty: r.qty })));
        if (error) throw new Error(error.message);
      }
      setForm(null);
      setMsg({ text: "Menu disimpan.", ok: true });
      await load();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Gagal menyimpan.", ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function toggle(p: Product) {
    await supabase.from("products").update({ is_active: !p.is_active }).eq("id", p.id);
    load();
  }

  async function addCat(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("categories").insert({ name: newCat.name.trim(), kind: newCat.kind, sort_order: cats.length + 1 });
    if (error) setMsg({ text: error.message, ok: false });
    else { setNewCat({ name: "", kind: "food" }); load(); }
  }
  async function delCat(c: Category) {
    if (!window.confirm(`Hapus kategori ${c.name}? Menu di dalamnya menjadi tanpa kategori.`)) return;
    const { error } = await supabase.from("categories").delete().eq("id", c.id);
    if (error) setMsg({ text: error.message, ok: false });
    else load();
  }

  if (loading) return <p className="text-slate-500">Memuat menu...</p>;
  const shown = products.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const pgroups = [
    ...cats.map((c) => ({ id: c.id, name: c.name, items: shown.filter((p) => p.category_id === c.id) })),
    { id: "none", name: "Tanpa kategori", items: shown.filter((p) => !p.category_id || !cats.some((c) => c.id === p.category_id)) },
  ].filter((g) => g.items.length > 0);
  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name ?? "Tanpa kategori";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari menu..." className={`${field} max-w-xs bg-white`} />
        <div className="ml-auto flex gap-2">
          <MenuImport onDone={load} />
          <button onClick={() => setForm({ ...EMPTY })} className="flex h-11 items-center gap-1 rounded-xl bg-brand px-4 font-medium text-white"><Plus size={16} /> Tambah menu</button>
        </div>
      </div>
      {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}

      {shown.length === 0 ? (
        <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada menu.</p>
      ) : (
        <div className="space-y-7">
          {pgroups.map((g) => (
            <section key={g.id}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-bold text-cocoa">{g.name}</h3>
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-dark">{g.items.length} menu</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {g.items.map((p) => {
            const cost = costOf(recipes.filter((r) => r.product_id === p.id));
            const hasRecipe = recipes.some((r) => r.product_id === p.id);
            const margin = p.price > 0 ? Math.round(((p.price - cost) / p.price) * 100) : 0;
            return (
              <div key={p.id} className={`overflow-hidden rounded-card bg-white shadow-sm ${p.is_active ? "" : "opacity-60"}`}>
                {p.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image_url} alt={p.name} className="h-24 w-full object-cover" />
                ) : (
                  <div className="flex h-24 items-center justify-center bg-brand-soft text-3xl font-bold text-brand-dark">{p.name.charAt(0)}</div>
                )}
                <div className="p-3">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-slate-500">{catName(p.category_id)}{p.is_active ? "" : " · Nonaktif"}</p>
                  <p className="mt-1 font-bold text-cocoa">{rupiah(p.price)}</p>
                  <p className="text-xs text-slate-500">{hasRecipe ? `HPP ${rupiah(cost)} · margin ${margin}%` : "Belum ada resep"}</p>
                  <div className="mt-2 flex gap-2">
                    <button onClick={() => openEdit(p)} className="h-9 flex-1 rounded-lg bg-slate-100 text-sm">Edit</button>
                    <button onClick={() => toggle(p)} className="h-9 flex-1 rounded-lg bg-slate-100 text-sm">{p.is_active ? "Matikan" : "Aktifkan"}</button>
                  </div>
                </div>
              </div>
            );
          })}
              </div>
            </section>
          ))}
        </div>
      )}

      <section className="rounded-card bg-white p-4 shadow-sm">
        <h3 className="mb-3 font-semibold text-cocoa">Kategori</h3>
        <div className="mb-3 flex flex-wrap gap-2">
          {cats.map((c) => (
            <span key={c.id} className="flex items-center gap-2 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm">
              {c.name} <i className="text-xs text-slate-500">{c.kind === "drink" ? "minuman" : "makanan"}</i>
              <button onClick={() => delCat(c)} className="rounded-full p-1 text-slate-500" aria-label={`Hapus ${c.name}`}><X size={14} /></button>
            </span>
          ))}
        </div>
        <form onSubmit={addCat} className="flex flex-wrap gap-2">
          <input value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} placeholder="Nama kategori" required className={`${field} max-w-[200px]`} />
          <select value={newCat.kind} onChange={(e) => setNewCat({ ...newCat, kind: e.target.value as "food" | "drink" })} className={`${field} max-w-[150px]`}>
            <option value="food">Makanan (dapur)</option>
            <option value="drink">Minuman (bar)</option>
          </select>
          <button className="h-11 rounded-xl bg-slate-100 px-4 text-sm font-medium">Tambah</button>
        </form>
      </section>

      {form && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <form onSubmit={save} className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-card bg-white p-5 sm:rounded-card">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-cocoa">{form.id ? "Edit menu" : "Menu baru"}</h3>
              <button type="button" onClick={() => setForm(null)} aria-label="Tutup"><X /></button>
            </div>

            <div className="flex items-center gap-3">
              {form.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.image_url} alt="" className="h-20 w-20 rounded-xl object-cover" />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-slate-100 text-slate-400"><Camera /></div>
              )}
              <label className="flex h-11 cursor-pointer items-center rounded-xl bg-slate-100 px-4 text-sm font-medium">
                {busy ? "Memproses..." : "Pilih foto"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
              </label>
            </div>

            <div><label className="text-xs text-slate-500">Nama menu</label><input className={field} value={form.name} onChange={(e) => upd({ name: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-500">Kategori</label>
                <select className={field} value={form.category_id} onChange={(e) => upd({ category_id: e.target.value })}>
                  <option value="">Tanpa kategori</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">Harga jual (Rp)</label>
                <input className={field} type="number" min={0} inputMode="numeric" value={form.price || ""} onChange={(e) => upd({ price: Number(e.target.value) || 0 })} required />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => upd({ is_active: e.target.checked })} className="h-5 w-5" /> Tampil di kasir</label>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-700">Variasi & topping</p>
              {form.variants.map((v, idx) => (
                <div key={idx} className="mb-2 flex gap-2">
                  <input placeholder="Nama (mis. Pedas)" value={v.name} onChange={(e) => upd({ variants: form.variants.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)) })} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2 text-sm" />
                  <select value={v.kind} onChange={(e) => upd({ variants: form.variants.map((x, i) => (i === idx ? { ...x, kind: e.target.value as "variant" | "topping" } : x)) })} className="h-10 rounded-lg border border-slate-300 px-1 text-sm">
                    <option value="variant">Pilihan</option>
                    <option value="topping">Topping</option>
                  </select>
                  <input type="number" placeholder="+Rp" value={v.price_delta || ""} onChange={(e) => upd({ variants: form.variants.map((x, i) => (i === idx ? { ...x, price_delta: Number(e.target.value) || 0 } : x)) })} className="h-10 w-20 rounded-lg border border-slate-300 px-2 text-sm" />
                  <button type="button" onClick={() => upd({ variants: form.variants.filter((_, i) => i !== idx) })} className="text-red-500" aria-label="Hapus"><Trash2 size={16} /></button>
                </div>
              ))}
              <button type="button" onClick={() => upd({ variants: [...form.variants, { name: "", kind: "topping", price_delta: 0 }] })} className="text-sm font-medium text-brand-dark">+ Tambah variasi/topping</button>
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-700">Resep (bahan per 1 porsi)</p>
              {form.recipe.map((r, idx) => {
                const ing = ings.find((i) => i.id === r.ingredient_id);
                return (
                  <div key={idx} className="mb-2 flex items-center gap-2">
                    <select value={r.ingredient_id} onChange={(e) => upd({ recipe: form.recipe.map((x, i) => (i === idx ? { ...x, ingredient_id: e.target.value } : x)) })} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2 text-sm">
                      <option value="">Pilih bahan...</option>
                      {ings.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                    <input type="number" step="any" min={0} value={r.qty || ""} onChange={(e) => upd({ recipe: form.recipe.map((x, i) => (i === idx ? { ...x, qty: Number(e.target.value) || 0 } : x)) })} className="h-10 w-20 rounded-lg border border-slate-300 px-2 text-sm" />
                    <span className="w-10 text-xs text-slate-500">{ing?.unit ?? ""}</span>
                    <button type="button" onClick={() => upd({ recipe: form.recipe.filter((_, i) => i !== idx) })} className="text-red-500" aria-label="Hapus"><Trash2 size={16} /></button>
                  </div>
                );
              })}
              <button type="button" onClick={() => upd({ recipe: [...form.recipe, { ingredient_id: "", qty: 0 }] })} className="text-sm font-medium text-brand-dark">+ Tambah bahan</button>
              {ings.length === 0 && <p className="mt-1 text-xs text-amber-700">Belum ada bahan baku. Tambahkan dulu di menu Inventory.</p>}
              {form.recipe.length > 0 && (
                <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm">
                  HPP {rupiah(costOf(form.recipe))} · laba kotor {rupiah(form.price - costOf(form.recipe))}
                </p>
              )}
            </div>

            <button disabled={busy} className="h-12 w-full rounded-xl bg-accent font-semibold text-white disabled:opacity-60">{busy ? "Menyimpan..." : "Simpan menu"}</button>
          </form>
        </div>
      )}
    </div>
  );
}
