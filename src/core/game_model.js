// V1.65 Seven models, one per team: what wins this game, how far we are from a champion, what we do ourselves, and what
// to practise first. Each starts from what the world knows (src/core/model_world.js) and learns again in the browser,
// from the hub's own records, every time a report is saved. Nothing is stored and nothing new is asked about athletes.
// Words used here: an "observation" is one game, map or match with its result and what is known about it; a "factor" is
// something that happens in a game and can be practised.
import { WORLD } from './model_world.js';
import { momentsOf, momentValue, hasMoments, gameMoments, rowMoments } from './moments.js';
import { rowKind, rowResult, placementPoints } from './comp_rows.js';
import { latestGames } from './capture.js';
import { localDay, shiftDay } from './dates.js';
import { fitLogit, fitLinear, chance, sigmoid, rate, above, average, mapChance, goalOdds, grade, phi, Z80 } from './learn.js';

const LEVEL = { 'Tier 1 international': 1.5, 'Tier 1 domestic': 0.5, 'Tier 2': -0.5, 'Academy / amateur': -1.5 };
const PRIOR = { own: [0, 0.6], level: [-0.35, 0.2] };     // our own strength, and what a stronger partner costs per step
export const RECENT = 30;                                 // our own rate: the last 30 games in which the moment was noted
export const recentOf = (title) => WORLD[title]?.recent || RECENT;   // PUBG Mobile: 60, one match says little
export const PROOF = 0.7;                               // counted at a champion's level, but still below it with more chance than this: may be luck
export const MIN_OWN = 5;                                 // fewer noted games than this: not measured yet
const HALF = 12;                                          // CS2: rounds in a half
const byTime = (a, b) => a.date.localeCompare(b.date) || String(a.at).localeCompare(String(b.at)) || a.no - b.no;
const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

