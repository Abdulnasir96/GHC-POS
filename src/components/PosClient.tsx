"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Minus, Plus, Search, ShoppingBag, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { getPrintPrefs, printKotInfo, printReceiptData, type ReceiptData } from "@/lib/print";
import PrinterButton from "@/components/PrinterButton";
import {
  commitLocal, deleteLocalOrder, getCurrentUser, getLocalOrderForTable, hasPending, loadCatalog, loadTables, makeOrderNo, syncNow,
  type Category, type NewOp, type OrderType, type Product, type SettingsRow, type TableRow, type Variant,
} from "@/lib/offline";

type Method = "cash" | "qris" | "card" | "transfer" | "ewallet";
type CartItem = { id: string; productId: string; name: string; price: number; qty: number; note: string; sent: boolean; options: string[] };
type ServerOrder = {
  id: string; order_no: string | null; type: OrderType; discount: number; created_at: string;
  order_items: { id: string; product_id: string | null; name: string; qty: number; unit_price: number; note: string | null }[];
};

function catEmoji(name: string, kind: "food" | "drink"): string {
  const n = name.toLowerCase();
  const map: [RegExp, string][] = [
    [/nasi/, "🍚"], [/bakmi|ramen|mie/, "🍜"], [/ayam/, "🍗"], [/sate|bakar/, "🍢"], [/burger/, "🍔"], [/pizza/, "🍕"],
    [/kopi|coffee/, "☕"], [/teh|tea/, "🍵"], [/jus|juice/, "🧃"], [/camil|snack|goreng/, "🍟"],
    [/dessert|kue|manis|cake/, "🍰"], [/minum|drink|beverage|es\b/, "🥤"], [/makan|food/, "🍽️"],
  ];
  for (const [re, e] of map) if (re.test(n)) return e;
  return kind === "drink" ? "🥤" : "🍽️";
}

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
const DEFAULT_SETTINGS: SettingsRow = { restaurant_name: "GH Corner", address: "", phone: "", receipt_footer: "", tax_percent: 0, service_percent: 0, order_prefix: "GHC" };

