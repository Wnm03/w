'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function run(owners) {
  const els = {};
  ['txAcc', 'txDeductionOwnerWrap', 'txDeductionOwner', 'txDeductionOwnerHint'].forEach((id) => { els[id] = { value: '', innerHTML: '', textContent: '', style: {} }; });
  els.txAcc.value = 'a';
  const ctx = loadSource(
    ['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/finance/akun.js', 'modules/finance/transaksi.js'],
    { D: { accounts: [{ id: 'a', name: 'Cash', owners }] }, document: { getElementById: (id) => els[id] || null }, sameId: (x, y) => String(x) === String(y), escapeHtml: (s) => String(s) },
    ['updateTxDeductionOwnerVisibility'],
  );
  ctx.updateTxDeductionOwnerVisibility();
  return els;
}
const SELF = { ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri', isSelf: true };

test('hanya Milik Sendiri: field tersembunyi, opsi tetap ada untuk prefill edit', () => {
  const els = run([SELF]);
  assert.equal(els.txDeductionOwnerWrap.style.display, 'none');
  assert.match(els.txDeductionOwner.innerHTML, /value="SELF"/);
});
test('Milik Sendiri + pemilik lain: field tampil', () => {
  const els = run([{ ...SELF, porsi: 50 }, { ownerId: 'o1', ownerName: 'Budi', porsi: 50 }]);
  assert.equal(els.txDeductionOwnerWrap.style.display, 'block');
});
test('satu pemilik bukan diri sendiri: tetap tampil', () => {
  const els = run([{ ownerId: 'o1', ownerName: 'Budi', porsi: 100 }]);
  assert.equal(els.txDeductionOwnerWrap.style.display, 'block');
});
