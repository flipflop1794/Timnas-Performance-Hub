// V1.65 from a finding to the moment in the video: which game has one (src/core/video.js), where a key moment stands in it,
// and the clips behind a factor or a pattern of a model.
import { momentBy, momentValue } from './moments.js';
import { latestGames } from './capture.js';
import { valueOf, shareIn } from './game_model.js';
import { tryVideo, ownVideos, gameRef, canJump, videoAt } from './video.js';

// ---------------------------------------------------------------- finding the video of a game
// Every video of the title by game: first what was pasted for the game, then the link typed on its check screen. The link
// of a whole session (scrim report) opens the session; nobody knows where in it a game starts.
export function videosOf(title, { vods = [], games = [], reports = [], notes = [] } = {}) {
  const V = new Map();
  for (const r of reports) if (r.title === title && r.vod) { const v = tryVideo(r.vod); if (v) V.set(r.id, { url: v.url, start: v.start ?? 0, times: {}, whole: true }); }
  for (const g of latestGames(games.filter((x) => x.title === title && x.vod))) { const v = tryVideo(g.vod); if (v) V.set(`${g.reportId}#${g.gameNo}`, { url: v.url, start: v.start ?? 0, times: {} }); }
  for (const v of ownVideos(vods, title)) if (v.ref) V.set(v.ref, { url: v.url, start: v.start || 0, times: v.times || {}, id: v.id, marks: v.marks?.length || 0 });
  for (const n of notes) if (n.title === title && n.kind === 'rival_game' && n.video && !n.retired) V.set(n.id, { url: n.video.url, start: n.video.start || 0, times: n.video.times || {} });
  return V;
}
export const videoOf = (V, o) => V.get(o.id) || (o.reportId ? V.get(gameRef(o)) || V.get(o.reportId) : null) || null;

// Where a key moment stands on the clock of the game: for some it is part of the name ("Gold at 8:00"), others cannot come
// before a set time (first turtle 2:00, first lord 8:00, Tormentor 20:00). The rest open at the start until someone types it.
const MOBA = { turtle1: { from: 120 }, gold8: { on: 480 }, lord1: { from: 480 } };
const CS = { p1: { on: 0 }, start: { on: 0 } };
const CLOCK = { MLBB: MOBA, 'MLBB Women': MOBA, 'Dota 2': { lanes10: { on: 600 }, nw20: { on: 1200 }, torm1: { from: 1200 } }, CS2: CS, 'CS2 Women': CS, 'PUBG Mobile': { drop: { on: 0 }, car: { on: 180 } }, eFootball: {} };
// Does its minute follow from the start of the game (gold at 8:00, first pistol)? Then nobody has to type it.
export const knownAt = (title, k) => CLOCK[title]?.[k]?.on != null;
export const LEAD = 10;   // seconds shown before the moment
// → { href, how, t: the time in the video, seek: the site cannot open at a time, so it must be looked up by hand }
// how: 'typed' and 'clock' stand exactly there; 'from' and 'start' are where to watch from; 'whole' is the video of a session.
export function clipOf(title, o, v, k = '') {
  if (!v) return null; const seek = !canJump(v.url); const at = (how, t, lead = 0) => ({ href: videoAt(v.url, Math.max(0, t - lead)), how, t, seek }); if (v.whole) return at('whole', v.start);
  const typed = v.times?.[k]; if (typed != null) return at('typed', typed, LEAD); const c = CLOCK[title]?.[k];
  return c?.on != null ? at('clock', v.start + c.on, c.on ? LEAD : 0) : c?.from != null ? at('from', v.start + c.from, LEAD) : at('start', v.start);
}

// ---------------------------------------------------------------- the moments behind a finding
// f: a factor of the model. The newest games with a video, those that show the problem first, and one that shows how it
// looks when it works. → { bad: [clip], good: [clip], games: how many have a video }. A clip: { o, k, v, ...clipOf }.
export function clipsFor(title, f, obs, V, { bad = 3, good = 1 } = {}) {
  const def = f.type === 'moment' ? momentBy(title, f.k) : null; const have = [...obs].reverse().filter((o) => !o.bare && videoOf(V, o) && !videoOf(V, o).whole); const up = f.better === 'down' ? -1 : 1;
  const mark = (o) => { if (def) { const v = momentValue(def, o.m?.[f.k]); return v == null ? null : def.kind === 'flag' ? (v ? 1 : -1) : v; } const v = f.type === 'avg' ? valueOf(f, o) : shareIn(f, o); return v == null ? null : up * (v - f.avg) >= 0 ? 1 : -1; };
  const at = (o, v) => ({ o, k: f.k, v, ...clipOf(title, o, videoOf(V, o), def ? f.k : '') }); const list = have.map((o) => [o, mark(o)]).filter(([, v]) => v != null);
  return { bad: list.filter(([, v]) => v < 0).slice(0, bad).map(([o, v]) => at(o, v)), good: list.filter(([, v]) => v > 0).slice(0, good).map(([o, v]) => at(o, v)), games: have.length };
}
// The games behind a pattern ("in the third game", "with this hero"): lost ones first when the pattern is a weakness.
export function clipsOf(title, ids, obs, V, { good = false, max = 3 } = {}) {
  const want = new Set(ids); const res = (o) => (o.y != null ? o.y : o.pts != null ? o.pts / 20 : 0.5);
  return obs.filter((o) => want.has(o.id) && videoOf(V, o) && !videoOf(V, o).whole).sort((a, b) => (good ? res(b) - res(a) : res(a) - res(b)) || b.date.localeCompare(a.date) || b.no - a.no).slice(0, max).map((o) => ({ o, k: '', v: null, ...clipOf(title, o, videoOf(V, o)) }));
}
