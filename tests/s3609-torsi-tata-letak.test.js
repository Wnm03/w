'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');

const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modals.js'), 'utf8');
const html = src.slice(src.indexOf('id=\\"torsiModal\\"'));

test('urutan: daftar part di atas pengaturan dan panel hasil', () => {
  const at = (id) => html.indexOf('id=\\"' + id + '\\"');
  assert.ok(at('trsSearchInput') < at('trsCatList'));
  assert.ok(at('trsCatList') < at('trsSettings'));
  assert.ok(at('trsSettings') < at('trsResult'));
});

test('panel hasil tampil hanya saat ada part terpilih atau input manual', () => {
  const el = { style: {} };
  const T = loadSource(['car-notes.js'], { document: { getElementById: () => el } }, ['Torsi']).Torsi;
  T.selected = null; T.mode = 'catalog'; T.syncResult(); assert.equal(el.style.display, 'none');
  T.mode = 'manual'; T.syncResult(); assert.equal(el.style.display, 'block');
  T.mode = 'catalog'; T.selected = { name: 'a' }; T.syncResult(); assert.equal(el.style.display, 'block');
});
