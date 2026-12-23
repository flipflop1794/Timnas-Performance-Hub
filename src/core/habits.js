// V1.65 what opponents do. The same moments, drafts and maps as our own games, seen from the opponent's side, from three
// places: matches the staff noted from video or a stream (kind "rival_game"), our own games against them turned round,
// and the PUBG Mobile match log, where every team of the lobby stands in the table. Out of that come the habits that
// stand out, what is likely when they meet ours, and how often the model was right about them before it knew the match.
import { localDay } from './dates.js';
import { momentsOf, momentValue, cleanMoments, hasMoments } from './moments.js';
import { cleanRows, rowKind, placementPoints } from './comp_rows.js';
import { observations, levelOf, levelsOf, flip, isUs, recentOf } from './game_model.js';
import { WORLD } from './model_world.js';
import { sigmoid, logit, phi, goalOdds, mapChance, Z80 } from './learn.js';
import { liveOf } from './scouting.js';
import { seconds, readVideo, readTimes } from './video.js';

const need = (c, m) => { if (!c) throw new Error(m); };
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ');
const key = (s) => norm(s).toLowerCase();
const byTime = (a, b) => a.date.localeCompare(b.date) || String(a.at).localeCompare(String(b.at)) || a.no - b.no;
export const MIN_SEEN = 3;       // fewer matches than this: the page shows counts and draws no conclusion
export const MAX_PICKS = 5;
export const MAX_BANS = 7;       // Dota 2 Captains Mode has seven bans a side, MLBB five

// ---------------------------------------------------------------- one opponent's match, as typed from a video
// x: { title, nation (the team we look at), vs, event, date, first 'FP'|'SP', res 'win'|'loss', row {map, us, them, ct, place, kills}, moments, picks, bans, by,
//      video: the pasted link, or only a time when the match is in the same video as the one before (lastVideo), times: { lord1: '1:12:10' } }.
// Everything is seen from the team in `nation`: `us` in the taps is that team.
// The checks of our own report speak of "our side"; here that side is the opponent.
const theirs = (m) => m.replace('our side scored', 'they scored').replace(/\bour first kill/g, 'their first kill');
export function rivalGame(x, now = new Date()) {
  const title = x.title; const kind = rowKind(title); need(WORLD[title], 'Pick a title.'); const nation = norm(x.nation).slice(0, 60); const vs = norm(x.vs).slice(0, 60);
  need(nation, 'Which team did you watch?'); need(!isUs(nation), 'Our own games go into the scrim report. Here, pick the opponent and write Indonesia as the team it played.'); need(!vs || key(vs) !== key(nation), 'A team cannot play against itself.');
  need(/^\d{4}-\d{2}-\d{2}$/.test(x.date || '') && x.date <= localDay(now), 'Pick the date of the match, today or earlier.'); need(norm(x.by), 'Who entered it is required.');
  const rec = { kind: 'rival_game', title, nation, vs, event: norm(x.event).slice(0, 80), date: x.date };
  if (kind === 'moba') {
    need(['win', 'loss'].includes(x.res), 'Did they win or lose?'); rec.result = x.res; if (['FP', 'SP'].includes(x.first)) rec.first = x.first;
    const list = (raw, max, word) => { const xs = (Array.isArray(raw) ? raw : String(raw || '').split(',')).map(norm).filter((h, i, all) => h && all.findIndex((y) => key(y) === key(h)) === i); need(xs.length <= max, word === 'picks' ? `At most ${max} picks.` : `At most ${max} bans.`); return xs.map((h) => h.slice(0, 40)); };
    rec.picks = list(x.picks, MAX_PICKS, 'picks'); rec.bans = list(x.bans, MAX_BANS, 'bans'); const both = rec.picks.find((h) => rec.bans.some((b) => key(b) === key(h))); need(!both, `${both} is both picked and banned. Check the draft.`);
    if (x.side) rec.side = x.side; rec.moments = cleanMoments(title, x.moments);
  } else {
    let row; try { [row] = cleanRows(title, [{ ...(x.row || {}), m: x.moments }]); } catch (e) { throw new Error(theirs(e.message)); } need(row, kind === 'br' ? 'Type their placement and eliminations.' : 'Type the score.'); rec.moments = row.m || {};
    for (const k of ['map', 'us', 'them', 'ct', 'place', 'kills']) if (row[k] != null && row[k] !== '') rec[k] = row[k];
    if (kind !== 'br') rec.result = row.us > row.them ? 'win' : row.us < row.them ? 'loss' : 'draw';
  }
  need(hasMoments(rec.moments) || (rec.picks || []).length || (rec.bans || []).length || kind !== 'moba', 'Tap at least one key moment, or type a pick or a ban.');
  if (norm(x.video)) {
    const t = seconds(x.video); need(!Number.isFinite(t) || x.lastVideo, 'Paste the video link first; a time alone works from the second match on.'); const v = Number.isFinite(t) ? { url: x.lastVideo, start: t } : readVideo(x.video);
    const times = readTimes(title, x.times, { start: v.start || 0, moments: rec.moments }); rec.video = { url: v.url, start: v.start || 0, ...(Object.keys(times).length ? { times } : {}) };
  }
  const stamp = now.toISOString(); return { id: `RG-${stamp.replace(/\D/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 7)}`, ...rec, by: norm(x.by), at: stamp, origin: 'operational' };
}
export const retireRivalGame = (rec, by, now = new Date()) => ({ ...rec, retired: true, retiredBy: norm(by), retiredAt: now.toISOString() });

