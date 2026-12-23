// V1.64 the review of an event: what a finished one needs, the board per event, the changes that stay open, and the
// line a team can copy. Also: reading old reports for lines, and that no name leaves the hub in the copied message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewRecord, reviewId, reviewBoard, reviewToDo, tickChange, openChanges, reportLines, reviewText, dueOn, REVIEW_DAYS, LINES, GOALS } from '../src/core/event_review.js';
import { SEASON, FINISH, eventById, playedEvents } from '../src/core/season.js';
import { roadmap } from '../src/core/milestones.js';
import { shiftDay } from '../src/core/dates.js';

const WEC = eventById('wec-2026');
const full = (title, more = {}) => ({ eventId: WEC.id, title, goal: 'met', path: 'Final: 2-0.', worked: ['Calm in game five'], change: [{ text: 'Arrive two days earlier', who: 'Coach A', by: '2027-02-01' }], next: 'Bring our own mice.', by: 'Coach A', at: '2026-12-28T03:00:00.000Z', done: true, ...more });

test('every event that is over says how each team finished, and how it got there, in both languages', () => {
  assert.ok(WEC && playedEvents('2026-12-23')[0] === WEC); assert.equal(playedEvents('2026-12-23', ['PUBG Mobile'])[0], WEC);
  assert.equal(playedEvents(WEC.end).includes(WEC), false, 'the last day still belongs to the event');
  for (const e of SEASON.filter((x) => x.results)) for (const t of e.titles) { assert.ok(FINISH[e.results[t]], `${e.id} ${t}`); assert.ok(e.paths[t].en && e.paths[t].id, `${e.id} ${t}`); }
  assert.equal(REVIEW_DAYS, 14); assert.equal(dueOn(WEC), '2027-01-03');
});

test('a finished review needs one thing that worked and a change with a name and a day; a draft needs neither', () => {
  const r = reviewRecord(null, full('MLBB'));
  assert.deepEqual([r.id, r.origin, r.status, r.finish, r.doneAt], ['wec-2026--mlbb', 'operational', 'done', 'gold', '2026-12-28T03:00:00.000Z']);
  assert.equal(reviewId('wec-2026', 'MLBB Women'), 'wec-2026--mlbb-women');
  assert.throws(() => reviewRecord(null, full('MLBB', { worked: ['  '] })), /at least one thing that worked/);
  assert.throws(() => reviewRecord(null, full('MLBB', { change: [] })), /at least one thing that changes/);
  assert.throws(() => reviewRecord(null, full('MLBB', { change: [{ text: 'x', who: '', by: '2027-01-01' }] })), /needs a name/);
  assert.throws(() => reviewRecord(null, full('MLBB', { change: [{ text: 'x', who: 'A', by: '' }] })), /needs a day/);
  assert.throws(() => reviewRecord(null, full('Gran Turismo 7')), /Pick a title/); assert.throws(() => reviewRecord(null, full('MLBB', { eventId: 'x' })), /Pick an event/);
  assert.throws(() => reviewRecord(null, full('MLBB', { by: ' ' })), /Who wrote/);
  const d = reviewRecord(null, { eventId: WEC.id, title: 'MLBB', by: 'Coach A', done: false }); assert.equal(d.status, 'draft'); assert.equal(d.doneAt, undefined);
  // Phone numbers do not belong in a record many people read; scores and dates are fine.
  assert.throws(() => reviewRecord(null, full('MLBB', { next: 'Call 0812 3456 7890' })), /Remove phone/);
  assert.equal(reviewRecord(null, full('CS2', { path: 'Quarterfinal: 0-2 (4-13, 4-13).' })).path, 'Quarterfinal: 0-2 (4-13, 4-13).');
  assert.equal(reviewRecord(null, full('MLBB', { worked: ['a', 'b', 'c', 'd'] })).worked.length, LINES);
  assert.equal(reviewRecord(null, full('MLBB', { goal: 'great' })).goal, ''); assert.deepEqual(Object.keys(GOALS), ['above', 'met', 'below']);
});

test('editing keeps the first day it was finished and the changes already done; a line that was rewritten is open again', () => {
  const a = tickChange(reviewRecord(null, full('MLBB', { change: [{ text: 'One', who: 'A', by: '2027-01-10' }, { text: 'Two', who: 'B', by: '2027-01-12' }] })), 0, { by: 'A', at: '2027-01-05T01:00:00.000Z' });
  assert.equal(a.change[0].doneAt, '2027-01-05T01:00:00.000Z'); assert.equal(a.change[1].doneAt, undefined);
  const b = reviewRecord(a, full('MLBB', { at: '2027-01-06T00:00:00.000Z', change: [{ text: 'One', who: 'A', by: '2027-01-20' }, { text: 'Two, but slower', who: 'B', by: '2027-01-12' }] }));
  assert.equal(b.doneAt, a.doneAt); assert.equal(b.createdAt, a.createdAt); assert.equal(b.change[0].doneAt, a.change[0].doneAt); assert.equal(b.change[1].doneAt, undefined);
  const again = tickChange(b, 0, { by: 'A', done: false }); assert.equal(again.change[0].doneAt, undefined); assert.equal(again.change[0].doneBy, undefined);
  assert.throws(() => tickChange(b, 7, { by: 'A' }), /not in the review/);
});

