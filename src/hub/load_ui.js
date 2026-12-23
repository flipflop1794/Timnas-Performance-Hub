// V1.64 training load on the scrim report pages (src/core/load.js): two taps at the end of the form, a chart of the last
// 14 days, the last eight weeks on the Trends page. Team level, as the coach saw it. Text in both languages here.
import { QUICK_MINUTES, MIN_MINUTES, MAX_MINUTES, EFFORT, sessionLoad, loadBetween, weeklyLoad, loadChange } from '../core/load.js';
import { niceDay, niceRange, shiftDay } from '../core/dates.js';

export function loadUi({ S, esc, today, trendSvg, fill }) {
  const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en');
  const big = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, S.lang === 'id' ? '.' : ',');
  const num = (n) => (n == null ? '—' : S.lang === 'id' ? String(n).replace('.', ',') : String(n));
  const state = () => ({ reports: S.reports, scrims: S.scrims });
  const word = (min, eff) => (eff ? `${eff}: ${EFFORT[eff][lang()]}.${min >= MIN_MINUTES ? ` ${T('Load', 'Beban')} ${big(min * eff)}.` : ''}` : T('1 is very easy, 5 is hard, 10 is maximal.', '1 sangat ringan, 5 berat, 10 maksimal.'));

  // The last part of the report form. dv: the value to show for a key (draft, then default).
  function field(fid, dv) {
    const min = dv('min'); const eff = Number(dv('eff')) || 0;
    return `<div class="field ld" data-no-tr role="group" aria-labelledby="rp-${fid}-ldl"><span id="rp-${fid}-ldl">${T('How long was it, and how hard for the team? (optional)', 'Berapa lama, dan seberapa berat untuk tim? (opsional)')}</span>
      <div class="ld-m"><label for="rp-${fid}-min"><input type="number" inputmode="numeric" min="${MIN_MINUTES}" max="${MAX_MINUTES}" id="rp-${fid}-min" value="${esc(min)}"> ${T('minutes', 'menit')}</label>
        <div class="chips">${QUICK_MINUTES.map((m) => `<button type="button" class="chip" data-ld-min="${m}" data-fid="${esc(fid)}" aria-pressed="${String(m) === String(min)}">${m}</button>`).join('')}</div></div>
      <input type="hidden" id="rp-${fid}-eff" value="${eff || ''}"><div class="seg ten" role="group" aria-label="${T('Effort, 1 to 10', 'Tingkat usaha, 1 sampai 10')}">${Object.keys(EFFORT).map((n) => `<button type="button" data-ld-eff="${n}" data-fid="${esc(fid)}" aria-pressed="${+n === eff}" title="${esc(EFFORT[n][lang()])}">${n}</button>`).join('')}</div>
      <p class="note" id="rp-${fid}-effw" aria-live="polite">${esc(word(+min, eff))}</p></div>`;
  }
  // The buttons follow the two boxes, whoever filled them (a tap, a kept draft, a planned session).
  function sync(root = document) {
    for (const h of root.querySelectorAll('.ld')) {
      const m = h.querySelector('input[type="number"]'); const e = h.querySelector('input[type="hidden"]'); if (!m || !e) continue;
      for (const b of h.querySelectorAll('[data-ld-min]')) b.setAttribute('aria-pressed', String(b.dataset.ldMin === m.value));
      for (const b of h.querySelectorAll('[data-ld-eff]')) b.setAttribute('aria-pressed', String(b.dataset.ldEff === e.value));
      h.querySelector('.note').textContent = word(Number(m.value), Number(e.value) || 0);
    }
  }
  function onClick(b) {
    const d = b.dataset; const on = b.getAttribute('aria-pressed') === 'true';
    if (d.ldMin) { fill(d.fid, { min: on ? '' : d.ldMin }); sync(); return true; }
    if (d.ldEff) { fill(d.fid, { eff: on ? '' : d.ldEff }); sync(); return true; }
    return false;
  }
  // "150 min, effort 7/10" on a report card.
  const short = (r) => [r.minutes && `${r.minutes} ${T('min', 'menit')}`, r.effort && `${T('effort', 'usaha')} ${r.effort}/10`].filter(Boolean).join(', ');

  // One more small chart beside result and plan: load by day.
  function dayChart(title, days) {
    const by = days.map((d) => { const xs = S.reports.filter((r) => r.title === title && r.date === d && sessionLoad(r) != null); return xs.length ? { load: xs.reduce((a, r) => a + sessionLoad(r), 0), minutes: xs.reduce((a, r) => a + r.minutes, 0), n: xs.length } : null; });
    if (!by.some(Boolean)) return '';
    const top = Math.max(500, ...by.filter(Boolean).map((x) => x.load)); const step = Math.ceil(top / 2 / 250) * 250;
    return trendSvg({ days, values: by.map((x) => x?.load ?? null), kind: 'bar', max: step * 2, ticks: [0, step, step * 2], fmt: big, label: T('Load by day (minutes × effort)', 'Beban per hari (menit × usaha)'), tip: (i) => `${niceDay(days[i], lang())}: ${T('load', 'beban')} ${big(by[i].load)}, ${by[i].minutes} ${T('min', 'menit')}` });
  }
  // The week in one line, for the team page.
  function line(title) {
    const w = loadBetween(title, state(), shiftDay(today(), -6), today()); if (!w.rated) return '';
    return `<p class="note" data-no-tr>${T(`Load ${big(w.load)}: ${big(w.minutes)} min at effort ${num(w.effort)} on average`, `Beban ${big(w.load)}: ${big(w.minutes)} menit dengan usaha rata-rata ${num(w.effort)}`)}${w.rated < w.sessions ? T(` (${w.rated} of ${w.sessions} sessions)`, ` (${w.rated} dari ${w.sessions} sesi)`) : ''}.</p>`;
  }
  // Trends page: the last eight weeks.
  function panel(title) {
    const W = weeklyLoad(title, state(), today()); const now = W.at(-1); const rated = W.filter((w) => w.rated); const c = loadChange(W);
    const head = `<h2>${T('Training load', 'Beban latihan')}</h2>`;
    if (!rated.length) return `<div class="panel" data-no-tr>${head}<p class="empty">${T('No session has its minutes and effort yet. They are two taps at the end of the scrim report.', 'Belum ada sesi yang diisi menit dan usahanya. Cukup dua ketukan di akhir laporan scrim.')}</p></div>`;
    const top = Math.max(1000, ...rated.map((w) => w.load)); const step = Math.ceil(top / 2 / 500) * 500;
    const say = c == null ? T('A comparison appears after four weeks with rated sessions.', 'Perbandingan muncul setelah empat minggu dengan sesi yang dinilai.')
      : c === 0 ? T('The same as the average of the three weeks before.', 'Sama dengan rata-rata tiga minggu sebelumnya.') : T(`${Math.abs(c)}% ${c > 0 ? 'more' : 'less'} than the average of the three weeks before.`, `${Math.abs(c)}% lebih ${c > 0 ? 'berat' : 'ringan'} dari rata-rata tiga minggu sebelumnya.`);
    return `<div class="panel" data-no-tr>${head}<div class="ld-p"><div>${trendSvg({ days: W.map((w) => w.to), values: W.map((w) => (w.rated ? w.load : null)), kind: 'bar', max: step * 2, ticks: [0, step, step * 2], fmt: big, wide: true, label: T('Load by week (minutes × effort)', 'Beban per minggu (menit × usaha)'),
      tip: (i) => `${niceRange(W[i].from, W[i].to, lang())}: ${T('load', 'beban')} ${big(W[i].load)}` })}</div>
      <div><p><b>${T('This week', 'Minggu ini')}</b>: ${now.rated ? T(`${big(now.minutes)} minutes at effort ${num(now.effort)} on average.`, `${big(now.minutes)} menit dengan usaha rata-rata ${num(now.effort)}.`) : T('no rated session.', 'belum ada sesi yang dinilai.')} ${now.rated ? say : ''}</p>
      <p class="note">${T(`${now.rated} of ${now.sessions} session${now.sessions === 1 ? '' : 's'} this week have both numbers.`, `${now.rated} dari ${now.sessions} sesi minggu ini punya kedua angkanya.`)}</p>
      <details class="howto"><summary>${T('How to read this', 'Cara membaca')}</summary><p class="note">${T('Minutes times effort, the way football and basketball staffs count training load. The effort is the coach\'s view of the whole team, not of a player. It says how much was asked, not how tired anybody is.', 'Menit dikali usaha, seperti staf sepak bola dan basket menghitung beban latihan. Usaha adalah penilaian pelatih untuk seluruh tim, bukan per pemain. Angkanya menunjukkan seberapa banyak yang diminta, bukan seberapa lelah seseorang.')}</p></details></div></div></div>`;
  }
  return { field, sync, onClick, short, dayChart, line, panel };
}
