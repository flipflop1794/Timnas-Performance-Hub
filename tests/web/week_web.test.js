// V1.64 the week of a team on the website: a title coach sees how far his week is, the Head Coach copies a message for
// one team's group or one line per team for the coaches; people who only read get no board.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { localDay } from '../../src/core/dates.js';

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
const boss = { id: 'u-l', email: 'l@example.test', password: 'pw', name: 'Leader', roles: ['leadership'], titles: [] };
const DAY = localDay();
const world = () => { const B = backend(); [coach, head, boss].forEach((u) => B.addUser(u));
  for (const n of [1, 2]) B.tables.scrim_reports.push({ id: `RP-${n}`, title: 'MLBB', created_by: coach.id, created_at: `${DAY}T01:00:00.000Z`, data: { id: `RP-${n}`, origin: 'operational', title: 'MLBB', date: DAY, by: 'Coach Mlbb', partner: 'P', result: { mode: 'wl', won: 1, lost: 0, drawn: 0 }, adjust: 'x', createdAt: `${DAY}T01:00:00.000Z`, ...(n === 1 ? { minutes: 90, effort: 5 } : {}) } });
  return B; };
async function open(B, who, hash, lang = 'en') {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => { w.__copied = t; } } }); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(300); return { d, w, errs, text: () => d.getElementById('main').textContent };
}

test('a title coach: how many of the four reports are in, and what the reports still miss', async () => {
  const c = await open(world(), coach, 'today'); const p = [...c.d.querySelectorAll('.panel')].find((x) => /^This week: MLBB/.test(x.textContent.trim()));
  assert.ok(p); assert.match(p.textContent, /2 of 4 scrim reports/); assert.match(p.textContent, /1 report without minutes and effort/); assert.equal(p.querySelectorAll('.wk-c i').length, 4); assert.equal(p.querySelectorAll('.wk-c i.on').length, 2);
  assert.doesNotMatch(c.text(), /Scrim reports today/, 'the same thing is not said twice'); assert.deepEqual(c.errs, []);
});

test('the Head Coach copies a message per team and a summary; no name in either; leadership has no board', async () => {
  const B = world(); const h = await open(B, head, 'reports-all', 'id'); assert.match(h.text(), /Minggu ini, per tim/); assert.equal(h.d.querySelectorAll('.wk-l li').length, 7);
  h.d.querySelector('[data-wk-one="MLBB"]').click(); await sleep(60);
  assert.match(h.w.__copied, /^\*MLBB, minggu /); assert.match(h.w.__copied, /⬜ Laporan scrim: 2 dari 4/); assert.match(h.w.__copied, /https:\/\/hub\.example\.test\/#mlbb-reports$/); assert.doesNotMatch(h.w.__copied, /Coach/); assert.match(h.d.getElementById('wkCopyMsg').textContent, /tempel di grup MLBB/);
  h.d.querySelector('[data-wk-all]').click(); await sleep(60); assert.equal(h.w.__copied.split('\n').length, 8); assert.match(h.w.__copied, /MLBB: 2 dari 4 laporan/);
  const l = await open(B, boss, 'reports-all'); assert.doesNotMatch(l.text(), /This week, per team/); const c = await open(B, coach, 'reports-all'); assert.doesNotMatch(c.text(), /This week, per team/);
});
