'use strict';
// S3572b: tombol Batalkan aksi chat AI (modules/ai/chat-action-undo.js) — snapshot koleksi D yang berubah, LIFO, tolak bila data berubah lagi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeCtx(opts) {
  opts = opts || {};
  const ctx = {
    D: { transactions: [], piutang: [], bills: [], profile: { x: 1 } },
    saves: 0, toasts: [], refreshed: 0,
    save() { ctx.saves++; return opts.saveFails ? false : true; },
    refreshCurrentPage() { ctx.refreshed++; },
    toast(m) { ctx.toasts.push(m); },
    escapeHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
    document: { getElementById: () => null },
    console,
  };
  ctx.window = ctx;
  ctx._chatSaveOrRollback = (rb) => { let ok; try { ok = ctx.save(); } catch (e) { rb(); throw e; } if (ok === false) { rb(); throw new Error('Gagal menyimpan'); } };
  ctx.CHAT_ACTION_HANDLERS = {
    add_piutang(d) { ctx.D.piutang.push({ name: d.name, nilai: d.amount }); return 'ok'; },
    add_transaksi(d) { ctx.D.transactions.push({ amount: d.amount }); ctx.D.bills.push({ n: 1 }); return 'ok2'; },
    refresh_referensi() { ctx.D.profile.x = 2; return 'draf'; },
    noop() { return 'tak berubah'; },
    gagal() { ctx.D.piutang.push({ z: 1 }); throw new Error('handler gagal'); },
  };
  vm.createContext(ctx);
  const code = fs.readFileSync(path.join(__dirname, '..', 'modules', 'ai', 'chat-action-undo.js'), 'utf8');
  vm.runInContext(code + '\nthis.ChatActionUndo = ChatActionUndo; this.chatRunActionUndoable = chatRunActionUndoable; this.chatActionUndoButton = chatActionUndoButton; this.undoChatAction = undoChatAction;', ctx);
  return ctx;
}
const J = (x) => JSON.parse(JSON.stringify(x));

