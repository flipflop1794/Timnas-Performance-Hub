// V1.65 Is the first advice of a model any good? Nobody knows the right answer for a real team, so this makes up teams for
// which it is known: how often they get each point, and what each point is really worth in their games (drawn as widely as
// the model itself is unsure). They play 10, 20, 30 or 60 games; the model sees only those games and says what to practise
// first. Then the truth is opened: what would that team have gained with every point at a champion's level?
//
//   node tools/models/advice_check.mjs [teams per game, default 400] [--write]
//
// `best`: the first advice was the best one. `two`: it was one of the two best. `kept`: the share of the best possible gain
// that the advice would have brought. Compared with giving every team the advice for an average team (`world`), with
// taking the widest gap to a champion as counted (`gap`), and with drawing a point at random (`draw`). `inside`: how often
// the true level of a point lies in the model's own 80% range, which should be about 80.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gameModel } from '../../src/core/game_model.js';
import { WORLD, MODEL_TITLES } from '../../src/core/model_world.js';
import { momentsOf } from '../../src/core/moments.js';
import { sigmoid, logit, goalOdds } from '../../src/core/learn.js';
import { rng } from '../../src/core/stats.js';
import { shiftDay } from '../../src/core/dates.js';

const END = '2026-12-20';
export const SIZES = [10, 20, 30, 60];
const clip = (v, a, b) => Math.min(b, Math.max(a, v));
// How far teams differ from each other. Professional teams of one league or event stand close together (measured: 0.28 on
// the log-odds scale for lords, turtles and turrets in MPL ID Season 18; on the 32 CS teams with 12 maps or more 2.6
// points for first kills, 2.2 and 2.0 for the rounds after them, 5.5 for the pistols) and a team that is good at one
// point is usually good at the others (0.65 to 0.8). A national team meets partners of every level, so its own numbers
// lie further apart: `wide` times as far, 1.6 unless said otherwise.
const tools = (seed, wide) => { const r = rng(seed); const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); const good = gauss(); return { r, gauss, n: (m, s) => m + s * gauss(), team: (m, s) => m + wide * s * (0.8 * good + 0.6 * gauss()) }; };
const game = (title, i, of, x) => ({ title, who: 'us', id: `g${i}`, reportId: `r${Math.floor(i / 3)}`, date: shiftDay(END, -Math.floor((of - 1 - i) / 3)), at: String(i).padStart(4, '0'), no: (i % 3) + 1, partner: 'Sample', level: '', lv: 0, time: '', minutes: null, effort: null, full: null, side: 0, y: null, m: {}, map: '', ...x });
// Solve for x with f(x) = want, f rising.
const solve = (f, want, lo, hi) => { let [a, b] = [lo, hi]; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (f(m) < want) a = m; else b = m; } return (a + b) / 2; };

