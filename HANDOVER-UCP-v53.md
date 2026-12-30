# UCP v53 (1.0.0-rc.29) - handover

Paket akumulatif v52 + v53 di atas w-main (zip 30 Des). Bundle KW tidak dibangun ulang; file KW di luar ucp/ tidak diubah (kecuali CHANGELOG, handover, tes).

## UCP 1.0.0-rc.29 (v53) — hitung semua material, unduh gambar

- Layar optimasi: tombol "Hitung semua material" (per material dan jenis) lalu "Simpan semua". Tombol 1D/2D lama tetap ada.
- Unduh gambar potong sebagai PNG: layar optimasi dan Simulation Studio.
- Cache ucp-shell-v67. Skema database tidak berubah.

## Dari v52
Edging per sisi (masuk ukuran potong bila tebal diisi, dan RAB), tempel part di studio, cetak dari studio, urutan potong bercentang, nama part dan statistik potongan.

## Selesai / belum
Selesai: daftar saran dari perbandingan dengan CutList Optimizer.
Belum: cacat bahan, label barcode/QR.

## Belum diuji
HP asli (termasuk unduh PNG di iOS/Android), printer, update service worker dari versi terpasang, sinkron KW dengan baris edging di aplikasi KW, data besar.

## Verifikasi
Tes UCP 72/72. Seluruh tes repo 12504 lulus, 12 gagal; 12 itu juga gagal di zip asli. Chromium 390 px: studio, optimasi satuan dan semua material, simpan, unduh PNG, RAB, tanpa error.