test('aksi dijalankan lalu dibatalkan: data kembali persis & tersimpan', async () => {
  const c = makeCtx();
  const msg = await c.chatRunActionUndoable('a1', 'add_piutang', { name: 'Budi', amount: 5000 });
  assert.strictEqual(msg, 'ok'); assert.strictEqual(c.D.piutang.length, 1);
  assert.match(c.chatActionUndoButton('a1'), /data-action="undoChatAction"/);
  const r = c.ChatActionUndo.undo('a1');
  assert.match(r, /dibatalkan/); assert.deepStrictEqual(J(c.D.piutang), []);
  assert.strictEqual(c.saves, 1); assert.strictEqual(c.refreshed, 1);
  assert.strictEqual(c.ChatActionUndo.has('a1'), false);
  assert.strictEqual(c.chatActionUndoButton('a1'), '');
});
test('aksi menyentuh banyak koleksi: semuanya dikembalikan', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('a2', 'add_transaksi', { amount: 1000 });
  c.ChatActionUndo.undo('a2');
  assert.deepStrictEqual(J(c.D.transactions), []); assert.deepStrictEqual(J(c.D.bills), []);
});
test('LIFO: aksi lama tak bisa dibatalkan sebelum yang baru', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('a1', 'add_piutang', { name: 'A', amount: 1 });
  await c.chatRunActionUndoable('a2', 'add_piutang', { name: 'B', amount: 2 });
  assert.throws(() => c.ChatActionUndo.undo('a1'), /lebih baru dulu/);
  assert.strictEqual(c.D.piutang.length, 2);
  c.ChatActionUndo.undo('a2'); c.ChatActionUndo.undo('a1');
  assert.strictEqual(c.D.piutang.length, 0);
});
test('data berubah lagi setelah aksi: batal ditolak, data tak disentuh', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('a1', 'add_piutang', { name: 'A', amount: 1 });
  c.D.piutang.push({ name: 'manual' });
  assert.throws(() => c.ChatActionUndo.undo('a1'), /sudah berubah/);
  assert.strictEqual(c.D.piutang.length, 2); assert.strictEqual(c.saves, 0);
});
test('gagal menyimpan saat batal: dikembalikan ke kondisi sesudah aksi, rekaman tetap ada', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('a1', 'add_piutang', { name: 'A', amount: 1 });
  c.save = () => false;
  assert.throws(() => c.ChatActionUndo.undo('a1'), /Gagal menyimpan/);
  assert.strictEqual(c.D.piutang.length, 1); assert.strictEqual(c.ChatActionUndo.has('a1'), true);
});
test('refresh_referensi, aksi tanpa perubahan, dan handler gagal tidak direkam', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('r', 'refresh_referensi', {});
  await c.chatRunActionUndoable('n', 'noop', {});
  await assert.rejects(() => c.chatRunActionUndoable('g', 'gagal', {}), /handler gagal/);
  assert.strictEqual(c.ChatActionUndo._stack.length, 0);
  assert.throws(() => c.ChatActionUndo.undo('r'), /tidak bisa dibatalkan/);
});
test('rekaman dibatasi MAX dan galat undoChatAction tampil sebagai toast', async () => {
  const c = makeCtx();
  for (let i = 0; i < 8; i++) await c.chatRunActionUndoable('x' + i, 'add_piutang', { name: 'N' + i, amount: i + 1 });
  assert.strictEqual(c.ChatActionUndo._stack.length, 5);
  c.undoChatAction('x0');
  assert.strictEqual(c.toasts.length, 1); assert.match(c.toasts[0], /⚠️/);
});
test('wiring: ai-chat.js memakai pembungkus & tidak membesar; build memuat modul', () => {
  const ai = fs.readFileSync(path.join(__dirname, '..', 'ai-chat.js'), 'utf8');
  assert.strictEqual((ai.match(/chatRunActionUndoable\(/g) || []).length, 2);
  assert.strictEqual((ai.match(/chatActionUndoButton\(/g) || []).length, 2);
  assert.ok((ai.match(/\n/g) || []).length <= 1503);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build.js'), 'utf8'), /modules\/ai\/chat-action-undo\.js/);
});

test('undoMany: batalkan semua hasil Konfirmasi semua, urutan terbaru dulu; tombol hanya bila >=2', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('b1', 'add_piutang', { name: 'A', amount: 1 });
  await c.chatRunActionUndoable('b2', 'add_transaksi', { amount: 5 });
  await c.chatRunActionUndoable('b3', 'add_piutang', { name: 'C', amount: 3 });
  assert.match(c.ChatActionUndo.buttonAllHtml(['b1', 'b2', 'b3'], 'b1'), /Batalkan semua \(3\)/);
  assert.strictEqual(c.ChatActionUndo.buttonAllHtml(['b1'], 'b1'), '');
  assert.strictEqual(c.ChatActionUndo.undoMany(['b1', 'b2', 'b3']), 3);
  assert.deepStrictEqual(J(c.D.piutang), []); assert.deepStrictEqual(J(c.D.transactions), []); assert.deepStrictEqual(J(c.D.bills), []);
  assert.strictEqual(c.ChatActionUndo._stack.length, 0);
});
test('undoMany semua-atau-tidak: gagal di tengah -> kondisi awal dipulihkan & rekaman utuh', async () => {
  const c = makeCtx();
  await c.chatRunActionUndoable('b1', 'add_piutang', { name: 'A', amount: 1 });
  await c.chatRunActionUndoable('b2', 'add_piutang', { name: 'B', amount: 2 });
  // aksi b2 (terbaru) bisa dibatalkan, b1 tidak karena data piutang diubah manual setelah b2 dibatalkan? -> simulasikan: ubah manual koleksi lain yang disentuh b1
  const e1 = c.ChatActionUndo._stack[0]; e1.after.piutang = '[{"x":1}]'; // paksa "after" b1 tak cocok setelah b2 dibatalkan
  const before = J(c.D.piutang);
  assert.throws(() => c.ChatActionUndo.undoMany(['b1', 'b2']), /sudah berubah/);
  assert.deepStrictEqual(J(c.D.piutang), before); assert.strictEqual(c.ChatActionUndo._stack.length, 2);
});
