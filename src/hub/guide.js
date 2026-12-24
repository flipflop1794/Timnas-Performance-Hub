// V1.15 "Guide" page: how to use the hub, per task, in English and Bahasa Indonesia. Each section says who
// it is for, links to the screen, and says when a part is not switched on yet on this site.

import { tr } from './i18n.js';

// key: section id; en / id: the English and Indonesian text.
const S = (key, feat, who, open, en, id) => ({ key, feat, who, open, en, id });
export const GUIDE = [
  S('start', null, { en: 'Everyone', id: 'Semua' }, 'today',
    { title: 'Start here', steps: [
      'Sign in with the email and password from your invite. Forgot it? Use "Forgot password" on the sign-in page.',
      'The red menu (left on a laptop, top on a phone) has your areas: Home, Today, your game(s), Performance, Staff. Title coaches see only their own game. Screens not in use yet are hidden: "Show all tools" brings them back.',
      'EN | ID switches the language. Names, notes and numbers stay as written.',
      'On a phone: open the hub in Chrome or Safari, then "Add to Home screen". It opens like an app.',
      'Want to practise first? Press "Demo sandbox": sample data, nothing is saved, nobody else sees it. Press again to leave.',
    ] },
    { title: 'Mulai di sini', steps: [
      'Masuk dengan email dan kata sandi dari undangan. Lupa? Pakai "Lupa kata sandi?" di halaman masuk.',
      'Menu merah (kiri di laptop, atas di HP) berisi area Anda: Beranda, Hari ini, game Anda, Performa, Staf. Pelatih title hanya melihat game-nya sendiri. Layar yang belum dipakai disembunyikan: "Tampilkan semua" memunculkannya lagi.',
      'EN | ID mengganti bahasa. Nama, catatan dan angka tetap seperti ditulis.',
      'Di HP: buka hub di Chrome atau Safari, lalu "Add to Home screen". Hub terbuka seperti aplikasi.',
      'Mau latihan dulu? Tekan "Demo sandbox": data contoh, tidak disimpan, tidak dilihat orang lain. Tekan lagi untuk keluar.',
    ] }),
  S('report', null, { en: 'Title coaches, analysts', id: 'Pelatih title, analis' }, 'reports-all',
    { title: 'File the daily scrim report', steps: [
      'Fastest: on Today or your game → Scrims & practice, press "Log the result" on the planned session. The report opens with partner, focus and drills filled in. Or open your game → Scrim reports.',
      'Three steps: 1 Result (per map, match or game, or a screenshot), 2 How it went (speak or type once; the AI fills the boxes), 3 Check and save. The line above Save says what is still needed.',
      'One report per sparring partner, the same day; "Copy setup from last report" saves typing for the next one. Saving also closes the planned session and records the objective results.',
      'Player notes are about performance only. No health, family or contact details (the hub refuses phone and ID numbers).',
      'Made a mistake? Press "Edit" on the saved report (the author, the Head Coach, assistant coaches and admins). The database keeps the old version: "Edited 1×" shows who changed what, and when.',
      'At the top of Scrim reports, the title\'s coaches see 🔥 days of reports in a row (every report of the title counts, whoever files it), ✅ their own days signed in, the days to the next event and the milestones. Up to 2 days off a week never break a streak.',
      'MLBB and MLBB Women: step 1 is the Scrim Log. Pick the time slot, then "+ Add game" for every game: tap the result, FP or SP, and one hero per player in pick order. The portraits are the heroes each player used before; "Other" lets you type one. Bans, the opponent\'s picks, stats, duration (digits only: 2040 = 20:40), a note and the VOD link are optional. The report\'s result is counted from the games; "Download games (Scrim Log format)" gives the same columns as the Scrim Log export.',
    ] },
    { title: 'Isi laporan scrim harian', steps: [
      'Paling cepat: di Hari saya atau game Anda → Scrim & latihan, tekan "Catat hasil" pada sesi yang direncanakan. Laporan terbuka dengan lawan, fokus dan drill sudah terisi. Atau buka game Anda → Laporan scrim.',
      'Tiga langkah: 1 Hasil (per map, match atau game, atau screenshot), 2 Jalannya sesi (bicara atau ketik sekali; AI mengisi kotaknya), 3 Cek dan simpan. Baris di atas tombol Simpan menyebut yang masih perlu.',
      'Satu laporan per lawan sparring, di hari yang sama; "Copy setup from last report" menghemat ketikan untuk laporan berikutnya. Menyimpannya juga menutup sesi yang direncanakan dan mencatat hasil objektif.',
      'Catatan pemain hanya soal performa. Tanpa kesehatan, keluarga atau kontak (hub menolak nomor HP dan nomor ID).',
      'Ada yang salah? Tekan "Ubah" pada laporan tersimpan (penulis, Head Coach, asisten pelatih dan admin). Database menyimpan versi lama: "Diubah 1×" menunjukkan siapa mengubah apa, dan kapan.',
      'Di atas Laporan scrim, pelatih sebuah title melihat 🔥 hari laporan beruntun (semua laporan title itu dihitung, siapa pun yang mengisi), ✅ hari login mereka sendiri, hari menuju event berikutnya dan lencana. Libur sampai 2 hari per minggu tidak memutus streak.',
      'MLBB dan MLBB Women: langkah 1 adalah Scrim Log. Pilih slot waktu, lalu "+ Tambah game" untuk setiap game: ketuk hasil, FP atau SP, dan satu hero per pemain sesuai urutan pick. Gambarnya adalah hero yang pernah dipakai tiap pemain; "Lain" untuk mengetik hero lain. Ban, pick lawan, statistik, durasi (angka saja: 2040 = 20:40), catatan, dan link VOD boleh dikosongkan. Hasil laporan dihitung dari game; "Unduh game (format Scrim Log)" memberi kolom yang sama dengan ekspor Scrim Log.',
    ] }),
  // V1.65 the learning models, one per team, and what feeds them.
  S('models', null, { en: 'Title coaches, Head Coach', id: 'Pelatih title, Head Coach' }, 'models',
    { title: 'The AI model of your team', steps: [
      'Your game → AI model says what to practise first, why, with which drill, and when it worked. "Put it in the next session" copies the drill into your next session.',
      'It learns from key moments. In the scrim report, tap them for each game: about five taps, for example first turtle, first lord, gold at 8:00. A game without them teaches the model almost nothing.',
      'With few games it stays close to general advice and says so. The page shows how many games it has learned from and how many it needs.',
      '"Distance to a champion": the blue dot is our level, the light band is where we probably are, the checkered line is a champion. A wide band means: more games are needed.',
      'Your game → Opponents: "Add a match" from a video, about a minute each. From three matches on, the page compares them with us and names their habits.',
      'The training plan until the next event stands on the same page. Change what does not fit, then "Start this plan". The hub checks each block with the scrim reports.',
      'The model shows what goes together with winning. It does not promise a result; the coach decides.',
    ] },
    { title: 'Model AI tim Anda', steps: [
      'Game Anda → Model AI menunjukkan apa yang dilatih dulu, alasannya, drill-nya, dan kapan latihan itu berhasil. "Masukkan ke sesi berikutnya" menyalin drill ke sesi Anda berikutnya.',
      'Model belajar dari momen kunci. Di laporan scrim, ketuk momen kunci tiap game: sekitar lima ketukan, misalnya turtle pertama, lord pertama, gold menit 8. Game tanpa momen kunci hampir tidak mengajari model apa pun.',
      'Kalau game masih sedikit, sarannya dekat dengan saran umum, dan halaman itu mengatakannya. Di sana terlihat sudah berapa game yang dipelajari dan berapa yang dibutuhkan.',
      '"Jarak ke tim juara": titik biru adalah level kita, pita muda adalah kisaran level kita yang sebenarnya, garis kotak-kotak adalah tim juara. Pita yang lebar berarti butuh lebih banyak game.',
      'Game Anda → Lawan: "Tambah match" dari video, sekitar satu menit per match. Mulai match ketiga, halaman itu membandingkan mereka dengan kita dan menyebut kebiasaannya.',
      'Rencana latihan sampai event berikutnya ada di halaman yang sama. Ubah yang tidak cocok, lalu "Mulai rencana ini". Hub memeriksa setiap blok lewat laporan scrim.',
      'Model menunjukkan apa yang berjalan bersama kemenangan. Model tidak menjanjikan hasil; pelatih yang memutuskan.',
    ] }),
  S('video', null, { en: 'Title coaches, analysts', id: 'Pelatih title, analis' }, 'reports-all',
    { title: 'Video links that open at the right minute', steps: [
      'Open a saved scrim report and paste one video link per game. In YouTube, pause where the game starts and use "Copy video URL at current time".',
      'Is the next game in the same video? Type only its minute.',
      'The key moments then get a link that opens ten seconds before. If you did not type the minute of a moment, the link opens at the start of the game and says "from".',
      'On the AI model page, "Copy the links for the players" gives a message for the WhatsApp group. It names no player.',
    ] },
    { title: 'Tautan video yang terbuka di menit yang tepat', steps: [
      'Buka laporan scrim yang tersimpan dan tempel satu tautan video per game. Di YouTube, jeda di awal game lalu pakai "Salin URL video pada waktu saat ini".',
      'Game berikutnya ada di video yang sama? Cukup ketik menitnya.',
      'Momen kunci lalu mendapat tautan yang terbuka sepuluh detik sebelumnya. Kalau menit sebuah momen tidak diketik, tautannya terbuka di awal game dan bertuliskan "mulai".',
      'Di halaman Model AI, "Salin tautan untuk pemain" memberi pesan untuk grup WhatsApp. Nama pemain tidak disebut.',
    ] }),
  S('day', null, { en: 'Title coaches, support staff', id: 'Pelatih title, staf pendukung' }, 'today',
    { title: 'Who can train today, and the athlete page', steps: [
      'Every morning on My day: "Can", "Limited" or "Out" for each player. All start as "Can"; change who cannot, then save.',
      'The hub never asks why. Whoever needs the reason asks the support staff.',
      'Tap a player\'s name in the squad to open the athlete page: last games, change against their own earlier games, goals, attendance and what the coaches wrote. Nothing about health is on it, and players are not ranked against each other.',
    ] },
    { title: 'Siapa bisa latihan hari ini, dan halaman atlet', steps: [
      'Setiap pagi di Hari saya: "Bisa", "Terbatas", atau "Tidak bisa" untuk tiap pemain. Semua mulai dari "Bisa"; ubah yang tidak bisa, lalu simpan.',
      'Hub tidak pernah menanyakan alasannya. Yang perlu tahu bertanya ke staf pendukung.',
      'Ketuk nama pemain di skuad untuk membuka halaman atlet: game terakhir, perubahan dibanding game sebelumnya, target, kehadiran, dan catatan pelatih. Tidak ada data kesehatan di sana, dan pemain tidak diperingkat satu sama lain.',
    ] }),
  S('support', 'support', { en: 'Team doctor, physios, physical coach, psychologist', id: 'Dokter tim, fisio, pelatih fisik, psikolog' }, 'support',
    { title: 'Support staff: the daily report', steps: [
      'Performance → Daily report. One row per athlete: what was done, findings, follow-up. Psychologists also pick the session (formal, informal counselling, observation) and write a prognosis; physios keep body region and VAS.',
      'Your week is on its own tab, "Weekly progress": the days you reported, athletes handled, visits, your recap for WhatsApp, day by day. A day without a report has "Add it": it opens the Daily report on that date.',
      '"My achievements" on Weekly progress: 🔥 days reported in a row, ✅ days you opened the hub in a row, the days to the next event and your milestones (first report, 7 days in a row, full week, visits, follow-ups closed). Up to 2 days off a week never break a streak. Only you see your own; the Head Coach team sees the numbers next to each name.',
      'Fastest: paste the message you send to the WhatsApp group and press "Fill the form (AI)". Check the rows (athlete, finding, treatment, VAS), then "Save report". The group can keep going: "Copy for WhatsApp" gives the same text back.',
      'Only you, Coach Donny, the Head Coach and admins read the details. Tick "Tell the coach" on an athlete to send one neutral line (no diagnosis) to that team\'s coaches.',
      'Each of you sees "My summary" (your own reports only; other support staff cannot see it). Made a mistake? "Edit": the database records who changed what, and when. Coach Donny, the Head Coach and admins see "Support team progress": per person, per team, what to watch and every edit.',
    ] },
    { title: 'Tim pendukung: laporan harian', steps: [
      'Performa → Laporan harian. Satu baris per atlet: yang dilakukan, temuan, tindak lanjut. Psikolog juga memilih jenis sesi (konseling formal, informal, observasi) dan menulis prognosis; fisio tetap mengisi area tubuh dan VAS.',
      'Minggu Anda ada di tab sendiri, "Progres mingguan": hari lapor, atlet ditangani, kunjungan, rekap untuk WhatsApp, hari demi hari. Hari tanpa laporan punya tombol "Tambahkan": membuka Laporan harian pada tanggal itu.',
      '"Pencapaian saya" di Progres mingguan: 🔥 hari lapor beruntun, ✅ hari login beruntun, hari menuju event berikutnya dan lencana Anda (laporan pertama, 7 hari beruntun, minggu penuh, kunjungan, tindak lanjut tuntas). Libur sampai 2 hari per minggu tidak memutus streak. Hanya Anda yang melihat milik Anda; tim Head Coach melihat angkanya di samping setiap nama.',
      'Paling cepat: tempel pesan yang Anda kirim ke grup WhatsApp lalu tekan "Isi formulir (AI)". Cek barisnya (atlet, temuan, tindakan, VAS), lalu "Simpan laporan". Grup tetap jalan: "Salin untuk WhatsApp" memberi teks yang sama.',
      'Detailnya hanya dibaca Anda, Coach Donny, Head Coach dan admin. Centang "Beri tahu pelatih" pada atlet untuk mengirim satu kalimat netral (tanpa diagnosis) ke pelatih timnya.',
      'Masing-masing melihat "Ringkasan saya" (hanya laporan Anda sendiri; staf pendukung lain tidak bisa melihatnya). Ada yang salah? "Ubah": database mencatat siapa mengubah apa, dan kapan. Coach Donny, Head Coach dan admin melihat "Progres tim pendukung": per orang, per tim, yang perlu dipantau dan setiap perubahan.',
    ] }),
  S('pelatnas', 'pelatnas', { en: 'All staff; camp dates: Head Coach, admins', id: 'Semua staf; tanggal pelatnas: Head Coach, admin' }, 'pel-day',
    { title: 'Pelatnas: dates, availability, attendance', steps: [
      'Pelatnas → Availability: the camp dates stay "TBD" until the Head Coach or an admin records them, and "proposed" until PB ESI confirms them.',
      'Send players the ready message (Bahasa Indonesia or English, "Copy message"). It asks only for dates and a reason category.',
      'Record each answer: status, available from–to, dates not possible with a reason category. No health, family or contact details.',
      'Plan every session (scrim, review, individual practice, physical) in your game\'s Scrims & practice tab. It then shows on Pelatnas → Schedule & attendance.',
      'Take attendance per session: "Everyone present", then change who was late, absent or excused, and press "Save attendance". Today shows how many players have not answered and how many sessions still need attendance.',
    ] },
    { title: 'Pelatnas: tanggal, ketersediaan, kehadiran', steps: [
      'Pelatnas → Ketersediaan: tanggal pelatnas tetap "TBD" sampai Head Coach atau admin mencatatnya, dan "usulan" sampai PB ESI mengonfirmasi.',
      'Kirim pesan siap pakai ke pemain (Bahasa Indonesia atau English, "Copy message"). Pesan hanya menanyakan tanggal dan kategori alasan.',
      'Catat setiap jawaban: status, tersedia dari–sampai, tanggal yang tidak bisa dengan kategori alasan. Tanpa info kesehatan, keluarga atau kontak.',
      'Rencanakan setiap sesi (scrim, review, latihan individu, fisik) di tab Scrim & latihan game Anda. Sesi lalu muncul di Pelatnas → Jadwal & absensi.',
      'Isi kehadiran per sesi: "Everyone present", lalu ubah yang terlambat, absen atau izin, tekan "Save attendance". Hari saya menunjukkan berapa pemain belum menjawab dan berapa sesi belum diisi kehadirannya.',
    ] }),
  S('ai', 'ai', { en: 'All title coaches and analysts', id: 'Semua pelatih title dan analis' }, 'reports-all',
    { title: 'AI is on: use it for scrim documentation and practice', steps: [
      'AI is switched on in the hub (since 12 Nov 2026). It does the typing and the counting; you check, decide and confirm. Nothing is saved until you press Save or Confirm.',
      'Screenshot to game record (MLBB, MLBB Women, Dota 2): in the scrim report, under Games, press "Add game from screenshot". You can select the end-of-game screen together with the second screen and the draft or loading screen: the AI sorts them, and the draft fills the heroes. Orange cells are the ones to check. Press "Confirm game". This replaces typing 80–100 numbers per game.',
      'Paste your WhatsApp recap (all 7 titles): at the top of the scrim report, paste the recap you send to the group, or dictate it, then press "Fill the report". The AI fills the partner, the score per map, match or game, and your own words into what worked, what failed and the change for next time. A score that is not in your text is never filled in. Read it, fix it, save it. Health and personal details are left out.',
      'After you save: the report shows up to three lines "For the next session" (what repeated, one focus, one question for the players), written from your own reports only. Tap "Use as next focus" or "Ignore". A focus you use appears in "Before today\'s session" on My day, with a WhatsApp copy.',
      'Look for patterns (MLBB, MLBB Women, Dota 2 → Patterns): once games are confirmed, the AI writes up to 5 findings, each quoting the hub\'s own numbers. Under 5 games a finding is only an early sign. Mark each one useful, already known or wrong; that steers the next ones.',
      'Turn it into practice: in Scrims & practice press "Suggest a focus". The AI reads your last reports, findings and objectives and suggests one focus, a drill and how to check it. "Use in the plan below" copies it into the plan. The next report asks "Did we fix it?" about the last adjustment.',
      'Good habits: one screenshot per game, taken straight after it ends; never trust a hero the AI marked as unsure; if the AI is busy or a screenshot is bad, "Add game by hand" and normal typing always work. Each person can use AI up to 300 times a day.',
    ] },
    { title: 'AI sudah aktif: pakai untuk dokumentasi scrim dan latihan', steps: [
      'AI sudah aktif di hub (sejak 12 Nov 2026). AI yang mengetik dan menghitung; Anda yang mengecek, memutuskan dan mengonfirmasi. Tidak ada yang tersimpan sebelum Anda menekan Simpan atau Konfirmasi.',
      'Screenshot jadi data game (MLBB, MLBB Women, Dota 2): di laporan scrim, bagian Game, tekan "Add game from screenshot". Anda bisa memilih layar akhir game bersama layar kedua dan layar draft atau loading: AI memilahnya, dan draft mengisi hero. Sel oranye yang perlu dicek. Tekan "Confirm game". Ini menggantikan mengetik 80–100 angka per game.',
      'Tempel rekap WhatsApp (7 nomor): di bagian atas laporan scrim, tempel rekap yang Anda kirim ke grup, atau diktekan, lalu tekan "Fill the report". AI mengisi lawan, skor per map, pertandingan atau game, dan kata-kata Anda sendiri ke yang berhasil, yang gagal dan perubahan untuk sesi berikutnya. Skor yang tidak ada di teks Anda tidak pernah diisi. Baca, perbaiki, simpan. Info kesehatan dan pribadi dikeluarkan.',
      'Setelah menyimpan: laporan menampilkan sampai tiga baris "For the next session" (apa yang berulang, satu fokus, satu pertanyaan untuk pemain), ditulis hanya dari laporan Anda sendiri. Tekan "Use as next focus" atau "Ignore". Fokus yang Anda pakai muncul di "Before today\'s session" di Hari saya, dengan salinan untuk WhatsApp.',
      'Cari pola (MLBB, MLBB Women, Dota 2 → Pola): setelah ada game terkonfirmasi, AI menulis sampai 5 temuan, masing-masing mengutip angka dari hub. Di bawah 5 game, temuan hanya tanda awal. Tandai setiap temuan berguna, sudah tahu atau salah; itu mengarahkan temuan berikutnya.',
      'Jadikan latihan: di Scrim & latihan tekan "Suggest a focus". AI membaca laporan terakhir, temuan dan objektif, lalu menyarankan satu fokus, satu drill dan cara mengeceknya. "Use in the plan below" menyalinnya ke rencana. Laporan berikutnya menanyakan "Did we fix it?" untuk penyesuaian terakhir.',
      'Kebiasaan baik: satu screenshot per game, diambil langsung setelah selesai; jangan percaya hero yang ditandai ragu oleh AI; kalau AI sibuk atau screenshot jelek, "Add game by hand" dan mengetik biasa selalu bisa. Setiap orang bisa memakai AI sampai 300 kali per hari.',
    ] }),
  S('capture', 'capture', { en: 'MLBB, MLBB Women, Dota 2 coaches', id: 'Pelatih MLBB, MLBB Women, Dota 2' }, 'mlbb-reports',
    { title: 'Games from end-of-game screenshots', steps: [
      'MLBB and MLBB Women: add a game, enter our five heroes and roster players, then press "Scan results (local OCR)". Select the K/D/A + Gold and Damage result screenshots in either order, review all five rows, and apply them before confirming the game. "Batch scan session (local OCR)" scans games already added. Images stay on this device.',
      'In the report form, under Games, press "Read a screenshot" and pick the end-of-game screenshot (Dota: add the second screen with "Add another screenshot").',
      'Check every value. Highlighted cells are where the AI was unsure or a check failed (kills do not add up, unknown hero, duplicate hero). Tap a suggested hero to fill it.',
      'MLBB: set the map side (blue/red) yourself; it is not on the screenshot.',
      'Press "Confirm game". Nothing is saved before that. Confirmed games fill the report\'s W-L.',
      'No AI or a bad screenshot? "Add game by hand" gives the same screen empty. A saved game can be fixed with "Fix" under the report.',
    ] },
    { title: 'Game dari screenshot akhir game', steps: [
      'MLBB dan MLBB Women: tambah game, isi lima hero serta pemain tim kita, lalu tekan "Scan results (local OCR)". Pilih screenshot hasil K/D/A + Gold dan Damage dalam urutan bebas, periksa kelima baris, lalu terapkan sebelum mengonfirmasi game. "Batch scan session (local OCR)" memindai game yang sudah ditambahkan. Gambar tetap di perangkat ini.',
      'Di form laporan, bagian Game, tekan "Read a screenshot" dan pilih screenshot akhir game (Dota: tambah layar kedua dengan "Add another screenshot").',
      'Cek setiap nilai. Sel yang disorot berarti AI ragu atau pengecekan gagal (kill tidak cocok, hero tidak dikenal, hero ganda). Ketuk hero yang disarankan untuk mengisi.',
      'MLBB: isi sisi map (blue/red) sendiri; tidak ada di screenshot.',
      'Tekan "Confirm game". Belum ada yang tersimpan sebelum itu. Game yang dikonfirmasi mengisi W-L laporan.',
      'Tanpa AI atau screenshot buruk? "Add game by hand" memberi layar yang sama kosong. Game tersimpan bisa diperbaiki lewat "Fix" di bawah laporan.',
    ] }),
  S('debrief', 'ai', { en: 'All title coaches', id: 'Semua pelatih title' }, 'reports-all',
    { title: 'Say it once (dictated debrief)', steps: [
      'In the report form, open "Say it once" and dictate or type one note about the session.',
      'The AI moves your own words into the report fields. Any field with words you did not say is flagged: read it before saving.',
      'Health, sleep, mood, family and contact details are left out automatically (wellbeing goes to Coach Donny).',
    ] },
    { title: 'Say it once (debrief diktekan)', steps: [
      'Di form laporan, buka "Say it once" lalu diktekan atau ketik satu catatan tentang sesi.',
      'AI memindahkan kata-kata Anda sendiri ke kolom laporan. Kolom berisi kata yang tidak Anda ucapkan ditandai: baca sebelum menyimpan.',
      'Kesehatan, tidur, mood, keluarga dan kontak otomatis dikeluarkan (wellbeing ke Coach Donny).',
    ] }),
  S('patterns', 'capture', { en: 'MLBB, MLBB Women, Dota 2 staff', id: 'Staf MLBB, MLBB Women, Dota 2' }, 'mlbb-patterns',
    { title: 'Patterns and findings', steps: [
      'Your game → Analysis → Patterns: numbers the hub computes from confirmed games only (side, game length, first pick, heroes, bans against us, partner level, per player). "Under 5 games" means: do not act on it yet.',
      '"Look for patterns (AI)" proposes up to five findings. The hub drops any that use a number it did not compute.',
      'Mark each finding useful / already known / wrong. Findings marked known or wrong are not repeated until 5 more games back them.',
      '"Turn into a proposal" sends it to the usual approver (Staff → Coaching cycle).',
    ] },
    { title: 'Pola dan temuan', steps: [
      'Game Anda → Analisis → Pola: angka yang dihitung hub dari game terkonfirmasi saja (side, durasi, first pick, hero, ban terhadap kita, level lawan, per pemain). "Di bawah 5 game" artinya: jangan diputuskan dulu.',
      '"Look for patterns (AI)" mengusulkan sampai lima temuan. Hub membuang temuan yang memakai angka yang tidak dihitung hub.',
      'Tandai tiap temuan: berguna, sudah tahu, atau salah. Temuan yang sudah diketahui atau salah tidak diulang sampai ada 5 game baru.',
      '"Turn into a proposal" mengirimnya ke penyetuju biasa (Staf → Siklus coaching).',
    ] }),
  S('draft', 'draftRoom', { en: 'MLBB and MLBB Women staff', id: 'Staf MLBB dan MLBB Women' }, 'mlbb-draft',
    { title: 'Draft Room', steps: [
      'MLBB → Draft Room. Mock draft: choose our side and opponent, press "Start the clock", type a hero and press Enter (or tap a quick pick). "No ban" if a ban ran out of time. Save the draft at the end.',
      'Draft books: one per opponent (bans, protect, flex picks, plan per side). Every save is a new version; another coach approves it. The approved book shows on the opponent card.',
      'Hero pools: rate each player\'s heroes main / can play / learning. Suggestions come from confirmed scrim games.',
      'Drills: write a draft situation and a question, then run it against the clock with each player.',
      'Pro games: an analyst imports public pro games as CSV (format on the page). They stay apart from our numbers.',
    ] },
    { title: 'Draft Room', steps: [
      'MLBB → Draft Room. Mock draft: pilih side kita dan lawan, tekan "Start the clock", ketik hero lalu Enter (atau ketuk pilihan cepat). "No ban" jika waktu ban habis. Simpan draft di akhir.',
      'Draft book: satu per lawan (ban, protect, flex pick, rencana per side). Setiap simpan jadi versi baru; pelatih lain yang menyetujui. Book yang disetujui tampil di kartu lawan.',
      'Hero pool: nilai hero tiap pemain: utama, bisa main, atau sedang belajar. Saran diambil dari game scrim terkonfirmasi.',
      'Drill: tulis situasi draft dan pertanyaan, lalu jalankan dengan waktu untuk tiap pemain.',
      'Pro games: analis mengimpor game pro publik dalam CSV (format ada di halaman). Data ini terpisah dari angka kita.',
    ] }),
  S('readiness', 'donny', { en: 'Coach Donny, admins', id: 'Coach Donny, admin' }, 'readiness',
    { title: 'Athlete readiness (Coach Donny\'s system)', steps: [
      'Performance → Athlete readiness opens Coach Donny\'s own system, signed in with your hub account. Only Coach Donny and admins can see it.',
      'Before the first check-in: as Super admin (admins: "View as" the BTN chair / team manager), record each athlete\'s data consent. Check-ins count only after that.',
      'Staff entry: "Enter for an athlete" opens that athlete\'s check-in and session-RPE screens; fill them in with the athlete. A yellow bar shows it is a staff entry.',
      'Team board, notes and follow-ups, score settings and the audit log are on the left menu. Scores and thresholds are Coach Donny\'s; the hub only stores them.',
      '"Hub view" shows the same scores on the hub\'s board.',
    ] },
    { title: 'Kesiapan atlet (sistem Coach Donny)', steps: [
      'Performa → Kesiapan atlet membuka sistem Coach Donny sendiri, masuk dengan akun hub Anda. Hanya Coach Donny dan admin yang bisa melihat.',
      'Sebelum check-in pertama: sebagai Super admin (admin: "View as" Ketua BTN / manajer tim), catat persetujuan data tiap atlet. Check-in baru dihitung setelah itu.',
      'Entri staf: "Enter for an athlete" membuka layar check-in dan RPE sesi atlet itu; isi bersama atletnya. Bar kuning menandai entri staf.',
      'Papan tim, catatan dan tindak lanjut, pengaturan skor dan log audit ada di menu kiri. Skor dan ambang milik Coach Donny; hub hanya menyimpan.',
      '"Hub view" menampilkan skor yang sama di papan hub.',
    ] }),
  S('competitors', null, { en: 'All staff', id: 'Semua staf' }, 'comp-card',
    { title: 'Competitors and the opponent card', steps: [
      'Competitors → All nations / Nation profile: the nations we may meet, event by event. The lists come from Tournament → Season calendar; the next event is shown first, and the switch at the top shows another one. Add notes, tiers and VODs per title under Competitors → Notes per title (with a source; observed or hypothesis).',
      'Scouting coverage → "Scout next": unscouted threats first, then old notes. A note counts as old after 90 days, after 45 days from four months before the event, and after 21 days in the last six weeks.',
      'Opponent card: pick title and nation. The hub fills tier, notes, roster, reviewed VODs, heroes both sides play (Dota) and our draft book (MLBB). You add 1–3 key points, likely plan, our answer; the focus owner approves. Print or download.',
    ] },
    { title: 'Kompetitor dan kartu lawan', steps: [
      'Kompetitor → Semua negara / Profil negara: negara yang mungkin kita hadapi, per event. Daftarnya dari Turnamen → Kalender musim; event berikutnya tampil dulu, dan tombol di atas menampilkan event lain. Tambah catatan, tier dan VOD per title di Kompetitor → Catatan per title (dengan sumber; teramati atau hipotesis).',
      'Cakupan scouting → "Scout berikutnya": ancaman yang belum di-scout dulu, lalu catatan lama. Catatan dihitung lama setelah 90 hari, setelah 45 hari mulai empat bulan sebelum event, dan setelah 21 hari di enam minggu terakhir.',
      'Kartu lawan: pilih title dan negara. Hub mengisi tier, catatan, roster, VOD, hero yang dimainkan kedua tim (Dota) dan draft book kita (MLBB). Anda menambah 1–3 poin kunci, rencana lawan, jawaban kita; penanggung jawab fokus menyetujui. Cetak atau unduh.',
    ] }),
  S('tournament', null, { en: 'Head Coach, focus owners, Coach Donny', id: 'Head Coach, penanggung jawab fokus, Coach Donny' }, 'tour-runbook',
    { title: 'Tournament week', steps: [
      'Tournament → Match-day runbook: the D-1 to match-start checklist per title. It says "not yet agreed" until the staff edit it.',
      'Pick the event, add a card per match and tick items by name. With a start time, every line shows its clock time. Opponent not drawn yet, or a new time? Tap Change under the match.',
      'On the day, My day opens with the match: what is next on the checklist, the notes between games, and the result. A wrong result or note: tap Correct.',
      'No internet at the venue? Open the runbook once with a connection, on the phone you will use, and wait for "This device is ready". The pages of the match then open without a signal, and what you type is sent later. If two people changed the same thing, the hub asks which one to keep. Signing out clears the device.',
      'Between games: per game, side, outcome, worked, failed, one required adjustment. Coaching-contact rules are still unconfirmed with IESF.',
      'Tournament → Event review: within two weeks after an event each team writes what worked and what changes, each change with a name and a day.',
      'Tournament → Season calendar: every event we prepare for, and which SEA Games events Indonesia enters. The Head Coach and admins add, move or cancel an event; every countdown follows.',
      'Seven SEA Games titles have pages ready but no place in the menu yet: Honor of Kings, Honor of Kings Women, PUBG PC, Gran Turismo 7, E-Racing, Identity V, Arena of Valor. Set one to "Enters" in the season calendar and its team appears for everyone, with its first four steps. An admin can also open one for a single person under Staff → Users & access.',
    ] },
    { title: 'Pekan turnamen', steps: [
      'Turnamen → Runbook hari pertandingan: checklist H-1 sampai mulai pertandingan per title. Tertulis "belum disepakati" sampai staf mengubahnya.',
      'Pilih event, tambahkan satu kartu per pertandingan dan centang item dengan nama. Jika jam mulai diisi, tiap baris menampilkan jamnya. Lawan belum diundi, atau jam berubah? Ketuk Ubah di bawah pertandingan.',
      'Di hari pertandingan, Hari saya dimulai dengan pertandingan itu: langkah berikutnya di checklist, catatan antar game, dan hasilnya. Hasil atau catatan salah: ketuk Koreksi.',
      'Tidak ada internet di venue? Buka runbook sekali dengan internet, di HP yang akan dipakai, dan tunggu tulisan "Perangkat ini siap". Halaman pertandingan lalu terbuka tanpa sinyal, dan yang Anda ketik dikirim setelahnya. Kalau dua orang mengubah hal yang sama, hub bertanya mana yang dipakai. Keluar dari akun menghapus isi perangkat.',
      'Antar game: per game, side, hasil, yang berhasil, yang gagal, satu penyesuaian wajib. Aturan kontak pelatih masih belum dikonfirmasi IESF.',
      'Turnamen → Evaluasi event: dalam dua minggu setelah event, tiap tim menulis yang berhasil dan yang diubah, tiap perubahan dengan nama dan tanggal.',
      'Turnamen → Kalender musim: semua event yang kita persiapkan, dan nomor SEA Games mana yang diikuti Indonesia. Pelatih Kepala dan admin menambah, memindahkan, atau membatalkan event; semua hitung mundur mengikuti.',
      'Tujuh title SEA Games sudah punya halaman tetapi belum ada di menu: Honor of Kings, Honor of Kings Women, PUBG PC, Gran Turismo 7, E-Racing, Identity V, Arena of Valor. Ubah salah satunya menjadi "Ikut" di kalender musim, lalu timnya muncul untuk semua orang, lengkap dengan empat langkah pertama. Admin juga bisa membukanya untuk satu orang saja di Staf → Pengguna & akses.',
    ] }),
  S('cycle', null, { en: 'All staff', id: 'Semua staf' }, 'staff-cycle',
    { title: 'Proposals, approvals and player plans', steps: [
      'Ideas become proposals (from a finding, an observation or a report). The approver is shown on each one: Head Coach, admin, or the assistant coach for that game.',
      'Today → My day lists what waits for you. Staff → Coaching cycle also shows the suggestions drawn from the Dota 2 club data. Brainstorm (ask the AI) opens from your game → Analysis.',
      'Performance → Player plans: goals per player (game, physical, mental), with a measure, owner and due date. A goal can follow a scrim stat automatically.',
    ] },
    { title: 'Usulan, persetujuan dan rencana pemain', steps: [
      'Ide menjadi usulan (dari temuan, observasi atau laporan). Penyetuju tertulis di tiap usulan: Head Coach, admin, atau asisten pelatih game itu.',
      'Hari ini → Hari saya menampilkan yang menunggu Anda. Staf → Siklus coaching juga menampilkan saran dari data klub Dota 2. Brainstorm (tanya AI) dibuka dari game Anda → Analisis.',
      'Performa → Rencana pemain: target per pemain (game, fisik, mental), dengan ukuran, penanggung jawab dan tenggat. Target bisa mengikuti statistik scrim otomatis.',
    ] }),
  S('admin', null, { en: 'Admins', id: 'Admin' }, 'admin-users',
    { title: 'For admins', steps: [
      'Staff → Users & access: give each invited person a role and their games. Changes apply after they reload.',
      'Support staff (team doctor, physios, physical coach, psychologist): pick their job under "Support staff job"; that also gives the support role. They see only Performance → Support staff and the Guide.',
      '"What is switched on" lists newer parts not yet active on this site and what to run.',
      '"AI use this month": calls, failures and estimated cost. Set the real monthly limit in the Claude Console.',
      'Export: one JSON file of everything you can read. It may contain wellbeing data: store it securely.',
    ] },
    { title: 'Untuk admin', steps: [
      'Staf → Pengguna & akses: beri setiap orang yang diundang peran dan game-nya. Berlaku setelah mereka memuat ulang.',
      'Tim pendukung (dokter, fisio, pelatih fisik, psikolog): pilih jabatannya di "Support staff job"; itu sekaligus memberi peran tim pendukung. Mereka hanya melihat Performa → Tim pendukung dan Panduan.',
      '"What is switched on" menampilkan bagian baru yang belum aktif di situs ini dan apa yang perlu dijalankan.',
      '"AI use this month": jumlah panggilan, gagal dan perkiraan biaya. Atur batas bulanan sebenarnya di Claude Console.',
      'Ekspor: satu file JSON berisi semua yang bisa Anda baca. Bisa berisi data wellbeing: simpan dengan aman.',
    ] }),
  S('rules', null, { en: 'Everyone', id: 'Semua' }, null,
    { title: 'What the hub never does', steps: [
      'It does not show or promise dates or budgets until PB ESI confirms them.',
      'It does not invent numbers: every figure comes from your entries, confirmed games or a named public source.',
      'It does not diagnose. Wellbeing and readiness stay with Coach Donny.',
    ] },
    { title: 'Yang tidak pernah dilakukan hub', steps: [
      'Tidak menampilkan atau menjanjikan tanggal atau anggaran sebelum PB ESI mengonfirmasi.',
      'Tidak mengarang angka: setiap angka berasal dari isian Anda, game terkonfirmasi atau sumber publik yang disebutkan.',
      'Tidak mendiagnosis. Wellbeing dan kesiapan tetap di Coach Donny.',
    ] }),
];

