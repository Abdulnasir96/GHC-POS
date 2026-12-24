import { supabase } from "@/lib/supabase/client";

export type Line = { t: string; a?: "l" | "c" | "r"; b?: boolean; big?: boolean; logo?: boolean };
export type PrintPrefs = { method: "browser" | "rawbt" | "ble"; width: 58 | 80; autoKot: boolean; autoReceipt: boolean; logo: boolean; bold: boolean; cols: number; areaMm: number };
export type KotItem = { name: string; qty: number; note: string; station: "kitchen" | "bar" };

const KEY = "ghc_print_prefs";
export const DEFAULT_PREFS: PrintPrefs = { method: "browser", width: 58, autoKot: false, autoReceipt: false, logo: true, bold: true, cols: 0, areaMm: 0 };
// Jumlah kolom teks per baris. Cetak lewat browser memakai area cetak yang lebih sempit, jadi kolomnya lebih sedikit.
export const colsFor = (w: number, method: PrintPrefs["method"] = "rawbt", custom = 0): number =>
  custom > 0 ? custom : method === "browser" ? (w === 80 ? 36 : 24) : w === 80 ? 48 : 32;

export function getPrintPrefs(): PrintPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<PrintPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}
export function setPrintPrefs(p: PrintPrefs) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* abaikan */ }
}

