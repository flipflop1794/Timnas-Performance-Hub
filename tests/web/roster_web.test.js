// V1.64 "this roster is right" on the website: the title coach confirms or sends a change, the Head Coach applies it,
// and from then on every page shows the new list.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const coach = { id: 'u-m', email: 'm@example.test', password: 'pw', name: 'Coach Mlbb', roles: ['title_coach'], titles: ['MLBB'] };
const head = { id: 'u-h', email: 'h@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] };
const helper = { id: 'u-a', email: 'a@example.test', password: 'pw', name: 'Assistant', roles: ['assistant_coach'], titles: [] };
const FIVE = ['Pemain Satu', 'Pemain Dua', 'Pemain Tiga', 'Pemain Empat', 'Pemain Lima'];
const world = () => { const B = backend(); [coach, head, helper].forEach((u) => B.addUser(u)); FIVE.forEach((ign, i) => B.tables.roster_players.push({ title: 'MLBB', ign, sort_order: i })); return B; };
async function open(B, who, hash = 'mlbb', lang = 'en') {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(300);
  return { d, w, errs, text: () => d.getElementById('main').textContent, line: () => d.querySelector('.rc')?.textContent || '', squad: () => [...d.querySelectorAll('ul.people')][0].textContent,
    click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, sel); e.click(); await sleep(80); } };
}

test('a title coach confirms the roster with one tap, or writes the change; the Head Coach applies it', async () => {
  const B = world(); const p = await open(B, coach);
  assert.match(p.line(), /Nobody has confirmed this roster yet/); await p.click('[data-rc-ok]');
  const row = B.tables.roster_checks[0]; assert.deepEqual([row.id, row.title, row.data.ok, row.data.by], ['mlbb', 'MLBB', true, 'Coach Mlbb']); assert.deepEqual(row.data.names, FIVE);
  assert.match(p.line(), /Roster is right.*Confirmed by Coach Mlbb/); assert.equal(p.d.querySelector('[data-rc-ok]'), null);
  // A change: he may not edit the roster itself, so it waits for the Head Coach.
  await p.click('[data-rc-edit]'); assert.equal(p.d.getElementById('rcNames').value, FIVE.join('\n')); assert.match(p.line(), /The Head Coach or an admin applies the change/);
  p.d.getElementById('rcNames').value = [...FIVE.slice(0, 4), 'Pemain Baru'].join('\n'); await p.click('[data-rc-save]');
  assert.match(p.line(), /Change waiting.*in Pemain Baru; out Pemain Lima/); assert.equal(p.d.querySelector('[data-rc-apply]'), null); assert.match(p.squad(), /Pemain Lima/);
  const boss = await open(B, head, 'today'); assert.match(boss.text(), /Roster changes to apply/);
  const b = await open(B, head); await b.click('[data-rc-apply]');
  assert.deepEqual(B.tables.roster_players.filter((r) => r.title === 'MLBB').sort((x, y) => x.sort_order - y.sort_order).map((r) => r.ign), [...FIVE.slice(0, 4), 'Pemain Baru']);
  assert.match(b.squad(), /Pemain Baru/); assert.doesNotMatch(b.squad(), /Pemain Lima/); assert.match(b.line(), /Roster is right.*Coach Mlbb/);
  await sleep(400); assert.match(p.squad(), /Pemain Baru/, 'the coach sees it without a reload'); assert.deepEqual([...p.errs, ...b.errs], []);
});

test('an assistant coach reads the state but cannot answer for the team; the Head Coach changes a roster directly', async () => {
  const B = world(); const a = await open(B, helper); assert.match(a.line(), /Nobody has confirmed/); assert.equal(a.d.querySelector('[data-rc-ok],[data-rc-edit]'), null);
  const b = await open(B, head); await b.click('[data-rc-edit]'); b.d.getElementById('rcNames').value = 'Pemain Satu\nPemain Dua'; await b.click('[data-rc-save]');
  assert.equal(B.tables.roster_players.filter((r) => r.title === 'MLBB').length, 2); assert.match(b.line(), /Confirmed by Head Coach/); assert.doesNotMatch(b.squad(), /Pemain Tiga/);
  await b.click('[data-rc-edit]'); b.d.getElementById('rcNames').value = '  '; await b.click('[data-rc-save]'); assert.match(b.line(), /at least one player/);
  // The first save comes back as new data and redraws the page: what is wrong with the form is still there.
  await sleep(400); assert.match(b.line(), /at least one player/); assert.equal(b.d.getElementById('rcNames').value, '  '); await b.click('[data-rc-close]'); assert.equal(b.d.getElementById('rcNames'), null);
});

test('before the database update there is no line that could not be saved', async () => {
  const B = world(); delete B.tables.roster_checks; delete B.tables.event_reviews; B.missing = new Set(['roster_checks', 'event_reviews']);
  const p = await open(B, coach); assert.equal(p.d.querySelector('.rc'), null); assert.match(p.squad(), /Pemain Satu/); assert.deepEqual(p.errs, []);
});
