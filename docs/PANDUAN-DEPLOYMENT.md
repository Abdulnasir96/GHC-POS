# Panduan Deployment GHC POS

Waktu yang dibutuhkan sekitar 30 menit. Semua langkah bisa dilakukan dari browser.

## 1. Siapkan Supabase
1. Buat project di supabase.com (pilih region terdekat, misalnya Singapore). Simpan password database.
2. Buka **SQL Editor > New query**, tempel seluruh isi `supabase/setup-all.sql`, lalu **Run**.
   Hasil yang benar: `Success`. File ini membuat tabel, aturan keamanan, trigger stok, dan data contoh (3 kategori, 8 menu, 8 meja).
3. Query baru, tempel isi `supabase/stage6-storage.sql`, **Run**. Ini untuk foto menu.
   Jika muncul error izin: Storage > New bucket > nama `product-images` > centang **Public**.
4. **Authentication > Providers**: aktifkan Email. Di **Authentication > Sign In / Providers > Email** matikan **Confirm email**.
5. **Project Settings > API**: catat **Project URL**, **anon/publishable key**, dan **service_role/secret key**.

## 2. Buat akun admin pertama
Authentication > Users > **Add user > Create new user**: isi email dan password, centang **Auto Confirm User**.
Akun pertama otomatis menjadi **admin**. Akun berikutnya otomatis menjadi staff.
Login di aplikasi memakai email tersebut, atau username jika emailnya berbentuk `username@ghcpos.local`.

## 3. Deploy ke Vercel
1. Upload project ke GitHub (repo **private**).
2. vercel.com > **Add New > Project** > pilih repo > **Environment Variables**, tambahkan:
   | Nama | Nilai | Tipe |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Config |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/publishable key | Config |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role/secret key | **Secret** |
3. **Deploy**. Setiap `git push` ke cabang `main` akan membangun ulang otomatis.
4. Setelah ada variabel yang diubah, lakukan **Redeploy** (Deployments > titik tiga > Redeploy).
5. Gunakan **alamat produksi tetap** (Overview > Domains) di semua perangkat. Alamat yang berderet huruf acak hanya menunjuk satu build lama.

## 4. Pengaturan awal di aplikasi
1. **Settings**: isi nama restoran, alamat, telepon, pajak, service charge, teks bawah struk.
2. **Products**: ganti menu contoh dengan menu asli, unggah foto, atur variasi dan topping.
3. **Inventory**: tambah bahan baku (satuan, stok awal, stok minimum, harga beli, supplier).
4. **Products > Edit**: isi resep tiap menu agar stok dan HPP otomatis.
5. **Tables**: sesuaikan nomor dan kapasitas meja.
6. **Staff**: buat akun kasir (username huruf kecil, password minimal 8 karakter).

## 5. Pasang di perangkat
- Buka alamat tetap di Chrome, login, lalu menu Chrome > **Add to Home screen / Install app**.
- Buka **POS**, **Tables**, dan **Kitchen** sekali saat online agar tersimpan untuk mode offline.
- Setiap perangkat kasir mengatur printernya sendiri lewat tombol **Printer** (pengaturan tersimpan per perangkat).

## 6. Printer thermal
| Jenis printer | Cara |
|---|---|
| Bluetooth biasa, USB, atau LAN (Android) | Pasang aplikasi **RawBT**, sambungkan printer di sana, pilih metode **RawBT** |
| Terdaftar di sistem HP/komputer | Metode **Browser** |
| Printer Bluetooth LE | Metode **Bluetooth langsung**, tekan Pasangkan printer |
Pilih lebar kertas 58mm atau 80mm, lalu tekan **Tes cetak**.

## 7. Sebelum dipakai di restoran
1. Jalankan `supabase/tests.sql` dan pastikan tidak ada baris **GAGAL**.
2. Ikuti `docs/PANDUAN-TES.md`.
3. Hapus data contoh yang tidak dipakai.
4. Atur jadwal backup (lihat `docs/BACKUP-RECOVERY.md`).

## 8. Memperbarui aplikasi
Ubah kode, lalu `git add .`, `git commit`, `git push`. Vercel membangun ulang. Jika ada file SQL baru, jalankan di SQL Editor **sebelum** push.
Perangkat yang terpasang sebagai PWA otomatis memuat versi baru saat dibuka dalam keadaan online.

## 9. Checklist keamanan
- [ ] `SUPABASE_SERVICE_ROLE_KEY` bertipe Secret dan tidak ada di GitHub
- [ ] Repo GitHub bersifat private
- [ ] Token GitHub memakai masa berlaku, dan token lama dihapus
- [ ] Password admin kuat; password staff diganti berkala
- [ ] Akun staff yang berhenti bekerja dinonaktifkan (menu Staff)
- [ ] `supabase/tests.sql` lulus semua
- [ ] Backup rutin tersimpan di luar perangkat kasir

## 10. Masalah umum
| Gejala | Penyebab dan solusi |
|---|---|
| Login berhasil lalu kembali ke halaman login | Profil belum ada atau izin tabel belum diberikan. Jalankan `stage4.sql` bagian izin, dan pastikan baris `profiles` ada |
| "permission denied for table ..." | Jalankan blok `grant` di `setup-all.sql` bagian 2 |
| Foto tidak bisa diunggah | Jalankan `stage6-storage.sql` atau buat bucket `product-images` (Public) |
| Pembuatan staff gagal "SUPABASE_SERVICE_ROLE_KEY belum diisi" | Isi variabel di Vercel lalu Redeploy |
| Perangkat lain masih tampil versi lama | Pakai alamat produksi tetap, lalu muat ulang |
| Antrean sinkronisasi gagal | Ketuk indikator status di pojok atas untuk melihat sebabnya |
| Build Vercel gagal | Buka Deployments > Build Logs, cari baris merah pertama |
