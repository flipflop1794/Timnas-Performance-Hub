// V1.65 the seven models against made-up seasons whose truth is known: they find it, they say when they are not sure, and
// they do not see patterns where there are none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameModel, observations, exam, patterns, sinceLast, turning, readGame, dotaMoments, csRounds, withoutMoments, valueOf, MIN_OWN } from '../src/core/game_model.js';
import { MODEL_TITLES, WORLD } from '../src/core/model_world.js';
import { cleanMoments, momentNote } from '../src/core/moments.js';
import { cleanRows } from '../src/core/comp_rows.js';
import { confirmGame, blankGame, gameToProposal, heroIndex } from '../src/core/capture.js';
import { mlbbSessions, csSessions, brSessions, footSessions } from './helpers/model_games.js';

const asOf = '2026-12-20'; const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} should be within ${e} of ${b}`);
const f = (m, k) => m.factors.find((x) => x.k === k);

test('without any game every model still says what wins and what to note, and claims nothing about us', () => {
  for (const t of MODEL_TITLES) {
    const m = gameModel(t, {}, { asOf }); assert.equal(m.own.games, 0); assert.equal(m.first.length, 0); assert.equal(m.unknown.length, m.order.length, t); assert.ok(m.factors.every((x) => x.state === 'unknown' && x.gain == null)); assert.ok(m.order[0].top > 0);
    assert.equal(exam(t, m.obs).n, 0); assert.deepEqual(patterns(m), []); assert.deepEqual(sinceLast(t, {}, { asOf }).moved, []);
    for (const x of m.factors) if (x.learned) near(x.learned.b, x.effect[0], 1e-6, `${t} ${x.k}`);
  }
});

test('MLBB: the planted weakness comes out first, and the weights move towards the truth', () => {
  const d = mlbbSessions({ sessions: 60, per: 4, seed: 9, get: { lord1: 0.3, turtle1: 0.6 }, truth: { lord1: 1.3, turtle1: 0 } }); const m = gameModel('MLBB', d, { asOf });
  assert.equal(m.first[0].k, 'lord1'); assert.equal(f(m, 'lord1').state, 'below'); assert.equal(f(m, 'turtle1').state, 'champion'); near(f(m, 'lord1').learned.b, 1.3, 0.35, 'lord'); near(f(m, 'turtle1').learned.b, 0, 0.3, 'turtle');
  assert.equal(m.own.games, 240); assert.equal(f(m, 'lord1').us.n, 30, 'our own rate looks at the last 30 games'); const c = f(m, 'lord1').counts; assert.equal(c.has.n + c.not.n, 240); assert.ok(c.has.won / c.has.n > c.not.won / c.not.n);
  // The exam: called before it learned from them, better than always naming the usual result.
  const e = exam('MLBB', m.obs); assert.equal(e.n, 60); assert.ok(e.right / e.n > 0.62 && e.brier < 0.235, `right ${e.right} of ${e.n}, brier ${e.brier}`);
});

test('few games: the answer stays close to the start and the range stays wide', () => {
  const few = gameModel('MLBB', mlbbSessions({ sessions: 2, per: 2, truth: { lord1: -3 } }), { asOf }); const x = f(few, 'lord1'); near(x.learned.b, 0.9, 0.45, 'weight after four games'); assert.ok(x.learned.hi - x.learned.lo > 0.15); assert.equal(x.state, 'unknown'); assert.ok(few.own.noted < MIN_OWN);
});

test('MLBB Women starts from MLBB, says so, and lets its own games speak sooner', () => {
  const same = { sessions: 10, per: 3, seed: 21, truth: { lord1: -1 } }; const men = gameModel('MLBB', mlbbSessions(same), { asOf }); const women = gameModel('MLBB Women', mlbbSessions({ ...same, title: 'MLBB Women' }), { asOf });
  assert.equal(women.world.borrowed, 'MLBB'); assert.ok(women.world.need < men.world.need); const moved = (m) => Math.abs(f(m, 'lord1').learned.b - f(m, 'lord1').effect[0]); assert.ok(moved(women) > moved(men));
});

test('CS2: rounds are counted from the score and the taps, and the thrown man advantage is found', () => {
  assert.deepEqual(csRounds({ us: 13, them: 9, ct: 8, m: { start: 'CT', fk: 12, fkl: 3 } }), { total: 22, fk: 12, fkw: 9, lost: 10, saved: 4, ctr: 12, tr: 10, ctw: 8, tw: 5, halfUs: 8 });
  const ot = csRounds({ us: 16, them: 14, ct: 9, m: { start: 'T' } }); assert.equal(ot.ctr, 15); assert.equal(ot.tr, 15); assert.equal(csRounds({ m: {} }), null);
  const m = gameModel('CS2', csSessions({ sessions: 20, conv: 0.62, fk: 0.55, sal: 0.33 }), { asOf }); assert.equal(f(m, 'conv').state, 'below'); near(f(m, 'conv').us.raw, 0.62, 0.07, 'conversion'); assert.ok(['conv', 't', 'ct'].includes(m.first[0].k)); assert.notEqual(f(m, 'fk').state, 'below');
  const better = f(m, 'conv'); assert.ok(better.gain > 10 && better.gain < 45, `${better.gain}`);
});

test('PUBG Mobile: points per habit, and the gap to the champion in points a match', () => {
  const m = gameModel('PUBG Mobile', brSessions({ sessions: 40, get: { four: 0.25 }, truth: { four: 4 } }), { asOf }); near(f(m, 'four').learned.b, 4, 1.8, 'four alive'); assert.equal(f(m, 'four').state, 'below'); assert.ok(m.own.pts > 0);
  const e = exam('PUBG Mobile', m.obs); assert.ok(e.linear && e.miss < e.simple, `${e.miss} against ${e.simple}`); const t = turning(m); assert.equal(t.n, 200);
});

test('eFootball: conceding late is seen, and goals are turned into matches won', () => {
  const m = gameModel('eFootball', footSessions({ sessions: 40, gf: 1.8, ga: 1.6, lateGa: 4 }), { asOf }); assert.equal(f(m, 'late').state, 'below'); assert.ok(f(m, 'ga').gain > f(m, 'gf').gain || f(m, 'ga').gain > 5); assert.ok(m.order.slice(0, 3).some((x) => ['ga', 'late'].includes(x.k)));
  const t = turning(m); assert.ok(t.ahead.won / t.ahead.n > t.behind.won / t.behind.n);
});

test('patterns: the planted one is found', () => {
  const m = gameModel('MLBB', mlbbSessions({ sessions: 90, per: 4, seed: 5, twist: ({ prev }) => (prev === 0 ? -1.4 : 0) }), { asOf }); const p = patterns(m); const hit = p.find((x) => x.dim === 'after' && x.val === 'loss');
  assert.ok(hit && !hit.good && hit.strong, JSON.stringify(p.map((x) => [x.dim, x.val, x.sure]))); assert.ok(hit.yes.sum / hit.yes.n < hit.no.sum / hit.no.n);
});

test('patterns: in seasons without any, a "clear" one is rare', () => {
  let clear = 0; let early = 0; const N = 80; const zero = { turtle1: 0, tower1: 0, gold8: 0, lord1: 0, side: 0 };
  for (let s = 0; s < N; s++) { const p = patterns(gameModel('MLBB', mlbbSessions({ sessions: 20, seed: 400 + s, truth: zero }), { asOf }), { max: 99 }); early += p.length; clear += p.filter((x) => x.strong).length; }
  assert.ok(clear / N <= 0.12, `clear ${clear / N}`); assert.ok(early / N <= 0.85, `early ${early / N}`);
});

test('one game read back: the chance its moments give, and the moment that weighed most', () => {
  const m = gameModel('MLBB', mlbbSessions({ sessions: 20 }), { asOf }); const bad = readGame(m, { who: 'us', lv: 0, side: 0, m: { turtle1: 'us', tower1: 'them', gold8: 'behind', lord1: 'them' } }); const good = readGame(m, { who: 'us', lv: 0, side: 0, m: { turtle1: 'us', tower1: 'us', gold8: 'ahead', lord1: 'us' } });
  assert.ok(bad.p < 0.35 && good.p > 0.7); assert.ok(bad.lo < bad.p && bad.p < bad.hi); assert.ok(['lord1', 'gold8'].includes(bad.parts[0].k) && bad.parts[0].w < 0);
});

test('records: a corrected game keeps the moments noted for it, later notes win, totals count as games', () => {
  const d = mlbbSessions({ sessions: 1, per: 2, moments: false }); const [g] = d.games; const fixed = { ...g, id: 'GM-fixed', supersedes: g.id, result: 'win', createdAt: '2026-12-21T00:00:00.000Z' };
  const note = momentNote({ title: 'MLBB', ref: g.id, moments: { lord1: 'us', gold8: 'behind' }, by: 'Sample Coach' }); const rep = { ...d.reports[0], id: 'RP-total', rows: undefined, result: { mode: 'wl', won: 2, lost: 1, drawn: 0 } };
  const obs = observations('MLBB', { ...d, reports: [...d.reports, rep], games: [...d.games, fixed], notes: [note] }); assert.equal(obs.length, 5); const o = obs.find((x) => x.id === 'GM-fixed'); assert.deepEqual(o.m, { lord1: 'us', gold8: 'behind' }); assert.equal(o.y, 1); assert.equal(obs.filter((x) => x.bare).length, 3);
  const m = gameModel('MLBB', {}, { asOf: '2026-12-31', obs }); assert.deepEqual(withoutMoments(m).map((x) => x.id), [d.games[1].id]); assert.throws(() => momentNote({ title: 'MLBB', ref: 'x', moments: {}, by: 'A' }), /at least one/);
});

test("an opponent's match from video teaches what wins, and is never counted as ours", () => {
  const n = { id: 'RG-1', kind: 'rival_game', title: 'MLBB', nation: 'Philippines', vs: 'Malaysia', date: '2026-12-01', result: 'win', first: 'FP', moments: { lord1: 'us' }, picks: ['Claude'] }; const m = gameModel('MLBB', { notes: [n, { ...n, id: 'RG-2', retired: true }] }, { asOf });
  assert.equal(m.own.games, 0); assert.equal(m.rivals, 1); assert.ok(f(m, 'lord1').learned.b > f(m, 'lord1').effect[0]); assert.equal(f(m, 'lord1').others.has.n, 1); assert.equal(m.obs[0].side, 1);
});

test('Dota 2: a public match fills its own moments', () => {
  const [a, b] = JSON.parse(readFileSync(new URL('../data/dota/matches_parsed.json', import.meta.url), 'utf8')).matches;
  assert.deepEqual(dotaMoments(a, true), { lanes10: 'ahead', nw20: 'ahead', tower1: 'them', rosh1: 'us' }); assert.deepEqual(dotaMoments(a, false), { lanes10: 'behind', nw20: 'behind', tower1: 'us', rosh1: 'them' }); assert.equal(dotaMoments(b, true).nw20, 'behind');
  const [o] = observations('Dota 2', { dota: { matches: [a], accounts: new Set() } }); assert.equal(o.who, 'other'); assert.equal(o.y, 1); const five = new Set(a.pl.filter((p) => p.slot >= 128).map((p) => p.acc)); const [mine] = observations('Dota 2', { dota: { matches: [a], accounts: five } }); assert.equal(mine.who, 'us'); assert.equal(mine.y, 0); assert.ok(valueOf({ k: 'deaths' }, mine) > 0);
});

test('PUBG Mobile: the match log counts too', () => {
  const rows = [{ match_id: 'S1', date: '2026-12-01', map: 'Erangel', team: 'INA', placement: 1, elims: 7, drop_contested: 1, vehicle_by_3min: 0, zone_entry: 'late' }, { match_id: 'S1', team: 'Other', placement: 2, elims: 3 }];
  const [o, ...rest] = observations('PUBG Mobile', { pubgm: { rows, team: 'INA' } }); assert.equal(rest.length, 0); assert.equal(o.pts, 17); assert.deepEqual(o.m, { drop: 'hot', car: 'no', zone: 'late' });
});

test('what changed since last week', () => {
  const old = mlbbSessions({ sessions: 10, per: 3, end: '2026-12-08', seed: 3, get: { lord1: 0.2 } }); const fresh = mlbbSessions({ sessions: 3, per: 5, end: '2026-12-20', seed: 4, get: { lord1: 1 } }); fresh.reports.forEach((r, i) => { r.id = `N${i}`; fresh.games.filter((g) => g.date === r.date).forEach((g, k) => { g.id = `N${i}-${k}`; g.reportId = r.id; }); });
  const s = sinceLast('MLBB', { reports: [...old.reports, ...fresh.reports], games: [...old.games, ...fresh.games] }, { asOf }); assert.equal(s.games, 15); const lord = s.moved.find((x) => x.k === 'lord1'); assert.ok(lord?.better, JSON.stringify(s.moved.map((x) => [x.k, x.better])));
});

test('key moments are checked where they are typed: impossible ones are refused with the row named', () => {
  assert.deepEqual(cleanRows('CS2', [{ map: 'Mirage', us: '13', them: '9', m: '{"p1":"us","fk":"12","fkl":"3","bogus":"x"}' }])[0].m, { p1: 'us', fk: 12, fkl: 3 });
  assert.throws(() => cleanRows('CS2', [{ map: 'Mirage', us: '13', them: '9', m: { fk: 25 } }]), /Map 1: first kills cannot be more than the rounds played \(22\)/); assert.throws(() => cleanRows('CS2', [{ map: 'Mirage', us: '13', them: '9', m: { fk: 12, fkl: 11 } }]), /do not fit together/);
  assert.throws(() => cleanRows('eFootball', [{ us: '0', them: '2', m: { g1: 'us' } }]), /Match 1: our side scored no goal/); assert.throws(() => cleanRows('eFootball', [{ us: '1', them: '2', m: { g1: 'none' } }]), /somebody scored first/);
  assert.equal(cleanRows('PUBG Mobile', [{ place: '3', kills: '5' }])[0].m, undefined); assert.deepEqual(cleanMoments('MLBB', 'not json'), {});
});

test('MLBB: moments travel with the confirmed game and back to the check screen', () => {
  const heroes = heroIndex(['Claude', 'Fanny', 'Lunox', 'Khufra', 'Chou'].map((name) => ({ name }))); const g = blankGame('MLBB', []); g.players.filter((p) => p.side === g.ourSide).forEach((p, i) => { p.player = `P${i}`; p.hero = ['Claude', 'Fanny', 'Lunox', 'Khufra', 'Chou'][i]; }); g.result = 'win'; g.pickOrder = 'FP'; g.moments = { lord1: 'us', gold8: '', junk: 1 };
  const saved = confirmGame(g, { date: '2026-12-01', partner: 'X', gameNo: 1, by: 'Y', heroes }); assert.deepEqual(saved.moments, { lord1: 'us' }); assert.deepEqual(gameToProposal(saved).moments, { lord1: 'us' }); assert.equal(confirmGame({ ...g, moments: undefined }, { date: '2026-12-01', partner: 'X', gameNo: 1, by: 'Y', heroes }).moments, undefined);
});

test('every weight can be explained: the parts of a model add up to its title and engine', () => {
  for (const t of MODEL_TITLES) { const m = gameModel(t, {}, { asOf }); assert.equal(m.engine, WORLD[t].engine); assert.equal(m.factors.length, WORLD[t].factors.length); for (const x of m.factors) assert.ok(x.us.lo <= x.us.v && x.us.v <= x.us.hi, `${t} ${x.k}`); }
});
