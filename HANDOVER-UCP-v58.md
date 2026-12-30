# UCP v58 (1.0.0-rc.34) - handover

Akumulatif v52-v58 di atas w-main. Bundle KW tidak dibangun ulang.

## v58 - geser manual (Kerja Cepat)
- Seret (sentuh/mouse) dengan tempel otomatis, putar, pindah/tambah lembar, urungkan, simpan ke job dan RAB.
- Ditolak: tumpuk, lewat tepi/trim, jarak < kerf, job sudah diproses. Susunan yang tidak bisa dipotong lurus diberi konfirmasi dan sisanya tidak dicatat.
- Belum ada di Studio atau job lama di Hasil optimasi.
- File baru: ucp/src/domain/manual.js, ucp/src/ui/manual.js, tests/ucp-geser.test.js. Cache ucp-shell-v72.

## Diuji
Tes UCP; Chromium 390 px dengan sentuhan emulasi: pindah lembar, putar, urungkan, tolak, simpan.
## Belum diuji
HP asli, mouse desktop, gulir otomatis saat menyeret, printer, update service worker.