// ---------------------------------------------------------------- from records to observations
// Moments of a public Dota 2 match (reduced OpenDota record), seen from one side. "Even" is a lead too small to call.
export function dotaMoments(m, radiant) {
  const s = radiant ? 1 : -1; const out = {}; const state = (v, even) => (v == null ? null : v * s > even ? 'ahead' : v * s < -even ? 'behind' : 'even');
  if (m.gadv?.length > 10) out.lanes10 = state(m.gadv[10], 1000);
  if (m.gadv?.length > 20) out.nw20 = state(m.gadv[20], 2000);
  const obj = m.obj || []; const mine = radiant ? 2 : 3;
  const tower = obj.find((o) => o[1] === 'building_kill' && /tower/.test(o[2])); if (tower) out.tower1 = tower[2].includes('goodguys') === radiant ? 'them' : 'us';
  const first = (type) => obj.find((o) => o[1] === type);
  const rosh = first('CHAT_MESSAGE_ROSHAN_KILL'); if (rosh) out.rosh1 = +rosh[3] === mine ? 'us' : 'them';
  const torm = first('CHAT_MESSAGE_MINIBOSS_KILL'); if (torm) out.torm1 = +torm[3] === mine ? 'us' : 'them';
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

// data: { reports, games, notes (scouting records), partners, pubgm: { rows, team, points }, dota: { matches, accounts } }.
// Every game of the title we know the result of, oldest first; opponents' matches from video carry their nation in `who`.
export function observations(title, data = {}) {
  const kind = rowKind(title); const out = []; const reports = (data.reports || []).filter((r) => r.title === title && r.result);
  const notes = (data.notes || []).filter((n) => n.title === title); const levels = Object.fromEntries((data.partners || []).filter((p) => p.title === title).map((p) => [String(p.name).toLowerCase(), p.level]));
  const all = (data.games || []).filter((g) => g.title === title); const old = Object.fromEntries(all.map((g) => [g.id, g]));
  const noted = (g) => gameMoments(g, old, notes);
  const byReport = {}; for (const g of latestGames(all)) (byReport[g.reportId] ||= []).push(g);
  const base = (r, no) => {
    const level = r.partnerLevel || levels[String(r.partner).toLowerCase()] || '';
    return { title, who: 'us', reportId: r.id, date: r.date, at: r.createdAt || '', no, partner: r.partner, level, lv: LEVEL[level] ?? 0, time: r.time || '', minutes: r.minutes ?? null, effort: r.effort ?? null, full: r.roster === 'Full national roster' ? 1 : r.roster === 'Partial roster / stand-ins' ? 0 : null, side: 0, m: {} };
  };
  for (const r of reports) {
    const gs = (byReport[r.id] || []).sort((a, b) => a.gameNo - b.gameNo); const rows = r.rows || [];
    if (kind === 'moba' && gs.length) {
      for (const g of gs) {
        const ours = g.players.filter((p) => p.team === 'ours'); const d = ours.map((p) => num(p.stats?.deaths)).filter((x) => x != null);
        const first = g.pickOrder || (g.firstPick ? (g.firstPick === g.ourSide ? 'FP' : 'SP') : '');
        const deaths = d.length === 5 ? d.reduce((a, b) => a + b, 0) : num(g.opponentTeamKills);
        out.push({ ...base(r, g.gameNo), id: g.id, y: g.result === 'win' ? 1 : 0, m: { ...(rows[g.gameNo - 1]?.m || {}), ...noted(g) }, side: sideOf(title, first, g.mapSide), first, map: g.mapVariant || '',
          deaths: deaths == null ? null : title === 'Dota 2' ? deaths / 5 : deaths, len: g.durationS ?? null, heroes: ours.map((p) => p.hero).filter(Boolean),
          theirs: g.players.filter((p) => p.team !== 'ours').map((p) => p.hero).filter(Boolean), bansOurs: (g.draft || []).filter((a) => a.action === 'ban' && a.team === 'ours').map((a) => a.hero), bansTheirs: (g.draft || []).filter((a) => a.action === 'ban' && a.team !== 'ours').map((a) => a.hero) });
      }
    } else if (rows.length) {
      rows.forEach((x, i) => {
        const id = `${r.id}#${i + 1}`; const o = { ...base(r, i + 1), id, m: rowMoments(r, i + 1, notes), map: x.map || '' };
        if (kind === 'br') { out.push({ ...o, y: null, place: x.place, kills: x.kills, pts: x.pts ?? placementPoints(x.place) + x.kills }); return; }
        const res = rowResult(title, x); Object.assign(o, { y: res === 'win' ? 1 : res === 'loss' ? 0 : 0.5 });
        if (kind === 'moba') out.push({ ...o, side: sideOf(title, '', x.side) });
        else out.push({ ...o, us: x.us, them: x.them, ct: x.ct ?? null, extra: x.extra || '' });
      });
    } else if (r.result.mode === 'wl') {
      const add = (n, y) => { for (let i = 0; i < n; i++) out.push({ ...base(r, 0), id: `${r.id}~${y}${i}`, y, bare: true }); };
      add(r.result.won || 0, 1); add(r.result.lost || 0, 0); add(r.result.drawn || 0, 0.5);
    } else for (let i = 0; i < (r.result.played || 0); i++) out.push({ ...base(r, 0), id: `${r.id}~${i}`, y: null, pts: r.result.points / r.result.played, bare: true });
  }
  // A match that is in the scrim report and in the match log is one match: the log adds its landing, vehicle and zone.
  const told = kind === 'br' ? out.filter((o) => o.who === 'us' && o.place) : [];
  if (kind === 'br' && data.pubgm?.team) for (const r of data.pubgm.rows.filter((x) => x.team === data.pubgm.team && x.placement)) {
    const f = (v, yes, no) => (v === '' || v == null ? null : Number(v) ? yes : no);
    const m = { drop: f(r.drop_contested, 'hot', 'free'), car: f(r.vehicle_by_3min, 'yes', 'no'), zone: /^early/.test(r.zone_entry) ? 'early' : /^(late|forced)/.test(r.zone_entry) ? 'late' : null };
    const same = told.findIndex((o) => o.date === String(r.date || '') && o.place === r.placement && o.kills === r.elims && (!o.map || !r.map || o.map === r.map));
    if (same >= 0) { const [o] = told.splice(same, 1); o.m = { ...Object.fromEntries(Object.entries(m).filter(([, v]) => v)), ...(o.m || {}) }; continue; }
    out.push({ title, who: 'us', id: `log-${r.match_id}`, reportId: '', date: String(r.date || ''), at: String(r.match_id), no: 0, partner: r.event || '', level: '', lv: 0, time: '', minutes: null, effort: null, full: null, side: 0, y: null,
      map: r.map || '', place: r.placement, kills: r.elims, pts: data.pubgm.points ? data.pubgm.points(r) : placementPoints(r.placement) + r.elims, m: Object.fromEntries(Object.entries(m).filter(([, v]) => v)) });
  }
  if (title === 'Dota 2' && data.dota) for (const x of data.dota.matches || []) {
    const mine = (x.pl || []).filter((p) => data.dota.accounts?.has(p.acc)); const rad = mine.filter((p) => p.slot < 128).length; const us = Math.max(rad, mine.length - rad);
    const side = us >= 4 ? rad >= mine.length - rad : true; const team = (x.pl || []).filter((p) => (p.slot < 128) === side);
    out.push({ title, who: us >= 4 ? 'us' : 'other', id: `od-${x.id}`, reportId: '', date: localDay(new Date(x.start * 1000)), at: String(x.start), no: 0, partner: (side ? x.dteam : x.rteam) || '', level: '', lv: 0, time: '', minutes: null, effort: null, full: us >= 4 ? 1 : null,
      side: side ? 1 : -1, y: x.rw === side ? 1 : 0, m: dotaMoments(x, side), map: '', len: x.dur, deaths: us >= 4 && team.length === 5 ? team.reduce((a, p) => a + (p.d || 0), 0) / 5 : null, public: true });
  }
  for (const n of notes) if (n.kind === 'rival_game' && !n.retired) { const o = { title, who: n.nation, id: n.id, reportId: '', date: n.date, at: n.at || '', no: 0, partner: n.vs || '', level: '', lv: 0, time: '', minutes: null, effort: null, full: null,
    side: sideOf(title, n.first || '', n.side), first: n.first || '', y: n.result === 'win' ? 1 : n.result === 'loss' ? 0 : n.result === 'draw' ? 0.5 : null, m: n.moments || {}, map: n.map || '', us: n.us ?? null, them: n.them ?? null, ct: n.ct ?? null, place: n.place ?? null, kills: n.kills ?? null,
    pts: n.place ? placementPoints(n.place) + (n.kills || 0) : null, heroes: n.picks || [], bansOurs: n.bans || [], theirs: [], bansTheirs: [] };
    // An official match against us, noted from the opponent's side, is a game of ours like any other.
    out.push(isUs(n.vs) && !n.place ? { ...flip(title, o), who: 'us', partner: n.nation, official: true } : o);
  }
  return out.sort(byTime);
}
// Is this name our own team?
export const isUs = (name) => /^(ina|idn|indonesia( women)?|timnas( indonesia)?|team indonesia|tim nasional( indonesia)?)$/i.test(String(name || '').trim());
// The same game seen from the other side. Habits only one side can have (landing, vehicle) are left out.
const TURN = { us: 'them', them: 'us', ahead: 'behind', behind: 'ahead', CT: 'T', T: 'CT', FP: 'SP', SP: 'FP' };
export function flip(title, o) {
  const m = {}; for (const d of momentsOf(title)) { const v = o.m?.[d.k]; if (v != null && d.kind !== 'flag' && d.kind !== 'count') m[d.k] = TURN[v] || v; }
  const c = rowKind(title) === 'cs' ? csRounds(o) : null; if (c?.fk != null) { m.fk = c.total - c.fk; if (c.saved != null) m.fkl = c.saved; }
  return { ...o, who: o.partner, partner: o.who === 'us' ? 'Indonesia' : o.who, side: o.side ? -o.side : 0, first: TURN[o.first] || '', y: o.y == null ? null : 1 - o.y, m, us: o.them ?? null, them: o.us ?? null, ct: c?.tr != null ? Math.round(c.tr - c.tw) : null,
    heroes: o.theirs || [], theirs: o.heroes || [], bansOurs: o.bansTheirs || [], bansTheirs: o.bansOurs || [], deaths: null, kills: null, place: null, pts: null, level: '', lv: 0, flipped: true };
}
function sideOf(title, first, side) {
  const w = WORLD[title]?.side; if (!w) return 0;
  if (w.good === 'FP') return first === 'FP' ? 1 : first === 'SP' ? -1 : side === 'blue' ? 1 : side === 'red' ? -1 : 0;
  return side === w.good ? 1 : ['radiant', 'dire', 'blue', 'red'].includes(side) ? -1 : 0;
}

// ---------------------------------------------------------------- CS2: rounds counted from the two scores and the taps
export function csRounds(o) {
  if (o.us == null || o.them == null) return null; const total = o.us + o.them; const c = { total };
  if (o.m?.fk != null) { c.fk = o.m.fk; if (o.m.fkl != null) { c.fkw = o.m.fk - o.m.fkl; c.lost = total - o.m.fk; c.saved = o.us - c.fkw; } }
  if (o.ct != null && ['CT', 'T'].includes(o.m?.start) && total > HALF) {
    const extra = Math.max(0, total - 2 * HALF); const second = Math.min(total, 2 * HALF) - HALF;
    c.ctr = (o.m.start === 'CT' ? HALF : second) + extra / 2; c.tr = total - c.ctr; c.ctw = Math.min(o.ct, c.ctr); c.tw = Math.min(o.us - c.ctw, c.tr);
    c.halfUs = Math.min(HALF, o.m.start === 'CT' ? c.ctw : c.tw);   // rounds won in the first half (overtime left aside)
  }
  return c;
}
// Rounds of one map are not independent (momentum, money): on 673 maps first kills scattered 1.5 times as much as separate
// coin throws would, so three rounds count as two.
const SCATTER = 1.5;
const SHARES = { fk: ['fk', 'total'], conv: ['fkw', 'fk'], sal: ['saved', 'lost'], ct: ['ctw', 'ctr'], t: ['tw', 'tr'] };
// The share of one map alone, for the clips (null: not noted).
export function shareIn(f, o) { const c = csRounds(o); const [a, b] = SHARES[f.k] || []; return c && a && c[a] != null && c[b] ? c[a] / c[b] : null; }
function shareOf(f, obs, prior) {
  const [a, b] = SHARES[f.k]; let k = 0; let n = 0; let maps = 0;
  for (const o of obs) { const c = csRounds(o); if (c && c[a] != null && c[b]) { k += c[a]; n += c[b]; maps++; } }
  const r = rate(k / SCATTER, n / SCATTER, { mean: prior.mean, strength: prior.trust }); const c = rate(k / SCATTER, n / SCATTER, { mean: f.avg, strength: 1 });
  return { ...r, k, n, raw: n ? k / n : null, games: maps, seen: n ? { v: k / n, lo: c.lo, hi: c.hi } : null };
}

// Our level on one factor over a set of games. Two readings of the same games:
//   seen  what a coach can count: { v, lo, hi }, with the range the true level could lie in if nothing else were known
//   v     what the model works with: the same count pulled towards an average team, as far as teams really lie from each
//         other (f.trust). Order, worth and state use this one; on its own scale m is its middle and s how unsure it is.
// prior: where the reading starts and for how many games that counts; an average team unless the caller knows better.
const middle = (f) => f.mid ?? (f.type === 'moment' ? 0.5 : f.avg);
export function levelOf(title, f, obs, prior = { mean: middle(f), trust: f.trust }) {
  if (f.type === 'share') { const r = shareOf(f, obs, prior); return { v: r.p, lo: r.lo, hi: r.hi, raw: r.raw, seen: r.seen, k: r.k, n: r.n, games: r.games, m: r.m, s: r.s }; }
  if (f.type === 'avg') {
    const xs = obs.filter((o) => !o.bare).map((o) => valueOf(f, o)).filter((v) => v != null); const a = average(xs, { mean: prior.mean, sd: f.spread, strength: prior.trust }); const c = xs.length ? average(xs, { mean: a.raw, sd: f.spread, strength: 1 }) : null;
    return { v: a.v, lo: a.lo, hi: a.hi, raw: a.raw, seen: c && { v: a.raw, lo: c.lo, hi: c.hi }, n: a.n, games: a.n, m: a.v, s: a.s };
  }
  const def = momentsOf(title).find((d) => d.k === f.k);
  // "Even" counts half for a state (gold level at 8:00); a goal nobody scored is left out.
  const v = obs.map((o) => momentValue(def, o.m[f.k])).filter((z) => z != null && !(def.kind === 'who' && z === 0)); const k = v.reduce((a, z) => a + (def.kind === 'flag' ? z : (z + 1) / 2), 0);
  const n = v.length; const r = rate(k, n, { mean: prior.mean, strength: prior.trust }); const c = rate(k, n, { mean: 0.5, strength: 1 });
  return { v: r.p, lo: r.lo, hi: r.hi, raw: r.raw, seen: n ? { v: k / n, lo: Math.min(c.lo, k / n), hi: Math.max(c.hi, k / n) } : null, k, n: v.length, has: v.filter((z) => z === 1).length, even: v.filter((z) => z === 0 && def.kind === 'state').length, games: v.length, m: r.m, s: r.s };
}
// All factors of a team. In CS a team that is good at one point is good at the others (0.65 to 0.8 among 32 professional
// teams; w.together), so there each point starts from what the other points say about the team, and its own rounds decide.
export function levelsOf(title, obs) {
  const w = WORLD[title]; const last = recentOf(title); const games = Object.fromEntries(w.factors.map((f) => [f.k, recentFor(title, f, obs).slice(-last)])); const out = Object.fromEntries(w.factors.map((f) => [f.k, levelOf(title, f, games[f.k])])); const go = w.together; if (!go) return out;
  // How far each count lies from an average team, in steps of how far teams usually lie apart, and how much of that is luck.
  const seen = w.factors.map((f) => { const n = f.type === 'share' ? out[f.k].n / SCATTER : out[f.k].n; const apart = Math.sqrt((middle(f) * (1 - middle(f))) / f.trust); return { f, n, apart, z: n ? (out[f.k].raw - middle(f)) / apart : 0, luck: n ? f.trust / n : 0 }; });
  for (const { f, apart } of seen) {
    let top = 0; let sum = 1; for (const o of seen) if (o.f !== f && o.n) { const v = 1 - go + o.luck; top += (Math.sqrt(go) * o.z) / v; sum += go / v; }
    out[f.k] = levelOf(title, f, games[f.k], { mean: Math.min(0.95, Math.max(0.05, middle(f) + apart * Math.sqrt(go) * (top / sum))), trust: f.trust / (go / sum + 1 - go) });
  }
  return out;
}
// Before and after a drill: the games of the 60 days before the first one against all games since. "Early" until both
// sides have five measured games; "better" or "worse" from nine chances in ten.
export function beforeAfter(model, k, since, days = 60) {
  const f = model.factors.find((x) => x.k === k); if (!f) return null; const from = shiftDay(since, -days);
  const b = levelOf(model.title, f, model.ours.filter((o) => o.date >= from && o.date < since)); const a = levelOf(model.title, f, model.ours.filter((o) => o.date >= since));
  const up = f.type === 'avg' && f.better === 'down' ? -1 : 1; const min = f.type === 'share' ? 3 : MIN_OWN; const enough = a.games >= min && b.games >= min; const sure = phi((up * (a.m - b.m)) / Math.hypot(a.s, b.s));
  return { k, f, since, before: b, after: a, sure, verdict: !enough ? 'early' : sure >= 0.9 ? 'better' : sure <= 0.1 ? 'worse' : 'same' };
}

// ---------------------------------------------------------------- what a moment is worth
const own = (obs) => obs.filter((o) => o.who === 'us');
const line = (o) => [o.who === 'us' ? 1 : 0, o.lv, o.side];
const base = (w) => ({ mean: [PRIOR.own[0], PRIOR.level[0], w.side?.effect[0] ?? 0], sd: [PRIOR.own[1], PRIOR.level[1], w.side?.effect[1] ?? 0.01] });
// The weight of one factor, judged after what happened before it: the whole worth of getting it, without giving it credit
// for a lead the team already had. Only games in which it was noted teach it.
function learnMoment(title, f, obs) {
  const w = WORLD[title]; const defs = momentsOf(title); const def = defs.find((d) => d.k === f.k); const linear = w.engine === 'points';
  const known = obs.filter((o) => momentValue(def, o.m[f.k]) != null && (linear ? o.pts != null && !o.bare : o.y != null));
  if (linear) {
    const fit = fitLinear(known.map((o) => ({ x: [1, momentValue(def, o.m[f.k])], y: o.pts })), { mean: [w.points.avg - f.effect[0] * 0.6, f.effect[0]], sd: [2.5, f.effect[1]] }, { noise: w.points.noise });
    return { b: fit.mean[1], sd: fit.sd[1], lo: fit.mean[1] - Z80 * fit.sd[1], hi: fit.mean[1] + Z80 * fit.sd[1], n: known.length };
  }
  const before = w.factors.filter((x) => x.type === 'moment' && x.at < f.at); const p = base(w);
  const prior = { mean: [...p.mean, ...before.map((x) => x.effect[0]), f.effect[0]], sd: [...p.sd, ...before.map((x) => x.effect[1]), f.effect[1]] };
  const x = (o) => [...line(o), ...before.map((b) => momentValue(defs.find((d) => d.k === b.k), o.m[b.k]) ?? 0), momentValue(def, o.m[f.k])];
  const fit = fitLogit(known.map((o) => ({ x: x(o), y: o.y })), prior); const j = prior.mean.length - 1; const b = fit.mean[j]; const sd = fit.sd[j];
  return { b, sd, p: sigmoid(b), lo: sigmoid(b - Z80 * sd), hi: sigmoid(b + Z80 * sd), n: known.length };
}
// Plain counts a coach can check by hand: games with it and games without it.
function counts(title, f, obs) {
  const def = momentsOf(title).find((d) => d.k === f.k); const c = { has: { n: 0, won: 0, pts: 0 }, not: { n: 0, won: 0, pts: 0 }, even: { n: 0, won: 0, pts: 0 } };
  for (const o of obs) { const v = momentValue(def, o.m[f.k]); if (v == null || o.bare) continue; const g = v === 1 ? c.has : def.kind === 'flag' || v === -1 ? c.not : c.even; if (o.y == null && o.pts == null) continue; g.n++; g.won += o.y ?? 0; g.pts += o.pts ?? 0; }
  return c;
}
const winsFor = (a) => 100 * a;   // wins in 100 games

// ---------------------------------------------------------------- the model
export function gameModel(title, data, { asOf = localDay(), obs = null } = {}) {
  const w = WORLD[title]; if (!w) return null;
  const all = (obs || observations(title, data)).filter((o) => o.date <= asOf); const ours = own(all); const noted = ours.filter((o) => hasMoments(o.m));
  const defs = momentsOf(title); const factors = []; const last = recentOf(title); const up = (f) => (f.type === 'avg' && f.better === 'down' ? -1 : 1);
  const levels = levelsOf(title, ours);
  // What is counted at a champion's level over enough games is not what to practise next, however careful the model reads it.
  const top = (f) => levels[f.k].raw != null && up(f) * (levels[f.k].raw - f.champ.v) >= 0; const unsure = (f, x) => (f.type === 'avg' ? x.s : (x.hi - x.lo) / (2 * Z80)); const below = (f) => phi((up(f) * (f.champ.v - levels[f.k].v)) / unsure(f, levels[f.k]));
  const held = (f) => top(f) && below(f) <= PROOF;
  // How much is still missing to a champion's level, over everything the true level may be: a point counted well over a few
  // games may still be weak. Tested with tools/models/advice_check.mjs against taking the middle of the range only.
  const missing = (f, x) => { const d = up(f) * (f.champ.v - x.v); const sd = unsure(f, x); if (!(sd > 0)) return Math.max(0, d); const z = d / sd; return d * phi(z) + (sd * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI); };
  for (const f of w.factors) {
    const x = { ...f, note: f.champ.note || null };
    if (f.type === 'share') {
      const r = levels[f.k]; x.us = r; x.sure = 1 - above(r, f.champ.v); x.measured = r.games >= 3; const [c, s, fk] = ['conv', 'sal', 'fk'].map((k) => levels[k].v);
      const per = { fk: c - s, conv: fk, sal: 1 - fk, ct: 0.5, t: 0.5 }[f.k];
      const worth = (d) => winsFor(mapChance(Math.min(0.95, 0.5 + per * d)) - 0.5); x.per = per; x.worth10 = worth(0.1); x.gain = x.measured ? worth(held(f) ? 0 : missing(f, r)) : null; x.top = worth(f.champ.v - f.avg);
    } else if (f.type === 'avg') {
      const a = levels[f.k]; x.us = a; x.measured = a.n >= MIN_OWN; x.sure = a.n ? phi((up(f) * (f.champ.v - a.v)) / a.s) : 0.5;
      const d = held(f) ? 0 : missing(f, a);
      if (f.late) { x.gain = null; x.top = 0; } else if (w.engine === 'points') { x.gain = x.measured ? d * f.worth : null; x.top = Math.abs(f.champ.v - f.avg) * f.worth; }
      else if (w.engine === 'goals') {
        const now = [levels.gf.v, levels.ga.v]; const half = (g, c) => { const o = goalOdds(Math.max(0.05, g), Math.max(0.05, c)); return o.win + o.draw / 2; };
        const better = f.k === 'gf' ? [now[0] + d, now[1]] : [now[0], Math.max(0.05, now[1] - d)];
        x.gain = x.measured ? (held(f) ? 0 : winsFor(half(...better) - half(...now))) : null; x.top = winsFor(half(f.k === 'gf' ? f.champ.v : 1.4, f.k === 'ga' ? f.champ.v : 1.4) - 0.5);
      }
    } else {
      const r = levels[f.k]; x.learned = learnMoment(title, f, all); x.counts = counts(title, f, ours); x.others = counts(title, f, all.filter((o) => o.who !== 'us'));
      x.us = r; x.measured = r.n >= MIN_OWN; x.sure = 1 - above(r, f.champ.v);
      const swing = w.engine === 'points' ? x.learned.b : winsFor(2 * x.learned.p - 1); x.swing = swing;
      x.gain = x.measured ? (held(f) ? 0 : Math.max(0, missing(f, r) * swing)) : null; x.top = Math.max(0, (f.champ.v - 0.5) * swing);
    }
    // Where we stand: at the champion's level, close to it (the range reaches it), or below it.
    x.held = held(f); x.lucky = !x.held && top(f); x.state = !x.measured ? 'unknown' : up(f) * (x.us.v - f.champ.v) >= 0 ? 'champion' : top(f) || (up(f) > 0 ? x.us.hi >= f.champ.v : x.us.lo <= f.champ.v) ? 'close' : 'below';
    factors.push(x);
  }
  const measured = factors.filter((f) => f.measured); const order = [...factors].filter((f) => !f.late).sort((a, b) => (b.gain ?? -1) - (a.gain ?? -1) || b.top - a.top);
  // What to practise first: the largest gain. When every gain is small, a late sign far from the champion (deaths) comes first.
  const [some, plenty] = w.engine === 'points' ? [0.15, 0.3] : [0.5, 2]; const first = order.filter((f) => f.gain != null && f.gain > some);
  if (!(first[0]?.gain >= plenty)) first.unshift(...factors.filter((f) => f.late && f.state === 'below'));
  return {
    title, asOf, recent: last, engine: w.engine, name: w.name, how: w.how, unit: w.unit, world: w, factors, order, obs: all, ours,
    first, unknown: order.filter((f) => !f.measured),
    at: { champion: measured.filter((f) => f.state === 'champion').length, close: measured.filter((f) => f.state === 'close').length, of: factors.length, measured: measured.length },
    own: { games: ours.length, noted: noted.length, need: w.need, ready: Math.min(1, noted.length / w.need), won: ours.reduce((a, o) => a + (o.y ?? 0), 0), pts: ours.length && w.engine === 'points' ? ours.reduce((a, o) => a + (o.pts || 0), 0) / ours.length : null, last: ours.at(-1)?.date || null },
    rivals: all.filter((o) => o.who !== 'us' && o.who !== 'other').length, others: all.filter((o) => o.who === 'other').length,
  };
}
// The games that say something about one factor, oldest first.
export function recentFor(title, f, obs) {
  if (f.type === 'moment') { const def = momentsOf(title).find((d) => d.k === f.k); return obs.filter((o) => momentValue(def, o.m[f.k]) != null); }
  if (f.type === 'avg') return obs.filter((o) => !o.bare && valueOf(f, o) != null); return obs;
}
export function valueOf(f, o) {
  if (f.k === 'deaths') return o.deaths ?? null; if (f.k === 'kills') return o.kills ?? null; if (f.k === 'place') return o.place ? placementPoints(o.place) : null;
  if (f.k === 'gf') return o.us ?? null; if (f.k === 'ga') return o.them ?? null; return null;
}

// ---------------------------------------------------------------- reading one game, and the model's own exam
// All moments of a game together. What came late already carries part of what came early, so the early ones weigh less here.
function reader(title, obs) {
  const w = WORLD[title]; const defs = momentsOf(title);
  if (w.engine === 'points') {
    const fs = w.factors.filter((f) => f.type === 'moment'); const x = (o) => [1, ...fs.map((f) => { const v = momentValue(defs.find((d) => d.k === f.k), o.m[f.k]); return v == null ? 0 : v - 0.6; })];
    const rows = obs.filter((o) => o.pts != null && !o.bare); const fit = fitLinear(rows.map((o) => ({ x: x(o), y: o.pts })), { mean: [w.points.avg, ...fs.map((f) => f.effect[0] * 0.7)], sd: [2, ...fs.map((f) => f.effect[1])] }, { noise: w.points.noise });
    return { fit, x, keys: fs.map((f) => f.k), offset: 1 };
  }
  const p = base(w);
  if (w.engine === 'rounds') {
    const fk = w.factors.find((f) => f.k === 'fk'); const fs = w.factors.filter((f) => f.type === 'moment');
    const x = (o) => { const c = csRounds(o); return [...line(o).slice(0, 2), ...fs.map((f) => momentValue(defs.find((d) => d.k === f.k), o.m[f.k]) ?? 0), c?.fk != null ? (c.fk / c.total - 0.5) * 10 : 0]; };
    const rows = obs.filter((o) => o.y != null && !o.bare);
    return { fit: fitLogit(rows.map((o) => ({ x: x(o), y: o.y })), { mean: [0, PRIOR.level[0], ...fs.map((f) => f.reader[0]), fk.reader[0]], sd: [PRIOR.own[1], PRIOR.level[1], ...fs.map((f) => f.reader[1]), fk.reader[1]] }), x, keys: [...fs.map((f) => f.k), 'fk'], offset: 2 };
  }
  const fs = w.factors.filter((f) => f.type === 'moment').sort((a, b) => a.at - b.at); const last = fs.length - 1;
  const x = (o) => [...line(o), ...fs.map((f) => momentValue(defs.find((d) => d.k === f.k), o.m[f.k]) ?? 0)];
  const rows = obs.filter((o) => o.y != null && !o.bare);
  return { fit: fitLogit(rows.map((o) => ({ x: x(o), y: o.y })), { mean: [...p.mean, ...fs.map((f, i) => f.effect[0] * (i === last ? 1 : 0.65))], sd: [...p.sd, ...fs.map((f) => f.effect[1])] }), x, keys: fs.map((f) => f.k), offset: 3 };
}
// What the model makes of one game: the chance its moments give, and which of them weighed most, for or against us.
export function readGame(model, o, r = reader(model.title, model.obs)) {
  const x = r.x(o); const parts = r.keys.map((k, i) => ({ k, w: x[i + r.offset] * r.fit.mean[i + r.offset] })).filter((z) => Math.abs(z.w) > 0.02).sort((a, b) => Math.abs(b.w) - Math.abs(a.w));
  if (model.engine === 'points') return { pts: x.reduce((a, v, i) => a + v * r.fit.mean[i], 0), parts };
  return { ...chance(r.fit, x), parts };
}
export const readerOf = (model) => reader(model.title, model.obs);

// What the model expects from our team at given levels: wins in 100 games against the partners we play now (PUBG Mobile:
// points per match). Points not named in `set` stay where we are; a point nobody has measured counts as average. Points
// that describe the same thing twice (rounds by side and rounds by first kill, goals and the first goal) count once.
export function outlook(model, set = {}, r = readerOf(model)) {
  const w = model.world; const defs = momentsOf(model.title); const us = (f) => (f.measured ? f.us.v : f.avg ?? 0.5); const to = (f) => set[f.k] ?? us(f); const by = Object.fromEntries(model.factors.map((f) => [f.k, f]));
  const weight = (k) => r.fit.mean[r.keys.indexOf(k) + r.offset]; const moments = model.factors.filter((f) => f.type === 'moment' && r.keys.includes(f.k));
  if (w.engine === 'points') {
    const up = (f) => (f.better === 'down' ? -1 : 1); const counted = model.factors.filter((f) => f.type === 'avg' && f.worth).reduce((a, f) => a + up(f) * (to(f) - us(f)) * f.worth, 0);
    const habits = moments.reduce((a, f) => a + (to(f) - us(f)) * (defs.find((d) => d.k === f.k).kind === 'flag' ? 1 : 2) * weight(f.k), 0); const now = model.own.games >= MIN_OWN && model.own.pts != null ? model.own.pts : w.points.avg;
    return Math.max(0, now + (Math.abs(counted) > Math.abs(habits) ? counted : habits));
  }
  const far = (a, b) => (Math.abs(a) > Math.abs(b) ? a : b); const own0 = r.fit.mean[0];
  if (w.engine === 'goals') {
    const half = (g, c) => { const o = goalOdds(Math.max(0.05, g), Math.max(0.05, c)); return o.win + o.draw / 2; }; const now = half(us(by.gf), us(by.ga));
    return winsFor(Math.min(0.97, Math.max(0.03, now + far(half(to(by.gf), to(by.ga)) - now, moments.reduce((a, f) => a + (to(f) - us(f)) * (2 * sigmoid(weight(f.k)) - 1), 0)))));
  }
  if (w.engine === 'rounds') {
    const kills = (v) => v(by.fk) * v(by.conv) + (1 - v(by.fk)) * v(by.sal); const sides = (v) => (v(by.ct) + v(by.t)) / 2; const p = kills(us) + far(kills(to) - kills(us), sides(to) - sides(us));
    const map = mapChance(Math.min(0.9, Math.max(0.1, p))); return winsFor(sigmoid(Math.log(map / (1 - map)) + moments.reduce((a, f) => a + weight(f.k) * (2 * to(f) - 1), 0)));
  }
  // One game: every mix of moments we get and moments they get, each as likely as the levels say.
  let sum = 0; for (let mix = 0; mix < 2 ** moments.length; mix++) { let q = 1; let z = own0; moments.forEach((f, i) => { const got = (mix >> i) & 1; q *= got ? to(f) : 1 - to(f); z += weight(f.k) * (got ? 1 : -1); }); sum += q * sigmoid(z); } return winsFor(sum);
}
// The counted level on earlier days, always over the last games before that day: are we getting closer?
export function levelOverTime(model, k, { weeks = 10, step = 7 } = {}) {
  const f = model.factors.find((x) => x.k === k); if (!f) return []; const min = f.type === 'share' ? 3 : MIN_OWN; const known = recentFor(model.title, f, model.ours); const out = []; let last = -1;
  for (let i = weeks; i >= 0; i--) { const date = shiftDay(model.asOf, -i * step); const upTo = known.filter((o) => o.date <= date); if (upTo.length === last && i) continue; const lv = levelOf(model.title, f, upTo.slice(-recentOf(model.title))); if (lv.games < min) continue; last = upTo.length; out.push({ date, ...lv.seen, games: lv.games }); }
  return out;
}

// The exam: each session is called from what the model knew the day before, then learned from. Only games with moments.
export function exam(title, obs, { max = 60 } = {}) {
  const w = WORLD[title]; const linear = w.engine === 'points';
  const test = obs.filter((o) => o.who !== 'other' && !o.bare && hasMoments(o.m) && (linear ? o.pts != null : o.y === 0 || o.y === 1)).slice(-max); const days = [...new Set(test.map((o) => o.date))]; const calls = [];
  for (const day of days) {
    const seen = obs.filter((o) => o.date < day); const r = reader(title, seen); const m = { title, engine: w.engine, obs: seen };
    const before = seen.filter((o) => (linear ? o.pts != null : o.y === 0 || o.y === 1)); const usual = before.length ? before.reduce((a, o) => a + (linear ? o.pts : o.y), 0) / before.length : linear ? w.points.avg : 0.5;
    for (const o of test.filter((t) => t.date === day)) { const c = readGame(m, o, r); calls.push(linear ? { id: o.id, date: day, y: o.pts, p: c.pts, usual } : { id: o.id, date: day, y: o.y, p: c.p, usual }); }
  }
  if (linear) { const n = calls.length; const miss = (k) => (n ? calls.reduce((a, c) => a + Math.abs(c[k] - c.y), 0) / n : null); return { linear, n, miss: miss('p'), simple: miss('usual'), calls }; }
  const g = grade(calls); return { linear, ...g, simple: calls.reduce((a, c) => a + (c.usual === 0.5 ? 0.5 : (c.usual > 0.5) === (c.y === 1) ? 1 : 0), 0), calls };
}

// ---------------------------------------------------------------- where games are lost
// The state half way (gold at 8:00 or 20:00, half-time, half score) against the end: beaten early, or a lead given away?
export function turning(model) {
  const key = { MLBB: 'gold8', 'MLBB Women': 'gold8', 'Dota 2': 'nw20', eFootball: 'ht' }[model.title]; const out = { ahead: { n: 0, won: 0 }, even: { n: 0, won: 0 }, behind: { n: 0, won: 0 }, n: 0, key: key || (model.engine === 'rounds' ? 'half' : '') };
  if (model.engine === 'points') {
    const g = [['top', 1, 4], ['mid', 5, 8], ['out', 9, 16]].map(([k, a, b]) => { const xs = model.ours.filter((o) => o.place >= a && o.place <= b); return { k, from: a, to: b, n: xs.length, pts: xs.reduce((s, o) => s + o.pts, 0) }; }); return { points: g, n: g.reduce((a, x) => a + x.n, 0) };
  }
  for (const o of model.ours) {
    let s = o.m[key]; if (model.engine === 'rounds') { const c = csRounds(o); if (c?.halfUs == null) continue; s = c.halfUs > HALF / 2 ? 'ahead' : c.halfUs < HALF / 2 ? 'behind' : 'even'; }
    if (!out[s] || o.y == null) continue; out[s].n++; out[s].won += o.y; out.n++;
  }
  return out;
}

// ---------------------------------------------------------------- our own patterns
// Every way of splitting our games is tried (side, game number, after a loss, length of the session, partner, map, hero …) and
// judged with the partner's level taken into account. Few games are pulled towards "no difference", so a pattern has to earn it.
// Trying many splits finds some by chance: in made-up seasons without any pattern, 60 games gave an "early sign" in about
// every second report and a "clear" pattern in one report out of twenty. The page says so.
export const PATTERN_MIN = 3;
export const SURE = { early: 0.9, clear: 0.975 };
const hour = (t) => { const m = /(\d{1,2})[:.]\d{2}/.exec(t || ''); return m ? Number(m[1]) : null; };
function splits(title, obs) {
  const w = WORLD[title]; const D = []; const add = (dim, val, test, applies = () => true) => D.push({ dim, val, test, applies }); const has = (f) => obs.filter(f).length;
  const prev = new Map(); const days = [...new Set(obs.map((o) => o.date))].sort(); const rest = Object.fromEntries(days.map((d, i) => [d, i ? Math.round((Date.parse(d) - Date.parse(days[i - 1])) / 864e5) : null]));
  for (const o of obs) if (o.no > 1) { const p = obs.find((x) => x.reportId === o.reportId && x.no === o.no - 1); if (p && p.y != null) prev.set(o.id, p.y); }
  if (w.side) { add('side', w.side.good, (o) => o.side === 1, (o) => o.side !== 0); }
  if (w.engine === 'rounds') { add('start', 'CT', (o) => o.m.start === 'CT', (o) => !!o.m.start); add('ot', '', (o) => o.us + o.them > 2 * HALF, (o) => o.us != null); }
  add('game', '1', (o) => o.no === 1, (o) => o.no > 0); add('game', '4+', (o) => o.no >= 4, (o) => o.no > 0);
  add('after', 'loss', (o) => prev.get(o.id) === 0, (o) => prev.has(o.id));
  add('long', '', (o) => o.minutes >= 180, (o) => o.minutes != null); add('hard', '', (o) => o.effort >= 8, (o) => o.effort != null);
  add('rest', '', (o) => rest[o.date] >= 3, (o) => rest[o.date] != null); add('standin', '', (o) => o.full === 0, (o) => o.full != null);
  add('night', '', (o) => (hour(o.time) ?? 0) >= 19, (o) => hour(o.time) != null);
  if (obs.some((o) => o.len)) { const lens = obs.filter((o) => o.len).map((o) => o.len).sort((a, b) => a - b); const mid = lens[Math.floor(lens.length / 2)]; add('length', Math.round(mid / 60), (o) => o.len > mid, (o) => !!o.len); }
  for (const map of new Set(obs.map((o) => o.map).filter(Boolean))) if (has((o) => o.map === map) >= PATTERN_MIN) add('map', map, (o) => o.map === map, (o) => !!o.map);
  const heroes = {}; for (const o of obs) for (const h of o.heroes || []) heroes[h] = (heroes[h] || 0) + 1;
  for (const [h, n] of Object.entries(heroes)) if (n >= 5) add('hero', h, (o) => o.heroes.includes(h), (o) => (o.heroes || []).length > 0);
  const against = {}; for (const o of obs) for (const h of o.theirs || []) against[h] = (against[h] || 0) + 1;
  for (const [h, n] of Object.entries(against)) if (n >= 4) add('against', h, (o) => o.theirs.includes(h), (o) => (o.theirs || []).length > 0);
  const partners = {}; for (const o of obs) partners[o.partner] = (partners[o.partner] || 0) + 1;
  for (const [p, n] of Object.entries(partners)) if (n >= 5) add('partner', p, (o) => o.partner === p);
  return D;
}
export function patterns(model, { min = SURE.early, max = 6 } = {}) {
  const linear = model.engine === 'points'; const obs = model.ours.filter((o) => !o.bare && (linear ? o.pts != null : o.y != null)); const out = [];
  for (const s of splits(model.title, obs)) {
    const on = obs.filter(s.applies); const yes = on.filter(s.test); const no = on.filter((o) => !s.test(o)); if (yes.length < PATTERN_MIN || no.length < PATTERN_MIN) continue;
    const rows = on.map((o) => ({ x: [1, o.lv, s.test(o) ? 1 : 0], y: linear ? o.pts : o.y }));
    const fit = linear ? fitLinear(rows, { mean: [model.world.points.avg, 0, 0], sd: [3, 1, 2] }, { noise: model.world.points.noise }) : fitLogit(rows, { mean: [0, PRIOR.level[0], 0], sd: [0.9, PRIOR.level[1], 0.6] });
    const sure = phi(Math.abs(fit.mean[2]) / fit.sd[2]); if (sure < min) continue;
    const sum = (xs) => xs.reduce((a, o) => a + (linear ? o.pts : o.y), 0);
    out.push({ dim: s.dim, val: s.val, good: fit.mean[2] > 0, sure, strong: sure >= SURE.clear, b: fit.mean[2], yes: { n: yes.length, sum: sum(yes) }, no: { n: no.length, sum: sum(no) }, linear, ids: yes.map((o) => o.id) });
  }
  return out.sort((a, b) => b.sure - a.sure || Math.abs(b.b) - Math.abs(a.b)).slice(0, max);
}

// ---------------------------------------------------------------- learning over time
// The same model as it stood `days` ago, against today: what it learned since then.
export function sinceLast(title, data, { asOf = localDay(), days = 7, model = null } = {}) {
  const now = model || gameModel(title, data, { asOf }); const then = gameModel(title, data, { asOf: shiftDay(asOf, -days), obs: now.obs });
  const fresh = now.ours.filter((o) => o.date > then.asOf); const moved = [];
  for (const f of now.factors) {
    const g = then.factors.find((x) => x.k === f.k); if (!g.measured || !f.measured) continue;
    // Worth a line when the count moved more than luck usually moves it, and the careful reading went the same way.
    const up = f.type === 'avg' && f.better === 'down' ? -1 : 1; const d = up * (f.us.v - g.us.v); const c = up * (f.us.raw - g.us.raw); const [a, b] = { avg: [f.spread * 0.2, f.spread * 0.05], share: [0.03, 0.005], moment: [0.08, 0.02] }[f.type];
    if (Math.abs(c) >= a && Math.abs(d) >= b && c > 0 === d > 0) moved.push({ k: f.k, f, from: g.us, to: f.us, better: c > 0, size: Math.abs(c) / a, state: [g.state, f.state] });
  }
  return { days, games: fresh.length, noted: fresh.filter((o) => hasMoments(o.m)).length, moved: moved.sort((a, b) => b.size - a.size), first: [then.first[0]?.k || null, now.first[0]?.k || null] };
}
// Games that could still teach the model: saved, but without key moments.
export const withoutMoments = (model, n = 12) => model.ours.filter((o) => !o.bare && !o.public && !o.official && !String(o.id).startsWith('log-') && !hasMoments(o.m)).slice(-n).reverse();
