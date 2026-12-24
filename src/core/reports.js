import { hasContactNumber } from './pii.js';
import { localDay } from './dates.js';
import { cleanRows, rowsFields, rowsText, tiesOf } from './comp_rows.js';
import { SCRIM_LOG_HEAD, scrimLogRows, isScrimLog } from './scrim_log.js';
import { MIN_MINUTES, MAX_MINUTES } from './load.js';
import { round } from './stats.js';
import { extraBy } from './titles.js';
import { follow } from './season.js';
// Daily scrim reports: what a coach writes after a scrim session. One report = one session
// (one sparring partner). The daily roll-up groups the day's sessions. Reports are not deleted; since
// V1.36 the author (or the Head Coach, an assistant coach, an admin) can edit one, and the database keeps
// every earlier version. Correction notes stay available for later follow-ups.
// Operational data only. Player notes are performance notes: no health, personal or contact details.

export const REPORT_TITLES = follow(['Dota 2', 'MLBB', 'MLBB Women', 'PUBG Mobile', 'eFootball', 'CS2', 'CS2 Women']);

// How each game records a result, and which game-specific detail a coach is asked for.
export const GAME_SPEC = {
  'Dota 2': { mode: 'wl', unit: 'games', detail: 'Draft and key heroes', hint: 'e.g. Radiant: banned X, Y; first phase picks A, B; lost lane priority in game 2' },
  MLBB: { mode: 'wl', unit: 'games', detail: 'Draft and key heroes', hint: 'e.g. Blue side: bans A, B; flex pick C; early rotations too slow in game 2' },
  'MLBB Women': { mode: 'wl', unit: 'games', detail: 'Draft and key heroes', hint: 'e.g. Red side: bans A, B; flex pick C; objective timing late in game 1' },
  'PUBG Mobile': { mode: 'points', unit: 'matches', detail: 'Maps, drops and rotations', hint: 'e.g. Erangel x2, Miramar x1; contested drop at Pochinki failed twice; late rotation' },
  eFootball: { mode: 'wl', unit: 'matches', detail: 'Formation, tactics and goals', hint: 'e.g. 4-2-3-1 presets; conceded from set pieces; goals 5 for, 3 against' },
  CS2: { mode: 'wl', unit: 'maps', detail: 'Maps and round scores', hint: 'e.g. Mirage 13-9 (CT 8-4), Inferno 10-13; utility timing on B site' },
  'CS2 Women': { mode: 'wl', unit: 'maps', detail: 'Maps and round scores', hint: 'e.g. Mirage 13-9 (CT 8-4), Inferno 10-13; utility timing on B site' },
  ...extraBy('spec'),
};
// Titles scored in points say "matches", racing says "races": one word for the form, the sentences and the exports.
export const unitOf = (title, n = 2) => { const u = GAME_SPEC[title]?.unit || 'matches'; return n === 1 ? (u === 'matches' ? 'match' : u.slice(0, -1)) : u; };
export const PROGRESS = [
  [1, 'Far from the plan'], [2, 'Mostly off the plan'], [3, 'Partly followed the plan'], [4, 'Mostly followed the plan'], [5, 'Followed the plan well'],
];
export const ROSTER_PLAYED = ['Full national roster', 'Partial roster / stand-ins', 'Not applicable'];
// V1.17 "Did we fix it?": the coach's check of the previous report's adjustment.
export const FIX_CHECK = ['Fixed', 'Better, not fixed yet', 'No change', 'Not practised today'];

const need = (c, m) => { if (!c) throw new Error(m); };
const num = (v) => (v === '' || v == null ? null : Number(v));
const int = (v, label) => { const n = num(v); if (n == null) return null; need(Number.isInteger(n) && n >= 0 && n <= 999, `${label} must be a whole number from 0 to 999.`); return n; };
// Phone-like numbers do not belong in a performance note.
// Applied to free text about people only; round scores and formations in game notes are allowed.
const clean = (s, label) => { const t = (s || '').trim(); need(!hasContactNumber(t), `${label}: remove phone or ID numbers; keep performance notes only.`); return t; };
const plain = (s) => (s || '').trim();