// ---------------------------------------------------------------- MLBB and Dota 2: a chain of moments
// What comes later leans on what came before (a side that holds the first turret is more often ahead at 8:00), so a better
// start also lifts what follows, and that counts for it.
const LEAN = 0.35; const EVEN = 0.2;
function chainTeam(title, t) {
  const w = WORLD[title]; const defs = momentsOf(title); const fs = w.factors.filter((f) => f.type === 'moment').sort((a, b) => a.at - b.at); const last = fs.length - 1;
  const base = fs.map(() => t.team(0, 0.28)); const weight = fs.map((f, i) => Math.max(0, t.n(f.effect[0], f.effect[1]) * (i === last ? 1 : 0.65))); const own = t.n(0, 0.4); const even = fs.map((f) => (defs.find((d) => d.k === f.k).kind === 'state' ? EVEN : 0));
  // Every way a game can go, each with its chance: how often we get each moment, and how often we win.
  const run = (b) => { const got = fs.map(() => 0); let win = 0; const walk = (i, p, z, lean) => { if (p < 1e-9) return; if (i === fs.length) { win += p * sigmoid(own + z); return; } const q = sigmoid(b[i] + LEAN * lean) * (1 - even[i]); const e = even[i]; got[i] += p * (q + e / 2); walk(i + 1, p * q, z + weight[i], lean + 1); if (e) walk(i + 1, p * e, z, lean); walk(i + 1, p * (1 - q - e), z - weight[i], lean - 1); }; walk(0, 1, 0, 0); return { got, win }; };
  const now = run(base); const gain = {};
  fs.forEach((f, i) => { if (now.got[i] >= f.champ.v) { gain[f.k] = 0; return; } const lift = (x) => base.map((v, j) => (j === i ? x : v)); const x = solve((v) => run(lift(v)).got[i], f.champ.v, base[i], base[i] + 8); gain[f.k] = 100 * (run(lift(x)).win - now.win); });
  const play = (n) => Array.from({ length: n }, (_, k) => { const m = {}; let lean = 0; let z = own; fs.forEach((f, i) => { const u = t.r(); const q = sigmoid(base[i] + LEAN * lean) * (1 - even[i]); const v = u < q ? 1 : u < q + even[i] ? 0 : -1; const state = even[i] > 0; m[f.k] = state ? (v === 1 ? 'ahead' : v ? 'behind' : 'even') : v === 1 ? 'us' : 'them'; lean += v; z += v * weight[i]; }); const y = t.r() < sigmoid(z) ? 1 : 0; const d = w.factors.find((f) => f.k === 'deaths'); return game(title, k, n, { y, m, deaths: Math.max(0, d.avg * (y ? 0.8 : 1.2) + t.n(0, d.spread * 0.7)) }); });
  return { gain, play, level: Object.fromEntries(fs.map((f, i) => [f.k, now.got[i]])) };
}

