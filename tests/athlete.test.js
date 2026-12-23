// V1.65 the page of one athlete: the player's own games, what changed for sure, and only the lines written about them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { athleteSheet, gamesOf, changes, heroesOf, namesOf, notesOn, presence, soloRows, STAT_NAME, WINDOW } from '../src/core/athlete.js';
import { STAT_DEFS } from '../src/core/capture.js';

const day = (n) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString().slice(0, 10);
const game = (n, { player = 'Bima', stats = {}, result = 'win', hero = 'Ling', title = 'MLBB', team = 'ours' } = {}) => ({ id: `g${n}`, title, game: 'mlbb', reportId: `r${n}`, date: day(n), gameNo: 1, partner: 'Partner', result, createdAt: `${day(n)}T10:00:00Z`,
  players: [{ team, player, hero, stats: { kills: 3, deaths: 3, assists: 5, gold: 10000, ...stats } }, { team: 'partner', player: 'Bima', hero: 'Fanny', stats: { kills: 9, deaths: 0, assists: 9, gold: 1 } }] });
const season = (n, f) => Array.from({ length: n }, (_, i) => game(i, f(i)));

test('every statistic the hub collects has a name in both languages', () => {
  for (const d of [...STAT_DEFS.mlbb, ...STAT_DEFS.dota, ...STAT_DEFS.cs2].filter((x) => x.trail)) assert.ok(STAT_NAME[d.key]?.en && STAT_NAME[d.key]?.id, d.key);
});

test("only the player's own lines count, the newest version of each game, oldest first", () => {
  const gs = [game(3), game(1), { ...game(1, { stats: { deaths: 9 } }), id: 'g1b', supersedes: 'g1', createdAt: `${day(4)}T10:00:00Z` }, game(2, { player: 'Arka' }), game(5, { title: 'MLBB Women' })];
  const rows = gamesOf('MLBB', 'Bima', gs); assert.deepEqual(rows.map((r) => [r.date, r.stats.deaths]), [[day(1), 9], [day(3), 3]]); assert.equal(rows[0].hero, 'Ling', 'the partner used the same name; that line is not ours');
});

test('better or worse only when it is more than the usual ups and downs', () => {
  const noise = (i) => [2, 4, 3, 5, 1][i % 5];
  const same = changes('MLBB', gamesOf('MLBB', 'Bima', season(40, (i) => ({ stats: { deaths: noise(i) } })))); assert.equal(same.find((c) => c.key === 'deaths').verdict, 'same');
  const less = changes('MLBB', gamesOf('MLBB', 'Bima', season(40, (i) => ({ stats: { deaths: noise(i) + (i < 30 ? 3 : 0) } })))); const d = less.find((c) => c.key === 'deaths'); assert.deepEqual([d.verdict, d.now, d.before, d.n, d.nBefore], ['better', 3, 6, WINDOW, 30], 'fewer deaths are better');
  const kills = changes('MLBB', gamesOf('MLBB', 'Bima', season(40, (i) => ({ stats: { kills: noise(i) + (i < 30 ? 3 : 0) } })))); assert.equal(kills.find((c) => c.key === 'kills').verdict, 'worse', 'fewer kills are worse');
  const few = changes('MLBB', gamesOf('MLBB', 'Bima', season(13, (i) => ({ stats: { deaths: i < 3 ? 9 : 1 } })))); assert.equal(few.find((c) => c.key === 'deaths').verdict, 'early', 'three games before are not enough to judge');
  assert.equal(changes('MLBB', gamesOf('MLBB', 'Bima', season(4, () => ({}))))[0].verdict, 'none');
});

test('heroes: how often and how many won', () => {
  const hs = heroesOf(gamesOf('MLBB', 'Bima', season(9, (i) => ({ hero: i % 3 ? 'Ling' : 'Fanny', result: i % 2 ? 'win' : 'loss' })))); assert.deepEqual(hs, [{ hero: 'Ling', n: 6, won: 3 }, { hero: 'Fanny', n: 3, won: 1 }]);
});

test('names: the in-game name as a whole, and only the parts nobody else in the squad has', () => {
  assert.deepEqual([...namesOf('X', 'Pemain B', ['Pemain A', 'Pemain B'])], ['pemain b'], 'the shared word alone does not mean anybody');
  assert.ok(namesOf('X', 'Fumi Eko', ['Fumi Eko', 'Rara']).has('fumi eko')); assert.ok(namesOf('X', 'Fumi Eko', ['Fumi Eko', 'Rara']).has('fumi')); assert.ok(!namesOf('X', 'Fumi Eko', ['Fumi Eko', 'Rara']).has('eko'), 'three letters are too short to be sure');
});

