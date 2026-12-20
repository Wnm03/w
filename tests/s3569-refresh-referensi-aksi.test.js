'use strict';
// S3569: aksi chat `refresh_referensi` (usul MEMBUKA jendela Cek Update via AI untuk emas/zakat atau BBM).
// Kontrak: aksi TIDAK menulis data (tidak save(), D tak berubah); hanya memanggil RefAI.check()/FuelPriceRef.check();
// tipe terdaftar di label, handler, form Edit, prompt, ringkasan kartu, dan propose_action; jenis tak valid ditolak.
// Plus: FuelPriceRef.check() mencatat lastCheckedAt hanya bila cek BERHASIL.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const J = (x) => JSON.parse(JSON.stringify(x));

function makeCtx(opts) {
  opts = opts || {};
  const calls = { ref: 0, fuel: [], save: 0, toast: [] };
  const ctx = {
    console, JSON, Date, Math, Promise, setTimeout, clearTimeout,
    D: { profile: opts.noKey ? {} : { apiKey: 'K', apiProvider: 'claude' }, accounts: [] },
    todayStr: () => '2026-12-20',
    fmtFull: (n) => 'Rp' + n,
    save: () => { calls.save++; return true; },
    refreshCurrentPage: () => {},
    toast: (m) => calls.toast.push(m),
  };
  if (!opts.noRef) ctx.RefAI = { check: () => { calls.ref++; } };
  if (!opts.noFuel) ctx.FuelPriceRef = { check: (...a) => { calls.fuel.push(a); } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('chat-action-handlers.js') + '\n;this.H=CHAT_ACTION_HANDLERS;this.E=CHAT_ACTION_EDIT_FIELDS;this.L=CHAT_ACTION_LABELS;', ctx, { filename: 'chat-action-handlers.js' });
  vm.runInContext(read('modules/ai/chat-action.js') + '\n;this.SUM=chatActionSummary;', ctx, { filename: 'chat-action.js' });
  vm.runInContext(read('modules/ai/ai-write-proposals.js') + '\n;this.P=AIWriteProposals;', ctx, { filename: 'ai-write-proposals.js' });
  ctx._calls = calls;
  return ctx;
}

