'use strict';
// S3574: pencocokan nama bersama untuk aksi chat (typo kecil/singkatan ok, ambigu = galat berisi kandidat) + kanonisasi di propose_action.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function makeCtx() {
  const D = {
    accounts: [{ id: 'a1', name: 'Cash' }, { id: 'a2', name: 'BCA Utama' }, { id: 'a3', name: 'BCA Tabungan' }, { id: 'a4', name: 'Bank Jago' }],
    bills: [{ name: 'Listrik PLN' }, { name: 'Internet Indihome' }], piutang: [{ name: 'Budi Santoso' }, { name: 'Budi Hartono' }],
    renovProjects: [{ name: 'Rumah Borobudur' }], vehicles: [{ name: 'Avanza' }], transactions: [], profile: {},
  };
  const ctx = { D, console, fmtFull: String, window: undefined, todayStr: () => '2026-12-20', uid: () => 'u', save: () => true, refreshCurrentPage() {} };
  vm.createContext(ctx);
  vm.runInContext(rd('chat-action-handlers.js') + '\n' + rd('modules/ai/ai-write-proposals.js') + '\nthis.M = chatNameMatches; this.acc = _chatResolveAccountId; this.P = AIWriteProposals;', ctx);
  return ctx;
}
const nm = (r) => Array.from(r, (x) => x.name);
const byName = (x) => x.name;

test('tingkat pencocokan: huruf besar/kecil, tanda baca, potongan, awalan kata', () => {
  const c = makeCtx(); const A = c.D.accounts;
  assert.deepStrictEqual(nm(c.M(A, byName, 'cash')), ['Cash']);
  assert.deepStrictEqual(nm(c.M(A, byName, 'bank-jago')), ['Bank Jago']);
  assert.deepStrictEqual(nm(c.M(A, byName, 'jago')), ['Bank Jago']);
  assert.deepStrictEqual(nm(c.M(A, byName, 'bca uta')), ['BCA Utama']);
  assert.deepStrictEqual(nm(c.M(A, byName, 'bca tab')), ['BCA Tabungan']);
});
test('typo kecil dipetakan; typo terlalu jauh / tak dikenal = kosong', () => {
  const c = makeCtx(); const A = c.D.accounts;
  assert.deepStrictEqual(nm(c.M(A, byName, 'casj')), ['Cash']);
  assert.deepStrictEqual(nm(c.M(c.D.bills, byName, 'lstrik pln')), ['Listrik PLN']);
  assert.strictEqual(c.M(A, byName, 'cahs').length, 0);
  assert.strictEqual(c.M(A, byName, 'mandiri').length, 0);
  assert.strictEqual(c.M(A, byName, '').length, 0);
});
test('ambigu: kandidat disebut dan agen diminta bertanya, tak menebak', () => {
  const c = makeCtx();
  assert.throws(() => c.acc('bca'), /ambigu: BCA Utama, BCA Tabungan — tanyakan ke user/);
  assert.throws(() => c.acc('mandiri'), /tidak dikenali/);
  assert.strictEqual(c.acc('BCA Utama'), 'a2'); assert.strictEqual(c.acc(''), 'a1');
});
test('propose_action: nama dikanonkan ke nama di aplikasi; ambigu & asing ditolak', () => {
  const c = makeCtx();
  let r = c.P.propose({ type: 'pay_tagihan', data: { name: 'listrik' } });
  assert.strictEqual(r.status, 'menunggu_konfirmasi');
  assert.strictEqual(c.P.take()[0].data.name, 'Listrik PLN');
  r = c.P.propose({ type: 'add_transaksi', data: { type: 'expense', amount: 1000, category: 'Makan', accountName: 'jago' } });
  assert.strictEqual(r.status, 'menunggu_konfirmasi'); assert.strictEqual(c.P.take()[0].data.accountName, 'Bank Jago');
  r = c.P.propose({ type: 'pay_piutang', data: { name: 'budi' } });
  assert.match(r.error, /ambigu: Budi Santoso, Budi Hartono/);
  r = c.P.propose({ type: 'add_transaksi', data: { type: 'expense', amount: 1000, category: 'Makan', accountName: 'mandiri' } });
  assert.match(r.error, /akun .*tidak ditemukan/);
  r = c.P.propose({ type: 'add_servis', data: { vehicleName: 'avnza', item: 'Oli', cost: 100000 } });
  assert.strictEqual(r.status, 'menunggu_konfirmasi'); assert.strictEqual(c.P.take()[0].data.vehicleName, 'Avanza');
});