export function scrimReport(x) {
  const spec = GAME_SPEC[x.title];
  need(spec, 'Pick a title.');
  need(/^\d{4}-\d{2}-\d{2}$/.test(x.date || ''), 'Date is required (YYYY-MM-DD).');
  need(!x.asOf || x.date <= x.asOf, 'A report cannot be dated in the future.');
  need(x.by && x.by.trim(), 'Who wrote the report is required.');
  need(x.partner && x.partner.trim(), 'Name the sparring partner (or "internal").');
  // V1.42 two-minute report: partner, result and the one change for next time are needed; focus, what worked or
  // failed and the plan rating are asked for but optional (a short report every day beats a full one now and then).
  const progress = x.progress === '' || x.progress == null ? null : Number(x.progress);
  need(progress == null || (Number.isInteger(progress) && progress >= 1 && progress <= 5), 'Rate how closely the team followed the plan (1 to 5), or leave it empty.');
  need(x.adjust && x.adjust.trim(), 'Write the one change for the next session.');
  // V1.64 how long it was and how hard it was for the team, both optional: the coach's own call, two taps (src/core/load.js).
  const minutes = num(x.minutes); need(minutes == null || (Number.isInteger(minutes) && minutes >= MIN_MINUTES && minutes <= MAX_MINUTES), `Length: write whole minutes, from ${MIN_MINUTES} to ${MAX_MINUTES}, or leave it empty.`);
  const effort = num(x.effort); need(effort == null || (Number.isInteger(effort) && effort >= 1 && effort <= 10), 'Effort: choose 1 to 10, or leave it empty.');
  // V1.31: rows per map / match / game on competitive settings; when given, they decide the result.
  const rows = cleanRows(x.title, x.rows);
  const rf = rowsFields(x.title, rows);
  if (rf) x = { ...x, ...(rf.played ? { played: rf.played, points: rf.points, avgPlacement: rf.avg, chicken: rf.chicken } : { won: rf.won, lost: rf.lost, drawn: rf.drawn }) };
  let result;
  if (spec.mode === 'points') {
    const races = spec.unit === 'races'; const played = int(x.played, races ? 'Races' : 'Matches played'); const points = int(x.points, 'Points');
    need(played, races ? 'The number of races is required (at least 1).' : 'Matches played is required (at least 1).'); need(points != null, 'Total points is required.');
    const avgPlacement = num(x.avgPlacement); if (avgPlacement != null) need(avgPlacement >= 1 && avgPlacement <= 25, races ? 'Average finishing place must be between 1 and 25.' : 'Average placement must be between 1 and 25.');
    const wins = int(x.chicken, 'Wins') ?? 0;
    need(wins <= played, races ? `Wins (${wins}) cannot be more than races played (${played}).` : `Wins (${wins}) cannot be more than matches played (${played}).`);
    if (avgPlacement != null && wins) need(avgPlacement >= 1 && (wins < played || avgPlacement === 1), races ? 'Average finishing place must be 1 when every race was won.' : 'Average placement must be 1 when every match was a win.');
    result = { mode: 'points', played, points, avgPlacement, wins, ...(races ? { unit: 'races' } : {}) };
  } else {
    const won = int(x.won, 'Won') ?? 0; const lost = int(x.lost, 'Lost') ?? 0; const drawn = int(x.drawn, 'Drawn') ?? 0;
    need(won + lost + drawn > 0, `Record at least one ${spec.unit.slice(0, -1)} played (won, lost or drawn).`);
    result = { mode: 'wl', won, lost, drawn };
  }
  return {
    id: `RP-${x.date.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6)}`,
    title: x.title, date: x.date, time: (x.time || '').trim(), by: x.by.trim(), partner: x.partner.trim(),
    partnerLevel: x.partnerLevel || '', format: x.format || '', roster: ROSTER_PLAYED.includes(x.roster) ? x.roster : 'Not applicable',
    result, focus: plain(x.focus), progress, ...(minutes == null ? {} : { minutes }), ...(effort == null ? {} : { effort }),
    detail: plain(x.detail), worked: plain(x.worked), failed: plain(x.failed),
    playerNotes: clean(x.playerNotes, 'Player notes'), adjust: plain(x.adjust),
    prevAdjust: plain(x.prevAdjust).slice(0, 400), fixCheck: FIX_CHECK.includes(x.fixCheck) ? x.fixCheck : '',
    ...(rows.length ? { rows } : {}), ...(tiesOf(x.title, rows) ? { ties: tiesOf(x.title, rows) } : {}), ...(['yes', 'no'].includes(x.comp) ? { comp: x.comp } : {}),
    vod: (x.vod || '').trim(), scrimId: x.scrimId || '', notes: [], origin: 'operational', createdAt: new Date().toISOString(),
    // V1.26: the coach's call per planned drill: met yes / no / not tried.
    drills: (Array.isArray(x.drills) ? x.drills : []).filter((d) => d && d.name && ['yes', 'no', 'not tried'].includes(d.met)).slice(0, 4)
      .map((d) => ({ name: String(d.name).slice(0, 80), criterion: String(d.criterion || '').slice(0, 200), met: d.met, ...(d.factor ? { factor: String(d.factor).slice(0, 12) } : {}) })),
  };
}

