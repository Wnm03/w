'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function make(D = {}) {
  const els = {};
  const el = (id) => (els[id] = els[id] || { value: '', innerHTML: '', textContent: '', style: {}, classList: { toggle() {}, add() {}, remove() {} } });
  const ctx = loadSource(['car-notes.js'], {
    D, save: () => {}, toast: () => {}, escapeHtml: (x) => String(x), askConfirm: async () => true,
    MY_WRENCH: { brand: 'MOLLAR', sku: 'X', minNm: 13.56, maxNm: 108.48 }, TORSI_NM_PER_LBFT: 1.35582,
    document: { getElementById: el },
  }, ['Torsi']);
  ctx.Torsi.scalePositionHtml = (nm) => `[skala ${nm.toFixed(2)}]`;
  return { T: ctx.Torsi, D, el };
}

test('ekstensi: panduan kunci memakai setelan terkoreksi, bukan torsi target', () => {
  const { T, el } = make();
  el('trsExtL').value = '300';
  el('trsExtA').value = '100';
  T.renderWrenchNote(60);
  const html = el('trsWrenchNote').innerHTML;
  assert.match(html, /\[skala 45\.00\]/);
  assert.match(html, /torsi di baut tetap 60 N·m/);
});

test('batas jangkauan', () => {
  const { T } = make();
  const w = T.activeWrench();
  assert.deepEqual([10, 18, 30, 120].map((n) => T.wrenchFit(w, n)), ['bawah', 'tepi', 'pas', 'atas']);
});

test('tambah, saran, dan hapus kunci', async () => {
  const { T, D, el } = make();
  el('trsWrenchName').value = 'Kecil'; el('trsWrenchMin').value = '2'; el('trsWrenchMax').value = '24';
  T.addWrench();
  assert.equal(T.activeWrench().name, 'Kecil');
  T.onWrenchChange({ value: '' });
  T.renderWrenchNote(10);
  assert.match(el('trsWrenchNote').innerHTML, /Lebih cocok: <b>Kecil/);
  D.torsiWrenchId = D.torsiWrenches[0].id;
  await T.delWrench();
  assert.equal(D.torsiWrenches.length, 0);
  assert.equal(T.activeWrench().builtin, true);
});

test('input tidak valid ditolak', () => {
  const { T, D, el } = make();
  el('trsWrenchName').value = 'x'; el('trsWrenchMin').value = '50'; el('trsWrenchMax').value = '10';
  T.addWrench();
  assert.equal(D.torsiWrenches, undefined);
});
