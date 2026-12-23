// V1.65 The mathematics behind the seven game models (src/core/game_model.js): Bayesian regression, small enough to learn
// again on a phone every time a report is saved.
// Every weight starts where the world's data puts it (a mean, and how sure we are of it: sd) and moves as our own games
// come in. With no games of our own the answer is the starting one; with many, ours decide. Nothing here draws a
// conclusion: each result carries its uncertainty and the number of games behind it.

export const sigmoid = (z) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));
export const logit = (p) => { const q = Math.max(1e-6, Math.min(1 - 1e-6, p)); return Math.log(q / (1 - q)); };
export const Z80 = 1.2816;   // 80% interval: four times out of five the truth lies inside
export const Z95 = 1.96;
// Standard normal distribution function (Abramowitz and Stegun 26.2.17, error below 1e-7).
export function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

// ---- linear algebra for small symmetric positive definite matrices
function cholesky(A) {
  const n = A.length; const L = A.map(() => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
  }
  return L;
}
function solveWith(L, b) {
  const n = L.length; const y = new Array(n); const x = new Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
  return x;
}
const inverse = (L) => { const cols = L.map((_, j) => solveWith(L, L.map((__, i) => (i === j ? 1 : 0)))); return L.map((_, i) => cols.map((c) => c[i])); };
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Win or loss as the outcome. rows: [{ x: number[], y: 0..1 (a draw is 0.5), w: weight }]; prior: { mean: [], sd: [] }.
export function fitLogit(rows, prior) {
  const d = prior.mean.length; const prec = prior.sd.map((s) => 1 / (s * s)); let b = prior.mean.slice();
  const score = (v) => {
    let s = 0; for (let j = 0; j < d; j++) s -= prec[j] * (v[j] - prior.mean[j]) ** 2 / 2;
    for (const r of rows) { const z = dot(r.x, v); s += (r.w ?? 1) * (r.y * z - (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)))); }
    return s;
  };
  let now = score(b); let H;
  for (let it = 0; it < 40; it++) {
    const g = b.map((v, j) => -prec[j] * (v - prior.mean[j])); H = prec.map((p, i) => prec.map((_, j) => (i === j ? p : 0)));
    for (const r of rows) {
      const p = sigmoid(dot(r.x, b)); const w = r.w ?? 1; const v = w * p * (1 - p);
      for (let i = 0; i < d; i++) if (r.x[i]) { g[i] += w * (r.y - p) * r.x[i]; for (let j = 0; j <= i; j++) if (r.x[j]) { const h = v * r.x[i] * r.x[j]; H[i][j] += h; if (i !== j) H[j][i] += h; } }
    }
    const step = solveWith(cholesky(H), g); let t = 1; let next = b.map((v, j) => v + step[j]); let s = score(next);
    while (s < now - 1e-10 && t > 1e-3) { t /= 2; next = b.map((v, j) => v + t * step[j]); s = score(next); }
    b = next; now = s;
    if (Math.max(...step.map(Math.abs)) * t < 1e-7) break;
  }
  const cov = inverse(cholesky(H));
  return { mean: b, cov, sd: cov.map((r, i) => Math.sqrt(r[i])), n: rows.length };
}
export function spread(fit, x) { let v = 0; for (let i = 0; i < x.length; i++) for (let j = 0; j < x.length; j++) v += x[i] * fit.cov[i][j] * x[j]; return Math.sqrt(Math.max(0, v)); }
// The chance the model gives, averaged over its own uncertainty (an unsure model stays closer to 50%), with an 80% range.
export function chance(fit, x, z = Z80) {
  const m = dot(x, fit.mean); const s = spread(fit, x);
  return { p: sigmoid(m / Math.sqrt(1 + Math.PI * s * s / 8)), lo: sigmoid(m - z * s), hi: sigmoid(m + z * s) };
}

