# UCP v48 - changelog dan handover

Basis: w-main_5. Berisi v37-v48. Build KW s3580-...-3650, cache UCP ucp-shell-v48. Status rilis: PARTIAL.

## v46: parameter material (prioritas 3, butir a dan b)
- Form material: "Cadangan beli (%)" 0-100. Kosong = setelan;cadangan di teks RAB; 0 = tanpa cadangan. Dipakai RAB dan Daftar pembelian. RAB menampilkan baris Info.
- Form material: "Sisa minimum (mm)". Kosong = kolom global; 0 = semua sisa disimpan. Dipakai biaya, laporan sisa, lembar operator, dan Terapkan ke stok.
- Sisa minimum dicatat di hasil saat optimasi (result.stock.minRemnant). Job lama atau job sebelum nilai diubah tidak berubah: hitung ulang.
- Field baru opsional (sparePct, minRemnantUm); data dan backup lama hasilnya sama.

## v47: butir c (end allowance dan toleransi)
- Form material: "End allowance (mm)" 0-1000 = tambahan panjang potong per part di batang dan panel (sisi panjang). Ukuran part tersimpan tidak berubah. L, lingkaran, poligon tidak ditambah.
- "Toleransi ± (mm)" 0-100: hanya informasi di daftar material, laporan, dan lembar operator.
- Berlaku untuk optimasi, hitung semua, dan daftar beli. Label menandai ukuran potong.
- RAB meminta hitung ulang bila nilai berubah sesudah job dibuat.
- Perhatian: part yang panjangnya sama dengan stok (mis. lis 2900 dari batang 2900) menjadi "belum terpasang" bila end allowance diisi. Biarkan kosong untuk material seperti itu.

## v48: kerf X/Y (butir d)
- Form material: "Kerf panel menyamping" (arah lebar stok) dan "memanjang" (arah panjang stok), 0-100 mm. Kosong = kerf biasa. Batang 1D tetap memakai kerf biasa.
- Berlaku untuk optimasi panel dan gulungan, hitung semua, daftar beli, validator, urutan potong, lembar operator.
- Bentuk L, lingkaran, poligon memakai nilai terbesar (konservatif).
- Job lama tidak berubah; hitung ulang setelah mengisi.

## Belum dikerjakan (urut)
e. Edging, grade, template material. f. Lot/pemasok/reservasi stok, cacat bahan. Lalu Optimizer, Integrasi KW.

## Verifikasi
VERIFIED: tes UCP 57/57; full test 12452 (12445 pass, 0 fail, 7 skip); Chromium 390 dan 1280 px dengan backup 29 Des: isi kerf X/Y, hitung semua, lembar operator panel, optimasi batang; tanpa error halaman dan geser samping.
UNVERIFIED: HP asli, cetak printer, update Service Worker dari versi lama, tema tile, data besar, impor di KW setelah ganti tebal, npm run check source (ZIP audit3 belum pernah dilampirkan). npm ci gagal (tanpa jaringan); build dan tes memakai modul dari /opt/npm-tools.

## Sisa kecil (atas permintaan)
Urutan potong belum dioptimalkan; laporan sisa per job; label tanpa barcode/QR; item ganda di KW tidak terhapus otomatis; impor CSV part tidak memeriksa "1.220".

## Peta kode
Sama dengan v45. Tambahan: inventory.js minFor, stampMaterial, cutLength, allowParts, axisKerfOf; panel2d.js axisKerf.

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v48.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js