// ---------------------------------------------------------------- every opponent with something to learn from
// → [{ name, key, obs: their games oldest first (seen from them), n, met (games against us), ours: our wins of those, last }]
export function opponents(title, data = {}, obs = null) {
  const all = obs || observations(title, data); const T = new Map(); const names = {};
  const at = (name) => { const k = key(name); if (!k || isUs(name)) return null; if (!T.has(k)) T.set(k, { name: norm(name), key: k, obs: [], met: 0, ours: 0 }); return T.get(k); };
  for (const o of all) {
    if (o.who === 'other' || o.public) continue;
    if (o.who === 'us') { const t = at(o.partner); if (!t || String(o.id).startsWith('log-')) continue; t.met++; t.ours += o.y ?? 0; if (!o.bare && o.pts == null) t.obs.push(flip(title, o)); continue; }
    const t = at(o.who); if (t) t.obs.push(o); const v = o.partner ? at(o.partner) : null; if (v && o.pts == null) v.obs.push(flip(title, o));
  }
  if (title === 'PUBG Mobile' && data.pubgm) for (const r of data.pubgm.rows || []) {
    if (!r.team || r.team === data.pubgm.team || !r.placement) continue; const t = at(r.team); if (!t) continue; const f = (v, yes, no) => (v === '' || v == null ? null : Number(v) ? yes : no);
    const m = { drop: f(r.drop_contested, 'hot', 'free'), car: f(r.vehicle_by_3min, 'yes', 'no'), zone: /^early/.test(r.zone_entry) ? 'early' : /^(late|forced)/.test(r.zone_entry) ? 'late' : null };
    t.obs.push({ title, who: t.name, id: `log-${r.match_id}-${t.key}`, date: String(r.date || ''), at: String(r.match_id), no: 0, partner: '', y: null, map: r.map || '', place: r.placement, kills: r.elims, pts: data.pubgm.points ? data.pubgm.points(r) : placementPoints(r.placement) + r.elims, m: Object.fromEntries(Object.entries(m).filter(([, v]) => v)) });
  }
  // Drafts typed in the live log while watching: a match of its own, with picks and bans only.
  for (const name of new Set((data.notes || []).filter((n) => n.kind === 'live' && n.title === title && ['pick', 'ban'].includes(n.type)).map((n) => n.nation))) {
    const t = at(name); if (!t) continue; const by = {}; for (const e of liveOf(data.notes, title, name)) if (['pick', 'ban'].includes(e.type)) (by[`${e.date}|${e.match || ''}`] ||= []).push(e);
    for (const [k, es] of Object.entries(by)) t.obs.push({ title, who: name, id: `live-${k}`, date: es[0].date, at: es[0].at, no: 0, partner: '', y: null, m: {}, live: true, heroes: es.filter((e) => e.type === 'pick').map((e) => e.hero), bansOurs: es.filter((e) => e.type === 'ban').map((e) => e.hero), theirs: [], bansTheirs: [] });
  }
  return [...T.values()].map((t) => { const seen = t.obs.sort(byTime); return { ...t, obs: seen, n: seen.length, last: [...seen.map((o) => o.date), ...all.filter((o) => o.who === 'us' && key(o.partner) === t.key).map((o) => o.date)].sort().at(-1) || '' }; })
    .filter((t) => t.n || t.met).sort((a, b) => b.n - a.n || b.met - a.met || b.last.localeCompare(a.last));
}