// Points as the outcome (PUBG Mobile). noise: how far one match usually lies from the average, learned as we go from
// `noise` (worth `trust` matches).
export function fitLinear(rows, prior, { noise = 6, trust = 10 } = {}) {
  const d = prior.mean.length; const prec = prior.sd.map((s) => 1 / (s * s)); let s2 = noise * noise; let b = prior.mean.slice(); let cov;
  for (let it = 0; it < 6; it++) {
    const A = prec.map((p, i) => prec.map((_, j) => (i === j ? p : 0))); const g = prec.map((p, j) => p * prior.mean[j]);
    for (const r of rows) { const w = (r.w ?? 1) / s2; for (let i = 0; i < d; i++) { g[i] += w * r.x[i] * r.y; for (let j = 0; j < d; j++) A[i][j] += w * r.x[i] * r.x[j]; } }
    const L = cholesky(A); b = solveWith(L, g); cov = inverse(L);
    let rss = 0; let n = 0; for (const r of rows) { rss += (r.w ?? 1) * (r.y - dot(r.x, b)) ** 2; n += r.w ?? 1; }
    const next = (trust * noise * noise + rss) / (trust + n); if (Math.abs(next - s2) < 1e-6) break; s2 = next;
  }
  return { mean: b, cov, sd: cov.map((r, i) => Math.sqrt(r[i])), noise: Math.sqrt(s2), n: rows.length };
}

// ---- how often we get something: k times in n games, starting from `mean` as if `strength` games had been seen
function digamma(x0) { let x = x0; let r = 0; while (x < 6) { r -= 1 / x; x += 1; } const f = 1 / (x * x); return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f / 252)); }
function trigamma(x0) { let x = x0; let r = 0; while (x < 6) { r += 1 / (x * x); x += 1; } const f = 1 / (x * x); return r + 1 / x + f / 2 + (f / x) * (1 / 6 - f * (1 / 30 - f / 42)); }
export function rate(k, n, { mean = 0.5, strength = 4, z = Z80 } = {}) {
  const a = Math.max(0.2, k + mean * strength); const b = Math.max(0.2, n - k + (1 - mean) * strength);
  const m = digamma(a) - digamma(b); const s = Math.sqrt(trigamma(a) + trigamma(b));
  return { k, n, raw: n ? k / n : null, p: a / (a + b), lo: sigmoid(m - z * s), hi: sigmoid(m + z * s), m, s };
}
// How sure we are that the true rate is above `level` (0 to 1).
export const above = (r, level) => 1 - phi((logit(level) - r.m) / r.s);
// An average per game (deaths, goals): starts from `mean` as if `strength` games had been seen.
export function average(xs, { mean, sd, strength = 4, z = Z80 }) {
  const n = xs.length; const sum = xs.reduce((a, b) => a + b, 0); const m = (sum + mean * strength) / (n + strength);
  const s2 = (strength * sd * sd + xs.reduce((a, x) => a + (x - m) ** 2, 0)) / (n + strength); const s = Math.sqrt(s2 / (n + strength));
  return { n, raw: n ? sum / n : null, v: m, lo: m - z * s, hi: m + z * s, s };
}

// ---- the two games whose rules give the answer exactly
// CS2: the chance to win a map to `target` when each round is won with chance p (12-12 goes to overtime: first to lead by two).
export function mapChance(p, target = 13) {
  const q = 1 - p; const f = Array.from({ length: target + 1 }, () => new Array(target + 1).fill(0));
  for (let a = 0; a <= target; a++) f[target][a] = 1;
  for (let a = target - 1; a >= 0; a--) for (let b = target - 1; b >= 0; b--) f[a][b] = a === target - 1 && b === target - 1 ? (p * p) / (p * p + q * q) : p * f[a + 1][b] + q * f[a][b + 1];
  return f[0][0];
}
// Football: win, draw and loss when we score `a` and concede `b` goals a match on average (Poisson).
export function goalOdds(a, b, max = 14) {
  const pois = (l) => { const out = [Math.exp(-l)]; for (let k = 1; k <= max; k++) out.push(out[k - 1] * l / k); return out; };
  const A = pois(a); const B = pois(b); let win = 0; let draw = 0;
  for (let i = 0; i <= max; i++) for (let j = 0; j <= max; j++) { const v = A[i] * B[j]; if (i > j) win += v; else if (i === j) draw += v; }
  return { win, draw, loss: Math.max(0, 1 - win - draw) };
}

// ---- the exam: every game is called before the model learns from it
// calls: [{ p, y }] with y 1 (won) or 0 (lost); draws are left out by the caller. Lower brier is better; a coin has 0.25.
export function grade(calls) {
  const n = calls.length; if (!n) return { n: 0, right: 0, brier: null };
  let right = 0; let brier = 0;
  for (const c of calls) { right += Math.abs(c.p - 0.5) < 1e-9 ? 0.5 : (c.p > 0.5) === (c.y === 1) ? 1 : 0; brier += (c.p - c.y) ** 2; }
  return { n, right, brier: brier / n };
}
