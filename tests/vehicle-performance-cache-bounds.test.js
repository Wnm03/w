'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function loadFresh() {
  const file = path.resolve(__dirname, '../modules/vehicle/car-notes-performance.js');
  delete require.cache[file];
  delete global.CarNotesPerformance;
  return require(file);
}

test('CarNotesPerformance cache is bounded and evicts least recently used entries', () => {
  const api = loadFresh();
  for (let i = 0; i < 120; i++) api.memo('test', i, () => i);
  assert.equal(api.snapshot().cacheSize, 120);
  assert.equal(api.snapshot().cacheMaxEntries, 120);
  assert.equal(api.memo('test', 0, () => -1), 0); // refresh key 0
  api.memo('test', 120, () => 120);
  assert.equal(api.snapshot().cacheSize, 120);
  assert.equal(api.snapshot().metrics.cacheEvictions, 1);
  assert.equal(api.memo('test', 0, () => -1), 0); // recently used entry survives
  assert.equal(api.memo('test', 1, () => -1), -1); // least-recently-used entry evicted
});

test('revision bump invalidates cached values', () => {
  const api = loadFresh();
  let calls = 0;
  assert.equal(api.memo('service', 'vehicle-1', () => ++calls), 1);
  assert.equal(api.memo('service', 'vehicle-1', () => ++calls), 1);
  api.bump('service-mutation');
  assert.equal(api.memo('service', 'vehicle-1', () => ++calls), 2);
  assert.equal(calls, 2);
  assert.equal(api.snapshot().cacheSize, 1);
});

test('undefined and throwing computations are not cached', () => {
  const api = loadFresh();
  let calls = 0;
  assert.equal(api.memo('test', 'undefined', () => { calls++; }), undefined);
  assert.equal(api.snapshot().cacheSize, 0);
  assert.equal(api.memo('test', 'undefined', () => { calls++; return 'ready'; }), 'ready');
  assert.throws(() => api.memo('test', 'throws', () => { throw new Error('expected'); }), /expected/);
  assert.equal(api.snapshot().cacheSize, 1);
  assert.equal(calls, 2);
});

test('manual cache clear is safe and reports removed entries', () => {
  const api = loadFresh();
  api.memo('test', 'a', () => ({ value: 1 }));
  assert.equal(api.clearCache('test-cleanup'), 1);
  assert.equal(api.snapshot().cacheSize, 0);
  assert.equal(api.clearCache('already-empty'), 0);
});