export default function PosClient() {
  const search = useSearchParams();
  const router = useRouter();
  const tableParam = search.get("table");

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [settings, setSettings] = useState<SettingsRow>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const orderIdRef = useRef<string | null>(null);
  const metaRef = useRef<{ orderNo: string; created: boolean; createdAt: string } | null>(null);
  const [type, setType] = useState<OrderType>("dine_in");
  const [tableId, setTableId] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [showCart, setShowCart] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState<Method>("cash");
  const [received, setReceived] = useState(0);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<{ receipt: ReceiptData; change: number } | null>(null);
  const [optionFor, setOptionFor] = useState<Product | null>(null);
  const [pickVariant, setPickVariant] = useState<Variant | null>(null);
  const [pickToppings, setPickToppings] = useState<Variant[]>([]);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const notify = useCallback((text: string, ok = true) => {
    setToast({ text, ok });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const refreshTables = useCallback(async () => {
    const r = await loadTables();
    setTables(r.tables);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const { catalog } = await loadCatalog();
        setCategories(catalog.categories);
        setProducts(catalog.products);
        setVariants(catalog.variants);
        setTables(catalog.tables);
        setSettings(catalog.settings);
      } catch (e) {
        setLoadErr(e instanceof Error ? e.message : "Gagal memuat data kasir.");
      }
      setLoading(false);
    })();
  }, []);

  // Buka pesanan yang masih berjalan di meja yang dipilih (server atau lokal)
  useEffect(() => {
    if (!tableParam || products.length === 0) return;
    setTableId(tableParam);
    (async () => {
      let server: ServerOrder | null = null;
      let serverOk = false;
      if (navigator.onLine) {
        try {
          const { data, error } = await supabase
            .from("orders")
            .select("id,order_no,type,discount,created_at,order_items(id,product_id,name,qty,unit_price,note)")
            .eq("table_id", tableParam)
            .in("status", ["open", "held", "sent"])
            .order("created_at", { ascending: false })
            .limit(1);
          if (!error) {
            serverOk = true;
            server = ((data ?? []) as unknown as ServerOrder[])[0] ?? null;
          }
        } catch { /* pakai data lokal */ }
      }
      const local = await getLocalOrderForTable(tableParam);
      const localPending = local ? await hasPending(local.id) : false;
      let use: { id: string; orderNo: string; createdAt: string; type: OrderType; discount: number; items: CartItem[] } | null = null;
      if (local && (localPending || !serverOk)) {
        use = {
          id: local.id, orderNo: local.orderNo, createdAt: local.createdAt, type: local.type, discount: local.discount,
          items: local.items.map((i) => ({ ...i, sent: true })),
        };
      } else if (server) {
        use = {
          id: server.id, orderNo: server.order_no ?? "", createdAt: server.created_at, type: server.type, discount: Number(server.discount),
          items: server.order_items.map((i) => ({
            id: i.id, productId: i.product_id ?? "", name: i.name, price: Number(i.unit_price),
            qty: i.qty, note: i.note ?? "", sent: true, options: [],
          })),
        };
      }
      if (local && serverOk && !localPending && (!server || server.id !== local.id)) await deleteLocalOrder(local.id);
      const u = use;
      if (u) {
        orderIdRef.current = u.id;
        metaRef.current = { orderNo: u.orderNo || makeOrderNo(settings.order_prefix), created: true, createdAt: u.createdAt };
        setType(u.type);
        setDiscount(u.discount);
        setCart((cur) => [...u.items, ...cur.filter((i) => !i.sent)]);
      } else if (orderIdRef.current) {
        orderIdRef.current = null;
        metaRef.current = null;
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

  // Menu dikelompokkan per kategori (tiap kategori punya judul sendiri)
  const groups = useMemo(() => {
    const list = categories
      .map((c) => ({ id: c.id, name: c.name, emoji: catEmoji(c.name, c.kind), items: visible.filter((p) => p.category_id === c.id) }))
      .filter((g) => g.items.length > 0);
    const other = visible.filter((p) => !p.category_id || !categories.some((c) => c.id === p.category_id));
    if (other.length > 0) list.push({ id: "other", name: "Lainnya", emoji: "🍽️", items: other });
    return list;
  }, [categories, visible]);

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
    metaRef.current = null;
    setDiscount(0);
    setTableId(null);
    setReceived(0);
    setPayOpen(false);
    setShowCart(false);
    if (tableParam) router.replace("/pos");
  }

  const tableLabel = () => {
    const t = tables.find((x) => x.id === tableId);
    return type === "dine_in" && t ? `Meja ${t.number}` : type === "delivery" ? "Delivery" : "Takeaway";
  };

  // Simpan ke perangkat + antrean sinkronisasi (tidak menunggu internet)
  async function commit(pay: { method: Method; received: number } | null) {
    const user = await getCurrentUser();
    if (!user) throw new Error("Sesi login tidak ditemukan. Silakan login ulang saat online.");
    const dine = type === "dine_in" && !!tableId;
    const id = orderIdRef.current ?? crypto.randomUUID();
    const meta = metaRef.current ?? { orderNo: makeOrderNo(settings.order_prefix), created: false, createdAt: new Date().toISOString() };
    const nowIso = new Date().toISOString();
    const fresh = cart.filter((i) => !i.sent);
    const fields = { table_id: dine ? tableId : null, type, status: "sent", subtotal, discount: disc, tax, service, total };

    const ops: NewOp[] = [];
    if (!meta.created) {
      ops.push({
        group: id, kind: "upsert", table: "orders", ignoreDuplicates: true,
        rows: [{ id, order_no: meta.orderNo, ...fields, cashier_id: user.id, device_id: navigator.userAgent.slice(0, 60), created_at: meta.createdAt }],
      });
    }
    ops.push({ group: id, kind: "update", table: "orders", match: { id }, patch: fields });
    if (fresh.length > 0) {
      ops.push({
        group: id, kind: "upsert", table: "order_items", ignoreDuplicates: true,
        rows: fresh.map((i) => ({
          id: i.id, order_id: id, product_id: i.productId || null, name: i.name, qty: i.qty,
          unit_price: i.price, discount: 0, note: i.note || null, options: i.options,
        })),
      });
      const groups: Record<string, CartItem[]> = {};
      fresh.forEach((i) => {
        const st = stationOf(i.productId);
        if (!groups[st]) groups[st] = [];
        groups[st].push(i);
      });
      ops.push({
        group: id, kind: "upsert", table: "kitchen_tickets", ignoreDuplicates: true,
        rows: Object.entries(groups).map(([station, items]) => ({
          id: crypto.randomUUID(), order_id: id, station, status: "new", created_at: nowIso,
          items: items.map((i) => ({ name: i.name, qty: i.qty, note: i.note })),
        })),
      });
    }
    const t = tables.find((x) => x.id === tableId);
    if (dine && !pay) {
      ops.push({ group: id, kind: "update", table: "tables", match: { id: tableId as string }, patch: { status: "occupied", occupied_since: t?.occupied_since ?? nowIso } });
    }
    if (pay) {
      ops.push({
        group: id, kind: "upsert", table: "payments", ignoreDuplicates: true,
        rows: [{
          id: crypto.randomUUID(), order_id: id, method: pay.method, amount: total, received: pay.received,
          change_amount: Math.max(0, pay.received - total), created_by: user.id, created_at: nowIso,
        }],
      });
      ops.push({ group: id, kind: "update", table: "orders", match: { id }, patch: { status: "paid", paid_at: nowIso } });
      if (dine) ops.push({ group: id, kind: "update", table: "tables", match: { id: tableId as string }, patch: { status: "cleaning", occupied_since: null } });
    }

    await commitLocal({
      ops,
      putOrder: pay ? undefined : {
        id, orderNo: meta.orderNo, tableId: dine ? tableId : null, type, discount: disc, total, createdAt: meta.createdAt,
        items: cart.map((i) => ({ id: i.id, productId: i.productId, name: i.name, price: i.price, qty: i.qty, note: i.note, options: i.options })),
      },
      deleteOrderId: pay ? id : undefined,
    });
    orderIdRef.current = pay ? null : id;
    metaRef.current = pay ? null : { orderNo: meta.orderNo, created: true, createdAt: meta.createdAt };
    void syncNow();
    return { orderNo: meta.orderNo, fresh, userName: user.name };
  }

  async function sendToKitchen() {
    if (busy) return;
    if (!cart.some((i) => !i.sent)) return notify("Tidak ada item baru untuk dikirim.", false);
    if (type === "dine_in" && !tableId) return notify("Pilih meja terlebih dahulu.", false);
    setBusy(true);
    try {
      const label = tableLabel();
      const r = await commit(null);
      setCart((cur) => cur.map((i) => ({ ...i, sent: true })));
      await refreshTables();
      notify(navigator.onLine ? "Pesanan dikirim ke dapur." : "Offline: pesanan disimpan di perangkat dan dikirim saat online.");
      if (getPrintPrefs().autoKot && r.fresh.length > 0) {
        try {
          await printKotInfo(r.orderNo, label, r.fresh.map((i) => ({ name: i.name, qty: i.qty, note: i.note, station: stationOf(i.productId) })));
        } catch {
          notify("Pesanan tersimpan, tetapi cetak KOT gagal.", false);
        }
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Gagal menyimpan pesanan.", false);
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (busy || cart.length === 0) return;
    if (method === "cash" && received < total) return notify("Uang diterima kurang dari total.", false);
    setBusy(true);
    try {
      const got = method === "cash" ? received : total;
      const change = Math.max(0, got - total);
      const label = tableLabel();
      const tnum = tables.find((x) => x.id === tableId)?.number ?? null;
      const items = cart.map((i) => ({ name: i.name, qty: i.qty, price: i.price, note: i.note }));
      const r = await commit({ method, received: got });
      const receipt: ReceiptData = {
        restaurant: settings.restaurant_name, address: settings.address, phone: settings.phone, footer: settings.receipt_footer,
        orderNo: r.orderNo, date: new Date(), table: type === "dine_in" ? tnum : null, type, cashier: r.userName,
        items, subtotal, discount: disc, tax, service, total, taxPct: settings.tax_percent, servicePct: settings.service_percent,
        payments: [{ method, amount: total, received: got, change }],
      };
      void label;
      await refreshTables();
      setPaid({ receipt, change });
      notify(navigator.onLine ? "Pembayaran berhasil." : "Offline: pembayaran disimpan dan dikirim saat online.");
      if (getPrintPrefs().autoReceipt) printReceiptData(receipt).catch(() => notify("Cetak struk gagal.", false));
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
  if (loadErr) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{loadErr}</p>;

  return (
    <div className="flex gap-5 md:h-[calc(100vh-130px)]">
      {/* Daftar menu */}
      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex justify-end gap-2">
          <Link href="/history" className="flex h-11 items-center rounded-xl bg-white px-3 text-sm font-medium text-slate-600 shadow-sm">Riwayat</Link>
          <PrinterButton />
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-4 top-3.5 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari menu..."
            className="h-12 w-full rounded-full border border-slate-200 bg-white pl-11 pr-4 outline-none focus:border-brand" />
        </div>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {[{ id: "all", name: "Semua", kind: "food" as const }, ...categories.filter((c) => products.some((p) => p.category_id === c.id))].map((c) => (
            <button key={c.id} onClick={() => setActiveCat(c.id)}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition ${activeCat === c.id ? "bg-brand text-white shadow" : "bg-white text-slate-600 shadow-sm"}`}>
              <span>{c.id === "all" ? "⭐" : catEmoji(c.name, c.kind)}</span>{c.name}
            </button>
          ))}
        </div>
        {products.length === 0 ? (
          <p className="rounded-card bg-white p-8 text-center text-slate-500">Belum ada menu. Tambahkan lewat menu Products.</p>
        ) : visible.length === 0 ? (
          <p className="rounded-card bg-white p-8 text-center text-slate-500">Menu tidak ditemukan.</p>
        ) : (
          <div className="flex-1 space-y-8 overflow-y-auto px-1 pb-32 md:pb-4">
            {groups.map((g) => (
              <section key={g.id} aria-label={g.name}>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-base font-bold text-cocoa"><span>{g.emoji}</span>{g.name}</h3>
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-dark">{g.items.length} menu</span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-14 pt-12 sm:grid-cols-3 xl:grid-cols-4">
                  {g.items.map((p) => (
                    <button key={p.id} onClick={() => add(p)}
                      className="relative flex flex-col items-center rounded-3xl bg-white px-3 pb-3 pt-14 text-center shadow-sm transition active:scale-[0.97]">
                      <span className="absolute -top-10 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-4xl font-bold text-brand-dark shadow-lg ring-4 ring-surface">
                        {p.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                        ) : (
                          p.name.charAt(0)
                        )}
                      </span>
                      <p className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-slate-800">{p.name}</p>
                      <p className="mt-1 text-base font-bold text-cocoa">{rupiah(p.price)}</p>
                      <span className="mt-2 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white shadow"><Plus size={16} /></span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {/* Tombol keranjang (HP) */}
      <button onClick={() => setShowCart(true)}
        className="fixed bottom-24 left-4 right-4 z-20 flex h-14 items-center justify-between rounded-2xl bg-accent px-5 font-semibold text-white shadow-lg md:hidden">
        <span className="flex items-center gap-2"><ShoppingBag size={20} /> Pesanan ({count})</span>
        <span>{rupiah(total)}</span>
      </button>

      {/* Keranjang */}
      <aside className={`${showCart ? "fixed inset-0 z-30 flex" : "hidden"} flex-col bg-white p-5 md:static md:flex md:w-96 md:shrink-0 md:rounded-[28px] md:shadow-sm`}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-cocoa">Pesanan</h2>
            <p className="text-xs text-slate-500">{tableLabel()}</p>
          </div>
          <button onClick={() => setShowCart(false)} className="rounded-lg p-2 text-slate-500 md:hidden" aria-label="Tutup"><X /></button>
        </div>
        <div className="mb-3 grid grid-cols-3 rounded-full bg-slate-100 p-1">
          {TYPES.map((t) => (
            <button key={t.key} onClick={() => setType(t.key)}
              className={`min-h-[40px] rounded-full text-sm font-medium transition ${type === t.key ? "bg-brand text-white shadow" : "text-slate-500"}`}>
              {t.label}
            </button>
          ))}
        </div>
        {type === "dine_in" && (
          <select value={tableId ?? ""} onChange={(e) => chooseTable(e.target.value)}
            className="mb-3 h-12 rounded-full border border-slate-200 bg-white px-4">
            <option value="">Pilih meja...</option>
            {pickable.map((t) => (
              <option key={t.id} value={t.id}>Meja {t.number}{t.status === "occupied" ? " (terisi)" : ""}</option>
            ))}
          </select>
        )}
        <div className="flex-1 space-y-3 overflow-y-auto">
          {cart.length === 0 && <p className="py-10 text-center text-sm text-slate-400">Belum ada item. Ketuk menu untuk menambah.</p>}
          {cart.map((i) => (
            <div key={i.id} className="rounded-2xl bg-slate-50 p-3">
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
                    <button onClick={() => changeQty(i.id, -1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white" aria-label="Kurangi"><Minus size={16} /></button>
                    <span className="w-8 text-center font-semibold">{i.qty}</span>
                    <button onClick={() => changeQty(i.id, 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white" aria-label="Tambah"><Plus size={16} /></button>
                    <button onClick={() => changeQty(i.id, -i.qty)} className="ml-auto text-red-500" aria-label="Hapus"><Trash2 size={18} /></button>
                  </div>
                  <input value={i.note} onChange={(e) => setNote(i.id, e.target.value)} placeholder="Catatan (mis. tanpa pedas)"
                    className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand" />
                </>
              )}
            </div>
          ))}
        </div>
        <div className="relative my-4 border-t-2 border-dashed border-slate-200">
          <span className="absolute -left-7 -top-3 h-6 w-6 rounded-full bg-surface" />
          <span className="absolute -right-7 -top-3 h-6 w-6 rounded-full bg-surface" />
        </div>
        <div className="space-y-1 text-sm">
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
            className="h-12 rounded-full bg-cocoa font-semibold text-white disabled:opacity-50">Kirim ke Dapur</button>
          <button onClick={() => { setReceived(total); setPayOpen(true); }} disabled={busy || cart.length === 0}
            className="h-12 rounded-full bg-accent font-semibold text-white disabled:opacity-50">Bayar</button>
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
              <button onClick={() => { printReceiptData(paid.receipt).catch((e: unknown) => notify(e instanceof Error ? e.message : "Cetak gagal.", false)); }}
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
