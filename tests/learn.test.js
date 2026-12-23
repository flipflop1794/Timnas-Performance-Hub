// V1.65 the learning engine: given made-up games whose truth is known, it finds that truth; with few games it stays unsure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sigmoid, logit, phi, fitLogit, fitLinear, chance, rate, above, average, mapChance, goalOdds, grade } from '../src/core/learn.js';
import { rng } from '../src/core/stats.js';

const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} should be within ${e} of ${b}`);

function games(n, truth, seed) {
  const r = rng(seed); const out = [];
  for (let i = 0; i < n; i++) { const x = [1, r() < 0.5 ? 1 : -1, r() < 0.33 ? 1 : r() < 0.5 ? 0 : -1]; out.push({ x, y: r() < sigmoid(x[0] * truth[0] + x[1] * truth[1] + x[2] * truth[2]) ? 1 : 0 }); }
  return out;
}

test('no games: the model says exactly what it started from', () => {
  const f = fitLogit([], { mean: [0, 0.9], sd: [0.5, 0.4] });
  near(f.mean[1], 0.9, 1e-9); near(f.sd[1], 0.4, 1e-9); assert.equal(f.n, 0);
});

test('many games: our own results decide, whatever it started from', () => {
  const truth = [0.2, 1.1, -0.6];
  for (const start of [[0, -1, 1], [0, 0, 0], [0, 2, 0]]) {
    const f = fitLogit(games(3000, truth, 11), { mean: start, sd: [0.6, 0.6, 0.6] });
    truth.forEach((t, j) => near(f.mean[j], t, 0.18, `weight ${j} from ${start}`));
  }
});

test('the uncertainty is honest: the truth lies inside the 80% range about four times in five', () => {
  let inside = 0; const N = 300; const r = rng(5);
  const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  for (let i = 0; i < N; i++) {
    const truth = [0.4 * normal(), 0.5 + 0.4 * normal(), 0.4 * normal()];   // drawn from the starting belief itself
    const f = fitLogit(games(25, truth, 1000 + i), { mean: [0, 0.5, 0], sd: [0.4, 0.4, 0.4] });
    if (Math.abs(f.mean[1] - truth[1]) <= 1.2816 * f.sd[1]) inside++;
  }
  near(inside / N, 0.8, 0.07, 'share inside');
});

test('few games move the weight a little, more games move it more, and it gets surer each time', () => {
  const prior = { mean: [0, 0], sd: [0.6, 0.4] }; let last = { mean: [0, 0], sd: [9, 9] };
  const all = games(200, [0, 1.2, 0], 3).map((g) => ({ x: g.x.slice(0, 2), y: g.y }));
  for (const n of [5, 25, 200]) { const f = fitLogit(all.slice(0, n), prior); assert.ok(f.sd[1] < last.sd[1]); last = f; }
  assert.ok(last.mean[1] > 0.8);
});

test('one-sided results do not break it (8 wins in 8 games with first lord)', () => {
  const f = fitLogit(Array.from({ length: 8 }, () => ({ x: [1, 1], y: 1 })), { mean: [0, 0.5], sd: [0.6, 0.4] });
  assert.ok(Number.isFinite(f.mean[1]) && f.mean[1] < 1.5); const c = chance(f, [1, 1]);
  assert.ok(c.lo < c.p && c.p < c.hi && c.hi < 1);
});

test('points: finds what a match is worth and how much matches scatter', () => {
  const r = rng(8); const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const rows = Array.from({ length: 400 }, () => { const a = r() < 0.6 ? 1 : 0; const b = r() < 0.4 ? 1 : 0; return { x: [1, a, b], y: 4 + 3 * a - 1 * b + 5 * normal() }; });
  const f = fitLinear(rows, { mean: [6, 0, 0], sd: [3, 2, 2] });
  near(f.mean[1], 3, 0.9); near(f.mean[2], -1, 0.9); near(f.noise, 5, 0.5);
});

test('rates: shrunk to the middle when few, with a range that covers', () => {
  const few = rate(2, 2); assert.ok(few.p < 0.75 && few.lo < 0.6 && few.hi > 0.7);
  const many = rate(120, 200); near(many.p, 0.6, 0.01); assert.ok(many.lo > 0.54 && many.hi < 0.66);
  near(above(many, 0.5), 0.997, 0.01); assert.ok(above(many, 0.7) < 0.01); near(phi(0), 0.5, 1e-7); near(phi(1.2816), 0.9, 1e-4);
  const none = rate(0, 0, { mean: 0.5 }); near(none.p, 0.5, 1e-9); assert.equal(none.raw, null);
  const d = average([12, 14, 10, 12], { mean: 11, sd: 3 }); near(d.v, 11.5, 1e-9); assert.ok(d.lo < 11.5 && d.hi > 11.5);
});

test('CS2 maps: even rounds give even maps, and a small edge per round is a big edge per map', () => {
  near(mapChance(0.5), 0.5, 1e-9); near(mapChance(0.55), 0.70, 0.01); near(mapChance(0.6), 0.855, 0.01); near(mapChance(0.4) + mapChance(0.6), 1, 1e-9);
});

test('football: goals give win, draw and loss that add up', () => {
  const o = goalOdds(1.5, 1.5); near(o.win, o.loss, 1e-6); near(o.win + o.draw + o.loss, 1, 1e-9); near(goalOdds(2.4, 0.7).win, 0.76, 0.01);
});

test('the exam counts right calls and leaves a coin at half', () => {
  assert.deepEqual(grade([]), { n: 0, right: 0, brier: null });
  const g = grade([{ p: 0.9, y: 1 }, { p: 0.2, y: 0 }, { p: 0.7, y: 0 }, { p: 0.5, y: 1 }]); assert.equal(g.right, 2.5); near(g.brier, (0.01 + 0.04 + 0.49 + 0.25) / 4, 1e-9);
  near(logit(sigmoid(0.7)), 0.7, 1e-9);
});
