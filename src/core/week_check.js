// V1.64 the week of a team, Monday to Sunday (WIB): what is written and what is still open, from the records the staff
// already keep. It feeds the coach's own line on My day and the reminder the Head Coach copies into a team's WhatsApp
// group on Sunday evening. Team level: it counts records and names no one.
import { shiftDay, niceDay, niceRange, localDay } from './dates.js';
import { sessionLoad } from './load.js';
import { rosterState } from './roster_check.js';
import { reviewToDo, openChanges } from './event_review.js';
import { daysUntil, seaTitles, eventOn } from './season.js';
import { isRival } from './matchday.js';
import { NATIONS_ID } from './nations.js';
import { REPORTS_A_WEEK, CARD_DAYS } from './targets.js';

export function weekDays(asOf) {
  const wd = (new Date(`${asOf}T00:00:00Z`).getUTCDay() + 6) % 7; const from = shiftDay(asOf, -wd);
  return { from, to: shiftDay(from, 6), left: 6 - wd };
}
// state: { reports, scrims, reviews, rosterChecks, rosters, matches, cards, on: { reviews } }. Every line of `open` is
// { k, n, … }: k says what it is, the screen and the message write the words.
export function weekStatus(title, state = {}, asOf = localDay()) {
  const s = { reports: [], scrims: [], reviews: [], rosterChecks: [], rosters: {}, matches: [], cards: {}, on: {}, ...state };
  const W = weekDays(asOf); const mine = s.reports.filter((r) => r.title === title && r.date >= W.from && r.date <= W.to);
  // Four reports a week are asked of the SEA Games titles only (check 7 of the roadmap); the others are counted, not chased.
  // Nor in the week of its own event: the team plays matches then, not scrims (V1.65).
  const event = eventOn(asOf, title); const away = event?.titles.includes(title) ? event : null; const want = !away && seaTitles().includes(title) ? REPORTS_A_WEEK : null; const open = [];
  if (want && mine.length < want) open.push({ k: 'reports', n: want - mine.length });
  const late = s.scrims.filter((x) => x.title === title && x.status === 'planned' && x.date < asOf && x.date >= shiftDay(asOf, -14)).length; if (late) open.push({ k: 'results', n: late });
  const bare = mine.filter((r) => sessionLoad(r) == null).length; if (bare) open.push({ k: 'load', n: bare });
  const card = s.matches.filter((m) => m.title === title && isRival(m.opponent) && !m.result && m.date >= asOf && daysUntil(asOf, m.date) <= CARD_DAYS + 7).sort((a, b) => a.date.localeCompare(b.date)).find((m) => s.cards[`${m.title}|${m.opponent}`]?.status !== 'approved');
  if (card) open.push({ k: 'card', n: 1, opponent: card.opponent, date: card.date });
  if (s.on.reviews) {
    const R = reviewToDo(s.reviews, [title], asOf); if (R && R.rows[0]?.state !== 'done') open.push({ k: 'review', n: 1, event: R.event.name, due: R.due, late: R.late });
    const ch = openChanges(s.reviews, [title], asOf).filter((c) => c.by <= W.to).length; if (ch) open.push({ k: 'changes', n: ch });
    if (['none', 'changed', 'old'].includes(rosterState(s.rosterChecks.find((c) => c.title === title), s.rosters[title], asOf).state)) open.push({ k: 'roster', n: 1 });
  }
  return { title, ...W, reports: mine.length, want, away: away?.short || '', open };
}

const L = (en, id) => ({ en, id }); const pl = (n, one, many) => (n === 1 ? one : many);
// One open point in words, for the screen and the message.
export function openText(o, asOf) {
  const d = (iso) => L(niceDay(iso, 'en', asOf), niceDay(iso, 'id', asOf));
  return { reports: () => L(`${o.n} more scrim ${pl(o.n, 'report', 'reports')}`, `${o.n} laporan scrim lagi`), results: () => L(`${o.n} ${pl(o.n, 'session', 'sessions')} without a result`, `${o.n} sesi belum ada hasilnya`),
    load: () => L(`${o.n} ${pl(o.n, 'report', 'reports')} without minutes and effort`, `${o.n} laporan belum ada menit dan usahanya`), card: () => L(`Opponent card for ${o.opponent}, match on ${d(o.date).en}`, `Kartu lawan ${NATIONS_ID[o.opponent] || o.opponent}, laga ${d(o.date).id}`),
    review: () => L(`Review of ${o.event}, ${o.late ? 'was due' : 'due'} ${d(o.due).en}`, `Evaluasi ${o.event}, batas${o.late ? 'nya' : ''} ${d(o.due).id}`), changes: () => L(`${o.n} agreed ${pl(o.n, 'change', 'changes')} from the review`, `${o.n} perubahan dari evaluasi event`),
    roster: () => L('Confirm the roster', 'Konfirmasi roster') }[o.k]();
}
// The message for one team's group.
export function weekMessage(w, { lang = 'id', asOf = localDay(), link = '', focus = '' } = {}) {
  const id = lang === 'id'; const T = (en, i) => (id ? i : en);
  const count = w.want ? `${w.reports >= w.want ? '✅' : '⬜'} ${T(`Scrim reports: ${w.reports} of ${w.want}`, `Laporan scrim: ${w.reports} dari ${w.want}`)}` : `${T('Scrim reports this week', 'Laporan scrim minggu ini')}: ${w.reports}`;
  const rest = w.open.filter((o) => o.k !== 'reports').map((o) => `⬜ ${openText(o, asOf)[id ? 'id' : 'en']}`);
  return [`*${w.title}, ${T('week of', 'minggu')} ${niceRange(w.from, w.to, id ? 'id' : 'en', asOf)}*`, count, ...rest, ...(w.open.length ? [] : [T('Everything is in. Thank you.', 'Semua sudah masuk. Terima kasih.')]), ...(focus ? [`🎯 ${focus}`] : []), ...(w.open.length && link ? ['', link] : [])].join('\n');
}
// One line per team, for the coaches' group.
export function weekSummary(ws, { lang = 'id', asOf = localDay() } = {}) {
  const id = lang === 'id'; const T = (en, i) => (id ? i : en); if (!ws.length) return '';
  return [`*${T('Week of', 'Minggu')} ${niceRange(ws[0].from, ws[0].to, id ? 'id' : 'en', asOf)}*`, ...ws.map((w) => `${w.open.length ? '⬜' : '✅'} ${w.title}: ${w.want ? T(`${w.reports} of ${w.want} reports`, `${w.reports} dari ${w.want} laporan`) : T(`${w.reports} ${pl(w.reports, 'report', 'reports')}`, `${w.reports} laporan`)}${(() => { const o = w.open.filter((x) => x.k !== 'reports').length; return o ? T(`, ${o} more ${pl(o, 'point', 'points')} open`, `, ${o} hal lain belum selesai`) : ''; })()}`)].join('\n');
}
