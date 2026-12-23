// V1.64 backups in the hub: an admin sees whether last night's copy was proven, and is told on My day when it was not.
// Everyone else sees nothing of it. The JSON export holds every table the database has.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { EXPORT_TABLES } from '../../src/core/export_tables.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const admin = { id: 'u-a', email: 'a@example.test', password: 'pw', name: 'Admin', roles: ['admin'], titles: [], staffKey: 'aufa' };
const head = { id: 'u-h', email: 'h@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] };
const world = (hoursAgo = []) => { const B = backend(); [admin, head].forEach((u) => B.addUser(u)); B.tables.ai_usage = []; B.tables.disciplines = []; B.tables.audit_log = [];
  hoursAgo.forEach((h, i) => B.tables.backup_checks.push({ id: i + 1, at: new Date(Date.now() - h * 3600000).toISOString(), tables: 55, rows: 10, bytes: 10, restore_seconds: 12 })); return B; };
async function open(B, who, hash, lang = 'en') {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); w.URL.createObjectURL = (b) => { w.__blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(300); return { d, w, errs, text: () => d.getElementById('main').textContent, panel: () => [...d.querySelectorAll('.panel')].find((p) => /^(Backups|Cadangan data)/.test(p.textContent.trim()))?.textContent || '' };
}

test('proven last night: the date and the time it took; nothing on My day', async () => {
  const B = world([3, 27]); const p = await open(B, admin, 'admin-users'); assert.match(p.panel(), /was restored into an empty database and compared: every row is the same\. That took 12 seconds\./); assert.match(p.panel(), /2 nights in a row/);
  assert.equal(p.d.querySelectorAll('.bk-c i').length, 14); assert.equal(p.d.querySelectorAll('.bk-c i.on').length, 2); assert.doesNotMatch((await open(B, admin, 'today')).text(), /proven backup/); assert.deepEqual(p.errs, []);
});

test('late or never: an admin is told on My day and sees where to look; the Head Coach sees none of it', async () => {
  const late = await open(world([80]), admin, 'today', 'id'); assert.match(late.text(), /Malam tanpa cadangan yang terbukti: 3/);
  const none = world(); const p = await open(none, admin, 'admin-users', 'id'); assert.match(p.panel(), /Belum ada cadangan yang terbukti\. Buka GitHub → Actions/);
  assert.match((await open(none, admin, 'today')).text(), /Nights without a proven backup: 1/); assert.doesNotMatch((await open(none, head, 'today')).text(), /proven backup/);
});

test('before the database update nothing is claimed about backups', async () => {
  const B = world(); B.missing = new Set(['event_reviews', 'roster_checks', 'backup_checks']); const p = await open(B, admin, 'admin-users'); assert.equal(p.panel(), ''); assert.match(p.text(), /Event reviews, roster confirmation, backup check \(V1\.64\)/);
  assert.doesNotMatch((await open(B, admin, 'today')).text(), /proven backup/);
});

test('the JSON export holds every table of the database, and names what it does not hold', async () => {
  const B = world([3]); B.missing = new Set(['pro_games']); B.tables.camp_plans.push({ id: 'CP-1', title: 'MLBB', data: { origin: 'operational' } });
  const p = await open(B, admin, 'admin-users'); p.d.getElementById('adExport').click(); for (let i = 0; i < 60 && !p.w.__blob; i++) await sleep(50);
  const text = await new Promise((ok) => { const r = new p.w.FileReader(); r.onload = () => ok(r.result); r.readAsText(p.w.__blob); }); const out = JSON.parse(text);
  for (const tb of Object.keys(EXPORT_TABLES)) assert.equal(Array.isArray(out[tb]), tb !== 'pro_games', tb); assert.equal(out.camp_plans[0].id, 'CP-1');
  assert.deepEqual(out.not_in_this_file.not_in_this_database_yet, ['pro_games']); assert.ok(out.not_in_this_file.closed_to_every_account.includes('wearable_links'));
});
