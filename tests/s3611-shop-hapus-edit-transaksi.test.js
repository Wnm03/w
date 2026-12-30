'use strict';
// S3611: hapus/edit transaksi Shop dari halaman Transaksi tidak boleh merusak stok, HPP, laba, kas, atau PO.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadSource } = require('./helpers/loadSource');

function env() {
  let n = 0; const els = {}; const toasts = [];
  const D = { accounts: [{ id: 'a1', name: 'Kas', balance: 0 }], products: [{ id: 'p1', name: 'Cobek 20', stock: 10, hargaBeli: 1000, hargaJual: 5000 }],
    transactions: [], cobek: [], piutang: [], debts: [], bills: [], billsArchive: [], shopReturns: [], shopInventoryLedger: [], preorders: [], purchaseOrders: [], produsen: [],
    categories: { income: [], expense: [] }, lastAccByCategory: {} };
  const doc = { getElementById: (i) => els[i] || null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), addEventListener() {} };
  const g = { D, document: doc, uid: () => 'id' + (++n), todayStr: () => '2026-12-30', save: () => true, toast: (m) => toasts.push(String(m)),
    askConfirm: async () => true, escapeHtml: String, fmt: String, fmtFull: String, fmtFullSigned: String };
  for (const f of ['renderShop', 'renderShopRecent', 'renderProductList', 'renderStockList', 'renderCnTab', 'renderDashboard', 'renderKeuangan', 'renderKekayaanBersih', 'hitungZakatMaal', 'closeModal', 'openModal']) g[f] = () => {};
  const c = loadSource(['modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js', 'modules/finance/finance-tx-sot.js',
    'modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/shop/cobek-etalase.js', 'modules/shop/shop-p0.js', 'modules/shop/shop-p2.js',
    'modules/shop/cobek-tx-cart.js', 'modules/shop/cobek-order.js', 'modules/shop/business-flow-presenter-inventory.js', 'modules/finance/tx-list-cashflow.js'], g,
  ['ShopReturn', 'ShopHPP', 'delTx', 'recordShopSale', 'applyTxShopStockFromTx', 'applyTxShopSaleFromTx', 'FinanceTxSOT', 'BusinessFlowPresenterInventoryMixin', 'shopReturnedSaleForTx']);
  return { D, c, els, toasts };
}
const P = (e) => e.D.products[0];
const kas = (D) => D.transactions.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
function sell(e, qty) {
  const r = e.c.recordShopSale({ items: [{ productId: 'p1', name: 'Cobek 20', qty, harga: 5000, lineTotal: 5000 * qty }], subtotal: 5000 * qty, total: 5000 * qty, profit: 4000 * qty, date: '2026-12-30', accountId: 'a1', txId: 'sale-tx' });
  e.c.FinanceTxSOT.create({ id: 'sale-tx', type: 'income', amount: 5000 * qty, category: 'Bisnis', subcategory: 'Cobek', accountId: 'a1', date: '2026-12-30', cobekLinkId: r.shopId });
  return r.shopId;
}
function buy(e, id, qty, price) {
  const tx = e.c.FinanceTxSOT.create({ id, type: 'expense', amount: qty * price, category: 'Bisnis', subcategory: 'Cobek', accountId: 'a1', date: '2026-12-30' });
  e.els.txAddShopStock = { checked: true }; e.els.txShopStockPanel = { style: {} };
  vm.runInContext(`curShopStockCart=[{productId:'p1',name:'Cobek 20',qty:${qty},hargaBeli:${price},hargaJual:5000}]`, e.c);
  e.c.applyTxShopStockFromTx(id, '', tx);
}

test('S3611: pemasukan penjualan beretur tidak bisa dihapus dari Transaksi', async () => {
  const e = env(); const id = sell(e, 10); e.c.ShopReturn.post(id, { qtyByProduct: { p1: 3 } });
  await e.c.delTx('sale-tx');
  assert.equal(P(e).stock, 3);
  assert.equal(kas(e.D), 35000);
  assert.equal(e.D.transactions.length, 2);
  assert.ok(e.toasts.some((t) => t.includes('retur')));
});

