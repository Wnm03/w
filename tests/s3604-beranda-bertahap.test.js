'use strict';
// S3604: render PERTAMA Beranda bertahap (hero sinkron, sisanya satu bagian per setTimeout).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'modules/dashboard-hub/dashboard-hub.js'), 'utf8');

function setup({ raf = true } = {}) {
  const log = [], frames = [], timers = [];
  let depth = 0, tab = 'ringkasan';
  const cls = new Set(['active']);
  const page = { dataset: {}, classList: { contains: (c) => cls.has(c) } };
  const rec = (n) => () => log.push(depth > 0 ? n + '@scope' : n);
  const ctx = {
    console,
    document: { getElementById: (id) => (id === 'page-dashboard-hub' ? page : id === 'dashboardHubGrid' ? {} : null) },
    localStorage: { getItem: () => tab, setItem: (k, v) => { tab = v; } },
    setTimeout: (f) => { timers.push(f); },
    kwRenderScope: (f) => { depth++; try { return f(); } finally { depth--; } },
    DashboardInsightDedup: { schedule: rec('dedup') },
  };
  if (raf) ctx.requestAnimationFrame = (f) => { frames.push(f); };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;globalThis.__t={DashboardHub,DashboardHubHero,DashboardHubTickerModern};', ctx);
  const { DashboardHub: hub, DashboardHubHero: hero, DashboardHubTickerModern: ticker } = ctx.__t;
  ctx.FEATURE_REGISTRY = [{}];
  hero.render = rec('hero');
  ticker.render = rec('ticker');
  ctx.DashboardHubOverview = { renderAttention: rec('attention'), renderTiles: rec('tiles') };
  hub.applySectionTab = () => {};
  const tick = () => timers.shift()();
  const frame = () => frames.splice(0).forEach((f) => f());
  const drain = () => { frame(); while (timers.length) tick(); };
  return { hub, log, timers, cls, page, frame, tick, drain };
}
const names = (log) => log.map((x) => x.replace('@scope', ''));

test('S3604 render pertama: hero sinkron, sisanya satu per setTimeout dalam kwRenderScope', () => {
  const s = setup();
  s.hub.render();
  assert.deepStrictEqual(names(s.log), ['hero']);
  assert.strictEqual(s.timers.length, 0, 'belum ada langkah sebelum frame pertama');
  s.frame(); s.tick();
  assert.deepStrictEqual(s.log.slice(1), ['ticker@scope']);
  s.tick(); // ringkasan: perhatian + tile satu langkah (berbagi cache)
  assert.deepStrictEqual(s.log.slice(1), ['ticker@scope', 'attention@scope', 'tiles@scope', 'dedup']);
  assert.strictEqual(s.timers.length, 0);
});

test('S3604 render berikutnya sinkron; render ulang membatalkan antrean', () => {
  const s = setup();
  s.hub.render();
  s.log.length = 0;
  s.hub.render();
  assert.deepStrictEqual(names(s.log), ['hero', 'ticker', 'attention', 'tiles']);
  s.log.length = 0;
  s.drain();
  assert.deepStrictEqual(s.log, []);
});

test('S3604 tanpa requestAnimationFrame tetap sinkron', () => {
  const s = setup({ raf: false });
  s.hub.render();
  assert.deepStrictEqual(names(s.log), ['hero', 'ticker', 'attention', 'tiles']);
});

test('S3604 pindah halaman membatalkan antrean dan membuang cache navigasi', () => {
  const s = setup();
  s.hub.render();
  s.page.dataset.kwNavRenderedVersion = '1';
  s.frame(); s.tick();
  s.cls.delete('active');
  s.drain();
  assert.deepStrictEqual(names(s.log), ['hero', 'ticker']);
  assert.strictEqual(s.page.dataset.kwNavRenderedVersion, undefined);
});

test('S3604 pindah tab: bagian tab lama tidak dirender lagi, kartu bersama tetap', () => {
  const s = setup();
  s.hub.render();
  s.hub.setSectionTab('fitur');
  s.drain();
  assert.deepStrictEqual(names(s.log), ['hero', 'ticker', 'attention', 'dedup']);
});

test('S3604 tab non-ringkasan: satu bagian per setTimeout', () => {
  const s = setup();
  s.hub._currentSectionTab = () => 'fitur';
  s.hub.renderSection = () => s.log.push('section');
  s.hub.render(); s.frame(); s.tick(); s.tick();
  assert.deepStrictEqual(names(s.log), ['hero', 'ticker', 'attention']);
  s.tick();
  assert.deepStrictEqual(names(s.log), ['hero', 'ticker', 'attention', 'section', 'dedup']);
});
