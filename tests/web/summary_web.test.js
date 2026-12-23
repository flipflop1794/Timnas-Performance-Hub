// V1.64 the weekly summary written by hand: what is typed shows on the page at once and survives a reload of the hub,
// one tap takes a ready sentence, publishing brings it to leadership, printing and copying work for everyone.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { localDay, shiftDay } from '../../src/core/dates.js';
import { currentWeek } from '../../src/core/week_summary.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const head = { id: 'u-h', email: 'h@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [], staffKey: 'fayad' };
const boss = { id: 'u-l', email: 'l@example.test', password: 'pw', name: 'Leader', roles: ['leadership'], titles: [] };
const WEEK = currentWeek(localDay());
const world = () => { const B = backend(); [head, boss].forEach((u) => B.addUser(u)); const date = shiftDay(WEEK, -5);
  B.tables.scrim_reports.push({ id: 'RP-1', title: 'MLBB', created_by: head.id, created_at: `${date}T01:00:00.000Z`, data: { id: 'RP-1', origin: 'operational', title: 'MLBB', date, by: 'C', partner: 'P', result: { mode: 'wl', won: 3, lost: 1, drawn: 0 }, adjust: 'x', createdAt: `${date}T01:00:00.000Z` } }); return B; };
async function open(B, who, hash, store = {}) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', 'en'); for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v); w.print = () => { w.__printed = (w.__printed || 0) + 1; }; w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => { w.__copied = t; } } }); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(300);
  return { d, w, errs, text: () => d.getElementById('main').textContent, sheet: () => d.querySelector('.sheet').textContent, msg: (id) => d.getElementById(id)?.textContent || '',
    set: (id, v) => { const e = d.getElementById(id); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); }, click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, sel); e.click(); await sleep(80); } };
}

test('written by hand: on the page while typing, kept on the device, published for leadership', async () => {
  const B = world(); const p = await open(B, head, 'brief'); assert.match(p.sheet(), /3-1/); assert.match(p.sheet(), /Draft, not published yet/);
  await p.click('[data-ws-publish]'); assert.match(p.msg('wsMsg'), /Write one sentence about the week first/);
  p.set('ws-h', 'A steady week.'); p.set('ws-l-MLBB', 'Won the decider.'); assert.match(p.sheet(), /A steady week\./); assert.match(p.sheet(), /Won the decider\./);
  await p.click('[data-ws-use="a"]'); assert.match(p.sheet(), /Needs attention/); assert.equal(p.d.getElementById('ws-h').value, 'A steady week.');
  const store = { [`hub-week:${WEEK}`]: p.w.localStorage.getItem(`hub-week:${WEEK}`) }; assert.match(store[`hub-week:${WEEK}`], /steady/);
  const again = await open(B, head, 'brief', store); assert.equal(again.d.getElementById('ws-h').value, 'A steady week.'); assert.match(again.sheet(), /Won the decider\./);
  await again.click('[data-ws-publish]'); assert.match(again.msg('wsTopMsg'), /Published/); assert.equal(again.w.localStorage.getItem(`hub-week:${WEEK}`), null); assert.equal(again.d.querySelector('.ws-form'), null);
  const [r] = B.tables.leadership_briefs; assert.deepEqual([r.data.weekEnding, r.data.headline.text, r.data.publishedBy, r.title], [WEEK, 'A steady week.', 'Fayad', null]); assert.equal(r.data.attention.length, 1);
  const l = await open(B, boss, 'overview'); assert.match(l.text(), /A steady week\./); assert.equal(l.d.querySelector('#briefPanel a').getAttribute('href'), '#brief');
  const read = await open(B, boss, 'brief'); assert.match(read.sheet(), /Published by Fayad/); await read.click('[data-ws-print]'); assert.equal(read.w.__printed, 1);
  await read.click('[data-ws-copy]'); assert.match(read.w.__copied, /^\*Weekly summary, /); assert.match(read.w.__copied, /• \*MLBB\*: 1 session, 3-1\. Won the decider\./); assert.deepEqual([...p.errs, ...again.errs, ...read.errs], []);
});

test('a published page keeps its figures; the Head Coach can change the words later', async () => {
  const B = world(); const p = await open(B, head, 'brief'); p.set('ws-h', 'First.'); await p.click('[data-ws-publish]');
  B.tables.scrim_reports.push({ ...structuredClone(B.tables.scrim_reports[0]), id: 'RP-2', data: { ...B.tables.scrim_reports[0].data, id: 'RP-2' } });
  const q = await open(B, head, 'brief'); assert.match(q.sheet(), /3-1/); await q.click('[data-ws-edit]'); assert.equal(q.d.getElementById('ws-h').value, 'First.'); assert.match(q.sheet(), /6-2/, 'writing again takes the figures of now');
  q.set('ws-h', 'Second.'); await q.click('[data-ws-publish]'); assert.equal(B.tables.leadership_briefs.length, 1); assert.equal(B.tables.leadership_briefs[0].data.headline.text, 'Second.');
});

test('nothing published: leadership sees the figures and is told so; My day asks the Head Coach for it', async () => {
  const B = world(); const l = await open(B, boss, 'brief'); assert.match(l.text(), /has not published this week yet/); assert.match(l.sheet(), /3-1/); assert.equal(l.d.querySelector('.ws-form'), null);
  assert.match((await open(B, head, 'today')).text(), /Weekly summary to write/);
});
