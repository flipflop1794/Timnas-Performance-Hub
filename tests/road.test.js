// V1.65 the road to a champion: blocks from the gaps, dates that add up, targets between today and the champion, and
// progress that counts only what was played inside a block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { proposeRoad, roadRecord, roadProgress, roadOf, endRoad, targetOf, withDates, layOut, roadOutlook, MAX_ROAD, LAST_WEEKS } from '../src/core/road.js';
import { gameModel, outlook, levelOverTime } from '../src/core/game_model.js';
import { MODEL_TITLES } from '../src/core/model_world.js';
import { shiftDay } from '../src/core/dates.js';
import { mlbbSessions, csSessions, brSessions, footSessions } from './helpers/model_games.js';

const from = '2026-12-21'; const sea = { id: 'sea-games-2027', name: 'SEA Games 2027', start: '2027-09-18' }; const now = new Date('2026-12-21T03:00:00Z');
const season = (t, n = 14) => (t.startsWith('MLBB') ? mlbbSessions({ title: t, sessions: n, get: { lord1: 0.3, gold8: 0.35 } }) : t.startsWith('CS2') ? csSessions({ title: t, sessions: n, conv: 0.65 }) : t === 'PUBG Mobile' ? brSessions({ sessions: n }) : t === 'eFootball' ? footSessions({ sessions: n }) : {});

test('every title gets a road, with and without games of its own, near and far from the event', () => {
  for (const t of MODEL_TITLES) for (const data of [{}, season(t)]) for (const [event, name] of [[sea, 'far'], [{ name: 'Soon', start: '2027-01-11' }, 'near'], [null, 'none']]) {
    const m = gameModel(t, data, { asOf: from }); const r = proposeRoad(m, { from, event }); assert.ok(r.blocks.length >= 1 && r.blocks.length <= MAX_ROAD, `${t} ${name}: ${r.blocks.length}`);
    assert.equal(r.blocks[0].from, from); r.blocks.forEach((b, i) => { assert.equal(b.to, shiftDay(b.from, b.weeks * 7 - 1)); if (i) { assert.equal(b.from, shiftDay(r.blocks[i - 1].to, 1), 'no gap and no overlap'); if (new Set(r.blocks.map((x) => x.k)).size > 1) assert.notEqual(b.k, r.blocks[i - 1].k, 'not the same point twice in a row'); } });
    if (event) assert.ok(r.blocks.at(-1).to < event.start, `${t} ${name}: ends before the event`); if (name === 'far') assert.ok(r.blocks.at(-1).to < shiftDay(sea.start, -7 * LAST_WEEKS));
  }
});

test('a point comes back once, for the second half of the way; after that the plan ends instead of going in circles', () => {
  for (const t of MODEL_TITLES) for (const data of [{}, season(t), season(t, 24)]) {
    const m = gameModel(t, data, { asOf: from }); const r = proposeRoad(m, { from, event: sea }); const seen = {};
    for (const b of r.blocks) { const champ = m.factors.find((f) => f.k === b.k).champ.v; (seen[b.k] ||= []).push(b.target); if (seen[b.k].length === 2) { assert.ok(Math.abs(seen[b.k][0] - champ) > 0.004, `${t} ${b.k}: the first block aimed at half of the way`); assert.ok(Math.abs(b.target - champ) < 0.051, 'the second one goes for the champion'); } assert.ok(seen[b.k].length <= 2, `${t} ${b.k} ${seen[b.k].length} times`); }
  }
});

test('the most valuable gap comes first, and the target lies between today and the champion', () => {
  const m = gameModel('MLBB', season('MLBB', 24), { asOf: from }); const r = proposeRoad(m, { from, event: sea }); assert.equal(r.blocks[0].k, m.first[0].k); const f = m.first[0]; assert.ok(r.blocks[0].target > r.blocks[0].start && r.blocks[0].target <= f.champ.v, JSON.stringify(r.blocks[0]));
  assert.equal(targetOf({ type: 'moment', champ: { v: 0.6 } }, 0.3), 0.45); assert.equal(targetOf({ type: 'moment', champ: { v: 0.6 } }, 0.3, true), 0.6); assert.equal(targetOf({ type: 'moment', champ: { v: 0.6 } }, 0.55), 0.6, 'near enough: the champion level itself'); assert.equal(targetOf({ type: 'moment', champ: { v: 0.6 } }, 0.7), 0.6);
  const deaths = { type: 'avg', better: 'down', spread: 3, champ: { v: 9.8 } }; assert.equal(targetOf(deaths, 13.8), 11.8); assert.equal(targetOf(deaths, 10.2), 9.8);
});

