// V1.65 the file keeper of the website (src/web/sw.js), run here with a stand-in for the browser's storage: the hub's own
// files are stored all or not at all, the newest page wins when there is a connection, and nothing else is touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url); const code = readFileSync(new URL('src/web/sw.js', root), 'utf8'); const SITE = 'https://hub.example.test';
const abs = (x) => new URL(typeof x === 'string' ? x : x.url, SITE).href;
function storage() {   // the browser's cache storage, kept from one version of the worker to the next
  const all = new Map(); const cache = (m) => ({ put: async (k, r) => { m.set(abs(k), await r.clone().text()); }, match: async (k) => (m.has(abs(k)) ? new Response(m.get(abs(k))) : undefined), keys: async () => [...m.keys()].map((url) => ({ url })) });
  return { all, api: { open: async (n) => { if (!all.has(n)) all.set(n, new Map()); return cache(all.get(n)); }, keys: async () => [...all.keys()], delete: async (n) => all.delete(n), match: async (k) => { for (const m of all.values()) if (m.has(abs(k))) return new Response(m.get(abs(k))); return undefined; } } };
}
function worker(store, build, net) {
  const on = {}; const asked = []; const self = { location: { origin: SITE }, addEventListener: (k, f) => { on[k] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  const fetch = async (r) => { const u = new URL(abs(r)); asked.push(u.pathname); const x = await net(u.pathname); if (x === undefined) throw new TypeError('Failed to fetch'); return typeof x === 'string' ? new Response(x) : x; };
  vm.runInNewContext(code.replace(/\/\*__BUILD__\*\/\{[^}]*\}/, JSON.stringify(build)), { self, caches: store.api, fetch, URL, Response, Promise, Set, Error, Array, setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 40)) });
  const event = async (k, x = {}) => { let p; on[k]({ ...x, waitUntil: (y) => { p = y; }, respondWith: (y) => { p = y; } }); return p; };
  return { asked, install: () => event('install'), activate: () => event('activate'), get: async (url, x = {}) => { const r = await event('fetch', { request: { url: abs(url), method: 'GET', mode: 'cors', ...x } }); return r && r.text(); }, tell: async (data) => { let got; await event('message', { data, ports: [{ postMessage: (m) => { got = m; } }] }); return got; } };
}
const V = (n) => ({ version: `v${n}`, shell: ['/', `/assets/app-${n}.js`, '/assets/font.woff2'], later: ['/mlbb-icons/a.png', '/mlbb-icons/b.png'] });
const web = (n) => async (p) => ({ '/': `page ${n}`, [`/assets/app-${n}.js`]: `app ${n}`, '/assets/font.woff2': 'font', '/mlbb-icons/a.png': 'a', '/mlbb-icons/b.png': 'b', '/assets/late.js': 'late' })[p] ?? new Response('', { status: 404 });
const PAGE = { mode: 'navigate' };

// (That the build's lists are complete is checked in tests/web_build.test.js.)
test('installed: the page and its files open without a connection; with one, the newest page wins', async () => {
  const S = storage(); let net = web(1); const w = worker(S, V(1), (p) => net(p)); await w.install(); await w.activate(); net = async (p) => (p === '/' ? 'page 1b' : undefined); assert.equal(await w.get('/', PAGE), 'page 1b');
  net = async () => undefined; assert.equal(await w.get('/', PAGE), 'page 1'); assert.equal(await w.get('/assets/app-1.js'), 'app 1'); net = async () => new Response('', { status: 503 }); assert.equal(await w.get('/', PAGE), 'page 1');
  net = () => new Promise(() => {}); assert.equal(await w.get('/', PAGE), 'page 1', 'connected, but nothing comes');
});
test('one file missing: nothing is stored, so a half version never opens', async () => {
  const S = storage(); const w = worker(S, V(1), async (p) => (p.startsWith('/assets/app') ? new Response('', { status: 404 }) : 'x')); await assert.rejects(w.install(), /app-1\.js: 404/);
});
test('an update: files named after their contents are taken over, the version before stays, the one before that goes', async () => {
  const S = storage(); for (const n of [1, 2, 3]) { const w = worker(S, V(n), web(n)); await w.install(); if (n > 1) assert.ok(!w.asked.includes('/assets/font.woff2'), 'not fetched again'); if (n === 1) await w.get('/mlbb-icons/a.png'); await w.activate(); }
  assert.deepEqual([...S.all.keys()], ['hub-v2', 'hub-v3']); const w = worker(S, V(3), async () => undefined); assert.equal(await w.get('/', PAGE), 'page 3'); assert.equal(await w.get('/assets/app-2.js'), 'app 2', 'a page that has been open since then'); assert.equal(await w.get('/mlbb-icons/a.png'), 'a', 'pictures move along');
});
test('hero pictures: stored when shown, or all at once; a part that came later is stored too', async () => {
  const S = storage(); let net = web(1); const w = worker(S, V(1), (p) => net(p)); await w.install(); assert.deepEqual({ ...(await w.tell('ask')) }, { version: 'v1', have: 0, of: 2 }); await w.get('/mlbb-icons/a.png'); assert.deepEqual({ ...(await w.tell('ask')) }, { version: 'v1', have: 1, of: 2 }); assert.deepEqual({ ...(await w.tell('fill')) }, { version: 'v1', have: 2, of: 2 });
  await w.get('/assets/late.js'); await new Promise((ok) => setTimeout(ok, 5)); net = async () => undefined; assert.equal(await w.get('/mlbb-icons/b.png'), 'b'); assert.equal(await w.get('/assets/late.js'), 'late');
});
test('the database, sent forms and unknown addresses pass through untouched', async () => {
  const w = worker(storage(), V(1), web(1)); await w.install(); assert.equal(await w.get('https://x.supabase.co/rest/v1/scrim_reports'), undefined); assert.equal(await w.get('/assets/app-1.js', { method: 'POST' }), undefined); assert.equal(await w.get('/tessdata/eng.gz'), undefined); assert.equal(await w.get('/other', PAGE), undefined);
});
