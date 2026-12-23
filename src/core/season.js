// V1.63 the season calendar: the events the national teams are preparing for, so the hub always counts down to the
// next real one (until V1.62 every countdown was written for IESF WEC 2026 and stopped on 20 December).
// Rules: only dates with a public source; `reported` = one secondary source, so it is shown but never counted down
// as certain; `month` = only the month is published. Whether Indonesia enters is PB ESI's decision: an event here is
// not a confirmed entry. Dates read 22 Dec 2026.
// V1.64: the Head Coach and admins change the calendar on Tournament → Season calendar (season_edit.js, season_ui.js).
// Their changes lie over this list (applySeason below), so every function here always reads the calendar of today.
import { SEVEN as ALL, EXTRA } from './titles.js';

const L = (en, id) => ({ en, id });
export { ALL as SEVEN_TITLES };

// Who we can meet at an event (V1.64): the scouting pages, the match form and the opponent card follow this list
// (competitors.js). SEA Games: the other ten members of the SEA Games Federation, because entries per event are not
// published. FIFAe Finals: the eleven other nations of the console event, where Indonesia qualified.
export const SEA_NATIONS = ['Brunei Darussalam', 'Cambodia', 'Laos', 'Malaysia', 'Myanmar', 'Philippines', 'Singapore', 'Thailand', 'Timor-Leste', 'Vietnam'];
const FIFAE_CONSOLE = ['Brazil', 'Italy', 'Japan', 'Jordan', 'Madagascar', 'Mexico', 'Morocco', 'Peru', 'Poland', 'Saudi Arabia', 'Türkiye'];

export const SEA_ID = 'sea-games-2027';
// The 13 esports events of SEA Games 2027 (SEAGF programme) and the team that plays each one. The ids are kept in the
// database with the decision whether Indonesia enters (Tournament → Season calendar): never change one.
export const SEA_EVENTS = [
  { id: 'mlbb-men', name: L('MLBB men', 'MLBB putra'), title: 'MLBB' }, { id: 'mlbb-women', name: L('MLBB women', 'MLBB putri'), title: 'MLBB Women' },
  { id: 'efootball-mobile', name: L('eFootball mobile 2v2', 'eFootball mobile 2v2'), title: 'eFootball' }, { id: 'efootball-mixed', name: L('eFootball mobile and console 2v2', 'eFootball mobile dan konsol 2v2'), title: 'eFootball' },
  { id: 'pubg-mobile', name: L('PUBG Mobile team', 'PUBG Mobile tim'), title: 'PUBG Mobile' },
  { id: 'hok-men', name: L('Honor of Kings men', 'Honor of Kings putra'), title: 'Honor of Kings' }, { id: 'hok-women', name: L('Honor of Kings women', 'Honor of Kings putri'), title: 'Honor of Kings Women' }, { id: 'pubg-pc', name: L('PUBG PC team', 'PUBG PC tim'), title: 'PUBG PC' },
  { id: 'gran-turismo', name: L('Gran Turismo 7', 'Gran Turismo 7'), title: 'Gran Turismo 7' }, { id: 'e-racing-solo', name: L('E-Racing Track solo', 'E-Racing Track solo'), title: 'E-Racing' }, { id: 'e-racing-duo', name: L('E-Racing Track duo', 'E-Racing Track duo'), title: 'E-Racing' },
  { id: 'identity-v', name: L('Identity V', 'Identity V'), title: 'Identity V' }, { id: 'arena-of-valor', name: L('Arena of Valor', 'Arena of Valor'), title: 'Arena of Valor' },
];

