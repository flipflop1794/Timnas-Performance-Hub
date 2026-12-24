// V1.65 check 17 in a real browser: the hub is opened, used and synced with the network switched off.
//   node tools/offline_check.mjs [folder for pictures]
// Needs Playwright with Chromium (not a dependency of the hub). The website is built and served here with the headers of
// vercel.json; the database is the stand-in of the tests (tests/web/fake-supabase.js), so nothing real is touched.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { backend } from '../tests/web/fake-supabase.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url)); const pics = process.argv[2]; if (pics) mkdirSync(pics, { recursive: true });
const API = 'https://offline-check.supabase.co';
const build = () => execFileSync(process.execPath, ['tools/build.mjs', '--web'], { cwd: root, env: { ...process.env, HUB_LOCAL_STACK: '', SUPABASE_URL: API, SUPABASE_ANON_KEY: 'sb_publishable_offline_check' } });
build();

// ---------------------------------------------------------------- the website, with the live site's headers
const rules = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers.map((h) => ({ re: new RegExp(`^${h.source}$`), headers: h.headers }));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
const server = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname; const f = join(root, 'dist-web', p === '/' ? 'index.html' : decodeURIComponent(p)); for (const x of rules) if (x.re.test(p)) for (const h of x.headers) if (h.key !== 'Strict-Transport-Security') r.setHeader(h.key, h.value);
  if (f.includes('..') || !existsSync(f) || !statSync(f).isFile()) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', TYPE[extname(f)] || 'application/octet-stream'); return r.end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const SITE = `http://127.0.0.1:${server.address().port}/`;

