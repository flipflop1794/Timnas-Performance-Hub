// V1.64 training load from the scrim report: how long a session was and how hard it was for the team, 1 to 10, as the
// coach saw it. Minutes × effort is the session-RPE method football and basketball staffs use, here for the team as a
// whole: no athlete is rated, and nobody's health is in it. The athletes' own ratings stay in Coach Donny's module.
import { shiftDay } from './dates.js';

export const MIN_MINUTES = 10;
export const MAX_MINUTES = 600;
export const QUICK_MINUTES = [60, 90, 120, 150, 180];
const L = (en, id) => ({ en, id });
// The words of the ten-point scale. 6 and 8 have no word of their own on the published scale.
export const EFFORT = { 1: L('very easy', 'sangat ringan'), 2: L('easy', 'ringan'), 3: L('moderate', 'sedang'), 4: L('somewhat hard', 'agak berat'), 5: L('hard', 'berat'), 6: L('between hard and very hard', 'antara berat dan sangat berat'), 7: L('very hard', 'sangat berat'), 8: L('between very hard and maximal', 'antara sangat berat dan maksimal'), 9: L('almost maximal', 'hampir maksimal'), 10: L('maximal', 'maksimal') };

export const sessionLoad = (r) => (r.minutes && r.effort ? r.minutes * r.effort : null);
// Sessions of a title between two days: reports, plus sessions held without one (a session with its report counts once).
export function loadBetween(title, { reports = [], scrims = [] }, from, to) {
  const inside = (x) => x.title === title && x.date >= from && x.date <= to; const linked = new Set(reports.map((r) => r.scrimId).filter(Boolean));
  const rs = reports.filter(inside); const bare = scrims.filter((s) => inside(s) && s.status === 'done' && !linked.has(s.id) && !s.dailyReport?.fromReport).length;
  const rated = rs.filter((r) => sessionLoad(r) != null); const minutes = rated.reduce((a, r) => a + r.minutes, 0); const load = rated.reduce((a, r) => a + sessionLoad(r), 0);
  return { from, to, sessions: rs.length + bare, rated: rated.length, minutes, load, effort: minutes ? Math.round((load / minutes) * 10) / 10 : null };
}
// The last n weeks ending on asOf, oldest first.
export const weeklyLoad = (title, state, asOf, n = 8) => Array.from({ length: n }, (_, i) => n - 1 - i).map((k) => loadBetween(title, state, shiftDay(asOf, -7 * k - 6), shiftDay(asOf, -7 * k)));
// This week against the average of the three before it, when every one of them has rated sessions. Null otherwise.
export function loadChange(weeks) {
  const [a, b, c, now] = weeks.slice(-4); if (!now || ![a, b, c, now].every((w) => w?.rated)) return null;
  const before = (a.load + b.load + c.load) / 3; return Math.round((now.load / before - 1) * 100);
}
