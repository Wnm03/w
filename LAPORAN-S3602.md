# Laporan S3602 — PARTIAL, belum Release Ready
Kumulatif S3601 (statistik biaya) + 4 kolom opsional per kendaraan: pemilik, pengguna, pengemudi, penanggung biaya (catatan teks, bukan hak akses).
Sudah ada di kode, tidak diubah: aturan reset interval ganti/periksa/bersih (tes terkait lulus), perkiraan tanggal servis (estDateISO), foto per komponen checklist.
# tests 12466
# pass 12459
# fail 0
# skipped 7
Tidak dijalankan: E2E browser, lint, release gate, HP asli, uji foto lewat backup/restore.
esbuild lokal belum dicocokkan dengan lockfile; npm ci && npm run build sebelum deploy.
Pasang: ekstrak di atas w-main (5), lalu hapus berkas di PATCH-DELETE-FILES.txt.
