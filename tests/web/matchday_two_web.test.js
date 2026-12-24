// V1.65 match day with two people and odd moments: every case here once lost or falsified something (independent reading).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { backend, device, coach, mate, sleep } from '../helpers/web_device.js';
import { clockAt, seriesScore, matchesNow, isOff, changeMatch } from '../../src/core/matchday.js';
import { supportReport } from '../../src/core/support.js';
import { eventById, applySeason } from '../../src/core/season.js';
before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) }); });
const NOW = '2027-01-15T00:30:00Z'; const u = { ...coach, titles: ['eFootball'] }; const v = { ...mate, titles: ['eFootball'] };
const match = (x = {}) => ({ id: 'WM-9', title: 'eFootball', event: 'fifae-2026', date: '2027-01-15', time: '13:00', stage: 'Group', opponent: 'Japan', format: 'Bo3', done: {}, games: [], result: null, origin: 'operational', ...x });
const add = (B, m) => B.tables.wec_matches.push({ id: m.id, title: m.title, data: m, created_by: 'u-c', created_at: '2027-01-10T00:00:00Z', updated_by: 'u-c', updated_at: '2027-01-10T00:00:00Z' });
const kept = (B) => JSON.parse(JSON.stringify(B.tables.wec_matches.find((r) => r.id === 'WM-9').data));
const note = (game, at, by, outcome = 'won') => ({ game, side: '', outcome, worked: `w-${by}`, failed: '', adjust: `a-${by}`, calls: {}, by, at, applied: null });
async function pair(m, hash, ready) {
  const B = backend(); B.addUser(u); B.addUser(v); add(B, m); const a = await device(B, u).open(hash, {}, NOW); const b = await device(B, v).open(hash, {}, NOW);
  for (const p of [a, b]) assert.ok(await p.until(() => p.d.querySelector(ready)), ready); return { B, a, b, end: () => { a.close(); b.close(); } };
}

test('an open form does not put back what a colleague changed meanwhile', async () => {
  const x = await pair(match({ opponent: 'TBD' }), '#tour-runbook', '[data-mday-edit]');
  await x.a.click('[data-mday-edit]'); await x.b.click('[data-mday-edit]'); x.b.set('weO-WM-9', 'Japan'); await x.b.click('[data-mday-save]');
  assert.ok(await x.a.until(() => x.a.d.getElementById('weO-WM-9')?.value === 'Japan', 4000), 'the untouched box follows');
  x.a.set('weT-WM-9', '15:00'); await x.a.click('[data-mday-save]'); assert.ok(await x.a.until(() => kept(x.B).time === '15:00')); assert.equal(kept(x.B).opponent, 'Japan'); x.end();

  const y = await pair(match({ games: [note(1, '2027-01-15T00:01:00Z', 'A')] }), '#tour-series', '[data-mday-note]');
  await y.a.click('[data-mday-note]'); await y.b.click('[data-mday-note]'); y.b.set('gfA', 'B adj'); await y.b.click('[data-mday-notesave]');
  assert.ok(await y.a.until(() => y.a.d.getElementById('gfA')?.value === 'B adj', 4000)); y.a.set('gfW', 'A worked'); await y.a.click('[data-mday-notesave]');
  assert.ok(await y.a.until(() => kept(y.B).games[0].worked === 'A worked')); assert.equal(kept(y.B).games[0].adjust, 'B adj'); y.end();
});

test('two notes of one game: each can be corrected, the game counts once', async () => {
  const games = [note(1, '2027-01-15T00:01:00Z', 'A'), note(1, '2027-01-15T00:02:00Z', 'B')];
  assert.deepEqual(seriesScore(match({ games })), { score: '1-0', result: '' }); assert.deepEqual(seriesScore(match({ games: [games[0], { ...games[1], outcome: 'lost' }] })), { score: '', result: '' });
  const x = await pair(match({ games }), '#tour-series', '[data-mday-note]'); const btns = x.a.d.querySelectorAll('[data-mday-note]'); assert.equal(btns.length, 2);
  x.a.set('gnW', 'half typed'); await x.a.click(btns[0]); x.a.set('gfW', 'left open'); const again = [...x.a.d.querySelectorAll('[data-mday-note]')].find((b) => /:02:00/.test(b.dataset.mdayNote)); await x.a.click(again);
  assert.equal(x.a.d.querySelectorAll('#gfW').length, 1); assert.equal(x.a.d.getElementById('gfW').value, 'w-B', 'the text of the other note stays out'); assert.equal(x.a.d.getElementById('gnW').value, 'half typed', 'the next note is kept');
  x.a.set('gfW', 'B corrected'); await x.a.click('[data-mday-notesave]'); assert.ok(await x.a.until(() => kept(x.B).games[1].worked === 'B corrected')); assert.equal(kept(x.B).games[0].worked, 'w-A'); assert.equal(x.a.d.getElementById('gnW').value, 'half typed'); x.end();
});