// ---------------------------------------------------------------- CS2: rounds
// First kill, man advantage, man down and the two sides make a normal round; a pistol round decides the two after it as
// often as it did on the 673 maps the model was trained on.
const AFTER = [0.795, 0.625];
// CT sides won 55.65% of all rounds. The three rounds of a half that hang on the pistol are even between equal teams, so the
// other nine carry the whole difference.
const TILT = (0.0565 * 12) / 9;
function roundTeam(title, t) {
  const w = WORLD[title]; const champ = (k) => w.factors.find((f) => f.k === k).champ.v;
  const x = { fk: clip(t.team(0.5, 0.026), 0.35, 0.65), conv: clip(t.team(0.75, 0.022), 0.6, 0.9), sal: clip(t.team(0.25, 0.02), 0.1, 0.4), ct: t.team(0, 0.022), t: t.team(0, 0.016), p1: clip(t.team(0.5, 0.055), 0.2, 0.8), p2: clip(t.team(0.5, 0.055), 0.2, 0.8) };
  const parts = (q, ct) => { const d = ct ? TILT + q.ct : -TILT + q.t; return { fk: q.fk, conv: clip(q.conv + d, 0.02, 0.98), sal: clip(q.sal + d, 0.02, 0.98) }; };
  const normal = (q, ct) => { const p = parts(q, ct); return p.fk * p.conv + (1 - p.fk) * p.sal; };
  const chanceOf = (q, i, ct, pistol) => (i === 1 ? q.p1 : i === 13 ? q.p2 : i === 2 || i === 14 ? (pistol ? AFTER[0] : 1 - AFTER[0]) : i === 3 || i === 15 ? (pistol ? AFTER[1] : 1 - AFTER[1]) : normal(q, ct));
  const map = (q) => { let sum = 0; for (const start of [true, false]) { const memo = new Map(); const f = (a, b, pistol) => { if (a === 13) return 1; if (b === 13) return 0; if (a === 12 && b === 12) { const p = (normal(q, true) + normal(q, false)) / 2; return (p * p) / (p * p + (1 - p) * (1 - p)); } const key = a * 100 + b * 2 + (pistol ? 1 : 0); if (memo.has(key)) return memo.get(key); const i = a + b + 1; const p = chanceOf(q, i, i <= 12 ? start : !start, pistol); const now = i === 1 || i === 13; const v = p * f(a + 1, b, now ? true : pistol) + (1 - p) * f(a, b + 1, now ? false : pistol); memo.set(key, v); return v; }; sum += f(0, 0, false) / 2; } return sum; };
  // What a coach would count over many maps: every round of a half, the pistol and the two after it included, exactly as
  // the numbers of the professionals were counted.
  const counted = (q) => {
    const c = { fk: 0, fkw: 0, lost: 0, saved: 0, ct: 0, t: 0 }; const pistol = (q.p1 + q.p2) / 2; const after = AFTER.map((v) => pistol * v + (1 - pistol) * (1 - v));
    for (const ct of [true, false]) { const p = parts(q, ct); const [a, b, d, e] = [p.fk * p.conv, (1 - p.fk) * p.sal, p.fk * (1 - p.conv), (1 - p.fk) * (1 - p.sal)];
      for (const [times, win] of [[9, normal(q, ct)], [1, pistol], [1, after[0]], [1, after[1]]]) { const fw = (win * a) / (a + b); const fl = ((1 - win) * d) / (d + e); c.fk += times * (fw + fl); c.fkw += times * fw; c.lost += times * (1 - fw - fl); c.saved += times * (win - fw); c[ct ? 'ct' : 't'] += (times * win) / 12; } }
    return { fk: c.fk / 24, conv: c.fkw / c.fk, sal: c.saved / c.lost, ct: c.ct, t: c.t, p1: q.p1, p2: q.p2 };
  };
  const now = map(x); const level = counted(x); const gain = {};
  // A point lifted until it is counted at a champion's level, everything else as it was.
  const RANGE = { fk: [0.05, 0.98], conv: [0.05, 0.95], sal: [0.02, 0.9], p1: [0.02, 0.98], p2: [0.02, 0.98], ct: [-0.4, 0.6], t: [-0.4, 0.6] };
  for (const k of Object.keys(RANGE)) gain[k] = level[k] >= champ(k) ? 0 : Math.max(0, 100 * (map({ ...x, [k]: solve((v) => counted({ ...x, [k]: v })[k], champ(k), x[k], RANGE[k][1]) }) - now));
  const play = (n) => Array.from({ length: n }, (_, g) => {
    const start = t.r() < 0.5; let us = 0; let them = 0; let cts = 0; let fk = 0; let fkl = 0; let pistol = false; const m = { start: start ? 'CT' : 'T' };
    for (let i = 1; (us < 13 && them < 13) || (us >= 12 && them >= 12 && Math.abs(us - them) < 2); i++) {
      const ct = i <= 12 ? start : i <= 24 ? !start : i % 2 === 0; const win = t.r() < (i <= 24 ? chanceOf(x, i, ct, pistol) : normal(x, ct)); const p = parts(x, ct); const [a, b] = win ? [p.fk * p.conv, (1 - p.fk) * p.sal] : [p.fk * (1 - p.conv), (1 - p.fk) * (1 - p.sal)]; const first = t.r() < a / (a + b);
      if (i === 1) { pistol = win; m.p1 = win ? 'us' : 'them'; } if (i === 13) { pistol = win; m.p2 = win ? 'us' : 'them'; } if (first) { fk++; if (!win) fkl++; } if (win) { us++; if (ct) cts++; } else them++;
    }
    return game(title, g, n, { y: us > them ? 1 : 0, us, them, ct: cts, map: 'Sample', m: { ...m, fk, fkl } });
  });
  return { gain, play, level };
}

