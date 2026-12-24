// What leaves the hub (messages, files, print) says the same as the hub's own pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportSummary, reportsCsv, reportsSheets, scrimReport } from '../src/core/reports.js';
import { scrimLogRows } from '../src/core/scrim_log.js';
import { daySummary, dayText } from '../src/core/analyst.js';
import { supportReport, whatsappText, weekText, summarize, anonymise, calWeek } from '../src/core/support.js';
import { cardMarkdown, cardWhatsApp } from '../src/core/oppcard.js';

const rep = (o) => ({ ...scrimReport({ partner: 'EVOS', focus: 'Early', worked: 'Lane', failed: 'Late', adjust: 'Plan A', progress: '3', by: 'Coach', ...o }, { by: 'Coach' }), createdAt: `${o.date}T10:00:00Z` });

test('an earlier week does not show a report written after it', () => {
  const rs = [rep({ title: 'MLBB', date: '2026-12-18', won: 2, lost: 1, adjust: 'OLD' }), rep({ title: 'MLBB', date: '2026-12-23', won: 0, lost: 2, adjust: 'NEW' })];
  assert.equal(reportSummary(rs, 'MLBB', '2026-12-20').carryOver.adjust, 'OLD');
  assert.equal(reportSummary(rs, 'MLBB', '2026-12-24').carryOver.adjust, 'NEW');
});
test('draws and match wins are in the files', () => {
  const cs = rep({ title: 'CS2', date: '2026-12-20', won: 0, lost: 0, drawn: 1 }); const pm = rep({ title: 'PUBG Mobile', date: '2026-12-20', played: 4, points: 52, avgPlacement: 3, chicken: 2, wins: 2 });
  const sh = reportsSheets([cs, pm], '2026-12-24').find((s) => s.name === 'CS2'); const i = sh.columns.findIndex((c) => c.header === 'Drawn');
  assert.ok(i > 0); assert.equal(sh.rows[0][i]?.v ?? sh.rows[0][i], 1);
  const [h, ...rows] = reportsCsv([pm]).split('\r\n').map((l) => l.split(',')); assert.equal(rows[0][h.indexOf('match_wins')], String(pm.result.wins));
});
test('the Scrim Log keeps one day in the order it was played', () => {
  const reports = [['r9', 'Jam 1'], ['r2', 'Jam 2'], ['r5', 'Jam 3'], ['r1', 'Jam 10']].map(([id, time]) => ({ id, time, title: 'MLBB', date: '2026-12-20', partner: time, createdAt: '2026-12-20T10:00:00Z', result: {} }));
  const games = reports.map((r) => ({ id: `g${r.id}`, title: 'MLBB', date: r.date, reportId: r.id, gameNo: 1, players: [], bans: {}, objectives: {} }));
  const out = scrimLogRows([games[3], games[1], games[0], games[2]], reports).map((r) => r.find((c) => /^Jam /.test(String(c))));
  assert.deepEqual(out, ['Jam 1', 'Jam 2', 'Jam 3', 'Jam 10']);
});
test('messages to the staff are in one language', () => {
  const text = dayText(daySummary(['MLBB'], '2026-12-24', { reports: [rep({ title: 'MLBB', date: '2026-12-24', won: 1, lost: 0 })], scrims: [{ title: 'MLBB', date: '2026-12-24', status: 'planned', partner: 'ONIC' }] }), '2026-12-24', 'id');
  assert.match(text, /Catat hasil sesi hari ini vs ONIC/); assert.match(text, /Mulai besok dari: Plan A/); assert.doesNotMatch(text, /Log the|Start tomorrow/);
  const sr = (athlete) => supportReport({ date: '2026-12-22', discipline: 'physio', by: 'Contoh', rows: [{ athlete, title: 'MLBB', did: 'x' }], general: {}, asOf: '2026-12-24' });
  assert.match(whatsappText(sr('Contoh A'), 'id'), /Fisio \/ massage[\s\S]*User hari ini: 1 atlet: MLBB 1/);
  const w = calWeek('2026-12-24'); const twice = summarize(anonymise([sr('Contoh A'), sr('Contoh A')], w.from, w.to));
  assert.match(weekText(twice, twice, w, 'id'), /2 laporan, 2 kunjungan/); assert.match(weekText(twice, twice, w, 'en'), /2 athlete visits/);
});
test('the opponent card file has the draft book and plan; the message names the country as the reader knows it', () => {
  const a = { title: 'MLBB', nation: 'Philippines', roster: [], banCandidates: [], observed: [], hypotheses: [], vods: [], gaps: [], tier: 'A' };
  const md = cardMarkdown(a, null, { draftText: '- Ban Ling (3 of 4)', book: { version: 2, status: 'draft', by: 'Coach', lines: [['Bans', 'Fanny'], ['Red', '']] } });
  assert.match(md, /## Draft book \(v2, draft by Coach\)\n- Bans: Fanny\n\n## Draft plan\n- Ban Ling/);
  const plan = { keys: ['x'], ourAnswer: 'y', status: 'draft', by: 'c', focus: {} };
  assert.match(cardWhatsApp(a, plan, { lang: 'id' }), /Indonesia vs Filipina/); assert.match(cardWhatsApp(a, plan, { lang: 'en' }), /Indonesia vs Philippines/);
});