// ---------- Tata letak teks ----------
const ascii = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "?");
const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");
const TYPE_LABEL: Record<string, string> = { dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery" };
const METHOD_LABEL: Record<string, string> = { cash: "Tunai", qris: "QRIS", card: "Kartu", transfer: "Transfer", ewallet: "E-Wallet" };

// Mengembalikan satu baris "kiri ... kanan". Jika tidak muat, nilai kanan dipindah ke baris berikutnya (dipisah \n).
function row(left: string, right: string, cols: number): string {
  const l = ascii(left), r = ascii(right);
  if (l.length + r.length + 1 > cols) return l.slice(0, cols) + "\n" + " ".repeat(Math.max(0, cols - r.length)) + r.slice(-cols);
  return l + " ".repeat(cols - l.length - r.length) + r;
}
function wrap(s: string, cols: number): string[] {
  const out: string[] = [];
  let cur = "";
  ascii(s).split(" ").forEach((w) => {
    if ((cur + " " + w).trim().length > cols) { if (cur) out.push(cur); cur = w.slice(0, cols); }
    else cur = (cur + " " + w).trim();
  });
  if (cur) out.push(cur);
  return out;
}
const hr = (cols: number): Line => ({ t: "-".repeat(cols) });
const p2 = (n: number) => String(n).padStart(2, "0");
const dt = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;

export type KotInfo = { orderNo: string; label: string; station: "kitchen" | "bar"; time: Date; items: { name: string; qty: number; note: string }[] };

export function kotLines(k: KotInfo, cols: number): Line[] {
  const lines: Line[] = [{ t: k.station === "bar" ? "** BAR **" : "** DAPUR **", a: "c", b: true }];
  wrap(k.label, Math.max(8, Math.floor(cols / 2))).forEach((w) => lines.push({ t: w, a: "c", big: true }));
  lines.push({ t: k.orderNo, a: "c" }, { t: dt(k.time), a: "c" }, hr(cols));
  k.items.forEach((i) => {
    wrap(`${i.qty}x ${i.name}`, cols).forEach((w) => lines.push({ t: w, b: true }));
    if (i.note) wrap(`  > ${i.note}`, cols).forEach((w) => lines.push({ t: w }));
  });
  lines.push(hr(cols));
  return lines;
}

export type ReceiptData = {
  restaurant: string; address: string; phone: string; footer: string;
  orderNo: string; date: Date; table: string | null; type: string; cashier: string;
  items: { name: string; qty: number; price: number; note: string }[];
  subtotal: number; discount: number; tax: number; service: number; total: number;
  taxPct: number; servicePct: number;
  payments: { method: string; amount: number; received: number; change: number }[];
};

export function receiptLines(d: ReceiptData, cols: number): Line[] {
  const L: Line[] = [{ t: "", logo: true }];
  const add = (text: string, extra: Partial<Line> = {}) => text.split("\n").forEach((t) => L.push({ t, ...extra }));
  wrap(d.restaurant, Math.max(8, Math.floor(cols / 2))).forEach((w) => L.push({ t: w, a: "c", big: true }));
  if (d.address) wrap(d.address, cols).forEach((w) => L.push({ t: w, a: "c" }));
  if (d.phone) L.push({ t: d.phone, a: "c" });
  L.push(hr(cols));
  add(row("No", d.orderNo, cols));
  add(row("Tgl", dt(d.date), cols));
  add(row(d.table ? "Meja" : "Tipe", d.table ?? (TYPE_LABEL[d.type] ?? d.type), cols));
  if (d.cashier) add(row("Kasir", d.cashier, cols));
  L.push(hr(cols));
  d.items.forEach((i) => {
    wrap(i.name, cols).forEach((w) => L.push({ t: w, b: true }));
    add(row(`  ${i.qty} x ${fmt(i.price)}`, fmt(i.qty * i.price), cols));
    if (i.note) wrap(`  (${i.note})`, cols).forEach((w) => L.push({ t: w }));
  });
  L.push(hr(cols));
  add(row("Subtotal", fmt(d.subtotal), cols));
  if (d.discount > 0) add(row("Diskon", "-" + fmt(d.discount), cols));
  if (d.tax > 0) add(row(`Pajak (${d.taxPct}%)`, fmt(d.tax), cols));
  if (d.service > 0) add(row(`Service (${d.servicePct}%)`, fmt(d.service), cols));
  add(row("TOTAL", "Rp " + fmt(d.total), cols), { b: true });
  if (d.payments.length > 0) {
    L.push(hr(cols));
    d.payments.forEach((p) => {
      add(row(METHOD_LABEL[p.method] ?? p.method, fmt(p.received), cols));
      if (p.change > 0) add(row("Kembali", fmt(p.change), cols), { b: true });
    });
  }
  L.push(hr(cols));
  if (d.footer) wrap(d.footer, cols).forEach((w) => L.push({ t: w, a: "c" }));
  return L;
}

// ---------- Render ESC/POS ----------
function toBytes(lines: Line[], cols: number, bold: boolean, logo: number[] | null): number[] {
  const out: number[] = [0x1b, 0x40];
  lines.forEach((l) => {
    if (l.logo) {
      if (logo) { out.push(0x1b, 0x61, 1); logo.forEach((b) => out.push(b)); out.push(0x0a); }
      return;
    }
    const big = !!l.big && ascii(l.t).length <= Math.floor(cols / 2);
    out.push(0x1b, 0x61, l.a === "c" ? 1 : l.a === "r" ? 2 : 0);
    out.push(0x1b, 0x45, l.b || l.big || bold ? 1 : 0);
    out.push(0x1d, 0x21, big ? 0x11 : 0);
    for (const ch of ascii(l.t)) out.push(ch.charCodeAt(0));
    out.push(0x0a);
  });
  out.push(0x1b, 0x45, 0, 0x1d, 0x21, 0, 0x1b, 0x61, 0, 0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0x03);
  return out;
}

// Logo hitam-putih (public/logo-print-160.png untuk 58mm, 224 untuk 80mm) diubah menjadi perintah gambar ESC/POS (GS v 0).
const logoCache = new Map<number, number[]>();
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Logo gagal dimuat."));
    img.src = src;
  });
}
async function logoRaster(width: number): Promise<number[] | null> {
  const dots = width === 80 ? 224 : 160;
  const hit = logoCache.get(dots);
  if (hit) return hit;
  try {
    const img = await loadImage(`/logo-print-${dots}.png`);
    const w = Math.floor(img.width / 8) * 8;
    const h = img.height;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, w, h).data;
    const bpr = w / 8;
    const out: number[] = [];
    for (let y0 = 0; y0 < h; y0 += 128) {
      const bh = Math.min(128, h - y0);
      out.push(0x1d, 0x76, 0x30, 0, bpr & 255, bpr >> 8, bh & 255, bh >> 8);
      for (let y = y0; y < y0 + bh; y++) {
        for (let bx = 0; bx < bpr; bx++) {
          let b = 0;
          for (let bit = 0; bit < 8; bit++) {
            const i = (y * w + bx * 8 + bit) * 4;
            if ((px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 < 128) b |= 0x80 >> bit;
          }
          out.push(b);
        }
      }
    }
    logoCache.set(dots, out);
    return out;
  } catch {
    return null;
  }
}
function toBase64(bytes: number[]): string {
  let s = "";
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}

