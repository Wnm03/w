'use strict';
// S3602: pencarian kategori anggaran di-cache selama satu render; tanpa render scope tetap dihitung tiap panggilan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'budget.js'), 'utf8');
function load(scoped) {
  const a = src.indexOf('\ngetCatInfoById(catId){');
  const b = src.indexOf('\nmatchesTx(budget, t){', a);
  assert.ok(a >= 0 && b > a);
  let lookups = 0; const cache = new Map();
  const ctx = { FinanceCategorySOT: { findById: (t, id) => { lookups++; return id === 'c1' ? { name: 'Makan' } : null; }, list: () => [], findSub: () => null } };
  if (scoped) ctx.kwScopeMemo = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
  vm.createContext(ctx);
  vm.runInContext('var Budget={' + src.slice(a, b) + '};', ctx);
  return { Budget: ctx.Budget, lookups: () => lookups };
}

test('di dalam render: taksonomi dicari sekali per id, hasil berupa salinan', () => {
  const h = load(true);
  const x = h.Budget.getCatInfoById('c1'); x.catName = 'diubah';
  assert.strictEqual(h.Budget.getCatInfoById('c1').catName, 'Makan');
  assert.strictEqual(h.lookups(), 1);
  assert.strictEqual(h.Budget.getCatInfoById('tidak-ada'), null);
});

test('tanpa render scope: perilaku lama', () => {
  const h = load(false);
  h.Budget.getCatInfoById('c1'); h.Budget.getCatInfoById('c1');
  assert.strictEqual(h.lookups(), 2);
});
