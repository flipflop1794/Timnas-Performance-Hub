// V1.64 what the hub knows about rivals reads in Indonesian (src/core/results_id.js): every line has a version, and the
// scores, places and years in it are the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, FORM, KNOWN } from '../src/core/competitors.js';
import { publicResult, publicEvent, publicSource, hasPublicResult } from '../src/core/results_id.js';
import { niceDay } from '../src/core/dates.js';

const LINES = [...new Set([...EVENTS.map((e) => e.extra), ...FORM.map((e) => e.result), ...KNOWN.map((k) => k.note)].filter(Boolean))];
const numbers = (s) => (s.match(/\d+(?:–\d+)?/g) || []).sort();

test('every result and note has an Indonesian version', () => {
  assert.ok(LINES.length > 100); assert.deepEqual(LINES.filter((x) => !hasPublicResult(x)), []);
  // English words that would show a line that was only half done.
  const half = LINES.map((x) => publicResult(x, 'id').replaceAll('The MongolZ', '')).filter((x) => /\b(the|lost|beat|won|with|behind|after|and|from|into|points?|matches|third|fourth|club of)\b/i.test(x)); assert.deepEqual(half, []);
});

test('the scores, places and years are the same in both languages', () => {
  const wrong = LINES.filter((x) => String(numbers(x)) !== String(numbers(publicResult(x, 'id')))); assert.deepEqual(wrong, []);
  const names = [...new Set([...EVENTS, ...FORM].map((e) => e.event))]; assert.deepEqual(names.filter((x) => String(numbers(x)) !== String(numbers(publicEvent(x, 'id')))), []);
});

test('event names: the name stays, the words around it change', () => {
  for (const [en, id] of [['ENC 2026 MENA & Central Asia qualifier', 'Kualifikasi ENC 2026 MENA & Asia Tengah'], ['IESF Europe Qualifier 2025, group stage', 'Kualifikasi IESF Eropa 2025, fase grup'], ['SEA Games 2023 Cambodia, team', 'SEA Games 2023 Kamboja, tim'], ['Asian Games 2026 qualifier, East & South Asia', 'Kualifikasi Asian Games 2026, Asia Timur & Selatan'],
    ['Asian Games 2026 Aichi-Nagoya (12-nation final)', 'Asian Games 2026 Aichi-Nagoya (final 12 negara)'], ['Esports Nations Cup 2026 national ranking', 'Peringkat negara Esports Nations Cup 2026'], ['WEC25 Kuala Lumpur', 'WEC25 Kuala Lumpur'], ['MPL Cambodia Season 11, grand final', 'MPL Cambodia Season 11, grand final']]) assert.equal(publicEvent(en, 'id'), id);
  assert.equal(publicSource('liputan6.com (one source)', 'id'), 'liputan6.com (satu sumber)'); assert.equal(publicSource('Bernama, 20 Dec 2026', 'id'), 'Bernama, 20 Des 2026');
});

test('English stays English, a line a coach typed stays as typed, a month reads as a month', () => {
  for (const x of LINES) assert.equal(publicResult(x, 'en'), x); assert.equal(publicEvent('SEA Games 2023 Cambodia, team', 'en'), 'SEA Games 2023 Cambodia, team');
  assert.equal(publicResult('Kalah 1-2, draft kita terbaca', 'id'), 'Kalah 1-2, draft kita terbaca'); assert.equal(publicResult('constructor', 'id'), 'constructor'); assert.equal(publicEvent('', 'id'), '');
  assert.deepEqual([niceDay('2025-12', 'id'), niceDay('2026-05', 'en'), niceDay('2026', 'id'), niceDay('2025-13', 'id')], ['Des 2025', 'May 2026', '2026', '2025-13']);
});
