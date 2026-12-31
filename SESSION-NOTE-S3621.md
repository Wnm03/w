# S3621 — Dana Titipan: Nominal tetap (build 3681)

## Kenapa
Modal (bukan nilai) yang menentukan utang, dan Kunci pokok tidak berlaku saat nilai di bawah nominal.

## Perubahan
- `modules/finance/titipan-sync.js`: rencana, terapkan, nyalakan/matikan; dijalankan dari reconcileSelisih().
- `modules/asset/investasi-list-view.js`: centang + pratinjau di Edit Holding, pagar salah ketik, peringatan hapus.
- `modules/asset/investasi.js`: Atur Porsi/Kunci/Status diblokir selama mode aktif.

## Asumsi
Nominal dijamin walau harga turun.

## Hak pemilik
Dana pokok − (dipakai + belanja tertaut + pengembalian + pinjaman SELF + holding lain). Satu holding Nominal tetap per pemilik.

## Batas
- Ditolak bila masih ada utang titipan manual untuk pemilik itu.
- Untung/rugi holding jadi nol selama aktif; harga rata-rata asli kembali saat dimatikan.
- Belum diuji di HP asli; realokasi dan transfer antar rekening belum diuji bersama mode ini.

## S3622 (build 3682)
- Empat perbaikan hasil audit; lihat CHANGELOG. Keputusan pemilik: dua pengeluaran "Istri" Rp445.000 memang uang renov, jadi hitungan hak tidak diubah.
- Belum diuji: HP asli, simpan lewat form Buku Utang, bayar sebagian, realokasi, beli/jual saat aktif.

## S3623 (build 3685)
- Menutup dua celah hasil uji peramban: Beli/Jual saat mode aktif dan nyala-ulang. Belum diuji: HP asli, restore file backup, realokasi, transfer antar rekening.
