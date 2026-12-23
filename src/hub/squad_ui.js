// V1.63 squad parts, shared by the Main dashboard, the title pages and My day: the season line, the squad board (one row
// per national team), the team header, a team's last five sessions and its week. What the leading football and
// basketball hubs open with (docs/HUB_V1_63.md), drawn from the records the staff already keep: nothing new to type,
// team level only, no scores of people and no win chances. Text is written here in both languages.
import { MONO } from './icons.js';
import { countdown, upcomingEvents, onLine, lastEvent, ANNOUNCED, FINISH } from '../core/season.js';
import { MONTHS, niceDay, niceRange, shiftDay, weekdayOf } from '../core/dates.js';
import { headCoachOf } from '../core/people.js';
import { round } from '../core/stats.js';
// The mark on every practice quality bar: a reference line, not a grade; the Head Coach decides whether it stays.
import { PQ_TARGET } from '../core/milestones.js';

// A label on the season line is this wide, in % of the line at its narrowest (900px, see .sn-line in index.html).
const LABEL_W = 13.2;

// Which way each label hangs from its point, so that no two overlap: worked out from the right, since the last ones
// have to stay inside the line.
export function placeLabels(xs, w = LABEL_W) {
  const out = []; let free = 100;
  for (let i = xs.length - 1; i >= 0; i--) {
    const end = xs[i] + w > free && xs[i] - w >= 0; out[i] = end;
    free = end ? xs[i] - w : xs[i];
  }
  return out;
}
// A team's last n sessions, oldest first: { k: 'w' | 'd' | 'l' | 'p', points?, date, partner, result }.
export function lastResults(reports, title, n = 5) {
  return reports.filter((r) => r.title === title && r.result).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))).slice(-n)
    .map((r) => { const R = r.result; const base = { date: r.date, partner: r.partner };
      return R.mode === 'points' ? { ...base, k: 'p', points: R.played ? round(R.points / R.played, 1) : null, result: `${R.points} / ${R.played}` }
        : { ...base, k: R.won > R.lost ? 'w' : R.won < R.lost ? 'l' : 'd', result: `${R.won}-${R.lost}${R.drawn ? `-${R.drawn}` : ''}` }; });
}
// Sessions a day over the last seven days: reports, plus sessions held without one (a session with its report counts once).
export function weekOf(title, { reports = [], scrims = [] }, asOf) {
  const linked = new Set(reports.map((r) => r.scrimId).filter(Boolean));
  const days = [...reports.filter((r) => r.title === title).map((r) => r.date), ...scrims.filter((s) => s.title === title && s.status === 'done' && !linked.has(s.id) && !s.dailyReport?.fromReport).map((s) => s.date)];
  return Array.from({ length: 7 }, (_, i) => shiftDay(asOf, i - 6)).map((day) => ({ day, n: days.filter((d) => d === day).length }));
}

