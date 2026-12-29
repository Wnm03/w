# UCP v42 - changelog, audit gap, handover

Basis: w-main_5 (KW build 3634, UCP v36). Berisi v37 + v38 + v39 + v40 + v41 + v42. Status rilis: PARTIAL (bukan FINAL).

## Changelog
- v37: tebal part; tidak tercampur di optimasi, RAB, CSV, lajur dinding, restore.
- v38: job lain untuk part yang sama tidak bisa memotong stok melebihi jumlah part; tombol Batalkan penerapan (transaksional); sw v38.
- v39: tombol Daftar pembelian (kekurangan setelah stok ada, potongan yang sudah diterapkan tidak dibeli lagi, unduh CSV); sw v39.
- v40: optimasi batang membandingkan FFD dengan pengisian terpadat per batang (sampai 600 potong); sw v40. Uji acak 1.000 kasus: 71 lebih hemat, 0 lebih boros; data backup 29 Des tidak berubah.
- v41: varian guillotine tambahan untuk panel (sampai 150 part, bukan gulungan/bentuk khusus); tetap bisa dipotong lurus; sw v41. Uji acak 500 kasus: 15 lebih hemat, 0 lebih banyak lembar. MaxRects murni tidak dipakai karena polanya bisa tidak dapat digergaji.
- v42: Setujui/Batalkan persetujuan job; RAB memakai job yang disetujui walau ada yang lebih baru (diberi info); nomor versi job; daftar hasil diperbarui setelah Hitung semua material; sw v42.

## Pasang
1. Ekstrak PATCH-KUMULATIF-UCP-v42.zip di atas w-main_5.
2. node scripts/apply-delete-manifest.js

## Keputusan default
- Potong ulang part rusak: Salin proyek, atau batalkan job lama.
- Batalkan ditolak bila sisa potongan sudah dipakai/diubah/dihapus.
- Menghapus job yang sudah diterapkan menghilangkan penjagaan potong ganda job itu.

## Status gap (dari daftar yang diketahui; tidak diaudit ulang menyeluruh)
Selesai: tebal (v37), potong ganda dan pembatalan (v38), daftar pembelian (v39).
Parsial: optimasi 1D (FFD + pengisian terpadat per batang; belum exact untuk seluruh job, tanpa local search); 2D (guillotine heuristik, bukan optimal); costing (belum jasa potong/finishing/tenaga/skenario).
Belum: skyline, kerf X/Y, toleransi, lot/reservasi stok, edging, KW menerima jasa/alokasi/profit.
Perlu keputusan: nama RAB bertebal dapat membuat item ganda di KW; "1.220" di form dibaca 1,22; gulungan tertulis "lembar".

## Batas daftar pembelian
Perkiraan heuristik; tidak termasuk cadangan RAB; tidak mengubah RAB, stok, atau data KW. Harga memakai harga di data stok.

## Verifikasi
VERIFIED: tes UCP 29/29; full test KW (lihat laporan); browser Chromium 390 dan 1280 px: v38: terapkan, tolak ganda, batalkan, backup/restore, offline; v39: daftar pembelian dan CSV; v40: alur terapkan/batalkan/offline diulang.
UNVERIFIED: HP asli, cetak/PDF, update Service Worker dari versi lama, tema tile, npm run check source (ZIP audit3 tidak dilampirkan).

## File berubah
- FILE-HASHES-SHA256.txt
- app-bundle-a.min.js
- app-bundle-b.min.js
- app_production.html
- chat-action-handlers.js
- docs/COVERAGE-PER-MODULE.md
- docs/FILE-MAP.md
- docs/app_production.html
- docs/index.html
- docs/sw.js
- index.html
- modules/shared/features-helpers-global-security.js
- modules/shared/modals.js
- modules/shared/modules-calc.js
- modules/shared/modules-render.js
- sw.js
- tests/ucp-batang.test.js
- tests/ucp-beli.test.js
- tests/ucp-panel.test.js
- tests/ucp-setuju.test.js
- tests/ucp-stok.test.js
- tests/ucp-tebal.test.js
- ucp/index.html
- ucp/src/domain/csv.js
- ucp/src/domain/inventory.js
- ucp/src/domain/models.js
- ucp/src/domain/rab.js
- ucp/src/engines/multi.js
- ucp/src/engines/panel2d.js
- ucp/src/main.js
- ucp/src/storage/db.js
- ucp/src/ui/layout.js
- ucp/src/ui/rab.js
- ucp/src/ui/report.js
- ucp/src/workers/optimizer.worker.js
- ucp/sw.js
