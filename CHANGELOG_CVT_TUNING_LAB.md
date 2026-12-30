# CVT Tuning Lab — inti (BELUM SIAP RILIS)
Buka: Dashboard Hub > Personal > CVT Tuning Lab. Terapkan lalu `npm run build` (bundle tidak disertakan).
Data: `D.cvtLab` {motors, components, recipes, logs(snapshot)}; ikut save/backup {...D}.
Rumus: V=RPM/(rasio CVT×final)×keliling×60/1000; F=m·g·sinθ+Crr·m·g·cosθ+½ρ·CdA·v²; Pmesin=F·v/η.
Sudah: Garage, komponen+provenance, cek dimensi, racikan+roller+biaya, simulator, riwayat/servis.
Tambahan: perbandingan 3 racikan, visual roller, contoh Vario 125 (dimuat manual), saran uji (hipotesis). Grafik RPM dan daya, simpan simulasi (snapshot motor+input, D.cvtLab.sims), peringatan rasio.
BELUM: rekomendasi berbasis model, model perilaku CVT, foto, konversi satuan, riwayat harga, grafik perbandingan racikan, filter/urut, integration/offline/restore test, lint, build, release check.

## Lanjutan 29 Des 2026
- Konversi satuan di "Cocok?" (mm/cm/m/inch, g/kg, Nm/kgfm); beda jenis tetap BELUM DIKETAHUI.
- Riwayat harga komponen tercatat saat harga diubah.
- Cari dan urut di Garage/Komponen/Racikan/Riwayat.
- Grafik banding: berat roller, biaya, km/jam terukur.
- Tes CVT 11/11 (termasuk round-trip JSON data backup; bukan uji restore lewat UI).
- Masih BELUM: rekomendasi berbasis model, model perilaku CVT, foto, integration/offline test, lint, build, release check.


## Model, rekomendasi, foto
- Tab Model CVT (ideal tanpa slip) dan estimasi berat roller dari road test sendiri (tanpa ekstrapolasi).
- Foto motor/komponen (maks 800 px), tersimpan di D.cvtLab.
- BELUM: uji UI foto/offline di browser, lint, build, release check.

## CVT — verifikasi 29 Des 2026
- Escape id/label hasil impor di CVT Lab.
- Tes browser baru: e2e/run-e2e-cvt.js (7/7: foto, banding, muat ulang, backup/restore, offline).
- Unit 12476 lulus, 0 gagal; e2e umum 26/26.
- Build dengan esbuild 0.28.2 (bukan 0.24.0 yang dipin).
- BELUM: ESLint, HP Android asli. Release gate masih gagal karena lint.