// V1.23: the Indonesian guide quotes button names. Buttons are translated on screen, so a quoted English label
// is swapped for the same translation the button shows ("Copy setup from last report" → "Salin pengaturan…").
const quoteLabels = (s) => s.replace(/"([A-Z][A-Za-z ,'()&?\-]+)"/g, (m, label) => { const t = tr(label); return t ? `"${t}"` : m; });
export function guidePage({ lang = 'en', feat = {}, isAdmin = false, esc, tag }) {
  const L = lang === 'id' ? 'id' : 'en';
  const step = (s) => (L === 'id' ? quoteLabels(s) : s);
  const list = GUIDE.filter((g) => g.key !== 'admin' || isAdmin);
  const pending = (g) => g.feat && feat[g.feat] === false;
  const toc = list.map((g) => `<button type="button" class="chip" data-guide-jump="${g.key}">${esc(g[L].title)}</button>`).join('');
  // On a phone the closed sections are the table of contents themselves.
  const phone = !!globalThis.matchMedia?.('(max-width:640px)').matches;
  const body = (g) => `<p class="note">${L === 'id' ? 'Untuk' : 'For'}: ${esc(g.who[L])}${pending(g) ? ` ${tag('s-proposed', L === 'id' ? 'belum aktif di situs ini' : 'not switched on yet on this site')}` : ''}${g.open ? ` · <a href="#${g.open}">${L === 'id' ? 'Buka' : 'Open'} →</a>` : ''}</p>
    <ol class="guide-steps">${g[L].steps.map((s) => `<li>${esc(step(s))}</li>`).join('')}</ol>`;
  const sec = (g) => (phone ? `<details class="panel sw-fold guide-sec" id="guide-${g.key}"><summary>${esc(g[L].title)}</summary>${body(g)}</details>`
    : `<section class="panel guide-sec" id="guide-${g.key}"><h2>${esc(g[L].title)}</h2>${body(g)}</section>`);
  return `<div class="panel hero-panel"><div class="lead">${L === 'id' ? 'Cara memakai <em>hub</em>' : 'How to use the <em>hub</em>'}</div>
    <p class="note">${L === 'id' ? 'Panduan singkat per tugas. Ganti bahasa dengan EN | ID di menu.' : 'Short how-tos per task. Switch language with EN | ID in the menu.'}</p>${phone ? '' : `<div class="chips">${toc}</div>`}</div>${list.map(sec).join('')}`;
}
