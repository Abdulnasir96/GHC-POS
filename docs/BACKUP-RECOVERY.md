# Backup dan Pemulihan Data

## Backup rutin
1. **Dari aplikasi (disarankan):** Settings > **Unduh backup (JSON)**. Lakukan minimal seminggu sekali, simpan di Google Drive atau komputer.
2. **Dari Supabase:** Database > Backups. Paket Free tidak menyediakan backup otomatis; paket Pro menyediakan backup harian. Pertimbangkan Pro setelah restoran berjalan.
3. Simpan juga: file `.env`/nilai variabel Vercel dan file SQL di repo (sudah tersimpan di GitHub).

## Pemulihan ke project baru/kosong
1. Buat project Supabase baru, jalankan `supabase/setup-all.sql` dan `supabase/stage6-storage.sql`.
2. Buat ulang akun admin (Authentication > Users).
3. Di komputer atau Termux, dari folder project:
   ```
   npm install
   SUPABASE_URL=https://BARU.supabase.co SUPABASE_SERVICE_ROLE_KEY=KUNCI_BARU node scripts/restore-backup.mjs backup.json
   ```
4. Hapus data contoh (menu/meja bawaan) yang bentrok dengan data backup, bila ada.
5. Ubah variabel di Vercel ke project baru lalu Redeploy.

Yang dipulihkan: pengaturan, menu, variasi, bahan, resep, meja, pesanan, item, pembayaran, tiket dapur, riwayat stok, pengeluaran.
Yang tidak: akun login (buat ulang), foto menu di Storage (unggah ulang, atau salin bucket lewat dashboard).
Transaksi lama yang kasirnya tidak ditemukan tersimpan tanpa nama kasir.

## Pemulihan sebagian
Data kecil yang terhapus (misalnya satu menu) lebih mudah dimasukkan ulang lewat aplikasi atau Table Editor.
**Jangan** menjalankan skrip restore pada database yang sudah berisi transaksi, karena riwayat stok akan terhitung ganda.

## Rencana jika perangkat kasir rusak
Data yang belum tersinkron hanya ada di perangkat itu. Biasakan menyinkronkan sebelum pergantian shift (indikator ONLINE, antrean 0). Perangkat baru cukup login dan membuka POS sekali saat online.
