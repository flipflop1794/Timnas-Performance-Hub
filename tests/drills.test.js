// V1.65 the drills of the seven models: every point of every game has one, both languages, they fit a timed session, and
// the hub can tell whether the games changed after them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRILLS, drillsFor, drillBlock, adviceFor, PATTERN_ADVICE, trained, windowOf, WINDOW } from '../src/core/drills.js';
import { WORLD, MODEL_TITLES } from '../src/core/model_world.js';
import { sessionBlocks, MAX_BLOCKS } from '../src/core/practice.js';
import { scrimReport } from '../src/core/reports.js';
import { gameModel, beforeAfter, patterns, observations } from '../src/core/game_model.js';
import { mlbbSessions, brSessions } from './helpers/model_games.js';

test('every point a model measures has a drill, and every drill trains a point the model measures', () => {
  for (const t of MODEL_TITLES) {
    const ks = WORLD[t].factors.map((f) => f.k); for (const k of ks) assert.ok(drillsFor(t, k).length, `${t}: no drill for ${k}`);
    for (const d of DRILLS[t]) assert.ok(ks.includes(d.f), `${t}: "${d.name.en}" trains ${d.f}, which is not measured`);
    const names = DRILLS[t].map((d) => d.name.en); assert.equal(new Set(names).size, names.length, `${t}: two drills share a name`);
  }
});

test('every drill fits the session plan in both languages, uncut, and keeps the point it trains', () => {
  for (const t of MODEL_TITLES) for (const d of DRILLS[t]) for (const lang of ['en', 'id']) {
    const b = drillBlock(d, lang); const [saved] = sessionBlocks([b]); assert.deepEqual(saved, b, `${t} ${lang}: "${b.name}" is cut or changed when saved`);
    assert.ok(d.how[lang].length > 30, `${t}: "${b.name}" says how it runs`); assert.ok(!/undefined|TODO/.test(JSON.stringify(b)));
  }
  assert.ok(MAX_BLOCKS >= 4);
});

test('Indonesian drills are Indonesian: no English sentence was left standing', () => {
  for (const t of MODEL_TITLES) for (const d of DRILLS[t]) for (const x of ['name', 'how', 'objective', 'criterion']) {
    const s = d[x].id; assert.notEqual(s, d[x].en, `${t}: ${x} of "${d.name.en}"`); assert.ok(!/\b(the|with|when|before|every|against)\b/i.test(s), `${t}: "${s}"`);
  }
});

test('every pattern the model can find has advice in both languages', () => {
  for (const [k, pair] of Object.entries(PATTERN_ADVICE)) for (const a of pair) if (a) { assert.ok(a.en && a.id, k); assert.ok(a.en.length < 170 && a.id.length < 190, `${k}: ${a.id.length}`); }
  const m = gameModel('MLBB', mlbbSessions({ sessions: 90, per: 4, seed: 5, twist: ({ prev }) => (prev === 0 ? -1.4 : 0) }), { asOf: '2026-12-20' });
  for (const p of patterns(m)) assert.ok(adviceFor(p) || ['hero', 'against', 'partner', 'map', 'length', 'start', 'side'].includes(p.dim), p.dim);
});

const drill = drillsFor('MLBB', 'lord1')[0];
const plan = (date, met) => ({ ...scrimReport({ title: 'MLBB', date, partner: 'Sample Z', partnerLevel: 'Tier 2', roster: 'Full national roster', won: 1, lost: 1, adjust: 'x', by: 'Sample Coach', drills: [{ ...drillBlock(drill, 'en'), met }] }), id: `D-${date}` });

test('did it work: the games before the first drill against the games since, and "too early" until there are enough', () => {
  const weak = mlbbSessions({ sessions: 14, per: 4, seed: 3, end: '2026-11-20', get: { lord1: 0.2 } }); const strong = mlbbSessions({ sessions: 12, per: 4, seed: 4, end: '2026-12-20', get: { lord1: 0.85 } });
  const ids = (d, tag) => ({ reports: d.reports.map((r) => ({ ...r, id: `${tag}${r.id}` })), games: d.games.map((g) => ({ ...g, id: `${tag}${g.id}`, reportId: `${tag}${g.reportId}` })) }); const [a, b] = [ids(weak, 'a'), ids(strong, 'b')];
  const reports = [...a.reports, plan('2026-11-22', 'yes'), plan('2026-11-29', 'no'), plan('2026-12-02', 'not tried'), ...b.reports]; const data = { reports, games: [...a.games, ...b.games] };
  const [t] = trained('MLBB', reports); assert.deepEqual({ k: t.k, since: t.since, last: t.last, times: t.times, met: t.met }, { k: 'lord1', since: '2026-11-22', last: '2026-11-29', times: 2, met: 1 });
  assert.deepEqual(windowOf(t).after, ['2026-11-22', null]); assert.equal(WINDOW, 60);
  const m = gameModel('MLBB', data, { asOf: '2026-12-20' }); const x = beforeAfter(m, 'lord1', t.since); assert.equal(x.verdict, 'better', JSON.stringify([x.before.raw, x.after.raw, x.sure])); assert.ok(x.before.raw < 0.35 && x.after.raw > 0.7);
  assert.equal(beforeAfter(m, 'turtle1', t.since).verdict, 'same'); assert.equal(beforeAfter(m, 'lord1', '2026-12-20').verdict, 'early', 'one day of games is no verdict'); assert.equal(beforeAfter(m, 'nothing', t.since), null);
  const down = gameModel('MLBB', { reports: [...b.reports.map((r) => ({ ...r, date: r.date.replace('2026-12', '2026-10').replace('2026-11', '2026-09') }))], games: [] }, { asOf: '2026-12-20' }); assert.equal(beforeAfter(down, 'lord1', '2026-11-22').verdict, 'early');
});

test('fewer deaths count as better, more as worse', () => {
  const base = mlbbSessions({ sessions: 24, per: 3, seed: 8 }); const cut = '2026-11-26';
  const games = base.games.map((g) => ({ ...g, players: g.players.map((p) => (p.team === 'ours' ? { ...p, stats: { ...p.stats, deaths: g.date < cut ? 3 : 1 } } : p)) })); const m = gameModel('MLBB', { ...base, games }, { asOf: '2026-12-20' });
  const x = beforeAfter(m, 'deaths', cut); assert.equal(x.verdict, 'better'); assert.ok(x.before.raw > x.after.raw);
});

test('a drill of the point counts once per report, whatever its result, and other titles stay out', () => {
  const reports = [plan('2026-12-01', 'yes'), { ...plan('2026-12-02', 'yes'), title: 'MLBB Women' }]; assert.equal(trained('MLBB', reports)[0].times, 1); assert.equal(trained('MLBB', []).length, 0); assert.equal(trained('MLBB', [plan('2026-12-01', 'not tried')]).length, 0, 'planned but not tried is not training');
  assert.equal(observations('PUBG Mobile', brSessions({ sessions: 2 })).length > 0, true);
});