// ---------------------------------------------------------------- PUBG Mobile: points
function pointsTeam(title, t) {
  const w = WORLD[title]; const fs = w.factors.filter((f) => f.type === 'moment'); const defs = momentsOf(title); const PTS = [10, 6, 5, 4, 3, 2, 1, 1]; const of = (k) => w.factors.find((f) => f.k === k); const pts = (place) => PTS[place - 1] || 0;
  // Habits are a team's own choice, so teams lie further apart on them; the totals of the sixteen finalists of PMGC 2026
  // lie 1.6 points a match apart, and the luck of nineteen matches explains all but 0.7 of that; the habits alone give 0.6.
  const level = Object.fromEntries(fs.map((f) => [f.k, sigmoid(t.n(logit(0.6), 0.7))])); const worth = Object.fromEntries(fs.map((f) => [f.k, Math.max(0, t.n(f.effect[0], f.effect[1]))])); const own = { place: t.team(0, 0.15), kills: t.team(0, 0.2) };
  // Sixteen places, all equally likely for an average team (two points a match); a better match leans towards the top.
  const lean = (z) => { const q = Array.from({ length: 16 }, (_, i) => Math.exp((-z * (i - 7.5)) / 7.5)); const all = q.reduce((x, y) => x + y, 0); return q.map((v) => v / all); }; const mean = (q) => q.reduce((x, v, i) => x + v * pts(i + 1), 0);
  const grid = Array.from({ length: 81 }, (_, i) => { const q = lean((i - 40) / 10); return { q, m: mean(q) }; }); const like = (want) => grid.reduce((x, y) => (Math.abs(y.m - want) < Math.abs(x.m - want) ? y : x)).q;
  const luck = () => { let g = 0; for (let i = 0; i < 3; i++) g -= Math.log(1 - t.r()); return g / 3; }; const poisson = (l) => { let k = 0; let p = Math.exp(-l); let u = t.r(); while (u > p && k < 30) { u -= p; k++; p *= l / k; } return k; };
  const one = () => {
    // Who lives longer shoots more: the best four places get 1.7 times the eliminations, the last eight 0.6 times.
    const v = {}; for (const f of fs) v[f.k] = t.r() < level[f.k] ? 1 : 0; const shift = fs.reduce((x, f) => x + worth[f.k] * (v[f.k] - 0.6), 0); const q = like(clip(of('place').avg + own.place + shift / 2, 0.3, 8)); let u = t.r(); let place = 1; while (place < 16 && u > q[place - 1]) { u -= q[place - 1]; place++; }
    const kills = poisson(clip(of('kills').avg + own.kills + shift / 2, 0.3, 14) * luck() * (place <= 4 ? 1.7 : place <= 8 ? 1.1 : 0.6)); return { v, kills, place, pts: pts(place) + kills };
  };
  const many = Array.from({ length: 8000 }, one); const avg = (f, xs = many) => xs.reduce((x, y) => x + f(y), 0) / xs.length; const gain = { place: Math.max(0, of('place').champ.v - avg((x) => pts(x.place))), kills: Math.max(0, of('kills').champ.v - avg((x) => x.kills)) };
  for (const f of fs) { const on = many.filter((x) => x.v[f.k]); const off = many.filter((x) => !x.v[f.k]); gain[f.k] = on.length > 50 && off.length > 50 ? Math.max(0, (f.champ.v - level[f.k]) * worth[f.k]) : 0; }
  const say = (k, v) => defs.find((z) => z.k === k).opts[v ? 0 : 1][0];
  const play = (n) => Array.from({ length: n }, (_, i) => { const x = one(); return game(title, i, n, { place: x.place, kills: x.kills, pts: x.pts, m: Object.fromEntries(fs.map((f) => [f.k, say(f.k, x.v[f.k])])) }); });
  return { gain, play, level: { ...level, place: avg((x) => pts(x.place)), kills: avg((x) => x.kills) } };
}

