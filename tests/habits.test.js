// V1.65 opponents: the form refuses the impossible, a game reads the same from both sides, planted habits are found, and the
// model is asked about each match before it knows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rivalGame, retireRivalGame, opponents, habitsOf, meeting, hitRate, crowdOf, MIN_SEEN } from '../src/core/habits.js';
import { observations, gameModel, flip, isUs, csRounds, withoutMoments } from '../src/core/game_model.js';
import { MODEL_TITLES, WORLD } from '../src/core/model_world.js';
import { momentsOf } from '../src/core/moments.js';
import { rng } from '../src/core/stats.js';
import { mlbbSessions, csSessions, footSessions } from './helpers/model_games.js';

const now = new Date('2026-12-20T05:00:00Z'); const by = 'Coach Sample';
const mk = (x) => rivalGame({ title: 'MLBB', nation: 'Malaysia', vs: 'Myanmar', date: '2026-12-10', res: 'win', moments: { lord1: 'us' }, by, ...x }, now);

test('the form keeps what was seen and refuses what cannot be', () => {
  const g = mk({ first: 'FP', picks: 'Fanny, Lunox, fanny', bans: ['Ling', 'Yve'], event: ' MPL  week 3 ' });
  assert.deepEqual({ kind: g.kind, nation: g.nation, vs: g.vs, result: g.result, first: g.first, moments: g.moments, picks: g.picks, bans: g.bans, event: g.event, origin: g.origin }, { kind: 'rival_game', nation: 'Malaysia', vs: 'Myanmar', result: 'win', first: 'FP', moments: { lord1: 'us' }, picks: ['Fanny', 'Lunox'], bans: ['Ling', 'Yve'], event: 'MPL week 3', origin: 'operational' });
  assert.match(g.id, /^RG-20261220050000-[a-z0-9]{5}$/);
  const bad = [[{ nation: '' }, /Which team did you watch/], [{ nation: 'Indonesia' }, /scrim report/], [{ vs: 'malaysia ' }, /against itself/], [{ date: '2026-12-25' }, /today or earlier/], [{ date: '' }, /today or earlier/], [{ res: '' }, /win or lose/], [{ by: ' ' }, /Who entered/],
    [{ picks: 'A,B,C,D,E,F' }, /At most 5 picks/], [{ bans: 'A,B,C,D,E,F,G,H' }, /At most 7 bans/], [{ picks: 'Fanny', bans: 'fanny' }, /both picked and banned/], [{ moments: {}, picks: '', bans: '' }, /Tap at least one key moment, or type a pick or a ban/], [{ title: 'Valorant' }, /Pick a title/]];
  for (const [x, why] of bad) assert.throws(() => mk(x), why);
  assert.throws(() => rivalGame({ title: 'CS2', nation: 'Mongolia', date: '2026-12-10', by, row: {} }, now), /Type the score/); assert.throws(() => rivalGame({ title: 'PUBG Mobile', nation: 'Mongolia', date: '2026-12-10', by, row: {} }, now), /placement and eliminations/);
  const cs = rivalGame({ title: 'CS2', nation: 'Mongolia', vs: 'Kazakhstan', date: '2026-12-10', by, row: { map: 'de_nuke', us: '13', them: '9', ct: '8' }, moments: { start: 'CT', fk: 14, fkl: 4 } }, now); assert.deepEqual({ map: cs.map, us: cs.us, them: cs.them, ct: cs.ct, result: cs.result }, { map: 'Nuke', us: 13, them: 9, ct: 8, result: 'win' });
  assert.equal(retireRivalGame(cs, by, now).retired, true);
  // The checks speak of them, not of us.
  assert.throws(() => rivalGame({ title: 'eFootball', nation: 'Thailand', date: '2026-12-10', by, row: { us: 0, them: 2 }, moments: { g1: 'us' } }, now), /they scored no goal/); assert.throws(() => rivalGame({ title: 'CS2', nation: 'Mongolia', date: '2026-12-10', by, row: { map: 'Nuke', us: 13, them: 9 }, moments: { fk: 3, fkl: 5 } }, now), /their first kill/);
});

