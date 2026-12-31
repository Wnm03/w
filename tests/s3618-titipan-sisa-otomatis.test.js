'use strict';
/** S3618 — pengembalian mengurangi sisa; utang otomatis dibuat/dipakai dari kartu; edit manual mematikan otomatis. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const sameId = (a, b) => String(a) === String(b);
function setup(debts) {
  const D = { debts: debts || [], titipanCommitments: [{ ownerId: 'R', ownerName: 'renov', principalAmount: 10000000 }],
    titipanReturns: [], transactions: [{ id: 't', type: 'expense', amount: 6800000, titipanLinkId: 'R' }],
    assets: [], accounts: [], investments: [], piutang: [], bills: [] };
  const W = { ensure() {}, add: (k, r) => D[k].push(r), updateById: (k, id, fn) => fn(D[k].find((r) => sameId(r.id, id))) };
  const c = loadSource(['modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/piutang-utang.js'], {
    D, sameId, BillDebtPiutangCanonicalWriter: W, askConfirm: async () => true, save: () => true, toast() {},
    fmt: String, fmtFull: String, escapeHtml: String, todayStr: () => '2026-12-31', uid: () => 'u', document: { getElementById: () => null },
  }, ['Debt', 'DanaTitipanPortfolioAPI']);
  c.Debt.renderList = () => {};
  return { D, c };
}

test('buat utang dari kartu, pengembalian mengurangi, hapus pengembalian memulihkan', async () => {
  const { D, c } = setup();
  assert.equal(await c.Debt.aturSisaOtomatis('R'), true);
  assert.equal(D.debts.length, 1);
  assert.equal(D.debts[0].nilai, 3200000);
  D.titipanReturns.push({ id: 'x', ownerId: 'R', amount: 1000000 });
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].nilai, 2200000);
  D.titipanReturns.pop();
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].nilai, 3200000);
  assert.equal(D.debts[0].catatan.split('Disinkronkan').length, 2);
});

test('utang manual yang ada dipakai ulang, tidak dobel', async () => {
  const { D, c } = setup([{ id: 1, name: 'x', nilai: 5, lunas: false, autoTitipanOwnerId: 'R', catatan: 'c' }]);
  await c.Debt.aturSisaOtomatis('R');
  assert.equal(D.debts.length, 1);
  assert.equal(D.debts[0].nilai, 3200000);
  await c.Debt.aturSisaOtomatis('R');
  assert.equal(D.debts[0].selisihTitipan, false);
});

test('S3619: pinjaman belum lunas mengurangi sisa; cicilan menaikkannya lagi', async () => {
  const { D, c } = setup();
  await c.Debt.aturSisaOtomatis('R');
  D.debts.push({ id: 'b', nilai: 1000000, lunas: false, autoTitipanOwnerId: 'R', autoTitipanBorrowingId: 'x' });
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].nilai, 2200000);
  D.debts[1].nilai = 600000;
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].nilai, 2600000);
});

test('S3619: hapus pokok menjadikan utang otomatis manual, nominal tetap', () => {
  const D = { titipanCommitments: [{ ownerId: 'R' }], debts: [{ id: 1, nilai: 5, selisihTitipan: true, autoTitipanOwnerId: 'R' }] };
  const c = loadSource(['modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/dana-titipan-commitment-return-api.js'],
    { D, save: () => true }, ['DanaTitipanPortfolioAPI']);
  assert.equal(c.DanaTitipanPortfolioAPI.removeOwnerLinkage('R'), true);
  assert.equal(D.debts[0].selisihTitipan, false);
  assert.equal(D.debts[0].nilai, 5);
});