test('a match removed on one phone while the other saved its result stays, with the result', async () => {
  const x = await pair(match(), '#tour-runbook', '[data-mday-edit]'); await sleep(1500);
  x.a.line(false); await x.a.click('[data-mday-edit]'); await x.a.click('[data-mday-off]'); x.b.set('wrR-WM-9', 'won'); x.b.set('wrS-WM-9', '2-0'); await x.b.click('[data-wm-result]'); assert.ok(await x.b.until(() => kept(x.B).result));
  x.a.line(true); await x.a.until(() => kept(x.B).off, 5000); assert.equal(kept(x.B).result.score, '2-0'); for (const p of [x.a, x.b]) assert.ok(await p.until(() => /2-0/.test(p.text()), 5000), 'still shown'); x.end();
  assert.equal(isOff({ off: {}, games: [], result: null }), true); assert.equal(isOff({ off: {}, games: [{}], result: null }), false);
});

test('who cannot save sees no buttons for it, and a refused save is not shown as stored', async () => {
  for (const who of [{ roles: ['assistant_coach'], titles: ['MLBB'] }, { roles: ['leadership'], titles: [] }]) {
    const B = backend(); const x = { ...coach, id: 'u-r', email: 'r@example.test', name: 'Asst', ...who }; B.addUser(x); add(B, match({ games: [note(1, '2027-01-15T00:01:00Z', 'A')] }));
    const p = await device(B, x).open('#tour-series', {}, NOW); await sleep(500); assert.equal(p.d.querySelector('[data-mday-note]'), null); p.w.location.hash = 'tour-runbook'; await sleep(300); assert.equal(p.d.querySelector('[data-wm-result],[data-mday-edit]'), null); p.close();
  }
  // The right to write is taken away while the page is open.
  const x = await pair(match(), '#tour-runbook', '[data-wm-result]'); x.B.tables.user_titles = x.B.tables.user_titles.filter((r) => r.user_id !== u.id);
  x.a.set('wrR-WM-9', 'won'); x.a.set('wrS-WM-9', '9-9'); await x.a.click('[data-wm-result]'); assert.ok(await x.a.until(() => x.a.d.getElementById('wmMsg-WM-9')?.textContent)); assert.equal(kept(x.B).result, null);
  x.a.w.location.hash = 'overview'; await sleep(300); assert.doesNotMatch(x.a.text(), /9-9/); x.a.w.location.hash = 'tour-runbook'; await sleep(300); assert.doesNotMatch(x.a.text(), /Result recorded by/); x.end();
});

test('past midnight, moved events and written times', () => {
  const late = match({ time: '22:30' }); assert.deepEqual(matchesNow([late], ['eFootball'], '2027-01-16').map((m) => m.id), ['WM-9']); assert.equal(matchesNow([late], ['eFootball'], '2027-01-18').length, 1, 'asked for three days'); assert.deepEqual(matchesNow([late], ['eFootball'], '2027-01-19'), []);
  assert.deepEqual(matchesNow([{ ...late, result: { result: 'won' } }], ['eFootball'], '2027-01-16'), []);
  assert.deepEqual(matchesNow([late, match({ id: 'n', date: '2027-01-17' })], ['eFootball'], '2027-01-16').map((m) => m.id), ['WM-9', 'n'], 'the next match is still announced');
  for (const [t, want] of [['1:00 PM', '11:00'], ['7.30 pm', '17:30'], ['12:15 am', 'D-1 22:15'], ['jam 7.30 malam', '17:30'], ['2.30 siang', '12:30'], ['13:00 WIB', '11:00'], ['13:00-15:00', '11:00'], ['15.01 13:00', ''], ['1.30 malam', ''], ['12.30 malam', ''], ['11:00-1:00 pm', '09:00'], ['1:00-3:00 pm', '11:00'], ['11:00 am - 1:00 pm', '09:00'], ['13:00:00', '11:00'], ['13:00 UTC+07:00', '11:00'], ['13.00 s.d. 15.00', '11:00'], ['13:00 — 15:00', '11:00'], ['7.30-9.30 malam', '17:30'], ['10:00', '08:00']]) assert.equal(clockAt(t, -120), want, t);
  const ev = eventById('fifae-2026'); try { applySeason({ events: [{ ...ev, start: '2027-01-18', end: '2027-01-24' }] }); assert.equal(changeMatch(match(), { ...match(), opponent: 'Brazil' }).opponent, 'Brazil'); assert.throws(() => changeMatch(match(), { ...match(), date: '2027-01-16' }), /Date must fall/); } finally { applySeason({ events: [] }); }
});

