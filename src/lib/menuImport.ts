// Membaca daftar menu dari Excel/CSV (baris sudah berupa array) dan menyusunnya menjadi kategori, menu, dan variasi.
export type ParsedVariant = { name: string; delta: number };
export type ParsedProduct = { sku: string; category: string; name: string; price: number; variants: ParsedVariant[] };
export type ParsedCategory = { name: string; kind: "food" | "drink"; sort: number };
export type ParsedMenu = { categories: ParsedCategory[]; products: ParsedProduct[]; warnings: string[] };

const norm = (v: unknown): string => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
const slug = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const DRINK_RE = /\b(minuman|minum|drink|drinks|beverage|beverages|coffee|kopi|tea|teh|juice|jus|mocktail|smoothie|shake|susu|milk)\b/i;

function toPrice(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v > 0 ? Math.round(v) : null;
  const s = String(v).trim().toLowerCase();
  const k = s.match(/^(\d+(?:[.,]\d+)?)\s*k$/);
  if (k) return Math.round(parseFloat(k[1].replace(",", ".")) * 1000);
  const digits = s.replace(/[^\d]/g, "");
  return digits ? parseInt(digits, 10) : null;
}

type Entry = { variant: string; price: number };

export function parseMenu(rows: unknown[][]): ParsedMenu {
  const warnings: string[] = [];
  const hi = rows.findIndex((r) => r.some((c) => norm(c).toLowerCase() === "nama menu"));
  if (hi < 0) throw new Error('Kolom "Nama Menu" tidak ditemukan. Baris judul harus memuat: Kategori, Nama Menu, Varian, Harga.');
  const head = rows[hi].map((c) => norm(c).toLowerCase());
  const find = (pred: (h: string) => boolean) => head.findIndex(pred);
  const cCat = find((h) => h.includes("kategori"));
  const cName = find((h) => h.includes("nama menu"));
  const cVar = find((h) => h.includes("varian"));
  const cPrice = find((h) => h.includes("harga") && !h.includes("hot") && !h.includes("cold"));
  const cHot = find((h) => h.includes("hot"));
  const cCold = find((h) => h.includes("cold"));
  if (cCat < 0 || cName < 0) throw new Error('Kolom "Kategori" dan "Nama Menu" wajib ada.');
  if (cPrice < 0 && cHot < 0 && cCold < 0) throw new Error('Kolom harga tidak ditemukan (mis. "Harga (Rp)").');

  const catOrder: string[] = [];
  const groups = new Map<string, { category: string; name: string; entries: Entry[] }>();
  rows.slice(hi + 1).forEach((r, idx) => {
    const rowNo = hi + 2 + idx;
    const category = norm(r[cCat]);
    const name = norm(r[cName]);
    if (!category && !name) return;
    if (!category || !name) { warnings.push(`Baris ${rowNo}: kategori atau nama menu kosong, dilewati.`); return; }
    const variant = cVar >= 0 ? norm(r[cVar]) : "";
    const entries: Entry[] = [];
    const p = cPrice >= 0 ? toPrice(r[cPrice]) : null;
    const hot = cHot >= 0 ? toPrice(r[cHot]) : null;
    const cold = cCold >= 0 ? toPrice(r[cCold]) : null;
    if (p) entries.push({ variant, price: p });
    if (hot) entries.push({ variant: variant ? `${variant} Hot` : "Hot", price: hot });
    if (cold) entries.push({ variant: variant ? `${variant} Cold` : "Cold", price: cold });
    if (entries.length === 0) { warnings.push(`Baris ${rowNo}: "${name}" tidak punya harga, dilewati.`); return; }
    if (!catOrder.includes(category)) catOrder.push(category);
    const key = `${category.toLowerCase()}|${name.toLowerCase()}`;
    const g = groups.get(key);
    if (g) g.entries.push(...entries);
    else groups.set(key, { category, name, entries });
  });

  const products: ParsedProduct[] = [];
  const skus = new Set<string>();
  const usedNames = new Set<string>();
  groups.forEach((g) => {
    const e = g.entries;
    const base = Math.min(...e.map((x) => x.price));
    let name = g.name;
    const variants: ParsedVariant[] = [];
    if (e.length === 1) {
      const v = e[0].variant;
      if (v && v.includes("/")) v.split("/").map(norm).filter(Boolean).forEach((n) => variants.push({ name: n, delta: 0 }));
      else if (v) name = `${g.name} (${v})`;
    } else {
      const seen = new Set<string>();
      e.forEach((x, i) => {
        let n = x.variant || `Pilihan ${i + 1}`;
        if (seen.has(n.toLowerCase())) {
          n = `${n} (${x.price.toLocaleString("id-ID")})`;
          warnings.push(`"${g.name}": nama variasi ganda, diberi harga di belakangnya.`);
        }
        seen.add(n.toLowerCase());
        variants.push({ name: n, delta: x.price - base });
      });
    }
    // Nama yang sama di kategori lain (mis. Nasi Briyani di Arabian Food dan Paket Nampan) diberi awalan kategori.
    if (usedNames.has(name.toLowerCase())) name = `${g.category} - ${name}`;
    usedNames.add(name.toLowerCase());
    let sku = `gh-${slug(g.category)}-${slug(name)}`;
    for (let n = 2; skus.has(sku); n++) sku = `gh-${slug(g.category)}-${slug(name)}-${n}`;
    skus.add(sku);
    products.push({ sku, category: g.category, name, price: base, variants });
  });

  const categories: ParsedCategory[] = catOrder.map((name, i) => ({ name, kind: DRINK_RE.test(name) ? "drink" : "food", sort: i + 1 }));
  return { categories, products, warnings };
}
