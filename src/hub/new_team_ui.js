// V1.64 the first steps of a team that has just opened (a SEA Games title, src/core/titles.js): who is in charge, the
// roster, the first session and the first note about an opponent. Every other team started with these filled in; a new
// one starts empty, so its page says what comes first. The box goes away once all four are there.
import { inCharge, enters, eventById, SEA_ID } from '../core/season.js';

export function newTeamUi({ S, esc, tag, canWrite, canSetDates, nationLabel, topRival }) {
  const T = (en, id) => (S.lang === 'id' ? id : en);
  function steps(title, team) {
    const who = inCharge(title); const squad = (S.roster[title] || []).length; const on = (xs) => (xs || []).filter((x) => x.title === title).length;
    const reports = on(S.reports); const planned = on(S.scrims); const notes = on(S.rivals) + on((S.vods || []).filter((v) => v.kind !== 'own')); const top = topRival(title); const write = canWrite(title);
    const go = (href, label) => `<a class="btn small" href="#${href}">${label}</a>`;
    return [
      { done: !!who, name: T('Person in charge', 'Penanggung jawab'), text: who || T('Nobody is named in the season calendar yet.', 'Belum ada nama di kalender musim.'), act: canSetDates() ? go('tour-season', T('Name someone', 'Isi nama')) : '' },
      { done: squad > 0, name: 'Roster', text: squad ? T(`${squad} ${squad === 1 ? 'player' : 'players'}`, `${squad} pemain`) : T('No player entered yet.', 'Belum ada pemain yang dimasukkan.'), act: write && S.rosterEdit !== title ? `<button type="button" class="btn small" data-rc-edit="${esc(title)}">${T('Enter the roster', 'Isi roster')}</button>` : '' },
      { done: reports > 0 || planned > 0, name: T('First session', 'Sesi pertama'), text: reports ? T('Reported.', 'Sudah dilaporkan.') : planned ? T('Planned.', 'Sudah direncanakan.') : T('Plan one, or report one that took place.', 'Rencanakan satu, atau laporkan yang sudah berlangsung.'), act: write ? go(`${team}-scrims`, T('Plan', 'Rencanakan')) + go(`${team}-reports`, T('Report', 'Laporkan')) : '' },
      { done: notes > 0, name: T('First opponent', 'Lawan pertama'), text: notes ? T('A note is in.', 'Sudah ada catatan.') : top ? T(`Start with ${nationLabel(top)}: the best results in this title so far.`, `Mulai dari ${nationLabel(top)}: hasil terbaik di title ini sejauh ini.`) : T('Write what you know about one of them.', 'Tulis yang Anda tahu tentang salah satunya.'), act: write ? go(`${team}-rivals`, T('Write a note', 'Tulis catatan')) : '' },
    ];
  }
  function panel(title, team) {
    const xs = steps(title, team); const left = xs.filter((x) => !x.done).length; if (!left) return '';
    const sea = eventById(SEA_ID)?.name || 'SEA Games';
    return `<div class="panel" data-no-tr><h2>${T('First steps for this team', 'Langkah pertama tim ini')}</h2>
      <p class="note">${enters(title) ? T(`Indonesia enters ${esc(title)} at ${esc(sea)}, so the team has its own pages now.`, `Indonesia ikut ${esc(title)} di ${esc(sea)}, jadi tim ini sekarang punya halamannya sendiri.`) : ''} ${T('This box goes away when all four are done.', 'Kotak ini hilang setelah keempatnya selesai.')}</p>
      <ul class="plain rows steps">${xs.map((x) => `<li><b class="r-n">${x.name}</b><div class="r-m">${esc(x.text)}</div>${x.done ? tag('c-High', T('Done', 'Selesai')) : x.act ? `<div class="toolbar">${x.act}</div>` : ''}</li>`).join('')}</ul></div>`;
  }
  return { panel, steps };
}
