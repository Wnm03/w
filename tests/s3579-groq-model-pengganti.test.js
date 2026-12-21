'use strict';
// S3579: Groq menghentikan groq/compound(-mini) (21 Sep 2026) dan llama-3.3-70b-versatile (16 Agu 2026, tier gratis/developer).
// Pengganti: openai/gpt-oss-120b (+ browser_search untuk cek referensi). Juga: 404 di-cooldown, pesan galat cadangan terbaca, petunjuk 404 Groq benar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ai = read('ai-chat.js');
function slice(from, to) { const a = ai.indexOf(from), b = ai.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return ai.slice(a, b); }
const chatCode = slice('async function callAIProviderRaw', '// authHint') + slice('const GEMINI_MODEL_CHAIN', '// Advisor');

function makeCtx(opts) {
  opts = opts || {};
  const calls = [];
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Date, AbortController,
    D: { profile: Object.assign({ apiKey: 'K-primary', apiProvider: 'groq' }, opts.profile || {}) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    safeSetItem() { return true; },
    fetch: async (url, init) => {
      const body = init && init.body ? JSON.parse(init.body) : null;
      calls.push({ url, body });
      const r = (opts.respond || (() => ({ status: 200, body: {} })))(url, init, calls.length, body);
      return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body };
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('modules/ai/ai-failover.js') + '\n;this.AIFailover=AIFailover;', ctx);
  vm.runInContext(read('modules/ai/ai-web-search.js') + '\n;this.AIWebSearch=AIWebSearch;', ctx);
  vm.runInContext(chatCode + ';this.callAIProviderRaw=callAIProviderRaw;this.callAIProviderOnce=callAIProviderOnce;this.aiErrorHint=aiErrorHint;', ctx);
  ctx._calls = calls;
  return ctx;
}
const err = (status, message) => ({ status, body: { error: { message: message || 'x' } } });

test('model Groq usang tidak lagi dipakai di kode sumber AI', () => {
  ['modules/ai/ai-failover.js', 'modules/ai/ai-web-search.js'].forEach((f) => {
    const code = read(f).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!/groq\/compound-mini['"]/.test(code), f + ' masih memakai groq/compound-mini');
    assert.ok(!/llama-3\.3-70b-versatile/.test(code), f + ' masih memakai llama-3.3-70b-versatile');
  });
});

test('cek referensi Groq: gpt-oss-120b + browser_search, reasoning low, tool_choice required', () => {
  const W = makeCtx().AIWebSearch;
  const { body, url } = W.build('groq', 'sys', [{ role: 'user', content: 'harga emas' }], 4096);
  assert.strictEqual(url, null);
  assert.strictEqual(body.model, 'openai/gpt-oss-120b');
  assert.strictEqual(JSON.stringify(body.tools), '[{"type":"browser_search"}]');
  assert.strictEqual(body.tool_choice, 'required');
  assert.strictEqual(body.reasoning_effort, 'low');
  assert.strictEqual(body.max_completion_tokens, 4096);
});

test('parse Groq: sitasi 【n†...】 dianggap jejak pencarian; teks polos tidak', () => {
  const W = makeCtx().AIWebSearch;
  const mk = (t, extra) => ({ choices: [{ message: Object.assign({ content: t }, extra || {}), finish_reason: 'stop' }] });
  assert.strictEqual(W.parse('groq', mk('Emas Rp2,5 juta 【2†L6-L10】')).searched, true);
  assert.strictEqual(W.parse('groq', mk('Emas Rp2,5 juta')).searched, false);
  assert.strictEqual(W.parse('groq', mk('x', { executed_tools: [{}] })).searched, true);
});

test('chat Groq (gpt-oss): reasoning_effort low & lantai max_tokens 2048', async () => {
  const c = makeCtx({ respond: () => ({ status: 200, body: { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] } }) });
  await c.callAIProviderOnce('groq', 'gsk', 'sys', [{ role: 'user', content: 'a' }], { maxTokens: 500 });
  assert.strictEqual(c._calls[0].body.model, 'openai/gpt-oss-120b');
  assert.strictEqual(c._calls[0].body.reasoning_effort, 'low');
  assert.strictEqual(c._calls[0].body.max_tokens, 2048);
});

test('404 (model hilang) di-cooldown; koneksi gagal tidak', () => {
  const F = makeCtx().AIFailover;
  assert.strictEqual(F._shouldCool({ ok: false, status: 404 }), true);
  assert.strictEqual(F._shouldCool({ ok: false }), false);
});

test('semua gagal: pesan cadangan memuat potongan galat asli, tetap cocok pola lama "Label (status)"', async () => {
  const c = makeCtx({ respond: (u) => (u.includes('openrouter') ? err(404, 'No endpoints found for this model') : err(503, 'sibuk')) });
  c.AIFailover._keys = { openrouter: 'o' };
  c.D.profile.aiFailoverOrder = ['openrouter'];
  c.D.profile.aiFailover = true;
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.ok, false);
  assert.match(r.errMsg, /OpenRouter \(404\) — No endpoints found/);
});

test('petunjuk 404 Groq menyebut groqModel dan groqWebModel, bukan hanya groqModel', () => {
  const h = makeCtx().aiErrorHint('groq', 404);
  assert.match(h, /groqWebModel/);
  assert.match(h, /groqModel/);
  assert.match(h, /gpt-oss-120b/);
  assert.match(makeCtx().aiErrorHint('openrouter', 404), /openrouterModel/);
});
