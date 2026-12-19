"use client";
import { useState } from "react";
import { FileSpreadsheet, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { parseMenu, type ParsedMenu } from "@/lib/menuImport";

const SAMPLE_NAMES = ["Nasi Goreng", "Mie Goreng", "Ayam Bakar", "Es Teh", "Kopi Susu", "Jus Jeruk", "Kentang Goreng", "Pisang Goreng"];

async function inChunks<T>(items: T[], size: number, fn: (chunk: T[]) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await fn(items.slice(i, i + size));
}

export default function MenuImport({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<ParsedMenu | null>(null);
  const [fileName, setFileName] = useState("");
  const [hideSamples, setHideSamples] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  function reset() { setMenu(null); setFileName(""); setStatus(""); setErr(""); setDone(""); }

  async function pick(file: File) {
    reset();
    setFileName(file.name);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null }) as unknown[][];
      const parsed = parseMenu(rows);
      if (parsed.products.length === 0) throw new Error("Tidak ada menu yang terbaca dari file ini.");
      setMenu(parsed);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "File tidak bisa dibaca.");
    }
  }

  async function run() {
    if (!menu) return;
    setBusy(true);
    setErr("");
    try {
      setStatus("Menyiapkan kategori...");
      const { data: ex, error: e1 } = await supabase.from("categories").select("id,name");
      if (e1) throw new Error(e1.message);
      const catId = new Map(((ex ?? []) as { id: string; name: string }[]).map((c) => [c.name.trim().toLowerCase(), c.id] as const));
      const add = menu.categories.filter((c) => !catId.has(c.name.toLowerCase()));
      if (add.length > 0) {
        const { data, error } = await supabase.from("categories").insert(add.map((c) => ({ name: c.name, kind: c.kind, sort_order: c.sort }))).select("id,name");
        if (error) throw new Error(error.message);
        ((data ?? []) as { id: string; name: string }[]).forEach((c) => catId.set(c.name.trim().toLowerCase(), c.id));
      }

      setStatus("Menyimpan menu...");
      const skuId = new Map<string, string>();
      const rows = menu.products.map((p) => ({
        sku: p.sku, name: p.name, category_id: catId.get(p.category.toLowerCase()) ?? null, price: p.price, is_active: true,
      }));
      await inChunks(rows, 100, async (chunk) => {
        const { data, error } = await supabase.from("products").upsert(chunk, { onConflict: "sku" }).select("id,sku");
        if (error) throw new Error(error.message);
        ((data ?? []) as { id: string; sku: string }[]).forEach((r) => skuId.set(r.sku, r.id));
      });

      setStatus("Menyimpan variasi...");
      const ids = [...skuId.values()];
      await inChunks(ids, 100, async (chunk) => {
        const { error } = await supabase.from("product_variants").delete().in("product_id", chunk);
        if (error) throw new Error(error.message);
      });
      const vrows = menu.products.flatMap((p) =>
        (p.variants ?? []).map((v) => ({ product_id: skuId.get(p.sku) as string, name: v.name, kind: "variant", price_delta: v.delta }))
      ).filter((v) => !!v.product_id);
      await inChunks(vrows, 200, async (chunk) => {
        const { error } = await supabase.from("product_variants").insert(chunk);
        if (error) throw new Error(error.message);
      });

      if (hideSamples) {
        setStatus("Menyembunyikan menu contoh...");
        const { error } = await supabase.from("products").update({ is_active: false }).is("sku", null).in("name", SAMPLE_NAMES);
        if (error) throw new Error(error.message);
      }

      setStatus("");
      setDone(`Selesai: ${menu.products.length} menu dan ${vrows.length} variasi tersimpan di ${menu.categories.length} kategori.`);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Impor gagal.");
    } finally {
      setBusy(false);
    }
  }

  const perCat = menu ? menu.categories.map((c) => ({ ...c, count: menu.products.filter((p) => p.category === c.name).length })) : [];
  const varCount = menu ? menu.products.reduce((s, p) => s + p.variants.length, 0) : 0;

  return (
    <>
      <button onClick={() => { reset(); setOpen(true); }} className="flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-slate-600 shadow-sm">
        <FileSpreadsheet size={16} /> Impor Excel
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-card bg-white p-5 sm:rounded-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-cocoa">Impor menu dari Excel</h3>
              <button onClick={() => setOpen(false)} aria-label="Tutup"><X /></button>
            </div>
            <p className="text-xs text-slate-500">
              Kolom yang dibaca: Kategori, Nama Menu, Varian, Harga, Harga Hot, Harga Cold. Mengimpor ulang file yang sama hanya memperbarui harga,
              tanpa menghapus foto dan resep.
            </p>

            <label className="mt-3 flex h-12 cursor-pointer items-center justify-center rounded-xl bg-brand font-semibold text-white">
              {fileName ? "Pilih file lain" : "Pilih file Excel"}
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ""; }} />
            </label>
            {fileName && <p className="mt-2 truncate text-sm text-slate-600">{fileName}</p>}
            {err && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

            {menu && !done && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-2"><p className="text-xl font-bold">{menu.categories.length}</p><p className="text-xs text-slate-500">Kategori</p></div>
                  <div className="rounded-xl bg-slate-50 p-2"><p className="text-xl font-bold">{menu.products.length}</p><p className="text-xs text-slate-500">Menu</p></div>
                  <div className="rounded-xl bg-slate-50 p-2"><p className="text-xl font-bold">{varCount}</p><p className="text-xs text-slate-500">Variasi</p></div>
                </div>
                <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl bg-slate-50 text-sm">
                  {perCat.map((c) => (
                    <div key={c.name} className="flex items-center justify-between px-3 py-2">
                      <span className="truncate">{c.name} <i className="text-xs text-slate-500">{c.kind === "drink" ? "bar" : "dapur"}</i></span>
                      <span className="text-slate-500">{c.count} menu</span>
                    </div>
                  ))}
                </div>
                {menu.warnings.length > 0 && (
                  <ul className="max-h-24 space-y-1 overflow-y-auto rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                    {menu.warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                )}
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={hideSamples} onChange={(e) => setHideSamples(e.target.checked)} className="mt-0.5 h-5 w-5" />
                  <span>Sembunyikan menu contoh bawaan (Nasi Goreng, Mie Goreng, Ayam Bakar, Es Teh, Kopi Susu, Jus Jeruk, Kentang Goreng, Pisang Goreng)</span>
                </label>
                <button onClick={run} disabled={busy} className="h-12 w-full rounded-xl bg-accent font-semibold text-white disabled:opacity-60">
                  {busy ? status || "Memproses..." : "Impor sekarang"}
                </button>
              </div>
            )}
            {done && (
              <div className="mt-4 space-y-3">
                <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{done}</p>
                <button onClick={() => setOpen(false)} className="h-12 w-full rounded-xl bg-slate-100 font-semibold">Tutup</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