export function squadUi({ S, esc, tag, reviewLine = () => '' }) {
  const T = (en, id) => (S.lang === 'id' ? id : en);
  const day = (iso) => niceDay(iso, S.lang);
  const place = (e) => esc(T(e.place.en, e.place.id));
  const when = (e) => (e.month ? `${MONTHS[S.lang === 'id' ? 'id' : 'en'][+e.start.slice(5, 7) - 1]} ${e.start.slice(0, 4)}` : e.end ? niceRange(e.start, e.end, S.lang) : T(`from ${day(e.start)}`, `mulai ${day(e.start)}`));
  const eventTitles = (e) => (e.titles.length >= 7 ? T('All titles', 'Semua title') : e.titles.join(', '));

  // How the last event went, and what is announced without a date: the line under the season.
  function past(asOf, titles) {
    const l = lastEvent(asOf, titles); const soon = ANNOUNCED.filter((e) => !titles || e.titles.some((t) => titles.includes(t)));
    // For the whole squad only the medals; a title's own staff see how their team finished.
    const MEDAL = ['gold', 'silver', 'bronze']; const shown = l ? l.results.filter(([, f]) => titles || MEDAL.includes(f)) : [];
    const fin = ([title, f]) => `<span class="tag${MEDAL.includes(f) ? ` medal ${f}` : ' v-none'}">${esc(title)}: ${esc(T(FINISH[f].en, FINISH[f].id))}</span>`;
    if (!l && !soon.length) return '';
    return `<div class="sn-last">${l ? `<div><span>${T('Last event', 'Event terakhir')}: <b>${esc(l.event.name)}</b>${!titles ? `, ${esc(T(l.event.overall.en, l.event.overall.id))}` : ''}</span>${shown.map(fin).join('')}${reviewLine(titles)}</div>` : ''}
      ${soon.length ? `<span class="note">${T('Announced, no dates yet', 'Sudah diumumkan, belum bertanggal')}: ${soon.map((e) => `${esc(e.name)} (${place(e)})`).join(', ')}</span>` : ''}</div>`;
  }
  // The season: the next event with its countdown, and every event after it on one line, spaced by real time.
  function season(asOf, titles = null) {
    const list = upcomingEvents(asOf, titles); const c = countdown(asOf, titles);
    if (!list.length) return `<section class="season" data-no-tr><div class="sn-top"><div><div class="sn-n">${T('No event on the calendar', 'Belum ada event di kalender')}</div><span class="note">${T('Add the next one to the season calendar.', 'Tambahkan event berikutnya ke kalender musim.')}</span></div></div></section>`;
    const pos = (e) => onLine(asOf, e.month ? e.end : e.start < asOf ? asOf : e.start);
    const xs = list.map(pos); const flip = placeLabels(xs);
    const months = []; for (let y = +asOf.slice(0, 4), m = +asOf.slice(5, 7) + 1; ; m++) {
      if (m > 12) { m = 1; y++; } const first = `${y}-${String(m).padStart(2, '0')}-01`; if (first > (list.at(-1).end || list.at(-1).start) || months.length > 36) break;
      const x = onLine(asOf, first); if (x > 4 && x < 99) months.push(`<i style="left:${x.toFixed(1)}%" data-m="${MONTHS[S.lang === 'id' ? 'id' : 'en'][m - 1]}"></i>`);
    }
    const head = c ? `<div><div class="sn-n">${esc(c.event.name)}</div><span class="note">${esc(when(c.event))}, ${place(c.event)}. ${esc(eventTitles(c.event))}.</span></div>
      <div class="sn-days">${c.state === 'now' ? `<span>${T('Day', 'Hari')}</span><b>${c.day}</b><span>${T(`of ${c.total}`, `dari ${c.total}`)}</span>` : `<b>${c.days}</b><span>${T(`day${c.days === 1 ? '' : 's'} to go`, 'hari lagi')}</span>`}</div>`
      : `<div><div class="sn-n">${T('Next event not dated yet', 'Event berikutnya belum bertanggal')}</div><span class="note">${esc(titles?.length === 1 ? T(`Nothing with confirmed days for ${titles[0]}. What is announced so far:`, `Belum ada tanggal pasti untuk ${titles[0]}. Yang sudah diumumkan:`) : T('What is announced so far:', 'Yang sudah diumumkan:'))}</span></div>`;
    return `<section class="season" data-no-tr aria-label="${T('Season', 'Musim')}"><div class="sn-top">${head}</div>
      <ol class="sn-line"><li class="sn-axis" aria-hidden="true"><i class="t0" data-m="${T('Today', 'Hari ini')}"></i>${months.join('')}</li>
      ${list.map((e, i) => `<li class="${[c && e === c.event ? 'next' : '', flip[i] ? 'end' : ''].filter(Boolean).join(' ')}" style="--x:${xs[i].toFixed(1)}%"${T(e.note.en, e.note.id) ? ` title="${esc(T(e.note.en, e.note.id))}"` : ''}><div><b>${esc(e.short)}</b><span class="note">${esc(eventTitles(e) || T('Titles not announced', 'Title belum diumumkan'))}</span></div><span class="d">${esc(when(e))}${e.reported ? `<span class="note">${T('one source only', 'baru satu sumber')}</span>` : ''}</span></li>`).join('')}</ol>${past(asOf, titles)}</section>`;
  }

  const LETTER = () => ({ w: T('W', 'M'), d: T('D', 'S'), l: T('L', 'K') });
  function last5(title) {
    const xs = lastResults(S.reports, title); const n = (k) => xs.filter((x) => x.k === k).length; const L = LETTER();
    const say = !xs.length ? T('No session reported yet', 'Belum ada sesi yang dilaporkan')
      : xs[0].k === 'p' ? T(`Points per match, last ${xs.length} sessions, newest last`, `Poin per match, ${xs.length} sesi terakhir, terbaru di kanan`)
        : T(`Last ${xs.length} sessions, newest last: won ${n('w')}, drawn ${n('d')}, lost ${n('l')}`, `${xs.length} sesi terakhir, terbaru di kanan: menang ${n('w')}, seri ${n('d')}, kalah ${n('l')}`);
    return `<span class="last5" role="img" aria-label="${esc(say)}">${'<i class="o"></i>'.repeat(Math.max(0, 5 - xs.length))}${xs.map((x) => `<i class="${x.k}" title="${esc(`${day(x.date)} vs ${x.partner}: ${x.result}`)}">${x.k === 'p' ? x.points ?? '–' : L[x.k]}</i>`).join('')}</span>`;
  }
  function week(title, asOf) {
    const W = weekOf(title, S, asOf); const on = W.filter((x) => x.n).length;
    return `<span class="wk" role="img" aria-label="${esc(T(`Practised on ${on} of the last 7 days`, `Latihan di ${on} dari 7 hari terakhir`))}">${W.map((x) => `<i class="${x.n > 1 ? 'on x2' : x.n ? 'on' : ''}" title="${esc(`${day(x.day)}: ${x.n} ${T(`session${x.n === 1 ? '' : 's'}`, 'sesi')}`)}">${weekdayOf(x.day, S.lang)[0]}</i>`).join('')}</span>`;
  }
  const meter = (v, label) => `<span class="meter" role="img" aria-label="${esc(label)}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i><u style="left:${PQ_TARGET}%"></u></span>`;

  // One row per national team. rows: { title, href, trendHref, record, sessions, progress, q: { score, change }, trend (html), next, overdue }.
  function board(rows, asOf) {
    const H = { last: T('Last five', 'Lima terakhir'), week: T('Last 7 days', '7 hari terakhir'), plan: T('Plan followed', 'Rencana diikuti'), q: T('Practice quality', 'Kualitas latihan'), tr: T('Results trend', 'Tren hasil'), next: T('Next match', 'Laga berikutnya'), od: T('Overdue', 'Terlambat') };
    // On a phone a row becomes a card: data-l is the label above each value, and an empty value is left out (.nil).
    const none = '<span class="note">—</span>'; const cell = (k, html, cls = '') => `<td data-l="${esc(H[k])}"${cls ? ` class="${cls}"` : ''}>${html}</td>`;
    const row = (r) => `<tr><td><a href="${esc(r.href)}" data-mono="${MONO[r.title] || ''}"><b>${esc(r.title)}</b></a></td>
      ${cell('last', last5(r.title), 'f5')}
      ${cell('week', `${week(r.title, asOf)}<span class="wkr">${r.sessions ? `<b>${esc(r.record)}</b>` : `<span class="note">${T('no report', 'belum ada laporan')}</span>`}</span>`, 'w')}
      ${cell('plan', r.progress != null ? `${r.progress}/5` : none, `n${r.progress != null ? '' : ' nil'}`)}
      ${cell('q', r.q.score == null ? none : `<span class="q"><a href="#staff-quality"><b>${r.q.score}</b></a>${r.q.change != null ? `<span class="note">${r.q.change > 0 ? '▲' : r.q.change < 0 ? '▼' : '='}${Math.abs(r.q.change)}</span>` : '<span></span>'}${meter(r.q.score, T(`Practice quality ${r.q.score} of 100, proposed target ${PQ_TARGET}`, `Kualitas latihan ${r.q.score} dari 100, target usulan ${PQ_TARGET}`))}</span>`, 'qc')}
      ${cell('tr', r.trend ? `<a href="${esc(r.trendHref)}">${r.trend}</a>` : none, /v-(better|worse)/.test(r.trend) ? '' : 'nil')}
      ${cell('next', r.next ? `<span class="nx">${esc(day(r.next.date))}</span><span class="note">vs ${esc(r.next.opponent)}</span>` : none, r.next ? '' : 'nil')}
      ${cell('od', r.overdue ? tag('c-Blocked', String(r.overdue)) : '0', `n${r.overdue ? '' : ' nil'}`)}</tr>`;
    return `<div class="tw" data-no-tr><table class="squad"><thead><tr><th>${T('Team', 'Tim')}</th><th>${H.last}</th><th>${H.week}</th><th class="n">${H.plan}</th><th>${H.q}</th><th>${H.tr}</th><th>${H.next}</th><th class="n">${H.od}</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>`;
  }

  // The top of every page of a title: which team this is, how it has been going, and what it is preparing for.
  function teamHead(title, asOf) {
    const c = countdown(asOf, [title]); const coach = headCoachOf(title);
    return `<section class="teamhead" data-no-tr aria-label="${esc(title)}"><div class="th-id"><span class="crest" data-mono="${MONO[title] || ''}" aria-hidden="true"></span><div><div class="th-n">${esc(title)}</div>${coach ? `<div class="th-c">${T('Coach', 'Pelatih')} ${esc(coach.name)}</div>` : ''}</div></div>
      <div class="th-k">${T('Last five', 'Lima terakhir')}${last5(title)}</div>
      <div class="th-k th-w">${T('Last 7 days', '7 hari terakhir')}${week(title, asOf)}</div>
      ${c ? `<div class="th-k">${esc(c.event.short)}<b>${c.state === 'now' ? T(`Day ${c.day} of ${c.total}`, `Hari ${c.day} dari ${c.total}`) : T(`${c.days} day${c.days === 1 ? '' : 's'}`, `${c.days} hari`)}</b></div>` : ''}</section>`;
  }
  return { season, board, teamHead, last5, week, meter, when };
}
