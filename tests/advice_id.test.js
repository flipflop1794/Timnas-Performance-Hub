// V1.65: the advice the rules write (problem, reason, drill, success) reaches an Indonesian coach in Indonesian.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { tr, addTexts } from '../src/hub/i18n.js'; import { ADVICE, adviceRules } from '../src/hub/i18n_advice.js';
addTexts(ADVICE, adviceRules);
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
// Every sentence with its placeholders filled in: a number where a number belongs is found by trying both.
const texts = (src) => [...src.matchAll(/\b(?:problem|explanation|drill|success): ('((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`)/g)].map((m) => (m[2] ?? m[3]).replace(/\\'/g, "'")).filter((t) => (t.match(/\$\{/g) || []).length <= (t.match(/\}/g) || []).length);   // a sentence with a sentence inside has its own test
test('every drill, reason and success measure of the Dota 2 and PUBG rules exists in Indonesian', () => {
  const all = ['src/dota/training.js', 'src/pubgm/training.js'].flatMap((f) => texts(read(f))); assert.ok(all.length > 50, `${all.length} texts found`);
  const missing = all.filter((t) => !['P1', 'P1, P2', '3'].some((x) => tr(t.replace(/\$\{(?:[^{}]|\{[^{}]*\}|`[^`]*`)*\}/g, x)))); assert.deepEqual(missing, []);
});
test('findings of PUBG matches and the lines under a proposal exist in Indonesian', () => {
  for (const t of ['40 pts over 6 matches (rank 2/16): 4.2 placement + 2.5 elimination per match', 'Placement points 4.1/match vs 6.2 for the top teams', 'Out before zone 3 in 2/6 matches', 'Consistency: 3/6 top-8 finishes, points SD 5.1', 'School: contested in 3/6 drops, out in zone 1 2 times',
    '9 fights: 3 favourable, 2 unfavourable, 1 avoidable, 3 zone-forced', '(observed, n=2)', '2/5 national players in this match: club context, not national-team performance.', '2:51 won 1-2 · 6:26 lost 4-2', '31:08 them, 44:09 us', 'one match · OpenDota patch 60']) assert.ok(tr(t), t);
});