// ---------------------------------------------------------------- habits
const tally = (games, get) => {
  const m = new Map(); let of = 0;
  for (const o of games) { const xs = [...new Set((get(o) || []).map(norm).filter(Boolean))]; if (!xs.length) continue; of++; for (const x of xs) { const k = key(x); const c = m.get(k) || { name: x, n: 0, won: 0, known: 0 }; c.n++; if (o.y != null) { c.won += o.y; c.known++; } m.set(k, c); } }
  return { of, list: [...m.values()].map((c) => ({ ...c, of, share: c.n / of })).sort((a, b) => b.n - a.n || b.won - a.won || a.name.localeCompare(b.name)) };
};
// How far a level stands from the average team, as the chance that it is really above it.
function against(f, r, def) { const mid = f.type === 'moment' ? (def.kind === 'flag' ? logit(0.5) : 0) : f.type === 'share' ? logit(f.avg) : f.avg; return phi((r.m - mid) / r.s); }

// What one opponent does: { games, record, factors: [{...factor, them, sure}], tells (clear habits, the surest first), picks, bans, maps, first }.
export function habitsOf(title, opp) {
  const w = WORLD[title]; const seen = opp.obs.slice(-recentOf(title)); const defs = momentsOf(title); const played = seen.filter((o) => o.y != null); const levels = levelsOf(title, opp.obs);
  const factors = w.factors.filter((f) => !f.late).map((f) => {
    const def = defs.find((d) => d.k === f.k); const them = levels[f.k]; const above = against(f, them, def);
    const up = f.type === 'avg' && f.better === 'down' ? 1 - above : above; return { ...f, them, sure: up, measured: them.n >= (f.type === 'share' ? 20 : MIN_SEEN), strong: up >= 0.9, weak: up <= 0.1 };
  });
  const heroes = rowKind(title) === 'moba'; const picks = heroes ? tally(seen, (o) => o.heroes) : { of: 0, list: [] }; const bans = heroes ? tally(seen, (o) => o.bansOurs) : { of: 0, list: [] }; const maps = heroes ? { of: 0, list: [] } : tally(seen, (o) => (o.map ? [o.map] : []));
  return { name: opp.name, key: opp.key, n: seen.length, last: opp.last, met: opp.met, ours: opp.ours, record: { n: played.length, won: played.reduce((a, o) => a + o.y, 0) }, pts: seen.some((o) => o.pts != null) ? seen.reduce((a, o) => a + (o.pts || 0), 0) / seen.filter((o) => o.pts != null).length : null,
    factors, tells: factors.filter((f) => f.measured && (f.strong || f.weak)).sort((a, b) => Math.abs(b.sure - 0.5) - Math.abs(a.sure - 0.5)), picks, bans, maps, first: { FP: seen.filter((o) => o.first === 'FP').length, SP: seen.filter((o) => o.first === 'SP').length } };
}