export const SEASON = [
  { id: 'wec-2026', name: 'IESF WEC 2026', short: 'WEC', start: '2026-12-15', end: '2026-12-20', place: L('ICE BSD City, Banten', 'ICE BSD City, Banten'), titles: ALL,
    note: L('', ''), source: 'https://wec.iesf.org/',
    // Final results, 20 Dec 2026: https://iesf.org/news/indonesia-grand-champion-wec26-main (the quarterfinals and playoffs: Indonesian press).
    overall: L('overall champion', 'juara umum'), results: { 'Dota 2': 'gold', MLBB: 'gold', 'MLBB Women': 'gold', 'PUBG Mobile': 'bronze', eFootball: 'quarterfinal', CS2: 'quarterfinal', 'CS2 Women': 'playoffs' },
    // How it ended for each team, from public reports: the first line of its event review (src/core/event_review.js), where the staff can correct it.
    paths: { 'Dota 2': L('Final: 2-0 against Belarus.', 'Final: 2-0 lawan Belarus.'), MLBB: L('Semifinal: 2-1 against Malaysia. Final: won against Myanmar (3-1 in the press, 2-0 on iesf.org).', 'Semifinal: 2-1 lawan Malaysia. Final: menang lawan Myanmar (3-1 di media, 2-0 di iesf.org).'),
      'MLBB Women': L('Final: 3-2 against Egypt. Third title in a row.', 'Final: 3-2 lawan Mesir. Gelar ketiga berturut-turut.'), 'PUBG Mobile': L('149 points after 18 matches. Türkiye 203, Kyrgyzstan 159, Malaysia 146.', '149 poin setelah 18 match. Turki 203, Kirgizstan 159, Malaysia 146.'),
      eFootball: L('Quarterfinal: 0-2 against Jordan, who won the event.', 'Perempat final: 0-2 lawan Yordania, yang menjadi juara.'), CS2: L('Quarterfinal: 0-2 against Romania (4-13, 4-13).', 'Perempat final: 0-2 lawan Rumania (4-13, 4-13).'),
      'CS2 Women': L('Out in the playoffs, against Poland.', 'Gugur di playoff, lawan Polandia.') } },
  { id: 'fifae-2026', name: 'FIFAe Finals 2026', short: 'FIFAe Finals', start: '2027-01-11', end: '2027-01-17', place: L('Tokyo, Japan', 'Tokyo, Jepang'), titles: ['eFootball'],
    note: L('eFootball is played on 15–17 January. Indonesia qualified on console before the event was moved from Jeddah; confirm the entry with PB ESI.', 'eFootball dimainkan 15–17 Januari. Indonesia lolos di konsol sebelum event dipindah dari Jeddah; konfirmasi keikutsertaan ke PB ESI.'),
    source: 'https://www.fifa.gg/fifae-finals-2026', nations: FIFAE_CONSOLE, nationsFrom: L('Liquipedia, console event, read in a search summary on 23 Dec 2026: to confirm', 'Liquipedia, nomor konsol, dibaca dari ringkasan pencarian 23 Des 2026: perlu dikonfirmasi') },
  { id: 'enc-2027-q', name: 'ENC 2027 regional qualifiers', short: 'ENC qualifiers', start: '2027-02-26', end: '', place: L('Region by region', 'Per wilayah'), titles: [], reported: true,
    note: L('Reported by one source; the titles and the format are not confirmed.', 'Dilaporkan satu sumber; title dan formatnya belum dikonfirmasi.'),
    source: 'https://escharts.com/news/esports-nations-cup' },
  { id: 'sea-games-2027', name: 'SEA Games 2027', short: 'SEA Games', start: '2027-09-18', end: '2027-09-29', place: L('Malaysia, esports in the Sarawak cluster', 'Malaysia, esports di klaster Sarawak'), titles: ['MLBB', 'MLBB Women', 'eFootball', 'PUBG Mobile'],
    note: L('13 esports events. The table under this calendar says which ones Indonesia enters.', '13 nomor esports. Tabel di bawah kalender ini mencatat nomor yang diikuti Indonesia.'),
    source: 'https://www.nst.com.my/amp/sports/others/2025/12/1330688/sarawak-penang-johor-kl-host-2027-sea-games', nations: SEA_NATIONS, nationsFrom: L('members of the SEA Games Federation; the entries per event are not published', 'anggota Federasi SEA Games; peserta per nomor belum diumumkan') },
  { id: 'enc-2027', name: 'Esports Nations Cup finals', short: 'ENC finals', start: '2027-11-01', end: '2027-11-30', month: true, place: L('Riyadh, Saudi Arabia', 'Riyadh, Arab Saudi'), titles: ['MLBB', 'PUBG Mobile', 'CS2'],
    note: L('Moved from 2026. The days in November are not published.', 'Dipindah dari 2026. Tanggal pastinya di bulan November belum diumumkan.'),
    source: 'https://esportsnationscup.com/en' },
];

