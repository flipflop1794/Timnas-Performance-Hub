// V1.65 video links on the website with a fake database: pasted once per game under a saved report, then the key moments,
// the point to practise, the pattern of an opponent and the review of our own games open at the moment.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { mlbbSessions, csSessions } from '../helpers/model_games.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const plain = (x) => JSON.parse(JSON.stringify(x));
const coach = { id: 'u-rio', email: 'rio@example.test', password: 'pw', name: 'Coach Rio', roles: ['title_coach'], titles: ['CS2', 'MLBB'] };
async function open(B, hash, lang = 'en', who = coach.id) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`, beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who); } });
  const w = dom.window; const d = w.document; const text = () => d.getElementById('main').textContent.replace(/\s+/g, ' ');
  const until = async (ok, what = '') => { for (let i = 0; i < 120 && !ok(); i++) await sleep(25); assert.ok(ok(), `${what || String(ok).slice(6, 120)} | ${text().slice(0, 200)}`); };
  const set = (id, v) => { const e = d.getElementById(id); assert.ok(e, `box ${id}`); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); };
  return { d, w, text, until, set, click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, `button ${sel}`); e.click(); await sleep(60); }, go: async (h) => { w.location.hash = h; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await sleep(250); }, close: () => w.close() };
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()); const shift = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const put = (B, t, rec) => { B.tables[t].push({ id: rec.id, title: rec.title, data: rec, created_by: 'u-x', created_at: rec.createdAt || '2026-12-01T10:00:00Z', updated_at: rec.createdAt || '2026-12-01T10:00:00Z' }); };
const season = (B, s) => { for (const r of s.reports) put(B, 'scrim_reports', r); for (const g of s.games) put(B, 'scrim_games', { ...g, origin: 'operational' }); };
const YT = 'https://youtu.be/abcDEF12345';

test('one paste per game under a saved report: the next game in the same video needs only its time, and the page keeps its place', async () => {
  const B = backend(); B.addUser(coach); const s = mlbbSessions({ sessions: 5, per: 3, end: shift(today(), -1), get: { lord1: 0.2 } }); season(B, s); const r = s.reports.at(-1);
  const p = await open(B, 'mlbb-reports'); const id = `vd-${r.id.replace(/\W+/g, '_')}`; await p.until(() => p.d.getElementById(`${id}-1`)); const save = `[data-vd-save="${r.id}"]`; const msg = () => p.d.getElementById(`${id}-msg`).textContent;
  const day = p.d.getElementById(`${id}-1`).closest('details.vd').parentElement.closest('details'); day.open = true; p.d.getElementById(`${id}-1`).closest('details.vd').open = true; assert.match(p.text(), /Videos none yet/);
  await p.click(save); assert.match(msg(), /Paste at least one video link/); p.set(`${id}-2`, '32:10'); await p.click(save); assert.match(msg(), /Game 2: paste the video link first/); p.set(`${id}-1`, 'our drive, second folder'); await p.click(save); assert.match(msg(), /Game 1: a full video link/);
  assert.equal(p.d.getElementById(`${id}-2`).value, '32:10', 'what was typed stays'); assert.equal(B.tables.rival_vods.length, 0);
  p.set(`${id}-1`, `${YT}?si=track&t=65`); await p.click(save); await p.until(() => B.tables.rival_vods.length === 2);
  assert.deepEqual(B.tables.rival_vods.map((x) => plain([x.data.no, x.data.url, x.data.start, x.data.kind, x.data.ref, x.data.by])), [[1, 'https://www.youtube.com/watch?v=abcDEF12345', 65, 'own', `${r.id}#1`, 'Coach Rio'], [2, 'https://www.youtube.com/watch?v=abcDEF12345', 1930, 'own', `${r.id}#2`, 'Coach Rio']]);
  await p.until(() => /Videos 2 of 3/.test(p.text())); assert.match(msg(), /^Saved\./); assert.equal(p.d.getElementById(`${id}-2`).value, '32:10', 'shown the way it is typed'); assert.ok(p.d.getElementById(`${id}-1`).closest('details.vd').open); assert.ok(p.d.getElementById(`${id}-1`).closest('details.vd').parentElement.closest('details').open, 'the day stays open');
  // The key moments of these games are links now: the lord cannot come before 8:00, so the video opens there.
  const game = s.games.filter((g) => g.reportId === r.id && g.gameNo === 2)[0]; assert.ok(game.moments.lord1); const link = [...p.d.querySelectorAll('.km-w a.clip')].find((a) => /Game 2, First lord/.test(a.getAttribute('aria-label'))); assert.match(p.d.querySelector(`.rg a[aria-label="Video Game 2"]`).href, /[?&]t=1930$/); assert.equal([...p.d.querySelectorAll('.km-w a.clip')].some((a) => /First turret/.test(a.getAttribute('aria-label'))), false, 'no link where the minute is not known: the game itself has one'); assert.equal(link.textContent, 'from 40:10'); assert.match(link.href, /[?&]t=2400$/); assert.equal(link.target, '_blank'); assert.match(link.rel, /noopener/);
  // The exact minute, for whoever wants it, taken from the video.
  p.set(`${id}-2-lord1`, '9:50'); await p.click(save); assert.match(msg(), /Game 2: this time lies outside the game/); p.set(`${id}-2-lord1`, '41:55'); await p.click(save); await p.until(() => B.tables.rival_vods.some((x) => x.data.times?.lord1 === 2515)); assert.equal(B.tables.rival_vods.length, 2, 'the same record');
  await p.until(() => [...p.d.querySelectorAll('.km-w a.clip')].some((a) => a.textContent === '41:55')); assert.equal(p.d.getElementById(`${id}-2-gold8`), null, 'gold at 8:00 needs no minute: it follows from the start of the game');
  await p.click(save); assert.match(msg(), /Nothing has changed/); p.set(`${id}-2`, ''); await p.click(save); await p.until(() => B.tables.rival_vods.some((x) => x.data.retired)); await p.until(() => /Videos 1 of 3/.test(p.text())); p.close();
});

