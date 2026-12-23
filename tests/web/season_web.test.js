// V1.64 Tournament → Season calendar on the website: the Head Coach adds an event and every countdown follows on the
// other screens without a reload; coaches read it; an event is cancelled with two taps; the SEA Games entries are kept.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { localDay, shiftDay, niceDay } from '../../src/core/dates.js';
import { SEA_EVENTS } from '../../src/core/milestones.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const coach = { id: 'u-m', email: 'm@example.test', password: 'pw', name: 'Coach Cs', roles: ['title_coach'], titles: ['CS2'] };
const head = { id: 'u-h', email: 'h@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] };
const donny = { id: 'u-d', email: 'd@example.test', password: 'pw', name: 'Assistant', roles: ['assistant_coach'], titles: [] };
const world = () => { const B = backend(); [coach, head, donny].forEach((u) => B.addUser(u)); return B; };
async function open(B, who, { hash = 'tour-season', lang = 'en' } = {}) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(200);
  return { d, w, errs, text: () => d.getElementById('main').textContent, msg: (id) => d.getElementById(id)?.textContent || '',
    set: (id, v) => { const e = d.getElementById(id); assert.ok(e, id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); },
    click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, sel); e.click(); await sleep(80); } };
}
const setting = (B) => B.tables.app_config.find((r) => r.key === 'season')?.data;
const START = shiftDay(localDay(), 5), END = shiftDay(localDay(), 8);

test('the Head Coach adds an event: checked, saved, and the countdown of a coach moves to it without a reload', async () => {
  const B = world(); const boss = await open(B, head); const other = await open(B, coach, { hash: 'overview' }); assert.doesNotMatch(other.text(), /Test Nations Cup/);
  await boss.click('[data-sn-edit="+"]'); boss.set('snName', 'Test Nations Cup'); boss.set('snStart', START); boss.set('snEnd', END); boss.set('snPlace', 'Hanoi'); boss.set('snT5', true);
  await boss.click('[data-sn-save]'); assert.match(boss.msg('snMsg'), /link where these days are published/); assert.equal(boss.d.getElementById('snName').value, 'Test Nations Cup', 'nothing typed is lost'); assert.equal(setting(B), undefined);
  boss.set('snSource', 'https://example.org/cup'); await boss.click('[data-sn-save]');
  const e = setting(B).events[0]; assert.deepEqual([e.name, e.start, e.end, e.titles, e.by], ['Test Nations Cup', START, END, ['CS2'], 'Head Coach']);
  assert.match(boss.text(), /Test Nations Cup/); assert.match(boss.text(), /5 days to go/); assert.match(boss.text(), /Changed by Head Coach/); assert.equal(boss.d.getElementById('snForm'), null);
  await sleep(400); assert.match(other.d.querySelector('.season').textContent, /Test Nations Cup/); assert.equal(other.d.querySelector('.sn-days b').textContent, '5');
  assert.deepEqual([...boss.errs, ...other.errs], []);
});

test('an event is moved, then cancelled with two taps, then put back; a built-in event can return to its own days', async () => {
  const B = world(); const p = await open(B, head); const first = p.d.querySelector('.cal [data-sn-edit]').dataset.snEdit;
  await p.click(`[data-sn-edit="${first}"]`); const before2 = p.d.getElementById('snStart').value; assert.ok(p.d.getElementById('snName').value); p.set('snStart', START); p.set('snEnd', END); await p.click('[data-sn-save]');
  assert.equal(setting(B).events[0].id, first); assert.match(p.text(), /5 days to go/);
  await p.click(`[data-sn-edit="${first}"]`); await p.click('[data-sn-cancel]'); assert.match(p.d.querySelector('[data-sn-cancel]').textContent, /Sure\?/); assert.equal(setting(B).events[0].cancelled, undefined, 'one tap changes nothing');
  await p.click('[data-sn-cancel]'); assert.equal(setting(B).events[0].cancelled, true); assert.match(p.text(), /Cancelled/);
  await p.click(`[data-sn-edit="${first}"]`); await p.click('[data-sn-cancel]'); assert.equal(setting(B).events[0].cancelled, undefined);
  await p.click(`[data-sn-edit="${first}"]`); await p.click('[data-sn-undo]'); assert.equal(setting(B).events.length, 0); await p.click(`[data-sn-edit="${first}"]`); assert.equal(p.d.getElementById('snStart').value, before2);
  assert.deepEqual(p.errs, []);
});

test('SEA Games entries: 13 events, the decision and the person in charge are kept; a coach reads them and changes nothing', async () => {
  const B = world(); const p = await open(B, head, { lang: 'id' }); assert.equal(p.d.querySelectorAll('#snSea tbody tr').length, SEA_EVENTS.length); assert.match(p.text(), /0 dari 13 sudah diputuskan, 5 punya halaman/);
  p.set('snE-hok-men', 'enter'); p.set('snO-hok-men', 'Staf A'); p.set('snE-gran-turismo', 'skip'); await p.click('[data-sn-entries]'); assert.match(p.msg('snEMsg'), /Tersimpan/);
  assert.deepEqual(setting(B).entries, { 'hok-men': { state: 'enter', owner: 'Staf A' }, 'gran-turismo': { state: 'skip', owner: '' } }); assert.match(p.text(), /2 dari 13 sudah diputuskan/);
  const c = await open(B, coach, { lang: 'id' }); assert.match(c.text(), /Kalender musim/); assert.match(c.text(), /Staf A/); assert.match(c.text(), /Tidak ikut/); assert.equal(c.d.querySelectorAll('[data-sn-edit],[data-sn-entries],#snSea select').length, 0);
  const a = await open(B, donny); assert.equal(a.d.querySelectorAll('[data-sn-edit]').length, 0, 'assistant coaches read it: the database keeps it for the Head Coach and admins');
  // A field without text is still shown on a phone.
  assert.equal([...p.d.querySelectorAll('#snSea td.nil')].filter((x) => x.querySelector('input')).length, 0); assert.deepEqual([...p.errs, ...c.errs, ...a.errs], []);
});

test('before the database update the calendar is read only and says so', async () => {
  const B = world(); B.missing = new Set(['event_reviews', 'roster_checks', 'backup_checks']); const p = await open(B, head);
  assert.match(p.text(), /after the V1\.64 database update/); assert.equal(p.d.querySelectorAll('[data-sn-edit]').length, 0); assert.match(p.text(), /SEA Games 2027/); assert.match(p.text(), new RegExp(niceDay('2027-01-11', 'en').replace(/ .*/, ''))); assert.deepEqual(p.errs, []);
});
