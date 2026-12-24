// Tournament week: match-day runbooks, the match tracker and between-games series sheets.
// Matches are entered by staff as the organiser announces them. Runbook times are relative to match start (T-minutes).
// V1.63: a match belongs to an event on the season calendar (season.js); WEC 2026 when none is named, as before.
import { eventById } from './season.js';
import { shiftDay } from './dates.js';
import { EXTRA } from './titles.js';

const WEC = eventById('wec-2026');
export const EVENT = { start: WEC.start, end: WEC.end, venue: WEC.place.en };

// V1.38: schedules reported by the press before IESF publishes its own (desk research, 21 Nov 2026). Shown as
// "reported, not official"; a match becomes a match card only when a staff member taps "Add to match tracker".
export const REPORTED_SCHEDULE = {
  'Dota 2': {
    source: 'cybersport.ru tournament page (single source, read 21 Nov 2026). Times listed as 06:00 and 07:30 with no time zone; Escorenews lists Mongolia vs North Macedonia on 16 Dec instead. Confirm against the official schedule.',
    matches: [
      { date: '2026-12-16', stage: 'Group A', opponent: 'Mongolia', format: 'Bo1', when: 'first match of the day' },
      { date: '2026-12-16', stage: 'Group A', opponent: 'Kazakhstan', format: 'Bo1', when: 'second match of the day' },
      { date: '2026-12-17', stage: 'Group A', opponent: 'North Macedonia', format: 'Bo1', when: 'first match of the day' },
      { date: '2026-12-17', stage: 'Group A', opponent: 'Venezuela', format: 'Bo1', when: 'second match of the day' },
      { date: '2026-12-18', stage: 'Group A', opponent: 'Egypt', format: 'Bo1', when: 'date inferred (cut off in the source)' },
    ],
  },
};
// Is this reported match already on the tracker (same title, date and opponent)?
export const onTracker = (matches, title, r) => (matches || []).some((m) => m.title === title && m.date === r.date && m.opponent === r.opponent);

// Starting templates: proposals for the staff to edit, not agreed routines.
// owner = role, so the list works before every name is confirmed.
const COMMON = [
  { t: -1440, item: 'Confirm match time, stage and opponent from the official schedule', owner: 'Head Coach' },
  { t: -720, item: 'Sleep window agreed (lights-out / wake-up) for match day', owner: 'Donny (sport science)' },
  { t: -240, item: 'Main meal finished; hydration plan started', owner: 'Donny (sport science)' },
  { t: -180, item: 'Arrive at venue; devices, peripherals and accounts checked', owner: 'Team manager / title coach' },
  { t: -120, item: 'Opponent brief from the opponent card (Competitors → Opponent card); no new strategy', owner: 'Title coach' },
  { t: -60, item: 'Physical warm-up (mobility, hands and wrists)', owner: 'Donny (sport science)' },
  { t: -45, item: 'Mental routine: breathing / focus cue, agreed comms words', owner: 'Donny (sport science)' },
  { t: -30, item: 'Game warm-up (aim, last hits or drills, per title)', owner: 'Title coach' },
  { t: -10, item: 'Final check of the rules that apply to coaching during the match', owner: 'Head Coach' },
  { t: 0, item: 'Match start', owner: '—' },
];
const BY_TITLE = {
  'Dota 2': [{ t: -90, item: 'Draft book: first-phase bans and three opening plans per side', owner: 'Aufa / Dota 2 coach' }],
  MLBB: [{ t: -90, item: 'Draft book: bans, flex picks, side plans', owner: 'Aufa / MLBB coach' }],
  'MLBB Women': [{ t: -90, item: 'Draft book: bans, flex picks, side plans', owner: 'MLBB Women coach' }],
  'PUBG Mobile': [{ t: -90, item: 'Drop and rotation plan per map; fallback drop agreed', owner: 'Fayad / PUBGM coach' }],
  eFootball: [{ t: -90, item: 'Opponent formation notes and in-game tactics presets saved', owner: 'eFootball coach' }],
  CS2: [{ t: -90, item: 'Map veto plan and side preferences', owner: 'CS2 coach' }],
  'CS2 Women': [{ t: -90, item: 'Map veto plan and side preferences', owner: 'CS2 Women coach' }],
  ...Object.fromEntries(EXTRA.map((t) => [t.id, [t.prep]])),
};
export function defaultRunbook(title) {
  return [...COMMON, ...(BY_TITLE[title] || [])].sort((a, b) => a.t - b.t).map((x, i) => ({ id: `R${i + 1}`, ...x }));
}
export const tLabel = (t) => (t === 0 ? 'Start' : t <= -1440 ? `D-${Math.round(-t / 1440)}` : `T-${-t >= 60 ? `${Math.floor(-t / 60)}h${-t % 60 ? ` ${-t % 60}m` : ''}` : `${-t}m`}`);

