const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function dispatch(url, mode) {
  const handlers = {};
  const shell = { shell: true };
  const ctx = {
    self: { location: { origin: 'https://x.test' }, addEventListener: (n, f) => { handlers[n] = f; }, registration: {} },
    caches: { match: async (r) => (r === './index.html' ? shell : undefined), open: async () => ({ put: async () => {} }) },
    fetch: async () => { throw new Error('offline'); },
    URL, Response, setTimeout, clearTimeout, console,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), ctx);
  let responded = null;
  handlers.fetch({ request: { url, method: 'GET', mode, headers: { get: () => '' } }, respondWith: (p) => { responded = p; }, waitUntil() {} });
  return { responded, shell };
}

test('navigasi root offline dilayani shell dari cache', async () => {
  const { responded, shell } = dispatch('https://x.test/app/', 'navigate');
  assert.ok(responded, 'fetch handler harus menangani navigasi direktori');
  assert.strictEqual(await responded, shell);
});

test('navigasi beda origin tidak disentuh', () => {
  assert.strictEqual(dispatch('https://lain.test/', 'navigate').responded, null);
});

test('request non-navigasi tanpa ekstensi tidak disentuh', () => {
  assert.strictEqual(dispatch('https://x.test/api/data', 'cors').responded, null);
});
