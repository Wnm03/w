# COVERAGE-PER-MODULE.md — test coverage per module family (AUTO-GENERATED, JANGAN EDIT MANUAL)

> Di-generate otomatis oleh `node scripts/generate-coverage-per-module.js` —
> dipanggil juga otomatis di akhir setiap `node build.js` yang sukses. S331,
> tindak lanjut poin #3 (TERAKHIR) dari daftar saran maintainability user
> pasca-audit S324 ("coverage per modul") — lihat komentar header
> `scripts/generate-coverage-per-module.js` untuk metodologi lengkap & batasannya.
>
> **Batasan penting**: ini cakupan STRUKTURAL (berapa file test yang secara
> LANGSUNG me-load minimal 1 file di family itu lewat `loadSource([...])`/
> literal path lain), BUKAN code-coverage ter-instrumentasi (mis. istanbul/c8).
> Family dgn "0 test file" belum tentu 0% teruji sungguhan (bisa saja diuji
> tidak langsung lewat modul lain yang memanggilnya) — anggap sbg sinyal awal
> utk ditinjau, bukan vonis akhir. Kalau file ini kelihatan tidak sinkron,
> jalankan ulang generatornya, JANGAN diedit tangan.

Terakhir digenerate: 2026-12-29T22:42:42.747Z
Total file test (`tests/*.test.js`): 1944 · Total module family: 17

| Module family | File source (.js) | File test yang menyentuh | Status |
|---|---:|---:|---|
| `modules/cvt` | 1 | 1 |  |
| `economic-intelligence` | 20 | 2 |  |
| `modules/self-reward` | 3 | 4 |  |
| `lifeos` | 30 | 5 |  |
| `modules/logistics` | 2 | 9 |  |
| `modules/cross` | 17 | 14 |  |
| `modules/engine` | 1 | 22 |  |
| `modules/dashboard-hub` | 8 | 45 |  |
| `modules/ai` | 20 | 58 |  |
| `modules/home` | 3 | 59 |  |
| `modules/business` | 11 | 73 |  |
| `modules/shop` | 37 | 169 |  |
| `modules/asset` | 26 | 258 |  |
| `modules/vehicle` | 195 | 450 |  |
| `root` | 25 | 501 |  |
| `modules/finance` | 79 | 568 |  |
| `modules/shared` | 63 | 725 |  |