test('the coach changes it and starts it: checked, dated, one road at a time', () => {
  const m = gameModel('MLBB', season('MLBB'), { asOf: from }); const by = 'Coach Sample'; const rec = roadRecord(m, { blocks: [{ k: 'lord1', weeks: '2' }, { k: 'gold8', weeks: 3 }, { k: 'lord1', weeks: 2 }], from, event: sea, by }, now);
  assert.deepEqual(rec.blocks.map((b) => [b.k, b.from, b.to]), [['lord1', '2026-12-21', '2027-01-03'], ['gold8', '2027-01-04', '2027-01-24'], ['lord1', '2027-01-25', '2027-02-07']]); assert.ok(rec.blocks[2].target >= rec.blocks[0].target, 'the second round aims at the champion'); assert.equal(rec.kind, 'road'); assert.equal(rec.event.id, 'sea-games-2027');
  for (const [x, why] of [[{ blocks: [] }, /at least one point/], [{ blocks: [{ k: 'nope', weeks: 2 }] }, /from the list/], [{ blocks: [{ k: 'lord1', weeks: 9 }] }, /one to four weeks/], [{ by: '' }, /Who entered/], [{ from: '' }, /the day the plan starts/], [{ blocks: Array(7).fill({ k: 'lord1', weeks: 1 }) }, /At most 6 blocks/], [{ event: { name: 'Soon', start: '2027-01-02' } }, /after the event/]]) assert.throws(() => roadRecord(m, { blocks: [{ k: 'lord1', weeks: 2 }, { k: 'gold8', weeks: 2 }], from, event: sea, by, ...x }, now), why);
  const later = { ...rec, id: 'RD-2', at: '2026-12-25T00:00:00Z' }; assert.equal(roadOf([rec, later], 'MLBB').id, 'RD-2'); assert.equal(roadOf([rec, endRoad(later, by, now)], 'MLBB'), null, 'ending a plan does not bring an older one back'); assert.equal(roadOf([rec], 'CS2'), null); assert.equal(roadOf(null, 'MLBB'), null);
});

test('progress counts only the games played inside the block', () => {
  const good = mlbbSessions({ sessions: 10, per: 3, seed: 3, end: '2027-01-09', get: { lord1: 0.9 } }); const bad = mlbbSessions({ sessions: 10, per: 3, seed: 5, end: '2026-12-20', get: { lord1: 0.2 } }); const tag = (d, p) => ({ reports: d.reports.map((r) => ({ ...r, id: p + r.id })), games: d.games.map((g) => ({ ...g, id: p + g.id, reportId: p + g.reportId })) }); const [a, b] = [tag(good, 'a'), tag(bad, 'b')];
  const data = { reports: [...b.reports, ...a.reports], games: [...b.games, ...a.games] }; const start = gameModel('MLBB', { reports: b.reports, games: b.games }, { asOf: '2026-12-20' }); const road = roadRecord(start, { blocks: [{ k: 'lord1', weeks: 2 }, { k: 'gold8', weeks: 2 }], from: '2026-12-21', event: sea, by: 'Coach Sample' }, now);
  const early = roadProgress(gameModel('MLBB', data, { asOf: '2026-12-21' }), road, '2026-12-21'); assert.equal(early.now.k, 'lord1'); assert.equal(early.now.now, null, 'too few games to say'); assert.equal(early.now.reached, false); assert.equal(early.now.day, 1); assert.equal(early.now.left, 13);
  const mid = roadProgress(gameModel('MLBB', data, { asOf: '2026-12-31' }), road, '2026-12-31'); assert.ok(mid.now.now > 0.6 && mid.now.reached, JSON.stringify(mid.now.now)); assert.equal(mid.next.k, 'gold8'); assert.equal(mid.now.day, 11);
  const later = roadProgress(gameModel('MLBB', data, { asOf: '2027-01-10' }), road, '2027-01-10'); assert.equal(later.now.k, 'gold8'); assert.equal(later.done, 1); assert.equal(later.reached, 1); assert.equal(later.blocks[0].state, 'done');
  const end = roadProgress(gameModel('MLBB', data, { asOf: '2027-03-01' }), road, '2027-03-01'); assert.ok(end.over && !end.now && end.done === 2);
});

