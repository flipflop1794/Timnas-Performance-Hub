// V1.65: a report, its games and its daily session say the same thing, whichever of them was corrected.
// The stored records stay as they were written (the history needs them); what the pages show is worked out here:
//  - a game whose result was fixed after the report was last saved moves the report's score with it;
//  - a report whose date or partner was edited takes its games and its daily session along.
// Running it again on its own output changes nothing.
import { resultText } from './reports.js';
import { dailyFromReport } from './daily_sessions.js';

const STEP = { win: 'won', loss: 'lost' };
export function settle({ reports = [], games = [], scrims = [] }) {
  const byId = new Map(games.map((g) => [g.id, g])); const fixes = new Map();
  for (const g of games) { const old = g.supersedes && byId.get(g.supersedes); if (old && old.result !== g.result && STEP[old.result] && STEP[g.result]) (fixes.get(g.reportId) || fixes.set(g.reportId, []).get(g.reportId)).push({ at: String(g.createdAt), from: STEP[old.result], to: STEP[g.result] }); }
  const outReports = reports.map((r) => {
    const mine = (fixes.get(r.id) || []).filter((f) => f.at > String(r.editedAt || '')); const was = r._was || r.result;
    if (!mine.length) { if (!r._was) return r; const { _was, ...rest } = r; return { ...rest, result: r.editedAt ? r.result : _was }; }
    if (was?.mode !== 'wl') return r;
    const now = { ...was }; for (const f of mine) { now[f.from] = Math.max(0, (now[f.from] || 0) - 1); now[f.to] = (now[f.to] || 0) + 1; }
    return { ...r, result: now, _was: was };
  });
  const rep = new Map(outReports.map((r) => [r.id, r])); const bySession = new Map(outReports.filter((r) => r.scrimId).map((r) => [r.scrimId, r]));
  return {
    reports: outReports,
    games: games.map((g) => { const r = rep.get(g.reportId); return r?.editedAt && (r.date !== g.date || r.partner !== g.partner) ? { ...g, date: r.date, partner: r.partner } : g; }),
    scrims: scrims.map((s) => {
      const r = bySession.get(s.id); if (!r || s.status !== 'done' || !(r.editedAt || r._was)) return s;
      const line = resultText(r.result); const own = s.dailyReport?.fromReport === r.id; const daily = own ? dailyFromReport(r, line) : null;
      return { ...s, ...(own || s.kind === 'scrim' ? { date: r.date, partner: r.partner } : {}), ...(s.result ? { result: { ...s.result, score: daily && s.result.score === s.dailyReport.outcome ? daily.outcome : line } } : {}), ...(own ? { dailyReport: { ...s.dailyReport, ...daily } } : {}) };
    }),
  };
}
