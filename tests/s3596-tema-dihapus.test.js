'use strict';
// Tema Hitam (oled), Graphite, dan Ringan dihapus: pilihan di UI hilang, nilai lama otomatis dipetakan ke Dark.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('index.html & app_production.html tidak menawarkan oled/ringan/graphite', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const h = rd(f);
    for (const t of ['oled', 'ringan', 'graphite']) {
      assert.ok(!new RegExp('data-t="' + t + '"').test(h), f + ' kartu ' + t);
      assert.ok(!new RegExp('<option value="' + t + '"').test(h), f + ' opsi ' + t);
    }
    for (const t of ['dark', 'light', 'auto', 'modern', 'tile']) assert.ok(h.includes('data-t="' + t + '"') || t === 'auto' || h.includes('value="' + t + '"'), f + ' ' + t);
  }
});
test('canonicalizeTheme memetakan tema yang dihapus ke dark', () => {
  const src = rd('modules/shared/format-tema.js');
  const a = src.indexOf('const THEME_ALIASES'), b = src.indexOf('function setTheme');
  const c = vm.createContext({});
  vm.runInContext(src.slice(a, b) + ';this.f=canonicalizeTheme;', c);
  for (const t of ['oled', 'graphite', 'ringan', 'slate', 'ink', 'pro']) assert.strictEqual(c.f(t), 'dark', t);
  for (const t of ['dark', 'light', 'auto', 'modern', 'tile']) assert.strictEqual(c.f(t), t, t);
  assert.strictEqual(c.f('entah'), 'dark');
});

test('S3597 audit 320px: #budgetLimit berfont 16px agar tidak memicu zoom iOS', () => {
  assert.match(rd('modern-ui-layer.css'), /#budgetLimit\{font-size:16px\}/);
});

test('S3597 audit 320px: judul kartu Zakat tanpa tombol tidak membungkus panah ke baris sendiri', () => {
  const css = rd('modern-ui-layer.css');
  assert.match(css, /#pajakTab-zakat \.card-title:not\(:has\(\.card-setting-btn\)\)\{flex-wrap:nowrap\}/);
  assert.match(css, /#pajakTab-zakat \.card-title\{flex-wrap:wrap;row-gap:6px\}/); // aturan S3375 untuk kartu bertombol tetap
});
