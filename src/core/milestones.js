// V1.63 the product roadmap: 20 checks that say whether the hub does its job, and the features that would pass them.
// Each check says exactly when it passes: a page that exists but is not used, or not proven, is "under way", not passed.
// Some checks are counted from the hub's own records each time the page opens (`live`). The others are looked at by a
// person; CHECKED_ON says when. To change one, edit it here with the evidence in the commit, move CHECKED_ON, and run
// `node tools/milestones_doc.mjs` (docs/MILESTONES.md is made from this file).
// This file is part of the public website bundle: no usage numbers, no names of athletes, nothing about their health.
import { practiceQuality } from './practice_quality.js';
import { nextEvent, daysUntil, playedEvents, seaEntries, openTitles, follow, seaTitles, SEA_EVENTS } from './season.js';
import { SEVEN, isExtra } from './titles.js';
import { reviewBoard, REVIEW_DAYS } from './event_review.js';
import { rosterState, ROSTER_DAYS } from './roster_check.js';
import { loadBetween } from './load.js';
import { backupState, NIGHTS } from './backup_state.js';
import { isRival } from './matchday.js';
import { shiftDay, niceDay } from './dates.js';
import { PQ_TARGET, REPORTS_A_WEEK, CARD_DAYS } from './targets.js';
import { onTimeDays, LOOK_BACK, BY_HOUR } from './day_status.js';

const L = (en, id) => ({ en, id });
export const CHECKED_ON = '2026-12-22';
export const WEEKS = 4;
export const LOAD_SHARE = 0.9;        // share of the sessions whose report has minutes and effort (check 12)

export { SEA_EVENTS, seaTitles };
export const HUB_TITLES = follow([...SEVEN]);

export const GROUPS = [
  { id: 'base', name: L('Foundation', 'Fondasi'), ask: L('Can the staff rely on it?', 'Bisakah staf mengandalkannya?') },
  { id: 'cover', name: L('Coverage', 'Cakupan'), ask: L('Does it hold every team and every training day?', 'Apakah semua tim dan semua hari latihan tercatat?') },
  { id: 'ready', name: L('Athlete readiness', 'Kesiapan atlet'), ask: L('Does it know who can train, and how hard?', 'Apakah hub tahu siapa yang bisa berlatih, dan seberapa berat?') },
  { id: 'decide', name: L('Better decisions', 'Keputusan lebih baik'), ask: L('Does it change what the coaches do?', 'Apakah hub mengubah yang dilakukan pelatih?') },
  { id: 'event', name: L('Event days', 'Hari pertandingan'), ask: L('Does it hold up when it matters most?', 'Apakah hub tetap kuat saat paling dibutuhkan?') },
];

// ---------- checks counted from the records ----------
const names = (xs, lang) => xs.map((x) => x[lang]).join(', ');
const perTitle = (rows) => rows.map((r) => `${r.title} ${r.weeks}`).join(', ');
// The last four full weeks ending on asOf, newest first: [{ from, to }].
const weeksBack = (asOf) => Array.from({ length: WEEKS }, (_, i) => ({ from: shiftDay(asOf, -7 * i - 6), to: shiftDay(asOf, -7 * i) }));
const both = (f) => L(f('en'), f('id'));

