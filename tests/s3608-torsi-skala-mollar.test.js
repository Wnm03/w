'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');

const marks = [13.6, 27.2, 40.7, 54.3, 67.8, 81.4, 95, 108.5].map((label, i) => ({ label, nm: Math.round((i + 1) * 13.5582 * 100) / 100 }));
const T = loadSource(['car-notes.js'], {
  MY_WRENCH: { minNm: 13.56, maxNm: 108.48 }, MY_WRENCH_SCALE: marks, escapeHtml: (x) => String(x),
}, ['Torsi']).Torsi;

test('angka cetak dipakai di instruksi dan gambar', () => {
  const html = T.scalePositionHtml(54.23);
  assert.match(html, /angka <b>54\.3<\/b>/);
  assert.match(html, />108\.5</);
});

test('label di sumber sama dengan unit asli', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/vehicle/sparepart-servis-b.js'), 'utf8');
  assert.ok(src.includes('const printed=[13.6,27.2,40.7,54.3,67.8,81.4,95,108.5];'));
});
