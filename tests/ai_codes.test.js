// Every number the AI writes must stand in its material. A record's code ends in random characters: its digits prove nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedNumbers, checkLine } from '../src/core/ai_check.js';
import { numbersIn, numbersOk, grounded } from '../src/core/ai_feedback.js';
import { checkFindings } from '../src/core/patterns.js';
import { checkReply } from '../src/core/brainstorm.js';

const code = 'RP-20261224-90ab'; const material = { REPORTS: [{ id: code, date: '2026-12-24', won: 4, lost: 2 }] };
test('an invented number cannot borrow the digits of a record code', () => {
  assert.equal(checkLine('Won 90% of games', allowedNumbers(material)).ok, false);
  assert.equal(numbersOk('Won 90% of games', numbersIn(material)), false);
  assert.equal(grounded([{ text: 'Won 90%', sources: [code] }], { allowed: numbersIn(material), ids: new Set([code]) }).kept.length, 0);
  assert.deepEqual(checkReply({ reply: 'You won 90% of games.' }, material).unverified, ['90']);
  const facts = [{ id: 'all', label: 'All games', n: 6, won: 4, lost: 2, winRate: 67 }];
  const f = (claim) => checkFindings({ findings: [{ fact_ids: ['all'], kind: 'problem', claim, why_it_matters: '' }] }, facts, { reportIds: [code] });
  assert.match(f('Won 90% of games.').dropped[0].why, /90/); assert.equal(f(`Won 4 of 6 games, see ${code}.`).kept.length, 1);
});
test('a true number stays, also beside a code, and so does a date', () => {
  const line = `Won 4-2 on 2026-12-24 (${code}), PF-mj3k9x2a-7b1c, SC-0f8fad5b-d9cb-469f-a165-70867728950e`;
  assert.equal(checkLine(line, allowedNumbers(material)).ok, true); assert.equal(numbersOk(line, numbersIn(material)), true); assert.deepEqual(checkReply({ reply: line }, material).unverified, []);
  assert.equal(checkLine('CS2 won 13-7', allowedNumbers(material)).ok, false, 'a score is not a code');
});
