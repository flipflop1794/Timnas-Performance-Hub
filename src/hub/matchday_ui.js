// V1.65 match day: today's match on My day, and putting a match, its result or a note between games right afterwards
// (the opponent is drawn later, the time moves, somebody tapped the wrong result). Rules: src/core/matchday.js.
import { matchesNow, changeMatch, takeOff, setResult, gameNote, clockAt, tLabel } from '../core/matchday.js';
import { matchEvents } from '../core/season.js';
import { niceDay } from '../core/dates.js';

export function matchdayUi({ S, esc, tag, setMsg, render, meName, today, save, runbook, nations, formats, nationName, canWrite = () => true }) {
  const T = (en, id) => (S.lang === 'id' ? id : en); const val = (id) => document.getElementById(id)?.value || ''; S.md ||= { edit: '', result: '', note: '' };
  const find = (id) => S.wecMatches.find((m) => m.id === id);
  const WON = { won: ['won', 'menang'], lost: ['lost', 'kalah'], draw: ['draw', 'seri'], placed: ['placed', 'peringkat'] }; const word = (k) => T(...(WON[k] || [k, k]));

  // My day: one row a match, with what is next on its checklist.
  function day(titles) {
    const ms = matchesNow(S.wecMatches, titles, today()); if (!ms.length) return ''; const now = ms[0].date === today();
    const row = (m) => { const rb = runbook(m.title).filter((x) => x.t !== 0); const left = rb.filter((x) => !m.done[x.id]); const next = left[0]; const at = next && clockAt(m.time, next.t);
      return `<li class="md-m"><div data-no-tr><b class="md-t">${esc(ms.length > 1 || titles.length > 1 ? `${m.title}: ` : '')}${T('vs', 'lawan')} ${esc(m.opponent === 'TBD' ? T('not known yet', 'belum diketahui') : nationName(m.opponent))}</b><span class="note">${esc([m.time, m.stage, m.format].filter(Boolean).join(', '))}</span></div>
        ${m.result ? `<p data-no-tr>${tag(m.result.result === 'won' ? 'c-High' : m.result.result === 'lost' ? 'c-Blocked' : 'c-Medium', `${word(m.result.result)}${m.result.score ? ` ${m.result.score}` : ''}`)}</p>` : `<p><span data-no-tr>${T(`${rb.length - left.length} of ${rb.length} ready.`, `${rb.length - left.length} dari ${rb.length} siap.`)}${next ? ` ${T('Next', 'Berikutnya')}: <b>${esc(at || tl(next.t))}</b></span> <span>${esc(next.item)}` : ''}</span></p>`}
        <div class="toolbar" data-no-tr><button type="button" class="btn small${m.result ? '' : ' primary'}" data-mday-open="${esc(m.title)}">${m.result ? T('Open the match', 'Buka pertandingan') : T('Checklist', 'Checklist')}</button><button type="button" class="btn small" data-series="${esc(m.id)}">${T('Between games', 'Antar game')}</button>${m.opponent === 'TBD' ? '' : `<button type="button" class="btn small" data-card="${esc(`${m.title}|${m.opponent}`)}">${T('Opponent card', 'Kartu lawan')}</button>`}</div>${m.result || !now || !canWrite(m.title) ? '' : `<details class="more" data-no-tr><summary>${T('Enter the result', 'Catat hasil')}</summary>${result(m)}</details><span class="msg" id="wmMsg-${esc(m.id)}" role="status"></span>`}</li>`; };
    return `<div class="panel md-now"><h2 data-no-tr>${now ? T(ms.length > 1 ? 'Matches today' : 'Match today', 'Pertandingan hari ini') : `${T('Next match', 'Pertandingan berikutnya')}: ${esc(niceDay(ms[0].date, S.lang))}`}</h2><ul class="plain">${ms.map(row).join('')}</ul></div>`;
  }
  const tl = (t) => { const x = tLabel(t); return S.lang === 'id' ? x.replace(/^D-/, 'H-').replace(/(\d+)h/, '$1 jam').replace(/(\d+)m$/, '$1 mnt') : x; };
  // The time of one line of the checklist: the clock where the start is known, with the distance under it.
  const when = (m, x) => { const c = x.t && clockAt(m.time, x.t); return `<b class="ck-t" data-no-tr>${c ? `${c}<span class="note">${esc(tl(x.t))}</span>` : esc(x.t ? tl(x.t) : clockAt(m.time, 0) || T('Start', 'Mulai'))}</b>`; };

  const F = (id, label, input, wide = '') => `<label class="field${wide}" for="${id}">${label}${input}</label>`; const txt = (id, v, ph = '') => `<input type="text" id="${id}" value="${esc(v)}" placeholder="${esc(ph)}">`;
  const opts = (xs, v) => xs.map(([k, label]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(label)}</option>`).join('');
  function result(m, again) {
    const r = m.result || {};
    return `<div class="form" data-no-tr>${F(`wrR-${m.id}`, T('Result', 'Hasil'), `<select id="wrR-${m.id}">${opts([['', '—'], ...Object.keys(WON).map((k) => [k, word(k)])], r.result || '')}</select>`)}${F(`wrS-${m.id}`, T('Score / placement', 'Skor / peringkat'), txt(`wrS-${m.id}`, r.score || '', T('2-1, or 3rd with 45 points', '2-1, atau ke-3, 45 poin')))}</div>
      <div class="toolbar" data-no-tr><button class="btn" type="button" data-wm-result="${esc(m.id)}">${T('Save result', 'Simpan hasil')}</button>${again ? `<button class="btn ghost" type="button" data-mday-shut="1">${T('Cancel', 'Batal')}</button>` : ''}</div>`;
  }
  function edit(m) {
    const ev = matchEvents(today(), m.title).find((e) => e.id === m.event) || {}; const id = m.id; const bare = !m.result && !m.games.length;
    return `<div class="md-e" data-no-tr><div class="h3">${T('Change this match', 'Ubah pertandingan ini')}</div><div class="form">${F(`weD-${id}`, T('Date', 'Tanggal'), `<input type="date" id="weD-${id}" value="${esc(m.date)}" ${ev.start ? `min="${ev.start}" max="${ev.end || ev.start}"` : ''}>`)}${F(`weT-${id}`, T('Time', 'Waktu'), txt(`weT-${id}`, m.time, '13:00 WIB'))}
      ${F(`weO-${id}`, T('Opponent', 'Lawan'), `<select id="weO-${id}">${opts([['TBD', T('Not known yet', 'Belum diketahui')], ...[...new Set([...nations(m.title), m.opponent])].filter((n) => n !== 'TBD').map((n) => [n, nationName(n)])], m.opponent)}</select>`)}${F(`weS-${id}`, T('Stage', 'Babak'), txt(`weS-${id}`, m.stage))}
      ${F(`weF-${id}`, 'Format', `<select id="weF-${id}">${opts([['', '—'], ...[...new Set([...formats(m.title), m.format])].filter(Boolean).map((f) => [f, f])], m.format)}</select>`)}</div>
      <div class="toolbar"><button class="btn primary" type="button" data-mday-save="${esc(id)}">${T('Save changes', 'Simpan perubahan')}</button><button class="btn ghost" type="button" data-mday-shut="1">${T('Cancel', 'Batal')}</button>${bare ? `<button class="linkbtn quiet" type="button" data-mday-off="${esc(id)}">${T('Entered by mistake: remove', 'Salah input: hapus')}</button>` : ''}</div></div>`;
  }
  // Under a match card: the result (or its form) and the form for the match itself.
  const foot = (m) => (S.md.edit === m.id ? edit(m) : m.result ? (S.md.result === m.id ? result(m, true) : `<p class="note" data-no-tr>${T(`Result recorded by ${esc(m.result.by)}.`, `Hasil dicatat oleh ${esc(m.result.by)}.`)} ${canWrite(m.title) ? `<button class="linkbtn" type="button" data-mday-again="${esc(m.id)}">${T('Correct', 'Koreksi')}</button>` : ''}</p>`) : result(m));
  const change = (m) => (S.md.edit === m.id || !canWrite(m.title) ? '' : `<button class="btn" type="button" data-mday-edit="${esc(m.id)}" data-no-tr>${m.opponent === 'TBD' ? T('Fill in the opponent', 'Isi lawan') : T('Change', 'Ubah')}</button>`);

  // A note between games, opened again.
  const fixing = (m, g) => S.md.note === `${m.id}|${g.game}`;
  const fixButton = (m, g) => `<button class="linkbtn" type="button" data-mday-note="${esc(`${m.id}|${g.game}`)}" data-no-tr aria-label="${esc(T(`Correct the note of game ${g.game}`, `Koreksi catatan game ${g.game}`))}">${T('Correct', 'Koreksi')}</button>`;
  function fixForm(m, g, sides) {
    const out = ['won', 'lost', 'draw', ...(m.title === 'PUBG Mobile' ? ['top 4', 'outside top 4'] : [])]; const O = { 'top 4': '4 besar', 'outside top 4': 'di luar 4 besar' }; const names = [...new Set([...(S.roster[m.title] || []), ...Object.keys(g.calls)])];
    return `<div class="md-e" data-no-tr><div class="form">${sides.length ? F('gfSide', m.title === 'PUBG Mobile' ? 'Map' : 'Side', `<select id="gfSide">${opts([['', '—'], ...sides.map((x) => [x, x])], g.side)}</select>`) : ''}${F('gfOut', T('Outcome', 'Hasil'), `<select id="gfOut">${opts([['', '—'], ...out.map((k) => [k, O[k] ? T(k, O[k]) : word(k)])], g.outcome)}</select>`)}</div>
      ${F('gfW', T('What worked', 'Yang berhasil'), txt('gfW', g.worked))}${F('gfF', T('What failed', 'Yang gagal'), txt('gfF', g.failed))}${F('gfA', T('The one adjustment for the next game (required)', 'Satu penyesuaian untuk game berikutnya (wajib)'), txt('gfA', g.adjust))}
      ${names.map((p, i) => F(`gfC-${i}`, esc(p), `<input type="text" id="gfC-${i}" data-player="${esc(p)}" value="${esc(g.calls[p] || '')}">`)).join('')}
      <div class="toolbar"><button class="btn primary" type="button" data-mday-notesave="${esc(`${m.id}|${g.game}`)}">${T('Save changes', 'Simpan perubahan')}</button><button class="btn ghost" type="button" data-mday-shut="1">${T('Cancel', 'Batal')}</button><span class="msg" id="gfMsg" role="status"></span></div></div>`;
  }

  async function onClick(b) {
    const d = b.dataset; const shut = () => { S.md.edit = S.md.result = S.md.note = ''; };
    if (d.mdayOpen) { S.tourTitle = d.mdayOpen; location.hash = 'tour-runbook'; return true; }
    if (d.mdayShut) { shut(); render(); return true; }
    if (d.mdayEdit) { shut(); S.md.edit = d.mdayEdit; render(); document.getElementById(`weO-${d.mdayEdit}`)?.focus(); return true; }
    if (d.mdayAgain) { shut(); S.md.result = d.mdayAgain; render(); return true; }
    if (d.mdayNote) { shut(); S.md.note = d.mdayNote; render(); document.getElementById('gfW')?.focus(); return true; }
    if (d.mdaySave || d.mdayOff || d.wmResult) {
      const id = d.mdaySave || d.mdayOff || d.wmResult; const m = find(id); if (!m) return true; const by = meName() || S.me;
      try {
        const n = d.mdayOff ? takeOff(m, by) : d.wmResult ? setResult(m, { result: val(`wrR-${id}`), score: val(`wrS-${id}`), by }) : changeMatch(m, { date: val(`weD-${id}`), time: val(`weT-${id}`).trim(), stage: val(`weS-${id}`).trim(), opponent: val(`weO-${id}`), format: val(`weF-${id}`) });
        await save(n); shut(); render();
      } catch (err) { setMsg(`wmMsg-${id}`, err.message, 'err'); }
      return true;
    }
    if (d.mdayNotesave) {
      const [id, no] = d.mdayNotesave.split('|'); const m = find(id); if (!m) return true;
      try { const g = m.games.find((x) => x.game === +no);
        await save(gameNote(m, { game: +no, side: document.getElementById('gfSide') ? val('gfSide') : g?.side, outcome: val('gfOut'), worked: val('gfW'), failed: val('gfF'), adjust: val('gfA'), by: g?.by || meName(), calls: Object.fromEntries([...document.querySelectorAll('input[id^="gfC-"]')].map((x) => [x.dataset.player, x.value])) })); shut(); render();
      } catch (err) { setMsg('gfMsg', err.message, 'err'); }
      return true;
    }
    return false;
  }
  return { day, when, foot, change, fixing, fixButton, fixForm, onClick };
}
