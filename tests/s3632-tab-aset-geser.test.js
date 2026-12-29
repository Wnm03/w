'use strict';
// S3632: tab Aset dipaksa satu baris, jadi overflow-x tidak boleh visible (tab terpotong, tak bisa digeser).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'app.css'), 'utf8');
const bad = (s) => (s.match(/[^{}]*\{[^{}]*\}/g) || [])
  .filter((r) => /#page-aset[^{]*\.cn-tabs[^{]*\{/.test(r) && /overflow-x:visible/.test(r));

test('tab Aset tidak memakai overflow-x:visible', () => {
  assert.deepEqual(bad(css), []);
  assert.equal(bad('#page-aset>.cn-tabs{overflow-x:visible}').length, 1); // kontrol negatif
});

test('aturan tema tile/oled/ringan tidak tertelan komentar', () => {
  const has = (s) => s.includes('font-variant-emoji:text');
  assert.ok(has(css));
  assert.equal(has('a{color:red}'), false); // kontrol negatif
});
