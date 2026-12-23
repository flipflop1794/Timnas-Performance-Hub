// V1.65 every number the models start from can be traced: to a training run, to a published table, or it says "starting guess".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WORLD, SOURCES, KINDS, MODEL_TITLES, championRate, factorBy } from '../src/core/model_world.js';
import { MOMENTS, momentBy } from '../src/core/moments.js';
import { goalOdds } from '../src/core/learn.js';

const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const csv = (p) => { const [head, ...rows] = rd(p).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split(',')); return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] !== '' && !isNaN(r[i]) ? Number(r[i]) : r[i]]))); };
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} should be ${b}`);
const sum = (xs, k) => xs.reduce((a, x) => a + x[k], 0);

test('seven teams, seven models; every factor is complete in both languages and says where it comes from', () => {
  assert.deepEqual(MODEL_TITLES.slice().sort(), Object.keys(WORLD).sort()); assert.equal(MODEL_TITLES.length, 7);
  const text = (t, what) => assert.ok(t?.en?.trim() && t?.id?.trim(), `${what} needs English and Indonesian`);
  for (const [title, w] of Object.entries(WORLD)) {
    for (const k of ['name', 'how', 'learned']) text(w[k], `${title} ${k}`);
    assert.ok(w.lessons.length >= 3 && w.need > 0, title);
    for (const f of w.factors) {
      text(f.name, `${title} ${f.k}`); text(f.why, `${title} ${f.k} why`); assert.ok(KINDS[f.kind] && KINDS[f.champ.kind], `${title} ${f.k} kind`);
      for (const s of [...f.src, ...f.champ.src]) assert.ok(SOURCES[s], `${title} ${f.k}: source ${s}`);
      if (f.kind === 'trained' || f.kind === 'published') assert.ok(f.src.length, `${title} ${f.k}: a ${f.kind} number needs its source`);
      if (f.type === 'moment') { assert.ok(momentBy(title, f.k), `${title} ${f.k} is not a key moment`); assert.equal(f.effect.length, 2); assert.ok(f.effect[1] > 0); }
      if (f.type !== 'avg') assert.ok(f.champ.v > 0 && f.champ.v < 1);
    }
    for (const l of w.lessons) { text(l.t, `${title} lesson`); assert.ok(l.kind === 'derived' || l.src.length, title); }
  }
  for (const [k, s] of Object.entries(SOURCES)) { text(s.what, k); assert.match(s.url, /^https:\/\//); }
  for (const list of Object.values(MOMENTS)) { assert.ok(list.length <= 5, 'at most five taps'); for (const m of list) { text(m.name, m.k); for (const [, l] of m.opts || []) text(l, m.k); } }
});

test('CS2: the shipped numbers are those of the training run on 673 maps', () => {
  const r = JSON.parse(rd('research_notes/models/cs2_esta.json')); const f = (k) => factorBy('CS2', k);
  assert.equal(r.maps, 673); assert.equal(WORLD.CS2.games, r.maps); assert.ok(WORLD.CS2.learned.en.startsWith(r.rounds.toLocaleString('en-US')), `${r.rounds} rounds`); assert.equal(r.events, 11);
  for (const k of ['fk', 'conv', 'sal', 'ct', 't']) { near(f(k).champ.v, r.champions[k], 0.0007, `champion ${k}`); near(f(k).avg, r.everybody[k], 0.0007, `everybody ${k}`); assert.equal(f(k).champ.of, r.champions.maps); }
  for (const k of ['p1', 'p2']) { near(f(k).champ.v, r.champions[k], 0.0007, `champion ${k}`); assert.deepEqual(f(k).effect.map((x) => x.toFixed(2)), r.worth_after_what_came_before[k].map((x) => x.toFixed(2))); assert.deepEqual(f(k).reader, r.weights[k]); }
  assert.deepEqual(f('fk').reader, r.weights.fk_per_10_points);
  assert.deepEqual([f('fk').alone.won, f('fk').alone.of], r.counts.more_first_kills_won); assert.deepEqual([f('p1').alone.won, f('p1').alone.of], r.counts.first_pistol_won); assert.deepEqual([f('p2').alone.won, f('p2').alone.of], r.counts.second_pistol_won);
  const e = WORLD.CS2.exam; assert.equal(e.right, r.exam_on_events_left_out.right); assert.equal(e.simple, r.exam_on_events_left_out.first_pistol_alone); assert.deepEqual(e.calibration, r.exam_on_events_left_out.calibration);
  for (const [said, was, n] of e.calibration) if (n >= 50) assert.ok(Math.abs(said - was) <= 0.05, 'what it says comes true about that often');
  // The sentences on the page.
  const c = r.counts; near(c.round_won_after_losing_first_player_traded[0] / c.round_won_after_losing_first_player_traded[1], 0.38, 0.006, 'traded'); near(c.round_won_after_losing_first_player_not_traded[0] / c.round_won_after_losing_first_player_not_traded[1], 0.19, 0.005, 'not traded');
  near(c.both_pistols_won[0] / c.both_pistols_won[1], 0.68, 0.005, 'both pistols'); near(c.map_won_by_half_time_lead[1][0] / c.map_won_by_half_time_lead[1][1], 0.54, 0.006, 'one round ahead'); near(c.map_won_by_half_time_lead[5][0] / c.map_won_by_half_time_lead[5][1], 5 / 6, 0.006, 'five rounds ahead');
});

test('the way champion levels are worked out for the other games is close to the real champions of CS', () => {
  const r = JSON.parse(rd('research_notes/models/cs2_esta.json'));
  near(championRate(0.614), r.champions.p1, 0.07, 'first pistol'); near(championRate(0.8), 0.65, 0.001, 'more first kills'); assert.equal(championRate(0.5), 0.5);
});

test('MLBB: shares of the best three and the worst three of MPL ID Season 18', () => {
  const T = csv('research_notes/models/mpl_id_s18.csv'); assert.equal(T.length, 9); const games = sum(T, 'won'); assert.equal(games, 215); assert.equal(sum(T, 'lost'), 215); near(sum(T, 'kills'), sum(T, 'deaths'), 5, 'kills and deaths');
  const share = (ts, k) => sum(ts, k) / (ts.reduce((a, t) => a + t.won + t.lost, 0) * sum(T, k) / games); const deaths = (ts) => sum(ts, 'deaths') / ts.reduce((a, t) => a + t.won + t.lost, 0);
  const top = T.filter((t) => t.finish <= 3); const low = T.filter((t) => t.finish >= 7); assert.equal(top.length, 3); assert.equal(low.length, 3); const f = (k) => factorBy('MLBB', k).champ.v;
  near(share(top, 'lords'), f('lord1'), 0.0007, 'lords'); near(share(top, 'turtles'), f('turtle1'), 0.0007, 'turtles'); near(share(top, 'turrets'), f('tower1'), 0.0007, 'turrets'); near(deaths(top), f('deaths'), 0.05, 'deaths');
  near(share(low, 'lords'), 0.39, 0.005, 'lords of the last three'); near(deaths(low), 13.4, 0.05, 'deaths of the last three'); near(share(T.filter((t) => t.finish === 1), 'turtles'), 0.45, 0.006, 'turtles of the champion');
  near(share(T.filter((t) => ['NAVI', 'Team Liquid ID'].includes(t.team)), 'lords'), 0.61, 0.005, 'lords of the two best of the season'); near(sum(T, 'deaths') / 430, factorBy('MLBB', 'deaths').avg, 0.06, 'average deaths');
  near(WORLD.MLBB.side.won / WORLD.MLBB.side.of, 0.57, 0.005, 'blue side'); near(Math.log(107 / 80), WORLD.MLBB.side.effect[0], 0.005, 'weight of the blue side');
});

test('PUBG Mobile: the champion against an average finalist of PMGC 2026', () => {
  const T = csv('research_notes/models/pmgc_2026_finals.csv'); const n = 19; const [a] = T; const f = (k) => factorBy('PUBG Mobile', k);
  for (const t of T.slice(0, 8)) assert.equal(t.placement + t.eliminations, t.total, t.team);
  near(a.placement / n, f('place').champ.v, 0.05, 'placement'); near(a.eliminations / n, f('kills').champ.v, 0.05, 'eliminations'); near(a.total / n, WORLD['PUBG Mobile'].points.champ, 0.01, 'points'); near(sum(T, 'total') / 16 / n, WORLD['PUBG Mobile'].points.avg, 0.01, 'average');
  near((10 + 6 + 5 + 4 + 3 + 2 + 1 + 1) / 16, f('place').avg, 1e-9, 'average placement points'); near(sum(T, 'total') / 16 / n - 2, f('kills').avg, 0.05, 'average eliminations'); assert.equal(a.total - T[7].total, 50); assert.equal(a.placement - T[7].placement, 32);
});

test('how far teams really differ: the numbers behind `trust`, from the same tables', () => {
  const sd = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)); };
  // MPL ID: the share of lords, turtles and turrets per team on the log-odds scale, after taking out the luck of the draw.
  const T = csv('research_notes/models/mpl_id_s18.csv'); const games = sum(T, 'won'); const real = ['lords', 'turtles', 'turrets'].map((k) => { const per = sum(T, k) / games; const n = (t) => t.won + t.lost; const luck = T.reduce((a, t) => a + 4 / (per * n(t)), 0) / T.length; return Math.sqrt(sd(T.map((t) => { const p = t[k] / (per * n(t)); return Math.log(p / (1 - p)); })) ** 2 - luck); });
  near(real.reduce((a, b) => a + b, 0) / 3, 0.26, 0.03, 'teams of one league'); for (const f of WORLD.MLBB.factors.filter((x) => x.type === 'moment')) { const apart = Math.sqrt(4 / f.trust); assert.ok(apart > real[0] && apart < 2.6 * real[0], `${f.k}: ${apart} against ${real[0]}`); }
  // PMGC 2026: most of the distance between the finalists is the luck of nineteen matches.
  const P = csv('research_notes/models/pmgc_2026_finals.csv'); const all = sd(P.map((t) => t.total / 19)); const luck = WORLD['PUBG Mobile'].points.noise / Math.sqrt(19); near(all, 1.6, 0.06, 'finalists apart'); near(Math.sqrt(all ** 2 - luck ** 2), 0.7, 0.12, 'without luck');
  // CS: the training run measures it on 32 teams.
  const r = JSON.parse(rd('research_notes/models/cs2_esta.json')).teams_apart; assert.equal(r.teams, 32); near(r.sd.fk, 0.026, 0.0006, 'first kills'); near(r.sd.conv, 0.022, 0.0006, 'rounds after them'); near(r.sd.sal, 0.02, 0.0006, 'rounds saved'); near(r.sd.pistol, 0.055, 0.0006, 'pistols'); for (const v of [r.go_together['fk~conv'], r.go_together['fk~sal'], r.go_together['conv~sal']]) assert.ok(v >= 0.64 && v <= 0.81); assert.ok(WORLD.CS2.together < 0.65);
});

test('Dota 2 and eFootball: the plain counts match their sources', () => {
  const s = (k) => factorBy('Dota 2', k); near(s('rosh1').alone.won / s('rosh1').alone.of, 0.781, 0.001, 'Roshan'); near(s('torm1').alone.won / s('torm1').alone.of, 0.63, 0.001, 'Tormentor');
  // 743 public games of our players, from the file shipped with the hub.
  const rows = rd('data/dota/ina_pro_matches.csv').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').map(Number)); assert.equal(rows.length, 743); const win = (t) => { const x = rows.filter((r) => t(r[6])); return x.filter((r) => r[3] === 1).length / x.length; };
  near(win((d) => d <= 2), 0.91, 0.006, 'two deaths or fewer'); near(win((d) => d >= 9), 0.19, 0.006, 'nine or more'); const mean = (w) => { const x = rows.filter((r) => r[3] === w); return x.reduce((a, r) => a + r[6], 0) / x.length; }; near(mean(1), s('deaths').champ.v, 0.05, 'deaths in wins'); near(mean(0), 7.1, 0.06, 'deaths in losses');
  const o = goalOdds(factorBy('eFootball', 'gf').champ.v, factorBy('eFootball', 'ga').champ.v); near(o.win, 0.75, 0.005, 'three matches in four');
});
