// V1.64 the weekly summary for leadership, one page. The figures come from the week's records; the Head Coach writes one
// sentence about the week and, only where it helps, a few words per team, what needs attention and what comes next. The
// AI may write a first version, a person always publishes. Team level only: no athlete's wellbeing, no win chances.
import { weekDays, weekStatus } from './week_check.js';
import { GAME_SPEC, lastResults, reportSummary } from './reports.js';
import { titleQuality } from './practice_quality.js';
import { daysUntil, nextEvent } from './season.js';
import { localDay, niceDay, niceRange, shiftDay } from './dates.js';

export const LIMIT = { headline: 140, line: 90, item: 110, items: 3 };   // what fits on one A4 page, with every field full
export const TIGHT = 3;   // more team lines than this: the rows move closer together
export const EVENT_SOON = 45;   // an event this many days away is suggested for "next week"
export const QUALITY_DROP = 10; // points of practice quality lost in a week that are worth telling

export const summaryId = (weekEnding) => `BR-${weekEnding}`;
// Monday to Thursday one writes about the week that ended, from Friday on about the week that is ending.
export function currentWeek(today = localDay()) { const w = weekDays(today); return w.left <= 2 ? w.to : shiftDay(w.from, -1); }
export const weekList = (today = localDay(), n = 8) => { const w = weekDays(today).to; return Array.from({ length: n }, (_, i) => shiftDay(w, -7 * i)); };
// The published summary of a week. Older ones carry the day they were written on instead of the Sunday.
export const briefOf = (briefs, weekEnding) => (briefs || []).filter((b) => b.status === 'published' && b.weekEnding > shiftDay(weekEnding, -7) && b.weekEnding <= weekEnding)
  .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))[0] || null;

const full = (state) => ({ titles: [], reports: [], scrims: [], cycle: [], matches: [], cards: {}, reviews: [], rosterChecks: [], rosters: {}, on: {}, ...state });
export function weekFigures(state, weekEnding, today = localDay()) {
  const s = full(state); const asOf = weekEnding < today ? weekEnding : today; // The week's own days, Monday to now, like the results beside it; compared with the whole week before.
  const mon = shiftDay(weekEnding, -6); const pq = s.titles.map((t) => { const now = titleQuality(t, s, mon, asOf, today); const prev = titleQuality(t, s, shiftDay(mon, -7), shiftDay(mon, -1), today); return { ...now, change: now.score != null && prev.score != null && !now.lowSample && !prev.lowSample ? now.score - prev.score : null }; });
  return s.titles.map((title) => {
    const sm = reportSummary(s.reports, title, weekEnding); const q = pq.find((r) => r.title === title); const mode = GAME_SPEC[title].mode;
    const next = s.matches.filter((m) => m.title === title && m.date > weekEnding && !m.result).sort((a, b) => a.date.localeCompare(b.date))[0];
    return { title, mode, sessions: sm.sessions, won: sm.won, lost: sm.lost, drawn: sm.drawn, points: sm.points, matches: sm.matches, ...(GAME_SPEC[title].unit === 'races' ? { races: true } : {}), q: q?.score ?? null, change: q?.change ?? null,
      last: lastResults(s.reports.filter((r) => r.date <= weekEnding), title).map((x) => (x.k === 'p' ? x.points : x.k)), next: next ? { date: next.date, opponent: next.opponent } : null };
  });
}
export const resultText = (f, lang = 'id') => (!f.sessions ? '' : f.mode === 'points' ? (lang === 'id' ? `${f.points} poin, ${f.matches} ${f.races ? 'balapan' : 'match'}` : `${f.points} pts, ${f.matches} ${f.races ? 'races' : 'matches'}`) : `${f.won}-${f.lost}${f.drawn ? `-${f.drawn}` : ''}`);

