# Patch kumulatif KW: CVT + UCP + Vehicle (S3604) + perbaikan Shop (S3611)
Basis: w-main (6). Status: BELUM SIAP RILIS (belum diuji di HP asli, release gate belum dijalankan).

1. Cadangkan data (Backup Penuh) dari aplikasi.
2. Ekstrak di atas w-main (timpa).
3. Hapus semua berkas yang ada di PATCH-DELETE-FILES.txt.
4. Bundle sudah dibuild (versi 3670). Unggah SEMUA berkas yang berubah, bukan hanya HTML/sw.js.
5. Opsional: npm ci && npm test

S3611 tidak memperbaiki data yang sudah terlanjur salah: cocokkan stok fisik, HPP, dan kas.
Sengaja tidak diambil dari W-VEHICLE: ucp/src/engines/multi.js dan ucp/sw.js (versi patch KW dipakai), folder backups/.

## S3612–S3614 (Shop)
Ekstrak di atas w-main, lalu hapus file sesuai PATCH-DELETE-FILES.txt. Ekspor backup dulu.
Cek di HP: Etalase > Stok Opname (setujui satu selisih), Selisih Ledger, terima PO, coba edit transaksi penerimaannya (harus ditolak).
