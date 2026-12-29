# UCP v51 - handover

Basis: w-main_5 + patch v50. Cache UCP ucp-shell-v51. Build KW TETAP s3580-...-3652 (bundle KW tidak berubah). Status: PARTIAL.

## Perubahan
- Optimizer (ucp/src/engines/multi.js): 200 percobaan ulang urutan part (benih tetap). Hanya untuk material dengan satu data stok, tanpa roll/bentuk khusus, maks 150 part panel / 600 batang. Hasil diganti hanya bila semua part terpasang dengan stok lebih sedikit.
  - Urutan part acak bisa mengubah tata letak dan sisa potongan pada kasus yang diganti. Biaya sama per unit, jumlah unit turun.
  - Backup 29 Des: jumlah stok sama di 9 kombinasi material/proyek (tidak ada penghematan pada data ini).
- Integrasi KW (modules/home/renovasi.js): dialog sinkron memperingatkan "Mungkin ganda" bila item baru bernama sama dengan item KW yang tidak cocok. Tidak ada yang dihapus atau diubah.

## Verifikasi
VERIFIED: lihat laporan akhir sesi.
UNVERIFIED: HP asli, cetak printer, update Service Worker dari versi lama, tema tile, data besar, impor di KW setelah ganti tebal, tombol sinkron di browser, npm run check source.
Basis uji bukan w-main_5 asli: bundle B berbeda satu kode OEM (w-main_5: 36532KZR601, basis uji: 36522KZR601). Karena itu bundle tidak dibangun ulang.

## Belum dikerjakan
Cacat bahan; edging per sisi masuk biaya; urutan potong; label barcode/QR.

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v51.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js

## Prompt lanjutan
LANJUTAN UCP - mulai dari v51, kerjakan v52. Aturan sama. Lampirkan w-main_5, PATCH-KUMULATIF-UCP-v51.zip, HANDOVER-UCP-v51.md, backup terbaru.
Tugas: 0. temuan uji HP; 1. cacat bahan; 2. npm run check dengan dependency ter-pin. Jangan bangun ulang bundle KW tanpa w-main_5 asli.
