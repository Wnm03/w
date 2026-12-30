# UCP v56 (1.0.0-rc.32) - handover

Akumulatif v52-v56 di atas w-main. Bundle KW tidak dibangun ulang.

## v56 - impor banyak material
- "Ambil dari file" di Kerja Cepat (workshop) dan Studio: JSON, XLSX (lembar pertama), CSV, TSV, TXT. Hasil ditambahkan ke daftar untuk diperiksa.
- Studio: bagian "Banyak material sekaligus", satu simulasi per material/jenis; "Buka di studio" untuk menyimpan.
- Foto hanya acuan di layar (tanpa OCR); tombol perintah AI menghasilkan JSON untuk ditempel.
- File baru: ucp/src/domain/import.js, ucp/src/ui/import.js, tests/ucp-impor.test.js. Cache ucp-shell-v70. Database tidak berubah.

## Belum diuji
Tampilan dan klik di browser, HP asli, XLSX buatan Excel/Google Sheets asli, update service worker.