// ---------------------------------------------------------------- what happens when they meet us
// Our level and theirs were both measured against other teams. The odds of the meeting are our odds divided by theirs (the
// usual way to put two rates together). edge: wins in 100 games that this point brings us (+) or costs us (-).
const FACES = { fk: 'fk', conv: 'sal', sal: 'conv', ct: 't', t: 'ct' };
export function meeting(model, h) {
  const rows = []; const theirs = (k) => h.factors.find((f) => f.k === k); if (model.engine === 'points') return { rows, goals: null };
  for (const f of model.factors) {
    if (f.late || f.type === 'avg') continue; const g = theirs(f.type === 'share' ? FACES[f.k] : f.k); if (!g?.measured) continue; const mid = f.type === 'share' ? f.avg : 0.5; const known = f.measured; const us = known ? f.us : { v: mid, m: logit(mid), s: 0.45 };
    const m = us.m - (g.them.m - logit(f.type === 'share' ? g.avg : 0.5)); const s = Math.hypot(us.s, g.them.s); const p = sigmoid(m); const edge = f.type === 'share' ? 100 * (mapChance(Math.min(0.95, Math.max(0.05, 0.5 + f.per * (p - mid)))) - 0.5) : f.swing * (p - 0.5);
    rows.push({ k: f.k, f, g, p, lo: sigmoid(m - Z80 * s), hi: sigmoid(m + Z80 * s), edge, known, mid });
  }
  let goals = null; const [gf, ga] = [theirs('gf'), theirs('ga')];
  if (gf?.measured && ga?.measured) { const us = (k) => { const f = model.factors.find((x) => x.k === k); return f.measured ? f.us.v : f.avg; }; const a = (us('gf') * ga.them.v) / ga.avg; const b = (us('ga') * gf.them.v) / gf.avg; goals = { us: a, them: b, known: model.factors.find((x) => x.k === 'gf').measured, ...goalOdds(Math.max(0.05, a), Math.max(0.05, b)) }; }
  return { rows: rows.sort((a, b) => a.edge - b.edge), goals };
}

// ---------------------------------------------------------------- was the model right about them?
// Each match is called from the matches before it: who gets each key moment (only when the habit is clear enough to call),
// and which heroes they pick and ban. `simple`: what a coin, or the most common heroes of everybody else, would have got.
export const CALL = 0.58;
export function hitRate(title, opp, everyone = []) {
  const defs = momentsOf(title); const fs = WORLD[title].factors.filter((f) => f.type === 'moment'); const out = { games: 0, moments: { n: 0, hit: 0, simple: 0 }, picks: { n: 0, hit: 0, simple: 0 }, bans: { n: 0, hit: 0, simple: 0 } };
  for (let i = MIN_SEEN; i < opp.obs.length; i++) {
    const o = opp.obs[i]; const past = opp.obs.slice(0, i).filter((x) => x.date <= o.date); let called = false;
    for (const f of fs) {
      const def = defs.find((d) => d.k === f.k); const v = momentValue(def, o.m[f.k]); if (v == null || (def.kind !== 'flag' && v === 0)) continue;
      const r = levelOf(title, f, past.filter((x) => momentValue(def, x.m[f.k]) != null)); if (r.n < MIN_SEEN || (r.v < CALL && r.v > 1 - CALL)) continue; out.moments.n++; out.moments.simple += 0.5; if ((v > 0) === (r.v > 0.5)) out.moments.hit++; called = true;
    }
    for (const [slot, get, top] of [['picks', (x) => x.heroes, 5], ['bans', (x) => x.bansOurs, 3]]) {
      const now = new Set((get(o) || []).map(key)); const t = tally(past, get); const call = t.list.filter((c) => c.n >= 2).slice(0, top); if (!now.size || t.of < MIN_SEEN || !call.length) continue;
      const crowd = tally(everyone.filter((x) => x.date <= o.date && key(x.who) !== opp.key), get).list.slice(0, call.length); const s = out[slot]; s.n += call.length; s.hit += call.filter((c) => now.has(key(c.name))).length; s.simple += crowd.filter((c) => now.has(key(c.name))).length; called = true;
    }
    if (called) out.games++;
  }
  return out;
}
// Everybody's games, each seen from the team that played it: the comparison for the hero calls.
export const crowdOf = (list) => list.flatMap((t) => t.obs.map((o) => ({ ...o, who: t.name })));
