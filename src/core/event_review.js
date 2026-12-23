// V1.64 the review of an event: one per team and event, written by that team's staff within two weeks, while people
// still remember. How it ended, what worked, what changes (each change with a name and a day), and what the next team
// has to know. The hub then asks whether the changes were done. Team level only: the work, never anybody's health.
import { eventById, playedEvents, daysUntil } from './season.js';
import { hasContactNumber } from './pii.js';
import { shiftDay, niceDay } from './dates.js';

const L = (en, id) => ({ en, id });
export const REVIEW_DAYS = 14;   // days after the last day of the event (check 20 of the roadmap)
export const LINES = 3;          // lines for what worked, and for what changes
export const GOALS = { above: L('Above our target', 'Di atas target'), met: L('As we targeted', 'Sesuai target'), below: L('Below our target', 'Di bawah target') };

const need = (c, m) => { if (!c) throw new Error(m); };
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const line = (s, n = 240) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n); need(!hasContactNumber(t), 'Remove phone or ID numbers from the review.'); return t; };

export const reviewId = (eventId, title) => `${eventId}--${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
export const dueOn = (event) => shiftDay(event.end, REVIEW_DAYS);

// x: { eventId, title, goal, path, worked: [text], change: [{ text, who, by }], next, by, at, done }. A draft may be
// incomplete; a finished review needs one line that worked and one change with a name and a day.
export function reviewRecord(prev, x) {
  const event = eventById(x.eventId); need(event, 'Pick an event.'); need(event.titles.includes(x.title), 'Pick a title.');
  need(String(x.by || '').trim(), 'Who wrote the review is required.');
  const worked = (x.worked || []).map((s) => line(s)).filter(Boolean).slice(0, LINES);
  const old = new Map((prev?.change || []).map((c) => [c.text, c]));
  const change = (x.change || []).map((c) => ({ text: line(c.text), who: line(c.who, 80), by: isDay(c.by) ? c.by : '' })).filter((c) => c.text).slice(0, LINES)
    .map((c) => (old.get(c.text)?.doneAt ? { ...c, doneAt: old.get(c.text).doneAt, doneBy: old.get(c.text).doneBy } : c));
  if (x.done) {
    need(worked.length, 'Write at least one thing that worked.');
    need(change.length, 'Write at least one thing that changes.');
    need(change.every((c) => c.who), 'Every change needs a name: who takes care of it?');
    need(change.every((c) => c.by), 'Every change needs a day: until when?');
  }
  const at = x.at || new Date().toISOString();
  return { id: reviewId(event.id, x.title), origin: 'operational', eventId: event.id, event: event.name, title: x.title, finish: event.results?.[x.title] || '',
    goal: GOALS[x.goal] ? x.goal : '', path: line(x.path, 300), worked, change, next: line(x.next, 600), status: x.done ? 'done' : 'draft', by: String(x.by).trim(), at,
    createdAt: prev?.createdAt || at, ...(x.done || prev?.doneAt ? { doneAt: prev?.doneAt || at } : {}) };
}
// One change marked as done, or open again.
export function tickChange(rec, i, { by, at = new Date().toISOString(), done = true }) {
  need(rec?.change?.[i], 'This change is not in the review any more.');
  return { ...rec, change: rec.change.map((c, k) => { if (k !== i) return c; const { doneAt, doneBy, ...rest } = c; return done ? { ...rest, doneAt: at, doneBy: by } : rest; }) };
}

// Where the reviews of one event stand, a row per team.
export function reviewBoard(event, reviews, titles, asOf) {
  const rows = titles.filter((t) => event.titles.includes(t)).map((title) => {
    const rec = reviews.find((r) => r.id === reviewId(event.id, title)) || null;
    return { title, rec, finish: event.results?.[title] || '', path: event.paths?.[title] || null, state: rec ? rec.status : 'none' };
  });
  const due = dueOn(event); const done = rows.filter((r) => r.state === 'done').length;
  return { event, rows, done, total: rows.length, due, left: daysUntil(asOf, due), late: asOf > due && done < rows.length };
}
// What the newest event still needs, for the Today page and the roadmap. Null once a newer event starts or 60 days passed.
export function reviewToDo(reviews, titles, asOf) {
  const event = playedEvents(asOf, titles)[0]; if (!event || daysUntil(event.end, asOf) > 60) return null;
  return reviewBoard(event, reviews, titles, asOf);
}
// Changes of finished reviews that nobody has marked as done, the earliest day first.
export const openChanges = (reviews, titles, asOf) => reviews.filter((r) => r.status === 'done' && titles.includes(r.title))
  .flatMap((r) => r.change.map((c, i) => ({ ...c, i, id: r.id, title: r.title, event: r.event, late: c.by < asOf }))).filter((c) => !c.doneAt).sort((a, b) => a.by.localeCompare(b.by));

// What the team's own reports already say, newest first and each line once, so nobody types it a second time.
export function reportLines(reports, title, { until, days = 60, max = 6 } = {}) {
  const mine = reports.filter((r) => r.title === title && (!until || (r.date <= until && r.date >= shiftDay(until, -days)))).sort((a, b) => b.date.localeCompare(a.date));
  const pick = (k) => { const seen = new Set(); return mine.map((r) => ({ text: String(r[k] || '').trim(), date: r.date })).filter((x) => { const key = x.text.toLowerCase(); if (x.text.length < 4 || seen.has(key)) return false; seen.add(key); return true; }).slice(0, max); };
  return { worked: pick('worked'), change: pick('adjust'), n: mine.length };
}

// For the staff group. Names stay in the hub: a message in a group is easily passed on.
export function reviewText(rec, lang = 'en') {
  const T = (en, id) => (lang === 'id' ? id : en); const li = (xs) => xs.map((x) => `- ${x}`);
  return [`*${T('Event review', 'Evaluasi event')}: ${rec.title}, ${rec.event}*`, ...(rec.path ? [rec.path] : []), ...(rec.goal ? [`${T('Against our target', 'Dibanding target')}: ${GOALS[rec.goal][lang === 'id' ? 'id' : 'en'].toLowerCase()}`] : []),
    ...(rec.worked.length ? ['', `${T('What worked', 'Yang berhasil')}:`, ...li(rec.worked)] : []),
    ...(rec.change.length ? ['', `${T('What changes', 'Yang diubah')}:`, ...li(rec.change.map((c) => `${c.text}${c.by ? ` (${T('by', 'paling lambat')} ${niceDay(c.by, lang)})` : ''}`))] : []),
    ...(rec.next ? ['', `${T('For the next team', 'Untuk tim berikutnya')}: ${rec.next}`] : []), '', T('Who takes care of what is in the hub.', 'Penanggung jawabnya ada di hub.')].join('\n');
}