// A check counted live gives its state and the evidence; null means these records are not for this account to read, and
// the check then shows what a person last wrote down (base, now).
const LIVE = {
  1: (s, asOf) => {
    const e = nextEvent(asOf); if (!e) return { status: 'part', now: L('No event with confirmed days is on the calendar. Add the next one.', 'Belum ada event dengan tanggal pasti di kalender. Tambahkan event berikutnya.') };
    const d = daysUntil(asOf, e.start);
    return { status: 'done', now: d > 0 ? L(`Counting down to ${e.name}: ${d} ${d === 1 ? 'day' : 'days'}.`, `Menghitung mundur ke ${e.name}: ${d} hari.`) : L(`${e.name} is on now.`, `${e.name} sedang berlangsung.`) };
  },
  2: (s) => {
    if (!Array.isArray(s.backups)) return null; const x = backupState(s.backups, s.now || new Date());
    return { status: x.streak >= NIGHTS ? 'done' : 'part', now: x.last ? L(`${x.streak} ${x.streak === 1 ? 'night' : 'nights'} in a row. The last copy was restored and compared on ${niceDay(x.day, 'en')}, in ${x.seconds} seconds.`, `${x.streak} malam berturut-turut. Salinan terakhir dipulihkan dan dibandingkan ${niceDay(x.day, 'id')}, dalam ${x.seconds} detik.`)
      : L('No night has been proven yet.', 'Belum ada malam yang terbukti.') };
  },
  5: () => {
    // Every title has its pages ready; seven of them open when the calendar says that Indonesia enters. An event it does
    // not enter needs none. So what is left here is the decision.
    const E = seaEntries(); const out = SEA_EVENTS.filter((e) => isExtra(e.title) && E[e.id]?.state === 'skip'); const wait = SEA_EVENTS.filter((e) => isExtra(e.title) && !out.includes(e) && !openTitles().includes(e.title)); const need = SEA_EVENTS.length - out.length;
    return { status: wait.length ? 'part' : 'done', now: both((l) => `${l === 'id' ? `${need - wait.length} dari ${need}.` : `${need - wait.length} of ${need}.`}${wait.length ? ` ${l === 'id' ? 'Halamannya siap, menunggu keputusan ikut atau tidak' : 'Pages ready, waiting for the decision to enter'}: ${names(wait.map((e) => e.name), l)}.` : ''}${out.length ? ` ${l === 'id' ? 'Tidak diikuti' : 'Not entered'}: ${names(out.map((e) => e.name), l)}.` : ''}`) };
  },
  6: (s, asOf) => {
    const ok = HUB_TITLES.filter((t) => rosterState(s.rosterChecks.find((c) => c.title === t), s.rosters[t], asOf).state === 'ok'); const off = HUB_TITLES.filter((t) => !ok.includes(t));
    return { status: off.length ? 'part' : 'done', now: L(`${ok.length} of ${HUB_TITLES.length} confirmed in the last ${ROSTER_DAYS} days.${off.length && ok.length ? ` Missing: ${off.join(', ')}.` : ''}`, `${ok.length} dari ${HUB_TITLES.length} dikonfirmasi dalam ${ROSTER_DAYS} hari terakhir.${off.length && ok.length ? ` Belum: ${off.join(', ')}.` : ''}`) };
  },
  7: (s, asOf) => {
    const W = weeksBack(asOf); const rows = seaTitles().map((title) => ({ title, weeks: W.filter((w) => s.reports.filter((r) => r.title === title && r.date >= w.from && r.date <= w.to).length >= REPORTS_A_WEEK).length }));
    return { status: rows.length && rows.every((r) => r.weeks === WEEKS) ? 'done' : 'part', now: L(`Weeks reached, of the last ${WEEKS}: ${perTitle(rows)}.`, `Minggu yang tercapai, dari ${WEEKS} minggu terakhir: ${perTitle(rows)}.`) };
  },
  9: (s, asOf) => {
    if (!Array.isArray(s.dayStatus)) return null;   // the table is not there yet, or not for this account
    const rows = HUB_TITLES.map((title) => onTimeDays(s.dayStatus, title, [...s.scrims, ...s.reports].filter((x) => x.title === title).map((x) => x.date), asOf)); const n = (k) => rows.reduce((a, r) => a + r[k], 0); const days = n('days'), ok = n('ok');
    return { status: days && ok === days ? 'done' : 'part', now: days ? L(`Every player filled in before ${BY_HOUR}:00 on ${ok} of ${days} training days of the last ${LOOK_BACK} days, all teams counted.`, `Semua pemain terisi sebelum pukul ${BY_HOUR}.00 di ${ok} dari ${days} hari latihan dalam ${LOOK_BACK} hari terakhir, semua tim dihitung.`) : L(`No training day in the last ${LOOK_BACK} days.`, `Tidak ada hari latihan dalam ${LOOK_BACK} hari terakhir.`) };
  },
  12: (s, asOf) => {
    const W = weeksBack(asOf).map((w) => { const xs = HUB_TITLES.map((t) => loadBetween(t, s, w.from, w.to)); const n = xs.reduce((a, x) => a + x.sessions, 0); return { n, rated: xs.reduce((a, x) => a + x.rated, 0) }; });
    const ok = W.filter((w) => w.n && w.rated / w.n >= LOAD_SHARE).length; const now = W[0]; const pc = now.n ? Math.round((now.rated / now.n) * 100) : 0;
    return { status: ok === WEEKS ? 'done' : 'part', now: L(`Weeks reached, of the last ${WEEKS}: ${ok}. ${now.n ? `Last 7 days: ${pc}% of the sessions.` : 'No session in the last 7 days.'}`, `Minggu yang tercapai, dari ${WEEKS} minggu terakhir: ${ok}. ${now.n ? `7 hari terakhir: ${pc}% dari semua sesi.` : 'Belum ada sesi dalam 7 hari terakhir.'}`) };
  },
  13: (s, asOf) => {
    const W = weeksBack(asOf).map((w) => practiceQuality(seaTitles(), s, w.to, 7));
    const rows = seaTitles().map((title, i) => ({ title, weeks: W.filter((w) => w[i].score != null && !w[i].lowSample && w[i].score >= PQ_TARGET).length }));
    return { status: rows.length && rows.every((r) => r.weeks === WEEKS) ? 'done' : 'part', now: L(`Weeks at ${PQ_TARGET} or more, of the last ${WEEKS}: ${perTitle(rows)}.`, `Minggu dengan nilai ${PQ_TARGET} atau lebih, dari ${WEEKS} minggu terakhir: ${perTitle(rows)}.`) };
  },
  15: (s, asOf) => {
    const e = nextEvent(asOf); if (!e) return { status: 'part', now: L('No event with confirmed days is on the calendar.', 'Belum ada event dengan tanggal pasti di kalender.') };
    const ms = s.matches.filter((m) => m.date >= e.start && m.date <= (e.end || e.start) && isRival(m.opponent));
    if (!ms.length) return { status: 'part', now: L(`No match with a known opponent yet for ${e.name}.`, `Belum ada pertandingan dengan lawan yang sudah diketahui untuk ${e.name}.`) };
    const ok = ms.filter((m) => { const c = s.cards[`${m.title}|${m.opponent}`]; return c?.status === 'approved' && String(c.approvedAt || '').slice(0, 10) <= shiftDay(m.date, -CARD_DAYS) && c.approvedAt; }).length;
    return { status: ok === ms.length ? 'done' : 'part', now: L(`${e.name}: a card on time for ${ok} of ${ms.length} matches.`, `${e.name}: kartu tepat waktu untuk ${ok} dari ${ms.length} pertandingan.`) };
  },
  19: (s, asOf) => {
    const pub = s.briefs.filter((b) => b.status === 'published'); const n = weeksBack(asOf).filter((w) => pub.some((b) => b.weekEnding >= w.from && b.weekEnding <= w.to)).length;
    return { status: n === WEEKS ? 'done' : 'part', now: L(`Published in ${n} of the last ${WEEKS} weeks.`, `Terbit di ${n} dari ${WEEKS} minggu terakhir.`) };
  },
  20: (s, asOf) => {
    const e = playedEvents(asOf)[0]; if (!e) return { status: 'none', now: L('No event has been played yet.', 'Belum ada event yang selesai.') };
    const B = reviewBoard(e, s.reviews, e.titles, asOf); const onTime = B.rows.filter((r) => r.state === 'done' && String(r.rec.doneAt || '').slice(0, 10) <= B.due).length;
    return { status: onTime === B.total ? 'done' : 'part', now: L(`${e.name}: ${B.done} of ${B.total} teams have written theirs, due ${niceDay(B.due, 'en', asOf)}.`, `${e.name}: ${B.done} dari ${B.total} tim sudah menulis, batas ${niceDay(B.due, 'id', asOf)}.`) };
  },
};
export const LIVE_CHECKS = Object.keys(LIVE).map(Number);

