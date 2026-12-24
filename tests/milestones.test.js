// V1.63 the product roadmap: 20 checks in five groups, the ones that are counted from the records, and the document made from it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROUPS, MILESTONES, FEATURES, STAGES, SIZES, SEA_EVENTS, seaTitles, CHECKED_ON, LIVE_CHECKS, roadmap } from '../src/core/milestones.js';
import { shiftDay } from '../src/core/dates.js';
import { SEASON, nextEvent } from '../src/core/season.js';
import { milestonesDoc, DOC } from '../tools/milestones_doc.mjs';

const at = (R, n) => R.items.find((m) => m.n === n);
const texts = (o) => Object.values(o).filter((v) => v && typeof v === 'object' && 'en' in v);

test('twenty checks, four in each of five groups, in both languages; every feature serves a check', () => {
  assert.deepEqual(MILESTONES.map((m) => m.n), Array.from({ length: 20 }, (_, i) => i + 1));
  for (const g of GROUPS) assert.equal(MILESTONES.filter((m) => m.g === g.id).length, 4, g.id);
  for (const x of [...GROUPS, ...MILESTONES, ...FEATURES, ...SEA_EVENTS, ...Object.values(STAGES).map((s) => ({ s })), ...Object.values(SIZES).map((s) => ({ s }))]) for (const t of texts(x)) assert.ok(t.en.trim() && t.id.trim(), JSON.stringify(t));
  assert.equal(SEA_EVENTS.length, 13); assert.deepEqual([...seaTitles()].sort(), ['MLBB', 'MLBB Women', 'PUBG Mobile', 'eFootball']);
  for (const f of FEATURES) { assert.ok(STAGES[f.when] && SIZES[f.size], f.name.en); assert.ok(f.checks.length && f.checks.every((n) => n >= 1 && n <= 20), f.name.en); }
  // Hosting is a decision and Whoop needs invitations: neither is a feature. Every other check has one.
  assert.deepEqual(MILESTONES.map((m) => m.n).filter((n) => !FEATURES.some((f) => f.checks.includes(n))), [4, 11]);
});

test('with no records nothing that is counted passes, except the calendar', () => {
  const R = roadmap({}, CHECKED_ON);
  assert.deepEqual(R.items.filter((m) => m.live).map((m) => m.n), [1, 5, 6, 7, 12, 13, 15, 19, 20]); assert.deepEqual(LIVE_CHECKS, [1, 2, 5, 6, 7, 9, 12, 13, 15, 19, 20]);
  // The backups are counted for admins only: for the others the check shows what was last written down.
  const nights = (n) => roadmap({ now: new Date('2026-12-23T03:00:00Z'), backups: Array.from({ length: n }, (_, i) => ({ at: new Date(Date.UTC(2026, 11, 22 - i, 19, 20)).toISOString(), restore_seconds: 9 })) }, '2026-12-23').items[1];
  assert.equal(R.items[1].live, false); assert.deepEqual([nights(0).status, nights(13).status, nights(14).status], ['part', 'part', 'done']); assert.match(nights(14).now.en, /^14 nights in a row\. .*23 Dec, in 9 seconds\.$/);
  assert.deepEqual(R.items.filter((m) => m.status === 'done').map((m) => m.n), [1]);
  assert.equal(R.done + R.part + R.none, 20); assert.equal(R.total, 20);
  assert.match(at(R, 5).now.en, /^5 of 13\. Pages ready, waiting for the decision to enter: Honor of Kings men.*Arena of Valor\.$/);
  assert.match(at(R, 7).now.en, /MLBB 0, MLBB Women 0, eFootball 0, PUBG Mobile 0/);
  // Past the last event on the calendar the first check stops passing by itself.
  const end = SEASON.map((e) => e.end || e.start).sort().at(-1);
  assert.equal(at(roadmap({}, shiftDay(end, 1)), 1).status, 'part');
});

test('check 7: four scrim reports a week, four weeks in a row, in every SEA Games title', () => {
  const asOf = '2027-03-31';
  const reports = seaTitles().flatMap((title) => Array.from({ length: 28 }, (_, i) => i).filter((i) => i % 7 < 4).map((i) => ({ id: `${title}-${i}`, title, date: shiftDay(asOf, -i) })));
  assert.equal(at(roadmap({ reports }, asOf), 7).status, 'done');
  const less = reports.filter((r) => r.id !== 'MLBB Women-9');
  assert.equal(at(roadmap({ reports: less }, asOf), 7).status, 'part'); assert.match(at(roadmap({ reports: less }, asOf), 7).now.en, /MLBB 4, MLBB Women 3, eFootball 4/);
  // Titles that are not on the SEA Games programme do not count for or against it.
  assert.equal(at(roadmap({ reports: [...reports, { id: 'd', title: 'Dota 2', date: asOf }] }, asOf), 7).status, 'done');
});

