// Weekly brief for the Head Coach and the BOD. Built only from operational records.
// It reports team-level counts; no individual wellbeing or health values ever appear in it. V1.64: in the reader's
// language, English or Indonesian; names, objectives and rule texts stay as the staff wrote them.

import { TITLES, owner } from './staff.js';
import { board as rivalBoard } from './competitors.js';
import { summary as scrimSummary } from './scrims.js';
import { teamDay } from './wellbeing.js';
import { countdown } from './season.js';
import { niceDay, niceRange } from './dates.js';
import { reportSummary, GAME_SPEC } from './reports.js';

export function weeklyBrief({ asOf, cycle, scrims, rivals, tiers, checkins, roster, rules, pending, plans = [], reports = null, lang = 'en', word = (s) => s }) {
  const T = (en, id) => (lang === 'id' ? id : en); const day = (iso) => (iso ? niceDay(iso, lang, asOf) : iso);
  const since = new Date(Date.parse(asOf) - 6 * 86400000).toISOString().slice(0, 10);
  const lines = [];
  lines.push(T(`# Timnas weekly brief, week ending ${day(asOf)}`, `# Hitungan mingguan Timnas, minggu sampai ${day(asOf)}`));
  const c = countdown(asOf); const ev = c?.event;
  const when = c && `(${niceRange(ev.start, ev.end || ev.start, lang, asOf)}, ${ev.place[lang] || ev.place.en}).`;
  lines.push(`${!c ? T('No event with confirmed dates on the season calendar.', 'Belum ada event dengan tanggal pasti di kalender musim.') : `${c.state === 'soon' ? T(`${c.days} day${c.days === 1 ? '' : 's'} to ${ev.short}`, `${c.days} hari menuju ${ev.short}`) : T(`${ev.short} is under way, day ${c.day} of ${c.total}`, `${ev.short} sedang berlangsung, hari ${c.day} dari ${c.total}`)} ${when}`} ${T('From the Performance Hub: counts only, no individual health data.', 'Dari Performance Hub: hanya hitungan, tanpa data kesehatan perorangan.')}`);
  lines.push('');
  lines.push(T('## By title', '## Per title'));
  lines.push(T('| Title | Owner | Objectives active / waiting | Sessions this week | Criterion met | Scrims / planned | Rivals with notes | Wellbeing check-in rate |', '| Title | PJ | Objektif aktif / menunggu | Sesi minggu ini | Kriteria tercapai | Scrim / direncanakan | Lawan dengan catatan | Tingkat check-in wellbeing |'));
  lines.push('|---|---|---|---|---|---|---|---|');
  const gaps = new Map(); const gap = (t, text) => gaps.set(t.id, [...(gaps.get(t.id) || []), text]);   // one line per title
  for (const t of TITLES) {
    const objs = cycle.filter((o) => o.title === t.id);
    const active = objs.filter((o) => ['accepted', 'modified'].includes(o.status)).length;
    const waiting = objs.filter((o) => o.status === 'proposed').length;
    const sess = objs.flatMap((o) => o.sessions).filter((s) => s.date >= since && s.date <= asOf);
    const met = sess.filter((s) => s.result === 'met').length;
    const sm = scrimSummary(scrims, t.id, asOf);
    const scrimWeek = sm.done.filter((s) => s.date >= since && s.date <= asOf).length;
    const rb = rivalBoard(t.id, rivals, tiers);
    const r = roster[t.id] || [];
    let checked = 0, possible = 0;
    for (let d = 0; d < 7; d++) { const iso = new Date(Date.parse(asOf) - d * 86400000).toISOString().slice(0, 10); const td = teamDay(r, iso, checkins, []); checked += td.done; possible += td.total; }
    lines.push(`| ${t.id} | ${owner(t.id).name} | ${active} / ${waiting} | ${sess.length} | ${sess.length ? `${met}/${sess.length}` : '—'} | ${scrimWeek} / ${sm.upcoming.length} | ${rb.covered}/${rb.field} | ${possible ? `${Math.round((checked / possible) * 100)}%` : T('no roster', 'belum ada roster')} |`);
    if (!active) gap(t, T(`no accepted objective${waiting ? ` (${waiting} waiting for ${owner(t.id).name})` : ''}`, `belum ada objektif yang diterima${waiting ? ` (${waiting} menunggu ${owner(t.id).name})` : ''}`));
    if (!scrimWeek) gap(t, T('no scrim logged this week', 'belum ada scrim tercatat minggu ini'));
    if (sm.overdue.length) gap(t, T(`${sm.overdue.length} scrim result${sm.overdue.length === 1 ? '' : 's'} not logged`, `${sm.overdue.length} hasil scrim belum dicatat`));
  }
  const repRows = [];
  if (reports) for (const t of TITLES) { const s = reportSummary(reports, t.id, asOf); if (!s.sessions) gap(t, T('no scrim report filed this week', 'belum ada laporan scrim minggu ini')); repRows.push([t, s]); }
  lines.push('');
  lines.push(T('## Needs attention', '## Perlu perhatian'));
  lines.push(...(gaps.size ? [...gaps].map(([t, xs]) => `- ${t}: ${xs.join('; ')}.`) : [T('- Nothing flagged.', '- Tidak ada.')]));
  if (reports) {
    lines.push(''); lines.push(T('## Scrim reports, last 7 days', '## Laporan scrim, 7 hari terakhir'));
    lines.push(T('| Title | Sessions | Result | Plan followed (1–5) | Last report | Next session starts from |', '| Title | Sesi | Hasil | Rencana diikuti (1–5) | Laporan terakhir | Sesi berikutnya dimulai dari |'));
    lines.push('|---|---|---|---|---|---|');
    for (const [t, s] of repRows) {
      const pts = GAME_SPEC[t.id]?.mode === 'points';
      lines.push(`| ${t.id} | ${s.sessions} | ${s.sessions ? (pts ? T(`${s.points} pts in ${s.matches} ${GAME_SPEC[t.id].unit}`, `${s.points} poin dalam ${s.matches} ${GAME_SPEC[t.id].unit === 'races' ? 'balapan' : 'pertandingan'}`) : `${s.won}-${s.lost}${s.drawn ? `-${s.drawn}` : ''}`) : '—'} | ${s.progress ?? '—'}${s.trend === 'up' ? ' ↑' : s.trend === 'down' ? ' ↓' : ''} | ${s.last ? day(s.last.date) : T('none', 'belum ada')} | ${s.carryOver ? s.carryOver.adjust.replace(/\|/g, '/') : '—'} |`);
    }
  }
  const main = Object.values(tiers).filter((x) => x.tier === 'main threat');
  if (main.length) { lines.push(''); lines.push(T('## Main threats (staff assessment)', '## Ancaman utama (penilaian staf)')); lines.push(...main.map((x) => `- ${x.title}: ${x.nation} — ${x.why} (${x.by})`)); }
  const atRisk = plans.flatMap((p) => p.goals.filter((g) => g.status === 'at risk').map((g) => T(`${p.title} · ${p.player}: ${g.area} goal at risk`, `${p.title} · ${p.player}: target ${g.area} terancam`)));
  if (atRisk.length) { lines.push(''); lines.push(T('## Player goals at risk', '## Target pemain yang terancam')); lines.push(...atRisk.map((x) => `- ${x}`)); }
  const prov = rules.filter((r) => r.status !== 'confirmed');
  lines.push(''); lines.push(T('## Rules not confirmed', '## Aturan yang belum pasti'));
  lines.push(...(prov.length ? prov.map((r) => `- ${lang === 'id' ? word(r.label) : r.label} (${r.title}): ${lang === 'id' ? word(r.status) : r.status} — ${r.version}`) : [T('- All confirmed.', '- Semua sudah pasti.')]));
  lines.push(''); lines.push(T('## Decisions pending', '## Keputusan yang ditunggu'));
  lines.push(...pending.map((p) => `- ${p}`));
  return lines.join('\n');
}