// ---------- ready sentences, one tap each ----------
const L = (en, id) => ({ en, id });
const names = (xs, and, many) => (xs.length > 3 ? `${xs.length} ${many}` : xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${and} ${xs.at(-1)}` : xs[0]);
const both = (xs, f) => L(f(names(xs, 'and', 'teams')), f(names(xs, 'dan', 'tim')));
export function attentionIdeas(state, figures, today = localDay()) {
  const s = full(state); const out = []; const day = (iso) => L(niceDay(iso, 'en', today), niceDay(iso, 'id', today));
  const none = figures.filter((f) => !f.sessions).map((f) => f.title); const N = none.length && both(none, (x) => x);
  if (N) out.push(L(`No session reported this week: ${N.en}.`, `Belum ada sesi yang dilaporkan minggu ini: ${N.id}.`));
  for (const f of figures) if (f.change != null && f.change <= -QUALITY_DROP) out.push(L(`${f.title}: practice quality fell to ${f.q} (${f.change}).`, `${f.title}: kualitas latihan turun ke ${f.q} (${f.change}).`));
  const open = s.titles.flatMap((t) => weekStatus(t, s, today).open.map((o) => ({ ...o, title: t }))); const of = (k) => open.filter((o) => o.k === k);
  for (const c of of('card')) out.push(L(`${c.title}: no approved opponent card yet for ${c.opponent}, ${day(c.date).en}.`, `${c.title}: kartu lawan ${c.opponent} (${day(c.date).id}) belum disetujui.`));
  const rv = of('review'); if (rv.length) { const x = both(rv.map((o) => o.title), (y) => y); out.push(L(`Review of ${rv[0].event} not written yet: ${x.en}.`, `Evaluasi ${rv[0].event} belum ditulis: ${x.id}.`)); }
  const ro = of('roster'); if (ro.length) { const x = both(ro.map((o) => o.title), (y) => y); out.push(L(`Roster not confirmed: ${x.en}.`, `Roster belum dikonfirmasi: ${x.id}.`)); }
  return out.filter((x) => Math.max(x.en.length, x.id.length) <= LIMIT.item).slice(0, 6);
}
export function nextIdeas(state, weekEnding, today = localDay()) {
  const s = full(state); const out = []; const day = (iso) => L(niceDay(iso, 'en', today), niceDay(iso, 'id', today));
  const e = nextEvent(shiftDay(weekEnding, 1), s.titles.length ? s.titles : null); const d = e && daysUntil(weekEnding, e.start);
  if (e && d <= EVENT_SOON) out.push(d > 0 ? L(`${e.name} starts on ${day(e.start).en}, ${d} days after this week.`, `${e.name} mulai ${day(e.start).id}, ${d} hari setelah minggu ini.`) : L(`${e.name} is on, until ${day(e.end || e.start).en}.`, `${e.name} sedang berlangsung, sampai ${day(e.end || e.start).id}.`));
  for (const m of s.matches.filter((x) => s.titles.includes(x.title) && !x.result && x.date > weekEnding && x.date <= shiftDay(weekEnding, 14)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)) out.push(L(`${m.title} vs ${m.opponent}, ${day(m.date).en}.`, `${m.title} vs ${m.opponent}, ${day(m.date).id}.`));
  const plan = s.scrims.filter((x) => s.titles.includes(x.title) && x.status === 'planned' && x.date > weekEnding && x.date <= shiftDay(weekEnding, 7)); const n = [...new Set(plan.map((x) => x.title))];
  if (plan.length) { const x = both(n, (y) => y); out.push(L(`${plan.length} ${plan.length === 1 ? 'session' : 'sessions'} planned: ${x.en}.`, `${plan.length} sesi sudah direncanakan: ${x.id}.`)); }
  return out.filter((x) => Math.max(x.en.length, x.id.length) <= LIMIT.item);
}

// ---------- the record ----------
export function summaryRecord(old, { weekEnding, headline, lines = {}, attention = [], nextWeek = [], figures = [], by, at = new Date().toISOString(), ai = false }) {
  const clean = (t, max) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); if (s.length > max) throw new Error(`Too long for one page: "${s.slice(0, 30)}…". At most ${max} characters.`); return s; };
  const items = (xs) => xs.map((t) => clean(t, LIMIT.item)).filter(Boolean).slice(0, LIMIT.items).map((text) => ({ text, ok: true }));
  const head = clean(headline, LIMIT.headline); if (!head) throw new Error('Write one sentence about the week first.');
  return { id: old?.id || summaryId(weekEnding), origin: 'operational', status: 'published', weekEnding: old?.weekEnding || weekEnding, headline: { text: head, ok: true },
    titles: figures.map((f) => ({ title: f.title, text: clean(lines[f.title], LIMIT.line), ok: true })).filter((x) => x.text), attention: items(attention), nextWeek: items(nextWeek), figures,
    by: old?.by || by, at: old?.at || at, publishedBy: by, publishedAt: at, ...(ai ? { ai: true } : {}) };
}
// The same page as a message.
export function summaryText(rec, figures, { lang = 'id', weekEnding = rec.weekEnding, asOf = localDay() } = {}) {
  const id = lang === 'id'; const T = (en, i) => (id ? i : en); const line = (t) => rec.titles?.find((x) => x.title === t)?.text;
  const part = (head, xs) => (xs?.length ? ['', `*${head}*`, ...xs.map((x) => `• ${x.text}`)] : []);
  return [`*${T('Weekly summary', 'Ringkasan mingguan')}, ${niceRange(shiftDay(weekEnding, -6), weekEnding, id ? 'id' : 'en', asOf)}*`, rec.headline.text, '',
    ...figures.map((f) => `• *${f.title}*: ${f.sessions ? `${f.sessions} ${T(f.sessions === 1 ? 'session' : 'sessions', 'sesi')}, ${resultText(f, id ? 'id' : 'en')}` : T('no session reported', 'belum ada sesi')}${line(f.title) ? `. ${line(f.title)}` : ''}`),
    ...part(T('Needs attention', 'Perlu perhatian'), rec.attention), ...part(T('Next week', 'Minggu depan'), rec.nextWeek)].join('\n');
}
// My day of whoever publishes: the week still without its page, once there is something to write about.
export function summaryDue(briefs, reports, today = localDay()) {
  const week = currentWeek(today); if (briefOf(briefs, week) || !(reports || []).some((r) => r.date > shiftDay(week, -7) && r.date <= week)) return null;
  const past = daysUntil(week, today); return { week, level: past > 1 ? 'now' : past >= 0 ? 'today' : 'week' };
}