test('check 9: every player marked before ten on every training day; nothing is counted where the morning check is not on yet', () => {
  const asOf = '2027-03-31'; const day = (i) => shiftDay(asOf, -i); const rec = (i, time, done = true) => ({ title: 'MLBB', date: day(i), marks: {}, done: done ? new Date(`${day(i)}T${time}:00+07:00`).toISOString() : '' });
  const reports = [0, 3, 5, 20].map((i) => ({ id: `r${i}`, title: 'MLBB', date: day(i) }));   // the one of 20 days ago is outside the two weeks
  assert.equal(at(roadmap({ reports }, asOf), 9).live, false);
  const late = at(roadmap({ reports, dayStatus: [rec(0, '09:59'), rec(3, '10:00'), rec(5, '08:00', false)] }, asOf), 9); assert.equal(late.status, 'part'); assert.match(late.now.en, /^Every player filled in before 10:00 on 1 of 3 training days/);
  assert.equal(at(roadmap({ reports, dayStatus: [0, 3, 5].map((i) => rec(i, '09:30')) }, asOf), 9).status, 'done'); assert.match(at(roadmap({ dayStatus: [] }, asOf), 9).now.id, /^Tidak ada hari latihan/);
});

test('check 13: practice quality of 70 in each of the last four weeks, not on average', () => {
  const asOf = '2027-03-31';
  const rep = (title, i, progress = 5) => ({ id: `${title}-${i}`, title, date: shiftDay(asOf, -i), createdAt: `${shiftDay(asOf, -i)}T12:00:00.000Z`, progress });
  const good = seaTitles().flatMap((t) => Array.from({ length: 28 }, (_, i) => rep(t, i)));
  assert.equal(at(roadmap({ reports: good }, asOf), 13).status, 'done');
  const oneBadWeek = good.map((r) => (r.title === 'eFootball' && r.date > shiftDay(asOf, -14) && r.date <= shiftDay(asOf, -7) ? { ...r, progress: 1, createdAt: `${shiftDay(r.date, 5)}T12:00:00.000Z` } : r));
  const m = at(roadmap({ reports: oneBadWeek }, asOf), 13); assert.equal(m.status, 'part'); assert.match(m.now.en, /MLBB 4, MLBB Women 4, eFootball 3, PUBG Mobile 4/);
  // Two sessions in a week are too few to judge it by.
  assert.match(at(roadmap({ reports: good.filter((r) => r.title !== 'MLBB' || r.date > shiftDay(asOf, -2)) }, asOf), 13).now.en, /MLBB 0,/);
});

test('check 15: an approved opponent card seven days before every match of the next event', () => {
  const asOf = '2027-01-02'; const e = nextEvent(asOf); assert.equal(e.id, 'fifae-2026');
  const m = (opponent, date) => ({ title: 'eFootball', opponent, date }); const card = (day, status = 'approved') => ({ status, approvedAt: day ? `${day}T03:00:00.000Z` : null });
  assert.match(at(roadmap({}, asOf), 15).now.en, /No match with a known opponent yet for FIFAe Finals 2026/);
  const matches = [m('Japan', '2027-01-15'), m('Malaysia', '2027-01-16')];
  const on = (a, b) => at(roadmap({ matches, cards: { 'eFootball|Japan': a, 'eFootball|Malaysia': b } }, asOf), 15);
  assert.equal(on(card('2027-01-08'), card('2027-01-09')).status, 'done');
  assert.equal(on(card('2027-01-08'), card('2027-01-10')).status, 'part'); assert.match(on(card('2027-01-08'), card('2027-01-10')).now.en, /1 of 2 matches/);
  assert.equal(on(card('2027-01-08'), card('', 'draft')).status, 'part'); assert.equal(on(card('2027-01-08')).status, 'part');
  // A match of another event does not count.
  assert.match(at(roadmap({ matches: [m('Japan', '2026-12-16')] }, asOf), 15).now.en, /No match with a known opponent yet/);
});

test('check 19: the weekly summary, four weeks in a row, published and not only drafted', () => {
  const asOf = '2027-02-28'; const b = (i, status = 'published') => ({ weekEnding: shiftDay(asOf, -7 * i), status });
  assert.equal(at(roadmap({ briefs: [b(0), b(1), b(2), b(3)] }, asOf), 19).status, 'done');
  const m = at(roadmap({ briefs: [b(0), b(1, 'draft'), b(2), b(3)] }, asOf), 19); assert.equal(m.status, 'part'); assert.match(m.now.en, /3 of the last 4 weeks/);
});

test('docs/MILESTONES.md is the module, and holds no number taken from the live records', () => {
  const doc = readFileSync(DOC, 'utf8');
  assert.equal(doc, milestonesDoc(), 'run: node tools/milestones_doc.mjs');
  for (const n of [6, 7, 12, 13, 15, 19, 20]) assert.match(doc.split('\n').find((l) => l.startsWith(`| ${n} |`)), /Counted live on the Roadmap page/);
});
