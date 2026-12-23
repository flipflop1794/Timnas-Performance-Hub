// V1.64 Tournament → Event review on the website: a title coach writes his team's review, the Head Coach sees it live,
// the agreed changes are ticked off; without the database update the review stays on the device.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { localDay, shiftDay } from '../../src/core/dates.js';
import { playedEvents } from '../../src/core/season.js';
import { reviewToDo } from '../../src/core/event_review.js';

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
const other = { id: 'u-p', email: 'p@example.test', password: 'pw', name: 'Coach Pubg', roles: ['title_coach'], titles: ['PUBG Mobile'] };
const head = { id: 'u-h', email: 'h@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] };
const world = () => { const B = backend(); [coach, other, head].forEach((u) => B.addUser(u)); return B; };
async function open(B, who, { hash = 'tour-review', lang = 'en', store = {} } = {}) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); w.navigator.clipboard = { writeText: async (t) => { w.__copied = t; } }; } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(200);
  return { d, w, errs, text: () => d.getElementById('main').textContent, msg: () => d.getElementById('rvMsg')?.textContent || '',
    set: (id, v) => { const e = d.getElementById(id); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); },
    click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, sel); e.click(); await sleep(80); },
    go: async (h) => { w.location.hash = h; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await sleep(60); } };
}
const EVENT = playedEvents(localDay(), ['MLBB'])[0]; // an event the MLBB team has played
// A later event of another title may be the newest one: show the one this file is about.
const pickEvent = async (p) => { const e = p.d.getElementById('rvEvent'); if (!e) return; e.value = EVENT.id; e.dispatchEvent(new p.w.Event('change', { bubbles: true })); await sleep(60); };
const ID = `${EVENT.id}--mlbb`; const AGO = shiftDay(localDay(), -1);

test('a title coach writes his review: a draft is kept, a finished one needs a name and a day, the Head Coach sees it live', async () => {
  const B = world(); const p = await open(B, coach); const boss = await open(B, head); await pickEvent(boss);
  // One team: no scoreboard, no picker; the result is already there.
  assert.match(p.text(), new RegExp(EVENT.name)); assert.equal(p.d.querySelector('.rv-teams'), null); assert.doesNotMatch(p.text(), /stays on this device/);
  assert.equal(p.d.getElementById('rv-mlbb-path').value, EVENT.paths?.MLBB?.en || '');
  assert.equal(boss.d.querySelectorAll('.rv-teams button').length, EVENT.titles.length);
  p.set('rv-mlbb-w0', 'Calm in the last game'); await p.click('[data-rv-goal="above"]');
  assert.equal(p.d.querySelector('[data-rv-goal="above"]').getAttribute('aria-pressed'), 'true');
  await p.click('[data-rv-save="done"]'); assert.match(p.msg(), /at least one thing that changes/); assert.equal(p.d.getElementById('rv-mlbb-w0').value, 'Calm in the last game', 'nothing typed is lost');
  p.set('rv-mlbb-c0', 'Arrive two days earlier'); await p.click('[data-rv-save="done"]'); assert.match(p.msg(), /needs a name/);
  await p.click('[data-rv-save="draft"]'); assert.match(p.msg(), /Draft saved/); assert.equal(B.tables.event_reviews[0].data.status, 'draft');
  p.set('rv-mlbb-n0', 'Coach Mlbb'); p.set('rv-mlbb-d0', AGO); await p.click('[data-rv-save="done"]');
  const row = B.tables.event_reviews[0]; assert.deepEqual([row.id, row.title, row.data.status, row.data.goal, row.data.by, row.data.change[0].by], [ID, 'MLBB', 'done', 'above', 'Coach Mlbb', AGO]);
  assert.match(p.text(), /Written by Coach Mlbb/); assert.equal(p.d.getElementById('rvForm'), null); assert.equal(p.w.localStorage.getItem(`hub-review:${ID}`), null);
  // The Head Coach, on another device, without reloading: the change is late and can be ticked off.
  await sleep(400); await boss.click('[data-rv-title="MLBB"]'); assert.match(boss.text(), /Arrive two days earlier/); assert.match(boss.text(), /Late/); assert.doesNotMatch(boss.text(), /Changes still open/, 'its own changes are not listed twice');
  await boss.click('[data-rv-title="PUBG Mobile"]'); assert.match(boss.text(), /Changes still open/); await boss.click('[data-rv-title="MLBB"]');
  await boss.click('[data-rv-tick]'); assert.ok(B.tables.event_reviews[0].data.change[0].doneAt); await boss.click('[data-rv-title="PUBG Mobile"]'); assert.doesNotMatch(boss.text(), /Changes still open/); assert.equal(B.tables.event_reviews[0].created_by, coach.id);
  // Copied for the group: no names.
  await p.click('[data-rv-copy]'); assert.match(p.w.__copied, /Arrive two days earlier/); assert.doesNotMatch(p.w.__copied, /Coach Mlbb/);
  // Editing starts from what was saved, and can be left without changing anything.
  await p.click('[data-rv-edit]'); assert.equal(p.d.getElementById('rv-mlbb-c0').value, 'Arrive two days earlier'); p.set('rv-mlbb-w1', 'x'); await p.click('[data-rv-close]'); assert.equal(p.d.getElementById('rvForm'), null); assert.equal(B.tables.event_reviews[0].data.worked.length, 1);
  assert.deepEqual([...p.errs, ...boss.errs], []);
});