// ---------------------------------------------------------------- eFootball: goals in three parts of the match
const PART = [0.45, 0.35, 0.2]; const SET = 0.25;
const pois = (l) => { const out = [Math.exp(-l)]; for (let k = 1; k <= 10; k++) out.push((out[k - 1] * l) / k); return out; };
function goalTeam(title, t) {
  const w = WORLD[title]; const champ = (k) => w.factors.find((f) => f.k === k).champ.v; const G = clip(t.team(1.4, 0.3), 0.4, 3.4); const A = clip(t.team(1.4, -0.27), 0.4, 3.2); const tilt = (s) => [0, 1, 2].map(() => Math.exp(t.n(0, s)));
  const f = PART.map((p, i) => p * G * tilt(0.25)[i]); const a = PART.map((p, i) => p * A * tilt(0.25)[i]); const sf = SET * Math.exp(t.n(0, 0.4)); const sa = SET * Math.exp(t.n(0, 0.4)); const sum = (x) => x.reduce((p, q) => p + q, 0);
  const value = (x, y) => { const o = goalOdds(sum(x), sum(y)); return 100 * (o.win + o.draw / 2); }; const now = value(f, a); const gain = { gf: Math.max(0, value(f.map((v) => (v * Math.max(sum(f), champ('gf'))) / sum(f)), a) - now), ga: Math.max(0, value(f, a.map((v) => (v * Math.min(sum(a), champ('ga'))) / sum(a))) - now) };
  const duel = (x, y) => { const P = pois(x); const Q = pois(y); let win = 0; let even = 0; P.forEach((p, i) => Q.forEach((q, j) => { if (i > j) win += p * q; else if (i === j) even += p * q; })); return { win, even }; };
  // More of the first part: we score more in it and concede less, until the level is a champion's. The same for the others.
  const first = (x, y) => { let p = 0; let none = 1; x.forEach((v, i) => { const any = 1 - Math.exp(-(v + y[i])); p += none * any * (v / (v + y[i])); none *= 1 - any; }); return p / (1 - none); };
  const at = (i, s) => [f.map((v, j) => (i.includes(j) ? v * s : v)), a.map((v, j) => (i.includes(j) ? v / s : v))];
  const lift = (k, level, i) => { if (level(1) >= champ(k)) { gain[k] = 0; return; } const s = solve(level, champ(k), 1, 6); gain[k] = Math.max(0, value(...at(i, s)) - now); };
  lift('g1', (s) => first(...at([0], s)), [0]); lift('ht', (s) => { const [x, y] = at([0], s); const d = duel(x[0], y[0]); return d.win + d.even / 2; }, [0]); lift('late', (s) => { const [x, y] = at([2], s); const d = duel(x[2], y[2]); return d.win / (1 - d.even); }, [2]);
  { const level = (s) => { const d = duel(sum(f) * sf * s, (sum(a) * sa) / s); return d.win / (1 - d.even); }; if (level(1) >= champ('set')) gain.set = 0; else { const s = solve(level, champ('set'), 1, 6); gain.set = Math.max(0, value([sum(f) * (1 + sf * (s - 1))], [sum(a) * (1 - sa * (1 - 1 / s))]) - now); } }
  const draw = (l) => { const p = pois(l); let u = t.r(); let k = 0; while (k < 10 && u > p[k]) { u -= p[k]; k++; } return k; };
  const play = (n) => Array.from({ length: n }, (_, i) => {
    const x = f.map(draw); const y = a.map(draw); const [us, them] = [sum(x), sum(y)]; const j = [0, 1, 2].find((z) => x[z] + y[z] > 0); const g1 = j == null ? 'none' : t.r() < f[j] / (f[j] + a[j]) ? (x[j] ? 'us' : 'them') : y[j] ? 'them' : 'us'; const some = (n0, q) => Array.from({ length: n0 }, () => t.r() < q).filter(Boolean).length; const [s1, s2] = [some(us, sf), some(them, sa)]; const who = (p, q) => (p === q ? 'none' : p > q ? 'us' : 'them');
    return game(title, i, n, { us, them, y: us > them ? 1 : us < them ? 0 : 0.5, m: { g1, ht: x[0] > y[0] ? 'ahead' : x[0] < y[0] ? 'behind' : 'even', late: who(x[2], y[2]), set: who(s1, s2) } });
  });
  return { gain, play, level: { gf: sum(f), ga: sum(a), g1: first(f, a) } };
}

export const TEAM = { chain: chainTeam, rounds: roundTeam, points: pointsTeam, goals: goalTeam };
// Below this the team has nothing left to gain and no advice can be right or wrong.
const LEAST = { points: 0.3 };

