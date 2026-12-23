// V1.65 a match day without internet (check 17): opened, used and sent later, on the website's own code. The connection
// is a switch on the stand-in database; the device's storage is handed from one page to the next.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { memoryStore } from '../../src/web/offline.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pages = []; after(() => { for (const p of pages) try { p.window.close(); } catch { /* closed by its test */ } });   // an open page keeps its timers, and the run would never end
const coach = { id: 'u-c', email: 'c@example.test', password: 'pw', name: 'Coach Contoh', roles: ['title_coach'], titles: ['MLBB'] };
const mate = { id: 'u-d', email: 'd@example.test', password: 'pw', name: 'Coach Dua', roles: ['title_coach'], titles: ['MLBB'] };
const match = (x = {}) => ({ id: 'WM-1', title: 'MLBB', event: 'sea-2027', date: '2027-09-20', time: '14:00', opponent: 'Negara Contoh', format: 'Bo3', stage: 'Group A', done: {}, games: [], result: null, by: 'Coach Dua', at: '2027-09-19T01:00:00.000Z', origin: 'operational', ...x });
const FAILED = { data: null, error: { name: 'AuthRetryableFetchError', message: 'TypeError: Failed to fetch' } };

// A device: its storage stays, pages come and go. `net.on` is the connection of this device only.
function device(B, user) {
  const store = memoryStore(); const net = { on: true }; const local = {};
  async function open({ hash = '', lang = 'en', session = true } = {}) {
    const c = B.client(user.id); const from = c.from.bind(c); const dead = () => { const q = new Proxy(function f() {}, { get: (_, k) => (k === 'then' ? (ok) => ok(FAILED) : () => q) }); return q; };
    c.from = (t) => (net.on ? from(t) : dead()); const rpc = c.rpc; c.rpc = async (...a) => (net.on ? rpc(...a) : FAILED); const get = c.auth.getSession; c.auth.getSession = async () => (net.on ? get() : session ? get() : { data: { session: null }, error: FAILED.error });
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/${hash}`, beforeParse(w) {
      for (const [k, v] of Object.entries({ 'hub-lang': lang, ...local })) w.localStorage.setItem(k, v); w.__HUB_TEST_CLIENT__ = c; w.__HUB_OFFLINE_STORE__ = store; Object.defineProperty(w.navigator, 'onLine', { get: () => net.on }); w.scrollTo = () => {}; w.matchMedia ||= () => ({ matches: false, addEventListener() {} });
    } });
    pages.push(dom); const w = dom.window, d = w.document; const until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(25); } return false; };
    await until(() => d.getElementById('main') && !/Loading|Memuat/.test(d.getElementById('main').textContent)); await sleep(60);
    const P = { d, w, until, text: () => d.getElementById('main').textContent, net: () => d.getElementById('net').textContent, go: async (h) => { w.location.hash = h; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await sleep(60); },
      click: async (sel) => { const el = d.querySelector(sel); assert.ok(el, `missing ${sel}`); el.click(); await sleep(60); }, set: (id, v) => { const el = d.getElementById(id); assert.ok(el, id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); },
      line: (on) => { net.on = on; w.dispatchEvent(new w.Event(on ? 'online' : 'offline')); }, close: () => dom.window.close() };
    return P;
  }
  return { store, net, open };
}
const put = (B, table, data, by = 'u-d') => { const now = new Date(Date.now() - 5000).toISOString(); B.tables[table].push({ id: data.id, title: data.title, data, created_by: by, created_at: now, updated_by: by, updated_at: now }); };
const saved = (B, id = 'WM-1') => B.tables.wec_matches.find((r) => r.id === id).data;

test('opened without a connection, used, and sent when it is back; a colleague’s tick stays', async () => {
  const B = backend(); B.addUser(coach); B.addUser(mate); put(B, 'wec_matches', match()); const D = device(B, coach);
  const a = await D.open(); assert.equal(a.net(), ''); await a.until(() => false, 1800); assert.ok((await D.store.keys('copies')).includes('u-c|wec_matches')); a.close();
  D.net.on = false; const p = await D.open({ hash: '#tour-runbook' }); await p.until(() => /No internet/.test(p.net())); assert.match(p.net(), /^No internet\. You see the records of \d\d:\d\d WIB\./);
  p.set('tourT', 'MLBB'); await p.until(() => /Negara Contoh/.test(p.text())); assert.match(p.text(), /vs Negara Contoh/); assert.match(p.text(), /No internet at the venue\? This browser cannot open the hub then/); assert.doesNotMatch(p.text(), /could not be loaded/);
  await p.click('[data-tick="WM-1|R1"]'); assert.ok(await p.until(() => /1 change waits on this device/.test(p.net()))); assert.equal(p.d.querySelector('[data-tick="WM-1|R1"]').getAttribute('aria-pressed'), 'true');
  p.set('wrR-WM-1', 'won'); p.set('wrS-WM-1', '2-1'); await p.click('[data-wm-result="WM-1"]'); assert.ok(await p.until(() => /won 2-1/.test(p.text()))); assert.match(p.net(), /1 change waits/, 'two changes of one record travel as one'); assert.deepEqual(saved(B).done, {});
  // Meanwhile a colleague with a connection ticks another item and corrects the time.
  const row = B.tables.wec_matches[0]; row.data = { ...row.data, time: '15:00', done: { R3: { by: 'Coach Dua', at: '2027-09-20T05:00:00.000Z' } } }; row.updated_at = new Date().toISOString();
  p.line(true); assert.ok(await p.until(() => /Everything is sent/.test(p.net())), p.net()); const m = saved(B); assert.deepEqual(Object.keys(m.done).sort(), ['R1', 'R3']); assert.equal(m.done.R1.by, 'Coach Contoh'); assert.equal(m.time, '15:00'); assert.equal(m.result.score, '2-1'); p.close();
});

test('the page is closed in between and the session is old: what was typed is still there and is sent', async () => {
  const B = backend(); B.addUser(coach); B.addUser(mate); put(B, 'wec_matches', match()); const D = device(B, coach); const a = await D.open({ lang: 'id' }); await a.until(() => false, 1800); a.close();
  D.net.on = false; const b = await D.open({ lang: 'id', hash: '#tour-runbook', session: false }); assert.ok(await b.until(() => /Tanpa internet\. Yang tampil: data \d\d:\d\d WIB/.test(b.net())), b.net()); b.set('tourT', 'MLBB'); await b.until(() => b.d.querySelector('[data-tick="WM-1|R2"]')); await b.click('[data-tick="WM-1|R2"]'); await b.until(() => /1 perubahan menunggu di perangkat ini/.test(b.net())); b.close();
  D.net.on = true; const c = await D.open({ lang: 'id' }); assert.ok(await c.until(() => saved(B).done.R2)); assert.ok(await c.until(() => (c.w.__HUB_USER__.name === 'Coach Contoh') && !/menunggu/.test(c.net()))); c.close();
});

test('two different results: nobody is overwritten, the person sees both and decides', async () => {
  const B = backend(); B.addUser(coach); B.addUser(mate); put(B, 'wec_matches', match()); const D = device(B, coach); const p = await D.open({ hash: '#tour-runbook' }); p.set('tourT', 'MLBB'); await p.until(() => p.d.getElementById('wrR-WM-1')); p.line(false);
  p.set('wrR-WM-1', 'won'); p.set('wrS-WM-1', '2-1'); await p.click('[data-wm-result="WM-1"]'); await p.until(() => /1 change waits/.test(p.net()));
  const row = B.tables.wec_matches[0]; row.data = { ...row.data, result: { result: 'won', score: '2-0', by: 'Coach Dua', at: '2027-09-20T08:00:00.000Z' } }; row.updated_at = new Date().toISOString(); p.line(true);
  assert.ok(await p.until(() => /1 change needs your decision/.test(p.net())), p.net()); assert.equal(saved(B).result.score, '2-0'); await p.click('[data-net="open"]'); assert.match(p.net(), /MLBB: match against Negara Contoh, 20 Sep/); const cells = [...p.d.querySelectorAll('.net-q tbody tr')].map((r) => [...r.children].map((c) => c.textContent)); assert.deepEqual(cells, [['Score', '2-1', '2-0']]);
  await p.click('[data-net^="mine|"]'); assert.ok(await p.until(() => saved(B).result.score === '2-1')); assert.ok(await p.until(() => !/decision/.test(p.net()))); p.close();
});

test('a scrim report written without a connection arrives once, and the form says where it is until then', async () => {
  const B = backend(); B.addUser({ ...coach, titles: ['Dota 2'] }); const D = device(B, coach); const p = await D.open({ hash: '#dota-reports' }); await p.until(() => p.d.getElementById('rp-Dota_2-partner')); p.line(false);
  const f = (id, v) => { const el = p.d.getElementById(id); el.value = v; el.dispatchEvent(new p.w.Event('input', { bubbles: true })); }; f('rp-Dota_2-partner', 'Partner Contoh'); [...p.d.querySelectorAll('.chip')].find((x) => x.textContent === '2-1').click(); await sleep(30); f('rp-Dota_2-adjust', 'Ward before ten minutes');
  await p.click('[data-report-save="Dota 2"]'); const msg = () => p.d.getElementById('rpMsg-Dota_2').textContent; await p.until(msg); assert.match(msg(), /^Saved on this device\. It is sent when the connection is back\.$/); assert.equal(B.tables.scrim_reports.length, 0); assert.match(p.net(), /2 changes wait/, 'the report and its session'); assert.match(p.text(), /Partner Contoh/, 'and it is in the list');
  p.line(true); assert.ok(await p.until(() => B.tables.scrim_reports.length === 1)); assert.ok(await p.until(() => /Everything is sent/.test(p.net()))); await sleep(300); assert.equal(B.tables.scrim_reports.length, 1); assert.equal(B.tables.scrim_reports[0].data.partner, 'Partner Contoh'); assert.equal((await D.store.keys('outbox')).length, 0); p.close();
});

test('health, support reports and the morning check never reach the device; signing out asks first and empties it', async () => {
  const B = backend(); B.addUser({ ...coach, roles: ['admin', 'readiness_owner'], titles: [] }); put(B, 'wec_matches', match(), 'u-c'); put(B, 'wellbeing_checkins', { id: 'w1', title: 'MLBB', player: 'Pemain A', date: '2027-09-20', origin: 'operational' }, 'u-c'); const D = device(B, coach); const p = await D.open(); await p.until(() => false, 1900);
  const keys = await D.store.keys('copies'); assert.ok(keys.length > 8, keys.join()); assert.doesNotMatch(keys.join(), /wellbeing|readiness|support|daily_status|captures/); assert.doesNotMatch(JSON.stringify(await D.store.all('copies')), /Pemain A/);
  p.line(false); await p.go('#tour-runbook'); p.set('tourT', 'MLBB'); await p.until(() => p.d.querySelector('[data-tick="WM-1|R1"]')); await p.click('[data-tick="WM-1|R1"]'); await p.until(() => /1 change waits/.test(p.net()));
  await p.click('#signOutBtn'); assert.match(p.net(), /1 change not sent yet\. Signing out deletes them/); assert.equal((await D.store.keys('outbox')).length, 1); await p.click('[data-net="stay"]'); assert.match(p.net(), /No internet/);
  await p.click('#signOutBtn'); await p.click('[data-net="out"]'); await p.until(() => false, 200); for (const s of ['copies', 'outbox', 'people']) assert.deepEqual(await D.store.keys(s), [], s); p.close();
});

test('nobody signed in on this device, or another person: no copy is opened', async () => {
  const B = backend(); B.addUser(coach); B.addUser(mate); const D = device(B, coach); const a = await D.open(); await a.until(() => false, 1700); a.close(); D.net.on = false; const E = device(B, mate); const st = { ...E, store: D.store };
  assert.ok(st); const c = B.client(null); c.auth.getSession = async () => ({ data: { session: null } }); const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://hub.example.test/', beforeParse(w) { w.localStorage.setItem('hub-lang', 'en'); w.__HUB_TEST_CLIENT__ = c; w.__HUB_OFFLINE_STORE__ = D.store; } }); await sleep(200); assert.match(dom.window.document.getElementById('main').textContent, /Sign in/); dom.window.close();
});
