// V1.65 what a person sees of "no internet" (src/web/offline.js keeps the records): one line above the page, the changes
// that need a decision, and the part of the match-day page that prepares this device. Only on the website.
import { dayAt, clockAt, niceDay } from '../core/dates.js';

// What a waiting record is called.
const WHAT = {
  wec_matches: (x) => [`${x.title}: match against ${x.opponent}, ${x.date}`, `${x.title}: pertandingan lawan ${x.opponent}, ${x.date}`],
  opp_cards: (x) => [`${x.title}: opponent card of ${x.nation || x.opponent || ''}`, `${x.title}: kartu lawan ${x.nation || x.opponent || ''}`],
  scrims: (x) => [`${x.title}: session of ${x.date}`, `${x.title}: sesi ${x.date}`],
  scrim_reports: (x) => [`${x.title}: scrim report of ${x.date}${x.partner ? `, against ${x.partner}` : ''}`, `${x.title}: laporan scrim ${x.date}${x.partner ? `, lawan ${x.partner}` : ''}`],
  scrim_games: (x) => [`${x.title}: a game of a scrim report`, `${x.title}: satu game dari laporan scrim`],
  pubgm_logs: () => ['PUBG Mobile: match results', 'PUBG Mobile: hasil match'],
  rivals: (x) => [`${x.title || ''}: note on ${x.nation || x.opponent || 'the games'}`, `${x.title || ''}: catatan tentang ${x.nation || x.opponent || 'game'}`],
  vods: (x) => [`${x.title || ''}: video ${x.name || x.label || ''}`, `${x.title || ''}: video ${x.name || x.label || ''}`],
  partners: (x) => [`${x.title}: sparring partner ${x.name}`, `${x.title}: partner sparring ${x.name}`],
  player_plans: (x) => [`${x.title}: goals of ${x.player}`, `${x.title}: target ${x.player}`],
  pelatnas_attendance: (x) => [`${x.title}: attendance of ${x.date}`, `${x.title}: kehadiran ${x.date}`],
  'config/runbooks': () => ['Match-day runbook', 'Runbook hari pertandingan'],
};
const FIELD = { result: ['Result', 'Hasil'], score: ['Score', 'Skor'], date: ['Date', 'Tanggal'], time: ['Time', 'Jam'], stage: ['Stage', 'Babak'], opponent: ['Opponent', 'Lawan'], format: ['Format', 'Format'], outcome: ['Outcome', 'Hasil game'], side: ['Side', 'Sisi'],
  worked: ['What worked', 'Yang berhasil'], failed: ['What failed', 'Yang gagal'], adjust: ['The adjustment', 'Penyesuaian'], applied: ['Used in the next game', 'Dipakai di game berikutnya'], text: ['Note', 'Catatan'], note: ['Note', 'Catatan'], notes: ['Note', 'Catatan'], name: ['Name', 'Nama'], status: ['Status', 'Status'],
  goal: ['Goal', 'Target'], measure: ['How it is measured', 'Cara mengukur'], due: ['Due', 'Tenggat'], owner: ['Responsible', 'Penanggung jawab'], url: ['Link', 'Tautan'], item: ['Item', 'Isi'], focus: ['Focus', 'Fokus'], partner: ['Partner', 'Partner'], marks: ['Attendance', 'Kehadiran'] };
// 'games[2026-…].adjust' → the value at that place; an entry of a list is known by its id or its moment.
export function valueAt(x, path) { let v = x; for (const m of String(path).matchAll(/([^.[\]]+)|\[([^\]]*)\]/g)) { if (v == null) return undefined; v = m[2] !== undefined ? (Array.isArray(v) ? v.find((y) => String(y?.id ?? y?.at) === m[2]) : undefined) : v[m[1]]; } return v; }
export const fieldOf = (path) => [...String(path).matchAll(/([^.[\]]+)(?![^[]*\])/g)].map((m) => m[1]).reverse().find((k) => FIELD[k]) || '';