// Append-only correction note. The original text stays; the note is shown under it.
export function addNote(report, { text, by }) {
  need(text && text.trim(), 'Write the correction or follow-up.');
  need(by && by.trim(), 'Who wrote it is required.');
  return { ...report, notes: [...(report.notes || []), { text: clean(text, 'Note'), by: by.trim(), at: new Date().toISOString() }] };
}

export const resultText = (r) => (r.mode === 'points'
  ? `${r.points} pts in ${r.played} ${r.unit === 'races' ? 'race' : 'match'}${r.played === 1 ? '' : r.unit === 'races' ? 's' : 'es'}${r.avgPlacement != null ? `, avg place ${r.avgPlacement}` : ''}${r.wins ? `, ${r.wins} win${r.wins === 1 ? '' : 's'}` : ''}`
  : `${r.won}-${r.lost}${r.drawn ? `-${r.drawn}` : ''}`);

const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
// Reports without a plan rating (allowed since V1.42) are left out of the average, not counted as 0.
const avg = (xs0) => { const xs = xs0.filter((x) => x != null && !Number.isNaN(x)); return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null; };
export const withRating = (reps) => reps.filter((r) => r.progress != null && Number(r.progress) >= 1);

// One row per calendar day with a report, newest first.
export function byDay(reports, title) {
  const mine = reports.filter((r) => r.title === title);
  const days = {};
  for (const r of mine) (days[r.date] ||= []).push(r);
  return Object.entries(days).sort((a, b) => b[0].localeCompare(a[0])).map(([date, rs]) => {
    const wl = rs.filter((r) => r.result.mode === 'wl');
    return {
      date, sessions: rs, n: rs.length, progress: avg(rs.map((r) => r.progress)),
      won: wl.reduce((s, r) => s + r.result.won, 0), lost: wl.reduce((s, r) => s + r.result.lost, 0), drawn: wl.reduce((s, r) => s + r.result.drawn, 0),
      points: rs.filter((r) => r.result.mode === 'points').reduce((s, r) => s + r.result.points, 0),
      played: rs.filter((r) => r.result.mode === 'points').reduce((s, r) => s + r.result.played, 0),
      focus: [...new Set(rs.map((r) => r.focus).filter(Boolean))], authors: [...new Set(rs.map((r) => r.by))],
    };
  });
}

