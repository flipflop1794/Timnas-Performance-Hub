// V1.64 minutes and effort inside the scrim report: what is accepted, how load adds up over a week, the comparison with
// the three weeks before, the downloads and the WhatsApp message, and check 12 of the roadmap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EFFORT, QUICK_MINUTES, sessionLoad, loadBetween, weeklyLoad, loadChange } from '../src/core/load.js';
import { scrimReport, reportsCsv, reportsSheets, reportWhatsApp } from '../src/core/reports.js';
import { scrimDiff } from '../src/core/history.js';
import { HUB_TITLES, roadmap } from '../src/core/milestones.js';
import { shiftDay } from '../src/core/dates.js';

const base = { title: 'MLBB', date: '2026-12-20', by: 'Coach', partner: 'P', won: 2, lost: 1, adjust: 'x' };
const rep = (title, date, minutes, effort, more = {}) => ({ id: `${title}-${date}-${minutes}`, title, date, minutes, effort, createdAt: `${date}T10:00:00.000Z`, ...more });

test('both numbers are optional whole numbers within their scale; an old report without them stays valid', () => {
  const r = scrimReport({ ...base, minutes: '150', effort: '7' }); assert.deepEqual([r.minutes, r.effort, sessionLoad(r)], [150, 7, 1050]);
  const none = scrimReport({ ...base, minutes: '', effort: '' }); assert.equal('minutes' in none, false); assert.equal('effort' in none, false); assert.equal(sessionLoad(none), null);
  assert.equal(sessionLoad(scrimReport({ ...base, minutes: '90' })), null, 'half of it says nothing about load');
  for (const minutes of ['5', '601', '90.5']) assert.throws(() => scrimReport({ ...base, minutes }), /^Error: Length/);
  for (const effort of ['0', '11', '6.5']) assert.throws(() => scrimReport({ ...base, effort }), /^Error: Effort/);
  assert.deepEqual(Object.keys(EFFORT).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); for (const w of Object.values(EFFORT)) assert.ok(w.en && w.id); assert.ok(QUICK_MINUTES.every((m) => m >= 10 && m <= 600));
});

test('a week: load adds up, the effort is weighted by time, a session held without a report counts as not rated', () => {
  const reports = [rep('MLBB', '2026-12-20', 120, 5), rep('MLBB', '2026-12-18', 60, 8), rep('MLBB', '2026-12-17', undefined, undefined, { scrimId: 'S1' }), rep('MLBB', '2026-12-10', 120, 5), rep('CS2', '2026-12-20', 100, 9)];
  const scrims = [{ id: 'S1', title: 'MLBB', date: '2026-12-17', status: 'done' }, { id: 'S2', title: 'MLBB', date: '2026-12-19', status: 'done' }, { id: 'S3', title: 'MLBB', date: '2026-12-20', status: 'planned' }];
  const w = loadBetween('MLBB', { reports, scrims }, '2026-12-14', '2026-12-20'); assert.deepEqual([w.sessions, w.rated, w.minutes, w.load, w.effort], [4, 2, 180, 1080, 6]);
  assert.deepEqual([loadBetween('eFootball', { reports }, '2026-12-14', '2026-12-20').effort, loadBetween('eFootball', { reports }, '2026-12-14', '2026-12-20').sessions], [null, 0]);
});

test('against the three weeks before: only when all four weeks have rated sessions', () => {
  const asOf = '2026-12-20'; const wk = (k, load) => rep('MLBB', shiftDay(asOf, -7 * k), load / 5, 5);
  assert.equal(loadChange(weeklyLoad('MLBB', { reports: [wk(0, 1200), wk(1, 1000), wk(2, 900), wk(3, 1100)] }, asOf)), 20);
  assert.equal(loadChange(weeklyLoad('MLBB', { reports: [wk(0, 1200), wk(1, 1000), wk(3, 1100)] }, asOf)), null); assert.equal(loadChange([]), null);
  const W = weeklyLoad('MLBB', { reports: [wk(0, 1200)] }, asOf); assert.equal(W.length, 8); assert.deepEqual([W.at(-1).from, W.at(-1).to, W[0].to], ['2026-12-14', '2026-12-20', '2026-11-01']);
});

test('downloads, message and edit history carry both numbers', () => {
  const r = scrimReport({ ...base, minutes: 150, effort: 7 }); const old = scrimReport(base);
  const [head, row] = reportsCsv([r]).split('\r\n').map((l) => l.split(',')); assert.equal(row[head.indexOf('minutes')], '150'); assert.equal(row[head.indexOf('effort_1_10')], '7');
  const sh = reportsSheets([r, old], { asOf: '2026-12-20' })[1]; const col = (h) => sh.columns.findIndex((c) => c.header === h);
  assert.deepEqual(sh.rows.map((x) => x[col('Minutes')]).sort(), ['', 150]); assert.equal(sh.columns.length, sh.rows[0].length, 'one cell per column');
  assert.match(reportWhatsApp(r, 'id'), /Durasi dan beratnya: 150 menit, 7\/10/); assert.match(reportWhatsApp(r, 'en'), /Length and effort: 150 min, 7\/10/); assert.doesNotMatch(reportWhatsApp(old, 'en'), /Length and effort/);
  assert.deepEqual(scrimDiff(old, r).map((c) => [c.field, c.before, c.after]), [['Minutes', '', '150'], ['Effort', '', '7']]);
});

test('roadmap check 12: nine sessions out of ten, four weeks in a row, all titles together', () => {
  const asOf = '2027-02-28'; const at = (reports) => roadmap({ reports }, asOf).items.find((m) => m.n === 12);
  const all = [0, 1, 2, 3].flatMap((k) => Array.from({ length: 10 }, (_, i) => ({ ...rep(HUB_TITLES[i % 7], shiftDay(asOf, -7 * k - (i % 7)), 90, 6), id: `${k}-${i}` })));
  assert.equal(at(all).status, 'done'); const one = all.map((r) => (r.id === '2-0' ? { ...r, effort: undefined } : r)); assert.equal(at(one).status, 'done', 'nine of ten is enough');
  const two = one.map((r) => (r.id === '2-1' ? { ...r, minutes: undefined } : r)); assert.equal(at(two).status, 'part'); assert.match(at(two).now.en, /of the last 4: 3\. Last 7 days: 100%/); assert.match(at([]).now.en, /No session in the last 7 days/);
});