export function adviceCheck(title, { teams = 400, sizes = SIZES, seed = 1, wide = 1.6 } = {}) {
  const w = WORLD[title]; const rows = Object.fromEntries(sizes.map((n) => [n, { n, teams: 0, none: 0, late: 0, inside: [0, 0], model: [0, 0, 0], world: [0, 0, 0], gap: [0, 0, 0], draw: [0, 0, 0] }]));
  const average = gameModel(title, {}, { asOf: END, obs: [] }).order.filter((f) => !f.late).sort((a, b) => b.top - a.top)[0].k;
  for (let s = 0; s < teams; s++) {
    const t = tools(seed * 100003 + s, wide); const team = TEAM[w.engine](title, t); const rank = Object.entries(team.gain).sort((a, b) => b[1] - a[1]); if (rank[0][1] < (LEAST[w.engine] ?? 2)) continue; const best = rank[0][1]; const second = rank[1][1];
    const mark = (slot, k) => { const g = team.gain[k] ?? 0; slot[0] += g >= best - 1e-9 ? 1 : 0; slot[1] += g >= second - 1e-9 && g > 0 ? 1 : 0; slot[2] += g / best; }; const keys = Object.keys(team.gain); const long = team.play(Math.max(...sizes));
    for (const n of sizes) {
      const obs = long.slice(-n); const m = gameModel(title, {}, { asOf: END, obs }); const row = rows[n]; row.teams++; for (const x of m.factors) { const real = team.level[x.k]; if (real == null || !x.us.n) continue; row.inside[1]++; if (real >= x.us.lo && real <= x.us.hi) row.inside[0]++; } const head = m.first[0]; if (head?.late) row.late++; const f = m.first.find((x) => !x.late);
      if (f) mark(row.model, f.k); else row.none++; mark(row.world, average);
      const wide = m.factors.filter((x) => !x.late && x.us.raw != null).map((x) => [x.k, (x.type === 'avg' ? ((x.better === 'down' ? -1 : 1) * (x.champ.v - x.us.raw)) / x.spread : x.champ.v - x.us.raw)]).sort((a, b) => b[1] - a[1])[0]; if (wide) mark(row.gap, wide[0]);
      for (const k of keys) { const one = [0, 0, 0]; mark(one, k); one.forEach((v, i) => { row.draw[i] += v / keys.length; }); }
    }
  }
  const share = (r, slot) => r[slot].map((v) => Math.round((1000 * v) / r.teams) / 10);
  return { title, average, rows: sizes.map((n) => { const r = rows[n]; return { games: n, teams: r.teams, none: Math.round((1000 * r.none) / r.teams) / 10, late: Math.round((1000 * r.late) / r.teams) / 10, inside: Math.round((1000 * r.inside[0]) / r.inside[1]) / 10, model: share(r, 'model'), world: share(r, 'world'), gap: share(r, 'gap'), draw: share(r, 'draw') }; }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const teams = Number(process.argv[2]) || 400; const out = [];
  for (const title of MODEL_TITLES) {
    const c = adviceCheck(title, { teams }); out.push(c); console.log(`\n${title}  (an average team would hear: ${c.average})\n  games  teams   model: best/two/kept    world            gap              draw            no advice  deaths first  inside`);
    for (const r of c.rows) console.log(`  ${String(r.games).padStart(4)}  ${String(r.teams).padStart(5)}   ${[r.model, r.world, r.gap, r.draw].map((x) => x.map((v) => v.toFixed(0).padStart(4)).join(' ')).join('  |')}   |  ${r.none.toFixed(0).padStart(3)}  ${r.late.toFixed(0).padStart(3)}         ${r.inside.toFixed(0).padStart(3)}`);
  }
  if (process.argv.includes('--write')) writeFileSync(new URL('../../research_notes/models/advice_check.json', import.meta.url), `{\n "made": "node tools/models/advice_check.mjs ${teams} --write",\n "teams": ${teams},\n "order": ["best", "one of the two best", "share of the best gain"],\n "checks": [\n${out.map((c) => `  { "title": ${JSON.stringify(c.title)}, "average": ${JSON.stringify(c.average)}, "rows": [\n${c.rows.map((r) => `   ${JSON.stringify(r)}`).join(',\n')} ] }`).join(',\n')}\n ]\n}\n`);
}