// Announced without dates, so they cannot be counted down to or placed on the line.
export const ANNOUNCED = [
  { id: 'wec-2027', name: 'IESF WEC 2027', place: L('Astana, Kazakhstan', 'Astana, Kazakhstan'), titles: ALL, source: 'https://iesf.org/news/wec27-host-astana' },
];
// How a team finished, for the last event played.
export const FINISH = { gold: L('gold', 'emas'), silver: L('silver', 'perak'), bronze: L('bronze', 'perunggu'), quarterfinal: L('quarterfinal', 'perempat final'), playoffs: L('playoffs', 'playoff'), groups: L('group stage', 'fase grup') };
const LAST_DAYS = 60;

const dayN = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const lastDay = (e) => e.end || e.start;

// ---------- what the staff changed (app_config key 'season': { events, entries }) ----------
// An event of theirs replaces the one above with the same id, or is added; a cancelled one leaves every countdown but
// keeps its matches and reviews. How an event ended (results, paths) stays from the list above until they write it.
let LIST = SEASON, CANCELLED = [], ENTRIES = {};

// The teams of the hub: the seven, and every SEA Games title the calendar says Indonesia enters (or that is assigned to
// the signed-in person). A list of titles anywhere in the hub says follow(list): it is then changed in place, so it holds
// the teams of today whenever somebody reads it. make: what stands in the list for a title; at: where the new ones go.
const FOLLOWERS = []; let OPEN = [], ASSIGNED = [];
export const openTitles = () => OPEN;
const place = (f) => { for (const x of f.added) { const i = f.list.indexOf(x); if (i >= 0) f.list.splice(i, 1); } f.added = OPEN.map(f.make); f.list.splice(f.at(f.list), 0, ...f.added); };
export function follow(list, make = (title) => title, at = (xs) => xs.length) { const f = { list, make, at, added: [] }; FOLLOWERS.push(f); place(f); return list; }
export function assignedTitles(titles) { ASSIGNED = titles; applySeason(DOC); }
// One title can stand for two events (E-Racing solo and duo): it is out only when both are.
const stateOf = (title, state) => SEA_EVENTS.filter((e) => e.title === title).map((e) => ENTRIES[e.id]?.state === state);
export const enters = (title) => stateOf(title, 'enter').some(Boolean);
const staysHome = (title) => { const xs = stateOf(title, 'skip'); return xs.length > 0 && xs.every(Boolean); };
// Who is in charge of a title at the SEA Games, as written in the calendar.
export const inCharge = (title) => [...new Set(SEA_EVENTS.filter((e) => e.title === title).map((e) => ENTRIES[e.id]?.owner).filter(Boolean))].join(', ');
let DOC = null;
export const SEASON_TITLES = follow([...ALL]);
// The teams that prepare for the SEA Games, as the calendar has them.
export const seaTitles = () => eventById(SEA_ID)?.titles || [];

export function applySeason(doc) {
  DOC = doc;
  const mine = new Map((Array.isArray(doc?.events) ? doc.events : []).filter((e) => e?.id && e.name && isDay(e.start) && e.place && Array.isArray(e.titles)).map((e) => [e.id, { note: L('', ''), short: e.name, source: '', end: '', ...e, edited: true }]));
  const kept = (b) => Object.fromEntries(['results', 'paths', 'overall', 'nations', 'nationsFrom'].filter((k) => b[k]).map((k) => [k, b[k]]));
  let all = [...SEASON.map((b) => (mine.has(b.id) ? { ...kept(b), ...mine.get(b.id) } : b)), ...[...mine.values()].filter((e) => !SEASON.some((b) => b.id === e.id))].sort((a, b) => a.start.localeCompare(b.start));
  ENTRIES = doc?.entries && typeof doc.entries === 'object' ? doc.entries : {};
  OPEN = EXTRA.map((t) => t.id).filter((t) => enters(t) || ASSIGNED.includes(t)); FOLLOWERS.forEach(place);
  const ours = (t) => ALL.includes(t) || OPEN.includes(t); all = all.map((e) => (e.titles.every(ours) ? e : { ...e, titles: e.titles.filter(ours) }));
  // The decision per event is the last word on who goes to the SEA Games.
  const sea = all.findIndex((e) => e.id === SEA_ID); if (sea >= 0) all[sea] = { ...all[sea], titles: [...new Set([...all[sea].titles, ...OPEN])].filter((t) => !staysHome(t)) };
  LIST = all.filter((e) => !e.cancelled); CANCELLED = all.filter((e) => e.cancelled);
}
export const seasonList = () => LIST;
export const cancelledEvents = () => CANCELLED;
// Which SEA Games events Indonesia enters, as the staff wrote it down: { [event id]: { state: 'enter' | 'skip', owner } }.
export const seaEntries = () => ENTRIES;
// Announced without dates, minus the ones that have dates by now.
export const announced = () => ANNOUNCED.filter((e) => !eventById(e.id));

