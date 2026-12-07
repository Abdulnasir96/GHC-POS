# Daftar Uji GHC POS

Centang setiap butir di perangkat sungguhan (HP kasir dan satu perangkat lain untuk dapur).
Buat dulu satu akun staff (menu Staff) untuk uji peran.

## A. Otomatis
- [ ] Jalankan `supabase/tests.sql`. Semua baris **LULUS** (baris DILEWATI berarti belum ada akun staff).

## B. Akun dan peran
- [ ] Admin login: terlihat semua menu
- [ ] Staff login: hanya POS, Tables, Kitchen
- [ ] Staff membuka alamat `/dashboard` langsung: dialihkan ke POS
- [ ] Akun staff dinonaktifkan: tidak bisa login, dan jika sedang login langsung dikeluarkan
- [ ] Ganti password staff dari menu Staff: password lama tidak berlaku

## C. Kasir dan meja
- [ ] Tambah menu ke keranjang, ubah jumlah, tulis catatan
- [ ] Menu dengan variasi/topping: pilihan muncul, harga bertambah, nama tampil di keranjang dan tiket dapur
- [ ] Diskon, pajak, service charge: total sesuai hitungan manual
- [ ] Kirim ke dapur: meja menjadi merah (Occupied)
- [ ] Buka meja yang sama: item lama terkunci, bisa tambah item baru, kirim lagi hanya item baru
- [ ] Bayar tunai: kembalian benar; meja menjadi abu-abu (Cleaning), lalu hijau setelah "Selesai dibersihkan"
- [ ] Bayar QRIS/kartu/transfer: tercatat sesuai metode
- [ ] Riwayat: transaksi muncul; staff hanya melihat transaksinya sendiri; cetak ulang struk jalan

## D. Dapur
- [ ] Tiket muncul sendiri di Kitchen (perangkat lain) tanpa muat ulang, dengan suara jika diaktifkan
- [ ] Makanan masuk ke Dapur, minuman ke Bar
- [ ] Status New > Preparing > Ready > Completed berjalan
- [ ] Catatan pesanan tampil merah

## E. Printer
- [ ] Tes cetak berhasil di metode yang dipilih
- [ ] Struk: nama restoran, nomor, tanggal, meja, kasir, menu, total, pembayaran, kembalian tampil benar
- [ ] KOT otomatis tercetak jika opsi dicentang
- [ ] Kertas 58mm dan 80mm tidak terpotong

## F. Stok dan resep
- [ ] Tambah bahan dengan stok awal; stok tampil benar
- [ ] Menu dengan resep dijual 1 porsi: stok berkurang sesuai resep, tercatat "Terjual" di riwayat
- [ ] Bayar ulang/sinkron ulang tidak memotong stok dua kali
- [ ] Stok di bawah minimum: banner kuning muncul, bahan masuk daftar "Perlu dibeli"
- [ ] Stok masuk dengan "catat sebagai pengeluaran": muncul di Finance
- [ ] Waste mengurangi stok dan tercatat

## G. Keuangan dan laporan
- [ ] Catat pengeluaran dari Finance, muncul di Reports pada tanggal yang sama
- [ ] Penjualan di Reports sama dengan jumlah transaksi di Riwayat hari itu
- [ ] Export PDF dan Excel terunduh dan bisa dibuka
- [ ] Dashboard sesuai Reports bulanan

## H. Offline
- [ ] Buka POS, Tables, Kitchen sekali saat online
- [ ] Mode pesawat: indikator OFFLINE, POS tetap terbuka dengan menu dan meja
- [ ] Buat pesanan, kirim ke dapur, bayar saat offline: struk tercetak, antrean bertambah
- [ ] Matikan mode pesawat: antrean habis sendiri, indikator ONLINE
- [ ] Transaksi tampil tepat satu kali di Riwayat dan Reports, dengan waktu bayar yang benar
- [ ] Tiket dapur tiba di Kitchen setelah sinkron
- [ ] Tutup aplikasi lalu buka saat offline: tetap bisa dipakai
- [ ] Keluar akun saat antrean belum kosong: muncul peringatan

## I. Pemasangan dan cadangan
- [ ] Aplikasi bisa dipasang ke layar utama dengan ikon GH Corner
- [ ] Settings > Unduh backup menghasilkan file JSON
- [ ] Perubahan di Settings (pajak, nama) langsung terpakai di kasir dan struk