test('changing a running plan keeps what is done and what is running', () => {
  const m = gameModel('MLBB', season('MLBB'), { asOf: from }); const by = 'Coach Sample'; const old = roadRecord(m, { blocks: [{ k: 'lord1', weeks: 2 }, { k: 'gold8', weeks: 2 }, { k: 'tower1', weeks: 2 }], from, event: sea, by }, now); const at = '2027-01-08';   // day 5 of the second block
  const longer = roadRecord(m, { blocks: [{ k: 'gold8', weeks: 4 }, { k: 'turtle1', weeks: 1 }], from: at, event: sea, by, old }, new Date('2027-01-08T03:00:00Z'));
  assert.deepEqual(longer.blocks.map((b) => [b.k, b.from, b.to]), [['lord1', '2026-12-21', '2027-01-03'], ['gold8', '2027-01-04', '2027-01-31'], ['turtle1', '2027-02-01', '2027-02-07']]); assert.equal(longer.blocks[1].target, old.blocks[1].target); assert.equal(longer.from, old.from);
  const other = roadRecord(m, { blocks: [{ k: 'turtle1', weeks: 2 }], from: at, event: sea, by, old }, now); assert.deepEqual(other.blocks.map((b) => [b.k, b.from, b.to, !!b.cut]), [['lord1', '2026-12-21', '2027-01-03', false], ['gold8', '2027-01-04', '2027-01-07', true], ['turtle1', '2027-01-08', '2027-01-21', false]]);
  assert.throws(() => roadRecord(m, { blocks: [{ k: 'gold8', weeks: 1 }], from: '2027-01-14', event: sea, by, old }, now), /already longer/);
  const back = layOut(m, { blocks: [{ k: 'lord1', weeks: 1 }], from: at, old }); assert.ok(back.blocks[0].target >= old.blocks[0].target, 'a point that comes back aims higher');
});

test('what it should bring: reaching targets never costs wins, every game gives a sensible number', () => {
  for (const t of MODEL_TITLES) for (const data of [{}, season(t, 16)]) {
    const m = gameModel(t, data, { asOf: from }); const r = proposeRoad(m, { from, event: sea }); const x = roadOutlook(m, r.blocks); const top = m.engine === 'points' ? 25 : 100; assert.ok(x.now > 0 && x.now < top && x.then >= x.now - 1e-9 && x.then < top, `${t} ${JSON.stringify(x)}`);
    if (!data.reports && m.engine !== 'points') assert.ok(Math.abs(x.now - 50) < 0.01, `${t}: an unknown team is an average team`);
    // All gaps closed together bring at most the sum of the gaps closed one by one.
    if (m.first.length > 1) { const one = m.first.filter((f) => !f.late); const all = outlook(m, Object.fromEntries(one.map((f) => [f.k, f.champ.v]))); assert.ok(all - x.now <= one.reduce((a, f) => a + f.gain, 0) * 1.15 + 1, `${t}: ${all - x.now} against ${one.reduce((a, f) => a + f.gain, 0)}`); }
  }
});

test('the level over time: only what was known on that day, ending at today', () => {
  const m = gameModel('MLBB', season('MLBB', 24), { asOf: '2026-12-21' }); const x = levelOverTime(m, 'lord1'); assert.ok(x.length >= 3); assert.ok(x.every((p, i) => !i || p.date > x[i - 1].date)); const f = m.factors.find((g) => g.k === 'lord1'); assert.ok(Math.abs(x.at(-1).v - f.us.raw) < 1e-9, 'the chart ends at the number in the row'); assert.ok(x.every((p) => p.lo <= p.v && p.v <= p.hi)); assert.deepEqual(levelOverTime(gameModel('MLBB', {}, { asOf: from }), 'lord1'), []); assert.deepEqual(levelOverTime(m, 'nope'), []);
});

test('dates: a block of n weeks lasts exactly n weeks', () => { const x = withDates('2027-02-22', [{ weeks: 1 }, { weeks: 4 }]); assert.deepEqual(x.map((b) => [b.from, b.to]), [['2027-02-22', '2027-02-28'], ['2027-03-01', '2027-03-28']]); });