export const eventById = (id) => LIST.find((e) => e.id === id) || CANCELLED.find((e) => e.id === id) || null;
export const daysUntil = (asOf, day) => dayN(day) - dayN(asOf);
// An event concerns these titles when it names one of them; an event without named titles concerns everybody, but it
// is only shown, never picked as "the next event" of a title.
const concerns = (e, titles) => !titles || !e.titles.length || e.titles.some((t) => titles.includes(t));

// Everything not finished yet, soonest first.
export const upcomingEvents = (asOf, titles = null) => LIST.filter((e) => lastDay(e) >= asOf && concerns(e, titles)).sort((a, b) => a.start.localeCompare(b.start));
// The event to count down to: running now, or the next one with published days. Null when there is none.
export function nextEvent(asOf, titles = null) {
  return upcomingEvents(asOf, titles).find((e) => !e.month && !e.reported && (!titles || e.titles.length)) || null;
}
// { event, days, state: 'soon' | 'now', day, total }: what a countdown shows.
export function countdown(asOf, titles = null) {
  const e = nextEvent(asOf, titles); if (!e) return null;
  const days = daysUntil(asOf, e.start);
  return days > 0 ? { event: e, days, state: 'soon' } : { event: e, days: 0, state: 'now', day: 1 - days, total: daysUntil(e.start, lastDay(e)) + 1 };
}
// The event a match day belongs to (the match tracker keeps matches of any event on the calendar).
export const eventOn = (day, title = '') => (isDay(day) ? LIST.filter((e) => !e.month && e.start <= day && lastDay(e) >= day).sort((a, b) => (b.titles.includes(title) - a.titles.includes(title)))[0] || null : null);
// Events that are over, newest first: what a review can be written for.
export const playedEvents = (asOf, titles = null) => LIST.filter((e) => !e.month && !e.reported && e.end && e.end < asOf && (!titles || e.titles.some((t) => titles.includes(t)))).sort((a, b) => b.end.localeCompare(a.end));
// The events a match can be entered for: the title's own events with published days, the current or next one first,
// then the last one played (late results).
export function matchEvents(asOf, title) {
  const mine = LIST.filter((e) => !e.month && !e.reported && e.titles.includes(title));
  const ahead = mine.filter((e) => lastDay(e) >= asOf); const past = mine.filter((e) => lastDay(e) < asOf).reverse();
  return [...ahead, ...past];
}

// The last event played, while it is still news (60 days): { event, results: [[title, finish]] } for the titles asked
// for, best finish first. Null when there is none with results written down.
export function lastEvent(asOf, titles = null) {
  const e = LIST.filter((x) => x.results && lastDay(x) < asOf && daysUntil(lastDay(x), asOf) <= LAST_DAYS).sort((a, b) => lastDay(b).localeCompare(lastDay(a)))[0]; if (!e) return null;
  const order = Object.keys(FINISH); const results = Object.entries(e.results).filter(([t]) => !titles || titles.includes(t)).sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1]));
  return results.length ? { event: e, results } : null;
}

// Position (0-100) of a day on the line from asOf to the end of the calendar, for the season strip.
export function onLine(asOf, day) {
  const to = LIST.map(lastDay).sort().at(-1) || asOf; const span = Math.max(1, daysUntil(asOf, to));
  return Math.max(0, Math.min(100, (daysUntil(asOf, day) / span) * 100));
}