test('S3611: pengeluaran dana retur tidak bisa dihapus dari Transaksi', async () => {
  const e = env(); const id = sell(e, 10); e.c.ShopReturn.post(id, { qtyByProduct: { p1: 3 } });
  await e.c.delTx(e.D.transactions.find((t) => t.cobekReturnId).id);
  assert.equal(kas(e.D), 35000);
  assert.equal(e.D.transactions.length, 2);
});

test('S3611: penjualan tanpa retur tetap bisa dihapus dari Transaksi', async () => {
  const e = env(); sell(e, 10);
  await e.c.delTx('sale-tx');
  assert.equal(P(e).stock, 10);
  assert.equal(e.D.cobek.length, 0);
});

test('S3611: penjaga edit mengenali penjualan beretur (dipakai _saveTxInner)', () => {
  const e = env(); const id = sell(e, 10);
  const tx = e.D.transactions[0];
  assert.equal(e.c.shopReturnedSaleForTx(tx), null);
  e.c.ShopReturn.post(id, { qtyByProduct: { p1: 3 } });
  assert.equal(e.c.shopReturnedSaleForTx(tx).id, id);
  const src = require('node:fs').readFileSync('modules/finance/transaksi-b.js', 'utf8');
  assert.ok(src.indexOf('shopReturnedSaleForTx(existingTx)') < src.indexOf('validateTxShopSalePaidEdit(existingTx'));
});

test('S3611: hapus pembelian stok mengembalikan HPP rata-rata', async () => {
  const e = env(); buy(e, 'b1', 20, 4000);
  assert.equal(e.c.ShopHPP.unit(P(e)), 3000);
  await e.c.delTx('b1');
  assert.equal(P(e).stock, 10);
  assert.equal(e.c.ShopHPP.unit(P(e)), 1000);
});

test('S3611: hapus pengeluaran PO membuka PO lagi dan bisa diterima ulang', async () => {
  const e = env(); const M = Object.assign({ renderMovement() {} }, e.c.BusinessFlowPresenterInventoryMixin);
  const po = M.createPurchaseOrder({ productId: 'p1', qty: 10, unitCost: 3000 }).purchase;
  M.receivePurchaseOrder(po.id, 4, 'a1');
  M.receivePurchaseOrder(po.id, 6, 'a1');
  await e.c.delTx(e.D.transactions.find((t) => t.stockQty === 6).id);
  let row = e.D.purchaseOrders[0];
  assert.deepEqual([P(e).stock, row.status, row.receivedQty, row.receipts.length], [14, 'PARTIAL', 4, 1]);
  assert.equal(e.c.ShopHPP.unit(P(e)), 1571.43);
  const again = M.receivePurchaseOrder(po.id, 6, 'a1');
  assert.equal(again.ok, true, again.reason);
  row = e.D.purchaseOrders[0];
  assert.deepEqual([P(e).stock, row.status, row.receivedQty], [20, 'RECEIVED', 10]);
  assert.equal(e.c.ShopHPP.unit(P(e)), 2000);
});

test('S3611: simpan ulang penjualan lama dari Transaksi memakai HPP tersimpan', () => {
  const e = env(); sell(e, 5); buy(e, 'b2', 10, 4000);
  delete e.els.txAddShopStock;
  e.els.txAddShopSale = { checked: true }; e.els.txShopSalePanel = { style: {} };
  vm.runInContext(`curTxShopSaleCart=[{productId:'p1',name:'Cobek 20',qty:5,harga:5000,unitCost:1000}]`, e.c);
  e.c.applyTxShopSaleFromTx('sale-tx', '2026-12-30', 'a1', '', e.D.transactions.find((t) => t.id === 'sale-tx'));
  assert.equal(e.D.cobek[0].profit, 20000);
  assert.equal(e.D.cobek[0].totalCogs, 5000);
  const src = require('node:fs').readFileSync('modules/finance/transaksi.js', 'utf8');
  assert.match(src, /unitCost:it\.unitCost!=null\?it\.unitCost/);
});
