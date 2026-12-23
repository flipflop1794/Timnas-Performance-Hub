// V1.64 the week of a team: Monday to Sunday, what is open, and messages that count records and name no one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekDays, weekStatus, openText, weekMessage, weekSummary } from '../src/core/week_check.js';
import { rosterCheck } from '../src/core/roster_check.js';
import { reviewRecord } from '../src/core/event_review.js';

const rep = (title, date, more = { minutes: 90, effort: 6 }) => ({ id: `${title}${date}`, title, date, by: 'Rahasia Nama', partner: 'P', ...more });
const kinds = (w) => w.open.map((o) => o.k);

test('the week starts on Monday, also seen from a Sunday', () => {
  assert.deepEqual(weekDays('2026-12-23'), { from: '2026-12-21', to: '2026-12-27', left: 4 });
  assert.deepEqual(weekDays('2026-12-27'), { from: '2026-12-21', to: '2026-12-27', left: 0 }); assert.deepEqual(weekDays('2026-12-28').from, '2026-12-28');
});

test('what is open: missing reports, sessions without a result, reports without minutes, the next opponent card', () => {
  const asOf = '2026-12-27'; const scrims = [{ title: 'MLBB', date: '2026-12-24', status: 'planned' }, { title: 'MLBB', date: '2026-11-01', status: 'planned' }, { title: 'MLBB', date: '2026-12-29', status: 'planned' }, { title: 'CS2', date: '2026-12-24', status: 'planned' }];
  const w = weekStatus('MLBB', { reports: [rep('MLBB', '2026-12-22'), rep('MLBB', '2026-12-24', {}), rep('MLBB', '2026-12-20'), rep('CS2', '2026-12-22')], scrims, matches: [{ title: 'MLBB', opponent: 'Malaysia', date: '2027-01-05' }, { title: 'MLBB', opponent: 'Thailand', date: '2027-03-05' }] }, asOf);
  assert.deepEqual([w.reports, w.want], [2, 4]); assert.deepEqual(w.open.map((o) => [o.k, o.n]), [['reports', 2], ['results', 1], ['load', 1], ['card', 1]]);
  assert.equal(w.open[3].opponent, 'Malaysia'); assert.equal(kinds(weekStatus('MLBB', { matches: [{ title: 'MLBB', opponent: 'Malaysia', date: '2027-01-05' }], cards: { 'MLBB|Malaysia': { status: 'approved' } } }, asOf)).includes('card'), false);
  // A title outside the SEA Games is counted, not chased.
  const d = weekStatus('Dota 2', {}, asOf); assert.deepEqual([d.want, d.open.length], [null, 0]);
});

test('review and roster are asked for only when the hub can store them', () => {
  const asOf = '2026-12-27'; const four = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((d) => rep('MLBB', d));
  assert.deepEqual(kinds(weekStatus('MLBB', { reports: four }, asOf)), []);
  assert.deepEqual(kinds(weekStatus('MLBB', { reports: four, on: { reviews: true }, rosters: { MLBB: ['A'] } }, asOf)), ['review', 'roster']);
  const review = reviewRecord(null, { eventId: 'wec-2026', title: 'MLBB', worked: ['x'], change: [{ text: 'y', who: 'Z', by: '2026-12-26' }], by: 'C', at: '2026-12-25T03:00:00.000Z', done: true });
  const check = rosterCheck(null, { title: 'MLBB', current: ['A'], by: 'C', at: '2026-12-25T03:00:00.000Z' });
  assert.deepEqual(kinds(weekStatus('MLBB', { reports: four, on: { reviews: true }, rosters: { MLBB: ['A'] }, reviews: [review], rosterChecks: [check] }, asOf)), ['changes']);
});

test('the messages: every kind has words in both languages, nobody is named, the link only when something is open', () => {
  const asOf = '2026-12-27'; for (const o of [{ k: 'reports', n: 1 }, { k: 'results', n: 2 }, { k: 'load', n: 1 }, { k: 'card', n: 1, opponent: 'Malaysia', date: '2027-01-05' }, { k: 'review', n: 1, event: 'IESF WEC 2026', due: '2027-01-03' }, { k: 'changes', n: 1 }, { k: 'roster', n: 1 }]) { const t = openText(o, asOf); assert.ok(t.en && t.id && t.en !== t.id, o.k); }
  const w = weekStatus('MLBB', { reports: [rep('MLBB', '2026-12-22'), rep('MLBB', '2026-12-24', {})] }, asOf);
  const m = weekMessage(w, { lang: 'id', asOf, link: 'https://hub.example.test/#mlbb-reports' });
  assert.equal(m, '*MLBB, minggu 21–27 Des*\n⬜ Laporan scrim: 2 dari 4\n⬜ 1 laporan belum ada menit dan usahanya\n\nhttps://hub.example.test/#mlbb-reports'); assert.doesNotMatch(m, /Rahasia/);
  const full = weekStatus('MLBB', { reports: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((d) => rep('MLBB', d)) }, asOf);
  assert.equal(weekMessage(full, { lang: 'en', asOf, link: 'x' }), '*MLBB, week of 21–27 Dec*\n✅ Scrim reports: 4 of 4\nEverything is in. Thank you.');
  assert.equal(weekSummary([full, w, weekStatus('Dota 2', { reports: [rep('Dota 2', '2026-12-22')] }, asOf)], { lang: 'en', asOf }), '*Week of 21–27 Dec*\n✅ MLBB: 4 of 4 reports\n⬜ MLBB: 2 of 4 reports, 1 more point open\n✅ Dota 2: 1 report'); assert.equal(weekSummary([]), '');
});