test('a game seen from the other side: turned twice it is the same game', () => {
  const o = { title: 'CS2', who: 'us', partner: 'Mongolia', date: '2026-12-01', at: '', no: 1, side: 0, y: 1, us: 13, them: 9, ct: 8, m: { start: 'CT', p1: 'us', p2: 'them', fk: 12, fkl: 3 }, heroes: [], theirs: [] }; const f = flip('CS2', o);
  assert.deepEqual({ who: f.who, partner: f.partner, y: f.y, us: f.us, them: f.them, ct: f.ct, m: f.m }, { who: 'Mongolia', partner: 'Indonesia', y: 0, us: 9, them: 13, ct: 5, m: { p1: 'them', p2: 'us', start: 'T', fk: 10, fkl: 4 } });
  const [a, b] = [csRounds(o), csRounds(f)]; assert.equal(a.fkw + a.saved, 13); assert.equal(b.fkw + b.saved, 9); assert.equal(a.total, b.total); assert.equal(a.fk + b.fk, a.total); assert.equal(a.ctw + b.tw, a.ctr); assert.equal(a.tw + b.ctw, a.tr);
  const back = flip('CS2', f); assert.deepEqual({ us: back.us, them: back.them, ct: back.ct, m: back.m, y: back.y }, { us: 13, them: 9, ct: 8, m: { p1: 'us', p2: 'them', start: 'CT', fk: 12, fkl: 3 }, y: 1 });
  for (const t of MODEL_TITLES) { const m = {}; for (const d of momentsOf(t)) if (d.opts) m[d.k] = d.opts[0][0]; const g = flip(t, { title: t, who: 'A', partner: 'B', m, y: 0.5, side: 1 }); assert.equal(g.y, 0.5); assert.equal(g.side, -1); for (const d of momentsOf(t)) if (d.kind === 'flag') assert.equal(d.k in g.m, false, 'a habit of one side is not turned round'); }
  for (const x of ['Indonesia', ' INA', 'timnas', 'Team Indonesia', 'Indonesia Women']) assert.ok(isUs(x), x); for (const x of ['Malaysia', 'Indonesian Kings', '']) assert.ok(!isUs(x), x);
});

// Made-up matches of one opponent with known habits.
function matches(title, nation, n, { get = {}, picks = [], bans = [], seed = 1, start = 1, vs = 'Somebody' } = {}) {
  const r = rng(seed); const out = [];
  for (let i = 0; i < n; i++) {
    const m = {}; for (const d of momentsOf(title)) if (d.kind === 'who') m[d.k] = r() < (get[d.k] ?? 0.5) ? 'us' : 'them'; else if (d.kind === 'state') m[d.k] = r() < (get[d.k] ?? 0.5) ? 'ahead' : 'behind';
    const pool = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9', 'H10', 'H11', 'H12']; const pk = [...picks.filter(() => r() < 0.85), ...pool.sort(() => r() - 0.5)].slice(0, 5); const bn = [...bans.filter(() => r() < 0.85), 'B1', 'B2', 'B3', 'B4', 'B5'].slice(0, 5);
    out.push({ ...rivalGame({ title, nation, vs: `${vs} ${i % 4}`, date: `2026-11-${String(start + i).padStart(2, '0')}`, res: r() < 0.5 ? 'win' : 'loss', first: i % 2 ? 'FP' : 'SP', moments: m, picks: pk, bans: bn, by }, now), id: `RG-${nation}-${i}` });
  }
  return out;
}