test('terdaftar di label, handler, form Edit (select jenis), ringkasan kartu', () => {
  const c = makeCtx();
  assert.ok(c.L.refresh_referensi && typeof c.H.refresh_referensi === 'function');
  const f = J(c.E.refresh_referensi);
  assert.strictEqual(f.length, 1); assert.strictEqual(f[0].key, 'jenis'); assert.strictEqual(f[0].type, 'select');
  assert.deepStrictEqual(f[0].options.map((o) => o[0]), ['emas_zakat', 'bbm']);
  assert.ok(/BBM/.test(c.SUM('refresh_referensi', { jenis: 'bbm' })) && /emas/.test(c.SUM('refresh_referensi', { jenis: 'emas_zakat' })));
  assert.ok(!/^\{/.test(c.SUM('refresh_referensi', { jenis: 'bbm' })), 'bukan dump JSON');
});
test('prompt chat mendaftarkan tipe + penjelasan; setiap tipe punya label & handler & form Edit', () => {
  const src = read('ai-chat.js');
  assert.ok(/\|add_stok_cobek\|refresh_referensi\|edit_transaksi\|delete_transaksi>/.test(src)); // S3573: +edit_transaksi, +delete_transaksi
  assert.ok(/• refresh_referensi: \{jenis:"emas_zakat"\|"bbm"\}/.test(src));
  const c = makeCtx();
  Object.keys(c.H).forEach((t) => { assert.ok(c.L[t], 'label ' + t); assert.ok(c.E[t], 'edit ' + t); });
});
test('jenis emas_zakat → RefAI.check(); jenis bbm → FuelPriceRef.check(null,null); tidak menulis apa pun', () => {
  const c = makeCtx(); const before = JSON.stringify(c.D);
  const a = c.H.refresh_referensi({ jenis: 'emas_zakat' });
  assert.strictEqual(c._calls.ref, 1); assert.strictEqual(c._calls.fuel.length, 0);
  assert.ok(/Terapkan/.test(a) && /belum ada angka yang berubah/.test(a));
  const b = c.H.refresh_referensi({ jenis: 'bbm' });
  assert.strictEqual(c._calls.ref, 1); assert.deepStrictEqual(J(c._calls.fuel), [[null, null]]);
  assert.ok(/Terapkan/.test(b) && /belum ada harga yang berubah/.test(b));
  assert.strictEqual(c._calls.save, 0); assert.strictEqual(JSON.stringify(c.D), before);
});
test('galat jelas (bukan diam): jenis tak valid, tanpa API key, modul belum dimuat — dan tak memicu pencarian', () => {
  assert.throws(() => makeCtx().H.refresh_referensi({ jenis: 'solar' }), /Jenis harus/);
  assert.throws(() => makeCtx().H.refresh_referensi({}), /Jenis harus/);
  const nk = makeCtx({ noKey: true });
  assert.throws(() => nk.H.refresh_referensi({ jenis: 'bbm' }), /API Key/); assert.strictEqual(nk._calls.fuel.length, 0);
  assert.throws(() => makeCtx({ noRef: true }).H.refresh_referensi({ jenis: 'emas_zakat' }), /belum siap/);
  assert.throws(() => makeCtx({ noFuel: true }).H.refresh_referensi({ jenis: 'bbm' }), /belum siap/);
});
test('propose_action: refresh_referensi lolos untuk jenis valid; jenis kosong/asing ditolak; dedup; spesifikasi memuat tipe', () => {
  const c = makeCtx();
  assert.deepStrictEqual(J(c.P.propose({ type: 'refresh_referensi', data: { jenis: 'bbm' } })), { status: 'menunggu_konfirmasi', id: 'p1' });
  assert.strictEqual(J(c.P.propose({ type: 'refresh_referensi', data: { jenis: 'bbm' } })).status, 'sudah_diusulkan');
  assert.ok(J(c.P.propose({ type: 'refresh_referensi', data: { jenis: 'emas' } })).error);
  assert.ok(J(c.P.propose({ type: 'refresh_referensi', data: {} })).error);
  assert.ok(J(c.P.neutralSpec()).parameters.properties.type.enum.includes('refresh_referensi'));
  assert.deepStrictEqual(J(c.P.take([])), [{ type: 'refresh_referensi', data: { jenis: 'bbm' } }]);
});

// ---------- FuelPriceRef.check: lastCheckedAt hanya bila berhasil ----------
function fuelCtx(result) {
  const els = {}; const el = (id) => (els[id] = els[id] || { id, innerHTML: '', disabled: false, textContent: '', style: {} });
  const ctx = {
    console, JSON, Date, Math, Promise, setTimeout, clearTimeout,
    D: { profile: { apiKey: 'K', apiProvider: 'claude' }, fuelPriceRef: { lastType: 'pertalite', lastCheckedAt: null, refSources: {} } },
    todayStr: () => '2026-12-20', save: () => true, toast: () => {}, openModal: () => {}, escapeHtml: (s) => String(s),
    aiErrorHint: () => '', document: { getElementById: (id) => el(id), querySelectorAll: () => [] },
    callAIProviderRaw: async () => result, RefAI: { _parseJSON: (t) => (t === 'bad' ? null : { pertalite: { value: 10000, source: 's', tanggal: 't' } }) },
  };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(read('modules/vehicle/fuel-price-ref.js') + '\n;this.F=FuelPriceRef;', ctx, { filename: 'fuel-price-ref.js' });
  ctx.F.renderDraft = () => {};
  return ctx;
}
test('FuelPriceRef.check: sukses → lastCheckedAt dicatat; gagal API / balasan tak terbaca → TIDAK dicatat', async () => {
  const ok = fuelCtx({ ok: true, text: '{}' }); await ok.F.check(null, null);
  assert.strictEqual(ok.D.fuelPriceRef.lastCheckedAt, '2026-12-20');
  const fail = fuelCtx({ ok: false, errMsg: 'limit' }); await fail.F.check(null, null);
  assert.strictEqual(fail.D.fuelPriceRef.lastCheckedAt, null);
  const bad = fuelCtx({ ok: true, text: 'bad' }); await bad.F.check(null, null);
  assert.strictEqual(bad.D.fuelPriceRef.lastCheckedAt, null);
});