// ---------------------------------------------------------------- the stand-in database, spoken to over HTTP
const B = backend(); B.addUser({ id: 'u-1', email: 'coach@example.test', password: 'contoh-1234', name: 'Coach Contoh', roles: ['title_coach'], titles: ['MLBB'] }); B.addUser({ id: 'u-2', email: 'dua@example.test', password: 'x', name: 'Coach Dua', roles: ['head_coach'], titles: [] });
const put = (table, data) => { const at = new Date(Date.now() - 6e4).toISOString(); B.tables[table].push({ id: data.id, title: data.title, data: { origin: 'operational', by: 'Coach Dua', at, ...data }, created_by: 'u-2', created_at: at, updated_by: 'u-2', updated_at: at }); };
['Pemain A', 'Pemain B', 'Pemain C', 'Pemain D', 'Pemain E'].forEach((ign, i) => B.tables.roster_players.push({ title: 'MLBB', ign, sort_order: i }));
put('wec_matches', { id: 'WM-1', title: 'MLBB', event: 'sea-2027', date: '2027-09-20', time: '14:00', opponent: 'Philippines', format: 'Bo3', stage: 'Group A', done: {}, games: [], result: null });
const live = { on: true }; const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const session = (id) => { const now = Math.floor(Date.now() / 1000); return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp: now + 3600, role: 'authenticated', session_id: 's' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: `r-${id}`, user: { id, aud: 'authenticated', email: B.users.find((u) => u.id === id).email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }; };
async function answer(route) {
  if (!live.on) return route.abort('internetdisconnected');
  const q = route.request(); const u = new URL(q.url()); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }; const send = (status, x) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: x === undefined ? '' : JSON.stringify(x) });
  if (q.method() === 'OPTIONS') return send(200, {});
  if (u.pathname === '/auth/v1/token') { const b = q.postDataJSON(); if (u.searchParams.get('grant_type') === 'refresh_token') return send(200, session(b.refresh_token.slice(2))); const w = B.users.find((x) => x.email === b.email && x.password === b.password); return w ? send(200, session(w.id)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
  if (u.pathname.startsWith('/auth/v1/logout')) return send(204);
  if (!u.pathname.startsWith('/rest/v1/') || u.pathname.startsWith('/rest/v1/rpc/')) return send(404, { message: 'not here' });
  let uid = null; try { uid = JSON.parse(Buffer.from((q.headers().authorization || '').split('.')[1], 'base64url').toString()).sub; } catch { /* nobody signed in */ }
  const t = B.client(uid).from(u.pathname.slice(9)); const m = q.method(); const body = m === 'POST' || m === 'PATCH' ? q.postDataJSON() : null; let x = m === 'POST' ? (/merge-duplicates/.test(q.headers().prefer || '') ? t.upsert(body, { onConflict: u.searchParams.get('on_conflict') || 'id' }) : t.insert(body)) : m === 'PATCH' ? t.update(body) : m === 'DELETE' ? t.delete() : t.select();
  for (const [k, v] of u.searchParams) if (/^(eq|gte)\./.test(v)) x = v.startsWith('eq.') ? x.eq(k, v.slice(3)) : x.gte(k, v.slice(4)); const from = Number(u.searchParams.get('offset') || 0); if (u.searchParams.get('limit')) x = x.range(from, from + Number(u.searchParams.get('limit')) - 1);
  if (m !== 'GET' && u.searchParams.get('select')) x = x.select(); const { data, error } = await x; if (error) return send(error.code === '23505' ? 409 : error.code === 'PGRST205' ? 404 : 403, error); return send(m === 'POST' ? 201 : 200, data ?? []);
}

// ---------------------------------------------------------------- the check
const browser = await chromium.launch(); const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const context = await browser.newContext({ ...phone, locale: 'id-ID' }); await context.route(`${API}/**`, answer); await context.routeWebSocket(/^wss:/, (ws) => ws.close());   // nothing leaves this machine
  const errors = []; const steps = [];
const step = (s) => { steps.push(s); console.log(`ok  ${s}`); }; const line = async (on) => { live.on = on; await context.setOffline(!on); };
const page = async (hash = '') => { const p = await context.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(`${SITE}${hash}`, { timeout: 15000 }); return p; };
const says = (p, text) => p.waitForFunction((t) => new RegExp(t).test(document.body.innerText), text, { timeout: 12000 }); const pic = async (p, name) => { if (pics) await p.screenshot({ path: join(pics, `${name}.png`) }); };
const match = () => B.tables.wec_matches[0].data;
try {
  let p = await page(); await p.fill('#authEmail', 'coach@example.test'); await p.fill('#authPw', 'contoh-1234'); await p.click('button[type=submit]'); await says(p, 'Coach Contoh'); step('signed in with internet');
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 }); await p.waitForTimeout(2500); step('the hub has stored its own files by itself');
  await p.goto(`${SITE}#tour-runbook`); await says(p, 'Perangkat ini siap'); await p.selectOption('#tourT', 'MLBB'); await says(p, 'Filipina'); await p.click('#main details.howto summary'); await p.click('[data-net="fill"]'); await p.waitForFunction(() => /(\d+) dari \1 gambar hero/.test(document.body.innerText), null, { timeout: 60000 }); step(`"Siapkan perangkat ini": ${/\d+ dari \d+ gambar hero/.exec(await p.innerText('#main'))[0]}`); await pic(p, '1-siap'); await p.close();

  await line(false); p = await page('#tour-runbook'); await says(p, 'Tanpa internet'); step('network off: the hub opens from the device'); await pic(p, '2a-tanpa-internet'); await p.selectOption('#tourT', 'MLBB'); await says(p, 'Filipina');
  await p.click('[data-tick="WM-1|R1"]'); await says(p, '1 perubahan menunggu'); await p.selectOption('#wrR-WM-1', 'won'); await p.fill('#wrS-WM-1', '2-1'); await p.click('[data-wm-result="WM-1"]'); await says(p, '2-1'); assert.deepEqual(match().done, {}); step('network off: a checklist item ticked and a result entered'); await pic(p, '2-tanpa-internet');
  await p.click('[data-mday-again="WM-1"]'); await p.fill('#wrS-WM-1', '2-0'); await p.click('[data-wm-result="WM-1"]'); await says(p, '2-0'); await p.click('[data-mday-again="WM-1"]'); await p.fill('#wrS-WM-1', '2-1'); await p.click('[data-wm-result="WM-1"]'); await says(p, '2-1');
  await p.click('[data-mday-edit="WM-1"]'); await p.fill('#weS-WM-1', 'Grup B'); await p.click('[data-mday-save="WM-1"]'); await says(p, 'Grup B'); await p.click('[data-series="WM-1"]'); await p.waitForSelector('#gnSave');
  await p.selectOption('#gnOut', 'won'); await p.fill('#gnW', 'lord'); await p.fill('#gnA', 'ban Fanny'); await p.click('#gnSave'); await says(p, 'ban Fanny'); await p.click('[data-mday-note="WM-1|1"]'); await p.fill('#gfA', 'ban Ling'); await p.click('[data-mday-notesave="WM-1|1"]'); await says(p, 'ban Ling'); assert.deepEqual(match().games, []); step('network off: the result, the match and a note between games put right'); await pic(p, '2c-koreksi');
  for (const [h, t] of [['mlbb-model', 'MLBB'], ['pel-plan', '.'], ['players?t=MLBB&p=Pemain%20A', 'Pemain A'], ['guide', '.'], ['comp-card', '.'], ['mlbb-reports', '.']]) { await p.goto(`${SITE}#${h}`); await says(p, t); assert.doesNotMatch(await p.innerText('#main'), /tidak bisa dimuat|could not be loaded|Something failed/i, h); } step('network off: model page, athlete page, guide, opponent card and report form open');
  await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token')); const s = JSON.parse(localStorage.getItem(k)); s.expires_at -= 7200; localStorage.setItem(k, JSON.stringify(s)); }); await p.close();
  const t0 = Date.now(); p = await page('#tour-runbook'); await says(p, '1 perubahan menunggu'); step(`closed, two hours later, still no network: opens in ${((Date.now() - t0) / 1000).toFixed(1)} s, the sign-in has run out, nothing is lost`);

  B.tables.wec_matches[0].data = { ...match(), time: '15:00', done: { R3: { by: 'Coach Dua', at: '2027-09-20T05:00:00.000Z' } } }; B.tables.wec_matches[0].updated_at = new Date().toISOString(); await line(true);
  await p.waitForFunction(() => /Semua sudah terkirim/.test(document.body.innerText), null, { timeout: 40000 }); assert.deepEqual(Object.keys(match().done).sort(), ['R1', 'R3']); assert.equal(match().time, '15:00'); assert.equal(match().result.score, '2-1'); assert.equal(match().stage, 'Grup B'); assert.deepEqual(match().games.map((g) => g.adjust), ['ban Ling']); step('network back: sent and joined with what a colleague saved meanwhile'); await pic(p, '3-terkirim');

  // Two people note a different time for the same match: nobody is overwritten.
  put('wec_matches', { id: 'WM-2', title: 'MLBB', event: 'sea-2027', date: '2027-09-21', time: '10:00', opponent: 'Malaysia', format: 'Bo3', stage: 'Group A', done: {}, games: [], result: null }); B.notify('wec_matches'); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForSelector('#wrR-WM-2', { timeout: 12000 }); await line(false); await says(p, 'Tanpa internet');
  await p.selectOption('#wrR-WM-2', 'won'); await p.fill('#wrS-WM-2', '2-1'); await p.click('[data-wm-result="WM-2"]'); await says(p, '1 perubahan menunggu'); const second = () => B.tables.wec_matches[1]; second().data = { ...second().data, stage: 'Group B', result: { result: 'won', score: '2-0', by: 'Coach Dua', at: new Date().toISOString() } }; second().updated_at = new Date().toISOString(); await line(true);
  await says(p, 'menunggu keputusan Anda'); assert.equal(second().data.result.score, '2-0'); await p.click('[data-net="open"]'); await p.evaluate(() => window.scrollTo(0, 0)); await pic(p, '4-keputusan'); await p.click('[data-net^="mine|"]'); await p.waitForFunction(() => !/keputusan/.test(document.getElementById('net').innerText)); await p.waitForTimeout(300); assert.equal(second().data.result.score, '2-1'); assert.equal(second().data.stage, 'Group B'); step('two different results: both are shown, the person decides, the rest stays');

  // An update of the website: the newest page at once, and also the next time without a connection.
  const dist = (f, from, to) => { const x = join(root, 'dist-web', f); const s = readFileSync(x, 'utf8'); assert.ok(from.test(s)); writeFileSync(x, s.replace(from, to)); }; dist('index.html', /<meta name="robots"/, '<meta name="edition" content="2"><meta name="robots"'); dist('sw.js', /"version":"/, '"version":"2');
  const edition = () => p.evaluate(() => document.querySelector('meta[name=edition]')?.content || '1');
  const worker = () => p.evaluate(async () => { const w = (await navigator.serviceWorker.ready).active; return new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data.version); setTimeout(() => ok(''), 1000); w.postMessage('ask', [c.port2]); }); });
  await p.close(); p = await page(); await says(p, 'Coach Contoh'); assert.equal(await edition(), '2'); for (let i = 0; i < 40 && !(await worker()).startsWith('2'); i++) await p.waitForTimeout(250); await p.waitForTimeout(500);
  assert.equal(await p.evaluate(async () => { const f = (await (await fetch('/sw.js')).text()).match(/\/assets\/model_ui-\w+\.js/)[0]; return (await fetch(f)).ok; }), true); await p.close();
  await line(false); p = await page(); await says(p, 'Tanpa internet'); assert.equal(await edition(), '2'); await line(true); step('an update arrives at once, and is what opens without a connection the next time');

  await p.click('#signOutBtn'); await p.waitForSelector('#authEmail', { timeout: 15000 }); const left = await p.evaluate(async () => { const d = await new Promise((ok) => { const r = indexedDB.open('hub-offline'); r.onsuccess = () => ok(r.result); }); return Promise.all(['copies', 'outbox', 'people'].map((s) => new Promise((ok) => { const r = d.transaction(s).objectStore(s).count(); r.onsuccess = () => ok(r.result); }))); }); assert.deepEqual(left, [0, 0, 0]); step('signed out: nothing is left on the device');
  assert.deepEqual(errors, []); step('no script error on any page'); console.log(`\n${steps.length} steps passed.`);
} catch (e) { console.error(`\nFAILED after ${steps.length} steps: ${e.message}`, errors); if (pics) for (const p of context.pages()) await p.screenshot({ path: join(pics, 'failed.png') }).catch(() => {}); process.exitCode = 1; } finally { await browser.close(); server.close(); }