test('planted habits come out, others stay quiet, and few matches draw no conclusion', () => {
  const notes = [...matches('MLBB', 'Malaysia', 14, { get: { lord1: 0.92, turtle1: 0.08 }, picks: ['Fanny', 'Lunox'], bans: ['Ling'], seed: 3 }), ...matches('MLBB', 'Myanmar', 2, { seed: 4, get: { lord1: 1 } })];
  const list = opponents('MLBB', { notes }); assert.equal(list[0].name, 'Malaysia'); assert.equal(list[0].n, 14); assert.ok(list.some((t) => t.name === 'Somebody 0'), 'the team on the other side is learned from too');
  const h = habitsOf('MLBB', list[0]); const by = Object.fromEntries(h.factors.map((f) => [f.k, f])); assert.ok(by.lord1.strong && by.turtle1.weak); assert.deepEqual(h.tells.slice(0, 2).map((f) => f.k).sort(), ['lord1', 'turtle1']);
  assert.deepEqual(h.picks.list.slice(0, 2).map((x) => x.name).sort(), ['Fanny', 'Lunox']); assert.equal(h.bans.list[0].name, 'B1' === h.bans.list[0].name ? 'B1' : 'Ling'); assert.ok(h.bans.list.some((x) => x.name === 'Ling' && x.n >= 10)); assert.equal(h.first.FP + h.first.SP, 14); assert.equal(h.record.n, 14);
  const few = habitsOf('MLBB', list.find((t) => t.name === 'Myanmar')); assert.ok(few.n < MIN_SEEN); assert.equal(few.tells.length, 0); assert.ok(few.factors.every((f) => !f.measured));
  assert.equal(opponents('MLBB', { notes: notes.map((x) => ({ ...x, retired: true })) }).length, 0, 'taken back means gone'); assert.equal(opponents('MLBB Women', { notes }).length, 0);
});

test('our own games against a partner teach their habits, and stay ours', () => {
  const d = mlbbSessions({ sessions: 12, per: 3, seed: 6, get: { lord1: 0.15 } }); const list = opponents('MLBB', d); assert.equal(list.length, 4); const a = list.find((t) => t.name === 'Sample Alpha'); assert.equal(a.met, 9); assert.equal(a.n, 9);
  const h = habitsOf('MLBB', a); const lord = h.factors.find((f) => f.k === 'lord1'); assert.ok(lord.them.raw > 0.6, `they get the first lord ${lord.them.raw}`); assert.deepEqual(h.picks.list.map((x) => x.name).sort(), ['Atlas', 'Granger', 'Ling', 'Paquito', 'Yve']); assert.equal(h.record.won, 9 - a.ours);
  const m = gameModel('MLBB', d, { asOf: '2026-12-20' }); assert.equal(m.own.games, 36, 'looking at them does not change what is ours');
});

test('an official match against us, noted from their side, teaches our own model once', () => {
  const g = { ...mk({ vs: 'Indonesia', res: 'loss', moments: { lord1: 'us', gold8: 'behind' }, picks: 'Fanny' }), id: 'RG-x' }; const obs = observations('MLBB', { notes: [g] }); assert.equal(obs.length, 1); const [o] = obs;
  assert.deepEqual({ who: o.who, partner: o.partner, y: o.y, m: o.m, theirs: o.theirs, official: o.official }, { who: 'us', partner: 'Malaysia', y: 1, m: { gold8: 'ahead', lord1: 'them' }, theirs: ['Fanny'], official: true });
  const m = gameModel('MLBB', { notes: [g] }, { asOf: '2026-12-20' }); assert.equal(m.own.games, 1); assert.equal(m.rivals, 0); assert.equal(withoutMoments(m).length, 0);
  const [t] = opponents('MLBB', { notes: [g] }); assert.deepEqual({ name: t.name, n: t.n, met: t.met, ours: t.ours, m: t.obs[0].m }, { name: 'Malaysia', n: 1, met: 1, ours: 1, m: { gold8: 'behind', lord1: 'us' } });
});