test('the board: who has written, when it is due, and what is still asked for', () => {
  const some = [reviewRecord(null, full('MLBB')), reviewRecord(null, full('Dota 2', { done: false }))];
  const B = reviewBoard(WEC, some, WEC.titles, '2026-12-28');
  assert.deepEqual([B.done, B.total, B.due, B.left, B.late], [1, 7, '2027-01-03', 6, false]);
  assert.deepEqual(B.rows.map((r) => r.state).sort(), ['done', 'draft', 'none', 'none', 'none', 'none', 'none']);
  assert.equal(reviewBoard(WEC, some, WEC.titles, '2027-01-04').late, true); assert.equal(reviewBoard(WEC, WEC.titles.map((t) => reviewRecord(null, full(t))), WEC.titles, '2027-01-04').late, false);
  assert.equal(reviewBoard(WEC, some, ['MLBB'], '2026-12-28').total, 1, 'a title coach sees one team');
  assert.equal(reviewToDo(some, ['MLBB'], '2026-12-28').done, 1); assert.equal(reviewToDo([], ['MLBB'], shiftDay(WEC.end, 61)), null, 'after two months nobody is asked any more');
  // A newer event takes over for the teams that played it; without a known result the staff write it themselves.
  const next = reviewToDo([], ['eFootball'], '2027-01-20'); assert.equal(next.event.id, 'fifae-2026'); assert.deepEqual([next.rows[0].finish, next.rows[0].path, next.total], ['', null, 1]);
  assert.equal(reviewToDo([], WEC.titles, WEC.end), null, 'nobody is asked while the event is on');
});

test('agreed changes stay on the list until somebody marks them as done, the earliest first', () => {
  const r = [reviewRecord(null, full('MLBB', { change: [{ text: 'Late one', who: 'A', by: '2027-01-02' }, { text: 'Later', who: 'A', by: '2027-03-01' }] })), reviewRecord(null, full('Dota 2', { change: [{ text: 'First', who: 'B', by: '2026-12-30' }] })), reviewRecord(null, full('CS2', { done: false }))];
  assert.deepEqual(openChanges(r, WEC.titles, '2027-01-01').map((c) => [c.title, c.text, c.late]), [['Dota 2', 'First', true], ['MLBB', 'Late one', false], ['MLBB', 'Later', false]]);
  assert.equal(openChanges([tickChange(r[1], 0, { by: 'B' })], WEC.titles, '2027-01-01').length, 0); assert.equal(openChanges(r, ['CS2'], '2027-01-01').length, 0, 'a draft promises nothing yet');
});

test('lines from the team\'s own reports: newest first, each once, up to the last day of the event', () => {
  const rep = (title, date, worked, adjust) => ({ title, date, worked, adjust });
  const xs = [rep('MLBB', '2026-12-01', 'Early rotation', 'Slow down'), rep('MLBB', '2026-12-10', 'early rotation', 'Talk less in fights'), rep('MLBB', '2026-12-22', 'After the event', 'x'), rep('MLBB', '2026-08-01', 'Too old', 'old'), rep('Dota 2', '2026-12-05', 'Other team', 'other')];
  const R = reportLines(xs, 'MLBB', { until: WEC.end });
  assert.deepEqual(R.worked.map((x) => [x.text, x.date]), [['early rotation', '2026-12-10']]); assert.deepEqual(R.change.map((x) => x.text), ['Talk less in fights', 'Slow down']); assert.equal(R.n, 2);
});

test('the copied message names no one', () => {
  const r = reviewRecord(null, full('MLBB', { change: [{ text: 'Arrive two days earlier', who: 'Sari', by: '2027-02-01' }], by: 'Sari' }));
  for (const l of ['en', 'id']) { const t = reviewText(r, l); assert.doesNotMatch(t, /Sari/); assert.match(t, /Arrive two days earlier/); assert.match(t, l === 'id' ? /Evaluasi event/ : /Event review/); }
});

test('roadmap check 20: every team, within fourteen days', () => {
  const at = (reviews, asOf) => roadmap({ reviews }, asOf).items.find((m) => m.n === 20);
  assert.equal(at([], '2026-12-23').status, 'part'); assert.match(at([], '2026-12-23').now.en, /0 of 7 teams have written theirs, due 3 Jan 2027/);
  const all = WEC.titles.map((t) => reviewRecord(null, full(t))); assert.equal(at(all, '2027-01-10').status, 'done');
  const late = all.map((r, i) => (i ? r : { ...r, doneAt: '2027-01-04T02:00:00.000Z' })); assert.equal(at(late, '2027-01-10').status, 'part');
});
