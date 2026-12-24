// V1.65: a corrected game, report or log gives the same numbers everywhere.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { settle } from '../src/core/settled.js';
import { observations } from '../src/core/game_model.js';
import { practiceQuality } from '../src/core/practice_quality.js';
import { weekFigures } from '../src/core/week_summary.js';
import { parseCSV, validateMatches, cleanLog, cleanFights, alreadyLogged } from '../src/pubgm/scoring.js';

const rep = (x = {}) => ({ id: 'R', title: 'MLBB', date: '2026-12-24', partner: 'ONIC', by: 'X', scrimId: 'S', adjust: 'a', result: { mode: 'wl', won: 1, lost: 1, drawn: 0 }, createdAt: '2026-12-24T02:00:00Z', ...x });
const game = (id, no, result, at, x = {}) => ({ id, reportId: 'R', title: 'MLBB', gameNo: no, result, date: '2026-12-24', partner: 'ONIC', createdAt: at, ...x });
const G = [game('A', 1, 'win', '2026-12-24T02:00:00Z'), game('B', 2, 'loss', '2026-12-24T02:00:01Z')];
const FIX = game('A2', 1, 'loss', '2026-12-24T03:00:00Z', { supersedes: 'A' });

test('a fixed game moves the score of its report, once, however often it is worked out', () => {
  let s = settle({ reports: [rep()], games: [...G, FIX] }); assert.deepEqual(s.reports[0].result, { mode: 'wl', won: 0, lost: 2, drawn: 0 });
  s = settle(settle(s)); assert.deepEqual(s.reports[0].result, { mode: 'wl', won: 0, lost: 2, drawn: 0 });
  s = settle({ ...s, games: [...s.games, game('A3', 1, 'win', '2026-12-24T04:00:00Z', { supersedes: 'A2' })] }); assert.deepEqual(s.reports[0].result, { mode: 'wl', won: 1, lost: 1, drawn: 0 });
});
test('a report saved again after the fix already has the right score', () => {
  const s = settle({ reports: [rep({ editedAt: '2026-12-24T05:00:00Z', result: { mode: 'wl', won: 0, lost: 2, drawn: 0 } })], games: [...G, FIX] }); assert.equal(s.reports[0].result.lost, 2);
});
test('a report moved to another day or partner takes its games and its daily session along', () => {
  const session = { id: 'S', title: 'MLBB', status: 'done', kind: 'scrim', date: '2026-12-24', partner: 'ONIC', result: { score: '1-1 vs ONIC' }, dailyReport: { fromReport: 'R', outcome: '1-1 vs ONIC', by: 'X' } };
  const s = settle({ reports: [rep({ date: '2026-12-20', partner: 'EVOS', editedAt: '2026-12-24T05:00:00Z', result: { mode: 'wl', won: 2, lost: 0, drawn: 0 } })], games: G, scrims: [session, { ...session, id: 'T', dailyReport: null }] });
  assert.deepEqual(s.games.map((g) => [g.date, g.partner]), [['2026-12-20', 'EVOS'], ['2026-12-20', 'EVOS']]);
  assert.deepEqual([s.scrims[0].date, s.scrims[0].partner, s.scrims[0].result.score, s.scrims[0].dailyReport.outcome, s.scrims[0].dailyReport.by], ['2026-12-20', 'EVOS', '2-0 vs EVOS', '2-0 vs EVOS', 'X']);
  assert.equal(s.scrims[1].partner, 'ONIC', 'a session of another report stays');
  const same = settle({ reports: [rep()], games: G, scrims: [session] }); assert.equal(same.scrims[0], session); assert.equal(same.games[0], G[0]);
});
const HEAD = 'match_id,date,session,event,map,team,placement,elims,died_phase';
test('match log: impossible values are refused, whatever the separator', () => {
  const bad = (row) => validateMatches(parseCSV(`${HEAD}\n${row}`), '2026-12-24'); const ok = 'G1,2026-12-24,D1,Scrim,Erangel,INA,6,5,4';
  assert.deepEqual(bad(ok), []); assert.deepEqual(validateMatches(parseCSV(`${HEAD}\n${ok}`.replaceAll(',', ';')), '2026-12-24'), []);
  for (const [row, re] of [['G1,2026-12-24,D1,Scrim,Erangel,INA,0,5,4', /placement 0/], ['G1,2026-12-24,D1,Scrim,Erangel,INA,2nd,5,4', /placement 2nd/], ['G1,2026-12-24,D1,Scrim,Erangel,INA,2.5,5,4', /placement 2\.5/], ['G1,2026-12-24,D1,Scrim,Erangel,INA,6,five,4', /elims five/], ['G1,2026-12-24,D1,Scrim,Erangel,INA,6,-5,4', /elims -5/],
    ['G1,20/12/2026,D1,Scrim,Erangel,INA,6,5,4', /YYYY-MM-DD/], ['G1,2026-02-30,D1,Scrim,Erangel,INA,6,5,4', /YYYY-MM-DD/], ['G1,2026-12-25,D1,Scrim,Erangel,INA,6,5,4', /future/], ['G1,2026-12-24,D1,Erangel,INA,6,5,4', /map INA is not/]]) assert.match(bad(row).join('; '), re);
  assert.match(bad(`${ok}\nG1,2026-12-24,D1,Scrim,Erangel,INA,7,5,4`).join(), /INA is there twice/);
  assert.equal(parseCSV('a,b,c\n1,"Yasnaya, ""north""",3')[0].b, 'Yasnaya, "north"');
});
test('match log: sent in twice counts once with the latest values, and older broken rows are left out', () => {
  const r = (id, placement, elims) => ({ match_id: id, date: '2026-12-24', team: 'INA', placement, elims }); const log = [r('G1', 1, 5), r('G2', 3, 2)];
  assert.deepEqual(cleanLog([...log, r('G1', 2, 6), r('G3', 'x', 1), r('G4', 0, 1)]), [r('G1', 2, 6), r('G2', 3, 2)]); assert.equal(alreadyLogged([r('G1', 2, 6), r('G9', 1, 1)], log), 1);
  const f = { match_id: 'G1', team: 'INA', t_s: 60 }; assert.equal(cleanFights([f, { ...f }, { ...f, t_s: 90 }]).length, 2);
});
test('model: a match in the report and in the log is one match', () => {
  const rows = [{ map: 'Erangel', place: 1, kills: 12 }, { map: 'Miramar', place: 9, kills: 3 }]; const reports = [{ id: 'R', title: 'PUBG Mobile', date: '2026-12-24', partner: 'L', result: { mode: 'points', played: 2, points: 25 }, rows }];
  const log = [...rows.map((x, i) => ({ match_id: `G${i}`, date: '2026-12-24', map: x.map, team: 'INA', placement: x.place, elims: x.kills, drop_contested: 1 })), { match_id: 'G9', date: '2026-12-24', map: 'Rondo', team: 'INA', placement: 4, elims: 4 }];
  const o = observations('PUBG Mobile', { reports, pubgm: { team: 'INA', rows: log } }); assert.equal(o.length, 3); assert.equal(o.filter((x) => x.m.drop === 'hot').length, 2);
});
test('practice quality: a Sunday session that was never held counts once the week is over', () => {
  const s = (date, status) => ({ title: 'MLBB', date, status }); const scrims = [s('2026-12-15', 'done'), s('2026-12-20', 'planned')]; const kept = (today) => practiceQuality(['MLBB'], { scrims }, '2026-12-20', 7, today)[0].parts.planKept;
  assert.equal(kept('2026-12-22').n, 2); assert.equal(kept('2026-12-20').n, 1, 'on the Sunday itself it can still happen');
});
test('weekly summary: before the week is over, its practice quality leaves the days before Monday out', () => {
  const s = (date, status) => ({ title: 'MLBB', date, status }); const st = { titles: ['MLBB'], reports: [], cycle: [], scrims: [s('2026-12-19', 'planned'), s('2026-12-20', 'planned'), s('2026-12-21', 'done'), s('2026-12-22', 'done')] };
  assert.deepEqual(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map((d) => weekFigures(st, '2026-12-27', d)[0].q), Array(4).fill(weekFigures(st, '2026-12-27', '2026-12-28')[0].q));
});
