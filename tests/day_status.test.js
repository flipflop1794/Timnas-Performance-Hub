// V1.65 who can train today: one record per team and day, three words, no reason, and the count behind check 9.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATES, dayRecord, dayBoard, startMarks, playerDays, onTime, onTimeDays, dayId } from '../src/core/day_status.js';
import { roadmap, HUB_TITLES } from '../src/core/milestones.js';

const squad = ['A', 'B', 'C']; const at = (d, h) => new Date(`${d}T${h}:00+07:00`);
const rec = (day, marks, h = '08:10', prev = null) => dayRecord(prev, { title: 'MLBB', day, marks, squad, by: 'Coach', now: at(day, h) });

test('a record holds the three words and nothing else', () => {
  assert.deepEqual(STATES, ['can', 'limited', 'out']);
  const r = rec('2026-12-23', { A: 'can', B: 'limited', C: 'out', D: 'can' });
  assert.deepEqual(r.marks, { A: 'can', B: 'limited', C: 'out' }, 'a name that is not in the squad is left out');
  assert.deepEqual(Object.keys(r).sort(), ['at', 'by', 'date', 'done', 'id', 'marks', 'origin', 'title'], 'no field for a reason'); assert.equal(r.id, dayId('MLBB', '2026-12-23'));
  assert.throws(() => rec('2026-12-23', { A: 'knee pain' }), /Pick one of the three/); assert.throws(() => rec('2026-12-23', {}), /at least one player/);
  assert.throws(() => dayRecord(null, { title: 'MLBB', day: '2026-12-23', marks: { A: 'can' }, squad, by: ' ' }), /Who entered/);
});

test('an ordinary morning is one tap: everybody can, except who was not all right on the last day filled in', () => {
  const recs = [rec('2026-12-21', { A: 'can', B: 'limited', C: 'can' })];
  assert.deepEqual(startMarks(recs, 'MLBB', squad, '2026-12-22'), { A: 'can', B: 'limited', C: 'can' });
  assert.deepEqual(startMarks(recs, 'MLBB', squad, '2026-12-28'), { A: 'can', B: 'can', C: 'can' }, 'a week later nothing is carried over');
  assert.deepEqual(startMarks(recs, 'CS2', squad, '2026-12-22'), { A: 'can', B: 'can', C: 'can' }, 'another team has its own');
  assert.deepEqual(startMarks(recs, 'MLBB', [...squad, 'D'], '2026-12-21').D, '', 'a player added after today was filled in stands open');
});

test('the board counts the squad of today and says since when', () => {
  const recs = [rec('2026-12-20', { A: 'can', B: 'out', C: 'can' }), rec('2026-12-21', { A: 'can', B: 'limited', C: 'can' }), rec('2026-12-22', { A: 'can', B: 'limited' })];
  const B = dayBoard(recs, 'MLBB', squad, '2026-12-22'); assert.deepEqual([B.can, B.limited, B.out, B.open, B.total], [1, 1, 0, 1, 3]);
  assert.equal(B.rows.find((r) => r.player === 'B').since, '2026-12-21'); assert.equal(dayBoard(recs, 'MLBB', squad, '2026-12-23').rec, null);
  assert.deepEqual(playerDays(recs, 'MLBB', 'B', '2026-12-22', 4).map((d) => d.state), ['', 'out', 'limited', 'limited']);
});

test('on time: nobody missing before ten in the morning in Jakarta; a later correction does not change that', () => {
  const early = rec('2026-12-22', { A: 'can', B: 'can', C: 'can' }, '09:59'); assert.equal(onTime(early), true);
  assert.equal(onTime(rec('2026-12-22', { A: 'can', B: 'can', C: 'out' }, '15:00', early)), true, 'corrected in the afternoon: still on time');
  assert.equal(onTime(rec('2026-12-22', { A: 'can', B: 'can', C: 'can' }, '10:00')), false); assert.equal(onTime(rec('2026-12-22', { A: 'can', B: 'can' }, '08:00')), false, 'one player missing');
  const half = rec('2026-12-22', { A: 'can' }, '08:00'); assert.equal(onTime(rec('2026-12-22', { A: 'can', B: 'can', C: 'can' }, '11:00', half)), false, 'completed too late');
  assert.deepEqual(onTimeDays([early], 'MLBB', ['2026-12-22', '2026-12-22', '2026-12-21', '2026-11-01', '2026-12-29'], '2026-12-23'), { days: 2, ok: 1 }, 'each training day once, the last two weeks only');
});

test('check 9 of the roadmap is counted from the records, and passes only when every training day was on time', () => {
  const s = { reports: HUB_TITLES.map((title) => ({ title, date: '2026-12-22' })), scrims: [], cycle: [], briefs: [], matches: [], cards: {}, reviews: [], rosterChecks: [], rosters: {}, backups: null };
  const nine = (x) => roadmap({ ...s, ...x }, '2026-12-23').items.find((m) => m.n === 9);
  assert.equal(nine({}).live, false, 'without the table the page says what is missing'); assert.match(nine({}).now.en, /after the V1\.65 database update/);
  const all = HUB_TITLES.map((title) => dayRecord(null, { title, day: '2026-12-22', marks: { A: 'can' }, squad: ['A'], by: 'Coach', now: at('2026-12-22', '08:00') }));
  assert.equal(nine({ dayStatus: all }).status, 'done'); assert.match(nine({ dayStatus: all }).now.id, /di 7 dari 7 hari latihan/);
  assert.equal(nine({ dayStatus: all.slice(1) }).status, 'part'); assert.equal(nine({ dayStatus: [], reports: [] }).status, 'part');
});
