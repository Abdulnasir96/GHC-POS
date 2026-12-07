# GHC POS - GH Corner Restaurant Point of Sale

Aplikasi kasir restoran berbasis web (PWA) yang bisa dipakai online maupun offline.
Teknologi: Next.js 14 + TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, Realtime, Storage), Vercel, IndexedDB.

## Fitur
- Login admin dan staff/kasir dengan hak akses (Row Level Security)
- Kasir touchscreen: kategori, pencarian, variasi dan topping, catatan, diskon, pajak, service, dine-in/takeaway/delivery, pembayaran tunai dan non-tunai
- Denah meja dengan status dan durasi
- Kitchen Display real-time dengan suara pesanan baru
- Cetak struk dan KOT (ESC/POS 58/80mm; RawBT, browser, atau Bluetooth LE)
- Menu dengan foto, resep, HPP dan margin
- Inventory bahan baku, stok otomatis berkurang saat penjualan, peringatan stok menipis, waste, supplier
- Keuangan, laporan harian/mingguan/bulanan, export PDF dan Excel, dashboard grafik
- Manajemen staff, riwayat transaksi, backup data
- Mode offline dengan antrean sinkronisasi otomatis

## Dokumentasi
| File | Isi |
|---|---|
| `docs/PANDUAN-DEPLOYMENT.md` | Pasang dari nol: Supabase, Vercel, akun pertama, printer, perangkat |
| `docs/PANDUAN-TES.md` | Daftar uji sebelum dipakai di restoran |
| `docs/BACKUP-RECOVERY.md` | Backup rutin dan cara memulihkan data |
| `supabase/setup-all.sql` | Instalasi database lengkap (project baru) |
| `supabase/tests.sql` | Tes otomatis keamanan dan stok |
| `.env.example` | Contoh variabel lingkungan |

## Struktur kode
- `src/app/(app)/*` halaman: dashboard, pos, tables, kitchen, products, inventory, finance, reports, staff, settings, history
- `src/app/api/staff` pembuatan dan pengelolaan akun (server, memakai service role)
- `src/lib/offline.ts` penyimpanan lokal, antrean, sinkronisasi
- `src/lib/print.ts` tata letak dan pengiriman cetak ESC/POS
- `src/lib/report.ts` perhitungan laporan dan export
- `public/sw.js` service worker, `public/manifest.webmanifest` PWA
