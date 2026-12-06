import { openDB, type IDBPDatabase } from "idb";
import { supabase } from "@/lib/supabase/client";

// ---------- Tipe ----------
export type OrderType = "dine_in" | "takeaway" | "delivery";
export type Category = { id: string; name: string; kind: "food" | "drink" };
export type Product = { id: string; category_id: string | null; name: string; price: number; image_url: string | null };
export type Variant = { id: string; product_id: string; name: string; kind: "variant" | "topping"; price_delta: number };
export type TableRow = { id: string; number: string; capacity: number; status: string; occupied_since: string | null };
export type SettingsRow = {
  restaurant_name: string; address: string; phone: string; receipt_footer: string;
  tax_percent: number; service_percent: number; order_prefix: string;
};
export type Catalog = { categories: Category[]; products: Product[]; variants: Variant[]; tables: TableRow[]; settings: SettingsRow; savedAt: number };
export type LocalItem = { id: string; productId: string; name: string; price: number; qty: number; note: string; options: string[] };
export type LocalOrder = { id: string; orderNo: string; tableId: string | null; type: OrderType; discount: number; total: number; createdAt: string; items: LocalItem[] };
export type Op = {
  seq?: number; group: string; kind: "upsert" | "update"; table: string;
  rows?: Record<string, unknown>[]; ignoreDuplicates?: boolean;
  patch?: Record<string, unknown>; match?: Record<string, string>;
  status: "pending" | "failed"; error?: string;
};
export type NewOp = Omit<Op, "seq" | "status" | "error">;
export type CachedUser = { id: string; name: string; role: string };
export type SyncInfo = { online: boolean; syncing: boolean; pending: number; failed: number; lastError: string };

// ---------- IndexedDB ----------
let dbp: Promise<IDBPDatabase> | null = null;
function getDb(): Promise<IDBPDatabase> {
  if (!dbp) {
    dbp = openDB("ghc-pos", 1, {
      upgrade(db) {
        db.createObjectStore("kv");
        db.createObjectStore("outbox", { keyPath: "seq", autoIncrement: true });
        db.createObjectStore("orders", { keyPath: "id" });
      },
    });
  }
  return dbp;
}
async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await getDb()).get("kv", key)) as T | undefined;
}
async function kvSet(key: string, value: unknown): Promise<void> {
  await (await getDb()).put("kv", value, key);
}

