'use strict';
/** S3616 — utang titipan manual bisa ditandai mengikuti sisa hak pemilik; dibuka lagi setelah lunas otomatis. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const sameId = (a, b) => String(a) === String(b);
function setup(tx) {
  const D = {
    debts: [{ id: 1, name: 'Pinjam', nilai: 559848, lunas: false, autoTitipanOwnerId: 'R', catatan: '' }],
    titipanCommitments: [{ ownerId: 'R', ownerName: 'renov', principalAmount: 11000000 }],
    transactions: tx, assets: [], accounts: [], investments: [], piutang: [], bills: [],
  };
  const W = { ensure() {}, updateById: (k, id, fn) => fn(D[k].find((r) => sameId(r.id, id))) };
  const c = loadSource(['modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/piutang-utang.js'], {
    D, sameId, BillDebtPiutangCanonicalWriter: W, askConfirm: async () => true, save: () => true, toast() {},
    fmt: String, fmtFull: String, escapeHtml: String, todayStr: () => '2026-12-31', uid: () => 'u',
    document: { getElementById: () => null },
  }, ['Debt', 'DanaTitipanPortfolioAPI']);
  return { D, c };
}
const expense = (amount) => ({ id: 't', type: 'expense', amount, titipanLinkId: 'R' });

test('menandai utang: nilai mengikuti sisa, ikut turun saat pengeluaran bertambah', async () => {
  const { D, c } = setup([expense(10885152)]);
  c.Debt.renderList = () => {};
  assert.equal(await c.Debt.toggleSelisih(1), true);
  assert.equal(D.debts[0].nilai, 114848);
  D.transactions.push(expense(100000));
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].nilai, 14848);
});

test('lunas otomatis dibuka lagi bila pengeluaran dihapus', async () => {
  const { D, c } = setup([expense(10000000)]);
  c.Debt.renderList = () => {};
  await c.Debt.toggleSelisih(1);
  D.transactions.push(expense(2000000));
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].lunas, true);
  D.transactions.pop();
  c.DanaTitipanPortfolioAPI.syncSelisihDebt('R');
  assert.equal(D.debts[0].lunas, false);
  assert.equal(D.debts[0].nilai, 1000000);
});

test('baris otomatis dari transaksi tidak bisa ditandai', () => {
  const { c } = setup([]);
  assert.equal(c.Debt.canSelisih({ autoTitipanOwnerId: 'R', autoTxId: 5 }), false);
});
