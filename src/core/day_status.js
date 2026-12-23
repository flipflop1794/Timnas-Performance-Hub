// V1.65 who can train today: one state per player, set in the morning, seen by the coaches. Three states and nothing else.
// There is no field for a reason, here or in the database (supabase/migrations/20261224010000_day_status.sql checks it):
// whoever needs the reason asks the support staff. Nobody is ranked and nothing is worked out from it about health.
import { shiftDay, dayAt, clockAt } from './dates.js';

const L = (en, id) => ({ en, id });
export const STATES = ['can', 'limited', 'out'];
export const WORD = { can: L('Can train', 'Bisa latihan'), limited: L('Limited', 'Terbatas'), out: L('Out', 'Absen') };
export const BY_HOUR = 10;     // before ten in the morning, WIB: early enough to change the plan of the day (check 9)
export const LOOK_BACK = 14;   // days a check covers
const need = (c, m) => { if (!c) throw new Error(m); };
export const dayId = (title, day) => `DS-${String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${day}`;

// One record per team and day. Saving again corrects it; `done` keeps the first moment on which nobody was missing.
export function dayRecord(prev, { title, day, marks, squad = [], by, now = new Date() }) {
  need(title, 'Pick a title.'); need(/^\d{4}-\d{2}-\d{2}$/.test(day || ''), 'Date is required (YYYY-MM-DD).'); need(String(by || '').trim(), 'Who entered it is required.');
  const clean = {}; for (const p of squad) { const m = marks?.[p]; if (!m) continue; need(STATES.includes(m), 'Pick one of the three: can train, limited or out.'); clean[p] = m; }
  need(Object.keys(clean).length, 'Mark at least one player.'); const at = now.toISOString(); const all = squad.length > 0 && squad.every((p) => clean[p]);
  return { id: dayId(title, day), title, date: day, marks: clean, by: String(by).trim(), at, done: prev?.done || (all ? at : ''), origin: 'operational' };
}
export const recordOf = (recs, title, day) => (recs || []).find((r) => r.title === title && r.date === day) || null;

// What the form starts with: today's record; before that everybody "can train", except who was limited or out on the last
// day that was filled in (three days back at most), so that one tap is enough on most mornings.
export function startMarks(recs, title, squad, day) {
  const now = recordOf(recs, title, day); if (now) return Object.fromEntries(squad.map((p) => [p, now.marks[p] || '']));
  const last = (recs || []).filter((r) => r.title === title && r.date < day && r.date >= shiftDay(day, -3)).sort((a, b) => b.date.localeCompare(a.date))[0];
  return Object.fromEntries(squad.map((p) => [p, ['limited', 'out'].includes(last?.marks[p]) ? last.marks[p] : 'can']));
}
// → { rec, rows: [{ player, state|'' , since }], can, limited, out, open, total }. since: the first day of the same state in a row.
export function dayBoard(recs, title, squad, day) {
  const rec = recordOf(recs, title, day); const mine = (recs || []).filter((r) => r.title === title && r.date <= day).sort((a, b) => b.date.localeCompare(a.date));
  const rows = squad.map((player) => { const state = rec?.marks[player] || ''; let since = ''; if (state && state !== 'can') for (const r of mine) { if (r.marks[player] !== state) break; since = r.date; } return { player, state, since }; });
  const n = (k) => rows.filter((r) => r.state === k).length; return { rec, rows, can: n('can'), limited: n('limited'), out: n('out'), open: n(''), total: rows.length };
}
// The last days of one player, oldest first: [{ date, state|'' }].
export const playerDays = (recs, title, player, asOf, days = LOOK_BACK) => Array.from({ length: days }, (_, i) => shiftDay(asOf, i - days + 1)).map((date) => ({ date, state: recordOf(recs, title, date)?.marks[player] || '' }));

export const onTime = (rec) => !!rec?.done && dayAt(rec.done) === rec.date && clockAt(rec.done) < `${BY_HOUR}:00`;
// Check 9: of the training days in the period, on how many was every player marked before ten?
// training: the days on which the team trained (a report or a planned session).
export function onTimeDays(recs, title, training, asOf, days = LOOK_BACK) {
  const from = shiftDay(asOf, -days + 1); const ds = [...new Set(training)].filter((d) => d >= from && d <= asOf); return { days: ds.length, ok: ds.filter((d) => onTime(recordOf(recs, title, d))).length };
}
