// V1.65 the road to a champion: the gaps a model sees, turned into training blocks until the team's next event. The model
// proposes, the coach changes it and starts it (one record, kind "road", kept with the scouting records, so no database
// change). From then on the hub measures by itself: where the team stood, where it stands, whether the target is reached.
// Targets are aims, not forecasts: nobody knows how fast a team improves.
import { shiftDay, localDay } from './dates.js';
import { levelOf, outlook } from './game_model.js';

const need = (c, m) => { if (!c) throw new Error(m); };
const DAY = 864e5; const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const LAST_WEEKS = 2;      // the last two weeks before an event: nothing new is trained
export const MAX_ROAD = 6;        // further ahead than six blocks the model will know better: plan again then
export const WEEKS = [1, 2, 3, 4];
const up = (f) => (f.type === 'avg' && f.better === 'down' ? -1 : 1);
const round = (f, v) => (f.type === 'avg' ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

// What a block aims at: the champion's level when it is near, half of the way when it is far.
export function targetOf(f, from, second = false) {
  const gap = up(f) * (f.champ.v - from); const far = f.type === 'avg' ? f.spread * 0.35 : 0.1; if (gap <= 0) return round(f, f.champ.v);
  return round(f, second || gap <= far ? f.champ.v : from + (f.champ.v - from) / 2);
}
// A block starts from the counted level, or from an average team when nobody has measured ours. The target is set from the
// careful level: a bad week comes back towards the average by itself, and that is not progress.
const block = (f, weeks, second) => ({ k: f.k, weeks, start: f.measured ? round(f, f.us.seen.v) : null, target: targetOf(f, f.measured ? f.us.v : f.avg ?? 0.5, second) });
// The points worth a block, most valuable first: the measured gaps, a late sign far from a champion (deaths), what nobody
// has measured yet, and last the small gaps, so that a plan does not go round the same two points.
export function worthTraining(model) {
  const open = (f) => f.state !== 'champion' && !f.held; return [...new Set([...model.first.filter(open), ...model.factors.filter((f) => f.late && f.state === 'below'), ...model.unknown, ...model.order.filter((f) => f.measured && open(f))])];
}
// → { from, event, left (weeks), blocks: [{ k, weeks, from, to, start, target }] }. event: { id, name, start } or null.
export function proposeRoad(model, { from = localDay(), event = null } = {}) {
  const left = event ? Math.floor(days(from, event.start) / 7) : 16; const list = worthTraining(model); if (!list.length || left < 1) return { from, event, blocks: [], left };
  const free = Math.max(1, left - (left > LAST_WEEKS + 1 ? LAST_WEEKS : 0)); const weeks = free <= 3 ? 1 : free <= 8 ? 2 : 3; const n = Math.min(MAX_ROAD, Math.max(1, Math.floor(free / weeks)));
  // A point whose block aims at half of the way comes back once, for the other half; the others are done after one block.
  // Then the plan ends and the model is asked again, instead of going round the same two points until the event.
  const half = (f) => targetOf(f, f.measured ? f.us.v : f.avg ?? 0.5) !== round(f, f.champ.v); const order = list.slice(0, n); const again = list.filter(half); if (again.length > 1 && again[0] === order.at(-1)) again.push(again.shift());
  for (const f of again) if (order.length < n) order.push(f);
  const seen = {}; return { from, event, left, blocks: withDates(from, order.map((f) => { const second = !!seen[f.k]; seen[f.k] = true; return block(f, weeks, second); })) };
}
export function withDates(from, blocks) { let at = from; return blocks.map((b) => { const to = shiftDay(at, b.weeks * 7 - 1); const out = { ...b, from: at, to }; at = shiftDay(to, 1); return out; }); }

// What the form shows as dates and targets, and what is saved. blocks: [{ k, weeks }]; old: the running plan that is being
// changed. Its finished blocks stay; the running block stays with its start and target while its point is still the first.
export function layOut(model, { blocks, from, old = null }) {
  const past = old ? old.blocks.filter((b) => b.to < from) : []; const cur = old?.blocks.find((b) => b.from <= from && b.to >= from) || null; const seen = {}; for (const b of past) seen[b.k] = true;
  const rows = [...blocks]; const out = []; let at = from;
  if (cur && rows[0]?.k === cur.k) { const weeks = Number(rows.shift().weeks); out.push({ ...cur, weeks, to: shiftDay(cur.from, weeks * 7 - 1) }); seen[cur.k] = true; at = shiftDay(out[0].to, 1); }
  else if (cur && cur.from < from) { past.push({ ...cur, to: shiftDay(from, -1), cut: true }); seen[cur.k] = true; }
  return { past, blocks: [...out, ...withDates(at, rows.map((b) => { const f = model.factors.find((x) => x.k === b.k); const second = !!seen[b.k]; seen[b.k] = true; return block(f, Number(b.weeks), second); }))] };
}
export function roadRecord(model, { blocks, from, event = null, by, old = null }, now = new Date()) {
  const title = model.title; need(by && by.trim(), 'Who entered it is required.'); need(/^\d{4}-\d{2}-\d{2}$/.test(from || ''), 'Pick the day the plan starts.');
  const rows = (blocks || []).filter((b) => b && b.k); need(rows.length, 'Pick at least one point to train.'); need(rows.length <= MAX_ROAD, `At most ${MAX_ROAD} blocks. Plan again after that: the model will know more.`);
  for (const b of rows) { need(model.factors.some((x) => x.k === b.k), 'Pick a point from the list.'); need(WEEKS.includes(Number(b.weeks)), 'A block lasts one to four weeks.'); }
  const out = layOut(model, { blocks: rows, from, old }); need(out.blocks[0].to >= from, 'The running block is already longer than that. Pick more weeks.');
  if (event) need(out.blocks.at(-1).from < event.start, 'The last block would start after the event. Take out a block or make one shorter.');
  const stamp = now.toISOString(); return { id: `RD-${title.replace(/\W+/g, '')}-${stamp.replace(/\D/g, '').slice(0, 14)}`, kind: 'road', title, nation: '', from: out.past[0]?.from || out.blocks[0].from, event: event ? { id: event.id || '', name: event.name, start: event.start } : null, blocks: [...out.past, ...out.blocks], by: by.trim(), date: stamp.slice(0, 10), at: stamp, origin: 'operational' };
}
// The newest plan of a team counts; ending it ends all plans before it too.
export const roadOf = (notes, title) => { const r = (notes || []).filter((n) => n.kind === 'road' && n.title === title).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]; return r && !r.retired ? r : null; };
export const endRoad = (rec, by, now = new Date()) => ({ ...rec, retired: true, retiredBy: String(by || '').trim(), retiredAt: now.toISOString() });

