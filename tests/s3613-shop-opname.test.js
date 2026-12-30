'use strict';
// S3613: stok opname lewat UI ShopOpname — atomik, rollback saat simpan gagal, selisih ledger read-only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function env() {
  const D = { products: [{ id: 'p1', name: 'A', stock: 10 }, { id: 'p2', name: 'B', stock: 4 }], shopInventoryLedger: [], transactions: [] };
  const st = { saveOk: true, inputs: [], toasts: [] };
  const doc = { getElementById: () => null, querySelectorAll: () => st.inputs.map(([pid, v]) => ({ value: v, getAttribute: () => pid })) };
  const c = loadSource(['modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js', 'modules/shop/shop-sot-governance.js', 'modules/shop/shop-opname.js'],
    { D, document: doc, save: () => st.saveOk, toast: (m) => st.toasts.push(m), askConfirm: async () => true }, ['ShopOpname', 'ProductRepository']);
  return { D, c, st };
}

test('S3613: setujui opname menyesuaikan stok lewat ledger', async () => {
  const e = env(); e.st.inputs = [['p1', '7'], ['p2', '4']];
  const r = await e.c.ShopOpname.approve();
  assert.equal(r.ok, true);
  assert.equal(e.D.products[0].stock, 7);
  assert.equal(e.D.products[1].stock, 4);
  assert.equal(e.D.shopInventoryLedger.length, 1);
  assert.equal(e.D.shopStockOpnames[0].status, 'APPROVED');
});

test('S3613: simpan gagal -> stok, ledger, dan opname kembali seperti semula', async () => {
  const e = env(); e.st.inputs = [['p1', '7']]; e.st.saveOk = false;
  const r = await e.c.ShopOpname.approve();
  assert.equal(r.ok, false);
  assert.equal(e.D.products[0].stock, 10);
  assert.equal(e.D.shopInventoryLedger.length, 0);
  assert.equal((e.D.shopStockOpnames || []).length, 0);
});

test('S3613: penjualan di antara simpan hitungan dan setujui tidak terhapus', async () => {
  const e = env(); e.st.inputs = [['p1', '8']];
  e.c.ShopOpname.saveDraft();
  e.c.ProductRepository.mutateStockDelta(e.D.products[0], -3, { source: 'sale' });
  await e.c.ShopOpname.approve();
  assert.equal(e.D.products[0].stock, 5);
});

test('S3613: selisih ledger tidak mengubah stok', () => {
  const e = env();
  e.c.ProductRepository.mutateStockDelta(e.D.products[0], -2, { source: 'sale' });
  e.D.products[0].stock = 12;
  const g = e.c.ShopOpname.ledgerGaps();
  assert.equal(g.length, 1);
  assert.equal(g[0].diff, 4);
  assert.equal(e.D.products[0].stock, 12);
});
