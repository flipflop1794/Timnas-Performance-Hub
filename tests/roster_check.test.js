// V1.64 "this roster is right": names are cleaned, the same list is a confirmation and another one a proposal, a
// confirmation lasts thirty days or until somebody changes the list, and check 6 of the roadmap counts it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanNames, diffNames, rosterCheck, rosterState, rostersToConfirm, rosterId, ROSTER_DAYS } from '../src/core/roster_check.js';
import { HUB_TITLES, roadmap } from '../src/core/milestones.js';

const NOW = '2026-12-23T03:00:00.000Z'; const FIVE = ['Aran', 'Kevin', 'Drichel', 'Lyoni', 'Jull.'];
const mk = (more = {}, prev = null) => rosterCheck(prev, { title: 'MLBB', current: FIVE, by: 'Coach A', at: NOW, ...more });

test('names: one per line or by commas, each once, in the typed order; no numbers of people', () => {
  assert.deepEqual(cleanNames(' Aran \n\nKevin,aran ,  Fumi   Eko'), ['Aran', 'Kevin', 'Fumi Eko']);
  assert.throws(() => cleanNames('Aran 081234567890'), /no phone or ID numbers/); assert.throws(() => cleanNames('x'.repeat(61)), /too long/);
  assert.deepEqual(diffNames(FIVE, ['kevin', 'Aran', 'Drichel', 'Lyoni', 'Baru']), { added: ['Baru'], removed: ['Jull.'] });
  assert.equal(rosterId('MLBB Women'), 'mlbb-women');
});

test('the same list confirms it; another order or spelling is saved as typed; another list is a proposal and keeps the typed names', () => {
  const r = mk(); assert.deepEqual([r.id, r.ok, r.by, r.origin, r.log.length], ['mlbb', true, 'Coach A', 'operational', 1]); assert.deepEqual(r.names, FIVE);
  assert.equal(mk({ names: FIVE.join(' \n ') }).ok, true); assert.equal(mk({ names: 'jull.\nLyoni\nDrichel\nKevin\nAran' }).ok, false);
  const p = mk({ names: 'Aran\nKevin\nDrichel\nLyoni\nBaru' }, r); assert.equal(p.ok, false); assert.deepEqual(p.names, ['Aran', 'Kevin', 'Drichel', 'Lyoni', 'Baru']); assert.equal(p.log.length, 2);
  assert.throws(() => mk({ names: ' ' }), /at least one player/); assert.throws(() => mk({ by: '' }), /Who confirms/);
  let many = null; for (let i = 0; i < 20; i++) many = mk({}, many); assert.equal(many.log.length, 12, 'the last twelve answers are kept');
});

test('state: never, right, too old, changed since, waiting to be applied, applied', () => {
  const r = mk(); const at = (rec, cur, day) => rosterState(rec, cur, day).state;
  assert.equal(at(null, FIVE, '2026-12-23'), 'none'); assert.equal(at(r, FIVE, '2026-12-23'), 'ok');
  assert.equal(at(r, FIVE, '2027-01-22'), 'ok', `${ROSTER_DAYS} days still count`); assert.equal(at(r, FIVE, '2027-01-23'), 'old');
  assert.equal(at(r, [...FIVE.slice(0, 4), 'Baru'], '2026-12-24'), 'changed');
  const p = mk({ names: [...FIVE.slice(0, 4), 'Baru'] }, r); const w = rosterState(p, FIVE, '2026-12-24'); assert.deepEqual([w.state, w.added, w.removed], ['wait', ['Baru'], ['Jull.']]);
  assert.equal(at(p, [...FIVE.slice(0, 4), 'Baru'], '2026-12-24'), 'ok', 'once applied, the proposal is the confirmation');
  // The day is the day in Jakarta: late in the evening UTC is already the next day.
  assert.equal(rosterState(mk({ at: '2026-12-22T18:00:00.000Z' }), FIVE, '2026-12-23').day, '2026-12-23');
  assert.deepEqual(rostersToConfirm(['MLBB', 'CS2'], [p], { MLBB: FIVE, CS2: ['A'] }, '2026-12-24').map((x) => [x.title, x.state]), [['CS2', 'none']], 'a waiting change is not asked for again');
});

test('roadmap check 6: every team confirmed within thirty days', () => {
  const rosters = Object.fromEntries(HUB_TITLES.map((t) => [t, ['A', 'B']])); const checks = HUB_TITLES.map((title) => rosterCheck(null, { title, current: ['A', 'B'], by: 'C', at: NOW }));
  const at = (rosterChecks, asOf = '2026-12-30') => roadmap({ rosterChecks, rosters }, asOf).items.find((m) => m.n === 6);
  assert.equal(at(checks).status, 'done'); assert.match(at(checks).now.en, /7 of 7/); assert.equal(at(checks, '2027-02-01').status, 'part');
  assert.equal(at(checks.slice(1)).status, 'part'); assert.match(at(checks.slice(1)).now.en, /6 of 7 .* Missing: Dota 2\./); assert.match(at([]).now.id, /0 dari 7 dikonfirmasi/);
});
