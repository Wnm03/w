# UCP v46 - changelog dan handover

Basis: w-main_5. Berisi v37-v46. Build KW s3580-...-3648, cache UCP ucp-shell-v46. Status rilis: PARTIAL.

## v46: parameter material (prioritas 3, butir a dan b)
- Form material: "Cadangan beli (%)" 0-100. Kosong = setelan;cadangan di teks RAB; 0 = tanpa cadangan. Dipakai RAB dan Daftar pembelian. RAB menampilkan baris Info.
- Form material: "Sisa minimum (mm)". Kosong = kolom global; 0 = semua sisa disimpan. Dipakai biaya, laporan sisa, lembar operator, dan Terapkan ke stok.
- Sisa minimum dicatat di hasil saat optimasi (result.stock.minRemnant). Job lama atau job sebelum nilai diubah tidak berubah: hitung ulang.
- Field baru opsional (sparePct, minRemnantUm); data dan backup lama hasilnya sama.

## Belum dikerjakan (urut)
- c. Toleransi dan end allowance per material. Perlu definisi: apakah menambah ukuran potong tiap part, atau membuang ujung stok (ini sudah dilakukan "trim tepi"). Default usulan: end allowance = tambahan panjang per part saat dipotong, ukuran jadi tetap; toleransi hanya dicetak di lembar operator.
- d. Kerf X/Y. e. Edging, grade, template. f. Lot/pemasok/reservasi stok, cacat bahan.
- Sesudahnya: Optimizer, lalu Integrasi KW.

## Verifikasi
VERIFIED: tes UCP 51/51 (3 baru: tests/ucp-parameter.test.js); full test 12446 (12439 pass, 0 fail, 7 skip); Chromium 390 dan 1280 px dengan backup 29 Des: simpan field di form material, RAB, daftar beli (stok dinolkan), laporan sisa; tanpa error halaman dan tanpa geser samping.
UNVERIFIED: HP asli, cetak printer, update Service Worker dari versi lama, tema tile, data besar, impor di KW setelah ganti tebal, npm run check source (ZIP audit3 belum pernah dilampirkan). npm ci gagal (tanpa jaringan); build dan tes memakai modul dari /opt/npm-tools.

## Sisa kecil (atas permintaan)
Urutan potong belum dioptimalkan; laporan sisa per job; label tanpa barcode/QR; item ganda di KW tidak terhapus otomatis; impor CSV part tidak memeriksa "1.220".

## Peta kode
Sama dengan v45. Tambahan: inventory.js minFor, stampMaterial.

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v46.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js
