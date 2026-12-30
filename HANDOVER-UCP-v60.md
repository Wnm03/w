# UCP v60 (1.0.0-rc.36) - handover

Akumulatif v52-v60 di atas w-main. Bundle KW tidak dibangun ulang.

## v60 - pilih material / ukuran
- Kartu material di Kerja Cepat dan Studio banyak material: pilih varian atau ukuran tersimpan; panjang, lebar, harga (bila >0) terisi, tetap bisa diubah.
- Hanya mengisi ukuran dan harga. Kerf/trim profil varian dan tebal tidak ikut diterapkan dari pilihan ini. Nama material baris part tidak berubah.
- File baru: ucp/src/domain/sizes.js, tests/ucp-ukuran.test.js. Cache ucp-shell-v74. Database tidak berubah.

## Diuji
Tes UCP 83/83; Chromium 390 px: pilih varian 3000x1220 di Kerja Cepat dan Studio.
## Belum diuji
HP asli, printer, update service worker.
