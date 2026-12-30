'use strict';
// S3614: setelah satu penerimaan dibatalkan, terima ulang tetap mencatat biayanya.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

test('S3614: kunci biaya PO memuat revisi sehingga tidak bentrok dengan penerimaan yang masih ada', () => {
  let n = 0;
  const D = { accounts: [{ id: 'a1', name: 'Kas' }], products: [{ id: 'p1', name: 'A', stock: 0, hargaBeli: 1000 }], transactions: [], purchaseOrders: [], shopInventoryLedger: [], lastAccByCategory: {} };
  const c = loadSource(['modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js', 'modules/finance/finance-tx-sot.js', 'modules/shop/business-flow-presenter-inventory.js', 'modules/finance/tx-list-cashflow.js'],
    { D, save: () => true, toast() {}, todayStr: () => '2026-12-30', uid: () => 'id' + (++n), document: { getElementById: () => null } },
    ['BusinessFlowPresenterInventoryMixin', 'shopRevertPoReceipt']);
  const B = Object.assign(c.BusinessFlowPresenterInventoryMixin, { renderMovement() {}, eligiblePurchaseAccounts: () => D.accounts, defaultPurchaseAccountId: () => 'a1' });
  const po = B.createPurchaseOrder({ productId: 'p1', qty: 10 }).purchase;
  assert.equal(B.receivePurchaseOrder(po.id, 5, 'a1').ok, true);
  assert.equal(B.receivePurchaseOrder(po.id, 5, 'a1').ok, true);
  const first = D.transactions.find((t) => t.shopPurchaseReceiptKey.endsWith(':5'));
  c.shopRevertPoReceipt(first);
  D.products[0].stock -= 5;
  D.transactions = D.transactions.filter((t) => t !== first);
  assert.equal(B.receivePurchaseOrder(po.id, 5, 'a1').ok, true);
  assert.equal(D.transactions.length, 2);
});
