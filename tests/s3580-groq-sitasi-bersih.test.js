'use strict';
// S3580: sitasi browser_search Groq (【n†Lx-Ly】) dibuang dari teks balasan; searched tetap terdeteksi; JSON tetap valid.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/ai/ai-web-search.js'), 'utf8');
function load() { const ctx = { console, window: undefined, D: { profile: {} } }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src + '\nthis.W = AIWebSearch;', ctx); return ctx.W; }
const wrap = (c, extra) => ({ choices: [{ message: Object.assign({ role: 'assistant', content: c }, extra || {}), finish_reason: 'stop' }] });

test('sitasi dibuang tapi searched tetap true', () => {
  const W = load();
  const r = W.parse('groq', wrap('{"a":{"value":1,"source":"logammulia.com 【3†L2-L4】"}} 【1†baznas.go.id†L1-L5】'));
  assert.strictEqual(r.searched, true);
  assert.ok(!/【/.test(r.text));
  assert.deepStrictEqual(JSON.parse(r.text.slice(0, r.text.lastIndexOf('}') + 1)), { a: { value: 1, source: 'logammulia.com' } });
});
test('teks tanpa sitasi tidak berubah; provider lain tidak disentuh', () => {
  const W = load();
  assert.strictEqual(W.parse('groq', wrap('halo dunia')).text, 'halo dunia');
  assert.strictEqual(W.parse('openrouter', wrap('x 【1†a】')).text, 'x 【1†a】');
});
