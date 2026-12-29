# UCP v43 - changelog dan handover

Basis: w-main_5. Berisi v37-v43. Build KW s3580-...-3642, cache UCP ucp-shell-v43. Status rilis: PARTIAL.

## v43: Costing (prioritas 1)
- Baris `jasa` dan `overhead` boleh punya dasar otomatis di kolom 6: part, meter, batang, lembar, m2 (opsional `:filter`). Jumlah = dasar x faktor (kolom jumlah). `rumus` juga menerima lembar dan m2.
- Kelompok `overhead` (setup/biaya tetap) dan `setelan;overhead;%` (dari bahan+jasa). Masuk dasar profit. Tidak ikut ke Keluarga W.
- Nilai bahan tak terpakai (kerf, sisa, limbah) ditampilkan; sudah termasuk bahan potong, tidak ditambahkan lagi.
- Biaya per part: harga bahan digabung per material+tebal, dibagi menurut panjang/luas. "Penuh" = TOTAL RAB dibagi sebanding. Hanya tampil bila RAB tanpa peringatan.
- Skenario: simpan (maks. 8, nama sama = perbarui), bandingkan, Pakai, Hapus. Angka dibekukan saat disimpan; ikut backup; tidak ikut Salin proyek.
- Cetak RAB tidak memuat analisis dan skenario.
- Proyek yang sudah punya teks RAB lama tidak berubah; tambahkan barisnya sendiri.

## Batas yang diketahui
- Tenaga kerja: baris jasa biasa (mis. hari x upah), belum ada modul jam kerja.
- Jasa potong dihitung per part/batang/lembar/meter, bukan per jumlah irisan gergaji.
- m2 hanya part panel (bentuk L/bulat/poligon memakai kotak pembatas). Finishing batang: pakai meter.
- Biaya per part batang hanya menurut panjang, lebar rip tidak diperhitungkan.
- Baris rumus/jasa berdasar di CSV menyimpan faktor, bukan jumlah hasil (perilaku lama).
- Versi sebelum v43 menolak CSV v43 yang memuat setelan overhead.

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v43.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js

## Verifikasi
VERIFIED: tes UCP 37/37; full test 12432 (12425 pass, 0 fail, 7 skip); Chromium 390 dan 1280 px: skenario simpan/pakai/hapus, biaya per part, cetak tanpa analisis, ekspor KW, offline; uji pasang dari ZIP asli (file identik).
UNVERIFIED: HP asli, cetak/PDF nyata, update Service Worker dari v42, tema tile, data besar, npm run check source (ZIP audit3 tidak dilampirkan).

## Keputusan terbuka (belum diubah)
Item ganda di KW saat menambah tebal kedua; "1.220" dibaca 1,22; gulungan tertulis "lembar"; daftar pembelian tanpa cadangan; hapus job diterapkan menghilangkan penjagaan potong ganda.

## Berikutnya
0. Temuan uji HP (bila ada). 2. Laporan produksi. 3. Parameter material. 4. Optimizer. 5. Integrasi KW.
