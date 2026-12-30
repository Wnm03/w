'use strict';
// S3612: transaksi penerimaan PO tidak boleh diedit; penjaga harus berjalan sebelum mutasi apa pun.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

test('S3612: _saveTxInner menolak edit transaksi ber-shopPurchaseId tanpa mengubah data', async () => {
  const toasts = [];
  const D = { transactions: [{ id: 't1', shopPurchaseId: 'po1', amount: 5000 }] };
  const before = JSON.stringify(D);
  const c = loadSource(['modules/finance/transaksi-b.js'], { D, txEditId: 't1', toast: (m) => toasts.push(m) }, ['_saveTxInner']);
  await c._saveTxInner();
  assert.equal(JSON.stringify(D), before);
  assert.match(toasts[0], /penerimaan PO/);
});
