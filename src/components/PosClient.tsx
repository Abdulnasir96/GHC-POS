"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Minus, Plus, Search, ShoppingBag, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { getPrintPrefs, printKot, printReceipt } from "@/lib/print";
import PrinterButton from "@/components/PrinterButton";

type Category = { id: string; name: string; kind: "food" | "drink" };
type Product = { id: string; category_id: string | null; name: string; price: number; image_url: string | null };
type TableRow = { id: string; number: string; status: string; occupied_since: string | null };
type Settings = { tax_percent: number; service_percent: number };
type OrderType = "dine_in" | "takeaway" | "delivery";
type Method = "cash" | "qris" | "card" | "transfer" | "ewallet";
type CartItem = { id: string; productId: string; name: string; price: number; qty: number; note: string; sent: boolean; options: string[] };
type Variant = { id: string; product_id: string; name: string; kind: "variant" | "topping"; price_delta: number };
type OpenOrder = {
  id: string; type: OrderType; discount: number;
  order_items: { id: string; product_id: string | null; name: string; qty: number; unit_price: number; note: string | null }[];
};

const TYPES: { key: OrderType; label: string }[] = [
  { key: "dine_in", label: "Dine-in" },
  { key: "takeaway", label: "Takeaway" },
  { key: "delivery", label: "Delivery" },
];
const METHODS: { key: Method; label: string }[] = [
  { key: "cash", label: "Tunai" },
  { key: "qris", label: "QRIS" },
  { key: "card", label: "Kartu" },
  { key: "transfer", label: "Transfer" },
  { key: "ewallet", label: "E-Wallet" },
];

