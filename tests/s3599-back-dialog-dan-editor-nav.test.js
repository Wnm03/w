'use strict';
// S3599: (1) Back HP pada dialog custom menjawab "Batal" (antrean tak macet); (2) penutup overlay dinamis menyinkronkan navigasi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const baca = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = baca('modules/shared/modal-navigasi.js');
const blok = src.slice(src.indexOf('const _CUSTOM_DIALOG_CANCEL='), src.indexOf("if(typeof window!=='undefined'", src.indexOf('const _CUSTOM_DIALOG_CANCEL=')));

function dunia(terbuka) {
  const jawab = [];
  const document = { getElementById: (id) => ({ classList: { contains: () => terbuka.includes(id) } }) };
  const nama = ['_pinPromptAnswer', '_promptModalAnswer', '_choiceModalAnswer', '_confirmModalAnswer', '_infoModalAnswer'];
  const fn = new Function('document', ...nama, blok + '\nreturn _cancelTopCustomDialog;')(document, ...nama.map((n) => (v) => jawab.push([n, v])));
  return { fn, jawab };
}

test('tiap dialog custom dijawab batal lewat fungsi jawabnya', () => {
  for (const [id, harap] of [['confirmModalOverlay', ['_confirmModalAnswer', false]], ['choiceModalOverlay', ['_choiceModalAnswer', null]], ['promptModalOverlay', ['_promptModalAnswer', null]], ['pinPromptModalOverlay', ['_pinPromptAnswer', null]], ['infoModalOverlay', ['_infoModalAnswer', undefined]]]) {
    const { fn, jawab } = dunia([id]);
    assert.strictEqual(fn(), true);
    assert.deepStrictEqual(jawab, [harap]);
  }
});

test('tanpa dialog terbuka, Back diteruskan ke penanganan modal biasa', () => {
  const { fn, jawab } = dunia(['bbmModal']);
  assert.strictEqual(fn(), false);
  assert.strictEqual(jawab.length, 0);
});

test('setiap penutup overlay dinamis menyinkronkan navigasi', () => {
  for (const [f, awalan] of [
    ['modules/vehicle/service-history-bulk-identity-editor.js', 'closeBulkHistoryIdentityEditor(){'],
    ['modules/vehicle/service-history-bulk-identity-editor.js', 'closeHistoryJobTypeEditor(){'],
    ['modules/vehicle/servis-checklist.js', 'closeCatalogPicker() {'],
    ['modules/vehicle/servis.js', 'closeServiceChecklistIdentityEditor(){'],
    ['modules/vehicle/servis.js', 'closeHistoryAuditPackage(){'],
    ['modules/vehicle/servis.js', 'openHistorySourceFromAudit(serviceId){'],
    ['modules/vehicle/service-session-sot.js', 'function closeMerge(){'],
  ]) {
    const baris = baca(f).split('\n').find((l) => l.trim().startsWith(awalan));
    assert.ok(baris && baris.includes('_syncNavVisibilityForModals()'), f + ' ' + awalan);
  }
});
