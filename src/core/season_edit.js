// V1.64 changing the season calendar (Tournament → Season calendar): one event added, moved or cancelled, the results
// of an event that is over, and which SEA Games events Indonesia enters. Kept in app_config under 'season'; the
// database lets only the Head Coach and admins write it. Rule of the calendar: no date without a public source.
import { SEASON, SEASON_TITLES, FINISH, daysUntil } from './season.js';
import { hasContactNumber } from './pii.js';
import { nationList } from './nations.js';

const L = (en, id) => ({ en, id });
const need = (c, m) => { if (!c) throw new Error(m); };
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(d));
const line = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n); need(!hasContactNumber(t), 'Remove phone or ID numbers from the calendar.'); return t; };
export const LONGEST = 60;       // days
const NO_PLACE = L('place not announced', 'tempat belum diumumkan');
const lastOfMonth = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 0)).toISOString().slice(0, 10);

// The name on the season line: without the year, short enough to stand beside its neighbours.
export function shortName(name) {
  let out = ''; for (const w of String(name).replace(/\b20\d\d\b/g, ' ').split(/\s+/).filter(Boolean)) { const next = `${out} ${w}`.trim(); if (next.length > 18) break; out = next; }
  return out || String(name).slice(0, 18);
}
export function eventId(name, start, taken = []) {
  const base = `${String(name).toLowerCase().replace(/\b20\d\d\b/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'event'}-${start.slice(0, 4)}`;
  let id = base; for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`; return id;
}
// Text typed in one language; the translation of the built-in event stays while the text is unchanged.
const inBoth = (before, lang, typed) => (before && typed === before[lang] ? before : L(typed, typed));

// Who else takes part: the opponents the staff can scout for this event (competitors.js fieldsOf). Typed with commas, in
// either language; empty = not published yet.
export const MOST_NATIONS = 130;
// x: { id?, name, short, start, end, month, reported, place, titles, nations, source, note, results, cancelled, by, at, lang, asOf, taken }
// prev: the event as it is on the calendar now, or null for a new one.
export function seasonEvent(prev, x) {
  const lang = x.lang === 'id' ? 'id' : 'en'; const month = !!x.month;
  const name = line(x.name, 60); need(name.length >= 3, 'Write the name of the event.');
  need(isDay(x.start), month ? 'Pick any day in that month.' : 'Pick the first day.');
  need(x.start >= '2026-01-01' && x.start <= '2035-12-31', 'Check the year of the event.');
  const start = month ? `${x.start.slice(0, 7)}-01` : x.start; const reported = !!x.reported;
  const end = month ? lastOfMonth(start) : isDay(x.end) ? x.end : reported ? '' : start;
  need(!end || end >= start, 'The last day cannot be before the first day.');
  need(!end || daysUntil(start, end) < LONGEST, 'An event of more than 60 days: check the two days.');
  const source = String(x.source || '').trim().slice(0, 300);
  need(/^https:\/\/[^\s/]+\.[^\s]{2,}$/.test(source), 'Add the link where these days are published (https://…).');
  need(String(x.by || '').trim(), 'Who changed the calendar is required.');
  const titles = SEASON_TITLES.filter((t) => (x.titles || []).includes(t));
  const place = line(x.place, 80); const note = line(x.note, 240);
  const nations = x.nations === undefined ? prev?.nations : nationList(x.nations, Array.isArray(prev?.nations) ? prev.nations : []);
  if (Array.isArray(nations)) need(nations.length <= MOST_NATIONS && nations.every((n) => n.length >= 2 && n.length <= 40 && !/\d/.test(n)), 'Write the nations with commas between them.');
  const same = Array.isArray(nations) && Array.isArray(prev?.nations) && nations.length === prev.nations.length && nations.every((n) => prev.nations.includes(n));
  const from = x.nations === undefined || same ? prev?.nationsFrom : L(`entered by ${String(x.by).trim()}`, `diisi oleh ${String(x.by).trim()}`);
  const results = end && x.asOf && end < x.asOf ? Object.fromEntries(titles.filter((t) => FINISH[x.results?.[t]]).map((t) => [t, x.results[t]])) : prev?.results || {};
  return { id: prev?.id || x.id || eventId(name, start, x.taken || []), name, short: line(x.short, 18) || shortName(name), start, end, ...(month ? { month } : {}), ...(reported ? { reported } : {}), ...(x.cancelled ? { cancelled: true } : {}),
    place: place ? inBoth(prev?.place, lang, place) : NO_PLACE, titles, note: inBoth(prev?.note, lang, note), source, ...(nations ? { nations, ...(from && nations.length ? { nationsFrom: from } : {}) } : {}), ...(Object.keys(results).length ? { results } : {}), by: String(x.by).trim(), at: x.at || new Date().toISOString() };
}

// The whole setting after one change. events: only what differs from the built-in list is kept, each event whole.
export const withEvent = (doc, rec) => ({ ...(doc || {}), events: [...(doc?.events || []).filter((e) => e.id !== rec.id), rec] });
// Back to the dates that came with the hub: only for an event of the built-in list.
export const isBuiltIn = (id) => SEASON.some((e) => e.id === id);
export const withoutEvent = (doc, id) => ({ ...(doc || {}), events: (doc?.events || []).filter((e) => e.id !== id) });

// Which SEA Games events are entered, and who is in charge. rows: { [event id]: { state, owner } }.
export const ENTRY = { enter: L('Enters', 'Ikut'), skip: L('Does not enter', 'Tidak ikut') };
export function withEntries(doc, rows, { by, at = new Date().toISOString() }) {
  need(String(by || '').trim(), 'Who changed the calendar is required.');
  const entries = Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, { state: ENTRY[r.state] ? r.state : '', owner: line(r.owner, 80) }]).filter(([, r]) => r.state || r.owner));
  return { ...(doc || {}), entries, entriesBy: String(by).trim(), entriesAt: at };
}