test('nothing invisible is saved: a taken-back row takes its total along; an unticked line for the coach is left out', async () => {
  const B = backend(); B.addUser(u); const p = await device(B, u).open('#t-efootball-reports', {}, '2026-12-24T03:00:00Z'); assert.ok(await p.until(() => p.d.querySelector('[id^="rpr-"]'))); const f = p.d.querySelector('[id^="rpr-"]').id.match(/^rpr-(.+)-0-/)[1];
  const won = () => ['won', 'lost'].map((k) => p.d.getElementById(`rp-${f}-${k}`).value).join(); p.set(`rpr-${f}-0-us`, '2'); p.set(`rpr-${f}-0-them`, '1'); assert.equal(won(), '1,0'); p.set(`rpr-${f}-0-us`, ''); assert.equal(won(), ','); p.set(`rpr-${f}-0-us`, '0'); assert.equal(won(), '0,1');
  p.set(`rpr-${f}-0-us`, ''); p.set(`rpr-${f}-0-them`, ''); p.set(`rp-${f}-won`, '3'); p.set(`rp-${f}-lost`, '1'); p.set(`rp-${f}-partner`, 'X'); assert.equal(won(), '3,1', 'a total typed by hand stays'); p.close();
  const r = supportReport({ date: '2026-12-24', discipline: 'physical', by: 'x', rows: [{ athlete: 'P', title: 'MLBB', did: 'd', found: '', notify: false, notifyText: 'call 081234567890' }], general: {} }); assert.equal(r.rows[0].notifyText, '');
});

test('a slow save closes only its own form; half-typed text on the cards stays', async () => {
  const games = [note(1, '2027-01-15T00:01:00Z', 'A'), note(2, '2027-01-15T00:02:00Z', 'B')]; const B = backend(); B.addUser(u); add(B, match({ games })); const p = await device(B, u).open('#tour-series', {}, NOW); assert.ok(await p.until(() => p.d.querySelectorAll('[data-mday-note]').length === 2));
  const at = (k) => [...p.d.querySelectorAll('[data-mday-note]')].find((b) => b.dataset.mdayNote.includes(k)); await p.click(at(':01:00')); p.set('gfA', 'first'); const go = p.d.querySelector('[data-mday-notesave]');
  go.click(); await p.click(at(':02:00')); p.set('gfW', 'typed meanwhile'); assert.ok(await p.until(() => kept(B).games[0].adjust === 'first')); await sleep(400);
  assert.equal(p.d.getElementById('gfW')?.value, 'typed meanwhile'); p.close();

  const C = backend(); C.addUser(u); add(C, match()); add(C, match({ id: 'WM-8', time: '16:00', opponent: 'Brazil' })); const q = await device(C, u).open('#tour-runbook', {}, NOW); assert.ok(await q.until(() => q.d.querySelectorAll('[data-mday-edit]').length === 2));
  q.set('wrR-WM-9', 'won'); q.set('wrS-WM-9', '2-0'); await q.click('[data-mday-edit="WM-9"]'); await q.click('[data-mday-shut]'); assert.equal(q.d.getElementById('wrS-WM-9').value, '2-0', 'Change and Cancel keep the result half typed');
  await q.click('[data-mday-edit="WM-8"]'); q.set('weS-WM-8', 'Final'); await q.click('[data-wm-result="WM-9"]'); assert.ok(await q.until(() => kept(C).result)); await sleep(300); assert.equal(q.d.getElementById('weS-WM-8')?.value, 'Final'); q.close();
});

test('My day: a missing result and the next match stand under their own headings', async () => {
  const B = backend(); B.addUser(u); add(B, match({ date: '2027-01-14' })); add(B, match({ id: 'WM-8', date: '2027-01-16', opponent: 'Brazil' })); const p = await device(B, u).open('#today', {}, NOW); assert.ok(await p.until(() => p.d.querySelectorAll('.md-now').length === 2));
  const [a, b] = [...p.d.querySelectorAll('.md-now')].map((x) => x.textContent); assert.match(a, /Result still missing[\s\S]*Japan/); assert.doesNotMatch(a, /Brazil|ready/); assert.match(b, /Next match[\s\S]*Brazil/); assert.ok(p.d.getElementById('wrR-WM-9')); assert.equal(p.d.getElementById('wrR-WM-8'), null); p.close();
});
