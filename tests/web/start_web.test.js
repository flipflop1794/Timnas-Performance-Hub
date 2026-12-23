// V1.64 opening the hub: no connection is said as such (not "no access"), the answer about the AI is remembered so that
// nobody waits for a sleeping function, and a part that loads later can be missing without breaking the page.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { lazyPart, LOST } from '../../src/hub/lazy.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const coach = { id: 'u-c', email: 'c@example.test', password: 'pw', name: 'Coach Contoh', roles: ['title_coach'], titles: ['MLBB'] };
async function open(client, { hash = '', store = {}, lang = 'en', until = /Loading|Memuat/ } = {}) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/${hash}`, beforeParse(w) { w.localStorage.setItem('hub-lang', lang); for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v); w.__HUB_TEST_CLIENT__ = client; } });
  const d = dom.window.document; for (let i = 0; i < 80 && until.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25); await sleep(80);
  return { d, w: dom.window, text: () => d.getElementById('main').textContent };
}

test('the database does not answer: the page says so and offers a new try, in both languages; nobody is told to ask for access', async () => {
  const B = backend(); B.addUser(coach); const c = B.client(coach.id); const from = c.from.bind(c);
  c.from = (t) => (t === 'user_roles' ? { select: () => ({ eq: async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } }), then: (ok) => ok({ data: null, error: { message: 'x' } }) }) } : from(t));
  const p = await open(c); assert.match(p.text(), /No connection to the hub/); assert.doesNotMatch(p.text(), /No access yet|Password/); assert.ok(p.d.getElementById('retryBtn'));
  assert.match((await open(c, { lang: 'id' })).text(), /Tidak ada koneksi ke hub.*Anda tetap masuk.*Coba lagi/s);
});

test('signed in, but the session could not be renewed without a connection: not the sign-in form', async () => {
  const B = backend(); B.addUser(coach); const c = B.client(coach.id); c.auth = { ...c.auth, getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) };
  assert.match((await open(c)).text(), /No connection to the hub/);
});

test('sign-in says what is wrong: only a refused password is called a wrong password', async () => {
  const B = backend(); B.addUser(coach); const c = B.client(null); let error = { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }; const real = c.auth.signInWithPassword;
  const p = await open(c, { until: /^$/ }); const say = async () => { p.d.getElementById('authEmail').value = coach.email; p.d.getElementById('authPw').value = 'pw'; p.d.getElementById('loginForm').dispatchEvent(new p.w.Event('submit', { cancelable: true })); await sleep(40); return p.d.getElementById('authMsg')?.textContent; };
  c.auth.signInWithPassword = async () => ({ data: { session: null }, error });
  assert.equal(await say(), 'No connection. Check it, then try again.'); error = { name: 'AuthApiError', message: 'Request rate limit reached', status: 429 }; assert.match(await say(), /^Too many tries/);
  error = { name: 'AuthRetryableFetchError', message: '{}', status: 503 }; assert.match(await say(), /^The server does not answer/); error = { name: 'AuthApiError', message: 'Invalid login credentials', status: 400 }; assert.equal(await say(), 'Email or password is not correct.');
  c.auth.signInWithPassword = real; await say(); await sleep(300); assert.doesNotMatch(p.text(), /Password/);
});

test('what the AI function can do is remembered: the next start does not wait for it', async () => {
  const B = backend(); B.addUser(coach); const c = B.client(coach.id); let answer; c.functions = { invoke: () => new Promise((ok) => { answer = () => ok({ data: { ai: true, actions: ['plan', 'match_result'] }, error: null }); }) };
  const first = await open(c, { until: /^$/ }); await sleep(300); assert.match(first.text(), /Loading the hub/, 'the very first time it waits'); answer(); await sleep(400); assert.doesNotMatch(first.text(), /Loading the hub/);
  const kept = first.w.localStorage.getItem('hub-ai-answer'); assert.deepEqual(JSON.parse(kept).actions, ['plan', 'match_result']);
  const again = await open(c, { store: { 'hub-ai-answer': kept } }); assert.doesNotMatch(again.text(), /Loading the hub/); assert.ok(again.w.__HUB_PLATFORM__.features.aiPlan && !again.w.__HUB_PLATFORM__.features.coachAiFn);
  // An old answer is not used, and a failed question is not remembered.
  const old = await open(c, { store: { 'hub-ai-answer': JSON.stringify({ ...JSON.parse(kept), at: Date.now() - 8 * 864e5 }) }, until: /^$/ }); await sleep(300); assert.match(old.text(), /Loading the hub/);
  c.functions = { invoke: async () => ({ data: null, error: { message: 'boom' } }) }; const failed = await open(c, { store: { 'hub-ai-answer': kept } }); await sleep(50); assert.equal(failed.w.localStorage.getItem('hub-ai-answer'), null);
});

test('a part that loads later: null while it is on its way, then drawn again; missing: said, and a new try is possible', async () => {
  let go, drawn = 0; const p = lazyPart(() => new Promise((ok) => { go = ok; }), () => { drawn++; }); assert.equal(p.now(), null); assert.equal(p.now(), null); go({ x: 1 }); await sleep(5); assert.deepEqual([p.now(), drawn, p.ready(), p.failed()], [{ x: 1 }, 1, true, false]);
  let n = 0; const q = lazyPart(async () => { if (n++ < 1) throw new Error('gone'); return 'part'; }, () => { drawn++; }); assert.equal(q.now(), null); await sleep(5); assert.ok(q.failed() && q.now() === null && n === 1, 'a page does not ask again and again');
  assert.equal(await q.wait(), 'part'); await assert.rejects(lazyPart(async () => { throw new Error('x'); }).wait(), new RegExp(LOST.slice(0, 30)));
  const w = lazyPart(async () => { throw new Error('x'); }); w.warm(); await sleep(5); assert.equal(w.failed(), false, 'fetching it early may fail quietly');
});
