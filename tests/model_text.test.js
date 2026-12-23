// V1.65 what the models say: every sentence for every title in both languages, from nothing to a full season, without a
// hole, a wrong plural or an English number format in Indonesian.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from '../src/core/model_text.js';
import { gameModel, exam, turning, patterns, sinceLast } from '../src/core/game_model.js';
import { MODEL_TITLES } from '../src/core/model_world.js';
import { mlbbSessions, csSessions, brSessions, footSessions } from './helpers/model_games.js';

const asOf = '2026-12-20';
const season = (t, n) => (t.startsWith('MLBB') ? mlbbSessions({ title: t, sessions: n }) : t.startsWith('CS2') ? csSessions({ title: t, sessions: n }) : t === 'PUBG Mobile' ? brSessions({ sessions: n }) : t === 'eFootball' ? footSessions({ sessions: n }) : {});
function all(t, data, lang) {
  const m = gameModel(t, data, { asOf }); const out = [];
  for (const f of m.factors) { out.push(X.nameOf(f, lang), X.gapText(m, f, lang), X.worthText(m, f, lang), X.gainText(m, f, lang), X.basisText(m, f, lang), X.learnedText(m, f, lang), X.levelText(f, f.champ.v, lang)); if (f.type === 'moment') for (const r of X.withRows(m, f, lang)) out.push(r.label, X.countText(m, r, lang)); }
  out.push(X.turningText(m, turning(m), lang), X.examText(m, exam(t, m.obs), lang), ...patterns(m, { min: 0.5, max: 40 }).map((p) => X.patternText(p, lang)), ...sinceLast(t, data, { asOf, model: m }).moved.map((x) => X.movedText(x, lang)), ...m.ours.slice(-3).flatMap((o) => [X.gameLabel(m, o, lang), X.resultWord(m, o, lang)]));
  return out.filter(Boolean);
}

test('no sentence has a hole, from day one to a full season, in both languages', () => {
  let n = 0;
  for (const t of MODEL_TITLES) for (const size of [0, 1, 3, 24]) for (const lang of ['en', 'id']) for (const s of all(t, size ? season(t, size) : {}, lang)) { n++; assert.ok(!/undefined|null|NaN|Infinity|\[object|\s{2}|\(\)|\s[.,]/.test(s), `${t} ${lang}: "${s}"`); }
  assert.ok(n > 1500, `${n} sentences read`);
});

test('Indonesian numbers use a comma, English ones a point; one win is not "1 wins"', () => {
  for (const t of MODEL_TITLES) {
    for (const s of all(t, season(t, 24), 'id')) assert.ok(!/\d\.\d(?!\d\d)/.test(s.replace(/\d\d\.\d\d/g, '')), `${t}: "${s}"`);
    for (const s of all(t, season(t, 24), 'en')) { assert.ok(!/\d,\d(?!\d\d)/.test(s), `${t}: "${s}"`); assert.ok(!/(?<![\d.])1 (wins|games|maps|matches|rounds)\b/.test(s.replace(/of 1 /g, '')), `${t}: "${s}"`); }
  }
  assert.equal(X.num(2.5, 'id'), '2,5'); assert.equal(X.num(3, 'en'), '3'); assert.equal(X.big(18046, 'id'), '18.046'); assert.equal(X.big(18046, 'en'), '18,046');
});

test('nothing promises a result: the texts speak of what goes with winning', () => {
  for (const t of MODEL_TITLES) for (const s of all(t, season(t, 24), 'en')) assert.ok(!/\b(guarantee|will win|certain|proves)\b/i.test(s), s);
});

test('near the champion on everything but deaths: deaths come first, without a made-up worth', () => {
  const d = mlbbSessions({ sessions: 16, per: 3, seed: 2, get: { lord1: 0.8, gold8: 0.85, tower1: 0.8, turtle1: 0.8 } }); d.games = d.games.map((g) => ({ ...g, players: g.players.map((p) => (p.team === 'ours' ? { ...p, stats: { ...p.stats, deaths: 3 } } : p)) }));
  const m = gameModel('MLBB', d, { asOf }); assert.equal(m.first[0].k, 'deaths'); assert.equal(m.first[0].gain, null); assert.equal(X.gainText(m, m.first[0], 'en'), ''); assert.match(X.worthText(m, m.first[0], 'en'), /sign more than a cause/); assert.match(X.worthText(m, m.first[0], 'id'), /tanda daripada sebab/);
  const far = mlbbSessions({ sessions: 16, per: 3, seed: 2, get: { lord1: 0.2 } }); assert.equal(gameModel('MLBB', far, { asOf }).first[0].k, 'lord1', 'a large gain still comes first');
});
