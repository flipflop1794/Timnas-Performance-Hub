// V1.65 is the first advice of a model right? On made-up teams the answer is known (tools/models/advice_check.mjs). The full
// check runs 2,000 teams per game and is kept in research_notes/models; this runs a smaller one, so an engine that starts
// to chase luck is caught here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adviceCheck } from '../tools/models/advice_check.mjs';
import { gameModel, levelOf } from '../src/core/game_model.js';
import { MODEL_TITLES, WORLD, ADVICE } from '../src/core/model_world.js';

const kept = JSON.parse(readFileSync(new URL('../research_notes/models/advice_check.json', import.meta.url), 'utf8')); const row = (title, games) => kept.checks.find((c) => c.title === title).rows.find((r) => r.games === games);

test('the numbers on the page are those of the full check', () => {
  assert.equal(kept.teams, ADVICE.teams); assert.deepEqual(Object.keys(ADVICE.by).sort(), MODEL_TITLES.slice().sort());
  for (const t of MODEL_TITLES) { const r = row(t, ADVICE.games); assert.deepEqual(ADVICE.by[t], [Math.round(r.model[1]), Math.round(r.draw[1]), Math.round(r.gap[1]), Math.round(r.world[1])], t); assert.ok(r.model[1] > r.draw[1] + 25, `${t}: far better than a draw`); assert.ok(r.model[1] >= r.gap[1] - 1, `${t}: never worse than the widest gap by eye`); assert.ok(r.inside > 68 && r.inside < 92, `${t}: the ranges hold ${r.inside} of 100`); }
});

test('a smaller check gives the same picture: the engine still does what was measured', () => {
  for (const t of ['MLBB', 'Dota 2', 'CS2', 'PUBG Mobile', 'eFootball']) {
    const c = adviceCheck(t, { teams: 160, sizes: [10, 30], seed: 7 }); for (const r of c.rows) { const k = row(t, r.games); assert.ok(r.model[1] >= k.model[1] - 11, `${t}, ${r.games} games: ${r.model[1]} against ${k.model[1]}`); assert.ok(r.model[2] >= k.model[2] - 9, `${t}, ${r.games} games: kept ${r.model[2]} against ${k.model[2]}`); }
  }
});

test('five good games do not make a champion, and the count stays what a coach counts', () => {
  const f = WORLD.MLBB.factors.find((x) => x.k === 'lord1'); const games = (won, n) => Array.from({ length: n }, (_, i) => ({ who: 'us', date: '2026-12-01', m: { lord1: i < won ? 'us' : 'them' } }));
  const five = levelOf('MLBB', f, games(5, 5)); assert.equal(five.seen.v, 1); assert.ok(five.v < 0.68 && five.v > 0.6, `${five.v}`); assert.ok(five.seen.lo < 0.75, 'the range says how little five games are');
  const many = levelOf('MLBB', f, games(48, 60)); assert.equal(many.seen.v, 0.8); assert.ok(many.v > 0.72, 'with many games the count decides'); assert.ok(many.seen.lo <= 0.8 && many.seen.hi >= 0.8);
  // Counted at a champion's level after a few games: not what to practise first, and not yet called champion level.
  const obs = games(4, 7).map((o, i) => ({ ...o, title: 'MLBB', id: `g${i}`, at: String(i), no: 1, y: i % 2, side: 0, lv: 0 })); const m = gameModel('MLBB', {}, { asOf: '2026-12-02', obs }); const x = m.factors.find((z) => z.k === 'lord1'); assert.equal(x.held, true); assert.equal(x.gain, 0); assert.equal(x.state, 'close'); assert.ok(!m.first.includes(x));
});

test('CS: a point starts from what the others say about the team, and its own rounds decide', () => {
  const map = (us, them, fk, fkl, i) => ({ title: 'CS2', who: 'us', id: `m${i}`, at: String(i), no: 1, date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`, side: 0, lv: 0, y: us > them ? 1 : 0, us, them, ct: null, m: { fk, fkl } });
  // Same rounds after the first kill, but one team wins far more opening duels: its other points are read a little higher.
  const strong = gameModel('CS2', {}, { asOf: '2026-12-20', obs: Array.from({ length: 20 }, (_, i) => map(13, 8, 13, 3, i)) }); const weak = gameModel('CS2', {}, { asOf: '2026-12-20', obs: Array.from({ length: 20 }, (_, i) => map(8, 13, 8, 2, i)) }); const v = (m, k) => m.factors.find((f) => f.k === k).us.v;
  assert.ok(v(strong, 'p1') > 0.5 && v(weak, 'p1') < 0.5, 'nobody noted a pistol, yet the better team is expected to win more of them'); assert.equal(strong.factors.find((f) => f.k === 'p1').measured, false);
});

test('a level that may be luck stays on the list, one that is proven leaves it', () => {
  const map = (i) => ({ title: 'PUBG Mobile', who: 'us', id: `p${i}`, at: String(i), no: 1, date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`, lv: 0, side: 0, y: null, place: i % 2 ? 1 : 9, kills: 6, pts: (i % 2 ? 10 : 0) + 6, m: {} });
  const at = (n) => gameModel('PUBG Mobile', {}, { asOf: '2026-12-20', obs: Array.from({ length: n }, (_, i) => map(i)) }).factors.find((f) => f.k === 'place');
  const few = at(6); assert.ok(few.lucky && !few.held && few.gain > 0.3, 'six matches prove little'); const many = at(60); assert.ok(many.held && !many.lucky); assert.equal(many.gain, 0);
});
