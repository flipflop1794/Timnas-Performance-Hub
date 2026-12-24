import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mergeNames, rosterCheck, rosterState } from '../src/core/roster_check.js'; import { completeScrim, summary } from '../src/core/scrims.js'; import { startMinutes } from '../src/core/matchday.js';
test('two people edit one roster: only what each changed is applied', () => {
  assert.deepEqual(mergeNames(['A', 'B'], ['B', 'A'], ['A', 'B']), ['B', 'A'], 'alone: exactly as typed');
  assert.deepEqual(mergeNames(['A', 'B', 'C'], ['A', 'b', 'D'], ['A', 'B', 'C', 'New']), ['A', 'b', 'New', 'D']);
  assert.deepEqual(mergeNames(['A', 'B'], ['A', 'B', 'New'], ['A', 'B', 'new']), ['A', 'B', 'new'], 'the same player added twice stays one');
});
test('a corrected spelling or a new order is a change, not "the roster is right"', () => {
  const r = rosterCheck(null, { title: 'MLBB', current: ['Aran', 'Kev'], names: 'ARAN\nKev', by: 'x' }); assert.equal(r.ok, false);
  const s = rosterState(r, ['Aran', 'Kev']); assert.equal(s.state, 'wait'); assert.deepEqual([s.added, s.removed], [['ARAN'], ['Aran']]); assert.equal(rosterState(r, ['ARAN', 'Kev']).state, 'ok');
  assert.equal(rosterState(rosterCheck(null, { title: 'MLBB', current: ['Aran', 'Kev'], names: 'Kev\nAran', by: 'x' }), ['Aran', 'Kev']).state, 'wait');
});
test('a scrim is cancelled without a score; seven days are seven', () => {
  const s = { id: 's', title: 'MLBB', kind: 'scrim', status: 'planned', objectives: [] }; assert.equal(completeScrim(s, { by: 'x', cancelled: true }).status, 'cancelled'); assert.throws(() => completeScrim(s, { by: 'x' }), /score/);
  const day = (date) => ({ ...s, id: date, date, status: 'done' }); const x = summary([day('2026-12-24'), day('2026-12-18'), day('2026-12-17')], 'MLBB', '2026-12-24'); assert.ok(JSON.stringify(x).includes('2026-12-18')); assert.equal((x.last7?.length ?? x.last7), 2);
});
test('start times written as a range', () => { for (const [t, m] of [['11:00-1:00 am', 1380], ['11:00-1:00 pm', 660], ['9:00-19:00 malam', 540], ['19:00 WIB - 21:00 WIB', 1140], ['7.30-9.30 malam', 1170]]) assert.equal(startMinutes(t), m, t); });
test('PUBG Mobile: a match without a drop spot or tag is not counted as one', async () => {
  const { dropFindings } = await import('../src/pubgm/analytics.js'); const sc = { total: () => 10 }; const row = (x) => ({ team: 'INA', map: 'Erangel', drop_spot: '', drop_contested: '', vehicle_by_3min: '', zone_entry: '', died_phase: 4, ...x });
  const blank = dropFindings([row(), row(), row({ drop_spot: undefined })], 'INA', sc); assert.deepEqual([blank.table.length, blank.findings.length], [0, 0]);
  const some = dropFindings([1, 1, 1, ''].map((v) => row({ drop_spot: 'Yasnaya', drop_contested: v })), 'INA', sc); assert.equal(some.findings.length, 1, 'nobody wrote down a vehicle, so none is missing'); assert.match(some.findings[0].title, /contested in 3\/3 drops/);
});