// A trend needs a few reports each week; one report against one report is noise.
export const TREND_MIN = 3;
export function reportSummary(reports, title, asOf, windowDays = 7) {
  const mine = reports.filter((r) => r.title === title).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const inWin = mine.filter((r) => dayDiff(r.date, asOf) >= 0 && dayDiff(r.date, asOf) < windowDays);
  const prev = mine.filter((r) => dayDiff(r.date, asOf) >= windowDays && dayDiff(r.date, asOf) < windowDays * 2);
  const wl = inWin.filter((r) => r.result.mode === 'wl');
  const won = wl.reduce((s, r) => s + r.result.won, 0); const lost = wl.reduce((s, r) => s + r.result.lost, 0); const drawn = wl.reduce((s, r) => s + r.result.drawn, 0);
  const pr = inWin.filter((r) => r.result.mode === 'points');
  const last = mine.find((r) => r.date <= asOf) || null;   // an earlier week does not show what came after it
  const prog = avg(inWin.map((r) => r.progress)); const progPrev = avg(prev.map((r) => r.progress));
  return {
    total: mine.length, sessions: inWin.length, daysCovered: new Set(inWin.map((r) => r.date)).size, won, lost, drawn,
    played: wl.length ? won + lost + drawn : 0, winRate: won + lost + drawn ? Math.round((won / (won + lost + drawn)) * 100) : null,
    points: pr.reduce((s, r) => s + r.result.points, 0), matches: pr.reduce((s, r) => s + r.result.played, 0),
    progress: prog, progressPrev: progPrev, trend: inWin.length >= TREND_MIN && prev.length >= TREND_MIN && prog != null && progPrev != null ? (prog > progPrev + 0.2 ? 'up' : prog < progPrev - 0.2 ? 'down' : 'steady') : null,
    last, daysSince: last ? dayDiff(last.date, asOf) : null,
    // The most recent adjustment is what the next session should start from.
    carryOver: last ? { date: last.date, by: last.by, adjust: last.adjust } : null,
    partners: [...new Set(inWin.map((r) => r.partner))],
  };
}

// A team's last n sessions, oldest first: { k: 'w' | 'd' | 'l' | 'p', points?, date, partner, result }.
export function lastResults(reports, title, n = 5) {
  return reports.filter((r) => r.title === title && r.result).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))).slice(-n)
    .map((r) => { const R = r.result; const base = { date: r.date, partner: r.partner };
      return R.mode === 'points' ? { ...base, k: 'p', points: R.played ? round(R.points / R.played, 1) : null, result: `${R.points} / ${R.played}` }
        : { ...base, k: R.won > R.lost ? 'w' : R.won < R.lost ? 'l' : 'd', result: `${R.won}-${R.lost}${R.drawn ? `-${R.drawn}` : ''}` }; });
}

