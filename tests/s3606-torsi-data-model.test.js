'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const REC = { id: 'vario-125', displayName: 'Vario', torsi: { matchNames: ['vario 125'], sourceNote: 'x', cats: [{ cat: 'V', icon: '', items: [] }] } };

function make(vehicle) {
  const els = {};
  const saved = [];
  const D = { vehicles: [vehicle], partsStock: [] };
  const ctx = loadSource(['car-notes.js'], {
    D, curVehicleId: vehicle.id, save: () => saved.push(1), escapeHtml: (x) => String(x),
    document: { getElementById: (id) => (els[id] = els[id] || { value: '', innerHTML: '', textContent: '', style: {}, classList: { toggle() {}, add() {}, remove() {} } }) },
    DatabaseAPI: { vehicle: { getAll: () => [REC] } },
    findTorsiDb: (n) => (n.toLowerCase().includes('vario 125') ? REC.torsi : null),
  }, ['Torsi']);
  ctx.Torsi.computeCats();
  return { T: ctx.Torsi, D, saved };
}
const names = (T) => Array.from(T.cats, (c) => c.cat);

test('mobil tanpa data: tidak diberi tabel standar Honda', () => {
  const { T } = make({ id: 'a', name: 'xenia', jenis: 'mobil' });
  assert.deepEqual(names(T), []);
  assert.equal(T.sourceStatus(), 'kosong');
});

test('motor tanpa data: standar umum', () => {
  const { T } = make({ id: 'a', name: 'beat street', jenis: 'motor' });
  assert.equal(T.sourceStatus(), 'standar');
});

test('pilih data model manual: dipakai, ditandai adaptasi, modelId tidak disentuh', () => {
  const { T, D, saved } = make({ id: 'a', name: 'beat street', jenis: 'motor' });
  T.onModelChange({ value: 'vario-125' });
  assert.equal(names(T)[1], 'V');
  assert.equal(T.sourceStatus(), 'adaptasi');
  assert.equal(D.vehicles[0].torsiModelId, 'vario-125');
  assert.equal(D.vehicles[0].modelId, undefined);
  assert.equal(saved.length, 1);
  T.onModelChange({ value: '' });
  assert.equal('torsiModelId' in D.vehicles[0], false);
});

test("nama cocok: dari buku pedoman; 'none' mematikan data model", () => {
  const { T } = make({ id: 'a', name: 'Vario 125', jenis: 'motor' });
  assert.equal(T.sourceStatus(), 'manual');
  T.onModelChange({ value: 'none' });
  assert.equal(T.sourceStatus(), 'standar');
});