// How it is going: each block with its state (done, now, next), the games noted inside it and the level in them.
// Only games played inside the block count, so an old good month cannot make a new block look finished.
export function roadProgress(model, road, asOf = localDay()) {
  const blocks = road.blocks.map((b, i) => {
    const f = model.factors.find((x) => x.k === b.k); if (!f) return null; const state = asOf > b.to ? 'done' : asOf >= b.from ? 'now' : 'next'; const length = days(b.from, b.to) + 1;
    const level = levelOf(model.title, f, model.ours.filter((o) => o.date >= b.from && o.date <= b.to)); const seen = level.games >= (f.type === 'share' ? 2 : 3);
    return { ...b, i: i + 1, f, state, level, games: level.games, now: seen ? level.raw : null, reached: seen && up(f) * (level.raw - b.target) >= -1e-9, length, day: Math.min(length, Math.max(0, days(b.from, asOf) + 1)), left: Math.max(0, days(asOf, b.to)) };
  }).filter(Boolean);
  const done = blocks.filter((b) => b.state === 'done');
  return { blocks, now: blocks.find((b) => b.state === 'now') || null, next: blocks.find((b) => b.state === 'next') || null, done: done.length, reached: done.filter((b) => b.reached).length, over: blocks.length > 0 && done.length === blocks.length };
}
// Wins in 100 games (points per match for PUBG Mobile) the model expects today and with every target reached.
export function roadOutlook(model, blocks, r) {
  const set = {}; for (const b of blocks) { const f = model.factors.find((x) => x.k === b.k); if (!f) continue; const us = f.measured ? f.us.v : f.avg ?? 0.5; const best = up(f) * (b.target - us) > 0 ? b.target : us; set[b.k] = set[b.k] == null || up(f) * (best - set[b.k]) > 0 ? best : set[b.k]; }
  return { now: outlook(model, {}, r), then: outlook(model, set, r) };
}