// The start in minutes after midnight, as written ("13:00 WIB", "13.00", "7.30 pm", "jam 7.30 malam", "13:00-15:00").
// null when the text can be read in two ways (a date next to the time): no clock is better than a wrong one.
export function startMinutes(time) {
  const s = String(time || '').toLowerCase(); const all = [...s.matchAll(/(?<![\d.:+])([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?(?!\d|[.:]\d)/g)]; if (!all.length || all.length > 2) return null;
  const between = all[1] ? s.slice(all[0].index + all[0][0].length, all[1].index) : ''; const half = (x) => /^\s*([ap])\.?m\b/.exec(x)?.[1] || '';
  if (all[1] && !/^\s*([ap]\.?m\.?)?\s*(wib|wita|wit)?\s*(-|–|—|to|s\.?\/?d\.?|sampai)\s*$/.test(between)) return null;
  const h = +all[0][1]; const m = +all[0][2]; const on = (hour, k) => (k === 'p' && hour < 12 ? hour + 12 : k === 'a' && hour === 12 ? 0 : hour) * 60;
  const last = all[all.length - 1]; const own = all[1] ? half(between) : ''; const end = half(s.slice(last.index + last[0].length));
  if (own || end) { const at = on(h, own || end) + m; return !own && all[1] && at > on(+last[1], end) + +last[2] ? (end === 'a' && h < 12 ? h + 12 : h) * 60 + m : at; }   // "11:00-1:00 pm" starts at 11:00, "11:00-1:00 am" at 23:00
  if (/\b(siang|sore|petang)\b/.test(s) && h < 7) return (h + 12) * 60 + m;
  if (/\bmalam\b/.test(s) && h <= 12 && !(all[1] && +last[1] > 12)) return h < 6 || h === 12 ? null : (h + 12) * 60 + m;
  return h * 60 + m;
}
// The clock of one checklist line, in the zone the start was written in. '' without a start time; the day before is said.
export function clockAt(time, t) {
  const at = startMinutes(time); if (at == null || t <= -1440) return '';
  const min = (at + t + 2880) % 1440; return `${at + t < 0 ? 'D-1 ' : ''}${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

// A nation we can prepare for: not an opponent still to be drawn, and not a lobby of many teams.
export const LOBBY = 'Lobby';
export const isRival = (opponent) => !!opponent && opponent !== 'TBD' && opponent !== LOBBY;

const need = (c, m) => { if (!c) throw new Error(m); };
function inEvent(x) {
  const ev = x.event ? eventById(x.event) : WEC; need(ev, 'Pick the event.'); const end = ev.end || ev.start;
  need(x.date >= ev.start && x.date <= end, `Date must fall within ${ev.short} (${ev.start} to ${end}).`);
  need(x.opponent && x.opponent.trim(), 'Opponent is required (or "TBD").'); return ev;
}
export function wecMatch(x) {
  need(x.title, 'Title is required.'); const ev = inEvent(x);
  return { id: `WM-${x.date.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6)}`, title: x.title, event: ev.id, date: x.date, time: x.time || '', stage: x.stage || '', opponent: x.opponent.trim(), format: x.format || '', done: {}, result: null, games: [], origin: 'operational' };
}
// V1.65: the opponent is drawn later, the time moves, a match was entered twice. The checklist and the notes stay.
export function changeMatch(match, x) {
  const n = { ...match, date: x.date, time: x.time || '', stage: x.stage || '', opponent: (x.opponent || '').trim(), format: x.format || '' };
  // An event that moved or left the calendar must not lock its matches: only a new day needs the event's dates.
  if (n.date !== match.date) inEvent(n); else need(n.opponent, 'Opponent is required (or "TBD").');
  return n;
}
// Taken off the list, not deleted: it works without a connection, and a match with a result or notes stays.
export function takeOff(match, by) {
  need(!match.result && !match.games.length, 'This match has a result or notes, so it stays. Change it instead.'); need(by && by.trim(), 'Who changed it is required.');
  return { ...match, off: { by: by.trim(), at: new Date().toISOString() } };
}
// Removed on one phone while another saved a result: the result counts, the match stays.
export const isOff = (m) => !!m.off && !m.result && !(m.games || []).length;
// What My day shows: the matches of today, or else the next one within three days. A match without a result
// stays for three more days: it can run past midnight, and a forgotten result is asked for.
export function matchesNow(matches, titles, asOf) {
  const from = shiftDay(asOf, -3); const mine = matches.filter((m) => titles.includes(m.title) && !isOff(m) && (m.date >= asOf || (m.date >= from && !m.result))).sort((a, b) => a.date.localeCompare(b.date) || (clockAt(a.time, 0) || '99').localeCompare(clockAt(b.time, 0) || '99'));
  const late = mine.filter((m) => m.date < asOf); const now = mine.filter((m) => m.date === asOf); if (now.length) return [...late, ...now];
  const next = mine.find((m) => m.date > asOf && !m.result); return [...late, ...(next && (Date.parse(next.date) - Date.parse(asOf)) / 864e5 <= 3 ? mine.filter((m) => m.date === next.date && !m.result) : [])];
}
export function tick(match, itemId, by) {
  need(by && by.trim(), 'Who ticked it is required.');
  const done = { ...match.done };
  if (done[itemId]) delete done[itemId]; else done[itemId] = { by: by.trim(), at: new Date().toISOString() };
  return { ...match, done };
}
export function setResult(match, { result, score, by }) {
  need(['won', 'lost', 'draw', 'placed'].includes(result), 'Result must be won, lost, draw or placed.');
  need(by && by.trim(), 'Who recorded it is required.');
  return { ...match, result: { result, score: (score || '').trim(), by: by.trim(), at: new Date().toISOString() } };
}

// The result the notes between games already tell: { score: '2-1', result: 'won' } once the series is decided. Two notes
// of one game count once; when they disagree about who won, nothing is filled in.
export function seriesScore(match) {
  const by = new Map(); for (const [i, g] of match.games.entries()) if (g.outcome) { const k = g.game || `n${i}`; if (by.has(k) && by.get(k) !== g.outcome) return { score: '', result: '' }; by.set(k, g.outcome); }
  const n = (k) => [...by.values()].filter((o) => o === k).length; const w = n('won'); const l = n('lost'); if (!w && !l) return { score: '', result: '' };
  const need1 = Math.floor((+/^Bo(\d)$/.exec(match.format || '')?.[1] || 0) / 2) + 1; const over = /^Bo[135]$/.test(match.format || '') && Math.max(w, l) >= need1;
  return { score: `${w}-${l}`, result: over ? (w > l ? 'won' : 'lost') : '' };
}

// Between-games sheet: one entry per game in a series (or per match in a PUBGM day). Two coaches may have noted the same
// game without a connection: the next one follows the highest number, not the number of notes (V1.65).
export const nextGame = (match) => Math.max(0, ...match.games.map((g) => g.game || 0)) + 1;
// With x.at (or x.game) that note is corrected: it keeps its number and its place. Two notes can share a number, never a time.
export function gameNote(match, x) {
  need(x.worked || x.failed, 'Write what worked or what failed.');
  need(x.adjust && x.adjust.trim(), 'Write the adjustment for the next game.');
  need(x.by && x.by.trim(), 'Who wrote it is required.');
  const old = x.at ? match.games.find((g) => g.at === x.at) : x.game ? match.games.find((g) => g.game === x.game) : null; need(!(x.at || x.game) || old, 'That note is not there any more.');
  const calls = Object.fromEntries(Object.entries(x.calls || {}).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v.trim()]));
  const g = { game: old ? old.game : nextGame(match), side: x.side || '', outcome: x.outcome || '', worked: (x.worked || '').trim(), failed: (x.failed || '').trim(), adjust: x.adjust.trim(), calls, by: x.by.trim(), at: new Date().toISOString(), applied: null };
  if (old) return { ...match, games: match.games.map((o) => (o === old ? { ...g, at: old.at, applied: old.applied, updatedAt: g.at } : o)) };
  return { ...match, games: [...match.games, g] };
}
// Mark whether game N's adjustment was actually used in game N+1 (learning for later series).
export function markApplied(match, game, applied) {
  return { ...match, games: match.games.map((g) => (g.game === game ? { ...g, applied: !!applied } : g)) };
}