test('another title does not see the review; My day asks for the missing one, then for the change that is due', async () => {
  const B = world(); const due = reviewToDo([], ['MLBB'], localDay());
  const day = await open(B, coach, { hash: 'today' });
  if (due) assert.match(day.text(), /Event review not written yet/); else assert.doesNotMatch(day.text(), /Event review not written yet/);
  B.tables.event_reviews.push({ id: ID, title: 'MLBB', created_by: coach.id, created_at: new Date().toISOString(), data: { id: ID, origin: 'operational', eventId: EVENT.id, event: EVENT.name, title: 'MLBB', finish: 'gold', goal: 'met', path: 'x', worked: ['Secret plan'], change: [{ text: 'A change', who: 'Coach Mlbb', by: AGO }], next: '', status: 'done', by: 'Coach Mlbb', at: `${AGO}T01:00:00.000Z`, doneAt: `${AGO}T01:00:00.000Z` } });
  const again = await open(B, coach, { hash: 'today' }); assert.doesNotMatch(again.text(), /Event review not written yet/); assert.match(again.text(), /Changes from the event review to finish/);
  const q = await open(B, other); assert.doesNotMatch(q.text(), /Secret plan/); assert.equal(q.d.querySelector('#rvForm').dataset.title, 'PUBG Mobile');
});

test('lines of the scrim reports go into the review with one tap; only three lines fit', async () => {
  const B = world(); const rep = (i, worked, adjust) => ({ id: `RP-${i}`, title: 'MLBB', created_by: coach.id, created_at: `${EVENT.start}T01:00:00.000Z`, data: { id: `RP-${i}`, origin: 'operational', title: 'MLBB', date: shiftDay(EVENT.start, -i - 1), by: 'Coach Mlbb', partner: 'P', result: { mode: 'wl', won: 1, lost: 0, drawn: 0 }, worked, adjust, createdAt: `${EVENT.start}T01:00:00.000Z` } });
  B.tables.scrim_reports.push(rep(1, 'Early rotation', 'Talk less'), rep(2, 'Bans were right', 'Slow the last fight'), rep(3, '', 'Turn earlier'), rep(4, '', 'One caller'));
  const p = await open(B, coach); assert.match(p.text(), /From your scrim reports/);
  await p.click('[data-rv-use="w"]'); assert.equal(p.d.getElementById('rv-mlbb-w0').value, 'Early rotation');
  for (const b of [...p.d.querySelectorAll('[data-rv-use="c"]')]) { b.click(); await sleep(20); }
  assert.deepEqual([0, 1, 2].map((i) => p.d.getElementById(`rv-mlbb-c${i}`).value), ['Talk less', 'Slow the last fight', 'Turn earlier']); assert.match(p.msg(), /Only 3 lines/);
});

test('before the database update: the review stays on this device, survives a reload and can be copied; text in Bahasa', async () => {
  const B = world(); delete B.tables.event_reviews; B.missing = new Set(['event_reviews']);
  const p = await open(B, coach, { lang: 'id' }); assert.match(p.text(), /tersimpan di perangkat ini/); assert.match(p.d.getElementById('tabs').textContent, /Tim saya|My team|Persiapan/);
  p.set('rv-mlbb-w0', 'Tenang di game terakhir'); p.set('rv-mlbb-c0', 'Datang dua hari lebih awal'); p.set('rv-mlbb-n0', 'Coach Mlbb'); p.set('rv-mlbb-d0', shiftDay(localDay(), 9));
  const kept = p.w.localStorage.getItem(`hub-review:${ID}`); assert.ok(kept, 'kept while typing');
  const q = await open(B, coach, { lang: 'id', store: { [`hub-review:${ID}`]: kept } }); assert.equal(q.d.getElementById('rv-mlbb-c0').value, 'Datang dua hari lebih awal');
  await q.click('[data-rv-save="done"]'); assert.match(q.msg(), /Tersimpan di perangkat ini/); assert.ok(q.w.localStorage.getItem(`hub-review:${ID}`));
  await q.click('[data-rv-copy]'); assert.match(q.w.__copied, /Evaluasi event/); assert.match(q.w.__copied, /Datang dua hari lebih awal/); assert.deepEqual(q.errs, []);
});
