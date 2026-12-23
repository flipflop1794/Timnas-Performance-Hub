// V1.65 the page of one athlete (Performance → Athletes; every name in a squad list opens it). It shows what the hub holds:
// the last games, what changed against the player's own earlier games, what the coaches wrote, goals, attendance and
// whether the player can train today. Loads when it is first opened. Engine: src/core/athlete.js; both languages here.
import { athleteSheet, STAT_NAME, FIELD_NAME, WINDOW, TALK_DAYS, ENOUGH } from '../core/athlete.js';
import { statGoalProgress } from '../core/patterns.js';
import { STAT_DEFS, gameOf } from '../core/capture.js';
import { AREAS, GOAL_STATUS } from '../core/library.js';
import { playerDays, dayBoard, WORD, LOOK_BACK } from '../core/day_status.js';
import { niceDay } from '../core/dates.js';
import { person } from '../core/people.js';
import { heroPic } from './hero_pic.js';

export const athleteLink = (title, player) => `#players?t=${encodeURIComponent(title)}&p=${encodeURIComponent(player)}`;

export function athleteUi(ctx) {
  const { S, esc, tag, today } = ctx; const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en'); const t2 = (x) => x[lang()];
  const day = (iso) => niceDay(iso, lang()); const num = (v) => (v == null ? '–' : lang() === 'id' ? String(v).replace('.', ',') : String(v)); const big = (v) => (v == null ? '–' : Math.abs(v) >= 1000 ? Number(v).toLocaleString(lang() === 'id' ? 'id-ID' : 'en-US') : num(v));
  const mono = (name) => String(name || '').split(/[\s.@]+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const known = new Set(ctx.pictures ? ctx.pictures() : []); const pic = (h) => heroPic(h, known);
  const AREA = { game: T('Game', 'Game'), physical: T('Physical', 'Fisik'), mental: T('Mental', 'Mental') };
  const STATUS = { 'not started': T('not started', 'belum mulai'), 'on track': T('on track', 'sesuai jalur'), 'at risk': T('at risk', 'terancam'), done: T('done', 'tercapai'), dropped: T('dropped', 'dihentikan') };
  const STATUS_TAG = { 'not started': 'k-observed', 'on track': 'c-Medium', 'at risk': 'c-Low', done: 'c-High', dropped: 'k-observed' };
  const RES = { win: ['M', 'W', 'w'], loss: ['K', 'L', 'l'], draw: ['S', 'D', 'd'] }; const letter = (r) => (RES[r] ? RES[r][lang() === 'id' ? 0 : 1] : '–'); const word = (r) => ({ win: T('won', 'menang'), loss: T('lost', 'kalah'), draw: T('drew', 'seri') }[r] || '');

  const sheetOf = (title, player) => athleteSheet(title, player, { games: S.games || [], reports: S.reports, goals: ctx.goals(title, player), attendance: S.pl_att || [], squad: S.roster[title] || [], vods: S.vods || [] }, today());

  // ---------------------------------------------------------------- the parts
  function head(title, player, squad, titles) {
    const p = person(title, player); const name = p?.name || player; const B = ctx.dayStatus(title) ? dayBoard(S.dayStatus, title, squad, today()) : null; const r = B?.rows.find((x) => x.player === player);
    const now = !r ? '' : r.state ? `${tag({ can: 'c-High', limited: 'c-Low', out: 'c-Blocked' }[r.state], `${t2(WORD[r.state])} ${T('today', 'hari ini')}`)}${r.since && r.since < today() ? `<span class="note">${T('since', 'sejak')} ${esc(day(r.since))}</span>` : ''}` : `<span class="note">${T('Not filled in today', 'Hari ini belum diisi')}</span>`;
    return `<div class="panel at-h"><div class="at-id"><span class="av" data-mono="${esc(mono(name))}" aria-hidden="true"></span><div><div class="lead">${esc(name)}</div><p>${p?.nick && p.nick !== name ? `${esc(p.nick)}, ` : ''}${p?.role === 'captain' ? T('captain of', 'kapten') : ''} ${esc(title)}</p></div>${now ? `<div class="at-now">${now}</div>` : ''}</div></div>
      <div class="at-pick">${titles.length > 1 ? `<label class="field" for="plT">Title<select id="plT">${titles.map((x) => `<option value="${esc(x)}"${x === title ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        <nav class="subnav" aria-label="${T('Players', 'Pemain')}">${squad.map((x) => `<a href="${athleteLink(title, x)}"${x === player ? ' aria-current="page"' : ''}>${esc(person(title, x)?.nick || x)}</a>`).join('')}</nav></div>`;
  }
  const talkPanel = (s) => (s.talk.length ? `<div class="panel at-talk"><h2>${T('For the next talk', 'Untuk obrolan berikutnya')}</h2><ul class="plain">${s.talk.map((x) => `<li>${esc(t2(x.t))}</li>`).join('')}</ul></div>` : '');
  function tile(r) {
    const k = r.stats; const kda = k.kills != null && k.deaths != null ? `${k.kills}/${k.deaths}/${k.assists ?? '–'}` : r.score || ''; const label = `${day(r.date)}, ${T('vs', 'lawan')} ${r.partner}${r.no ? `, game ${r.no}` : ''}: ${word(r.result)}${r.hero ? `, ${r.hero}` : ''}${kda ? `, ${kda}` : ''}`;
    return `<li class="${RES[r.result]?.[2] || ''}" title="${esc(label)}"><span class="at-p" aria-hidden="true">${pic(r.hero) || `<i>${esc(mono(r.hero || r.map || r.partner))}</i>`}<b>${letter(r.result)}</b></span><small aria-hidden="true">${esc(kda)}</small><span class="vh">${esc(label)}</span></li>`;
  }
  function gamesPanel(s) {
    const title = s.title; const n = s.last.length;
    if (!n) return `<div class="panel"><h2>${T('Last games', 'Game terakhir')}</h2><p class="empty">${gameOf(title) || /^CS2/.test(title) ? T(`No game with numbers for ${esc(s.player)} yet. They come from the screenshots of the result screen in the scrim report.`, `Belum ada game dengan angka untuk ${esc(s.player)}. Angkanya datang dari screenshot layar hasil di laporan scrim.`) : T(`The reports of ${esc(title)} count for the team, not per player.`, `Laporan ${esc(title)} dihitung untuk tim, belum per pemain.`)}</p></div>`;
    const V = { better: ['v-better', T('better', 'membaik')], worse: ['v-worse', T('worse', 'memburuk')], moved: ['v-same', T('changed', 'berubah')] };
    // "Before" is the same line for every row; the dot stands left or right of it by how much the number changed (at most by half).
    const row = (c) => { const x = c.before ? Math.max(-1, Math.min(1, (c.now / c.before - 1) / 0.5)) * 46 + 50 : null;
      return `<li><span class="n">${esc(t2(STAT_NAME[c.key]))}</span><span class="at-db${x == null ? ' off' : ''}" aria-hidden="true">${x == null ? '' : `<i class="l" style="left:${Math.min(50, x)}%;width:${Math.abs(x - 50)}%"></i><i class="a" style="left:${x}%"></i>`}</span><span class="v"><b>${big(c.now)}</b>${c.before == null ? '' : `<small>${T('before', 'tadinya')} ${big(c.before)}</small>`}</span><span class="t">${V[c.verdict] ? tag(...V[c.verdict]) : ''}</span></li>`; };
    const early = s.changes.some((c) => c.verdict === 'early' || c.verdict === 'none'); const first = s.changes.every((c) => c.before == null);   // nothing to compare with yet
    return `<div class="panel"><h2>${n === 1 ? T('One game so far', 'Baru satu game') : T(`Won ${s.won} of the last ${n} games`, `Menang ${s.won} dari ${n} game terakhir`)}</h2><ol class="at-g">${s.last.map(tile).join('')}</ol>
      ${s.changes.length ? `<div class="h3">${first ? T('Per game so far', 'Per game sejauh ini') : T('Per game, against their own earlier games', 'Per game, dibanding game sendiri sebelumnya')}</div>${first ? '' : `<p class="note mkey"><span><i class="k-old"></i>${T('their average before', 'rata-rata sebelumnya')}</span><span><i class="k-us"></i>${T(`last ${n}: right is more, left is less`, `${n} terakhir: kanan lebih banyak, kiri lebih sedikit`)}</span></p>`}<ul class="at-c${first ? ' first' : ''}">${s.changes.map(row).join('')}</ul>
      <p class="note">${first ? T(`From game ${WINDOW + 1} on, the last ${WINDOW} stand against the ones before.`, `Mulai game ke-${WINDOW + 1}, ${WINDOW} game terakhir dibandingkan dengan yang sebelumnya.`) : early ? T(`"Better" or "worse" appears once there are ${ENOUGH} games on each side.`, `"Membaik" atau "memburuk" muncul setelah ada ${ENOUGH} game di tiap sisi.`) : T('"Better" or "worse" only when the change is larger than the usual ups and downs. The partner counts too: a big night against a weak one is not progress.', '"Membaik" atau "memburuk" hanya jika perubahannya lebih besar dari naik turun yang biasa. Partner juga berpengaruh: malam hebat lawan tim lemah belum berarti kemajuan.')}</p>` : ''}</div>`;
  }
  const wl = (won, n, most) => `<span class="at-wl" aria-hidden="true"><span style="width:${Math.max(4, Math.round((100 * n) / most))}%"><i style="width:${Math.round((100 * won) / n)}%"></i></span></span>`;
  const heroPanel = (s) => (s.heroes.length ? `<div class="panel"><h2>${T('Heroes in scrims', 'Hero di scrim')}</h2><ul class="at-hr">${s.heroes.slice(0, 8).map((h) => `<li><span class="hn">${pic(h.hero)}${esc(h.hero)}</span>${wl(h.won, h.n, s.heroes[0].n)}<span class="note">${T(`won ${h.won} of ${h.n}`, `menang ${h.won} dari ${h.n}`)}</span></li>`).join('')}</ul>${s.heroes.length > 8 ? `<p class="note">${T(`And ${s.heroes.length - 8} more.`, `Dan ${s.heroes.length - 8} lagi.`)}</p>` : ''}</div>` : '');
  function poolPanel(s) {
    const p = ctx.publicPool?.(s.title, s.player); if (!p) return '';
    return `<div class="panel"><h2>${T('Tournament games since patch 7.41', 'Game turnamen sejak patch 7.41')}</h2><p>${T(`${p.games} games, clubs included, won ${p.won}.`, `${p.games} game, termasuk bersama klub, menang ${p.won}.`)}</p><ul class="at-hr">${p.heroes.slice(0, 6).map((h) => `<li><span class="hn">${esc(h.name)}</span>${wl(h.wins, h.games, p.heroes[0].games)}<span class="note">${T(`won ${h.wins} of ${h.games}`, `menang ${h.wins} dari ${h.games}`)}</span></li>`).join('')}</ul></div>`;
  }
  const notesPanel = (s) => `<div class="panel"><h2>${T('What the coaches wrote', 'Yang ditulis pelatih')}</h2>${s.notes.length ? `<ul class="plain at-n">${s.notes.map((x) => `<li>${esc(x.text)}<span class="note">${esc(t2(FIELD_NAME[x.field]))}, ${esc(day(x.date))}${x.by ? `, ${esc(x.by)}` : ''}</span></li>`).join('')}</ul>` : `<p class="empty">${T('No report names this player yet. Write the name in "Player notes" of a scrim report and it is collected here.', 'Belum ada laporan yang menyebut pemain ini. Tulis namanya di "Catatan pemain" pada laporan scrim, lalu catatannya terkumpul di sini.')}</p>`}</div>`;

  const clipsPanel = (s) => (s.clips.length ? `<div class="panel"><h2>${T('Marked in the videos', 'Ditandai di video')}</h2><ul class="mclip">${s.clips.map((c) => `<li><a class="clip" href="${esc(c.href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(T(`Watch ${c.event}, ${c.t}`, `Tonton ${c.event}, ${c.t}`))}">${esc(c.t)}</a><span>${esc(c.note)}<span class="note">${esc(day(c.date))}, ${esc(c.event)}</span></span></li>`).join('')}</ul></div>` : '');

  // ---------------------------------------------------------------- goals
  function goalLine(s, g) {
    if (!g.stat || !gameOf(s.title)) return ''; const c = s.changes.find((x) => x.key === g.stat.key); const p = statGoalProgress(g, c ? { stats: [{ key: c.key, label: c.label, recent: c.now }], recentN: c.n } : null); if (!p || p.met == null) return '';
    return `<p>${tag(p.met ? 'v-better' : 'v-none', p.met ? T('on target', 'sesuai target') : T('not yet', 'belum'))} ${esc(t2(STAT_NAME[c.key]))} ${big(c.now)}, ${T('target', 'target')} ${g.stat.op === '<=' ? T('at most', 'maksimal') : T('at least', 'minimal')} ${big(g.stat.target)}${p.lowSample ? ` <span class="note">${T('early sign', 'tanda awal')}</span>` : ''}</p>`;
  }
  function goalsPanel(s) {
    const can = ctx.canWrite(s.title); const late = (g) => g.due && g.due < today() && !['done', 'dropped'].includes(g.status); const last = (g) => g.updates.at(-1);
    const card = (g) => `<li class="at-goal"><div class="at-gh"><b>${esc(g.goal)}</b>${tag(STATUS_TAG[g.status] || 'k-observed', STATUS[g.status] || g.status)}</div><p class="note">${esc(AREA[g.area] || g.area)}. ${T('Measured by', 'Diukur dengan')}: ${esc(g.measure)}. ${T('Owner', 'Penanggung jawab')}: ${esc(g.owner)}${g.due ? `, ${late(g) ? T('was due', 'lewat dari') : T('due', 'sampai')} ${esc(day(g.due))}` : ''}</p>${goalLine(s, g)}${last(g)?.note ? `<p class="note">${esc(last(g).note)} (${esc(last(g).by)}, ${esc(day(ctx.dayAt(last(g).at)))})</p>` : ''}
      ${can ? `<details class="howto"><summary>${T('Update', 'Perbarui')}</summary><div class="form"><label class="field" for="guS-${esc(g.id)}">Status<select id="guS-${esc(g.id)}">${GOAL_STATUS.map((x) => `<option value="${x}"${x === g.status ? ' selected' : ''}>${esc(STATUS[x])}</option>`).join('')}</select></label><label class="field" for="guN-${esc(g.id)}">${T('What changed', 'Apa yang berubah')}<input type="text" id="guN-${esc(g.id)}"></label></div><div class="toolbar"><button class="btn" type="button" data-goal-upd="${esc(g.id)}">${T('Save', 'Simpan')}</button><span class="msg" id="guMsg-${esc(g.id)}" role="status"></span></div></details>` : ''}</li>`;
    const stats = gameOf(s.title) ? STAT_DEFS[gameOf(s.title)].filter((d) => d.trail) : [];
    const form = `<div class="form"><label class="field" for="gaA">${T('Area', 'Bidang')}<select id="gaA">${AREAS.map((a) => `<option value="${a}">${esc(AREA[a])}</option>`).join('')}</select></label><label class="field" for="gaD">${T('Due', 'Sampai tanggal')}<input type="date" id="gaD"></label><label class="field" for="gaO">${T('Owner', 'Penanggung jawab')}<input type="text" id="gaO" value="${esc(ctx.meName())}"></label>
      <label class="field wide" for="gaG">${T('Goal', 'Target')}<input type="text" id="gaG" placeholder="${T('e.g. two more heroes ready for a match', 'mis. dua hero lagi siap untuk pertandingan')}"></label><label class="field wide" for="gaM">${T('How it is measured', 'Cara mengukurnya')}<input type="text" id="gaM" placeholder="${T('e.g. six scrim games on each, the coach signs off', 'mis. enam game scrim di tiap hero, pelatih menyetujui')}"></label>
      ${stats.length ? `<label class="field" for="gaSK">${T('Follow a number (optional)', 'Ikuti satu angka (opsional)')}<select id="gaSK"><option value=""></option>${stats.map((d) => `<option value="${d.key}">${esc(t2(STAT_NAME[d.key]))} ${T('per game', 'per game')}</option>`).join('')}</select></label><label class="field" for="gaSO">${T('At most or at least', 'Maksimal atau minimal')}<select id="gaSO"><option value="<=">${T('at most', 'maksimal')}</option><option value=">=">${T('at least', 'minimal')}</option></select></label><label class="field" for="gaST">${T('Value', 'Nilai')}<input type="number" step="0.1" min="0" id="gaST"></label>` : ''}</div>
      <div class="toolbar"><button class="btn primary" type="button" id="gaAdd">${T('Add goal', 'Tambah target')}</button><span class="msg" id="gaMsg" role="status"></span></div>`;
    return `<div class="panel"><h2>${T('Goals', 'Target')}</h2>${s.goals.length ? `<ul class="at-gl">${s.goals.map(card).join('')}</ul>` : `<p class="empty">${T('No goal yet.', 'Belum ada target.')}</p>`}
      ${can ? `<details class="fold"${s.open.length ? '' : ' open'}><summary><h3>${T('Add a goal', 'Tambah target')}</h3></summary>${form}</details>` : ''}
      <p class="note">${T('Everybody on this team\'s staff can read goals. No diagnosis, no health detail.', 'Target bisa dibaca semua staf tim ini. Tanpa diagnosis, tanpa detail kesehatan.')}</p></div>`;
  }

  // ---------------------------------------------------------------- days: can train, attendance, camp
  function daysPanel(s) {
    const camp = ctx.camp(s.title, s.player); const days = ctx.dayStatus(s.title) ? playerDays(S.dayStatus, s.title, s.player, today()) : []; const seen = days.filter((d) => d.state); const P = s.presence;
    const strip = seen.length ? `<div class="h3">${T(`Can train, last ${LOOK_BACK} days`, `Bisa latihan, ${LOOK_BACK} hari terakhir`)}</div><ul class="at-d">${days.map((d) => `<li class="${d.state || 'none'}" title="${esc(`${day(d.date)}: ${d.state ? t2(WORD[d.state]) : T('not filled in', 'tidak diisi')}`)}"><span class="vh">${esc(`${day(d.date)}: ${d.state ? t2(WORD[d.state]) : T('not filled in', 'tidak diisi')}`)}</span></li>`).join('')}</ul><p class="note">${[...['can', 'limited', 'out'].map((k) => [t2(WORD[k]), seen.filter((d) => d.state === k).length]), [T('not filled in', 'tidak diisi'), days.length - seen.length]].filter(([, n]) => n).map(([w, n], i) => `${i ? w.toLowerCase() : w} ${n} ${T(n === 1 ? 'day' : 'days', 'hari')}`).join(', ')}</p>` : '';
    const att = P.marks.length ? `<div class="h3">${T(`Sessions, last ${TALK_DAYS} days`, `Sesi, ${TALK_DAYS} hari terakhir`)}</div><p>${T(`There in ${P.there} of ${P.marks.length}`, `Hadir di ${P.there} dari ${P.marks.length}`)}${P.late ? T(`, late ${P.late} ${P.late === 1 ? 'time' : 'times'}`, `, terlambat ${P.late} kali`) : ''}.</p>` : '';
    if (!strip && !att && !camp && !ctx.readiness()) return '';
    return `<div class="panel"><h2>${T('Availability', 'Ketersediaan')}</h2>${strip}${att}${camp ? `<div class="h3">${T('Training camp', 'Pelatnas')}</div><p>${esc(camp)}</p>` : ''}${ctx.readiness() ? `<p><a href="#readiness">${T('Readiness and load', 'Kesiapan dan beban')}</a></p>` : ''}</div>`;
  }
  function squadPanel(title, squad, player) {
    if (squad.length < 2) return ''; const row = (x) => { const s = sheetOf(title, x); const risk = s.open.filter((g) => g.status === 'at risk').length; const moved = s.changes.filter((c) => ['better', 'worse'].includes(c.verdict)).sort((a, b) => a.verdict.localeCompare(b.verdict) * -1);
      return `<li${x === player ? ' class="me"' : ''}><a href="${athleteLink(title, x)}"${x === player ? ' aria-current="page"' : ''}><b>${esc(person(title, x)?.nick || x)}</b></a><span class="at-m">${moved.length ? moved.map((c) => tag(c.verdict === 'better' ? 'v-better' : 'v-worse', `${t2(STAT_NAME[c.key])} ${c.now > c.before ? T('up', 'naik') : T('down', 'turun')}`)).join(' ') : `<span class="note">${s.last.length ? T('no clear change', 'belum ada perubahan jelas') : T('no game with numbers yet', 'belum ada game dengan angka')}</span>`}</span><span class="note">${s.open.length ? T(`${s.open.length} open ${s.open.length === 1 ? 'goal' : 'goals'}`, `${s.open.length} target terbuka`) : T('no goal', 'belum ada target')}${risk ? `, ${T(`${risk} at risk`, `${risk} terancam`)}` : ''}</span></li>`; };
    return `<div class="panel"><h2>${T(`The whole squad of ${esc(title)}`, `Semua pemain ${esc(title)}`)}</h2><ul class="at-s">${squad.map(row).join('')}</ul></div>`;
  }

  function page() {
    const titles = ctx.titles(); const title = titles.includes(S.planTitle) ? S.planTitle : titles[0]; if (!title) return ''; const squad = S.roster[title] || []; const player = squad.includes(S.planPlayer) ? S.planPlayer : squad[0];
    if (!player) return `<div data-no-tr><div class="panel"><div class="lead">${T('Athletes', 'Atlet')}</div></div>${titles.length > 1 ? `<div class="at-pick"><label class="field" for="plT">Title<select id="plT">${titles.map((x) => `<option value="${esc(x)}"${x === title ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>` : ''}<div class="panel"><p class="empty">${T(`No roster for ${esc(title)} yet.`, `Belum ada roster untuk ${esc(title)}.`)} <a href="#${esc(ctx.teamTab(title))}">${T('Enter it on the team page', 'Isi di halaman tim')}</a></p></div></div>`;
    const s = sheetOf(title, player); const mark = (html, at) => (html ? html.replace(/^<div /, (x) => `${x}style="--o:${at}" `) : '');
    return `<div class="at" data-no-tr>${head(title, player, squad, titles)}<div class="duo"><div>${mark(talkPanel(s), 1)}${mark(gamesPanel(s), 2)}${mark(goalsPanel(s), 4)}</div><div>${mark(daysPanel(s), 3)}${mark(clipsPanel(s), 5)}${mark(notesPanel(s), 6)}${mark(heroPanel(s), 7)}${mark(poolPanel(s), 8)}</div></div>${mark(squadPanel(title, squad, player), 9)}</div>`;
  }
  return { page };
}
