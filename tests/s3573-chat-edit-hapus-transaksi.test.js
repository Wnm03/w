'use strict';
// S3573: aksi chat edit_transaksi / delete_transaksi — hanya transaksi polos, atomik, bisa dibatalkan (ChatActionUndo).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function makeCtx(opts) {
  opts = opts || {};
  const D = { accounts: [{ id: 'a1', name: 'Cash' }, { id: 'a2', name: 'BCA' }], piutang: [], bills: [], profile: {},
    transactions: [
      { id: 't1', type: 'expense', amount: 50000, category: 'Makan', accountId: 'a1', date: '2026-12-10', note: 'bakso' },
      { id: 't2', type: 'expense', amount: 50000, category: 'Makan', accountId: 'a1', date: '2026-12-11', note: 'soto' },
      { id: 't3', type: 'expense', amount: 75000, category: 'Renovasi', accountId: 'a1', date: '2026-12-12', note: 'semen', renovProjectLinkId: 'p1' },
      { id: 't4', type: 'transfer_out', amount: 20000, accountId: 'a1', date: '2026-12-12', transferPairId: 'x' },
    ] };
  const ctx = { D, console, saves: 0, window: undefined,
    fmtFull: (n) => 'Rp' + n, todayStr: () => '2026-12-20', uid: () => 'u1', refreshCurrentPage() {}, toast() {},
    escapeHtml: String, document: { getElementById: () => null },
    save() { ctx.saves++; return opts.saveFails ? false : true; } };
  ctx.FinanceTxSOT = {
    findById: (id) => D.transactions.find((t) => t && t.id === id) || null,
    updateById(id, patch) { const t = ctx.FinanceTxSOT.findById(id); if (opts.updateThrows) { Object.assign(t, patch); throw new Error('FINANCE_CATEGORY_UNRESOLVED'); } Object.assign(t, patch); return t; },
    removeById(id) { const i = D.transactions.findIndex((t) => t.id === id); return i < 0 ? null : D.transactions.splice(i, 1)[0]; },
    replaceSnapshot(rows) { D.transactions.length = 0; rows.forEach((r) => D.transactions.push(r)); },
  };
  vm.createContext(ctx);
  vm.runInContext(rd('chat-action-handlers.js') + '\n' + rd('modules/ai/chat-action-undo.js') + '\nthis.H = CHAT_ACTION_HANDLERS; this.F = CHAT_ACTION_EDIT_FIELDS; this.L = CHAT_ACTION_LABELS; this.U = ChatActionUndo; this.run = chatRunActionUndoable;', ctx);
  return ctx;
}
const J = (x) => JSON.parse(JSON.stringify(x));

test('terdaftar: handler, label, field edit; tipe tampil di prompt', () => {
  const c = makeCtx();
  ['edit_transaksi', 'delete_transaksi'].forEach((t) => { assert.strictEqual(typeof c.H[t], 'function'); assert.ok(c.L[t]); assert.ok(c.F[t].length >= 4); });
  assert.match(rd('ai-chat.js'), /edit_transaksi\|delete_transaksi>/);
});
test('edit: nominal & catatan berubah pada transaksi unik', () => {
  const c = makeCtx();
  const m = c.H.edit_transaksi({ matchNote: 'soto', amount: 45000, note: 'soto babat' });
  assert.match(m, /diubah/); const t = c.D.transactions.find((x) => x.id === 't2');
  assert.strictEqual(t.amount, 45000); assert.strictEqual(t.note, 'soto babat'); assert.strictEqual(c.saves, 1);
});
test('edit: akun dipetakan lewat nama; akun asing ditolak tanpa mengubah data', () => {
  const c = makeCtx();
  c.H.edit_transaksi({ matchNote: 'bakso', accountName: 'BCA' });
  assert.strictEqual(c.D.transactions[0].accountId, 'a2');
  const before = JSON.stringify(c.D.transactions);
  assert.throws(() => c.H.edit_transaksi({ matchNote: 'soto', accountName: 'Mandiri' }), /tidak dikenali/);
  assert.strictEqual(JSON.stringify(c.D.transactions), before);
});
test('ambigu: dua transaksi cocok -> galat menyebut kandidat, tak ada yang berubah', () => {
  const c = makeCtx(); const before = JSON.stringify(c.D.transactions);
  assert.throws(() => c.H.delete_transaksi({ matchAmount: 50000 }), /2 transaksi cocok/);
  assert.strictEqual(JSON.stringify(c.D.transactions), before);
});
test('bertaut (renovasi) & transfer ditolak; tanpa kriteria ditolak', () => {
  const c = makeCtx();
  assert.throws(() => c.H.delete_transaksi({ matchNote: 'semen' }), /bertaut/);
  assert.throws(() => c.H.edit_transaksi({ matchAmount: 20000, amount: 1 }), /tidak ditemukan/);
  assert.throws(() => c.H.delete_transaksi({}), /Sebutkan transaksi/);
  assert.strictEqual(c.D.transactions.length, 4);
});
test('hapus: berhasil; gagal simpan -> data kembali', () => {
  const c = makeCtx();
  assert.match(c.H.delete_transaksi({ matchDate: '2026-12-10' }), /dihapus/);
  assert.strictEqual(c.D.transactions.length, 3);
  const f = makeCtx({ saveFails: true });
  assert.throws(() => f.H.delete_transaksi({ matchDate: '2026-12-10' }), /Gagal menyimpan/);
  assert.strictEqual(f.D.transactions.length, 4);
});
test('edit: galat kanonikalisasi (kategori tak dikenal) -> snapshot dipulihkan', () => {
  const c = makeCtx({ updateThrows: true });
  assert.throws(() => c.H.edit_transaksi({ matchNote: 'soto', category: 'Ngawur' }), /CATEGORY_UNRESOLVED/);
  assert.strictEqual(c.D.transactions.find((x) => x.id === 't2').category, 'Makan');
});
test('edit & hapus bisa dibatalkan lewat ChatActionUndo', async () => {
  const c = makeCtx(); const orig = J(c.D.transactions);
  await c.run('e1', 'edit_transaksi', { matchNote: 'soto', amount: 1000 });
  c.U.undo('e1'); assert.deepStrictEqual(J(c.D.transactions), orig);
  await c.run('d1', 'delete_transaksi', { matchDate: '2026-12-10' });
  assert.strictEqual(c.D.transactions.length, 3);
  c.U.undo('d1'); assert.deepStrictEqual(J(c.D.transactions), orig);
});
