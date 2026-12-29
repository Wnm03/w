# UCP v44 - changelog dan handover

Basis: w-main_5. Berisi v37-v44. Build KW s3580-...-3644, cache UCP ucp-shell-v44. Status rilis: PARTIAL.

## v43: Costing (prioritas 1)
- Baris `jasa` dan `overhead` boleh punya dasar otomatis di kolom 6: part, meter, batang, lembar, m2 (opsional `:filter`). Jumlah = dasar x faktor (kolom jumlah). `rumus` juga menerima lembar dan m2.
- Kelompok `overhead` (setup/biaya tetap) dan `setelan;overhead;%` (dari bahan+jasa). Masuk dasar profit. Tidak ikut ke Keluarga W.
- Nilai bahan tak terpakai (kerf, sisa, limbah) ditampilkan; sudah termasuk bahan potong, tidak ditambahkan lagi.
- Biaya per part: harga bahan digabung per material+tebal, dibagi menurut panjang/luas. "Penuh" = TOTAL RAB dibagi sebanding. Hanya tampil bila RAB tanpa peringatan.
- Skenario: simpan (maks. 8, nama sama = perbarui), bandingkan, Pakai, Hapus. Angka dibekukan saat disimpan; ikut backup; tidak ikut Salin proyek.
- Cetak RAB tidak memuat analisis dan skenario.
- Proyek yang sudah punya teks RAB lama tidak berubah; tambahkan barisnya sendiri.

## v44: penyelesaian sisa partial
- Tenaga kerja: baris contoh `jasa;Tenaga kerja;jam;0;0;part` (faktor = jam per part, harga = upah per jam).
- Dasar `iris`: jumlah potongan lurus gergaji dari susunan job (termasuk trim). Tanpa potong tumpuk; bentuk L/bulat/poligon ditolak.
- m2: `m2@lebar_mm` untuk batang; L, bulat, poligon memakai luas sebenarnya. Qty jasa sampai 4 desimal.
- RAB/CSV: "0.125" dibaca desimal; faktor di CSV tidak dibulatkan; kolom hasil_jumlah dan hasil_total ditambahkan.
- Form: "1.220" pada ukuran (mm), dinding, dan harga ditolak dengan pesan. Nilai lama yang tidak diubah diterima.
- KW: menambah/menghapus tebal kedua memakai ID yang sama (kwKeys['~tebal']). Gulungan tertulis "roll", ID tetap.
- Daftar pembelian memakai persen cadangan dari teks RAB.
- Job yang sudah diterapkan tidak bisa dihapus; batalkan penerapan dulu. Bila pembatalan tidak mungkin, job tetap tersimpan.

## Batas yang tetap
- Biaya per part batang: lajur rip menanggung satu lebar penuh karena sisa lebarnya tidak dipakai ulang oleh optimizer.
- Item ganda yang SUDAH terlanjur ada di KW tidak dihapus otomatis.
- Data KW lama tanpa catatan tebal, dengan harga berubah atau sama di dua tebal, masih bisa membuat item baru.
- Gulungan yang sudah tersinkron tetap memakai ID lama; hanya tulisannya berubah. Basis `lembar` tidak menghitung roll.
- Impor CSV daftar potong tidak diberi pemeriksaan "1.220".
- Versi sebelum v43/v44 tidak mengenali baris baru (overhead, iris, m2@).

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v44.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js

## Verifikasi
VERIFIED: tes UCP 41/41; full test 12436 (12429 pass, 0 fail, 7 skip); Chromium 390 dan 1280 px: iris, m2@, tenaga, cadangan beli, tolak 1.220, tolak hapus job diterapkan, skenario, ekspor KW, offline; uji acak iris 14.898 lembar; uji pasang dari ZIP asli.
UNVERIFIED: HP asli, cetak/PDF nyata, update Service Worker dari versi lama, tema tile, data besar, impor di aplikasi KW setelah ganti tebal (hanya ID yang dites), npm run check source (ZIP audit3 tidak dilampirkan).

## Berikutnya
0. Temuan uji HP. 2. Laporan produksi. 3. Parameter material. 4. Optimizer. 5. Integrasi KW.
