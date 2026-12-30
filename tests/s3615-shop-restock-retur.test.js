'use strict';
// S3615: barang yang diretur tidak dihitung sebagai laju jual untuk saran restock.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function sold(returns) {
  const D = { cobek: [{ id: 's1', date: new Date().toISOString(), items: [{ productId: 'p1', qty: 20 }, { productId: 'p1', qty: 10 }] }], shopReturns: returns };
  return loadSource(['modules/shop/cobek-pricing.js'], { D }, ['StockRekoWidget']).StockRekoWidget.soldQty('p1', 30);
}
const ret = (qty, status = 'POSTED') => ({ saleId: 's1', status, items: [{ productId: 'p1', qty }] });

test('S3615: retur penuh -> laju jual nol', () => assert.equal(sold([ret(30)]), 0));
test('S3615: dua retur sebagian dipotong sekali masing-masing', () => assert.equal(sold([ret(5), ret(7)]), 18));
test('S3615: retur belum POSTED tidak dipotong', () => assert.equal(sold([ret(30, 'DRAFT')]), 30));
test('S3615: data lama tanpa shopReturns tetap sama', () => assert.equal(sold(undefined), 30));
