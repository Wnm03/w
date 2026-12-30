# Laporan S3603 — PARTIAL, belum Release Ready
Uji Chromium 390px dengan backup 2026-12-28: statistik biaya tampil; 4 kolom peran tersimpan setelah reload, bisa dikosongkan, tidak bocor ke kendaraan lain, ikut pada kendaraan baru; tanpa error konsol; jumlah transaksi tetap.
Perbaikan: tombol statistik dipindah dari deretan ikon (menyempitkan nama) ke bawah info kendaraan.
Tes unit: # pass 12459 # fail 0 # skipped 7 
Tidak dijalankan: HP Android asli, lint, release gate, foto lewat backup/restore.
npm ci && npm run build sebelum deploy. Pasang di atas w-main (5), lalu hapus berkas di PATCH-DELETE-FILES.txt.