test('the meeting: strong against weak goes our way, and the costliest point comes first', () => {
  const ours = mlbbSessions({ sessions: 14, per: 3, seed: 9, get: { lord1: 0.25, turtle1: 0.8 } }); const notes = matches('MLBB', 'Malaysia', 16, { get: { lord1: 0.9, turtle1: 0.2 }, seed: 12 }); const m = gameModel('MLBB', { ...ours, notes }, { asOf: '2026-12-20' });
  const h = habitsOf('MLBB', opponents('MLBB', { ...ours, notes }).find((t) => t.name === 'Malaysia')); const x = meeting(m, h); const row = (k) => x.rows.find((r) => r.k === k);
  assert.equal(x.rows[0].k, 'lord1'); assert.ok(row('lord1').p < 0.2 && row('lord1').edge < 0, JSON.stringify(row('lord1').p)); assert.ok(row('turtle1').p > 0.8 && row('turtle1').edge > 0); for (const r of x.rows) assert.ok(r.lo <= r.p && r.p <= r.hi && r.p > 0 && r.p < 1);
  // Two average teams meet in the middle; a point of ours that was never noted counts as average and says so.
  const none = meeting(gameModel('MLBB', { notes }, { asOf: '2026-12-20' }), h); assert.ok(none.rows.every((r) => !r.known)); assert.ok(Math.abs(none.rows.find((r) => r.k === 'lord1').p - (1 - h.factors.find((f) => f.k === 'lord1').them.v)) < 0.06);
});

test('CS2 and eFootball meet side against side and goals against goals', () => {
  const cs = csSessions({ sessions: 14, conv: 0.62 }); const notes = Array.from({ length: 6 }, (_, i) => ({ ...rivalGame({ title: 'CS2', nation: 'Mongolia', vs: 'X', date: `2026-12-0${i + 1}`, by, row: { map: 'Nuke', us: 13, them: 8, ct: 8 }, moments: { start: 'CT', fk: 10, fkl: 2 } }, now), id: `c${i}` }));
  const m = gameModel('CS2', { ...cs, notes }, { asOf: '2026-12-20' }); const h = habitsOf('CS2', opponents('CS2', { ...cs, notes }).find((t) => t.name === 'Mongolia')); const x = meeting(m, h); assert.deepEqual(x.rows.map((r) => `${r.f.k}/${r.g.k}`).sort(), ['conv/sal', 'ct/t', 'fk/fk', 'sal/conv', 't/ct']); assert.ok(x.rows.every((r) => Number.isFinite(r.p) && Number.isFinite(r.edge)));
  const conv = x.rows.find((r) => r.k === 'conv'); assert.ok(conv.p < conv.f.us.v - 0.03 && conv.f.us.v < 0.74, `a team that saves rounds makes our weak conversion worse: ${conv.p} after ${conv.f.us.v}`); assert.equal(h.maps.list[0].name, 'Nuke');
  const fb = footSessions({ sessions: 14, gf: 1.6, ga: 1.2 }); const fn = Array.from({ length: 6 }, (_, i) => ({ ...rivalGame({ title: 'eFootball', nation: 'Thailand', vs: 'Y', date: `2026-12-0${i + 1}`, by, row: { us: 3, them: 0 }, moments: { g1: 'us' } }, now), id: `f${i}` }));
  const g = meeting(gameModel('eFootball', { ...fb, notes: fn }, { asOf: '2026-12-20' }), habitsOf('eFootball', opponents('eFootball', { ...fb, notes: fn }).find((t) => t.name === 'Thailand'))).goals; assert.ok(g.them > g.us, `${g.us} : ${g.them}`); assert.ok(Math.abs(g.win + g.draw + g.loss - 1) < 0.01);
});

