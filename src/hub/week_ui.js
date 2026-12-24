// V1.64 this week, per team: the coach's own line on My day, and for the Head Coach team one row per team with a
// message ready for that team's WhatsApp group. Nothing is sent by the hub itself. Rules in src/core/week_check.js.
import { weekStatus, openText, weekMessage, weekSummary } from '../core/week_check.js';
import { niceRange } from '../core/dates.js';
import { MONO } from './icons.js';

export function weekUi({ S, esc, setMsg, today, titles, state, reportTab, teamTab, base = '', focus = () => '' }) {
  const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en');
  const of = (title) => weekStatus(title, state(), today());
  const cells = (w) => (w.want ? `<span class="wk-c" role="img" aria-label="${T(`${w.reports} of ${w.want} scrim reports`, `${w.reports} dari ${w.want} laporan scrim`)}">${Array.from({ length: w.want }, (_, i) => `<i class="${i < w.reports ? 'on' : ''}"></i>`).join('')}</span>` : '');
  const href = (o, title) => ({ card: '#comp-card', review: '#tour-review', changes: '#tour-review', roster: `#${teamTab(title)}` }[o.k] || `#${reportTab(title)}`);
  const link = (title) => (base ? `${base}#${reportTab(title)}` : '');

  // My day of a title coach. What "Needs attention now" already lists beside it is not repeated here.
  const LISTED = ['results', 'review', 'changes', 'roster'];
  function mine(title) {
    const w = of(title); const rest = w.open.filter((o) => o.k !== 'reports' && !LISTED.includes(o.k));
    return `<div class="panel" data-no-tr><div class="ph"><h2>${T('This week', 'Minggu ini')}: ${esc(title)}</h2><span class="note">${esc(niceRange(w.from, w.to, lang()))}</span></div>
      <div class="wk-top">${cells(w)}<span>${w.want ? T(`<b>${w.reports}</b> of ${w.want} scrim reports`, `<b>${w.reports}</b> dari ${w.want} laporan scrim`) : T(`<b>${w.reports}</b> scrim report${w.reports === 1 ? '' : 's'}`, `<b>${w.reports}</b> laporan scrim`)}</span>${w.want && w.reports < w.want ? `<a class="btn small" href="#${reportTab(title)}">${T('File a report', 'Isi laporan')}</a>` : ''}</div>
      ${rest.length ? `<ul class="plain rows">${rest.map((o) => `<li><div class="r-m">${esc(openText(o, today())[lang()])}</div><a class="btn small" href="${href(o, title)}">${T('Open', 'Buka')}</a></li>`).join('')}</ul>` : ''}${w.away ? `<p class="note">${esc(T(`${w.away} is on: no number of scrim reports is asked this week.`, `${w.away} sedang berlangsung: minggu ini tidak ada target laporan scrim.`))}</p>` : w.open.length ? '' : `<p class="note">${T('Everything of this week is in.', 'Semua untuk minggu ini sudah masuk.')}</p>`}</div>`;
  }
  // Scrim reports of all teams, for the Head Coach, assistant coaches and admins.
  function board() {
    const ws = titles().map(of); if (!ws.length) return ''; const w0 = ws[0]; const done = ws.filter((w) => !w.open.length).length;
    return `<div class="panel" data-no-tr><div class="ph"><h2>${T('This week, per team', 'Minggu ini, per tim')}</h2><span class="note">${esc(niceRange(w0.from, w0.to, lang()))}</span></div>
      <p class="note">${T('What each team still has to write. On Sunday evening, copy the message into the team\'s group: it counts records and names no one.', 'Yang masih harus ditulis tiap tim. Minggu malam, salin pesannya ke grup tim: isinya hitungan, tanpa menyebut nama.')}</p>
      <ul class="plain rows wk-l">${ws.map((w) => `<li><span class="crest" data-mono="${MONO[w.title] || ''}" aria-hidden="true"></span><div class="r-m"><b>${esc(w.title)}</b> ${cells(w)}<span class="note">${esc([w.want ? T(`${w.reports} of ${w.want} reports`, `${w.reports} dari ${w.want} laporan`) : T(`${w.reports} report${w.reports === 1 ? '' : 's'}`, `${w.reports} laporan`), ...w.open.filter((o) => o.k !== 'reports').map((o) => openText(o, today())[lang()])].join('; '))}</span></div>
        <button type="button" class="btn small" data-wk-one="${esc(w.title)}" aria-label="${T(`Copy message for ${esc(w.title)}`, `Salin pesan untuk ${esc(w.title)}`)}">${T('Copy message', 'Salin pesan')}</button></li>`).join('')}</ul>
      <div class="toolbar"><button type="button" class="btn" data-wk-all="1">${T('Copy one line per team', 'Salin satu baris per tim')}</button><span class="msg" id="wkCopyMsg" role="status">${done === ws.length ? T('Every team is complete.', 'Semua tim lengkap.') : ''}</span></div></div>`;
  }
  async function onClick(b) {
    const d = b.dataset; if (!d.wkOne && !d.wkAll) return false;
    const text = d.wkOne ? weekMessage(of(d.wkOne), { lang: lang(), asOf: today(), link: link(d.wkOne), focus: focus(d.wkOne, lang()) }) : weekSummary(titles().map(of), { lang: lang(), asOf: today() });
    try { await navigator.clipboard.writeText(text); setMsg('wkCopyMsg', d.wkOne ? T(`Copied: paste it in the ${d.wkOne} group.`, `Tersalin: tempel di grup ${d.wkOne}.`) : T("Copied: paste it in the coaches' group.", 'Tersalin: tempel di grup pelatih.'), 'ok'); }
    catch { setMsg('wkCopyMsg', T('Copy did not work on this device.', 'Tidak bisa menyalin di perangkat ini.'), 'err'); }
    return true;
  }
  const openTeams = (ts) => ts.map(of).filter((w) => w.open.length).map((w) => w.title);
  return { mine, board, onClick, openTeams };
}
