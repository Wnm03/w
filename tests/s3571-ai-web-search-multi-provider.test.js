'use strict';
// S3571: "Cek Update via AI" tak lagi hanya Gemini/Claude — pencarian web juga untuk ChatGPT, Groq, OpenRouter
// (modules/ai/ai-web-search.js), failover boleh memakainya untuk fitur web, label galat tidak lagi hard-code.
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
    D: { profile: Object.assign({ apiKey: 'K-primary', apiProvider: 'gemini' }, opts.profile || {}) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    safeSetItem() { return true; },
    fetch: async (url, init) => {
      const body = init && init.body ? JSON.parse(init.body) : null;
      calls.push({ url, init, body });
      const r = (opts.respond || (() => ({ status: 200, body: {} })))(url, init, calls.length, body);
      return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body };
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('modules/ai/ai-failover.js') + '\n;this.AIFailover=AIFailover;', ctx, { filename: 'ai-failover.js' });
  if (opts.tooLimits) vm.runInContext(read('modules/ai/ai-tool-limits.js') + '\n;this.AIToolLimits=AIToolLimits;', ctx, { filename: 'ai-tool-limits.js' });
  if (opts.noModule !== true) vm.runInContext(read('modules/ai/ai-web-search.js') + '\n;this.AIWebSearch=AIWebSearch;this.aiProviderLabel=aiProviderLabel;', ctx, { filename: 'ai-web-search.js' });
  vm.runInContext(chatCode + ';this.callAIProviderRaw=callAIProviderRaw;this.callAIProviderOnce=callAIProviderOnce;this.aiErrorHint=aiErrorHint;', ctx, { filename: 'ai-chat-slice.js' });
  ctx._calls = calls;
  return ctx;
}
const okResponses = (text, withSearch) => ({ status: 200, body: { status: 'completed', output: (withSearch === false ? [] : [{ type: 'web_search_call', id: 'ws_1', status: 'completed' }]).concat([{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }]) } });
const okChat = (text, extra) => ({ status: 200, body: { choices: [{ message: Object.assign({ content: text }, extra || {}), finish_reason: 'stop' }] } });
const okGemini = (t) => ({ status: 200, body: { candidates: [{ content: { parts: [{ text: t }] } }] } });
const err = (status, msg) => ({ status, body: { error: { message: msg || ('err ' + status) } } });
const J = (x) => JSON.parse(JSON.stringify(x)); // objek dari vm punya prototipe lain -> bandingkan lewat JSON
const PROMPT = 'cari harga';
const MSGS = [{ role: 'user', content: 'cari angka terbaru' }];

// ---------- penyusun body (murni) ----------
test('build openai: Responses API + web_search, instructions, reasoning low untuk gpt-5, lantai 4096 token', () => {
  const W = makeCtx({ profile: { apiProvider: 'openai' } }).AIWebSearch;
  const { url, body } = W.build('openai', PROMPT, MSGS, 2048);
  assert.strictEqual(url, 'https://api.openai.com/v1/responses');
  assert.deepStrictEqual(J(body.tools), [{ type: 'web_search' }]);
  assert.strictEqual(body.instructions, PROMPT);
  assert.deepStrictEqual(J(body.input), [{ role: 'user', content: 'cari angka terbaru' }]);
  assert.strictEqual(body.model, 'gpt-5-mini');
  assert.deepStrictEqual(J(body.reasoning), { effort: 'low' });
  assert.strictEqual(body.max_output_tokens, 4096);
  assert.strictEqual(body.messages, undefined);
});
test('build openai: model non-penalaran (gpt-4.1) tidak diberi parameter reasoning; override openaiModel dihormati', () => {
  const W = makeCtx({ profile: { apiProvider: 'openai', openaiModel: 'gpt-4.1' } }).AIWebSearch;
  const { body } = W.build('openai', PROMPT, MSGS, 8000);
  assert.strictEqual(body.model, 'gpt-4.1');
  assert.strictEqual(body.reasoning, undefined);
  assert.strictEqual(body.max_output_tokens, 8000);
});
test('build groq: gpt-oss-120b + browser_search (S3579; compound-mini dihentikan), override groqWebModel', () => {
  const c = makeCtx();
  const a = c.AIWebSearch.build('groq', PROMPT, MSGS, 200);
  assert.strictEqual(a.url, null);
  assert.strictEqual(a.body.model, 'openai/gpt-oss-120b');
  assert.strictEqual(JSON.stringify(a.body.tools), '[{"type":"browser_search"}]');
  assert.strictEqual(a.body.tool_choice, 'required');
  assert.strictEqual(a.body.reasoning_effort, 'low');
  assert.strictEqual(a.body.messages[0].role, 'system');
  assert.strictEqual(a.body.max_completion_tokens, 2048);
  assert.ok(!('max_tokens' in a.body));
  c.D.profile.groqWebModel = 'openai/gpt-oss-20b';
  assert.strictEqual(c.AIWebSearch.build('groq', PROMPT, MSGS, 4096).body.model, 'openai/gpt-oss-20b');
});
test('build openrouter: server tool openrouter:web_search (max_results 5), model dari openrouterModel/default', () => {
  const c = makeCtx();
  const { body } = c.AIWebSearch.build('openrouter', PROMPT, MSGS, 2048);
  assert.deepStrictEqual(J(body.tools), [{ type: 'openrouter:web_search', parameters: { max_results: 5 } }]);
  assert.strictEqual(body.model, 'meta-llama/llama-3.3-70b-instruct:free');
  assert.strictEqual(body.tool_choice, undefined);
  c.D.profile.openrouterModel = 'openai/gpt-5-mini';
  assert.strictEqual(c.AIWebSearch.build('openrouter', PROMPT, MSGS, 2048).body.model, 'openai/gpt-5-mini');
});