test('the point to practise shows the moments to watch, and a message for the players', async () => {
  const B = backend(); B.addUser(coach); const s = mlbbSessions({ sessions: 8, per: 3, end: shift(today(), -1), get: { lord1: 0.2 } }); season(B, s);
  let p = await open(B, 'mlbb-model', 'id'); await p.until(() => /Latih dulu/.test(p.text())); assert.match(p.text(), /Tempel tautan video sebuah game di bawah laporannya/); assert.equal(p.d.querySelectorAll('.mclip').length, 0); p.close();
  const { gameVideo } = await import('../../src/core/video.js'); const last = s.reports.slice(-3); for (const r of last) for (const no of [1, 2, 3]) put(B, 'rival_vods', gameVideo({ title: 'MLBB', report: r, no, url: 'https://www.youtube.com/watch?v=abcDEF12345', start: no * 1000, by: 'Coach Rio' }));
  p = await open(B, 'mlbb-model', 'id'); await p.until(() => p.d.querySelector('.watch .mclip')); assert.match(p.text(), /Tonton bersama/); const links = [...p.d.querySelectorAll('.watch .mclip')[0].querySelectorAll('a')]; assert.equal(links.length, 3); assert.ok(links.every((a) => /^https:\/\/www\.youtube\.com\/watch\?v=abcDEF12345&t=\d+$/.test(a.href))); assert.match(p.d.querySelector('.watch .mclip li').textContent, /lawan dapat, kita (menang|kalah)/); assert.doesNotMatch(p.text(), /Tempel tautan video sebuah game/);
  let copied = ''; Object.defineProperty(p.w.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true }); await p.click('[data-vd-copy]'); assert.match(copied, /^MLBB: lord pertama\nTonton sebelum latihan:\n1\. .+\nhttps:\/\/www\.youtube\.com/); assert.match(p.d.querySelector('.watch .msg').textContent, /Tersalin/); assert.doesNotMatch(copied, /Coach|Pelatih/); p.close();
});