export function offlineUi(ctx) {
  const { S, esc, render } = ctx; const T = (en, id) => (S.lang === 'id' ? id : en); const pair = (p) => T(p[0], p[1]);
  const files = () => ctx.PLATFORM?.files; const db = () => S.db?.offline; let hide = null;
  const when = (ms) => { const iso = new Date(ms).toISOString(); const d = dayAt(iso); return `${d === ctx.today() ? '' : `${niceDay(d, S.lang, ctx.today())}, `}${clockAt(iso)}`; };
  const nameOf = (e) => pair((WHAT[e.name] || (() => ['A record', 'Satu catatan']))(e.mine || {})).replace(/\d{4}-\d{2}-\d{2}/g, (d) => niceDay(d, S.lang, ctx.today()));
  const changes = (n) => T(`${n} ${n === 1 ? 'change' : 'changes'}`, `${n} perubahan`);
  const show = (v) => (v == null || v === '' ? T('empty', 'kosong') : typeof v === 'boolean' ? (v ? T('yes', 'ya') : T('no', 'tidak')) : typeof v === 'object' ? (v.result ? [v.result, v.score].filter(Boolean).join(' ') : Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? x.text || x.item || x.name || '' : x)).filter(Boolean).join(', ') : Object.values(v).filter((x) => typeof x === 'string').join(', ')) : String(v)).slice(0, 200);

  function question(e) {
    const btn = (what, label, main) => `<button type="button" class="btn${main ? ' primary' : ''}" data-net="${what}|${esc(e.key)}">${label}</button>`;
    if (e.why === 'refused') return `<li><h3>${esc(nameOf(e))}</h3><p>${T('The database did not take it:', 'Database menolaknya:')} ${esc(ctx.say(e.error))}</p><div class="toolbar">${btn('retry', T('Try again', 'Coba lagi'))}${btn('theirs', T('Delete it from this device', 'Hapus dari perangkat ini'))}</div></li>`;
    if (e.why === 'gone') return `<li><h3>${esc(nameOf(e))}</h3><p>${T('This record was deleted while you had no internet.', 'Catatan ini dihapus saat Anda tanpa internet.')}</p><div class="toolbar">${btn('mine', T('Put it back', 'Kembalikan'))}${btn('theirs', T('Leave it deleted', 'Biarkan terhapus'))}</div></li>`;
    const by = e.theirs?.by || e.theirs?.updatedBy || ''; const rows = e.paths.map((p) => { const f = FIELD[fieldOf(p)]; return `<tr><th scope="row">${esc(f ? pair(f) : T('Other entry', 'Isian lain'))}</th><td>${esc(show(valueAt(e.mine, p)))}</td><td>${esc(show(valueAt(e.theirs, p)))}</td></tr>`; });
    return `<li><h3>${esc(nameOf(e))}</h3><p>${T('You and a colleague changed the same thing. Everything else is already put together.', 'Anda dan seorang rekan mengubah hal yang sama. Selain itu sudah digabungkan.')}</p>
      ${rows.length ? `<table><thead><tr><th></th><th scope="col">${T('Yours', 'Milik Anda')}</th><th scope="col">${esc(by ? T(`From ${by}`, `Dari ${by}`) : T('Theirs', 'Milik rekan'))}</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : ''}
      <div class="toolbar">${btn('mine', T('Keep mine', 'Pakai milik saya'))}${btn('theirs', T('Keep theirs', 'Pakai milik rekan'))}</div></li>`;
  }
  // The line above every page. Drawn on its own: the page below is not redrawn, so nothing that is being typed moves.
  function line() {
    const el = document.getElementById('net'); if (!el) return; const s = S.mode === 'demo' ? null : S.net; let html = ''; let cls = '';
    if (s) {
      const ask = s.stuck.length ? `<button type="button" class="linkbtn" data-net="open" aria-expanded="${!!S.netOpen}">${T(`${changes(s.stuck.length)} ${s.stuck.length === 1 ? 'needs' : 'need'} your decision`, `${changes(s.stuck.length)} menunggu keputusan Anda`)}</button>` : ''; const waits = s.waiting ? T(`${changes(s.waiting)} ${s.waiting === 1 ? 'waits' : 'wait'} on this device and ${s.waiting === 1 ? 'is' : 'are'} sent when the connection is back.`, `${changes(s.waiting)} menunggu di perangkat ini dan dikirim begitu koneksi kembali.`) : '';
      if (S.netOut) { cls = 'off'; const n = s.waiting + s.stuck.length; html = `<p><b>${T(`${changes(n)} not sent yet.`, `${changes(n)} belum terkirim.`)}</b> ${T('Signing out deletes them from this device.', 'Keluar akan menghapusnya dari perangkat ini.')}</p><span class="toolbar"><button type="button" class="btn small" data-net="out">${T('Sign out and delete', 'Keluar dan hapus')}</button><button type="button" class="btn small" data-net="stay">${T('Stay signed in', 'Tetap masuk')}</button></span>`; }
      else if (s.offline) { cls = 'off'; html = `<p><b>${T('No internet.', 'Tanpa internet.')}</b> ${s.since ? T(`You see the records of ${when(s.since)}.`, `Yang tampil: data ${when(s.since)}.`) : ''} ${waits}</p>${ask}`; }
      else if (s.waiting) { cls = 'send'; html = `<p>${T(`Sending ${changes(s.waiting)}…`, `Mengirim ${changes(s.waiting)}…`)}</p>${ask}`; }
      else if (s.stuck.length) { cls = 'off'; html = ask; }
      else if (s.sentAt && Date.now() - s.sentAt < 8000) { cls = 'sent'; html = `<p>${T('Everything is sent.', 'Semua sudah terkirim.')}</p>`; clearTimeout(hide); hide = setTimeout(line, 8200); }
      if (S.netOpen && s.stuck.length && !S.netOut) html += `<ul class="net-q">${s.stuck.map(question).join('')}</ul>`;
    }
    if (el.dataset.html === html) return; el.dataset.html = html; el.innerHTML = html ? `<div class="net ${cls}">${html}</div>` : '';
  }
  const unsent = () => { const s = db()?.state(); return s ? s.waiting + s.stuck.length : 0; };

  // ---------------------------------------------------------------- the match-day page
  function look(type) { const f = files(); if (!f?.can()) return; S.net1 = { ...(S.net1 || {}), busy: type }; f.ask(type).then((x) => { S.net1 = { ...(x || {}), asked: true, busy: '' }; render(); }, () => { S.net1 = { asked: true, busy: '' }; render(); }); }
  function prep() {
    if (!db() || S.mode === 'demo') return ''; const f = files(); const p = S.net1 || {}; if (!S.net1) look('ask'); const since = db().state().since; const full = p.of != null && p.have === p.of;
    const ready = !!f?.can() && p.of != null; const head = !f?.can() ? T('No internet at the venue? This browser cannot open the hub then', 'Tidak ada internet di venue? Browser ini tidak bisa membuka hub')
      : p.busy === 'fill' ? T('No internet at the venue? Fetching the hero pictures…', 'Tidak ada internet di venue? Mengambil gambar hero…') : ready ? T('No internet at the venue? This device is ready', 'Tidak ada internet di venue? Perangkat ini siap') : T('No internet at the venue?', 'Tidak ada internet di venue?');
    const has = [since ? T(`records of ${when(since)}`, `data ${when(since)}`) : '', p.of ? T(`${p.have} of ${p.of} hero pictures`, `${p.have} dari ${p.of} gambar hero`) : ''].filter(Boolean).join(', ');
    return `<details class="howto" data-no-tr><summary>${head}</summary><p>${T('The hub still opens on this device: match cards, checklists, opponent cards, notes and new scrim reports. What you type is sent when the connection is back.', 'Hub tetap terbuka di perangkat ini: kartu pertandingan, checklist, kartu lawan, catatan, dan laporan scrim baru. Yang Anda ketik dikirim begitu koneksi kembali.')}</p>
      ${!f?.can() ? `<p>${T('Use an up-to-date Chrome or Safari.', 'Pakai Chrome atau Safari versi terbaru.')}</p>` : ready && has ? `<p>${T('On this device now:', 'Di perangkat ini sekarang:')} ${has}.</p>` : p.asked && !ready ? `<p>${T('Not ready yet. Reload the page once with internet, then prepare the device.', 'Belum siap. Muat ulang halaman ini sekali dengan internet, lalu siapkan perangkat.')}</p>` : ''}
      ${f?.can() && !full ? `<div class="toolbar"><button type="button" class="btn" data-net="fill"${p.busy === 'fill' ? ' disabled' : ''}>${T('Prepare this device', 'Siapkan perangkat ini')}</button></div>` : ''}
      <p class="note">${T('Open the hub once with internet on the day. Athletes\' health, the support staff\'s reports and who can train today are never kept on a device. Signing out empties it.', 'Buka hub sekali dengan internet di hari itu. Kesehatan atlet, laporan tim pendukung, dan siapa yang bisa latihan tidak pernah disimpan di perangkat. Keluar akan mengosongkannya.')}</p></details>`;
  }
  async function onClick(b) {
    const [what, key] = (b.dataset.net || '').split('|');
    if (what === 'open') { S.netOpen = !S.netOpen; line(); } else if (what === 'mine' || what === 'theirs') { await db().resolve(key, what); if (!db().state().stuck.length) S.netOpen = false; line(); } else if (what === 'retry') { await db().retry(); line(); }
    else if (what === 'fill') { look('fill'); ctx.warm(); render(); } else if (what === 'stay') { S.netOut = false; line(); } else if (what === 'out') await ctx.PLATFORM.signOut();
  }
  return { line, prep, onClick, unsent,
    subscribe(d) { d?.offline?.listen((s) => { S.net = s; line(); }); },
    // Before signing out: true when the person has to confirm, because something was not sent yet.
    holdSignOut() { if (!unsent() || S.netOut) return false; S.netOut = true; line(); document.querySelector('#net button')?.focus(); return true; },
    saved: () => (db()?.justHeld() ? T('Saved on this device. It is sent when the connection is back.', 'Tersimpan di perangkat ini. Dikirim begitu koneksi kembali.') : '') };
}
