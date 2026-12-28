'use strict';
// S3598: menutup dialog custom harus menyinkronkan body.has-open-modal (navigasi bawah).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modal-navigasi.js'), 'utf8');
const ambil = (nama) => { // kurung berimbang: isi fungsi juga punya '}' di kolom 0
  const a = src.indexOf('function ' + nama + '(');
  let d = 0, i = src.indexOf('{', a);
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; }
  return src.slice(a, i + 1);
};

function dunia() {
  const buka = new Set(['confirmModalOverlay']);
  const body = new Set(['has-open-modal']);
  const el = { classList: { remove: (c) => { if (c === 'open') buka.delete('confirmModalOverlay'); } } };
  const document = {
    getElementById: () => el,
    querySelector: () => (buka.size ? el : null),
    body: { classList: { toggle: (c, v) => (v ? body.add(c) : body.delete(c)), contains: (c) => body.has(c) } },
  };
  const fn = new Function('document', '_focusTrapDeactivate', ambil('_syncNavVisibilityForModals') + '\n' + ambil('_resolveDialog') + '\n' + ambil('_cancelDialogQueue') + '\nreturn {_resolveDialog,_cancelDialogQueue};')(document, () => {});
  return { fn, body };
}

test('jawab dialog terakhir melepas has-open-modal', () => {
  const { fn, body } = dunia();
  fn._resolveDialog({ queue: [{ resolve() {} }] }, 'confirmModalOverlay', false);
  assert.strictEqual(body.has('has-open-modal'), false);
});

test('pembatalan paksa dialog melepas has-open-modal', () => {
  const { fn, body } = dunia();
  fn._cancelDialogQueue({ queue: [] }, 'confirmModalOverlay', false);
  assert.strictEqual(body.has('has-open-modal'), false);
});