test('a match of an opponent keeps its video, the next one needs only a time, and their habit opens in it', async () => {
  const B = backend(); B.addUser(coach); season(B, mlbbSessions({ sessions: 4, end: shift(today(), -2) })); const p = await open(B, 'mlbb-enemy'); await p.until(() => p.d.querySelector('[data-mr-save]')); const f = 'mr-MLBB'; const save = '[data-mr-save="MLBB"]'; const msg = () => p.d.getElementById(`${f}-msg`).textContent; const tap = (k, v) => p.click(`[data-km-for="${f}-m"][data-km="${k}"][data-v="${v}"]`);
  const name = p.d.querySelector(save).dataset.name; p.set(`${f}-res`, 'win'); await tap('lord1', 'us'); p.set(`${f}-video`, '12:30'); await p.click(save); assert.match(msg(), /Paste the video link first/); p.set(`${f}-video`, `${YT}?t=100`); p.set(`${f}-t-lord1`, '11:40'); await p.click(save); await p.until(() => B.tables.scouting_notes.length === 1);
  assert.deepEqual(plain(B.tables.scouting_notes[0].data.video), { url: 'https://www.youtube.com/watch?v=abcDEF12345', start: 100, times: { lord1: 700 } }); assert.equal(B.tables.scouting_notes[0].data.nation, name); await p.until(() => /Their last matches/.test(p.text()));
  for (const at of ['30:00', '1:01:00']) { const n = B.tables.scouting_notes.length; await p.until(() => p.d.getElementById(`${f}-res`)?.value === ''); await sleep(450); assert.match(p.d.getElementById(`${f}-video`).placeholder, /same video/); p.set(`${f}-res`, 'win'); await tap('lord1', 'us'); p.set(`${f}-video`, at); await p.click(save); await p.until(() => B.tables.scouting_notes.length === n + 1); }
  assert.deepEqual(B.tables.scouting_notes.map((x) => x.data.video.start), [100, 1800, 3660]); assert.ok(B.tables.scouting_notes.every((x) => x.data.video.url.endsWith('abcDEF12345'))); await p.until(() => p.d.querySelectorAll('.mgames a.clip').length === 3); assert.match(p.d.querySelector('.mgames a.clip').href, /t=\d+$/); p.close();
});

test('someone who may only read sees the links and no boxes; the games of CS2 are called maps', async () => {
  const boss = { id: 'u-boss', email: 'boss@example.test', password: 'pw', name: 'Leader', roles: ['leadership'], titles: [] }; const B = backend(); [coach, boss].forEach((u) => B.addUser(u)); const s = csSessions({ sessions: 4, end: shift(today(), -1) }); season(B, s); const r = s.reports.at(-1); const id = `vd-${r.id.replace(/\W+/g, '_')}`;
  let p = await open(B, 't-cs2-reports'); await p.until(() => p.d.getElementById(`${id}-1`)); assert.equal(p.d.querySelector(`label[for="${id}-1"]`).textContent, 'Map 1'); p.set(`${id}-1`, YT); await p.click(`[data-vd-save="${r.id}"]`); await p.until(() => B.tables.rival_vods.length === 1); assert.match(B.tables.rival_vods[0].data.event, /, map 1$/); p.close();
  p = await open(B, 't-cs2-reports', 'en', boss.id); await p.until(() => p.d.querySelector('details.vd')); assert.equal(p.d.querySelector('details.vd input, [data-vd-save]'), null); assert.equal(p.d.querySelector('details.vd a.clip').textContent, 'Map 1'); assert.equal(p.d.querySelectorAll('details.vd').length, 1, 'reports without a video stay as they were'); p.close();
});