// ---------- Cetak lewat browser ----------
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function printHtml(docs: Line[][], cols: number, width: number, bold: boolean, areaMm: number): Promise<void> {
  // Area cetak dibuat lebih sempit dari kertas karena kebanyakan printer tidak mencetak sampai tepi kertas.
  const widthMm = areaMm > 0 ? areaMm : width === 80 ? 66 : 44;
  const px = (widthMm * 96) / 25.4;
  const font = Math.min(14, Math.floor((px / (cols * 0.6)) * 10) / 10);
  const logoMm = Math.min(width === 80 ? 30 : 26, Math.round(widthMm * 0.6));
  const body = docs.map((lines) =>
    `<div class="doc">${lines.map((l) => {
      if (l.logo) return `<div style="text-align:center"><img src="${location.origin}/logo-print-224.png" style="width:${logoMm}mm;display:block;margin:0 auto 2mm" alt=""></div>`;
      const big = l.big && l.t.length <= Math.floor(cols / 2);
      const al = l.a === "c" ? "center" : l.a === "r" ? "right" : "left";
      return `<div style="text-align:${al};font-weight:${bold || l.b || l.big ? 700 : 400};font-size:${big ? "1.7em" : "1em"}">${esc(ascii(l.t)) || "&nbsp;"}</div>`;
    }).join("")}</div>`).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Cetak</title><style>
    @page { size: ${width}mm auto; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    body { color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact;
      font-family: "DejaVu Sans Mono","Roboto Mono","Liberation Mono","Courier New",monospace; font-size: ${font}px; line-height: 1.3; white-space: pre; }
    .doc { width: ${widthMm}mm; margin: 0 auto; padding: 3mm 0 14mm; page-break-after: always; }
    .doc:last-child { page-break-after: auto; }
  </style></head><body>${body}</body></html>`;
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);
  const w = iframe.contentWindow;
  if (!w) throw new Error("Tidak bisa membuka jendela cetak.");
  w.document.open();
  w.document.write(html);
  w.document.close();
  const imgs = Array.from(w.document.images);
  await Promise.all(imgs.map((im) => (im.complete ? null : new Promise<void>((r) => { im.onload = () => r(); im.onerror = () => r(); }))));
  setTimeout(() => { w.focus(); w.print(); setTimeout(() => iframe.remove(), 60000); }, 200);
}

// ---------- Bluetooth langsung (printer BLE) ----------
const BLE_SERVICES = [0xffe0, 0x18f0, 0xff00, "49535343-fe7d-4ae5-8fa9-9fafd205e455", "e7810a71-73ae-499d-8c15-faa9aef0c3f2"];
let bleDevice: any = null;
let bleChar: any = null;

async function bleConnect(dev: any) {
  const server = await dev.gatt.connect();
  const services = await server.getPrimaryServices();
  for (const s of services) {
    const chars = await s.getCharacteristics();
    for (const c of chars) {
      if (c.properties.write || c.properties.writeWithoutResponse) { bleDevice = dev; bleChar = c; return; }
    }
  }
  throw new Error("Printer ini tidak mendukung penulisan data lewat Bluetooth LE. Coba metode RawBT.");
}
export async function pairBluetooth(): Promise<string> {
  const bt = (navigator as any).bluetooth;
  if (!bt) throw new Error("Browser ini tidak mendukung Web Bluetooth. Gunakan Chrome di Android, atau pilih metode RawBT / Browser.");
  const dev = await bt.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
  await bleConnect(dev);
  return String(dev.name ?? "Printer");
}
async function bleWrite(bytes: number[]) {
  if (!bleChar || !bleDevice?.gatt?.connected) {
    if (!bleDevice) throw new Error("Printer Bluetooth belum dipasangkan. Buka pengaturan printer lalu tekan Pasangkan.");
    await bleConnect(bleDevice);
  }
  const data = Uint8Array.from(bytes);
  for (let i = 0; i < data.length; i += 20) {
    const chunk = data.slice(i, i + 20);
    if (bleChar.properties.writeWithoutResponse) await bleChar.writeValueWithoutResponse(chunk);
    else await bleChar.writeValue(chunk);
    await new Promise((r) => setTimeout(r, 15));
  }
}

// ---------- Kirim ke printer ----------
export async function sendDocs(build: (cols: number) => Line[][]): Promise<void> {
  const p = getPrintPrefs();
  const cols = colsFor(p.width, p.method, p.cols);
  let docs = build(cols);
  if (!p.logo) docs = docs.map((d) => d.filter((l) => !l.logo));
  if (docs.length === 0) return;
  if (p.method === "browser") { await printHtml(docs, cols, p.width, p.bold, p.areaMm); return; }
  const wantsLogo = p.logo && docs.some((d) => d.some((l) => l.logo));
  const logo = wantsLogo ? await logoRaster(p.width) : null;
  const bytes: number[] = [];
  docs.forEach((d) => toBytes(d, cols, p.bold, logo).forEach((b) => bytes.push(b)));
  if (p.method === "rawbt") { window.location.href = "rawbt:base64," + toBase64(bytes); return; }
  await bleWrite(bytes);
}

export async function printKot(orderId: string, items: KotItem[]): Promise<void> {
  const { data } = await supabase.from("orders").select("order_no,type,tables(number)").eq("id", orderId).single();
  const o = data as { order_no: string | null; type: string; tables: { number: string } | null } | null;
  const label = o?.tables?.number ? `Meja ${o.tables.number}` : TYPE_LABEL[o?.type ?? "takeaway"] ?? "Pesanan";
  const groups = (["kitchen", "bar"] as const)
    .map((s) => ({ s, items: items.filter((i) => i.station === s) }))
    .filter((g) => g.items.length > 0);
  await sendDocs((cols) =>
    groups.map((g) => kotLines({ orderNo: o?.order_no ?? "", label, station: g.s, time: new Date(), items: g.items }, cols))
  );
}

export async function printKotTicket(k: KotInfo): Promise<void> {
  await sendDocs((cols) => [kotLines(k, cols)]);
}

type ReceiptRow = {
  order_no: string | null; type: string; subtotal: number; discount: number; tax: number; service: number; total: number;
  created_at: string; cashier_id: string | null; tables: { number: string } | null;
  order_items: { name: string; qty: number; unit_price: number; note: string | null }[];
  payments: { method: string; amount: number; received: number | null; change_amount: number | null }[];
};

export async function printReceipt(orderId: string): Promise<void> {
  const [o, s] = await Promise.all([
    supabase.from("orders")
      .select("order_no,type,subtotal,discount,tax,service,total,created_at,cashier_id,tables(number),order_items(name,qty,unit_price,note),payments(method,amount,received,change_amount)")
      .eq("id", orderId).single(),
    supabase.from("settings").select("restaurant_name,address,phone,receipt_footer,tax_percent,service_percent").eq("id", 1).single(),
  ]);
  const r = o.data as ReceiptRow | null;
  if (!r) throw new Error("Data pesanan tidak ditemukan.");
  let cashier = "";
  if (r.cashier_id) {
    const { data: pr } = await supabase.from("profiles").select("full_name").eq("id", r.cashier_id).single();
    cashier = String(pr?.full_name ?? "");
  }
  const st = (s.data ?? {}) as { restaurant_name?: string; address?: string; phone?: string; receipt_footer?: string; tax_percent?: number; service_percent?: number };
  const data: ReceiptData = {
    restaurant: st.restaurant_name ?? "GH Corner", address: st.address ?? "", phone: st.phone ?? "", footer: st.receipt_footer ?? "",
    orderNo: r.order_no ?? "", date: new Date(r.created_at), table: r.tables?.number ?? null, type: r.type, cashier,
    items: r.order_items.map((i) => ({ name: i.name, qty: i.qty, price: Number(i.unit_price), note: i.note ?? "" })),
    subtotal: Number(r.subtotal), discount: Number(r.discount), tax: Number(r.tax), service: Number(r.service), total: Number(r.total),
    taxPct: Number(st.tax_percent ?? 0), servicePct: Number(st.service_percent ?? 0),
    payments: r.payments.map((p) => ({ method: p.method, amount: Number(p.amount), received: Number(p.received ?? p.amount), change: Number(p.change_amount ?? 0) })),
  };
  await sendDocs((cols) => [receiptLines(data, cols)]);
}

export async function printTest(): Promise<void> {
  const d: ReceiptData = {
    restaurant: "GH Corner Semarang", address: "Jl. Contoh No. 123, Semarang", phone: "0812-3456-7890",
    footer: "Terima kasih, selamat menikmati", orderNo: "GHC-261207-A1B2C3", date: new Date(), table: "T3", type: "dine_in", cashier: "Admin",
    items: [
      { name: "Nasi Goreng Spesial", qty: 2, price: 25000, note: "pedas" },
      { name: "Es Teh", qty: 1, price: 6000, note: "" },
    ],
    subtotal: 56000, discount: 0, tax: 5600, service: 0, total: 61600, taxPct: 10, servicePct: 0,
    payments: [{ method: "cash", amount: 61600, received: 70000, change: 8400 }],
  };
  // Di bawah contoh struk dicetak penggaris lebar: tanda < dan > harus tercetak utuh.
  await sendDocs((cols) => {
    const doc = receiptLines(d, cols);
    doc.push({ t: `TES LEBAR (${cols} kolom)`, a: "c", b: true });
    doc.push({ t: "<" + "-".repeat(Math.max(0, cols - 2)) + ">" });
    doc.push({ t: "1234567890".repeat(6).slice(0, cols) });
    return [doc];
  });
}

// ---------- Cetak dari data lokal (tanpa internet) ----------
export async function printReceiptData(d: ReceiptData): Promise<void> {
  await sendDocs((cols) => [receiptLines(d, cols)]);
}

export async function printKotInfo(orderNo: string, label: string, items: KotItem[]): Promise<void> {
  const groups = (["kitchen", "bar"] as const)
    .map((s) => ({ s, items: items.filter((i) => i.station === s) }))
    .filter((g) => g.items.length > 0);
  await sendDocs((cols) =>
    groups.map((g) => kotLines({ orderNo, label, station: g.s, time: new Date(), items: g.items }, cols))
  );
}
