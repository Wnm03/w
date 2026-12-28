'use strict';
// tests/torsi-vehicle-selector-render-s4.test.js — cakupan Sesi N+3
// (DESIGN_torsi-vehicle-selector_shop-import-export-2.md, Bagian A.4/A.4.1).
//
// Target: Torsi.renderVehicleSelect() dan Torsi.onVehicleChange() (ganti kendaraan
// in-memory, tabel torsi ikut model terpilih, 0 penulisan ke D).

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeD(overrides = {}) {
  return Object.assign({
    vehicles: [
      { id: 'veh_1', name: 'Vario 125', emoji: '🏍️', jenis: 'motor' },
      { id: 'veh_2', name: 'Brio', emoji: '🚗', jenis: 'mobil' },
    ],
    torsiChecklist: {},
    partsStock: [],
  }, overrides);
}

function makeFakeElement() {
  return { value: '', innerHTML: '', textContent: '', style: {}, classList: { toggle() {}, add() {}, remove() {} } };
}
function makeFakeDocument() {
  const els = {};
  return {
    getElementById(id) {
      if (!els[id]) els[id] = makeFakeElement();
      return els[id];
    },
  };
}

function makeCtx({ D, curVehicleId }) {
  const calls = [];
  const doc = makeFakeDocument();
  return {
    calls,
    doc,
    ctx: loadSource(
      ['modules/vehicle/shop-katalog-dinamis-api.js', 'modules/vehicle/torsi-vehicle-api.js', 'car-notes.js'],
      {
        D,
        curVehicleId,
        document: doc,
        save: () => calls.push('save'),
        escapeHtml: (s) => String(s),
        findTorsiDb: () => null,
        getVehicleKm: () => 0,
        toast: () => {},
      },
      ['Torsi', 'TorsiVehicleAPI'],
    ),
  };
}

test('renderVehicleSelect() — isi <option> dari daftarKendaraan(), default ke kendaraan pertama', () => {
  const D = makeD();
  const { ctx, doc } = makeCtx({ D, curVehicleId: 'veh_1' });
  ctx.Torsi._selectedVehicleId = null;
  ctx.Torsi.renderVehicleSelect();

  assert.equal(ctx.Torsi._selectedVehicleId, 'veh_1');
  const html = doc.getElementById('trsVehicleSelect').innerHTML;
  assert.match(html, /Vario 125/);
  assert.match(html, /Brio/);
});

test('onVehicleChange() — ganti _selectedVehicleId TANPA mengubah curVehicleId global', () => {
  const D = makeD();
  const { ctx } = makeCtx({ D, curVehicleId: 'veh_1' });
  ctx.Torsi._selectedVehicleId = 'veh_1';
  ctx.Torsi.onVehicleChange({ value: 'veh_2' });

  assert.equal(ctx.Torsi._selectedVehicleId, 'veh_2');
  assert.equal(ctx.curVehicleId, 'veh_1', 'curVehicleId global tidak boleh ikut berubah');
});

test('onVehicleChange() — tabel torsi ikut model kendaraan terpilih, tanpa menulis apa pun', () => {
  const D = makeD({ torsiChecklist: { veh_1: { checked: { busi: true }, biaya: { busi: 25000 }, pageMode: 'checklist' } } });
    D.vehicles[1].jenis = 'motor'; // mobil tanpa data sengaja tidak diberi tabel
  const before = JSON.stringify(D);
  const calls = [];
  const ctx = loadSource(
    ['modules/vehicle/shop-katalog-dinamis-api.js', 'modules/vehicle/torsi-vehicle-api.js', 'car-notes.js'],
    {
      D, curVehicleId: 'veh_1', document: makeFakeDocument(), save: () => calls.push('save'),
      escapeHtml: (x) => String(x), getVehicleKm: () => 0, toast: () => {},
      findTorsiDb: (name) => ({ sourceNote: 'sumber ' + name, cats: [{ cat: 'Kat ' + name, icon: '', items: [] }] }),
    },
    ['Torsi'],
  );
  ctx.Torsi.onVehicleChange({ value: 'veh_2' });
  assert.equal(ctx.Torsi.cats[1].cat, 'Kat Brio');
  ctx.Torsi.onVehicleChange({ value: 'veh_1' });
  assert.equal(ctx.Torsi.cats[1].cat, 'Kat Vario 125');
  assert.equal(calls.length, 0);
  assert.equal(JSON.stringify(D), before, 'data checklist lama harus tetap utuh');
});

test('onVehicleChange() — abaikan kalau value kosong (guard)', () => {
  const D = makeD();
  const { ctx } = makeCtx({ D, curVehicleId: 'veh_1' });
  ctx.Torsi._selectedVehicleId = 'veh_1';
  ctx.Torsi.onVehicleChange({ value: '' });
  assert.equal(ctx.Torsi._selectedVehicleId, 'veh_1', 'value kosong tidak boleh mengganti _selectedVehicleId');
});
