// V1.65 what the models say on other pages: short lines for the opponent card, the brief before a match, the weekly
// reminder and the material of the AI. Counted numbers only, in both languages, and nothing when there is nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { modelLines, rivalLines } from '../src/core/model_text.js';
import { gameModel, turning, patterns } from '../src/core/game_model.js';
import { opponents, habitsOf, meeting, rivalGame } from '../src/core/habits.js';
import { MODEL_TITLES } from '../src/core/model_world.js';
import { autoCard, cardMarkdown } from '../src/core/oppcard.js';
import { opponentBrief, prematchMaterial } from '../src/core/scouting.js';
import { prepMaterial, summaryMaterial } from '../src/core/coach_ai.js';
import { weekStatus, weekMessage } from '../src/core/week_check.js';
import { mlbbSessions, csSessions, brSessions, footSessions } from './helpers/model_games.js';

const asOf = '2026-12-20'; const now = new Date('2026-12-20T05:00:00Z');
const season = (t, n) => (t.startsWith('MLBB') ? mlbbSessions({ title: t, sessions: n, get: { lord1: 0.2 } }) : t.startsWith('CS2') ? csSessions({ title: t, sessions: n }) : t === 'PUBG Mobile' ? brSessions({ sessions: n }) : t === 'eFootball' ? footSessions({ sessions: n }) : {});
const hole = /undefined|null|NaN|Infinity|\[object|\s{2}|\(\)|\s[.,]|\.\./;

test('our team in a few lines: the gaps with their counts, what is already good, and no promise', () => {
  assert.deepEqual(modelLines(gameModel('MLBB', {}, { asOf })), [], 'nothing before the first game');
  for (const t of MODEL_TITLES) for (const n of [2, 24]) for (const lang of ['en', 'id']) {
    const data = season(t, n); const m = gameModel(t, data, { asOf }); if (!m.own.games) continue; const xs = modelLines(m, { patterns: patterns(m, { min: 0.8, max: 5 }), turning: turning(m), block: 'x' }, lang);
    assert.ok(xs.length >= 2 && xs.length <= 12, `${t} ${n}: ${xs.length} lines`); for (const x of xs) { assert.ok(!hole.test(x), `${t} ${lang}: "${x}"`); assert.ok(x.length <= 260, `${t}: ${x.length} characters`); assert.ok(!/worth|more wins|chance|peluang menang|bernilai/i.test(x), `no forecast for the AI: "${x}"`); }
  }
  const m = gameModel('MLBB', season('MLBB', 12), { asOf }); const xs = modelLines(m, {}, 'id'); assert.match(xs[1], /^Jarak 1, lord pertama\. Tim kita: \d+% \(\d+ dari \d+ game\)\. Tim juara: 56%\.$/);
});

const seen = (n) => Array.from({ length: n }, (_, i) => ({ ...rivalGame({ title: 'MLBB', nation: 'Malaysia', vs: 'Myanmar', date: `2026-12-0${i + 1}`, res: i % 3 ? 'win' : 'loss', first: 'FP', moments: { lord1: 'us', turtle1: i % 2 ? 'us' : 'them' }, picks: 'Fanny, Khufra', bans: 'Ling', by: 'Coach Sample' }, now), id: `RG-${i}` }));
function facts(n, lang) { const notes = seen(n); const list = opponents('MLBB', { notes }); const them = list.find((t) => t.name === 'Malaysia'); const h = habitsOf('MLBB', them); return { n: them.n, last: them.last, lines: rivalLines('MLBB', { h, meet: meeting(gameModel('MLBB', { notes }, { asOf }), h) }, lang) }; }

test('an opponent in a few lines, and where those lines appear', () => {
  const id = facts(6, 'id'); const en = facts(6, 'en'); assert.match(id.lines[0], /^Lord pertama: biasanya milik mereka, 6 dari 6 match\.$/); assert.ok(id.lines.some((x) => /^Paling sering mereka pick: Fanny \(6 dari 6\), Khufra \(6 dari 6\)\.$/.test(x))); for (const x of [...id.lines, ...en.lines]) assert.ok(!hole.test(x), x);
  const base = autoCard({ title: 'MLBB', nation: 'Malaysia', per: null, team: null, data: {}, asOf });
  const md = cardMarkdown({ ...base, habits: en }, null); assert.match(md, /## What they do \(6 matches seen\)\n- First lord: usually theirs, 6 of 6 matches\./); assert.doesNotMatch(cardMarkdown(base, null), /What they do/);
  const B = opponentBrief({ title: 'MLBB', nation: 'Malaysia', card: { gaps: [], habits: en }, live: [], days: [] }); const k = B.known.find((x) => /First lord/.test(x.text)); assert.equal(k.src, 'AI model, 6 matches seen');
  const pre = JSON.stringify(prematchMaterial({ brief: B, ours: ['A'] })); assert.match(pre, /First lord: usually theirs/);
  const prep = prepMaterial({ match: { id: 'x', title: 'MLBB', opponent: 'Malaysia', date: '2026-12-22' }, card: { habits: en }, asOf }); const cm = prep.CARD.filter((x) => x.id.startsWith('CM')); assert.equal(cm.length, en.lines.length); assert.match(cm[0].text, /^Counted over 6 of their matches: First lord/); assert.equal(new Set(prep.CARD.map((x) => x.id)).size, prep.CARD.length);
});

test('the weekly reminder and the weekly summary carry the focus only when there is one', () => {
  const w = weekStatus('MLBB', { reports: [] }, asOf); const say = (focus) => weekMessage(w, { lang: 'id', asOf, focus }); assert.match(say('Fokus latihan: lord pertama (kita 53%, juara 56%)'), /\n🎯 Fokus latihan: lord pertama \(kita 53%, juara 56%\)/); assert.doesNotMatch(say(''), /🎯/);
  const state = { titles: ['MLBB', 'CS2'], reports: [], wtags: [], tags: [], scrims: [], cycle: [], matches: [], wecMatches: [], cards: {}, focus: { MLBB: 'Fokus latihan: lord pertama', CS2: '' } }; const m = summaryMaterial(state, asOf, null); const row = (t) => JSON.stringify(m).includes(`"practice_focus":"${t}"`); assert.ok(row('Fokus latihan: lord pertama')); assert.equal(JSON.stringify(m).split('practice_focus').length - 1, 1);
});
