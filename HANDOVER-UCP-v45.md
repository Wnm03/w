# UCP v45 - changelog dan handover

Basis: w-main_5. Berisi v37-v45. Build KW s3580-...-3647, cache UCP ucp-shell-v45. Status rilis: PARTIAL.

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

## v45: laporan produksi (prioritas 2)
- Lembar operator (per job tersimpan): gambar, urutan potong dengan kotak centang, sisa yang disimpan, tempat tanda tangan. Susunan sama digabung.
- Laporan sisa (per job): part, kerf, sisa layak, limbah (ukuran, persen, Rupiah), daftar sisa, rincian per batang/lembar.
- Label stok di Persediaan: satu label per batang/lembar, semua atau sisa saja, mengikuti pencarian, maks. 200.
- PERBAIKAN bug v44: hasil panel tidak menyimpan kerf, sehingga dasar `iris` menghitung celah gergaji sebagai irisan tambahan. Kerf kini disimpan; job lama disimpulkan dari celah terkecil antar part (maks. 10 mm). Cek lagi RAB panel yang memakai `iris`.

Batas laporan: urutan potong valid tetapi belum dioptimalkan (tanpa potong tumpuk atau urutan mesin); laporan sisa per job, belum gabungan per proyek; label stok tanpa barcode/QR.

## Batas yang tetap
- Biaya per part batang: lajur rip menanggung satu lebar penuh karena sisa lebarnya tidak dipakai ulang oleh optimizer.
- Item ganda yang SUDAH terlanjur ada di KW tidak dihapus otomatis.
- Data KW lama tanpa catatan tebal, dengan harga berubah atau sama di dua tebal, masih bisa membuat item baru.
- Gulungan yang sudah tersinkron tetap memakai ID lama; hanya tulisannya berubah. Basis `lembar` tidak menghitung roll.
- Impor CSV daftar potong tidak diberi pemeriksaan "1.220".
- Versi sebelum v43/v44 tidak mengenali baris baru (overhead, iris, m2@).

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v45.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js

## Verifikasi
VERIFIED: tes UCP 48/48; full test 12443 (12436 pass, 0 fail, 7 skip); Chromium 390 dan 1280 px dengan backup 29 Des: lembar operator dan laporan sisa untuk 9 job, label stok, offline; PDF Chromium lembar operator diperiksa; uji pasang dari ZIP asli.
UNVERIFIED: HP asli, cetak printer nyata, update Service Worker dari versi lama, tema tile, data besar, impor di KW setelah ganti tebal, npm run check source (ZIP audit3 tidak dilampirkan).

## Berikutnya
0. Temuan uji HP. 3. Parameter material. 4. Optimizer. 5. Integrasi KW.
