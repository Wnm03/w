'use strict';
// S3597 — speedometer/odometer mati: pengingat servis memakai tanggal. Interval KM dikonversi ke bulan lewat KM/bulan
// (manual v.kmPerBulan atau dari riwayat servis). Tanpa mode ini perilaku lama tidak berubah.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const FILES = ['modules/vehicle/servis-checklist.js', 'car-notes.js', 'modules/vehicle/service-input-catalog.js', 'modules/vehicle/service-legacy-maintenance.js',
  'modules/vehicle/servis.js', 'modules/vehicle/sparepart-servis.js', 'modules/vehicle/sparepart-servis-b.js'];
const log = (id, date, km, extra) => Object.assign({ id, vehicleId: 'v1', date, km, item: 'busi', serviceComponentId: 'busi', actionType: 'ganti' }, extra || {});
function setup(vehExtra, logs) {
  const cat = { id: 'cat-x', vehicleId: 'v1', name: 'Busi', serviceComponentId: 'busi', intervalKm: 3000 };
  const D = { vehicles: [Object.assign({ id: 'v1', name: 'Vario 110' }, vehExtra || {})], sparepartCats: [cat], servisLogs: logs, kmLogs: [] };
  const ctx = loadSource(FILES, { D }, ['computeServiceUrgency', 'estimateKmPerMonthForVehicle']);
  return { cat, ctx };
}
// riwayat: 3.000 km dalam 6 bulan (±500 km/bulan) -> interval 3.000 km ≈ 6 bulan
const HIST = [log('a', '2026-01-01', 38000), log('b', '2026-07-01', 41000)];
const urg = (s, now, km) => s.ctx.computeServiceUrgency({ vehicleId: 'v1', cat: s.cat, curKm: km == null ? 41000 : km, kmPerDay: 20, nowISO: now });

test('estimasi KM/bulan: manual diutamakan, kalau tidak dihitung dari riwayat (min. 60 hari)', () => {
  assert.equal(setup({ odometerMati: true, kmPerBulan: 700 }, HIST).ctx.estimateKmPerMonthForVehicle('v1'), 700);
  const e = setup({ odometerMati: true }, HIST).ctx.estimateKmPerMonthForVehicle('v1');
  assert.ok(e > 480 && e < 520, String(e));
  assert.equal(setup({ odometerMati: true }, [log('a', '2026-06-20', 40000), log('b', '2026-07-01', 40300)]).ctx.estimateKmPerMonthForVehicle('v1'), null);
  assert.equal(setup({ odometerMati: true }, [log('a', '2026-07-01', 40000)]).ctx.estimateKmPerMonthForVehicle('v1'), null);
});
test('mode mati: KM macet tak lagi menutupi — lewat 6 bulan tanpa servis → terlewat/jatuh tempo', () => {
  const s = setup({ odometerMati: true }, HIST);
  const u = urg(s, '2027-02-15', 41000); // KM tetap 41.000 (speedometer mati), tapi 7,5 bulan berlalu
  assert.ok(['terlewat', 'jatuh_tempo'].includes(u.status), u.status);
  assert.equal(u.limitingAxis, 'bulan');
  assert.equal(u.intervalKm, null);
});
test('mode mati: baru diservis → aman; menjelang jatuh tempo → mendekati/segera', () => {
  const s = setup({ odometerMati: true }, HIST);
  assert.equal(urg(s, '2026-07-10').status, 'aman');
  assert.ok(['mendekati', 'segera'].includes(urg(s, '2026-12-20').status), urg(s, '2026-12-20').status);
});
test('mode NORMAL (tanpa flag): KM macet tetap dibaca "aman" (perilaku lama tak berubah)', () => {
  const s = setup({}, HIST);
  const u = urg(s, '2027-02-15', 41000);
  assert.equal(u.limitingAxis, 'km'); assert.equal(u.status, 'aman');
});
test('mode mati tanpa riwayat memadai & tanpa kmPerBulan: tidak mengarang → Belum diketahui', () => {
  const s = setup({ odometerMati: true }, [log('a', '2026-07-01', 41000)]);
  assert.equal(urg(s, '2027-02-15').status, 'unknown');
});
test('komponen yang sudah punya interval bulan tidak diubah oleh mode mati', () => {
  const s = setup({ odometerMati: true, kmPerBulan: 100 }, HIST); s.cat.intervalBulan = 12;
  const u = urg(s, '2026-09-01'); assert.equal(u.intervalBulan, 12);
});

test('form kendaraan menampilkan perkiraan KM/bulan; kasir menandai harga 0', () => {
  const fs = require('fs'), path = require('path'), rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(rd('modules/vehicle/vehicle-core.js'), /Perkiraan saat ini: ±/);
  const k = rd('modules/business/kasir.js');
  assert.equal((k.match(/Harga belum diisi/g) || []).length, 2);
  assert.match(rd('modern-ui-layer.css'), /\.kasir-tile-price-empty\{/);
});

test('Zakat: tombol Catat meredup saat kewajiban Rp 0 dan konfirmasi menyebut akun yang didebet', () => {
  const fs = require('fs'), path = require('path'), rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const z = rd('modules/finance/pajak-pbb-zakat.js');
  assert.match(z, /Zakat\._syncCatatBtn\('zpCatatBtn',zakat>0\)/);
  assert.match(z, /Zakat\._syncCatatBtn\('zmCatatBtn'/);
  assert.match(z, /mengurangi saldo akun/);
  assert.ok(z.includes("if(jumlah<=0){toast('⚠️ Belum ada kewajiban zakat untuk dicatat');return;}")); // pencatatan Rp 0 tetap ditolak
  const h = rd('index.html');
  assert.ok(h.includes('id="zpCatatBtn"') && h.includes('id="zmCatatBtn"'));
  assert.match(rd('modern-ui-layer.css'), /#zpCatatBtn\[aria-disabled="true"\]/);
});
