// V1.63 the season calendar, how dates are written, and the squad parts the dashboards share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEASON, ANNOUNCED, FINISH, nextEvent, countdown, upcomingEvents, lastEvent, matchEvents, eventOn, eventById, onLine } from '../src/core/season.js';
import { niceDay, niceRange, niceDates, weekdayOf } from '../src/core/dates.js';
import { placeLabels, lastResults, weekOf } from '../src/hub/squad_ui.js';

test('calendar: every event has a source and real days; a result names a known title and finish', () => {
  assert.equal(new Set([...SEASON, ...ANNOUNCED].map((e) => e.id)).size, SEASON.length + ANNOUNCED.length);
  for (const e of SEASON) { assert.match(e.source, /^https:\/\//, e.id); assert.match(e.start, /^\d{4}-\d\d-\d\d$/); if (e.end) assert.ok(e.end >= e.start, e.id); assert.ok(e.place.en && e.place.id); }
  for (const e of ANNOUNCED) assert.match(e.source, /^https:\/\//);
  for (const [t, f] of Object.entries(eventById('wec-2026').results)) assert.ok(eventById('wec-2026').titles.includes(t) && FINISH[f], `${t} ${f}`);
});

test('the countdown moves on by itself, and never to an event that is only reported or has no days', () => {
  assert.equal(nextEvent('2026-12-20').id, 'wec-2026'); assert.equal(nextEvent('2026-12-21').id, 'fifae-2026');
  assert.deepEqual([countdown('2026-12-22').days, countdown('2026-12-22').state], [20, 'soon']);
  const now = countdown('2027-01-17'); assert.deepEqual([now.event.id, now.state, now.day, now.total], ['fifae-2026', 'now', 7, 7]);
  assert.equal(nextEvent('2027-01-18').id, 'sea-games-2027', 'the qualifiers have one source: shown, not counted down to');
  assert.ok(upcomingEvents('2027-01-18').some((e) => e.id === 'enc-2027-q'));
  assert.equal(nextEvent('2026-12-22', ['MLBB']).id, 'sea-games-2027'); assert.equal(nextEvent('2026-12-22', ['Dota 2']), null);
  assert.equal(nextEvent('2027-10-01'), null, 'only the month of the ENC finals is published');
});

test('the last event stays for sixty days, medals first, and a title sees its own finish', () => {
  const l = lastEvent('2026-12-22'); assert.equal(l.event.id, 'wec-2026');
  assert.deepEqual(l.results.map((r) => r[1]), ['gold', 'gold', 'gold', 'bronze', 'quarterfinal', 'quarterfinal', 'playoffs']);
  assert.deepEqual(lastEvent('2026-12-22', ['eFootball']).results, [['eFootball', 'quarterfinal']]);
  assert.equal(lastEvent('2026-12-20'), null, 'not while it is still on'); assert.ok(lastEvent('2027-02-18')); assert.equal(lastEvent('2027-02-19'), null);
});

test('matches belong to an event: the next one first, the last one kept for late results', () => {
  assert.deepEqual(matchEvents('2026-12-22', 'eFootball').map((e) => e.id), ['fifae-2026', 'sea-games-2027', 'wec-2026']);
  assert.deepEqual(matchEvents('2026-12-22', 'Dota 2').map((e) => e.id), ['wec-2026']);
  assert.equal(eventOn('2026-12-16', 'MLBB').id, 'wec-2026'); assert.equal(eventOn('2026-12-24'), null); assert.equal(eventOn('soon'), null);
  assert.equal(onLine('2026-12-22', '2026-12-22'), 0); assert.equal(onLine('2026-12-22', '2099-01-01'), 100);
});

test('dates: the month and the year are written once, and ids are left alone', () => {
  const now = '2026-12-22';
  assert.equal(niceDay('2026-12-05', 'en', now), '5 Dec'); assert.equal(niceDay('2027-05-05', 'id', now), '5 Mei 2027'); assert.equal(niceDay('soon', 'en', now), 'soon');
  assert.equal(niceRange('2027-01-11', '2027-01-17', 'en', now), '11–17 Jan 2027'); assert.equal(niceRange('2026-12-28', '2027-01-03', 'en', now), '28 Dec – 3 Jan 2027'); assert.equal(niceRange('2026-12-15', '2026-12-15', 'en', now), '15 Dec');
  assert.equal(niceDates('Camp 2026-11-30 to 2026-12-14.', 'en', now), 'Camp 30 Nov – 14 Dec.'); assert.equal(niceDates('2026-11-23 – 2026-11-29', 'id', now), '23–29 Nov');
  assert.equal(niceDates('Report RP-20261223-ab12, file 2026-12-05-x.png', 'en', now), 'Report RP-20261223-ab12, file 2026-12-05-x.png');
  assert.equal(weekdayOf('2026-12-22', 'en'), 'Tue'); assert.equal(weekdayOf('2026-12-22', 'id'), 'Sel');
});

test('season line: no two labels overlap, whichever way they hang', () => {
  for (const xs of [[6, 20, 78, 100], [0, 5, 40, 100], [2, 50], [96, 100]]) {
    const w = 13.2; const flip = placeLabels(xs, w); const box = xs.map((x, i) => (flip[i] ? [x - w, x] : [x, x + w]));
    assert.ok(box.at(-1)[1] <= 100 + 1e-9, 'the last label stays inside the line');
    if (xs.every((x, i) => !i || x - xs[i - 1] >= w)) for (let i = 1; i < box.length; i++) assert.ok(box[i][0] >= box[i - 1][1] - 1e-9, JSON.stringify({ xs, box }));
  }
});

test('squad board: the last five sessions oldest first, and a session with its report counts once', () => {
  const r = (date, won, lost, x = {}) => ({ id: date, title: 'MLBB', date, partner: 'P', result: { mode: 'wl', won, lost, drawn: 0 }, ...x });
  const reports = [r('2026-12-10', 2, 1), r('2026-12-04', 0, 2), r('2026-12-06', 1, 1), r('2026-12-01', 3, 0), r('2026-12-03', 2, 0), r('2026-12-08', 1, 2), { ...r('2026-12-09', 9, 9), title: 'CS2' }];
  assert.equal(lastResults(reports, 'MLBB').map((x) => x.k).join(''), 'wldlw'); assert.equal(lastResults(reports, 'MLBB', 2).at(-1).result, '2-1');
  assert.deepEqual(lastResults([{ title: 'PUBG Mobile', date: '2026-12-01', partner: 'P', result: { mode: 'points', points: 41, played: 5 } }], 'PUBG Mobile'), [{ date: '2026-12-01', partner: 'P', k: 'p', points: 8.2, result: '41 / 5' }]);
  const W = weekOf('MLBB', { reports: [r('2026-12-10', 2, 1, { scrimId: 's1' })], scrims: [{ id: 's1', title: 'MLBB', status: 'done', date: '2026-12-10' }, { id: 's2', title: 'MLBB', status: 'done', date: '2026-12-10' }, { id: 's3', title: 'MLBB', status: 'planned', date: '2026-12-11' }] }, '2026-12-11');
  assert.deepEqual(W.map((d) => d.n), [0, 0, 0, 0, 0, 2, 0]); assert.equal(W[0].day, '2026-12-05');
});
