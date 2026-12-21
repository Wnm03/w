'use strict';
// S3577: hemat kuota chat — riwayat yang dikirim ke model dipangkas per provider & batas keluaran jawaban chat.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = { console, window: undefined }; vm.createContext(ctx);
vm.runInContext(rd('modules/ai/ai-tool-limits.js') + '\nthis.H = chatHistoryForModel; this.T = chatMaxTokensFor;', ctx);
const mk = (n) => Array.from({ length: n }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: 'pesan ' + i }));

test('jumlah pesan: Gemini/Groq 6, lainnya 10; selalu mulai dari pesan user', () => {
  assert.strictEqual(ctx.H(mk(20), 'gemini').length, 6);
  assert.strictEqual(ctx.H(mk(20), 'groq').length, 6);
  assert.strictEqual(ctx.H(mk(20), 'claude').length, 10);
  assert.strictEqual(ctx.H(mk(20), 'openai').length, 10);
  assert.strictEqual(ctx.H(mk(20), 'claude')[0].role, 'user');
  assert.strictEqual(ctx.H(mk(9), 'gemini')[0].role, 'user'); // potongan ganjil: buang assistant di depan
  assert.strictEqual(ctx.H([], 'claude').length, 0); assert.strictEqual(ctx.H(null, 'claude').length, 0);
});
test('pesan lama: blok [[ACTION]] dibuang & dipotong; pesan terakhir utuh', () => {
  const big = 'x'.repeat(3000);
  const h = [{ role: 'user', content: 'catat bakso' }, { role: 'assistant', content: 'oke\n[[ACTION]]{"type":"add_transaksi","data":{"amount":1}}[[/ACTION]]\n' + big }, { role: 'user', content: big }];
  const r = ctx.H(h, 'claude');
  assert.ok(!/ACTION/.test(r[1].content)); assert.match(r[1].content, /\[usulan aksi\]/);
  assert.ok(r[1].content.length <= 1200 + 20); assert.match(r[1].content, /dipotong/);
  assert.strictEqual(r[2].content.length, 3000); // terakhir tidak dipotong
});
test('tidak mengubah D.chatHistory asli; batas keluaran per provider', () => {
  const h = mk(4); const snap = JSON.stringify(h); ctx.H(h, 'gemini'); assert.strictEqual(JSON.stringify(h), snap);
  assert.strictEqual(ctx.T('gemini'), 4096); assert.strictEqual(ctx.T('groq'), 2048); assert.strictEqual(ctx.T('claude'), 2048);
});
test('wiring: ai-chat.js memakai pembantu pada 3 jalur chat & tidak membesar', () => {
  const ai = rd('ai-chat.js');
  assert.ok((ai.match(/chatHistoryForModel\(D\.chatHistory,pv\)/g) || []).length >= 4);
  assert.ok((ai.match(/chatMaxTokensFor\(pv\)/g) || []).length >= 4);
  assert.ok((ai.match(/\n/g) || []).length <= 1503);
});
