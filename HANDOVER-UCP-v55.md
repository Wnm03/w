# UCP v55 (1.0.0-rc.31) - handover

Paket akumulatif v52-v55 di atas w-main (zip 30 Des). Bundle KW tidak dibangun ulang; file KW di luar ucp/ tidak diubah (kecuali CHANGELOG, handover, tes).

## v55 - panel diputar bila lebih hemat
- Contoh: 3 part 1200x720 di lembar 2440x1220 dulu 2 lembar, sekarang 1. Cacat ini sudah ada di mesin lama.
- ucp/src/engines/multi.js mencoba arah lain (panel persegi, sampai 400 potong); hasil lama tetap dipakai bila tidak lebih baik. panel2d.js: opsi `turn` di pack().
- 600 kasus acak dibanding mesin lama: 24 lebih baik, 576 sama, 0 lebih buruk, 0 susunan tidak valid.
- Job tersimpan tidak berubah; hitung ulang.

## Verifikasi
Tes UCP 77/77. Seluruh tes repo: 12509 lulus, 12 gagal; 12 itu sama dengan yang gagal di zip asli. Chromium 390 px: Kerja Cepat, RAB, cetak PDF, CSV RAB/KW/beli, PNG, backup-pulihkan, sudah dibeli, terapkan, impor dan sinkron di aplikasi Keluarga W.

## Belum diuji
HP asli, printer, mode offline dan update service worker, data besar.

---

# UCP v54 (1.0.0-rc.30) - handover

Paket akumulatif v52 + v53 + v54 di atas w-main (zip 30 Des). Bundle KW tidak dibangun ulang; file KW di luar ucp/ tidak diubah (kecuali CHANGELOG, handover, tes).

## v54 - Kerja Cepat (panel paling atas)
1. Pilih proyek atau ketik nama baru.
2. Tempel daftar: nama; panjang; lebar (kosong = batang); jumlah; material; [sisi panjang; sisi lebar].
3. Isi ukuran dan harga beli tiap material (sekali; tersimpan di material).
4. "Hitung & buat RAB".

Aturan:
- Stok Persediaan dipakai dulu; sisanya "perlu dibeli". "Sudah dibeli" (di job, Hasil optimasi) baru memasukkannya ke Persediaan.
- Hitung ulang mengganti part yang dulu dibuat Kerja Cepat di proyek itu (ada konfirmasi). Part lain di proyek ikut dihitung, tidak dihapus.
- Job Kerja Cepat lama yang belum disentuh (belum disetujui, dibeli, dicentang, diterapkan, diberi status/catatan) diganti.
- Material dengan stok lebih dari satu tebal/varian ditolak; pakai Daftar potong.
- Ukuran dengan titik ribuan (2.440) ditolak; harga boleh 250.000.

File baru: ucp/src/domain/quick.js, ucp/src/ui/quick.js, tests/ucp-cepat.test.js. Cache ucp-shell-v68. Skema database tidak berubah.

## Belum diuji
HP asli (tempel dari spreadsheet, keyboard), printer, update service worker dari versi terpasang, sinkron KW di aplikasi KW, data besar.

## Verifikasi
Tes UCP 76/76. Seluruh tes repo: 12508 lulus, 12 gagal; 12 itu sama dengan yang gagal di zip asli. Chromium 390 px: hitung, ulang, PNG, sudah dibeli, terapkan ke stok, daftar pembelian, tanpa error.

## Belum (dari v53)
Cacat bahan, label barcode/QR.