test('what the coaches wrote: the lines about this player, without the name in front, newest first', () => {
  const squad = ['Bima', 'Arka', 'Cakra']; const r = (n, x) => ({ id: `r${n}`, title: 'MLBB', date: day(n), by: 'Coach', createdAt: `${day(n)}T10:00:00Z`, ...x });
  const N = notesOn('MLBB', 'Bima', [
    r(1, { playerNotes: 'Bima: strong first lane\nArka: hesitates at the tower' }),
    r(2, { playerNotes: '- Bima dan Arka: jarak terlalu jauh; Cakra: bagus', worked: 'Rotasi rapi. Bima sabar menunggu lord. Vision cukup.' }),
    r(3, { adjust: 'Latih set up lord.', failed: 'Bimasakti terlambat' }), r(4, { title: 'CS2', playerNotes: 'Bima: other team' })], squad);
  assert.deepEqual(N.map((x) => [x.date, x.field, x.text]), [[day(2), 'playerNotes', 'Bima dan Arka: jarak terlalu jauh'], [day(2), 'worked', 'Bima sabar menunggu lord.'], [day(1), 'playerNotes', 'Strong first lane']], 'a longer word that starts with the name is somebody else');
  assert.equal(notesOn('MLBB', 'Cakra', [r(2, { playerNotes: 'Cakra: bagus' })], squad)[0].text, 'Bagus');
});

test('attendance: the marks of the last four weeks, camp sessions of other teams left out', () => {
  const rec = (date, mark, title = 'MLBB') => ({ title, date, marks: { Bima: mark } }); const P = presence('MLBB', 'Bima', [rec('2026-12-01', 'present'), rec('2026-12-02', 'late'), rec('2026-12-03', 'absent'), rec('2026-12-04', 'excused'), rec('2026-10-01', 'absent'), rec('2026-12-04', 'absent', 'CS2')], '2026-12-10');
  assert.deepEqual([P.marks.length, P.there, P.late, P.missed], [4, 2, 1, 1]);
});

test('a team of one: every match of a report is the athlete\'s own', () => {
  const reports = [{ id: 'r1', title: 'eFootball', date: day(1), partner: 'P', rows: [{ us: 2, them: 1 }, { us: 1, them: 1 }, { us: 0, them: 3 }] }];
  assert.deepEqual(soloRows('eFootball', reports).map((r) => [r.result, r.score]), [['win', '2–1'], ['draw', '1–1'], ['loss', '0–3']]);
  const s = athleteSheet('eFootball', 'Solo', { reports, squad: ['Solo'], games: [] }, day(5)); assert.equal(s.won, 1); assert.deepEqual(s.changes, []);
  assert.equal(athleteSheet('CS2', 'Solo', { reports, squad: ['Solo', 'Duo'], games: [] }, day(5)).rows.length, 0, 'a team result is never shown as one player\'s');
});

test('for the next talk: at most three lines, a goal past its date first, and never a word about health', () => {
  const games = season(40, (i) => ({ stats: { deaths: [2, 4, 3][i % 3] + (i < 30 ? 0 : 4), kills: [2, 4, 3][i % 3] + (i < 30 ? 3 : 0) } }));
  const goals = [{ id: 'a', area: 'game', goal: 'Two more heroes', due: day(30), status: 'on track', updates: [] }, { id: 'b', area: 'game', goal: 'Finished one', due: day(3), status: 'done', updates: [] }];
  const s = athleteSheet('MLBB', 'Bima', { games, goals, reports: [], attendance: [], squad: ['Bima', 'Arka'] }, day(45));
  assert.equal(s.talk.length, 3); assert.equal(s.talk[0].k, 'goal'); assert.match(s.talk[0].t.en, /past its date: Two more heroes/); assert.match(s.talk[1].t.id, /Tanyakan apa yang berubah/);
  assert.deepEqual(s.goals.map((g) => g.id), ['a', 'b'], 'open goals first'); assert.equal(athleteSheet('MLBB', 'Arka', { games, goals: [], squad: ['Bima', 'Arka'] }, day(45)).talk[0].k, 'none');
  assert.deepEqual(Object.keys(s).filter((k) => /health|well|pain|readiness/i.test(k)), []);
});
