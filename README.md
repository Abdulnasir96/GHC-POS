# GHC POS — GH Corner Restaurant POS (Tahap 1)

## Isi tahap ini
Struktur Next.js + TypeScript + Tailwind, tema GH Corner, layout sidebar, indikator status sinkronisasi, dan skema SQL Supabase lengkap (RLS + audit log).

## Setup lokal
1. `npm install`
2. Salin `.env.example` menjadi `.env.local`, isi URL dan key dari Supabase (Project Settings > API).
3. Taruh logo di `public/logo.png`.
4. `npm run dev` lalu buka http://localhost:3000

## Setup Supabase
1. Buat project baru di supabase.com.
2. Buka SQL Editor, tempel isi `supabase/schema.sql`, klik Run.
3. Authentication > Providers: aktifkan Email. Matikan "Confirm email" jika akun dibuat admin.
4. Daftarkan akun pertama: akun ini otomatis menjadi **admin**. Akun berikutnya menjadi staff.

## Deploy ke Vercel
1. Upload project ke GitHub.
2. Di Vercel: Add New > Project > pilih repo.
3. Tambahkan environment variable sesuai `.env.example`.
4. Deploy.

## Catatan keamanan
- `SUPABASE_SERVICE_ROLE_KEY` hanya dipakai di server, jangan diberi awalan `NEXT_PUBLIC_`.
- Semua tabel memakai Row Level Security. Staff tidak bisa membaca keuangan, stok, dan audit log.

## Tahap berikutnya
Tahap 2: halaman login dan proteksi role admin/staff.
