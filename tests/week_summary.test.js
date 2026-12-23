// V1.64 the weekly summary for leadership: which week, the figures of that week, ready sentences, the record and the message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, attentionIdeas, briefOf, currentWeek, nextIdeas, resultText, summaryDue, summaryRecord, summaryText, weekFigures, weekList } from '../src/core/week_summary.js';

const rep = (id, title, date, result = { mode: 'wl', won: 2, lost: 1, drawn: 0 }) => ({ id, title, date, by: 'C', partner: 'P', result, focus: 'f', progress: 4, worked: 'w', failed: 'f', adjust: 'a', notes: [], createdAt: `${date}T10:00:00.000Z` });
const PTS = { mode: 'points', points: 30, played: 5 };
const T = ['MLBB', 'PUBG Mobile', 'CS2'];

test('until Thursday one writes about the week that ended, from Friday about the one that is ending', () => {
  assert.deepEqual(['2026-12-21', '2026-12-24', '2026-12-25', '2026-12-27', '2026-12-28'].map(currentWeek), ['2026-12-20', '2026-12-20', '2026-12-27', '2026-12-27', '2026-12-27']);
  assert.deepEqual(weekList('2026-12-23', 3), ['2026-12-27', '2026-12-20', '2026-12-13']);
});

test('the figures are those of Monday to Sunday, not of the days after it', () => {
  const reports = [rep('A', 'MLBB', '2026-12-13'), rep('B', 'MLBB', '2026-12-14'), rep('C', 'MLBB', '2026-12-20', { mode: 'wl', won: 0, lost: 2, drawn: 1 }), rep('D', 'MLBB', '2026-12-21'), rep('E', 'PUBG Mobile', '2026-12-18', PTS)];
  const [m, p, c] = weekFigures({ titles: T, reports, matches: [{ title: 'MLBB', opponent: 'Malaysia', date: '2026-12-19' }, { title: 'MLBB', opponent: 'Thailand', date: '2027-01-05' }] }, '2026-12-20', '2026-12-23');
  assert.deepEqual([m.sessions, resultText(m, 'id'), m.last.join('')], [2, '2-3-1', 'wwl']); assert.deepEqual(m.next, { date: '2027-01-05', opponent: 'Thailand' });
  assert.deepEqual([resultText(p, 'id'), resultText(p, 'en'), p.last], ['30 poin, 5 match', '30 pts, 5 matches', [6]]); assert.deepEqual([c.sessions, resultText(c), c.last.length], [0, '', 0]);
});

test('ready sentences: what is missing, what fell, what comes; short enough for the page, in both languages', () => {
  const state = { titles: T, reports: [], scrims: [{ title: 'MLBB', status: 'planned', date: '2026-12-22' }, { title: 'MLBB', status: 'planned', date: '2026-12-24' }], matches: [{ title: 'MLBB', opponent: 'Malaysia', date: '2027-01-02' }], on: { reviews: true }, rosters: { MLBB: ['A'] } };
  const figs = [{ title: 'MLBB', sessions: 3, q: 48, change: -12 }, { title: 'PUBG Mobile', sessions: 0 }, { title: 'CS2', sessions: 0 }]; const a = attentionIdeas(state, figs, '2026-12-23'); const id = a.map((x) => x.id);
  assert.equal(id[0], 'Belum ada sesi yang dilaporkan minggu ini: PUBG Mobile dan CS2.'); assert.equal(id[1], 'MLBB: kualitas latihan turun ke 48 (-12).'); assert.ok(id.some((x) => /^MLBB: kartu lawan Malaysia \(2 Jan 2027\)/.test(x))); assert.ok(id.some((x) => /^Evaluasi IESF WEC 2026/.test(x)));
  const n = nextIdeas(state, '2026-12-20', '2026-12-23').map((x) => x.en); assert.ok(n.includes('2 sessions planned: MLBB.')); assert.ok(n.some((x) => /^MLBB vs Malaysia/.test(x))); assert.ok(!n.some((x) => /WEC 2026/.test(x)), 'an event that ended this Sunday is over');
  for (const x of [...a, ...nextIdeas(state, '2026-12-20', '2026-12-23')]) { if (!/ vs /.test(x.en)) assert.notEqual(x.en, x.id); assert.ok(x.en.length <= LIMIT.item && x.id.length <= LIMIT.item); }
});

test('the record: one sentence is enough, every line fits the page, the figures are kept with it', () => {
  const figures = [{ title: 'MLBB', mode: 'wl', sessions: 2, won: 4, lost: 1, drawn: 0 }, { title: 'CS2', sessions: 0, mode: 'wl' }]; const base = { weekEnding: '2026-12-20', by: 'HC', figures };
  assert.throws(() => summaryRecord(null, { ...base, headline: '  ' }), /one sentence about the week first/); assert.throws(() => summaryRecord(null, { ...base, headline: 'x'.repeat(LIMIT.headline + 1) }), /Too long for one page/);
  const r = summaryRecord(null, { ...base, headline: ' Minggu  yang baik. ', lines: { MLBB: 'Stabil.', CS2: ' ' }, attention: ['', 'Satu', ''], nextWeek: ['a', 'b', 'c', 'd'] });
  assert.deepEqual([r.id, r.status, r.headline.text, r.titles.length, r.attention.length, r.nextWeek.length, r.figures.length], ['BR-2026-12-20', 'published', 'Minggu yang baik.', 1, 1, 3, 2]);
  const again = summaryRecord({ ...r, by: 'Dulu' }, { ...base, headline: 'Baru.', by: 'HC2' }); assert.deepEqual([again.by, again.publishedBy], ['Dulu', 'HC2']);
  const text = summaryText(r, figures, { lang: 'id', asOf: '2026-12-23' }); assert.equal(text, '*Ringkasan mingguan, 14–20 Des*\nMinggu yang baik.\n\n• *MLBB*: 2 sesi, 4-1. Stabil.\n• *CS2*: belum ada sesi\n\n*Perlu perhatian*\n• Satu\n\n*Minggu depan*\n• a\n• b\n• c');
});

test('the page of a week is found by any day of it; it is asked for only when there was a session', () => {
  const old = { status: 'published', weekEnding: '2026-12-16', publishedAt: '2026-12-16T01:00:00Z' }; assert.equal(briefOf([old], '2026-12-20'), old); assert.equal(briefOf([old], '2026-12-27'), null); assert.equal(briefOf([{ ...old, status: 'draft' }], '2026-12-20'), null);
  const reports = [rep('A', 'MLBB', '2026-12-18'), rep('B', 'MLBB', '2026-12-23')];
  assert.equal(summaryDue([], [], '2026-12-21'), null); assert.equal(summaryDue([old], reports, '2026-12-21'), null);
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-25', '2026-12-27'].map((d) => summaryDue([], reports, d)?.level), ['today', 'now', 'week', 'today']);
});