// ---------- the 20 checks ----------
// base: where a check stands when it is not counted live: 'done' | 'part' | 'none'; now: the evidence in one line.
export const MILESTONES = [
  { n: 1, g: 'base', name: L('Counts down to the next event by itself', 'Menghitung mundur ke event berikutnya sendiri'),
    test: L('When an event ends, every countdown moves on to the next one and nobody has to touch it.', 'Saat satu event selesai, semua hitung mundur pindah ke event berikutnya tanpa ada yang mengubahnya.') },
  { n: 2, g: 'base', base: 'part', name: L('Backups that can be restored', 'Cadangan data yang bisa dipulihkan'),
    test: L(`A copy restored and compared ${NIGHTS} nights in a row, with the time it took.`, `Salinan dipulihkan dan dibandingkan ${NIGHTS} malam berturut-turut, dengan waktunya.`),
    now: L('The nightly job restores its own copy and compares every row. Admins see the result under Users & access.', 'Tugas malam memulihkan salinannya sendiri dan membandingkan setiap baris. Admin melihat hasilnya di Pengguna & akses.') },
  { n: 3, g: 'base', base: 'part', name: L('Accounts without a technician', 'Akun tanpa bantuan teknisi'),
    test: L('An admin invites someone from the hub, and the invite and the password email arrive within 5 minutes.', 'Admin mengundang orang dari hub, dan email undangan serta kata sandi tiba dalam 5 menit.'),
    now: L('People can ask for a new password on the sign-in page. Invites are still sent from Supabase, a few emails an hour at most.', 'Kata sandi baru bisa diminta di halaman masuk. Undangan masih dikirim dari Supabase, maksimal beberapa email per jam.') },
  { n: 4, g: 'base', base: 'none', name: L('Hosting fit for a national team', 'Hosting yang layak untuk tim nasional'),
    test: L('Plans that allow official use, and a database that does not pause after a quiet week.', 'Paket yang mengizinkan pemakaian resmi, dan database yang tidak berhenti setelah seminggu sepi.'),
    now: L('Set up on free plans. This is a decision for PB ESI, not a feature.', 'Disiapkan di paket gratis. Ini keputusan PB ESI, bukan fitur.') },

  { n: 5, g: 'cover', name: L('Every SEA Games event has a page', 'Setiap nomor SEA Games punya halaman'),
    test: L('Every esports event of SEA Games 2027 that Indonesia enters (there are 13) can be planned, reported and scouted in the hub.', 'Setiap nomor esports SEA Games 2027 yang diikuti Indonesia (totalnya 13) bisa direncanakan, dilaporkan, dan discouting di hub.') },
  { n: 6, g: 'cover', base: 'part', name: L('Rosters confirmed by their coaches', 'Roster dikonfirmasi pelatihnya'),
    test: L('Each title coach has confirmed the roster in the last 30 days, and the page shows the date.', 'Tiap pelatih title sudah mengonfirmasi roster dalam 30 hari terakhir, dan tanggalnya tampil di halaman.'),
    now: L('Counted from the confirmations on the team pages.', 'Dihitung dari konfirmasi di halaman tim.') },
  { n: 7, g: 'cover', name: L('Training is written down', 'Latihan tercatat'),
    test: L(`Every SEA Games title in the hub files at least ${REPORTS_A_WEEK} scrim reports a week, ${WEEKS} weeks in a row.`, `Setiap title SEA Games di hub membuat minimal ${REPORTS_A_WEEK} laporan scrim per minggu, ${WEEKS} minggu berturut-turut.`) },
  { n: 8, g: 'cover', base: 'part', name: L('One page per athlete', 'Satu halaman per atlet'),
    test: L('Role, games, goals, availability and history of each athlete on one page, shown only to people allowed to see it.', 'Peran, game, target, ketersediaan, dan riwayat tiap atlet di satu halaman, hanya untuk yang berhak melihatnya.'),
    now: L('Every name in a squad list opens the page: last games, change, goals, what the coaches wrote, attendance and today\'s status. Load stays with Coach Donny.', 'Setiap nama di daftar pemain membuka halamannya: game terakhir, perubahan, target, catatan pelatih, kehadiran, dan status hari ini. Beban tetap di Coach Donny.') },

  { n: 9, g: 'ready', base: 'part', name: L('Who can train today', 'Siapa yang bisa latihan hari ini'),
    test: L('Available, limited or out for every athlete by 10:00 on every training day, with no medical detail.', 'Bisa, terbatas, atau absen untuk setiap atlet sebelum pukul 10.00 di setiap hari latihan, tanpa rincian medis.'),
    now: L('The morning check is ready: three answers per player, no reason. It starts after the V1.65 database update.', 'Cek pagi sudah siap: tiga jawaban per pemain, tanpa alasan. Mulai setelah pembaruan database V1.65.') },
  { n: 10, g: 'ready', base: 'none', name: L('Athletes check in themselves', 'Atlet mengisi check-in sendiri'),
    test: L('At least 80% of athletes answer the morning check on their own phone by 10:00, 14 days in a row.', 'Minimal 80% atlet mengisi check-in pagi di ponsel sendiri sebelum pukul 10.00, 14 hari berturut-turut.'),
    now: L('Athletes have no account yet, so staff type it for them.', 'Atlet belum punya akun, jadi staf yang mengisikan.') },
  { n: 11, g: 'ready', base: 'part', name: L('Whoop data every day', 'Data Whoop setiap hari'),
    test: L('At least 10 athletes linked with their consent on record, and nothing older than 24 hours for 14 days.', 'Minimal 10 atlet terhubung dengan persetujuan tercatat, dan tidak ada data lebih lama dari 24 jam selama 14 hari.'),
    now: L('The connection is live. Coach Donny sends each athlete a link.', 'Koneksinya sudah aktif. Coach Donny mengirim tautan ke tiap atlet.') },
  { n: 12, g: 'ready', base: 'part', name: L('The load of every session', 'Beban setiap sesi'),
    test: L(`Minutes and effort (1 to 10) for at least 90% of sessions, ${WEEKS} weeks in a row.`, `Menit dan tingkat usaha (1 sampai 10) untuk minimal 90% sesi, ${WEEKS} minggu berturut-turut.`),
    now: L('Counted from the scrim reports.', 'Dihitung dari laporan scrim.') },

  { n: 13, g: 'decide', name: L(`Practice quality of ${PQ_TARGET} or more`, `Kualitas latihan ${PQ_TARGET} atau lebih`),
    test: L(`Every SEA Games title in the hub scores ${PQ_TARGET} or more, ${WEEKS} weeks in a row. The Head Coach confirms the target.`, `Setiap title SEA Games di hub mendapat nilai ${PQ_TARGET} atau lebih, ${WEEKS} minggu berturut-turut. Pelatih Kepala mengonfirmasi targetnya.`) },
  { n: 14, g: 'decide', base: 'part', name: L('Screenshots read correctly', 'Screenshot terbaca dengan benar'),
    test: L('At least 95% of the fields right on 50 real screenshots, marked by a person.', 'Minimal 95% isian benar pada 50 screenshot asli, diperiksa oleh orang.'),
    now: L('The test tool is ready. Nobody has marked the 50 screenshots yet.', 'Alat ujinya sudah siap. Ke-50 screenshot belum diperiksa.') },
  { n: 15, g: 'decide', name: L('Opponent card a week ahead', 'Kartu lawan seminggu sebelumnya'),
    test: L(`An approved opponent card at least ${CARD_DAYS} days before every match of the next event.`, `Kartu lawan yang sudah disetujui minimal ${CARD_DAYS} hari sebelum setiap pertandingan di event berikutnya.`) },
  { n: 16, g: 'decide', base: 'none', name: L('Warning levels that fit our athletes', 'Batas peringatan yang cocok untuk atlet kita'),
    test: L('Yellow and red limits checked against at least 8 weeks of our own data, and signed by Coach Donny.', 'Batas kuning dan merah diuji dengan minimal 8 minggu data kita sendiri, dan ditandatangani Coach Donny.'),
    now: L('The limits are rules of thumb. Checks 10 to 12 have to bring in our own data first.', 'Batasnya masih aturan umum. Pemeriksaan 10 sampai 12 harus membawa data kita dulu.') },

  { n: 17, g: 'event', base: 'part', name: L('Match day without internet', 'Hari pertandingan tanpa internet'),
    test: L('Runbook, opponent card and notes open and save in flight mode for a whole match, and send themselves afterwards.', 'Runbook, kartu lawan, dan catatan bisa dibuka dan disimpan dalam mode pesawat selama satu pertandingan, lalu terkirim sendiri.'),
    now: L('The hub opens, saves and sends later; checked in a browser with the network switched off. It passes after one rehearsal on a phone in flight mode.', 'Hub terbuka, menyimpan, dan mengirim belakangan; sudah diuji di browser dengan jaringan dimatikan. Lulus setelah satu gladi di ponsel dalam mode pesawat.') },
  { n: 18, g: 'event', base: 'part', name: L('Fast on any phone', 'Cepat di semua ponsel'),
    test: L('Every page fits a 360 px phone, the hub opens within 3 seconds on slow 4G, and a scrim report takes under 2 minutes.', 'Semua halaman muat di ponsel 360 px, hub terbuka dalam 3 detik di 4G lambat, dan laporan scrim selesai kurang dari 2 menit.'),
    now: L('Pages fit. Since V1.64 the first visit takes about 1 second on slow 4G (it was 4), and a return visit 1.3 seconds (simulated, on a slow phone). Reports are not timed yet.', 'Halaman sudah muat. Sejak V1.64 kunjungan pertama sekitar 1 detik di 4G lambat (tadinya 4), dan kunjungan berikutnya 1,3 detik (simulasi, ponsel lambat). Laporan belum diukur waktunya.') },
  { n: 19, g: 'event', name: L('One page a week for leadership', 'Satu halaman seminggu untuk pimpinan'),
    test: L(`The weekly summary is published ${WEEKS} weeks in a row.`, `Ringkasan mingguan terbit ${WEEKS} minggu berturut-turut.`) },
  { n: 20, g: 'event', base: 'part', name: L('Every event reviewed', 'Setiap event dievaluasi'),
    test: L(`Every team's written review within ${REVIEW_DAYS} days of each event: the result, what worked, what changes.`, `Evaluasi tertulis tiap tim dalam ${REVIEW_DAYS} hari setelah tiap event: hasil, yang berhasil, yang diubah.`),
    now: L('Counted from the reviews in the hub.', 'Dihitung dari evaluasi di hub.') },
];

