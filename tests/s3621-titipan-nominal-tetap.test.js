'use strict';
/** S3621 — Nominal tetap: modal = nilai, porsi saya / kekurangan otomatis, tanpa dobel, bisa dimatikan. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const same = (a, b) => String(a) === String(b);
function setup(opts = {}) {
  let n = 1;
  const owners = opts.owners || [['R', 100, 10000000]];
  const D = { debts: opts.debts || [], transactions: [], titipanReturns: [], assets: [], accounts: [], piutang: [], bills: [], investmentTx: [], ownerRegistry: [],
    titipanCommitments: owners.map(([id, , p]) => ({ ownerId: id, ownerName: id, principalAmount: p })),
    investments: [{ id: 1, name: 'H', type: 'Reksa Dana', unit: 1, avgPrice: 9500000, currentPrice: 10000000, fundSource: 'titipan',
      owners: owners.map(([id, porsi]) => ({ ownerId: id, ownerName: id, porsi, isSelf: false })) }] };
  const W = { ensure() {}, add: (k, r) => D[k].push(r), updateById: (k, id, fn) => { const r = D[k].find((x) => same(x.id, id)); if (r) fn(r); },
    removeByPredicate: (k, p) => { D[k] = D[k].filter((x) => !p(x)); }, replace: (k, v) => { D[k] = v; } };
  const c = loadSource(['modules/shared/multi-owner-engine.js', 'modules/finance/akun.js', 'modules/finance/filter-laporan.js', 'modules/asset/investasi.js',
    'modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/piutang-utang.js', 'modules/finance/titipan-sync.js'],
  { D, sameId: same, BillDebtPiutangCanonicalWriter: W, save: () => true, toast() {}, fmt: String, fmtFull: String, escapeHtml: String, todayStr: () => '2026-12-31', uid: () => 'u' + n++ },
  ['Investment', 'Debt', 'DanaTitipanPortfolioAPI', 'TitipanSync']);
  const set = (v) => { D.investments[0].currentPrice = v; c.TitipanSync.reconcileSelisih(); };
  const saya = () => Math.round(c.Investment.selfOwnedTotalValue());
  const utang = () => c.Debt.totalValue();
  return { D, c, set, saya, utang };
}

test('12jt -> 8jt -> 10jt: porsi saya dan kekurangan, KB = nilai - nominal', () => {
  const { c, D, set, saya, utang } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  for (const [v, s, k] of [[12000000, 2000000, 0], [8000000, 0, 2000000], [10000000, 0, 0], [13000000, 3000000, 0], [8000000, 0, 2000000]]) {
    set(v);
    assert.deepEqual([saya(), utang()], [s, k], String(v));
    assert.equal(D.debts.filter((d) => d.selisihTitipan).length, 1);
  }
});

test('dua pemilik: kekurangan pro-rata, satu baris per pemilik', () => {
  const { c, D, set, saya, utang } = setup({ owners: [['R', 60, 6000000], ['S', 40, 4000000]] });
  c.TitipanSync.setNominalTetap(1, true);
  set(8000000);
  assert.deepEqual(D.debts.filter((d) => d.selisihTitipan).map((d) => d.nilai), [1200000, 800000]);
  set(12000000);
  assert.deepEqual([saya(), utang()], [2000000, 0]);
});

test('dipakai pemilik / dikembalikan / dipinjam SELF tidak dobel', () => {
  const { c, D, set, saya, utang } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  D.titipanReturns.push({ ownerId: 'R', amount: 1000000 });
  set(9000000);
  assert.deepEqual([saya(), utang()], [0, 0]);
  D.transactions.push({ id: 't', type: 'expense', amount: 500000, titipanLinkId: 'R' });
  D.debts.push({ id: 'p', nilai: 500000, lunas: false, autoTxId: 't', autoTitipanOwnerId: 'R' });
  set(8500000);
  assert.deepEqual([saya(), utang()], [0, 500000]);
});

test('nominal berubah dan holding kedua tetap ikut terhitung', () => {
  const { c, D, set, utang } = setup();
  D.investments.push({ id: 2, name: 'H2', type: 'Reksa Dana', unit: 1, avgPrice: 3000000, currentPrice: 3000000, fundSource: 'titipan', owners: [{ ownerId: 'R', ownerName: 'R', porsi: 100, isSelf: false }] });
  c.TitipanSync.setNominalTetap(1, true);
  set(5000000);
  assert.equal(utang(), 2000000);
  D.titipanCommitments[0].principalAmount = 9000000;
  c.TitipanSync.reconcileSelisih();
  assert.equal(utang(), 1000000);
});

test('dimatikan: porsi, harga rata-rata kembali; kekurangan disimpan', () => {
  const { c, D, set, utang } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  set(8000000);
  c.TitipanSync.setNominalTetap(1, false);
  const h = D.investments[0];
  assert.equal(h.avgPrice, 9500000);
  assert.equal(h.owners[0].porsi, 100);
  assert.equal(h.nominalTetap, undefined);
  assert.equal(D.debts.filter((d) => d.selisihTitipan).length, 0);
  assert.equal(utang(), 2000000);
});

test('S3622: dimatikan saat kurang -> utang manual tetap ada', () => {
  const { c, D, set, utang } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  set(8000000);
  c.TitipanSync.setNominalTetap(1, false);
  assert.equal(utang(), 2000000);
  assert.equal(D.debts.filter((d) => !d.linkedInvestmentId).map((d) => String(!!d.selisihTitipan)).join(), "false");
});

test('S3622: selisih di bawah Rp1.000 tidak dicatat; baris terkunci selama aktif', async () => {
  const { c, D, set, utang } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  set(9999500);
  assert.equal(utang(), 0);
  set(9999000);
  assert.equal(utang(), 1000);
  const row = D.debts.find((d) => d.selisihTitipan);
  assert.equal(await c.Debt.toggleSelisih(row.id), false);
  assert.equal(await c.Debt.delete(row.id), false);
  assert.equal(row.selisihTitipan, true);
  assert.equal(D.debts.filter((d) => !d.linkedInvestmentId).length, 1);
});

test('S3622: efek ke Kekayaan Bersih memperhitungkan utang lama', () => {
  const { c, D } = setup({ debts: [{ id: 'm', nilai: 559848, lunas: false, autoTitipanOwnerId: 'R' }] });
  D.investments[0].currentPrice = 10200000;
  const e = c.TitipanSync.nominalTetapEffect(D.investments[0]);
  assert.equal(e.kb, 759848);
  assert.equal(e.changes.map((x) => x.from + ">" + x.to).join(), "559848>0");
});

test('S3623: nyalakan lagi memakai baris sisa tanpa ⚡ manual; baris yang sudah diubah tetap ditolak', () => {
  const { c, D, set, utang } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  set(8000000);
  for (let i = 0; i < 2; i++) {
    c.TitipanSync.setNominalTetap(1, false);
    c.TitipanSync.setNominalTetap(1, true);
    assert.equal(utang(), 2000000);
    assert.equal(D.debts.filter((d) => !d.linkedInvestmentId).length, 1);
  }
  set(10000000);
  assert.equal(utang(), 0);
  set(8000000);
  c.TitipanSync.setNominalTetap(1, false);
  D.debts.find((d) => !d.linkedInvestmentId).nilai = 1500000;
  assert.throws(() => c.TitipanSync.setNominalTetap(1, true), /utang manual/);
});

test('S3623: Beli/Jual ditolak selama aktif', () => {
  const { c, D } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  for (const type of ['beli', 'jual']) assert.throws(() => c.Investment.addTransaction({ investmentId: 1, type, qty: 1, price: 1000000 }), /Nominal tetap/);
  D.investmentTx.push({ id: 'b', investmentId: 1, type: 'beli', qty: 1, price: 1 });
  assert.throws(() => c.Investment.deleteTransaction('b'), /Nominal tetap/);
  assert.equal(D.investments[0].unit, 1);
});

test('ditolak bila ada utang manual atau pokok belum diisi; porsi manual diblokir saat aktif', () => {
  const manual = setup({ debts: [{ id: 'm', nilai: 5, lunas: false, autoTitipanOwnerId: 'R' }] });
  assert.throws(() => manual.c.TitipanSync.setNominalTetap(1, true), /utang manual/);
  const kosong = setup();
  kosong.D.titipanCommitments = [];
  assert.throws(() => kosong.c.TitipanSync.setNominalTetap(1, true), /dana pokok/);
  const { c } = setup();
  c.TitipanSync.setNominalTetap(1, true);
  assert.throws(() => c.Investment.setOwners(1, []), /Nominal tetap/);
});
