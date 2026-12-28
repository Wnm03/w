'use strict';
// S3600: pembukaan pertama Mobil > BBM menggambar FuelCard + Tren BBM sesudah frame pertama.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'car-notes.js'), 'utf8');
function method(name, next) {
  const a = src.indexOf('\n' + name + '(');
  const b = src.indexOf('\n' + next + '(', a + 1);
  assert.ok(a >= 0 && b > a, name + ' ditemukan di car-notes.js');
  return src.slice(a, b).replace(/\/\/[^\n]*\n?$/g, '');
}
function load({ raf = true } = {}) {
  const box = { firstElementChild: null };
  const calls = []; const frames = []; const timers = [];
  const ctx = {
    calls, box, document: { getElementById: (id) => (id === 'bbmTrendCard' ? box : null) },
    FuelCard: { render: () => calls.push('fuelCard') },
    kwRenderScope: (fn) => { calls.push('scope'); return fn(); },
    setTimeout: (fn) => timers.push(fn),
  };
  if (raf) ctx.requestAnimationFrame = (fn) => frames.push(fn);
  vm.createContext(ctx);
  const body = method('_isFirstPaint', 'renderTrendSoon') + method('renderTrendSoon', 'renderList');
  vm.runInContext('var BBM={' + body + 'renderTrend(l){calls.push("trend:"+l);box.firstElementChild={};}};', ctx);
  const flush = () => { while (frames.length) frames.shift()(); while (timers.length) timers.shift()(); };
  return { ctx, calls, box, flush, frames };
}

test('pembukaan pertama: tidak menggambar sebelum frame pertama, lalu sekali dengan data terbaru', () => {
  const h = load();
  h.ctx.BBM.renderTrendSoon('lama');
  h.ctx.BBM.renderTrendSoon('baru');
  assert.deepStrictEqual(h.calls, []);
  assert.strictEqual(h.frames.length, 1, 'hanya satu antrean');
  h.flush();
  assert.deepStrictEqual(h.calls, ['scope', 'fuelCard', 'trend:baru']);
});

test('render berikutnya (kartu sudah terisi) tetap sinkron', () => {
  const h = load();
  h.box.firstElementChild = {};
  h.ctx.BBM.renderTrendSoon('x');
  assert.deepStrictEqual(h.calls, ['trend:x']);
});

test('tanpa requestAnimationFrame tetap sinkron', () => {
  const h = load({ raf: false });
  h.ctx.BBM.renderTrendSoon('x');
  assert.deepStrictEqual(h.calls, ['trend:x']);
});

test('renderCnTab tidak menggambar FuelCard dua kali saat pembukaan pertama', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'modules', 'shared', 'modules-render-b.js'), 'utf8');
  assert.match(s, /BBM\._isFirstPaint\(\)\)\)FuelCard\.render\(\);/);
});
