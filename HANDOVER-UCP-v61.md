# UCP v61 (1.0.0-rc.37) - handover

Akumulatif v52-v61 di atas w-main. Bundle KW tidak dibangun ulang.

## v61
- Kerf/trim profil dan tebal ikut dari varian yang dipilih (Kerja Cepat dan Studio banyak material); tersimpan di material.
- Lapis HPL per material panel: 1/2 sisi, lebihan tiap sisi (bawaan 10 mm), masuk nesting, RAB, daftar beli. Baris HPL diturunkan otomatis, tidak muncul di daftar ketik.
- Batasan: berlaku untuk semua part material itu (belum per part); tepi/lis samping belum dihitung HPL; Studio tunggal belum ada HPL.
- File baru: ucp/src/domain/hpl.js, tests/ucp-hpl.test.js. Cache ucp-shell-v75.

## Diuji
Tes UCP 84/84; Chromium 390 px: varian + kerf, HPL 2 sisi, hitung, muat ulang, Studio banyak material.
## Belum diuji
HP asli, printer, update service worker.
