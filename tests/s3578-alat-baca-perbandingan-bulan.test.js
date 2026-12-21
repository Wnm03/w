'use strict';
// S3578: get_monthly_comparison — alat baca read-only perbandingan bulan ke bulan (di balik saklar aiExtraTools).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function ym(off) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function makeCtx(txs) {
  const reg = [];
  const ctx = { console, window: undefined, D: { transactions: txs },
    isCashEffective: (t) => !t.noCash, isAliranKlienSafe: (t) => !!t.klien,
    AICommandCenter: { registerCommand(c) { reg.push(c); return true; } } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(rd('modules/ai/ai-read-tools-extra3.js') + '\nthis.T = AIExtraTools3;', ctx);
  ctx._reg = reg; return ctx;
}
const tx = (off, type, amount, category, extra) => Object.assign({ id: Math.random(), date: ym(off) + '-10', type, amount, category }, extra || {});

test('terdaftar sebagai alat read-only kategori extra', () => {
  const c = makeCtx([]);
  assert.deepStrictEqual(Array.from(c.T.ids), ['get_monthly_comparison']);
  assert.strictEqual(c._reg.length, 1); assert.strictEqual(c._reg[0].readOnly, true); assert.strictEqual(c._reg[0].category, 'ai-read-tool-extra');
});
test('total per bulan, selisih, dan perubahan vs bulan sebelumnya; aliran klien & non-kas dikecualikan', () => {
  const c = makeCtx([
    tx(0, 'expense', 300000, 'Makan'), tx(0, 'income', 1000000, 'Gaji'),
    tx(1, 'expense', 200000, 'Makan'), tx(1, 'expense', 100000, 'Transport'), tx(1, 'income', 1000000, 'Gaji'),
    tx(1, 'expense', 999999, 'Renov', { klien: true }), tx(1, 'expense', 777777, 'Lain', { noCash: true }),
    tx(2, 'expense', 50000, 'Makan'),
  ]);
  const r = c.T.impl.get_monthly_comparison({ months: 2 });
  assert.strictEqual(r.bulan.length, 2);
  const [now, prev] = r.bulan;
  assert.strictEqual(now.pengeluaran, 300000); assert.strictEqual(now.selisih, 700000);
  assert.strictEqual(prev.pengeluaran, 300000); // klien & non-kas tak dihitung
  assert.deepStrictEqual(JSON.parse(JSON.stringify(now.pengeluaranVsBulanSebelumnya)), { rp: 0, persen: 0 });
  assert.strictEqual(prev.pengeluaranVsBulanSebelumnya.rp, 250000); // vs bulan ke-2 (50.000), bulan pembanding ikut dihitung
  assert.strictEqual(prev.pengeluaranVsBulanSebelumnya.persen, 500);
});
test('kategori naik/turun terbesar & filter kategori', () => {
  const c = makeCtx([tx(0, 'expense', 300000, 'Makan'), tx(1, 'expense', 200000, 'Makan'), tx(1, 'expense', 100000, 'Transport')]);
  const r = c.T.impl.get_monthly_comparison({});
  assert.strictEqual(r.kategoriPengeluaranNaikTerbesar[0].kategori, 'Makan'); assert.strictEqual(r.kategoriPengeluaranNaikTerbesar[0].perubahanRp, 100000);
  assert.strictEqual(r.kategoriPengeluaranTurunTerbesar[0].kategori, 'Transport');
  const f = c.T.impl.get_monthly_comparison({ category: 'makan', months: 2 });
  assert.strictEqual(f.bulan[0].pengeluaran, 300000); assert.strictEqual(f.filterKategori, 'makan'); assert.ok(!f.kategoriPengeluaranNaikTerbesar);
});
test('persen null bila bulan pembanding 0; batas bulan; data belum siap tidak melempar', () => {
  const c = makeCtx([tx(0, 'expense', 1000, 'Makan')]);
  assert.strictEqual(c.T.impl.get_monthly_comparison({ months: 1 }).bulan[0].pengeluaranVsBulanSebelumnya.persen, null);
  assert.strictEqual(c.T.impl.get_monthly_comparison({ months: 99 }).bulan.length, 12);
  assert.strictEqual(c.T.impl.get_monthly_comparison({ months: -5 }).bulan.length, 3);
  c.D = null; assert.strictEqual(c.T.impl.get_monthly_comparison({}).error, 'data belum siap');
});
test('tidak menulis ke D', () => {
  const c = makeCtx([tx(0, 'expense', 1000, 'Makan')]); const snap = JSON.stringify(c.D);
  c.T.impl.get_monthly_comparison({ months: 6 }); assert.strictEqual(JSON.stringify(c.D), snap);
});
