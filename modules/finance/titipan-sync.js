var BillDebtPiutangCanonicalWriter=(typeof globalThis!=='undefined'&&globalThis.BillDebtPiutangCanonicalWriter)?globalThis.BillDebtPiutangCanonicalWriter:(typeof require==='function'?require('./bill-debt-piutang-canonical-writer.js'):null);
// titipan-sync.js — S583 Sesi 10a ("titipan-sync-single-gate", DESAIN AWAL).
//
// LATAR (Rekomendasi #1 dari 5 rekomendasi audit TitipanReconcile awal,
// tercatat "belum dikerjakan" di PATCH-NOTES sesi-2 s/d sesi-6):
// Aset._syncOwnerDebts(a) -- satu-satunya fungsi yang menjaga D.debts tetap
// sinkron dgn porsi non-SELF tiap aset -- dipanggil dari 5 titik terpisah
// di 2 file, SEMUANYA copy-paste guard yang identik:
//   typeof Aset!=='undefined' && typeof Aset._syncOwnerDebts==='function'
// Titik-titik itu (dibaca langsung dari source, sesi ini, 0 diubah):
//   1. aset.js:215   -- syncLinkedAssetNilaiFromAkun() (arah Akun->Aset)
//   2. aset.js:1403  -- (jalur simpan owners di dekat saveOwners())
//   3. aset.js:1556  -- migrateOwnersToRegistry() (pasca relabel ownerId)
//   4. aset.js:1713  -- (jalur simpan aset, savedAsset)
//   5. akun.js:547   -- AccOwners jalur simpan (arah Akun->Aset utk akun tertaut)
// 0 bug ditemukan di kelima titik ini sesi ini -- tapi persis pola tersebar
// begini yang jadi alasan Rec #1 diajukan: tidak ada SATU titik yang bisa
// dipercaya kalau nanti ada titik ke-6/7 (guard lupa ditambah), atau kalau
// suatu saat perlu ditambah langkah lain sesudah tiap sync (mis. re-run
// TitipanReconcile.checkAll(), atau logging) tanpa mengedit N lokasi
// terpisah satu per satu (risiko 1 lokasi kelewat).
//
// SESI INI (10a) — PURE ADDITIVE, 0 WIRING KE JALUR TULIS:
// TitipanSync.reconcile(a) dibuat sbg gerbang tunggal yang MEMBUNGKUS
// Aset._syncOwnerDebts(a) -- guard dipindah ke SINI (bukan diduplikasi
// lagi), 0 rumus baru, 0 perubahan perilaku _syncOwnerDebts() itu sendiri.
// Modul ini BELUM dipanggil dari mana pun -- aset.js/akun.js masih 100%
// pakai `Aset._syncOwnerDebts(a)` langsung di kelima titik di atas, 0
// baris di file itu disentuh sesi ini. TitipanSync hidup berdampingan,
// siap dipakai sesi berikutnya.
//
// KENAPA DIPECAH 10a/10b (bukan 1 sesi sekaligus):
// Kata "wajib" di Rec #1 ("satu GERBANG WAJIB") berarti tujuan akhirnya
// kelima call site di atas HARUS diganti ke TitipanSync.reconcile(a) --
// bukan sekadar modul baru ditambah lalu yang lama dibiarkan berdampingan
// selamanya (itu cuma nambah 1 cara baru tanpa menghapus 5 cara lama,
// tidak menyelesaikan masalah "tersebar"). Tapi mengganti 5 titik panggil
// di 2 file yang menyentuh ALUR TULIS INTI (tiap kali nilai aset dari akun
// tertaut berubah, tiap kali owners disimpan, tiap migrasi registry, tiap
// simpan aset) adalah perubahan RISIKO TINGGI -- kalau 1 saja titik salah
// tersambung/kelewat saat migrasi, entry Utang Titipan bisa berhenti
// sinkron TANPA error yang kelihatan (persis kelas bug BUG-OWN-002 yang
// TitipanReconcile sendiri dibuat utk deteksi). Sesi 10a sengaja fokus
// BIKIN & UJI gerbangnya dulu secara terisolasi -- bisa diverifikasi
// 100% lewat unit test tanpa risiko apa pun ke jalur tulis nyata.
//
// SESI 10b (TERPISAH, BELUM DIKERJAKAN, DI LUAR SCOPE PATCH INI):
// Ganti kelima call site SATU PER SATU (bukan sekaligus 5 titik dalam 1
// commit besar) dari `Aset._syncOwnerDebts(a)` (dgn guard inline) menjadi
// `TitipanSync.reconcile(a)`, tiap penggantian diverifikasi individual
// (full regression `node --test tests/*.test.js` di antara tiap titik).
// Urutan yang disarankan (risiko naik dari kecil ke besar, byte-for-byte
// sama persis semantiknya krn reconcile() cuma membungkus guard yang
// sudah ada -- tidak menambah/mengurangi kondisi apa pun):
//   akun.js:547 (1 titik, 1 file, jalur paling jarang terpanggil) dulu,
//   baru aset.js:215/1403/1556/1713 menyusul satu-satu.
// Juga perlu registrasi `titipan-sync.js` ke `scripts/build.js` (grup sama
// dgn `titipan-reconcile.js`, setelah `multi-owner-engine.js` DAN setelah
// `aset.js` dimuat -- reconcile() memanggil Aset._syncOwnerDebts() jadi
// urutan load harus Aset lebih dulu, beda dgn titipan-reconcile.js yang
// PURE read-only dan tidak butuh urutan khusus).
//
// KONTRAK reconcile(a):
//   a falsy (null/undefined)                -> {ok:false, synced:false, reason:'no-asset'}
//   Aset atau Aset._syncOwnerDebts hilang    -> {ok:false, synced:false, reason:'sync-unavailable'}
//   sukses                                   -> {ok:true, synced:true}
// _syncOwnerDebts(a) sendiri tidak melempar exception dalam kondisi normal
// (sudah ada guard `!D.debts` di dalamnya) -- reconcile() SENGAJA tidak
// menambah try/catch baru supaya error asli (kalau ada, mis. dari
// MultiOwnerEngine.getOwners() yang error) tetap kelihatan apa adanya,
// bukan ketelan jadi silent {ok:false} yang menyesatkan.
const TitipanSync = {

// reconcile(a) — gerbang tunggal (SATU titik, dipersiapkan menggantikan
// 5 titik panggil `Aset._syncOwnerDebts(a)` yang ada sekarang, lihat sesi
// 10b) utk sinkronisasi Utang Titipan 1 aset. Wrapper murni sesi ini: 0
// mutasi TAMBAHAN di luar apa yang sudah dilakukan _syncOwnerDebts(a)
// sendiri, 0 rumus baru.
reconcile(a) {
  if (!a) return { ok: false, synced: false, reason: 'no-asset' };
  if (typeof Aset === 'undefined' || typeof Aset._syncOwnerDebts !== 'function') {
    return { ok: false, synced: false, reason: 'sync-unavailable' };
  }
  Aset._syncOwnerDebts(a);
  return { ok: true, synced: true };
},

// reconcileAccounts() — 2026-08-14 sesi lanjutan, Rekomendasi #2 dari
// PATCH-NOTES-akun-dana-titipan-sync.md §2 (setelah Rec #1 audit-only/
// checkAccounts() & Rec #3 badge kosmetik selesai sesi-sesi sebelumnya).
// Menutup gap YANG SAMA yang dideteksi TitipanReconcile.checkAccounts():
// akun berdiri-sendiri (bukan tertaut Aset) dgn porsi kepemilikan non-SELF
// (modal "⚖️ Porsi Kepemilikan", akun.js) TIDAK PERNAH bikin baris Buku
// Utang -- fungsi ini yang PERTAMA KALI benar-benar MENULIS baris itu (Rec
// #1 cuma mendeteksi, 0 mutasi, lihat header titipan-reconcile.js).
//
// Pola tulis 1:1 SAMA PERSIS Aset._syncOwnerDebts(a) (aset.js): 1 entry
// utang PER OWNER non-SELF, ditandai di baris utangnya sendiri
// (linkedAccountId+linkedOwnerId, bukan pointer tunggal), owner yang
// dicabut/porsi->0 -> entry OTOMATIS dihapus, akun yang dihapus permanen ->
// seluruh entry linkedAccountId-nya ikut dihapus (dibersihkan di akhir,
// simetris). 0 rumus baru di luar 1 titik: NOMINAL.
//
// KEPUTUSAN DESAIN (ditanya eksplisit ke user sebelum implementasi, lihat
// sesi ini): nominal = recalcAccBalance(acc.id) * porsi/100 -- SALDO AKUN
// SAAT INI, real-time, BUKAN snapshot statis spt a.nilai (Aset)/holdingCost
// (Investasi). Ini kebalikan pola Aset/Investasi (PATCH-NOTES §2 Rec #2 asli
// sempat menyebut ini "risiko sedang-tinggi" justru krn saldo akun berubah
// tiap transaksi, beda dari nilai Aset yg stabil) -- user secara eksplisit
// memilih ikut saldo real-time (bukan snapshot dikunci saat porsi diedit).
// Konsekuensi YANG DISADARI (bukan bug): beda dari _syncOwnerDebts() yang
// nilainya diam kalau a.nilai tidak diedit, baris "Dana titipan akun" di
// Buku Utang ini akan NAIK-TURUN otomatis tiap ada transaksi masuk/keluar di
// akun berdiri-sendiri itu -- sesuai keputusan, bukan efek samping tak
// disengaja.
//
// GERBANG PANGGIL (kenapa "real-time tiap transaksi" TIDAK butuh titik
// panggil baru di transaksi.js): dipanggil dari save() (features-helpers-
// global-security.js), gerbang TUNGGAL yang SUDAH terpanggil sesudah SETIAP
// mutasi transaksi (in/out/transfer) MAUPUN sesudah simpan porsi
// (AccOwners.save()) -- persis pola syncLinkedAssetNilaiFromAkun() (arah
// Akun->Aset) yang sudah lebih dulu dipanggil dari titik yang sama. 0 titik
// baru disentuh di transaksi.js/akun.js sendiri -- exactly alasan modul
// titipan-sync.js ini dibuat sesi 10a ("satu gerbang wajib" drpd tersebar).
//
// Akun TERTAUT ke Aset (a.accountId===acc.id) DILEWATI -- porsinya sudah
// disinkron ke Aset tertaut lewat reconcile(a)/syncLinkedAssetNilaiFromAkun()
// (arah Akun->Aset), exclusion SAMA PERSIS TitipanReconcile.
// _expectedFromAccounts(); kalau ikut dihitung di sini juga, 1 porsi yang
// sama dobel-tercatat (1x linkedAssetId, 1x linkedAccountId).
//
// BEDA dgn reconcile(a) di atas: fungsi ini SATU-SATUNYA di modul ini yang
// benar-benar MENULIS ke D.debts (reconcile(a) cuma membungkus fungsi tulis
// milik Aset). Ditaruh di sini (bukan titipan-reconcile.js) krn modul itu
// sengaja 0-mutasi (lihat header file itu) -- pola sama kenapa
// repairOrphans() ada di titipan-reconcile.js tapi TIDAK dipanggil dari
// checkAll()/warnIfNotOk(), hanya dipisah, di sini malah beda modul sekalian
// supaya audit (baca-saja) & sync (tulis) tetap 2 modul terpisah tegas.
//
// Return: {synced, removed} -- jumlah baris utang ditulis/diupdate & jumlah
// baris dihapus (owner dicabut/akun dihapus/akun baru saja ditautkan ke
// Aset), {synced:0,removed:0} kalau D/D.accounts/recalcAccBalance belum
// tersedia (no-op aman, dipanggil dari save() yang jalan di banyak konteks
// termasuk sebagian test headless).
reconcileAccounts(opts) {
  opts=opts||{};
  const _accountFilter=Array.isArray(opts.accountIds)&&opts.accountIds.length?new Set(opts.accountIds.map(String)):null;
  const result = { synced: 0, removed: 0 };
  if (typeof D === 'undefined' || !Array.isArray(D.debts) || !Array.isArray(D.accounts)) return result;
  if (typeof recalcAccBalance !== 'function') return result;
  const assets = Array.isArray(D.assets) ? D.assets : [];
  const linkedAccountIds = new Set(assets.filter((a) => a && a.accountId != null).map((a) => String(a.accountId)));
  const touchedAccountIds = new Set();
  // S1842 PERF: index linked debts once. The old implementation ran
  // D.debts.filter(...) for every account, turning one save into O(accounts*debts)
  // work. Keep the exact same reconciliation semantics, but make lookup O(1)
  // per account and rebuild the final debt array once.
  const linkedDebtsByAccount = new Map();
  for (const d of D.debts) {
    if (!d || d.linkedAccountId == null) continue;
    const key = String(d.linkedAccountId);
    let arr = linkedDebtsByAccount.get(key);
    if (!arr) { arr = []; linkedDebtsByAccount.set(key, arr); }
    arr.push(d);
  }
  const removedDebtIds = new Set();
  D.accounts.forEach((acc) => {
    if (!acc || acc.id == null) return;
    if (_accountFilter && !_accountFilter.has(String(acc.id))) return;
    if (linkedAccountIds.has(String(acc.id))) return; // sudah kehitung via Aset tertaut, lihat catatan di atas
    touchedAccountIds.add(String(acc.id));
    let owners = [];
    if (typeof MultiOwnerEngine !== 'undefined' && typeof MultiOwnerEngine.getOwners === 'function') {
      let res;
      try { res = MultiOwnerEngine.getOwners(acc); } catch (e) { res = null; }
      owners = (res && res.ok) ? res.owners : [];
    }
    const nonSelfOwners = owners.filter((o) => o && !o.isSelf && o.porsi > 0);
    const balance = recalcAccBalance(acc.id);
    const existingLinked = linkedDebtsByAccount.get(String(acc.id)) || [];
    const keepIds = new Set();
    nonSelfOwners.forEach((o) => {
      // S19-C #33: saldo non-finite (mis. amount string hasil restore) tidak boleh jadi nilai NaN;
      // baris utang yang sudah ada dibiarkan apa adanya, baris baru tidak dibuat. Saldo negatif -> nilai 0 (lunas).
      const _rawAmt = balance * (o.porsi / 100);
      if (!Number.isFinite(_rawAmt)) { keepIds.add(String(o.ownerId)); return; }
      const amount = Math.max(0, Math.round(_rawAmt)); // S2819: rupiah utuh
      const catatan = 'Dana titipan akun: ' + (acc.name || '');
      let debt = existingLinked.find((d) => String(d.linkedOwnerId) === String(o.ownerId));
      if (debt) {
        BillDebtPiutangCanonicalWriter.updateById('debts',debt.id,d0=>Object.assign(d0,{name:o.ownerName,nilai:amount,catatan,lunas:amount<=0}));
      } else {
        debt = {
          id: (typeof uid === 'function' ? uid() : Date.now()),
          name: o.ownerName,
          nilai: amount,
          bunga: 0,
          cicilanBulanan: 0,
          tanggal: (typeof todayStr === 'function' ? todayStr() : ''),
          jatuhTempo: '',
          catatan,
          lunas: amount <= 0,
          linkedAccountId: acc.id,
          linkedOwnerId: o.ownerId,
        };
        BillDebtPiutangCanonicalWriter.add('debts', debt);
      }
      keepIds.add(String(o.ownerId));
      result.synced++;
    });
    for (const d of existingLinked) {
      if (!keepIds.has(String(d.linkedOwnerId))) removedDebtIds.add(d.id);
    }
    result.removed += existingLinked.filter((d) => !keepIds.has(String(d.linkedOwnerId))).length;
  });
  // Bersihkan baris linkedAccountId "sisa" -- akun yang sudah dihapus
  // permanen (id-nya tidak ketemu di D.accounts sama sekali) ATAU akun yang
  // BARU SAJA ditautkan ke Aset (sekarang ada di linkedAccountIds, jadi
  // dilewati loop di atas & tidak kena touchedAccountIds) -- keduanya harus
  // dibersihkan di sini krn loop di atas cuma iterasi akun yang masih ada &
  // masih berdiri-sendiri.
  // Remove stale linked rows in one pass. This also covers deleted accounts and
  // accounts newly linked to an Asset, exactly as the previous final filter did.
  const beforeFinal = D.debts.length;
  const keptDebts = D.debts.filter((d) => {
    if (removedDebtIds.has(d && d.id)) return false;
    if (d && d.linkedAccountId != null) {
      const key=String(d.linkedAccountId);
      if (_accountFilter) return !_accountFilter.has(key) || touchedAccountIds.has(key);
      return touchedAccountIds.has(key);
    }
    return true;
  });
  BillDebtPiutangCanonicalWriter.replace('debts', keptDebts);
  // Rows removed by the final stale-account rule were not counted above.
  result.removed += beforeFinal - D.debts.length - removedDebtIds.size;
  return result;
},

// S3322: sinkron utang SELISIH titipan (D.debts[].selisihTitipan===true) ke estimatedUnallocated agregator.
// Dipanggil dari gerbang save(). No-op murah bila tidak ada baris bertanda (tanpa build()). Tidak membuat/menghapus
// baris; tiap owner dikoreksi sekali lewat DanaTitipanPortfolioAPI.syncSelisihDebt (writer kanonik). Gagal = diam.
reconcileSelisih() {
  const result = { synced: 0 };
  if (typeof D === 'undefined' || !D || !Array.isArray(D.debts)) return result;
  // S3621: porsi holding "Nominal tetap" disesuaikan dulu, baru utang ⚡ membaca sisanya.
  if (typeof Investment !== 'undefined') {
    try { TitipanSync.syncNominalTetap(); } catch (e) { console.warn('syncNominalTetap gagal', e); }
  }
  const owners = new Set();
  D.debts.forEach((d) => { if (d && d.selisihTitipan === true && (d.lunas !== true || d.selisihAutoLunas === true) && d.autoTitipanOwnerId != null && d.autoTitipanOwnerId !== '') owners.add(String(d.autoTitipanOwnerId)); });
  if (!owners.size) return result;
  const api = (typeof DanaTitipanPortfolioAPI !== 'undefined') ? DanaTitipanPortfolioAPI : null;
  if (!api || typeof api.syncSelisihDebt !== 'function') return result;
  owners.forEach((id) => {
    try { const r = api.syncSelisihDebt(id); if (r && r.changed) result.synced++; } catch (e) { void e; }
  });
  return result;
},


  // S3621 — NOMINAL TETAP (per holding, opt-in). Kenapa: cukup perbarui nilai Bibit; modal = saldo, hak pemilik =
  // dana pokok dikurangi yang sudah tercatat dipakai/dikembalikan/dipinjam/ditaruh di holding lain (jadi tidak dobel).
  // Nilai > hak: kelebihan = porsi SELF. Nilai < hak: porsi SELF nol, kekurangan dicatat baris utang ⚡ yang sudah ada.
  nominalTetapPlan(h, price) {
    const api = typeof DanaTitipanPortfolioAPI !== 'undefined' ? DanaTitipanPortfolioAPI : null;
    if (!h || !api) return { ok: false, reason: 'Fitur Dana Titipan belum dimuat.' };
    const base = h.nominalTetap ? h.nominalTetap.owners : Investment.getOwners(h).filter((o) => !o.isSelf);
    if (!base || !base.length) return { ok: false, reason: 'Holding ini tidak punya pemilik titipan.' };
    const value = Math.round((Number(h.unit) || 0) * (Number(price != null ? price : h.currentPrice) || 0));
    if (!(value > 0)) return { ok: false, reason: 'Nilai harus lebih dari 0.' };
    const proj = api.build();
    const rows = [];
    for (const b of base) {
      const o = proj.owners.find((x) => String(x.ownerId) === String(b.ownerId));
      if (!o || o.principalAmount == null) return { ok: false, reason: 'Isi dulu dana pokok titipan ' + b.ownerName + '.' };
      const here = o.holdings.filter((x) => !x.linkedAssetId && String(x.holdingId) === String(h.id)).reduce((s, x) => s + x.allocatedPrincipal, 0);
      const nominal = Math.max(0, Math.round((o.estimatedUnallocated || 0) - (o.overAllocatedAmount || 0) + here));
      rows.push({ ownerId: b.ownerId, ownerName: b.ownerName, nominal });
    }
    const total = rows.reduce((s, r) => s + r.nominal, 0);
    let used = 0;
    rows.forEach((r, i) => {
      r.bagian = total <= value ? r.nominal : (i === rows.length - 1 ? value - used : Math.round((value * r.nominal) / total));
      used += r.bagian;
      r.kurang = r.nominal - r.bagian;
      r.catat = r.kurang < TitipanSync.AMBANG ? 0 : r.kurang; // S3622: selisih receh tidak jadi catatan
    });
    return { ok: true, value, total, saya: Math.max(0, value - total), kurang: Math.max(0, total - value), rows };
  },

  AMBANG: 1000,

  // nominalTetapAktif(ownerId) — pemilik ini sedang dijaga mode Nominal tetap?
  nominalTetapAktif(ownerId) {
    return typeof D !== 'undefined' && !!D && Array.isArray(D.investments)
      && D.investments.some((h) => h && h.nominalTetap && h.nominalTetap.owners.some((o) => String(o.ownerId) === String(ownerId)));
  },

  // nominalTetapEffect(h, price) — S3622, baca-saja: utang lama yang berubah dan efek ke Kekayaan Bersih.
  nominalTetapEffect(h, price) {
    const plan = TitipanSync.nominalTetapPlan(h, price);
    if (!plan.ok || typeof Debt === 'undefined' || typeof Debt.sisaDebtRows !== 'function') return { ok: false };
    const before = typeof MultiOwnerEngine !== 'undefined' ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingValue(h)) : 0;
    let kb = plan.saya - before;
    const changes = [];
    plan.rows.forEach((r) => {
      const lama = Debt.sisaDebtRows(r.ownerId).filter((d) => !d.lunas).reduce((s, d) => s + (Number(d.nilai) || 0), 0);
      kb += lama - r.catat;
      if (lama > 0 && Math.round(lama) !== r.catat) changes.push({ name: r.ownerName, from: Math.round(lama), to: r.catat });
    });
    return { ok: true, plan, changes, kb: Math.round(kb) };
  },

  // _applyNominalTetap(h) — tulis modal = nilai dan porsi sesuai rencana; true bila ada yang berubah.
  _applyNominalTetap(h) {
    const plan = TitipanSync.nominalTetapPlan(h);
    if (!plan.ok) return false;
    // porsi 0 ditolak MultiOwnerEngine; porsi sangat kecil menjaga pemilik tetap tercatat (nilai Rp0).
    const owners = plan.rows.map((r) => ({ ownerId: r.ownerId, ownerName: r.ownerName, isSelf: false, porsi: Number(Math.max(0.0000001, (r.bagian / plan.value) * 100).toFixed(10)) }));
    const rest = Number((100 - owners.reduce((s, o) => s + o.porsi, 0)).toFixed(10));
    if (plan.saya > 0 && rest > 0) owners.push({ ownerId: 'SELF', ownerName: 'Milik Sendiri', isSelf: true, porsi: rest });
    else { const big = owners.reduce((a, b) => (b.porsi > a.porsi ? b : a)); big.porsi = Number((big.porsi + rest).toFixed(10)); }
    const same = h.avgPrice === h.currentPrice && JSON.stringify((h.owners || []).map((o) => [o.ownerId, o.porsi])) === JSON.stringify(owners.map((o) => [o.ownerId, o.porsi]));
    if (same) return false;
    Investment._stampTitipanTargets(h);
    h.owners = owners;
    h.avgPrice = h.currentPrice;
    Investment._syncTitipanDebt(h);
    return true;
  },

  // syncNominalTetap() — dipanggil dari gerbang save() lewat TitipanSync.reconcileSelisih(); tidak memanggil save().
  syncNominalTetap() {
    if (typeof D === 'undefined' || !D || !Array.isArray(D.investments)) return 0;
    return D.investments.filter((h) => h && h.nominalTetap).reduce((n, h) => n + (TitipanSync._applyNominalTetap(h) ? 1 : 0), 0);
  },

  // nominalTetapCheck(h) — syarat menyalakan; {ok, reason, plan}.
  nominalTetapCheck(h, price) {
    const no = (reason) => ({ ok: false, reason });
    if (!h) return no('Holding tidak ditemukan.');
    const others = Investment.getOwners(h).filter((o) => !o.isSelf);
    if (!Array.isArray(h.owners) || !others.length) return no('Atur dulu pemilik titipan lewat Atur Porsi.');
    if (others.some((o) => Investment.getOwnerSettlement(h, o.ownerId) === 'milik')) return no('Ada pemilik berstatus "Milik Sendiri Pemilik Ini".');
    for (const o of others) {
      const clash = D.investments.find((x) => x !== h && x.nominalTetap && x.nominalTetap.owners.some((b) => String(b.ownerId) === String(o.ownerId)));
      if (clash) return no(o.ownerName + ' sudah memakai Nominal tetap di ' + clash.name + '.');
      if (typeof Debt === 'undefined' || typeof Debt.sisaDebtRows !== 'function') return no('Buku Utang belum dimuat.');
      const rows = Debt.sisaDebtRows(o.ownerId);
      // S3623: baris sisa mode ini (belum diubah sejak dimatikan) dipakai lagi otomatis.
      const autos = rows.filter((d) => d.selisihTitipan === true || TitipanSync._sisaUtuh(d)).length;
      if (autos > 1) return no('Ada lebih dari satu utang ⚡ untuk ' + o.ownerName + '.');
      // utang manual bisa jadi kekurangan yang sama -> pengguna harus memutuskan dulu, supaya tidak dobel.
      if (rows.length && !autos) return no('Ada utang manual ' + o.ownerName + ' di Buku Utang. Aktifkan ⚡ pada baris itu atau hapus dulu.');
    }
    const plan = TitipanSync.nominalTetapPlan(h, price);
    return plan.ok ? { ok: true, reason: '', plan } : no(plan.reason);
  },

  _sisaUtuh(d) {
    return !!d.nominalTetapSisa && d.nominalTetapSisa.nilai === d.nilai;
  },

  // setNominalTetap(id, on) — matikan = porsi, harga rata-rata, dan kunci semula dipulihkan; baris utang buatan mode dihapus.
  setNominalTetap(id, on) {
    const h = Investment.getHolding(id);
    if (!h) throw new Error('Holding tidak ditemukan');
    if (!!on === !!h.nominalTetap) return h;
    if (on) {
      const chk = TitipanSync.nominalTetapCheck(h);
      if (!chk.ok) throw new Error(chk.reason);
      Investment._stampTitipanTargets(h);
      const owners = Investment.getOwners(h);
      h.nominalTetap = {
        sejak: todayStr(), avgPrice0: h.avgPrice, owners0: owners.map((o) => ({ ...o })),
        ownerLock0: h.ownerLock ? { ...h.ownerLock } : null,
        owners: owners.filter((o) => !o.isSelf).map((o) => ({ ownerId: o.ownerId, ownerName: o.ownerName })), rowIds: [],
      };
      delete h.ownerLock;
      TitipanSync._applyNominalTetap(h);
      h.nominalTetap.owners.forEach((o) => {
        const sisa = Debt.sisaDebtRows(o.ownerId).find((d) => TitipanSync._sisaUtuh(d));
        if (sisa) {
          if (sisa.nominalTetapSisa.buatan) h.nominalTetap.rowIds.push(sisa.id);
          BillDebtPiutangCanonicalWriter.updateById('debts', sisa.id, (r) => { r.selisihTitipan = true; delete r.nominalTetapSisa; });
          return;
        }
        if (Debt.sisaDebtRows(o.ownerId).some((d) => d.selisihTitipan === true)) return;
        const rowId = uid();
        BillDebtPiutangCanonicalWriter.add('debts', { id: rowId, name: o.ownerName, jenis: 'lainnya', nilai: 0, bunga: 0, cicilanBulanan: 0, tanggal: todayStr(), jatuhTempo: '', catatan: 'Kekurangan nominal tetap: ' + h.name, assetId: '', lunas: true, selisihAutoLunas: true, selisihTitipan: true, autoTitipanOwnerId: o.ownerId });
        h.nominalTetap.rowIds.push(rowId);
      });
    } else {
      const cfg = h.nominalTetap;
      Investment._stampTitipanTargets(h);
      delete h.nominalTetap;
      h.avgPrice = cfg.avgPrice0;
      h.owners = cfg.owners0;
      if (cfg.ownerLock0) h.ownerLock = cfg.ownerLock0;
      Investment._syncTitipanDebt(h);
      // S3622: kekurangan yang masih ada tetap tercatat sebagai utang manual; hanya baris buatan yang kosong dibuang.
      const milik = cfg.owners.map((o) => String(o.ownerId));
      D.debts.filter((d) => d.selisihTitipan === true && milik.indexOf(String(d.autoTitipanOwnerId)) !== -1 && !d.lunas && Number(d.nilai) > 0)
        .forEach((d) => BillDebtPiutangCanonicalWriter.updateById('debts', d.id, (r) => {
          r.nominalTetapSisa = { nilai: r.nilai, buatan: cfg.rowIds.indexOf(r.id) !== -1 };
          r.selisihTitipan = false; r.selisihAutoLunas = false;
        }));
      BillDebtPiutangCanonicalWriter.removeByPredicate('debts', (d) => d.selisihTitipan === true && cfg.rowIds.indexOf(d.id) !== -1);
    }
    if (typeof DanaTitipanPortfolioAPI !== 'undefined') Investment.getOwners(h).filter((o) => !o.isSelf).forEach((o) => DanaTitipanPortfolioAPI.syncSelisihDebt(o.ownerId));
    if (typeof save === 'function') save();
    return h;
  },
};

if (typeof module !== 'undefined' && module.exports) module.exports = TitipanSync;
if (typeof window !== 'undefined') window.TitipanSync = TitipanSync;