export default function PosClient() {
  const search = useSearchParams();
  const router = useRouter();
  const tableParam = search.get("table");

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [settings, setSettings] = useState<Settings>({ tax_percent: 0, service_percent: 0 });
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const orderIdRef = useRef<string | null>(null);
  const [type, setType] = useState<OrderType>("dine_in");
  const [tableId, setTableId] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [showCart, setShowCart] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState<Method>("cash");
  const [received, setReceived] = useState(0);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<{ id: string; change: number } | null>(null);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [optionFor, setOptionFor] = useState<Product | null>(null);
  const [pickVariant, setPickVariant] = useState<Variant | null>(null);
  const [pickToppings, setPickToppings] = useState<Variant[]>([]);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const notify = useCallback((text: string, ok = true) => {
    setToast({ text, ok });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadTables = useCallback(async () => {
    const { data } = await supabase.from("tables").select("id,number,status,occupied_since").order("number");
    setTables((data ?? []) as TableRow[]);
  }, []);

  useEffect(() => {
    (async () => {
      const [c, p, s, v] = await Promise.all([
        supabase.from("categories").select("id,name,kind").order("sort_order"),
        supabase.from("products").select("id,category_id,name,price,image_url").eq("is_active", true).order("name"),
        supabase.from("settings").select("tax_percent,service_percent").eq("id", 1).single(),
        supabase.from("product_variants").select("id,product_id,name,kind,price_delta"),
      ]);
      setCategories((c.data ?? []) as Category[]);
      setVariants(((v.data ?? []) as Variant[]).map((x) => ({ ...x, price_delta: Number(x.price_delta) })));
      setProducts(((p.data ?? []) as Product[]).map((x) => ({ ...x, price: Number(x.price) })));
      if (s.data) setSettings({ tax_percent: Number(s.data.tax_percent), service_percent: Number(s.data.service_percent) });
      await loadTables();
      setLoading(false);
    })();
  }, [loadTables]);

  // Buka pesanan yang masih berjalan di meja yang dipilih
  useEffect(() => {
    if (!tableParam || products.length === 0) return;
    setTableId(tableParam);
    (async () => {
      const { data } = await supabase
        .from("orders")
        .select("id,type,discount,order_items(id,product_id,name,qty,unit_price,note)")
        .eq("table_id", tableParam)
        .in("status", ["open", "held", "sent"])
        .order("created_at", { ascending: false })
        .limit(1);
      const o = ((data ?? []) as OpenOrder[])[0];
      if (o) {
        orderIdRef.current = o.id;
        setType(o.type);
        setDiscount(Number(o.discount));
        const existing = o.order_items.map((i) => ({
          id: i.id, productId: i.product_id ?? "", name: i.name, price: Number(i.unit_price),
          qty: i.qty, note: i.note ?? "", sent: true, options: [],
        }));
        // item baru yang belum terkirim tetap dipertahankan
        setCart((cur) => [...existing, ...cur.filter((i) => !i.sent)]);
      } else if (orderIdRef.current) {
        orderIdRef.current = null;
        setCart((cur) => cur.filter((i) => !i.sent));
        setDiscount(0);
      }
    })();
  }, [tableParam, products.length]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p] as const)), [products]);
  const catKind = useMemo(() => new Map(categories.map((c) => [c.id, c.kind] as const)), [categories]);
  const stationOf = (productId: string): "kitchen" | "bar" => {
    const cid = productMap.get(productId)?.category_id;
    return cid && catKind.get(cid) === "drink" ? "bar" : "kitchen";
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => (activeCat === "all" || p.category_id === activeCat) && p.name.toLowerCase().includes(q));
  }, [products, activeCat, query]);

  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const disc = Math.min(Math.max(discount, 0), subtotal);
  const base = subtotal - disc;
  const tax = Math.round((base * settings.tax_percent) / 100);
  const service = Math.round((base * settings.service_percent) / 100);
  const total = base + tax + service;
  const count = cart.reduce((s, i) => s + i.qty, 0);

  function addItem(p: Product, opts: Variant[]) {
    const label = opts.length > 0 ? `${p.name} (${opts.map((o) => o.name).join(", ")})` : p.name;
    const price = p.price + opts.reduce((s, o) => s + o.price_delta, 0);
    const names = opts.map((o) => o.name);
    setCart((cur) => {
      const ex = cur.find((i) => i.productId === p.id && i.name === label && !i.sent && !i.note);
      if (ex) return cur.map((i) => (i === ex ? { ...i, qty: i.qty + 1 } : i));
      return [...cur, { id: crypto.randomUUID(), productId: p.id, name: label, price, qty: 1, note: "", sent: false, options: names }];
    });
  }
  function add(p: Product) {
    const opts = variants.filter((v) => v.product_id === p.id);
    if (opts.length === 0) { addItem(p, []); return; }
    setPickVariant(opts.find((v) => v.kind === "variant") ?? null);
    setPickToppings([]);
    setOptionFor(p);
  }
  const changeQty = (id: string, d: number) =>
    setCart((cur) => cur.flatMap((i) => (i.id !== id ? [i] : i.qty + d <= 0 ? [] : [{ ...i, qty: i.qty + d }])));
  const setNote = (id: string, note: string) => setCart((cur) => cur.map((i) => (i.id === id ? { ...i, note } : i)));

  function resetOrder() {
    setCart([]);
    orderIdRef.current = null;
    setDiscount(0);
    setTableId(null);
    setReceived(0);
    setPayOpen(false);
    setShowCart(false);
    if (tableParam) router.replace("/pos");
  }

  async function persist(): Promise<{ id: string; fresh: CartItem[] }> {
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id;
    if (!uid) throw new Error("Sesi berakhir, silakan login ulang.");
    const id = orderIdRef.current ?? crypto.randomUUID();
    const fields = {
      table_id: type === "dine_in" ? tableId : null,
      type, status: "sent", subtotal, discount: disc, tax, service, total,
    };
    if (orderIdRef.current) {
      const { error } = await supabase.from("orders").update(fields).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("orders").insert({
        id, ...fields, cashier_id: uid, device_id: navigator.userAgent.slice(0, 60),
      });
      if (error) throw new Error(error.message);
      orderIdRef.current = id;
    }
    const fresh = cart.filter((i) => !i.sent);
    if (fresh.length > 0) {
      const { error } = await supabase.from("order_items").insert(
        fresh.map((i) => ({
          id: i.id, order_id: id, product_id: i.productId || null, name: i.name,
          qty: i.qty, unit_price: i.price, discount: 0, note: i.note || null, options: i.options,
        }))
      );
      if (error) throw new Error(error.message);
    }
    return { id, fresh };
  }

  async function createTickets(id: string, fresh: CartItem[]): Promise<number> {
    const groups: Record<string, CartItem[]> = {};
    fresh.forEach((i) => {
      const st = stationOf(i.productId);
      if (!groups[st]) groups[st] = [];
      groups[st].push(i);
    });
    const rows = Object.entries(groups).map(([station, items]) => ({
      id: crypto.randomUUID(), order_id: id, station, status: "new",
      items: items.map((i) => ({ name: i.name, qty: i.qty, note: i.note })),
    }));
    if (rows.length > 0) {
      const { error } = await supabase.from("kitchen_tickets").insert(rows);
      if (error) throw new Error("Tiket dapur gagal dibuat: " + error.message);
    }
    return rows.length;
  }

  async function markTable(status: "occupied" | "cleaning") {
    if (type !== "dine_in" || !tableId) return;
    const t = tables.find((x) => x.id === tableId);
    const patch = status === "occupied"
      ? { status, occupied_since: t?.occupied_since ?? new Date().toISOString() }
      : { status, occupied_since: null };
    await supabase.from("tables").update(patch).eq("id", tableId);
    await loadTables();
  }

  async function sendToKitchen() {
    if (busy) return;
    if (!cart.some((i) => !i.sent)) return notify("Tidak ada item baru untuk dikirim.", false);
    if (type === "dine_in" && !tableId) return notify("Pilih meja terlebih dahulu.", false);
    setBusy(true);
    try {
      const { id, fresh } = await persist();
      const n = await createTickets(id, fresh);
      await markTable("occupied");
      if (getPrintPrefs().autoKot) {
        try {
          await printKot(id, fresh.map((i) => ({ name: i.name, qty: i.qty, note: i.note, station: stationOf(i.productId) })));
        } catch {
          notify("Pesanan terkirim, tetapi cetak KOT gagal.", false);
        }
      }
      setCart((cur) => cur.map((i) => ({ ...i, sent: true })));
      notify(`Terkirim ke dapur (${n} tiket).`);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Gagal mengirim pesanan.", false);
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (busy || cart.length === 0) return;
    if (method === "cash" && received < total) return notify("Uang diterima kurang dari total.", false);
    setBusy(true);
    try {
      const { id, fresh } = await persist();
      await createTickets(id, fresh);
      const { data: u } = await supabase.auth.getUser();
      const paid = method === "cash" ? received : total;
      const change = Math.max(0, paid - total);
      const { error: pe } = await supabase.from("payments").insert({
        id: crypto.randomUUID(), order_id: id, method, amount: total,
        received: paid, change_amount: change, created_by: u.user?.id,
      });
      if (pe) throw new Error(pe.message);
      const { error: oe } = await supabase.from("orders").update({ status: "paid" }).eq("id", id);
      if (oe) throw new Error(oe.message);
      await markTable("cleaning");
      notify(change > 0 ? `Pembayaran berhasil. Kembalian ${rupiah(change)}` : "Pembayaran berhasil.");
      setPaid({ id, change });
      if (getPrintPrefs().autoReceipt) printReceipt(id).catch(() => notify("Cetak struk gagal.", false));
      resetOrder();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Pembayaran gagal.", false);
    } finally {
      setBusy(false);
    }
  }

  function chooseTable(id: string) {
    if (!id) { setTableId(null); return; }
    router.replace("/pos?table=" + id);
  }

  const quick = Array.from(new Set([total, Math.ceil(total / 50000) * 50000, Math.ceil(total / 100000) * 100000])).filter((v) => v >= total && v > 0);
  const pickable = tables.filter((t) => t.status === "available" || t.status === "occupied" || t.id === tableId);

  if (loading) return <p className="p-4 text-slate-500">Memuat kasir...</p>;

  return (
    <div className="flex gap-4 md:h-[calc(100vh-110px)]">
      {/* Daftar menu */}
      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex justify-end"><PrinterButton /></div>
        <div className="relative">
          <Search size={18} className="absolute left-3 top-3.5 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari menu..."
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 outline-none focus:border-brand" />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: "all", name: "Semua" }, ...categories].map((c) => (
            <button key={c.id} onClick={() => setActiveCat(c.id)}
              className={`min-h-[44px] shrink-0 rounded-xl px-4 text-sm font-medium ${activeCat === c.id ? "bg-brand text-white" : "bg-white text-slate-600"}`}>
              {c.name}
            </button>
          ))}
        </div>
        {products.length === 0 ? (
          <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada menu. Jalankan stage4.sql atau tambahkan produk.</p>
        ) : (
          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto pb-24 sm:grid-cols-3 xl:grid-cols-4 md:pb-2">
            {visible.map((p) => (
              <button key={p.id} onClick={() => add(p)}
                className="flex flex-col overflow-hidden rounded-card bg-white text-left shadow-sm active:scale-[0.98]">
                {p.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image_url} alt={p.name} className="h-24 w-full object-cover" />
                ) : (
                  <div className="flex h-24 items-center justify-center bg-brand-soft text-3xl font-bold text-brand-dark">
                    {p.name.charAt(0)}
                  </div>
                )}
                <div className="p-3">
                  <p className="line-clamp-2 text-sm font-medium text-slate-800">{p.name}</p>
                  <p className="mt-1 text-sm font-bold text-cocoa">{rupiah(p.price)}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Tombol keranjang (HP) */}
      <button onClick={() => setShowCart(true)}
        className="fixed bottom-20 left-4 right-4 z-20 flex h-14 items-center justify-between rounded-2xl bg-accent px-5 font-semibold text-white shadow-lg md:hidden">
        <span className="flex items-center gap-2"><ShoppingBag size={20} /> Pesanan ({count})</span>
        <span>{rupiah(total)}</span>
      </button>

      {/* Keranjang */}
      <aside className={`${showCart ? "fixed inset-0 z-30 flex" : "hidden"} flex-col bg-white p-4 md:static md:flex md:w-96 md:shrink-0 md:rounded-card md:shadow-sm`}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-cocoa">Pesanan</h2>
          <button onClick={() => setShowCart(false)} className="rounded-lg p-2 text-slate-500 md:hidden" aria-label="Tutup"><X /></button>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2">
          {TYPES.map((t) => (
            <button key={t.key} onClick={() => setType(t.key)}
              className={`min-h-[44px] rounded-xl text-sm font-medium ${type === t.key ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>
              {t.label}
            </button>
          ))}
        </div>
        {type === "dine_in" && (
          <select value={tableId ?? ""} onChange={(e) => chooseTable(e.target.value)}
            className="mb-3 h-12 rounded-xl border border-slate-200 bg-white px-3">
            <option value="">Pilih meja...</option>
            {pickable.map((t) => (
              <option key={t.id} value={t.id}>Meja {t.number}{t.status === "occupied" ? " (terisi)" : ""}</option>
            ))}
          </select>
        )}
        <div className="flex-1 space-y-3 overflow-y-auto">
          {cart.length === 0 && <p className="py-10 text-center text-sm text-slate-400">Belum ada item. Ketuk menu untuk menambah.</p>}
          {cart.map((i) => (
            <div key={i.id} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{i.name} {i.sent && <span className="text-xs text-emerald-600">✓ dapur</span>}</p>
                  <p className="text-xs text-slate-500">{rupiah(i.price)}</p>
                </div>
                <p className="text-sm font-semibold">{rupiah(i.price * i.qty)}</p>
              </div>
              {i.sent ? (
                <p className="mt-1 text-xs text-slate-500">Jumlah: {i.qty}{i.note ? ` · ${i.note}` : ""}</p>
              ) : (
                <>
                  <div className="mt-2 flex items-center gap-2">
                    <button onClick={() => changeQty(i.id, -1)} className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100" aria-label="Kurangi"><Minus size={16} /></button>
                    <span className="w-8 text-center font-semibold">{i.qty}</span>
                    <button onClick={() => changeQty(i.id, 1)} className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100" aria-label="Tambah"><Plus size={16} /></button>
                    <button onClick={() => changeQty(i.id, -i.qty)} className="ml-auto text-red-500" aria-label="Hapus"><Trash2 size={18} /></button>
                  </div>
                  <input value={i.note} onChange={(e) => setNote(i.id, e.target.value)} placeholder="Catatan (mis. tanpa pedas)"
                    className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand" />
                </>
              )}
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{rupiah(subtotal)}</span></div>
          <div className="flex items-center justify-between">
            <span>Diskon (Rp)</span>
            <input type="number" inputMode="numeric" min={0} value={discount || ""} onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              className="h-9 w-28 rounded-lg border border-slate-200 px-2 text-right" />
          </div>
          {settings.tax_percent > 0 && <div className="flex justify-between"><span>Pajak ({settings.tax_percent}%)</span><span>{rupiah(tax)}</span></div>}
          {settings.service_percent > 0 && <div className="flex justify-between"><span>Service ({settings.service_percent}%)</span><span>{rupiah(service)}</span></div>}
          <div className="flex justify-between pt-1 text-lg font-bold text-cocoa"><span>Total</span><span>{rupiah(total)}</span></div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={sendToKitchen} disabled={busy || cart.length === 0}
            className="h-12 rounded-xl bg-brand font-semibold text-white disabled:opacity-50">Kirim ke Dapur</button>
          <button onClick={() => { setReceived(total); setPayOpen(true); }} disabled={busy || cart.length === 0}
            className="h-12 rounded-xl bg-accent font-semibold text-white disabled:opacity-50">Bayar</button>
        </div>
      </aside>

      {/* Pembayaran */}
      {payOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-card bg-white p-5 sm:rounded-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-cocoa">Pembayaran</h3>
              <button onClick={() => setPayOpen(false)} aria-label="Tutup"><X /></button>
            </div>
            <p className="text-3xl font-bold text-cocoa">{rupiah(total)}</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {METHODS.map((m) => (
                <button key={m.key} onClick={() => setMethod(m.key)}
                  className={`min-h-[44px] rounded-xl text-sm font-medium ${method === m.key ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>{m.label}</button>
              ))}
            </div>
            {method === "cash" && (
              <div className="mt-4">
                <label className="mb-1 block text-sm text-slate-600" htmlFor="recv">Uang diterima</label>
                <input id="recv" type="number" inputMode="numeric" value={received || ""} onChange={(e) => setReceived(Number(e.target.value) || 0)}
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-lg outline-none focus:border-brand" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {quick.map((v) => (
                    <button key={v} onClick={() => setReceived(v)} className="rounded-lg bg-slate-100 px-3 py-2 text-sm">{rupiah(v)}</button>
                  ))}
                </div>
                <p className="mt-3 flex justify-between text-sm">
                  <span>Kembalian</span>
                  <span className="font-bold text-emerald-600">{rupiah(Math.max(0, received - total))}</span>
                </p>
              </div>
            )}
            <button onClick={pay} disabled={busy}
              className="mt-5 h-14 w-full rounded-xl bg-accent text-lg font-semibold text-white disabled:opacity-60">
              {busy ? "Memproses..." : "Konfirmasi Pembayaran"}
            </button>
          </div>
        </div>
      )}

      {optionFor && (() => {
        const opts = variants.filter((v) => v.product_id === optionFor.id);
        const vs = opts.filter((v) => v.kind === "variant");
        const ts = opts.filter((v) => v.kind === "topping");
        const chosen = [...(pickVariant ? [pickVariant] : []), ...pickToppings];
        const price = optionFor.price + chosen.reduce((s, o) => s + o.price_delta, 0);
        const plus = (d: number) => (d > 0 ? ` +${rupiah(d)}` : "");
        return (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
            <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-card bg-white p-5 sm:rounded-card">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-cocoa">{optionFor.name}</h3>
                <button onClick={() => setOptionFor(null)} aria-label="Tutup"><X /></button>
              </div>
              {vs.length > 0 && (
                <div className="mb-4">
                  <p className="mb-2 text-sm font-semibold text-slate-700">Pilihan</p>
                  <div className="flex flex-wrap gap-2">
                    {vs.map((v) => (
                      <button key={v.id} onClick={() => setPickVariant(v)}
                        className={`min-h-[44px] rounded-xl px-4 text-sm font-medium ${pickVariant?.id === v.id ? "bg-brand text-white" : "bg-slate-100 text-slate-700"}`}>
                        {v.name}{plus(v.price_delta)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {ts.length > 0 && (
                <div className="mb-4">
                  <p className="mb-2 text-sm font-semibold text-slate-700">Topping</p>
                  <div className="flex flex-wrap gap-2">
                    {ts.map((t) => {
                      const on = pickToppings.some((x) => x.id === t.id);
                      return (
                        <button key={t.id} onClick={() => setPickToppings((cur) => (on ? cur.filter((x) => x.id !== t.id) : [...cur, t]))}
                          className={`min-h-[44px] rounded-xl px-4 text-sm font-medium ${on ? "bg-brand text-white" : "bg-slate-100 text-slate-700"}`}>
                          {t.name}{plus(t.price_delta)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <button onClick={() => { addItem(optionFor, chosen); setOptionFor(null); }}
                className="h-14 w-full rounded-xl bg-accent text-lg font-semibold text-white">Tambah · {rupiah(price)}</button>
            </div>
          </div>
        );
      })()}

      {paid && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-card bg-white p-5 text-center">
            <p className="text-4xl">✅</p>
            <h3 className="mt-2 text-lg font-semibold text-cocoa">Pembayaran berhasil</h3>
            {paid.change > 0 && <p className="mt-1 text-sm text-slate-600">Kembalian <b>{rupiah(paid.change)}</b></p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => { printReceipt(paid.id).catch((e: unknown) => notify(e instanceof Error ? e.message : "Cetak gagal.", false)); }}
                className="h-12 rounded-xl bg-brand font-semibold text-white">Cetak Struk</button>
              <button onClick={() => setPaid(null)} className="h-12 rounded-xl bg-slate-100 font-semibold text-slate-700">Selesai</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className={`fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.ok ? "bg-emerald-600" : "bg-red-600"}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