// V1.21: safe to open in Excel / Google Sheets. Text that starts with = + - @ (or a tab / carriage return)
// is run as a formula by spreadsheets, so it gets a leading apostrophe. Plain numbers (scores, points,
// placements) are left as they are so they still add up.
const FORMULA = /^[=+\-@\t\r]/;
export const csvCell = (v) => {
  let s = String(v ?? '');
  if (typeof v !== 'number' && FORMULA.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
// Correction notes carry an ISO time (UTC); show the team's day (WIB), as everywhere else in the hub.
const noteDay = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? String(at || '').slice(0, 10) : localDay(d); };
const draws = (title) => !title.startsWith('MLBB');   // an MLBB game always has a winner
// The byte-order mark tells Excel the file is UTF-8, so names like "Türkiye" and dashes are not garbled.
export const CSV_BOM = '﻿';
export function reportsCsv(reports, { bom = false } = {}) {
  const head = ['id', 'date', 'time', 'title', 'coach', 'partner', 'partner_level', 'format', 'roster', 'won', 'lost', 'drawn', 'matches_played', 'points', 'avg_placement', 'match_wins', 'plan_followed_1_5', 'minutes', 'effort_1_10', 'focus', 'detail', 'worked', 'failed', 'player_notes', 'next_adjustment', 'previous_adjustment', 'previous_adjustment_check', 'vod', 'corrections', 'drills', 'per_map_or_match', 'competitive_settings'];
  const rows = [...reports].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)).map((r) => {
    const p = r.result.mode === 'points';
    return [r.id, r.date, r.time, r.title, r.by, r.partner, r.partnerLevel, r.format, r.roster, p ? '' : r.result.won, p ? '' : r.result.lost, p ? '' : r.result.drawn, p ? r.result.played : '', p ? r.result.points : '', p ? (r.result.avgPlacement ?? '') : '', p ? (r.result.wins ?? '') : '', r.progress ?? '', r.minutes ?? '', r.effort ?? '', r.focus, r.detail, r.worked, r.failed, r.playerNotes, r.adjust, r.prevAdjust || '', r.fixCheck || '', r.vod, (r.notes || []).map((n) => `${noteDay(n.at)} ${n.by}: ${n.text}`).join(' | '), (r.drills || []).map((d) => `${d.name}: ${d.met}`).join(' | '), rowsText(r.title, r.rows), r.comp || ''];
  });
  // CRLF line ends: what Excel on Windows expects; other tools read it too.
  return (bom ? CSV_BOM : '') + [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

// V1.38: MLBB / MLBB Women games in the Scrim Log export layout (one row per game).
export function scrimLogCsv(games, reports, { bom = false } = {}) {
  const rows = scrimLogRows(games, reports);
  return (bom ? CSV_BOM : '') + [SCRIM_LOG_HEAD, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
export { isScrimLog };

// V1.42: the saved report as a message for the team's WhatsApp group (the same habit as the support staff report).
const WA = {
  en: { head: 'Scrim report', vs: 'vs', result: 'Result', focus: 'Focus', worked: 'Worked', failed: 'Failed', next: 'Next session', plan: 'Plan followed', fix: 'Last change', load: 'Length and effort', min: 'min' },
  id: { head: 'Laporan scrim', vs: 'vs', result: 'Hasil', focus: 'Fokus', worked: 'Berhasil', failed: 'Gagal', next: 'Sesi berikutnya', plan: 'Rencana dijalankan', fix: 'Perubahan terakhir', load: 'Durasi dan beratnya', min: 'menit' },
};
const FIX_ID = { Fixed: 'Sudah beres', 'Better, not fixed yet': 'Membaik, belum beres', 'No change': 'Belum berubah', 'Not practised today': 'Tidak dilatih hari ini' };
export function reportWhatsApp(r, lang = 'id') {
  const L = WA[lang] || WA.id; const id = lang === 'id';
  const res = id ? resultText(r.result).replace(/ pts in (\d+) (match|race)(?:es|s)?/, (m, n, u) => ` poin dari ${n} ${u === 'race' ? 'balapan' : 'match'}`).replace(/, avg place /, ', rata-rata posisi ').replace(/, (\d+) wins?$/, ', $1 menang') : resultText(r.result);
  const body = [
    `${L.result}: ${res}`,
    r.focus && `${L.focus}: ${r.focus}`,
    r.fixCheck && `${L.fix}: ${id ? FIX_ID[r.fixCheck] || r.fixCheck : r.fixCheck}`,
    r.worked && `${L.worked}: ${r.worked}`,
    r.failed && `${L.failed}: ${r.failed}`,
    r.progress != null && `${L.plan}: ${r.progress}/5`,
    (r.minutes || r.effort) && `${L.load}: ${[r.minutes && `${r.minutes} ${L.min}`, r.effort && `${r.effort}/10`].filter(Boolean).join(', ')}`,
    `*${L.next}:* ${r.adjust}`,
  ].filter(Boolean);
  return [`*${L.head} — ${r.title}*`, `${r.date}${r.time ? ` ${r.time}` : ''} · ${L.vs} ${r.partner} · ${r.by}`, '', ...body].join('\n');
}

// V1.45: the scrim reports as a tidy Excel workbook. Sheet 1 "Summary" (one row per title), then one sheet per title,
// newest first, in the order a coach reads a report: when and against whom, the result, what was practised, what
// worked and failed, the one change for next time, then the details. Each sheet holds one kind of result, so
// "Won/Lost" and "Points" columns are never half empty.
const FIX_SHORT = { Fixed: 'Fixed', 'Better, not fixed yet': 'Better', 'No change': 'No change', 'Not practised today': 'Not practised' };
const noteText = (r) => (r.notes || []).map((n) => `${noteDay(n.at)} ${n.by}: ${n.text}`).join(' | ');
const num0 = (v) => (v == null || v === '' ? '' : Number(v));
export function reportsSheets(reports, { titles = REPORT_TITLES, asOf = localDay() } = {}) {
  const sheets = [];
  const present = titles.filter((t) => reports.some((r) => r.title === t));
  const summary = present.map((t) => {
    const s = reportSummary(reports, t, asOf); const pts = GAME_SPEC[t].mode === 'points';
    const all = reports.filter((r) => r.title === t);
    return [t, all.length, s.sessions, s.sessions ? (pts ? `${s.points} pts in ${s.matches} ${unitOf(t)}` : `${s.won}-${s.lost}${s.drawn ? `-${s.drawn}` : ''}`) : '', s.progress ?? '', s.last ? s.last.date : '', s.carryOver?.adjust || ''];
  });
  sheets.push({ name: 'Summary', columns: [{ header: 'Title', width: 16 }, { header: 'Reports (all)', width: 12 }, { header: 'Sessions, last 7 days', width: 14 },
    { header: 'Result, last 7 days', width: 22 }, { header: 'Plan followed, 7-day average (1–5)', width: 16 }, { header: 'Last report', width: 12 }, { header: 'Next session starts from', width: 60, wrap: true }], rows: summary });
  for (const t of present) {
    const pts = GAME_SPEC[t].mode === 'points'; const spec = GAME_SPEC[t];
    const mine = reports.filter((r) => r.title === t).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const result = pts
      ? [{ header: spec.unit === 'races' ? 'Races' : 'Matches', width: 9 }, { header: 'Points', width: 8 }, { header: 'Avg place', width: 9 }, { header: spec.unit === 'races' ? 'Race wins' : 'Match wins', width: 9 }]
      : [{ header: `${spec.unit[0].toUpperCase()}${spec.unit.slice(1)} won`, width: 9 }, { header: `${spec.unit[0].toUpperCase()}${spec.unit.slice(1)} lost`, width: 9 }, ...(draws(t) ? [{ header: 'Drawn', width: 8 }] : [])];
    const columns = [{ header: 'Date', width: 11 }, { header: 'Time', width: 10 }, { header: 'Sparring partner', width: 20 }, { header: 'Partner level', width: 16 }, { header: 'Format', width: 10 },
      { header: 'Result', width: 14 }, ...result,
      { header: 'Practised (focus)', width: 30, wrap: true }, { header: 'What worked', width: 36, wrap: true }, { header: 'What failed', width: 36, wrap: true },
      { header: 'Next session: the one change', width: 36, wrap: true }, { header: 'Last change: fixed?', width: 13 }, { header: 'Plan followed (1–5)', width: 10 }, { header: 'Minutes', width: 9 }, { header: 'Effort (1–10)', width: 9 },
      { header: spec.detail, width: 30, wrap: true }, { header: 'Per map / match / game', width: 30, wrap: true }, { header: 'Player notes', width: 30, wrap: true },
      { header: 'Who played', width: 16 }, { header: 'Competitive settings', width: 11 }, { header: 'VOD', width: 24 }, { header: 'Written by', width: 18 }, { header: 'Corrections', width: 30, wrap: true }, { header: 'Report ID', width: 18 }];
    const rows = mine.map((r) => {
      const R = r.result || {};
      const res = pts ? [num0(R.played), num0(R.points), num0(R.avgPlacement), R.wins ? R.wins : ''] : [num0(R.won), num0(R.lost), ...(draws(t) ? [num0(R.drawn)] : [])];
      return [r.date, r.time || '', r.partner, r.partnerLevel || '', r.format || '', r.result ? resultText(r.result) : '', ...res,
        r.focus || '', r.worked || '', r.failed || '', r.adjust || '', FIX_SHORT[r.fixCheck] || '', r.progress ?? '', r.minutes ?? '', r.effort ?? '',
        r.detail || '', rowsText(r.title, r.rows) || '', r.playerNotes || '', r.roster && r.roster !== 'Not applicable' ? r.roster : '', r.comp === 'yes' ? 'Yes' : r.comp === 'no' ? 'No' : '', r.vod || '', r.by, noteText(r), r.id];
    });
    sheets.push({ name: t, columns, rows });
  }
  return sheets;
}

// V1.45: any small table as CSV (Main dashboard download), with the same spreadsheet-safe cells as the reports CSV.
export const tableCsv = (head, rows, { bom = true } = {}) => (bom ? CSV_BOM : '') + [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
