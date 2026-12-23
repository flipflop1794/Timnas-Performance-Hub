// V1.64 what the hub knows about its backups. The nightly job restores each copy into an empty database, compares every
// row, and writes one line (public.backup_checks). No line for a night means no proven backup of that night.
import { localDay, shiftDay } from './dates.js';

export const NIGHTS = 14;        // check 2 of the roadmap: this many nights in a row
export const LATE_HOURS = 36;    // the job starts at 02:00 WIB and may wait an hour or two at GitHub

// rows: [{ at, tables, restore_seconds }]. now: a Date.
export function backupState(rows, now = new Date()) {
  const xs = [...(rows || [])].filter((r) => r?.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const last = xs[0] || null; const days = new Set(xs.map((r) => localDay(new Date(r.at)))); const today = localDay(now);
  // Tonight's copy may still be on its way: counting starts yesterday until today has one.
  const from = days.has(today) ? today : shiftDay(today, -1);
  const nights = Array.from({ length: NIGHTS }, (_, i) => shiftDay(from, i - NIGHTS + 1)).map((day) => ({ day, ok: days.has(day) }));
  let streak = 0; for (let d = from; days.has(d); d = shiftDay(d, -1)) streak += 1;
  const hours = last ? (now - new Date(last.at)) / 3600000 : null;
  return { state: !last ? 'none' : hours > LATE_HOURS ? 'late' : 'ok', last, day: last && localDay(new Date(last.at)), nights, streak, seconds: last ? last.restore_seconds : null };
}
