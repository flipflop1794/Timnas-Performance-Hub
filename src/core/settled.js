// V1.65: a report, its games and its daily session say the same thing, whichever of them was corrected.
// The stored records stay as they were written (the history needs them); what the pages show is worked out here:
//  - a game whose result was fixed after the report was last saved moves the report's score with it;
//  - a report whose date or partner was edited takes its games and its daily session along.
// Running it again on its own output changes nothing.
import { resultText } from './reports.js';
import { versionsOf } from './capture.js';
import { dailyFromReport } from './daily_sessions.js';

const STEP = { win: 'won', loss: 'lost' };
export function settle({ reports = [], games = [], scrims = [] }) {
  const versions = new Map(); for (const v of versionsOf(games).values()) if (v.length > 1) (versions.get(v[0].reportId) || versions.set(v[0].reportId, []).get(v[0].reportId)).push(v);
  const outReports = reports.map((r) => {
    // What the saved score already knows: the corrections that were there when its form was opened (`fixesTo`).
    const known = String(r.fixesTo ?? r.editedAt ?? ''); const was = r._was || r.result;
    const mine = (versions.get(r.id) || []).map((v) => ({ from: STEP[(v.filter((g) => String(g.createdAt) <= known).at(-1) || v[0]).result], to: STEP[v.at(-1).result] })).filter((f) => f.from && f.to && f.from !== f.to);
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