// ---------- the features that would pass them ----------
// size: S = one page or button, M = a page and a database change, L = several pages, new accounts or outside approval.
// built: the version that brought it; it stays on the list so the page shows what is done.
// from: the football or basketball hub the pattern comes from (docs/HUB_V1_63.md has the links); empty = our own need.
export const STAGES = { first: L('First', 'Pertama'), then: L('Then', 'Berikutnya'), sea: L('Before SEA Games 2027', 'Sebelum SEA Games 2027') };
export const SIZES = { S: L('Small', 'Kecil'), M: L('Medium', 'Sedang'), L: L('Large', 'Besar') };
export const FEATURES = [
  { when: 'first', size: 'S', checks: [2], built: 'V1.64', name: L('Backup you can see', 'Cadangan yang terlihat'), what: L('Every night the copy is restored and compared. Admins see the date, the time it took, and a warning when a night is missed.', 'Setiap malam salinannya dipulihkan dan dibandingkan. Admin melihat tanggal, lama waktunya, dan peringatan saat satu malam terlewat.') },
  { when: 'first', size: 'S', checks: [20], built: 'V1.64', name: L('Event review page', 'Halaman evaluasi event'), what: L('Result, three things that worked, three that change, with an owner and a date. WEC 2026 is the first.', 'Hasil, tiga hal yang berhasil, tiga yang diubah, dengan penanggung jawab dan tanggal. WEC 2026 yang pertama.') },
  { when: 'first', size: 'S', checks: [6], built: 'V1.64', name: L('"Roster is right" button', 'Tombol "Roster sudah benar"'), what: L('The coach taps it once a month, or corrects the list. The page shows who confirmed and when.', 'Pelatih mengetuknya sebulan sekali, atau memperbaiki daftarnya. Halaman menampilkan siapa yang mengonfirmasi dan kapan.') },
  { when: 'first', size: 'S', checks: [12, 16], built: 'V1.64', from: 'Catapult, KINEXON', name: L('Effort inside the scrim report', 'Tingkat usaha di laporan scrim'), what: L('Two taps at the end of the report (minutes, effort 1 to 10) replace the separate load form.', 'Dua ketukan di akhir laporan (menit, usaha 1 sampai 10) menggantikan formulir beban yang terpisah.') },
  { when: 'first', size: 'M', checks: [7, 13, 19], built: 'V1.64', name: L('Weekly reminder', 'Pengingat mingguan'), what: L('A message per team with what is still open, ready to copy into its WhatsApp group on Sunday evening. It names no one.', 'Pesan per tim berisi yang belum selesai, siap disalin ke grup WhatsApp-nya di Minggu malam. Tidak menyebut nama siapa pun.') },
  { when: 'first', size: 'S', checks: [14], name: L('Screenshot test', 'Uji screenshot'), what: L('An analyst marks 50 real screenshots once. The score decides what coaches still have to check by hand.', 'Analis memeriksa 50 screenshot asli sekali. Nilainya menentukan apa yang masih harus dicek pelatih.') },
  { when: 'then', size: 'M', checks: [9], built: 'V1.65', from: 'Kitman Labs, Teamworks', name: L('Squad availability board', 'Papan ketersediaan skuad'), what: L('Can train, limited or out: one tap per player each morning. Coaches see the status, never the reason.', 'Bisa latihan, terbatas, atau absen: satu ketukan per pemain tiap pagi. Pelatih melihat statusnya, bukan alasannya.') },
  { when: 'then', size: 'M', checks: [8], built: 'V1.65', from: 'Kitman Labs, Hudl Statsbomb', name: L('Athlete page', 'Halaman atlet'), what: L('Last games, goals, notes and attendance in one place. Each player is compared with their own earlier games, never with a teammate.', 'Game terakhir, target, catatan, dan kehadiran di satu tempat. Tiap pemain dibandingkan dengan game-nya sendiri sebelumnya, bukan dengan rekan setim.') },
  { when: 'then', size: 'L', checks: [13, 15], built: 'V1.65', name: L('A model for each of the seven games', 'Satu model untuk tiap game dari tujuh'), what: L('It learns from every scrim report how far the team is from a champion, what to practise first, and what an opponent usually does.', 'Belajar dari setiap laporan scrim: seberapa jauh tim dari juara, apa yang dilatih dulu, dan apa kebiasaan lawan.') },
  { when: 'then', size: 'L', checks: [5], built: 'V1.64', name: L('Seven more SEA Games teams', 'Tujuh tim SEA Games lagi'), what: L('Honor of Kings men and women, PUBG PC, Gran Turismo 7, E-Racing, Identity V and Arena of Valor. A team gets its pages the moment the calendar says that Indonesia enters.', 'Honor of Kings putra dan putri, PUBG PC, Gran Turismo 7, E-Racing, Identity V, dan Arena of Valor. Halaman timnya terbuka begitu kalender mencatat bahwa Indonesia ikut.') },
  { when: 'then', size: 'S', checks: [1, 5], built: 'V1.64', name: L('Season calendar editor', 'Editor kalender musim'), what: L('Admins and the Head Coach add, move or cancel an event, and write down which SEA Games events Indonesia enters. Every countdown follows.', 'Admin dan Pelatih Kepala menambah, memindahkan, atau membatalkan event, dan mencatat nomor SEA Games mana yang diikuti Indonesia. Semua hitung mundur mengikuti.') },
  { when: 'then', size: 'M', checks: [3], name: L('Invites from the hub', 'Undangan dari hub'), what: L('Invite, choose the role and resend from Users & access, through our own email sender.', 'Mengundang, memilih peran, dan mengirim ulang dari Pengguna & akses, lewat pengirim email sendiri.') },
  { when: 'then', size: 'S', checks: [18], built: 'V1.64', name: L('Lighter first visit', 'Kunjungan pertama lebih ringan'), what: L('The sign-in page comes first, the hub follows while someone signs in, Coach Donny\'s screens and the scanner only when they are opened.', 'Halaman masuk datang dulu, hub menyusul selagi orang masuk, layar Coach Donny dan pemindai hanya saat dibuka.') },
  { when: 'then', size: 'S', checks: [19], built: 'V1.64', from: 'Catapult', name: L('One-page PDF for leadership', 'PDF satu halaman untuk pimpinan'), what: L('The weekly summary as one printed A4 page: one sentence, seven teams, what needs attention and what comes next.', 'Ringkasan mingguan dalam satu halaman A4: satu kalimat, tujuh tim, yang perlu perhatian, dan yang berikutnya.') },
  { when: 'sea', size: 'L', checks: [10, 16], from: 'Teamworks', name: L('Athlete check-in on the phone', 'Check-in atlet di ponsel'), what: L('Five questions in under a minute, on the athlete\'s own account, with consent. Only the readiness staff see the answers.', 'Lima pertanyaan kurang dari satu menit, di akun atlet sendiri, dengan persetujuan. Hanya staf kesiapan yang melihat jawabannya.') },
  { when: 'sea', size: 'M', checks: [17], built: 'V1.65', name: L('Match day without internet', 'Hari pertandingan tanpa internet'), what: L('The match-day pages are kept on the device before the match and send what was typed when the connection is back.', 'Halaman hari pertandingan disimpan di perangkat sebelum laga dan mengirim yang diketik saat koneksi kembali.') },
  { when: 'sea', size: 'M', checks: [13, 15], built: 'V1.65', from: 'Synergy, Hudl', name: L('Clips linked to a report', 'Klip yang terhubung ke laporan'), what: L('One link per game, pasted under its report. Key moments, findings and an opponent\'s habits then open at their minute in the video.', 'Satu tautan per game, ditempel di bawah laporannya. Momen kunci, temuan, dan kebiasaan lawan lalu terbuka di menitnya di video.') },
];

// The roadmap for a day. state: { reports, scrims, cycle, briefs, matches, cards, reviews, rosterChecks, rosters }, the hub's own records.
export function roadmap(state = {}, asOf) {
  const s = { reports: [], scrims: [], cycle: [], briefs: [], matches: [], reviews: [], rosterChecks: [], rosters: {}, cards: {}, ...state };
  const items = MILESTONES.map((m) => { const live = LIVE[m.n]?.(s, asOf); return live ? { ...m, live: true, ...live } : { ...m, live: false, status: m.base }; });
  const count = (k) => items.filter((m) => m.status === k).length;
  return { items, done: count('done'), part: count('part'), none: count('none'), total: items.length };
}
