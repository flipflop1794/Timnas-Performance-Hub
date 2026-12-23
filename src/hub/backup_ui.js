// V1.64 Staff → Users & access: is there a backup that works? One line per proven night comes from the nightly job
// (tools/backup.mjs); without one the page says since when, and where to look. Admins only. Both languages here.
import { NIGHTS, LATE_HOURS, backupState } from '../core/backup_state.js';
import { niceDay, weekdayOf } from '../core/dates.js';

export function backupUi({ S, esc, banner, now = () => new Date() }) {
  const T = (en, id) => (S.lang === 'id' ? id : en); const day = (iso) => niceDay(iso, S.lang);
  const secs = (n) => (n >= 90 ? T(`${Math.round(n / 60)} minutes`, `${Math.round(n / 60)} menit`) : T(`${n} seconds`, `${n} detik`));
  // S.backups: undefined while loading, null when it could not be read.
  function panel() {
    const head = `<h2>${T('Backups', 'Cadangan data')}</h2>`;
    if (!S.backups) return `<div class="panel" data-no-tr>${head}${S.backups === null ? banner('info', `<div>${T('The list of backups could not be loaded. Reload the page.', 'Daftar cadangan gagal dimuat. Muat ulang halaman ini.')}</div>`) : `<p class="note">${T('Loading…', 'Memuat…')}</p>`}</div>`;
    const x = backupState(S.backups, now());
    const where = T('Open GitHub → Actions → Nightly database backup. The red run says in one line what is wrong. After fixing it, press Run workflow.', 'Buka GitHub → Actions → Nightly database backup. Run yang merah menjelaskan masalahnya dalam satu baris. Setelah diperbaiki, tekan Run workflow.');
    const top = x.state === 'ok' ? `<p>${T(`The copy of <b>${esc(day(x.day))}</b> was restored into an empty database and compared: every row is the same. That took ${secs(x.seconds)}.`, `Salinan <b>${esc(day(x.day))}</b> sudah dipulihkan ke database kosong dan dibandingkan: semua baris sama. Waktunya ${secs(x.seconds)}.`)}</p>`
      : banner('block', `<div><b>${x.state === 'late' ? T(`No proven backup since ${esc(day(x.day))}.`, `Belum ada cadangan yang terbukti sejak ${esc(day(x.day))}.`) : T('No backup has been proven yet.', 'Belum ada cadangan yang terbukti.')}</b> ${where}</div>`);
    const strip = `<div class="bk"><span class="bk-c" role="img" aria-label="${esc(T(`${x.nights.filter((n) => n.ok).length} of the last ${NIGHTS} nights proven`, `${x.nights.filter((n) => n.ok).length} dari ${NIGHTS} malam terakhir terbukti`))}">${x.nights.map((n) => `<i class="${n.ok ? 'on' : ''}" title="${esc(`${weekdayOf(n.day, S.lang)} ${day(n.day)}: ${n.ok ? T('proven', 'terbukti') : T('no proven copy', 'tidak ada salinan yang terbukti')}`)}"></i>`).join('')}</span>
      <span class="note">${T(`${x.streak} ${x.streak === 1 ? 'night' : 'nights'} in a row. The roadmap asks for ${NIGHTS}.`, `${x.streak} malam berturut-turut. Peta jalan meminta ${NIGHTS}.`)}</span></div>`;
    return `<div class="panel" data-no-tr>${head}${top}${strip}
      <details class="howto"><summary>${T('What is in a backup, and how to restore it', 'Isi cadangan, dan cara memulihkannya')}</summary><p class="note">${T('Every record and every account, encrypted, kept 30 days at GitHub. Not in it: the screenshot files (the games read from them are), and the keys of the AI and Whoop connections. Restoring into a new project is one command: docs/DEPLOY.md, section 4.',
    'Semua catatan dan semua akun, terenkripsi, disimpan 30 hari di GitHub. Tidak termasuk: file screenshot (game yang dibaca darinya ada), serta kunci koneksi AI dan Whoop. Memulihkan ke project baru cukup satu perintah: docs/DEPLOY.md, bagian 4.')}</p></details></div>`;
  }
  // My day of an admin: nights without a proven copy, counted from the last one; nothing while the list is loading.
  function missed() {
    if (!Array.isArray(S.backups)) return null; const x = backupState(S.backups, now()); if (x.state === 'ok') return null;
    return { nights: x.last ? Math.max(1, Math.floor((now() - new Date(x.last.at)) / 86400000)) : 1, day: x.day };
  }
  return { panel, missed, LATE_HOURS };
}