export function makeOrderNo(prefix: string): string {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${prefix || "GHC"}-${ymd}-${hex}`;
}

// ---------- Pengguna tersimpan (untuk sesi offline) ----------
export async function cacheUser(): Promise<void> {
  try {
    if (!navigator.onLine) return;
    const { data } = await supabase.auth.getUser();
    const u = data.user;
    if (!u) return;
    const { data: p } = await supabase.from("profiles").select("full_name,role_key").eq("id", u.id).single();
    await kvSet("user", { id: u.id, name: String(p?.full_name ?? ""), role: String(p?.role_key ?? "staff") });
  } catch { /* abaikan */ }
}
export async function clearUser(): Promise<void> {
  try { await (await getDb()).delete("kv", "user"); } catch { /* abaikan */ }
}
export async function getCurrentUser(): Promise<CachedUser | null> {
  const cached = await kvGet<CachedUser>("user");
  try {
    const { data } = await supabase.auth.getSession(); // membaca sesi lokal, tanpa jaringan
    const u = data.session?.user;
    if (u) return cached && cached.id === u.id ? cached : { id: u.id, name: "", role: cached?.role ?? "staff" };
  } catch { /* lanjut ke data tersimpan */ }
  return cached ?? null;
}

// ---------- Katalog (menu, meja, pengaturan) ----------
async function withOverlay(tables: TableRow[]): Promise<TableRow[]> {
  const ops = (await (await getDb()).getAll("outbox")) as Op[];
  const map = new Map(tables.map((t) => [t.id, { ...t }] as const));
  ops.forEach((o) => {
    if (o.table === "tables" && o.kind === "update" && o.status !== "failed" && o.match?.id) {
      const t = map.get(o.match.id);
      if (t) Object.assign(t, o.patch ?? {});
    }
  });
  return [...map.values()];
}

const DEFAULT_SETTINGS: SettingsRow = { restaurant_name: "GH Corner", address: "", phone: "", receipt_footer: "", tax_percent: 0, service_percent: 0, order_prefix: "GHC" };

export async function loadCatalog(): Promise<{ catalog: Catalog; offline: boolean }> {
  try {
    if (!navigator.onLine) throw new Error("offline");
    const [c, p, v, t, s] = await Promise.all([
      supabase.from("categories").select("id,name,kind").order("sort_order"),
      supabase.from("products").select("id,category_id,name,price,image_url").eq("is_active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,name,kind,price_delta"),
      supabase.from("tables").select("id,number,capacity,status,occupied_since").order("number"),
      supabase.from("settings").select("restaurant_name,address,phone,receipt_footer,tax_percent,service_percent,order_prefix").eq("id", 1).single(),
    ]);
    const bad = [c, p, v, t].find((r) => r.error);
    if (bad?.error) throw new Error(bad.error.message);
    const sd = (s.data ?? {}) as Partial<SettingsRow>;
    const catalog: Catalog = {
      categories: (c.data ?? []) as Category[],
      products: ((p.data ?? []) as Product[]).map((x) => ({ ...x, price: Number(x.price) })),
      variants: ((v.data ?? []) as Variant[]).map((x) => ({ ...x, price_delta: Number(x.price_delta) })),
      tables: (t.data ?? []) as TableRow[],
      settings: {
        ...DEFAULT_SETTINGS, ...sd,
        tax_percent: Number(sd.tax_percent ?? 0), service_percent: Number(sd.service_percent ?? 0),
        address: sd.address ?? "", phone: sd.phone ?? "", receipt_footer: sd.receipt_footer ?? "",
      },
      savedAt: Date.now(),
    };
    await kvSet("catalog", catalog);
    return { catalog: { ...catalog, tables: await withOverlay(catalog.tables) }, offline: false };
  } catch {
    const cached = await kvGet<Catalog>("catalog");
    if (!cached) throw new Error("Data kasir belum tersimpan di perangkat ini. Buka halaman ini sekali saat online.");
    return { catalog: { ...cached, tables: await withOverlay(cached.tables) }, offline: true };
  }
}

export async function loadTables(): Promise<{ tables: TableRow[]; offline: boolean }> {
  try {
    if (!navigator.onLine) throw new Error("offline");
    const { data, error } = await supabase.from("tables").select("id,number,capacity,status,occupied_since").order("number");
    if (error) throw new Error(error.message);
    const tables = (data ?? []) as TableRow[];
    const cat = await kvGet<Catalog>("catalog");
    if (cat) await kvSet("catalog", { ...cat, tables });
    return { tables: await withOverlay(tables), offline: false };
  } catch {
    const cat = await kvGet<Catalog>("catalog");
    return { tables: await withOverlay(cat?.tables ?? []), offline: true };
  }
}

// ---------- Pesanan lokal & antrean ----------
export async function listLocalOrders(): Promise<LocalOrder[]> {
  return (await (await getDb()).getAll("orders")) as LocalOrder[];
}
export async function getLocalOrderForTable(tableId: string): Promise<LocalOrder | null> {
  const all = await listLocalOrders();
  return all.filter((o) => o.tableId === tableId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}
export async function deleteLocalOrder(id: string): Promise<void> {
  await (await getDb()).delete("orders", id);
}
export async function hasPending(group: string): Promise<boolean> {
  const ops = (await (await getDb()).getAll("outbox")) as Op[];
  return ops.some((o) => o.group === group);
}
export async function countOutbox(): Promise<number> {
  return ((await (await getDb()).getAll("outbox")) as Op[]).length;
}

export async function commitLocal(args: { ops: NewOp[]; putOrder?: LocalOrder; deleteOrderId?: string }): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["outbox", "orders"], "readwrite");
  for (const op of args.ops) await tx.objectStore("outbox").add({ ...op, status: "pending" });
  if (args.putOrder) await tx.objectStore("orders").put(args.putOrder);
  if (args.deleteOrderId) await tx.objectStore("orders").delete(args.deleteOrderId);
  await tx.done;
  void refreshSyncInfo();
}

// ---------- Status sinkronisasi ----------
let info: SyncInfo = { online: true, syncing: false, pending: 0, failed: 0, lastError: "" };
const listeners = new Set<(i: SyncInfo) => void>();
function setInfo(patch: Partial<SyncInfo>) {
  info = { ...info, ...patch };
  listeners.forEach((l) => l(info));
}
export const getSyncInfo = (): SyncInfo => info;
export function subscribeSync(cb: (i: SyncInfo) => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
export async function refreshSyncInfo(): Promise<void> {
  try {
    const ops = (await (await getDb()).getAll("outbox")) as Op[];
    setInfo({
      online: typeof navigator === "undefined" ? true : navigator.onLine,
      pending: ops.filter((o) => o.status === "pending").length,
      failed: ops.filter((o) => o.status === "failed").length,
    });
  } catch { /* IndexedDB tidak tersedia */ }
}

// ---------- Sinkronisasi ----------
const isNet = (m: string) => !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|aborted/i.test(m);
const isAuth = (m: string, code?: string) => /jwt|token|not authenticated/i.test(m) || code === "PGRST301" || code === "PGRST303";

async function runOp(op: Op): Promise<{ error: { message: string; code?: string } | null; count: number }> {
  if (op.kind === "upsert") {
    const { error } = await supabase.from(op.table).upsert(op.rows ?? [], { onConflict: "id", ignoreDuplicates: !!op.ignoreDuplicates });
    return { error, count: 1 };
  }
  const { data, error } = await supabase.from(op.table).update(op.patch ?? {}).match(op.match ?? {}).select("id");
  return { error, count: Array.isArray(data) ? data.length : 0 };
}

let running = false;
export async function syncNow(): Promise<void> {
  if (typeof navigator === "undefined") return;
  if (!navigator.onLine) { void refreshSyncInfo(); return; }
  const work = async () => {
    if (running) return;
    running = true;
    setInfo({ syncing: true });
    let stop = "";
    try {
      const db = await getDb();
      const ops = (await db.getAll("outbox")) as Op[];
      const blocked = new Set<string>();
      let authRetried = false;
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op.status === "failed") { blocked.add(op.group); continue; }
        if (blocked.has(op.group)) {
          await db.put("outbox", { ...op, status: "failed", error: "Menunggu operasi sebelumnya yang gagal." });
          continue;
        }
        let res: { error: { message: string; code?: string } | null; count: number };
        try { res = await runOp(op); }
        catch (e) { res = { error: { message: e instanceof Error ? e.message : String(e) }, count: 0 }; }
        if (!res.error && op.kind === "update" && res.count === 0) {
          res = { error: { message: "Data tidak ditemukan atau akses ditolak." }, count: 0 };
        }
        if (!res.error) { await db.delete("outbox", op.seq as number); continue; }
        const msg = res.error.message;
        if (isNet(msg)) { stop = "Server tidak terjangkau."; break; }
        if (isAuth(msg, res.error.code)) {
          if (!authRetried) {
            authRetried = true;
            const r = await supabase.auth.refreshSession();
            if (!r.error) { i--; continue; }
          }
          stop = "Sesi login berakhir. Login ulang agar data bisa tersinkron.";
          break;
        }
        await db.put("outbox", { ...op, status: "failed", error: msg });
        blocked.add(op.group);
      }
    } catch (e) {
      stop = e instanceof Error ? e.message : "Sinkronisasi gagal.";
    } finally {
      running = false;
    }
    await refreshSyncInfo();
    setInfo({ syncing: false, lastError: stop && info.pending + info.failed > 0 ? stop : "" });
  };
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (locks) await locks.request("ghc-sync", work);
  else await work();
}

export async function listFailed(): Promise<string[]> {
  const ops = (await (await getDb()).getAll("outbox")) as Op[];
  return ops.filter((o) => o.status === "failed" && o.error && !o.error.startsWith("Menunggu")).map((o) => `${o.table}: ${o.error}`);
}
export async function retryFailed(): Promise<void> {
  const db = await getDb();
  const ops = (await db.getAll("outbox")) as Op[];
  for (const o of ops) if (o.status === "failed") await db.put("outbox", { ...o, status: "pending", error: undefined });
  await refreshSyncInfo();
  await syncNow();
}
export async function discardFailed(): Promise<void> {
  const db = await getDb();
  const ops = (await db.getAll("outbox")) as Op[];
  const groups = new Set(ops.filter((o) => o.status === "failed").map((o) => o.group));
  for (const o of ops) if (groups.has(o.group)) await db.delete("outbox", o.seq as number);
  for (const g of groups) await db.delete("orders", g);
  await refreshSyncInfo();
}

let started = false;
export function startSyncLoop(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  const kick = () => { void refreshSyncInfo(); if (navigator.onLine) void syncNow(); };
  window.addEventListener("online", kick);
  window.addEventListener("offline", () => { void refreshSyncInfo(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") kick(); });
  setInterval(kick, 30000);
  kick();
}
