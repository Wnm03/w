# UCP v52 (1.0.0-rc.28) - handover

Basis: w-main (zip 30 Des). File KW di luar ucp/ tidak diubah (kecuali CHANGELOG, handover, tes). Bundle KW tidak dibangun ulang.

## UCP 1.0.0-rc.28 (v52) — edging per sisi, tempel part, urutan potong di layar

- Part persegi panel: sisi edging panjang/lebar (0–2). Tebal edging material (opsional) mengurangi ukuran potong; kosong = ukuran tidak berubah.
- Meter edging × harga per meter masuk RAB (kelompok Edging). CSV part: kolom sisi_panjang, sisi_lebar.
- Simulation Studio: tempel daftar part, cetak lembar operator dan label.
- Urutan potong bercentang di layar; nama part di gambar; jumlah dan panjang potongan.
- Cache ucp-shell-v66. Skema database tidak berubah.

## Selesai
Edging per sisi, tempel part di studio, cetak dari studio, urutan potong interaktif, nama part dan statistik.

## Belum dikerjakan
- Campur material dalam satu hitungan di layar optimasi (pakai "Hitung semua material" di RAB).
- Ekspor gambar. Cacat bahan (rencana v52 di handover v51, digeser). Label barcode/QR.

## Belum diuji
HP asli, cetak ke printer, update service worker dari versi terpasang, sinkron Keluarga W dengan baris edging di aplikasi KW, data besar.

## Verifikasi
Tes UCP 70/70. Seluruh tes repo 12502 lulus, 12 gagal; 12 itu juga gagal di zip asli (tema, bundle, toggleCheck). Chromium 390 px: studio, layar utama, RAB, tanpa error.

## Catatan
- Centang urutan potong tersimpan di browser perangkat itu saja, tidak ikut backup. Di studio tidak disimpan.
- Edging hanya untuk part persegi; bentuk L, lingkaran, poligon tidak.
- Bila pernah mengisi baris edging manual di RAB, hapus agar tidak dobel setelah sisi edging diisi.
