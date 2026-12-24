// V1.65 match day: clock times, correcting a match, its result and a note, and what My day shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wecMatch, tick, setResult, gameNote, changeMatch, takeOff, seriesScore, matchesNow, clockAt } from '../src/core/matchday.js';
import { liveSpec, liveEntry } from '../src/core/scouting.js';
import { weekStatus } from '../src/core/week_check.js';

const m0 = () => wecMatch({ title: 'eFootball', event: 'fifae-2026', date: '2027-01-15', time: '13.00', stage: 'Group', opponent: 'TBD', format: 'Bo3' });
test('the clock of a checklist line', () => {
  assert.equal(clockAt('13:00 WIB', -120), '11:00'); assert.equal(clockAt('13.00', -90), '11:30'); assert.equal(clockAt('10:00', -720), 'D-1 22:00'); assert.equal(clockAt('9:05 JST', 0), '09:05');
  for (const x of ['', 'afternoon', '25:00', '2026-12-16', '130:00']) assert.equal(clockAt(x, -60), '', x); assert.equal(clockAt('13:00', -1440), '', 'the day before has no clock time');
});
test('a match is changed in place: the checklist and notes stay, a day outside the event is refused', () => {
  let m = gameNote(tick(m0(), 'R1', 'Coach'), { worked: 'x', adjust: 'y', by: 'Coach' });
  const n = changeMatch(m, { ...m, opponent: ' Japan ', time: '14:30' }); assert.equal(n.id, m.id); assert.equal(n.opponent, 'Japan'); assert.ok(n.done.R1); assert.equal(n.games.length, 1); assert.equal(m.opponent, 'TBD');
  assert.throws(() => changeMatch(m, { ...m, date: '2027-01-20' }), /within FIFAe Finals/); assert.throws(() => changeMatch(m, { ...m, opponent: '' }), /Opponent/);
  const lost = { ...m, event: 'gone' }; assert.equal(changeMatch(lost, { ...lost, opponent: 'Japan' }).opponent, 'Japan', 'an event taken off the calendar does not lock the match'); assert.throws(() => changeMatch(lost, { ...lost, date: '2027-01-16' }), /Pick the event/);
  assert.throws(() => takeOff(m, 'Coach'), /stays/); assert.equal(takeOff(m0(), 'Coach').off.by, 'Coach');
});
test('a result and a note are corrected; the note keeps its number, place and answer', () => {
  let m = setResult(m0(), { result: 'lost', score: '1-2', by: 'A' }); m = setResult(m, { result: 'won', score: '2-1', by: 'B' }); assert.deepEqual([m.result.result, m.result.score, m.result.by], ['won', '2-1', 'B']);
  m = gameNote(gameNote(m0(), { worked: 'a', adjust: 'b', by: 'A' }), { failed: 'c', adjust: 'd', by: 'A' }); m = { ...m, games: m.games.map((g) => (g.game === 1 ? { ...g, applied: true } : g)) };
  const n = gameNote(m, { game: 1, worked: 'a2', adjust: 'b2', by: 'A' }); assert.deepEqual(n.games.map((g) => [g.game, g.adjust, g.applied]), [[1, 'b2', true], [2, 'd', null]]); assert.equal(n.games[0].at, m.games[0].at);
  assert.throws(() => gameNote(m, { game: 9, worked: 'a', adjust: 'b', by: 'A' }), /not there/);
});
test('My day: the matches of today, else the next within three days', () => {
  const a = { ...m0(), time: '18:00' }; const b = { ...m0(), time: '9:30' }; const later = { ...m0(), date: '2027-01-17' };
  assert.deepEqual(matchesNow([later, a, b], ['eFootball'], '2027-01-15').map((x) => x.time), ['9:30', '18:00']); assert.equal(matchesNow([later, a, b], ['eFootball'], '2027-01-12').length, 2);
  assert.equal(matchesNow([a], ['eFootball'], '2027-01-11').length, 0); assert.equal(matchesNow([a], ['MLBB'], '2027-01-15').length, 0); assert.equal(matchesNow([{ ...a, off: { by: 'x' } }], ['eFootball'], '2027-01-15').length, 0);
});
test('scouting asks what the game has', () => {
  assert.ok(liveSpec('MLBB').types.includes('ban')); assert.ok(liveSpec('Honor of Kings').types.includes('ban')); assert.ok(!liveSpec('eFootball').types.includes('pick')); assert.equal(liveSpec('CS2 Women').what, 'Map');
  assert.equal(liveEntry({ title: 'eFootball', nation: 'Japan', type: 'strategy', text: 'high press', phase: 'second half', by: 'C' }).phase, 'second half');
});
test('no number of scrim reports is asked in the week of the own event', () => {
  assert.equal(weekStatus('eFootball', {}, '2027-01-13').want, null); assert.equal(weekStatus('eFootball', {}, '2027-01-13').away, 'FIFAe Finals'); assert.equal(weekStatus('eFootball', {}, '2027-01-20').want, 4); assert.equal(weekStatus('MLBB', {}, '2027-01-13').want, 4);
});
test('nothing is prepared against a lobby or an opponent still to be drawn', () => {
  const at = '2027-01-13'; const w = (opponent) => weekStatus('eFootball', { matches: [{ ...m0(), opponent }] }, at).open.some((o) => o.k === 'card'); assert.deepEqual(['Japan', 'TBD', 'Lobby'].map(w), [true, false, false]);
});
test('the notes between games tell the score, and the result once the series is decided', () => {
  const m = (format, ...outs) => seriesScore({ format, games: outs.map((outcome) => ({ outcome })) });
  assert.deepEqual(m('Bo3', 'won'), { score: '1-0', result: '' }); assert.deepEqual(m('Bo3', 'won', 'lost', 'won'), { score: '2-1', result: 'won' }); assert.deepEqual(m('Bo5', 'lost', 'lost', 'lost'), { score: '0-3', result: 'lost' });
  assert.deepEqual(m('Bo2', 'won', 'won'), { score: '2-0', result: '' }); assert.deepEqual(m('', 'won'), { score: '1-0', result: '' }); assert.deepEqual(m('Bo3', '', 'top 4'), { score: '', result: '' });
});