// ---------- pembaca balasan (murni) ----------
test('parse openai: ambil output_text dari message; searched=true hanya bila ada web_search_call', () => {
  const W = makeCtx().AIWebSearch;
  const a = W.parse('openai', okResponses('{"a":1}').body);
  assert.strictEqual(a.text, '{"a":1}'); assert.strictEqual(a.searched, true);
  const b = W.parse('openai', okResponses('{"a":1}', false).body);
  assert.strictEqual(b.text, '{"a":1}'); assert.strictEqual(b.searched, false);
  assert.strictEqual(W.parse('openai', { output: [], status: 'incomplete' }).incomplete, true);
  assert.strictEqual(W.parse('openai', null).text, '');
});
test('parse groq/openrouter: isi choices[0].message.content; searched dari executed_tools / annotations url_citation', () => {
  const W = makeCtx().AIWebSearch;
  assert.strictEqual(W.parse('groq', okChat('x', { executed_tools: [{ type: 'search' }] }).body).searched, true);
  assert.strictEqual(W.parse('groq', okChat('x').body).searched, false);
  assert.strictEqual(W.parse('openrouter', okChat('y', { annotations: [{ type: 'url_citation', url_citation: { url: 'https://a.id' } }] }).body).searched, true);
  assert.strictEqual(W.parse('openrouter', okChat('y').body).searched, false);
  assert.strictEqual(W.parse('groq', { choices: [{ message: { content: '' }, finish_reason: 'length' }] }).incomplete, true);
});

