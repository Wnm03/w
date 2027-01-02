'use strict';
// tests/ride-ui.test.js — cakupan modules/vehicle/ride-ui.js (S525, "Ride
// UI Foundation"). RideUI menyatukan RideActivityMetrics (S522) +
// RideGpsRecorder (S523) + RideStorage (S524) — dites via loadSource
// dengan KETIGA file itu dimuat bareng (bukan mock), plus fake
// navigator.geolocation (pola sama tests/ride-gps-recorder.test.js) &
// fake indexedDB (pola sama tests/ride-storage.test.js), supaya integrasi
// antar 3 modul itu benar2 teruji, bukan cuma RideUI sendirian.

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const { createFakeIndexedDB, FakeIDBKeyRange } = require('./helpers/fakeIndexedDB');

// --- fake Geolocation provider (identik pola tests/ride-gps-recorder.test.js) ---
function createFakeGeolocation() {
  let nextId = 1;
  const calls = [];
  const clearedIds = new Set();
  return {
    calls,
    clearedIds,
    watchPosition(success, error, options) {
      const id = nextId++;
      calls.push({ id, success, error, options });
      return id;
    },
    clearWatch(id) {
      clearedIds.add(id);
    },
    unavailable: false,
  };
}

function makePosition(overrides) {
  const coords = {
    latitude: -6.175392,
    longitude: 106.827153,
    accuracy: 5,
    altitude: 10,
    speed: 2.5,
    ...(overrides && overrides.coords),
  };
  return {
    coords,
    timestamp: (overrides && overrides.timestamp) !== undefined ? overrides.timestamp : 1000,
  };
}

const KNOWN_IDS = new Set([
  'rideStatusText', 'rideStartBtn', 'ridePauseBtn', 'rideResumeBtn', 'rideStopBtn',
  'rideDiscardBtn', 'rideDistanceText', 'rideDurationText', 'rideAvgSpeedText',
  'rideMaxSpeedText', 'rideErrorText',
]);

function makeDocument() {
  const elements = new Map();
  function el(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        textContent: '',
        _hidden: false,
        classList: {
          toggle(cls, force) {
            if (cls !== 'u-dnone') return;
            el(id)._hidden = force === undefined ? !el(id)._hidden : force;
          },
          contains(cls) {
            return cls === 'u-dnone' && el(id)._hidden;
          },
        },
      });
    }
    return elements.get(id);
  }
  return {
    elements,
    getElementById: (id) => ((elements.has(id) || KNOWN_IDS.has(id)) ? el(id) : null),
  };
}

function load(opts) {
  const fakeGeo = (opts && opts.geo) || createFakeGeolocation();
  const idb = (opts && opts.idb) || createFakeIndexedDB();
  const D = (opts && opts.D) || { vehicles: [] };
  const toasts = [];
  const doc = (opts && opts.document) || makeDocument();

  const ctx = loadSource(
    [
      'modules/vehicle/ride-activity-metrics.js',
      'modules/vehicle/ride-gps-recorder.js',
      'modules/vehicle/ride-storage.js',
      'modules/vehicle/ride-ui.js',
    ],
    {
      navigator: opts && opts.noGeo ? {} : { geolocation: fakeGeo },
      indexedDB: idb,
      IDBKeyRange: FakeIDBKeyRange,
      D,
      document: doc,
      toast: (msg) => toasts.push(msg),
      window: {},
    },
    ['RideActivityMetrics', 'RideGpsRecorder', 'RideStorage', 'RideUI'],
  );
  // deterministic clock
  let clock = (opts && opts.startClock) || 1_000_000;
  ctx.RideUI._nowFn = () => clock;
  const advanceClock = (ms) => { clock += ms; };

  return { ctx, RideUI: ctx.RideUI, RideStorage: ctx.RideStorage, fakeGeo, idb, D, toasts, doc, advanceClock };
}

function vehicle(overrides) {
  return { id: 'veh_1', name: 'Motor Harian', emoji: '🏍️', ...overrides };
}

// --- start() -----------------------------------------------------------

const flush = () => new Promise((r) => setTimeout(r, 20));
function setup() {
  const geo = createFakeGeolocation();
  let now = 1000;
  const r = load({ geo, D: { vehicles: [{ id: 'veh_1', name: 'Vario' }] } });
  r.ctx.RideUI._nowFn = () => now;
  const move = (lat, extra) => geo.calls[geo.calls.length - 1].success(makePosition({ timestamp: now, coords: { latitude: lat, ...extra } }));
  return { ...r, geo, move, tick: (ms) => { now += ms; } };
}

test('jarak & durasi langsung tampil saat merekam; goyangan dan titik tak akurat diabaikan', () => {
  const t = setup();
  t.ctx.RideUI.start('veh_1');
  assert.equal(t.geo.calls[0].options.enableHighAccuracy, true);
  t.move(-6.1700); t.tick(60000); t.move(-6.1710);        // ~111 m
  t.move(-6.17101); t.move(-6.1800, { accuracy: 500 });   // goyangan ~1 m, titik buruk
  t.ctx.RideUI.render();
  assert.equal(t.doc.getElementById('rideDistanceText').textContent, '0.11 km');
  assert.equal(t.doc.getElementById('rideDurationText').textContent, '1 mnt 0 dtk');
  t.ctx.RideUI.stop();
});

test('jarak dan waktu selama jeda tidak dihitung; kendaraan & ringkasan tersimpan', async () => {
  const t = setup();
  t.ctx.RideUI.start('veh_1');
  t.move(-6.1700); t.tick(10000); t.move(-6.1710);
  t.ctx.RideUI.pause(); t.tick(600000); t.ctx.RideUI.resume();
  t.move(-6.2000); t.tick(10000); t.move(-6.2010);
  const { summary } = t.ctx.RideUI.stop();
  assert.ok(Math.abs(summary.distanceKm - 0.222) < 0.01, String(summary.distanceKm));
  assert.equal(summary.durationSec, 20);
  await flush();
  const [ride] = await t.ctx.RideStorage.listRides();
  assert.equal(ride.vehicleId, 'veh_1');
  assert.equal(ride.summary.durationSec, 20);
});
