// Tournament week: match-day runbooks, the match tracker and between-games series sheets.
// Matches are entered by staff as the organiser announces them. Runbook times are relative to match start (T-minutes).
// V1.63: a match belongs to an event on the season calendar (season.js); WEC 2026 when none is named, as before.
import { eventById } from './season.js';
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

// The clock of one checklist line, in the zone the start was written in ("13:00 WIB", "13.00"). '' without a start time.
export function clockAt(time, t) {
  const m = /(?:^|\D)([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/.exec(String(time || '')); if (!m || t <= -1440) return '';
  const min = (+m[1] * 60 + +m[2] + t + 2880) % 1440; return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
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
  // An event that has left the calendar must not lock its matches: only a new day needs the event's dates.
  if (n.date !== match.date || eventById(match.event || WEC.id)) inEvent(n); else need(n.opponent, 'Opponent is required (or "TBD").');
  return n;
}
// Taken off the list, not deleted: it works without a connection, and a match with a result or notes stays.
export function takeOff(match, by) {
  need(!match.result && !match.games.length, 'This match has a result or notes, so it stays. Change it instead.'); need(by && by.trim(), 'Who changed it is required.');
  return { ...match, off: { by: by.trim(), at: new Date().toISOString() } };
}
// What My day shows: the matches of today, or else the next one within three days.
export function matchesNow(matches, titles, asOf) {
  const mine = matches.filter((m) => titles.includes(m.title) && !m.off && m.date >= asOf).sort((a, b) => a.date.localeCompare(b.date) || (clockAt(a.time, 0) || '99').localeCompare(clockAt(b.time, 0) || '99'));
  const now = mine.filter((m) => m.date === asOf); if (now.length) return now;
  const next = mine.find((m) => !m.result); return next && (Date.parse(next.date) - Date.parse(asOf)) / 864e5 <= 3 ? mine.filter((m) => m.date === next.date && !m.result) : [];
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

// The result the notes between games already tell: { score: '2-1', result: 'won' } once the series is decided.
export function seriesScore(match) {
  const n = (k) => match.games.filter((g) => g.outcome === k).length; const w = n('won'); const l = n('lost'); if (!w && !l) return { score: '', result: '' };
  const need1 = Math.floor((+/^Bo(\d)$/.exec(match.format || '')?.[1] || 0) / 2) + 1; const over = /^Bo[135]$/.test(match.format || '') && Math.max(w, l) >= need1;
  return { score: `${w}-${l}`, result: over ? (w > l ? 'won' : 'lost') : '' };
}

// Between-games sheet: one entry per game in a series (or per match in a PUBGM day). Two coaches may have noted the same
// game without a connection: the next one follows the highest number, not the number of notes (V1.65).
export const nextGame = (match) => Math.max(0, ...match.games.map((g) => g.game || 0)) + 1;
// With x.game the note of that game is corrected: it keeps its number and its place.
export function gameNote(match, x) {
  need(x.worked || x.failed, 'Write what worked or what failed.');
  need(x.adjust && x.adjust.trim(), 'Write the adjustment for the next game.');
  need(x.by && x.by.trim(), 'Who wrote it is required.');
  const old = x.game ? match.games.find((g) => g.game === x.game) : null; need(!x.game || old, 'That note is not there any more.');
  const calls = Object.fromEntries(Object.entries(x.calls || {}).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v.trim()]));
  const g = { game: old ? old.game : nextGame(match), side: x.side || '', outcome: x.outcome || '', worked: (x.worked || '').trim(), failed: (x.failed || '').trim(), adjust: x.adjust.trim(), calls, by: x.by.trim(), at: new Date().toISOString(), applied: null };
  if (old) return { ...match, games: match.games.map((o) => (o === old ? { ...g, at: old.at, applied: old.applied, updatedAt: g.at } : o)) };
  return { ...match, games: [...match.games, g] };
}
// Mark whether game N's adjustment was actually used in game N+1 (learning for later series).
export function markApplied(match, game, applied) {
  return { ...match, games: match.games.map((g) => (g.game === game ? { ...g, applied: !!applied } : g)) };
}