// ---------- jalur panggilan (callAIProviderOnce) ----------
test('callAIProviderOnce(openai, webSearch): ke /v1/responses dgn Bearer — bukan chat/completions', async () => {
  const c = makeCtx({ profile: { apiProvider: 'openai' }, respond: () => okResponses('{"hargaEmasPerGram":{"value":1}}') });
  const r = await c.callAIProviderOnce('openai', 'sk-test', PROMPT, MSGS, { webSearch: true, maxTokens: 2048 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.text, '{"hargaEmasPerGram":{"value":1}}');
  assert.strictEqual(r.searched, true);
  assert.strictEqual(c._calls.length, 1);
  assert.strictEqual(c._calls[0].url, 'https://api.openai.com/v1/responses');
  assert.strictEqual(c._calls[0].init.headers.Authorization, 'Bearer sk-test');
});
test('callAIProviderOnce(groq|openrouter, webSearch): endpoint chat completions milik provider', async () => {
  const c = makeCtx({ respond: () => okChat('{"v":1}', { executed_tools: [{}], annotations: [{ type: 'url_citation' }] }) });
  const g = await c.callAIProviderOnce('groq', 'gsk_x', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(g.ok, true); assert.strictEqual(g.searched, true);
  assert.strictEqual(c._calls[0].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.strictEqual(c._calls[0].body.model, 'openai/gpt-oss-120b');
  const o = await c.callAIProviderOnce('openrouter', 'sk-or-x', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(o.ok, true);
  assert.strictEqual(c._calls[1].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.strictEqual(c._calls[1].body.tools[0].type, 'openrouter:web_search');
});
test('callAIProviderOnce(openai) TANPA webSearch tetap chat completions (tidak berubah)', async () => {
  const c = makeCtx({ respond: () => okChat('halo') });
  const r = await c.callAIProviderOnce('openai', 'sk-test', PROMPT, MSGS, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(c._calls[0].url, 'https://api.openai.com/v1/chat/completions');
});
test('galat HTTP dari provider web (429) diteruskan dgn status; balasan kosong = galat jelas, bukan sukses', async () => {
  const c = makeCtx({ respond: () => err(429, 'quota') });
  const r = await c.callAIProviderOnce('openai', 'k', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 429); assert.match(r.errMsg, /quota/);
  const c2 = makeCtx({ respond: () => ({ status: 200, body: { output: [{ type: 'web_search_call' }], status: 'incomplete' } }) });
  const r2 = await c2.callAIProviderOnce('openai', 'k', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r2.ok, false); assert.match(r2.errMsg, /terpotong/);
});
test('lewat AIToolLimits.fetchJson (timeout 90 dtk) juga jalan', async () => {
  const c = makeCtx({ tooLimits: true, respond: () => okResponses('ok-json') });
  const r = await c.callAIProviderOnce('openai', 'k', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'ok-json');
});
test('tanpa modul AIWebSearch: provider OpenAI-compat tetap ditolak jelas (tidak dijawab diam-diam)', async () => {
  const c = makeCtx({ noModule: true });
  const r = await c.callAIProviderOnce('groq', 'k', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r.ok, false); assert.match(r.errMsg, /butuh pencarian web/);
  assert.strictEqual(c._calls.length, 0);
});

// ---------- failover ----------
test('AIFailover: semua 5 provider berkemampuan web', () => {
  const F = makeCtx().AIFailover;
  assert.deepStrictEqual(J(Object.keys(F.PROVIDERS).filter((p) => F.supportsWeb(p)).sort()), ['claude', 'gemini', 'groq', 'openai', 'openrouter']);
});
test('Gemini kuota habis (429) + failover menyala + key Groq cadangan -> fitur web dijawab Groq', async () => {
  const c = makeCtx({
    profile: { aiFailover: true },
    respond: (url) => (url.includes('generativelanguage') ? err(429, 'You exceeded your current quota') : okChat('{"v":2}', { executed_tools: [{}] })),
  });
  c.AIFailover.setBackupKey('groq', 'gsk_backup');
  const r = await c.callAIProviderRaw(PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.fellBack, true); assert.strictEqual(r.via, 'groq'); assert.strictEqual(r.primary, 'gemini');
  assert.strictEqual(r.text, '{"v":2}');
  assert.match(c.AIWebSearch.viaLine(r, 'gemini'), /Dijawab oleh Groq \(Gemini sedang tidak bisa dipakai\)/);
});
test('saklar Cadangan otomatis mati: cek referensi (webSearch) tetap langsung mencoba provider ber-key', async () => {
  const c = makeCtx({ respond: (url) => (url.includes('generativelanguage') ? err(429, 'quota') : okChat('{"v":3}', { executed_tools: [{}] })) });
  c.AIFailover.setBackupKey('groq', 'gsk_backup');
  const r = await c.callAIProviderRaw(PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.fellBack, true); assert.strictEqual(r.via, 'groq');
});
test('saklar mati: panggilan non-web (membawa data keuangan) tetap galat apa adanya, tak ke provider lain', async () => {
  const c = makeCtx({ respond: () => err(429, 'quota') });
  c.AIFailover.setBackupKey('groq', 'gsk_backup');
  const r = await c.callAIProviderRaw(PROMPT, MSGS, {});
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 429);
  assert.strictEqual(c._calls.every((x) => x.url.includes('generativelanguage')), true);
});

// ---------- label, hint, via-line ----------
test('aiProviderLabel: tiap provider punya nama sendiri (bukan Gemini/Claude saja)', () => {
  const c = makeCtx();
  assert.deepStrictEqual(J(['claude', 'gemini', 'openai', 'groq', 'openrouter'].map(c.aiProviderLabel)), ['Claude', 'Gemini', 'ChatGPT', 'Groq', 'OpenRouter']);
});
test('aiErrorHint: tip cadangan otomatis hanya saat failover mati & galat limit/saldo/server; hint lama utuh', () => {
  const off = makeCtx();
  assert.match(off.aiErrorHint('gemini', 429), /kuota\/limit Gemini habis/);
  assert.match(off.aiErrorHint('gemini', 429), /Cadangan otomatis/);
  assert.match(off.aiErrorHint('groq', 503), /Cadangan otomatis/);
  assert.doesNotMatch(off.aiErrorHint('gemini', 403), /Cadangan otomatis/);
  const on = makeCtx({ profile: { aiFailover: true } });
  assert.doesNotMatch(on.aiErrorHint('gemini', 429), /Cadangan otomatis/);
});
test('viaLine: dicek oleh provider utama; peringatan bila searched=false; kosong bila gagal', () => {
  const W = makeCtx().AIWebSearch;
  assert.strictEqual(W.viaLine({ ok: true, text: 'x' }, 'gemini'), '🤖 Dicek oleh Gemini');
  assert.match(W.viaLine({ ok: true, searched: false }, 'openai'), /Dicek oleh ChatGPT · ⚠️ tidak terdeteksi pencarian web/);
  assert.strictEqual(W.viaLine({ ok: true, searched: true }, 'openai'), '🤖 Dicek oleh ChatGPT');
  assert.strictEqual(W.viaLine({ ok: false }, 'openai'), '');
});

// ---------- kontrak sumber ----------
test('5 fitur tak lagi hard-code label Gemini/Claude; RefAI & FuelPriceRef menampilkan via-line; modul terdaftar di GROUP_B', () => {
  ['modules/finance/pajak-pbb-zakat.js', 'modules/finance/edukasi-dana.js', 'modules/home/renovasi.js', 'modules/shop/cobek-pricing.js', 'modules/vehicle/fuel-price-ref.js'].forEach((f) => {
    const src = read(f);
    assert.ok(!src.includes("provider==='gemini'?'Gemini':'Claude'"), f + ' masih hard-code label');
    assert.ok(src.includes('aiProviderLabel(provider)'), f);
  });
  assert.ok(read('modules/finance/pajak-pbb-zakat.js').includes('AIWebSearch.viaLine(r,provider)'));
  assert.ok(read('modules/vehicle/fuel-price-ref.js').includes('AIWebSearch.viaLine(r,provider)'));
  const b = read('scripts/build.js');
  assert.ok(b.indexOf("'modules/ai/ai-web-search.js'") > b.indexOf("'modules/ai/ai-tool-limits.js'"));
  assert.ok(b.indexOf("'modules/ai/ai-web-search.js'") < b.indexOf('const GROUP_B') + 200000);
});

// ---------- tambahan: jejak pencarian Claude/Gemini + info provider di fitur lain ----------
test('searched: Gemini (groundingMetadata) & Claude (server_tool_use) ikut ditandai; tanpa jejak = false', async () => {
  const g = (meta) => ({ status: 200, body: { candidates: [Object.assign({ content: { parts: [{ text: 'x' }] } }, meta ? { groundingMetadata: { webSearchQueries: ['q'] } } : {})] } });
  const c1 = makeCtx({ respond: () => g(true) });
  assert.strictEqual((await c1.callAIProviderOnce('gemini', 'k', PROMPT, MSGS, { webSearch: true })).searched, true);
  const c2 = makeCtx({ respond: () => g(false) });
  assert.strictEqual((await c2.callAIProviderOnce('gemini', 'k', PROMPT, MSGS, { webSearch: true })).searched, false);
  const c3 = makeCtx({ respond: () => ({ status: 200, body: { content: [{ type: 'server_tool_use' }, { type: 'text', text: 'ok' }] } }) });
  const r3 = await c3.callAIProviderOnce('claude', 'k', PROMPT, MSGS, { webSearch: true });
  assert.strictEqual(r3.searched, true); assert.strictEqual(r3.text, 'ok');
  const c4 = makeCtx({ respond: () => ({ status: 200, body: { content: [{ type: 'text', text: 'ok' }] } }) });
  assert.strictEqual((await c4.callAIProviderOnce('claude', 'k', PROMPT, MSGS, { webSearch: true })).searched, false);
});
test('EduFund & PriceReko menampilkan info provider bila dijawab cadangan / tanpa jejak pencarian', () => {
  assert.ok(read('modules/finance/edukasi-dana.js').includes('AIWebSearch.viaLine(r,provider)'));
  assert.ok(read('modules/shop/cobek-pricing.js').includes('AIWebSearch.viaLine(r,provider)'));
  assert.strictEqual(read('ai-chat.js').split('\n').length - 1 <= 1503, true);
});

test('Pengaturan: catatan pencarian web Groq/OpenRouter tampil di daftar provider cadangan', () => {
  const F = makeCtx().AIFailover;
  assert.match(F.PROVIDERS.openrouter.webNote, /kredit/);
  assert.match(F.PROVIDERS.groq.webNote, /gpt-oss-120b/);
  assert.ok(read('modules/shared/profil-pengaturan.js').includes("meta.webNote"));
});