test('PUBG Mobile: every team of the logged lobbies has its habits', () => {
  const log = (n) => { const rows = []; for (let i = 0; i < n; i++) for (const [team, placement, elims, hot] of [['INA', 5, 4, 0], ['MGL', 1 + (i % 3), 9, 1], ['THA', 12, 2, 0]]) rows.push({ match_id: `m${i}`, date: `2026-12-${String(i + 1).padStart(2, '0')}`, team, placement, elims, drop_contested: hot, vehicle_by_3min: 1, zone_entry: hot ? 'late' : 'early', map: 'Erangel' }); return opponents('PUBG Mobile', { pubgm: { rows, team: 'INA', points: (r) => r.elims + (r.placement === 1 ? 10 : 1) } }); };
  const list = log(12); assert.deepEqual(list.map((t) => t.name).sort(), ['MGL', 'THA']); const read = (xs) => habitsOf('PUBG Mobile', xs.find((t) => t.name === 'MGL')); const h = read(list); const at = (x) => Object.fromEntries(x.factors.map((y) => [y.k, y]));
  // One match of PUBG Mobile says little: nine eliminations a match are counted after six, and called a habit after twelve.
  const early = at(read(log(6))).kills; assert.equal(early.them.seen.v, 9); assert.equal(early.strong, false); assert.ok(early.sure > 0.8);
  const f = at(h); assert.ok(f.kills.strong, `kills ${f.kills.them.v}`); assert.ok(f.drop.weak); assert.ok(h.pts > 9); assert.deepEqual(meeting(gameModel('PUBG Mobile', {}, { asOf: '2026-12-20' }), h).rows, []);
});

test('drafts from the live log count as drafts, not as results', () => {
  const live = [['pick', 'Fanny'], ['pick', 'Lunox'], ['ban', 'Ling']].map(([type, hero], i) => ({ id: `l${i}`, kind: 'live', title: 'MLBB', nation: 'Myanmar', match: 'Game 1', date: '2026-12-02', at: `2026-12-02T0${i}:00:00Z`, type, hero }));
  const [t] = opponents('MLBB', { notes: live }); assert.equal(t.n, 1); const h = habitsOf('MLBB', t); assert.equal(h.record.n, 0); assert.deepEqual(h.picks.list.map((x) => x.name), ['Fanny', 'Lunox']); assert.equal(h.bans.list[0].name, 'Ling');
});

test('the check: each match is called before it is known; habits beat the coin, a team without habits does not', () => {
  const run = (get, picks, seed) => { const notes = [...matches('MLBB', 'Malaysia', 28, { get, picks, seed }), ...matches('MLBB', 'Myanmar', 28, { seed: seed + 50 })]; const list = opponents('MLBB', { notes }); return hitRate('MLBB', list.find((t) => t.name === 'Malaysia'), crowdOf(list)); };
  const clear = run({ lord1: 0.9, turtle1: 0.1, gold8: 0.85, tower1: 0.85 }, ['Fanny', 'Lunox', 'Khufra'], 7); assert.ok(clear.moments.n > 60 && clear.moments.hit / clear.moments.n > 0.78, JSON.stringify(clear.moments)); assert.ok(clear.picks.hit > clear.picks.simple, JSON.stringify(clear.picks)); assert.equal(clear.games, 25);
  let hit = 0; let n = 0; for (let s = 0; s < 12; s++) { const r = run({}, [], 100 + s); hit += r.moments.hit; n += r.moments.n; } assert.ok(Math.abs(hit / n - 0.5) < 0.09, `without habits ${hit} of ${n}`);
  assert.equal(hitRate('MLBB', { key: 'x', obs: [] }).games, 0);
});

test('every title can hold an opponent, and nothing breaks without data', () => {
  for (const t of MODEL_TITLES) { assert.deepEqual(opponents(t, {}), []); const h = habitsOf(t, { name: 'X', key: 'x', obs: [], met: 0, ours: 0, last: '' }); assert.equal(h.tells.length, 0); assert.equal(h.factors.length, WORLD[t].factors.filter((f) => !f.late).length); assert.deepEqual(meeting(gameModel(t, {}, { asOf: '2026-12-20' }), h).rows, []); }
});
