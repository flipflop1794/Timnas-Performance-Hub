// V1.65 the page of a game model ("Model AI", one per team) and the overview of all seven. It loads when it is opened
// (src/hub/lazy.js). The numbers come from src/core/game_model.js, the sentences from src/core/model_text.js, the drills
// from src/core/drills.js; this file only arranges them. Text in both languages here.
import { observations, gameModel, exam, turning, patterns, sinceLast, withoutMoments, beforeAfter, MIN_OWN, RECENT } from '../core/game_model.js';
import { SOURCES, KINDS, MODEL_TITLES, hasModel, WORLD } from '../core/model_world.js';
import { momentsOf, momentBy, momentNote } from '../core/moments.js';
import { drillsFor, drillBlock, adviceFor, trained } from '../core/drills.js';
import * as X from '../core/model_text.js';
import { niceDay } from '../core/dates.js';
import { opponentsUi } from './opponents_ui.js';

export { hasModel, MODEL_TITLES };
export function modelUi(ctx) {
  const { S, esc, tag, setMsg, render, meName, today, moments } = ctx;
  const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en'); const t2 = (o) => o[lang()];
  const sid = (t) => t.replace(/\W+/g, '_');
  const link = (k) => { const s = SOURCES[k]; return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`; };

  // One model per team, computed again only when a record changed.
  const memo = new Map();
  const stamp = (title) => { let n = 0; let at = ''; const see = (r) => { n++; const a = r.editedAt || r.at || r.createdAt || r.updatedAt || ''; if (a > at) at = a; };
    for (const r of S.reports) if (r.title === title) see(r); for (const g of S.games || []) if (g.title === title) see(g); for (const r of S.rivals || []) if (r.title === title) see(r);
    return `${n}|${at}|${today()}|${S.mode}|${title === 'PUBG Mobile' ? S.pubgm.logged.matches.length : title === 'Dota 2' ? Object.keys(S.matches).length : ''}|${S.partners.length}`; };
  function of(title) {
    const key = stamp(title); let m = memo.get(title);
    if (m?.key !== key) { const data = ctx.data(title); const obs = observations(title, data); const model = gameModel(title, data, { asOf: today(), obs }); m = { key, data, model }; memo.set(title, m); }
    return m;
  }
  const more = (title, k, f) => { const m = of(title); if (!(k in m)) m[k] = f(m); return m[k]; };
  const examOf = (title) => more(title, 'exam', (m) => exam(title, m.model.obs));
  const weekOf = (title) => more(title, 'week', (m) => sinceLast(title, m.data, { asOf: today(), model: m.model }));
  const patternsOf = (title) => more(title, 'patterns', (m) => patterns(m.model));

  // ---------------------------------------------------------------- small pictures
  // One square per game: filled = won. Up to 40 games; more become a bar.
  const squares = (n, won) => (n > 40 ? `<span class="mbar" aria-hidden="true"><i style="width:${Math.round((100 * won) / n)}%"></i></span>`
    : `<span class="msq" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i < Math.floor(won) ? ' class="w"' : i < won ? ' class="h"' : ''}></i>`).join('')}</span>`);
  const points = (avg, top) => `<span class="mbar" aria-hidden="true"><i style="width:${Math.min(100, Math.round((100 * avg) / top))}%"></i></span>`;
  function groups(model, rows, text = (c) => X.countText(model, c, lang())) {
    const top = Math.max(12, ...rows.map((r) => r.avg || 0));
    return `<div class="mgr">${rows.map((r) => `<div><span>${esc(r.label)}</span>${r.n ? (model.engine === 'points' ? points(r.avg, top) : squares(r.n, r.won)) : '<span class="msq"></span>'}<b>${esc(text(r))}</b></div>`).join('')}</div>`;
  }
  // The lane of one factor. The champion stands on the same line in every lane; 10% of the games (or a comparable step for
  // averages and rounds) are the same distance everywhere.
  const LINE = 72;
  function at(f, v) { const d = f.type === 'avg' ? ((f.better === 'down' ? -1 : 1) * (v - f.champ.v) * 50) / f.spread : (v - f.champ.v) * (f.type === 'share' ? 300 : 100); return Math.min(98, Math.max(2, LINE + d * 1.5)); }
  function lane(model, f) {
    const def = f.type === 'moment' ? momentBy(model.title, f.k) : null; const avg = f.type === 'moment' ? (def.kind === 'flag' ? null : 0.5) : f.avg;
    const tick = avg == null ? '' : `<i class="av" style="left:${at(f, avg)}%"></i>`; if (!f.measured) return `<span class="mln off" aria-hidden="true">${tick}</span>`;
    const [a, b] = [at(f, f.us.lo), at(f, f.us.hi)].sort((x, y) => x - y);
    return `<span class="mln" aria-hidden="true">${tick}<i class="rg" style="left:${a}%;width:${b - a}%"></i><i class="us" style="left:${at(f, f.us.v)}%"></i></span>`;
  }
  const STATE_TAG = { champion: 'c-High', close: 'v-same', below: 'c-Low', unknown: 't-plain' };
  const stateTag = (f) => tag(STATE_TAG[f.state], t2(X.STATE[f.state]));

  // ---------------------------------------------------------------- the parts of the page
  function drillCard(model, d, i) {
    const title = model.title; const can = ctx.canWrite(title); const id = `${sid(title)}-${d.f}-${i}`;
    return `<div class="mdr"><p><b>${esc(t2(d.name))}</b> <span class="note">${d.minutes} ${T('min', 'menit')}</span></p><p>${esc(t2(d.how))}</p><p class="note"><b>${T('It worked if', 'Berhasil jika')}:</b> ${esc(t2(d.criterion))}</p>
      ${can ? `<div class="toolbar"><button type="button" class="btn${i ? '' : ' primary'}" data-md-drill="${esc(`${title}|${d.f}|${i}`)}">${T('Put it in the next session', 'Masukkan ke sesi berikutnya')}</button><span class="msg" id="mdD-${id}" role="status"></span></div>` : ''}</div>`;
  }
  function drillsOf(model, f, open = 1) {
    const ds = drillsFor(model.title, f.k); if (!ds.length) return '';
    return `${ds.slice(0, open).map((d, i) => drillCard(model, d, i)).join('')}${ds.length > open ? `<details class="howto"><summary>${T(`${ds.length - open} more ${ds.length - open === 1 ? 'drill' : 'drills'}`, `${ds.length - open} drill lain`)}</summary>${ds.slice(open).map((d, i) => drillCard(model, d, i + open)).join('')}</details>` : ''}`;
  }
  const champLine = (f) => `<p class="note">${T('Champion level', 'Tingkat juara')} ${X.levelText(f, f.champ.v, lang())}: ${esc(t2(KINDS[f.champ.kind]))}${f.champ.src.length ? `, ${f.champ.src.map(link).join(', ')}` : ''}. ${f.note ? esc(t2(f.note)) : ''}</p>`;
  const measured = (model) => model.own.noted > 0 || model.factors.some((f) => f.measured);

  function firstPanel(model) {
    const f = model.first[0] || model.unknown[0]; const l = lang(); const can = ctx.canWrite(model.title); const w = model.world;
    if (!f) return `<div class="panel"><h2 class="mh">${T('Champion level on everything measured', 'Setingkat juara di semua yang terukur')}</h2><p>${T('Keep it: the level counts the last 30 games.', 'Pertahankan: tingkat ini dihitung dari 30 game terakhir.')}</p></div>`;
    const known = f.measured && (f.gain != null || f.late); const rows = f.type === 'moment' && f.counts.has.n + f.counts.not.n + f.counts.even.n > 0 ? X.withRows(model, f, l) : null;
    const top = model.engine === 'points' ? T(`about ${X.num(f.top, l)} points per match`, `sekitar ${X.num(f.top, l)} poin per match`) : T(`about ${Math.max(1, Math.round(f.top))} more wins in 100 ${X.unitWord(model.unit, 2, l)}`, `sekitar ${Math.max(1, Math.round(f.top))} kemenangan lebih per 100 ${model.unit}`);
    return `<div class="panel"><h2 class="mh">${known ? T('Practise first', 'Latih dulu') : T('Start here', 'Mulai dari sini')}: ${esc(X.nameOf(f, l))}</h2>
      ${known ? `<p>${esc(X.gapText(model, f, l))} ${esc(X.worthText(model, f, l))}</p>`
    : `<p>${esc(t2(f.why))} ${T(`For an average team, a champion's level here is worth ${top}.`, `Untuk tim rata-rata, mencapai tingkat juara di sini bernilai ${top}.`)}</p>
        <p class="note">${model.own.games ? T(`The model has seen our results, but not yet how the ${X.unitWord(model.unit, 2, l)} went. Tap the key moments of ${MIN_OWN} ${X.unitWord(model.unit, 2, l)} and it answers for our team.`, `Model sudah melihat hasil kita, tapi belum tahu jalannya ${model.unit}. Ketuk momen kunci di ${MIN_OWN} ${model.unit} dan jawabannya menjadi untuk tim kita.`)
      : T('The model has not seen our team yet. The first scrim report teaches it.', 'Model belum pernah melihat tim kita. Laporan scrim pertama yang akan mengajarinya.')}</p>`}
      ${rows ? groups(model, rows) : ''}${known ? `<p class="note">${esc(t2(f.why))}</p>` : ''}
      ${!known && can ? `<div class="toolbar">${withoutMoments(model, 1).length ? `<button type="button" class="btn" data-md-go="mdLater-${sid(model.title)}">${T('Tap key moments of saved games', 'Ketuk momen kunci game yang sudah tersimpan')}</button>` : `<a class="btn" href="#${esc(ctx.reportTab(model.title))}">${T('File a scrim report', 'Isi laporan scrim')}</a>`}</div>` : ''}
      <div class="h3">${T('How to practise it', 'Cara melatihnya')}</div>${drillsOf(model, f)}</div>`;
  }

  function lanesPanel(model) {
    const l = lang(); const u = X.unitWord(model.unit, 2, l); const list = [...model.order, ...model.factors.filter((f) => f.late)];
    const row = (f) => { const gain = X.gainText(model, f, l); const rows = f.type === 'moment' ? X.withRows(model, f, l).filter((r) => r.n) : [];
      return `<details class="mrow"><summary><span class="nm"><b>${esc(X.nameOf(f, l))}</b><small>${f.measured ? esc(X.basisText(model, f, l)) : esc(T(`not measured yet, ${f.us?.games || 0} of ${f.type === 'share' ? 3 : MIN_OWN} ${u}`, `belum terukur, ${f.us?.games || 0} dari ${f.type === 'share' ? 3 : MIN_OWN} ${u}`))}</small></span>
        ${lane(model, f)}<span class="vl"><b>${f.measured ? X.levelText(f, f.us.v, l) : '–'}</b><small>${T('champion', 'juara')} ${X.levelText(f, f.champ.v, l)}</small></span><span class="st">${f.measured ? stateTag(f) : ''}${gain ? `<small>${esc(gain)}</small>` : ''}</span></summary>
        <div class="mdt"><p>${esc(t2(f.why))}</p>${rows.length ? groups(model, rows) : ''}${f.type === 'moment' ? `<p class="note">${esc(X.learnedText(model, f, l))}</p>` : ''}
          ${f.late ? `<p class="note">${t2(X.LATE)}</p>` : ''}${champLine(f)}
          <div class="h3">${T('How to practise it', 'Cara melatihnya')}</div>${drillsOf(model, f)}</div></details>`; };
    return `<div class="panel"><h2>${T('Distance to a champion', 'Jarak ke tim juara')}</h2>
      <p class="note mkey"><span><i class="k-us"></i>${T('our level', 'tingkat kita')}</span><span><i class="k-rg"></i>${T('likely range', 'kisaran yang mungkin')}</span><span><i class="k-av"></i>${T('average team', 'tim rata-rata')}</span><span><i class="k-ln"></i>${T('champion', 'juara')}</span></p>
      <div class="mlanes">${list.map(row).join('')}</div>
      <details class="howto"><summary>${T('How to read this', 'Cara membaca')}</summary><p class="note">${T(`Sorted by what practice could bring most. Our level comes from the last ${RECENT} ${u} in which the point was noted; few ${u} pull it towards the average, so five good ones do not make a champion. The worth is what the model expects if we reached the champion's level on this one point: the numbers overlap, so do not add them up. Open a line to see the counts, the source and the drills.`,
      `Diurutkan menurut latihan yang paling besar hasilnya. Tingkat kita dihitung dari ${RECENT} ${u} terakhir yang momennya dicatat; jika baru sedikit ${u}, angkanya ditarik ke rata-rata, jadi lima hasil bagus belum berarti juara. Nilainya adalah perkiraan model jika kita mencapai tingkat juara di satu poin itu saja: angka-angka ini saling tumpang tindih, jadi jangan dijumlahkan. Buka satu baris untuk melihat hitungan, sumber, dan drill.`)}</p></details></div>`;
  }

  function statusPanel(model) {
    const l = lang(); const title = model.title; const w = model.world; const u = (n) => X.unitWord(model.unit, n, l); const o = model.own; const e = examOf(title); const wk = weekOf(title);
    const moved = wk.moved.slice(0, 3).map((m) => `<li>${esc(X.movedText(m, l))}</li>`).join('');
    return `<div class="panel"><h2>${T('What the model has learned from', 'Dari mana model belajar')}</h2>
      <div class="mlearn"><p><b>${T('The world', 'Dunia')}</b>${esc(t2(w.learned))}${w.borrowed ? `. ${T(`Borrowed from the ${w.borrowed} model and trusted less, so our own games take over sooner`, `Dipinjam dari model ${w.borrowed} dan tidak terlalu dipercaya, supaya game kita sendiri lebih cepat mengambil alih`)}` : ''}.</p>
        <p><b>${T('Our team', 'Tim kita')}</b>${T(`${X.big(o.noted, l)} ${u(o.noted)} with key moments, ${X.big(o.games, l)} with a result.`, `${X.big(o.noted, l)} ${u(o.noted)} dengan momen kunci, ${X.big(o.games, l)} dengan hasil.`)}
          <span class="mprog" role="img" aria-label="${T(`${Math.min(o.noted, o.need)} of ${o.need}`, `${Math.min(o.noted, o.need)} dari ${o.need}`)}"><i style="width:${Math.round(o.ready * 100)}%"></i></span>
          <small>${o.ready >= 1 ? T('Enough for our own games to outweigh the starting numbers.', 'Cukup agar game kita sendiri lebih menentukan daripada angka awal.') : T(`From about ${o.need} on, our own games weigh more than the starting numbers.`, `Mulai sekitar ${o.need}, game kita sendiri lebih menentukan daripada angka awal.`)}</small></p></div>
      <p class="note">${T('It learns again by itself each time a report is saved.', 'Model belajar lagi dengan sendirinya setiap kali laporan disimpan.')}${o.last ? ` ${T('Last game', 'Game terakhir')}: ${esc(niceDay(o.last, l))}.` : ''}</p>
      <div class="h3">${T('Last seven days', 'Tujuh hari terakhir')}</div>${wk.games ? `<p>${T(`${wk.games} new ${u(wk.games)}, ${wk.noted} with key moments.`, `${wk.games} ${u(wk.games)} baru, ${wk.noted} dengan momen kunci.`)}</p>${moved ? `<ul class="plain">${moved}</ul>` : `<p class="note">${T('No level moved noticeably.', 'Tidak ada tingkat yang berubah berarti.')}</p>`}` : `<p class="empty">${T('No new game.', 'Belum ada game baru.')}</p>`}
      <div class="h3">${T('How good is it?', 'Seberapa bagus modelnya?')}</div>${w.exam ? `<p>${T(`On ${w.exam.of} maps of events it had not seen, it named the winner of ${Math.round(w.exam.right * 100)}% from the pistols and the first kills. The first pistol alone gets ${Math.round(w.exam.simple * 100)}%.`, `Di ${w.exam.of} map dari turnamen yang belum pernah dilihatnya, model menebak pemenang ${Math.round(w.exam.right * 100)}% dengan tepat dari pistol round dan kill pertama. Hanya melihat pistol round pertama: ${Math.round(w.exam.simple * 100)}%.`)}</p>` : ''}
      ${e.n >= 5 ? `<p>${esc(X.examText(model, e, l))}</p>` : `<p class="note">${T(`Its exam on our own ${u(2)} starts at five ${u(2)} with key moments.`, `Ujiannya di ${u(2)} kita sendiri mulai dari lima ${u(2)} dengan momen kunci.`)}</p>`}</div>`;
  }

  function workedPanel(model) {
    const l = lang(); const list = trained(model.title, S.reports).map((t) => ({ t, x: beforeAfter(model, t.k, t.since) })).filter((r) => r.x).slice(0, 4); if (!list.length) return '';
    const V = { better: ['v-better', T('better', 'membaik')], worse: ['v-worse', T('worse', 'menurun')], same: ['v-same', T('no clear change', 'belum jelas berubah')], early: ['v-none', T('too early to say', 'terlalu dini')] };
    return `<div class="panel"><h2>${T('Did the practice work?', 'Apakah latihannya berhasil?')}</h2><ul class="plain">${list.map(({ t, x }) => `<li><b>${esc(X.nameOf(x.f, l))}</b> ${tag(...V[x.verdict])}<br>${x.before.games ? T(`Before: ${X.levelText(x.f, x.before.raw, l)} in ${x.before.games} ${X.unitWord(model.unit, x.before.games, l)}. `, `Sebelumnya: ${X.levelText(x.f, x.before.raw, l)} di ${x.before.games} ${model.unit}. `) : ''}${x.after.games ? T(`Since then: ${X.levelText(x.f, x.after.raw, l)} in ${x.after.games}.`, `Sejak itu: ${X.levelText(x.f, x.after.raw, l)} di ${x.after.games} ${model.unit}.`) : ''}
      <span class="note">${T(`Trained ${t.times} ${t.times === 1 ? 'time' : 'times'} since ${niceDay(t.since, l)}, target met ${t.met}.`, `Dilatih ${t.times} kali sejak ${niceDay(t.since, l)}, target tercapai ${t.met} kali.`)}</span></li>`).join('')}</ul>
      <details class="howto"><summary>${T('How to read this', 'Cara membaca')}</summary><p class="note">${T('The 60 days before the first drill against all games since. "Better" needs nine chances in ten; other things changed too, so it is a sign, not proof.', '60 hari sebelum drill pertama dibandingkan semua game sejak itu. "Membaik" butuh keyakinan sembilan dari sepuluh; hal lain juga berubah, jadi ini tanda, bukan bukti.')}</p></details></div>`;
  }

  function lostPanel(model) {
    const l = lang(); const t = turning(model); const text = X.turningText(model, t, l); const head = `<h2>${model.engine === 'points' ? T('Where the points come from', 'Dari mana poin datang') : T('Where games are lost', 'Di mana kita kalah')}</h2>`;
    if (t.points) return `<div class="panel">${head}${t.n < MIN_OWN ? `<p class="empty">${T('Appears after five matches with placement and eliminations.', 'Muncul setelah lima match dengan peringkat dan eliminasi.')}</p>` : `<p>${esc(text)}</p>${groups(model, t.points.map((p) => ({ label: T(`Place ${p.from} to ${p.to}`, `Peringkat ${p.from} sampai ${p.to}`), n: p.n, pts: p.pts, avg: p.n ? p.pts / p.n : 0 })))}`}</div>`;
    const at = X.HALF[t.key][l]; const st = { ahead: T('Ahead', 'Unggul'), even: T('Level', 'Imbang'), behind: T('Behind', 'Tertinggal') };
    return `<div class="panel">${head}${t.n < MIN_OWN ? `<p class="empty">${t.key === 'half' ? T('Appears after five maps with the CT rounds and the side we started on.', 'Muncul setelah lima map dengan ronde CT dan sisi awal kita.') : T(`Appears after five ${X.unitWord(model.unit, 2, l)} with the state ${at}.`, `Muncul setelah lima ${model.unit} dengan keadaan ${at}.`)}</p>`
      : `${text ? `<p>${esc(text)}</p>` : ''}${groups(model, ['ahead', 'even', 'behind'].map((k) => ({ label: `${st[k]} ${at}`, ...t[k] })))}<p class="note">${T('One square is one game; filled means won.', 'Satu kotak adalah satu game; yang terisi berarti menang.')}</p>`}</div>`;
  }

  function patternPanel(model) {
    const l = lang(); const ps = patternsOf(model.title); const enough = model.ours.filter((o) => !o.bare).length >= 10;
    return `<div class="panel"><h2>${T('Patterns in our own games', 'Pola di game kita sendiri')}</h2>${ps.length ? `<ul class="mpat">${ps.map((p) => `<li><p><b>${esc(X.whenText(p, l))}</b> ${tag(p.good ? 'v-better' : 'v-worse', p.good ? T('better', 'lebih baik') : T('weaker', 'lebih lemah'))}${p.strong ? '' : ` <span class="note">${T('early sign', 'tanda awal')}</span>`}</p>
        ${groups(model, [{ label: T('Then', 'Saat itu'), n: p.yes.n, won: p.yes.sum, pts: p.yes.sum, avg: p.yes.sum / p.yes.n }, { label: T('Otherwise', 'Selain itu'), n: p.no.n, won: p.no.sum, pts: p.no.sum, avg: p.no.sum / p.no.n }])}${adviceFor(p) ? `<p>${esc(t2(adviceFor(p)))}</p>` : ''}</li>`).join('')}</ul>`
      : `<p class="empty">${enough ? T('Nothing stands out: side, game number, partner, map, hero and length of the session make no visible difference yet.', 'Belum ada yang menonjol: sisi, urutan game, partner, map, hero, dan panjang sesi belum terlihat berpengaruh.') : T('Appears after ten games. The model then looks at side, game number, partner, map, hero, breaks and session length.', 'Muncul setelah sepuluh game. Model lalu melihat sisi, urutan game, partner, map, hero, jeda, dan panjang sesi.')}</p>`}
      <details class="howto"><summary>${T('How to read this', 'Cara membaca')}</summary><p class="note">${T('The partner\'s level is taken into account. With this many comparisons some turn up by chance: in made-up seasons without any pattern, every second report showed an early sign and one in twenty a clear one. Treat an early sign as a question to test in the next sessions.', 'Level partner sudah diperhitungkan. Dengan perbandingan sebanyak ini, sebagian muncul karena kebetulan: di musim buatan tanpa pola, tiap laporan kedua menampilkan satu tanda awal dan satu dari dua puluh menampilkan pola yang jelas. Anggap tanda awal sebagai pertanyaan untuk diuji di sesi berikutnya.')}</p></details></div>`;
  }

  // Games saved without key moments: ten seconds each, while the memory is fresh.
  function laterPanel(model) {
    const l = lang(); const title = model.title; if (!ctx.canWrite(title) || !momentsOf(title).length) return ''; const list = withoutMoments(model, 3); if (!list.length) return ''; const all = withoutMoments(model, 999).length;
    return `<div class="panel" id="mdLater-${sid(title)}"><h2>${T('Teach it from games already saved', 'Ajari model dari game yang sudah tersimpan')}</h2><p class="note">${T(`${all} saved ${X.unitWord(model.unit, all, l)} without key moments. The newest first; leave out what nobody remembers.`, `${all} ${model.unit} tersimpan tanpa momen kunci. Yang terbaru di atas; lewati yang sudah tidak diingat.`)}</p>
      ${list.map((o, i) => `<div class="mlat"><p><b>${esc(X.gameLabel(model, o, l))}</b> <span class="note">${o.map ? `${esc(o.map)}, ` : ''}${esc(X.resultWord(model, o, l))}</span></p>${moments().field(title, `mdL-${sid(title)}-${i}`, '', { open: true })}<input type="hidden" id="mdL-${sid(title)}-${i}-ref" value="${esc(o.id)}"></div>`).join('')}
      <div class="toolbar"><button type="button" class="btn primary" data-md-later="${esc(title)}">${T('Save key moments', 'Simpan momen kunci')}</button><span class="msg" id="mdMsg-${sid(title)}" role="status"></span></div></div>`;
  }

  const lessonsPanel = (model) => `<div class="panel"><h2>${T('What champions do', 'Yang dilakukan tim juara')}</h2><ul class="plain">${model.world.lessons.map((x) => `<li>${esc(t2(x.t))} <span class="note">${x.src.length ? x.src.map(link).join(', ') : esc(t2(KINDS[x.kind]))}</span></li>`).join('')}</ul></div>`;
  function sourcesPanel(model) {
    const l = lang(); const ks = [...new Set([...model.world.src, ...model.factors.flatMap((f) => [...f.src, ...f.champ.src]), ...model.world.lessons.flatMap((x) => x.src)])];
    return `<div class="panel"><details class="fold"><summary><h2>${T('Where the numbers come from', 'Dari mana angkanya')}</h2></summary><p>${esc(t2(model.how))}</p>
      <div class="tw"><table><thead><tr><th>${T('Point', 'Poin')}</th><th class="n">${T('Champion', 'Juara')}</th><th>${T('How we know', 'Dari mana')}</th><th>${T('Its weight in the game', 'Bobotnya di game')}</th></tr></thead><tbody>${model.factors.map((f) => `<tr><td><b>${esc(X.nameOf(f, l))}</b></td><td class="n">${X.levelText(f, f.champ.v, l)}</td><td>${esc(t2(KINDS[f.champ.kind]))}${f.champ.src.length ? `, ${f.champ.src.map(link).join(', ')}` : ''}</td><td>${esc(t2(KINDS[f.kind]))}${f.src.length ? `, ${f.src.map(link).join(', ')}` : ''}</td></tr>`).join('')}</tbody></table></div>
      <ul class="plain">${ks.map((k) => `<li>${link(k)}. ${esc(t2(SOURCES[k].what))}${SOURCES[k].check ? ` <span class="note">${T('Not confirmed by a second source.', 'Belum dikonfirmasi sumber kedua.')}</span>` : ''}</li>`).join('')}</ul>
      <p class="note">${T('"Starting guess" means nobody publishes this number. The model gives it a wide range, and our own games replace it first.', '"Tebakan awal" berarti tidak ada yang mempublikasikan angka ini. Model memberinya rentang yang lebar, dan game kita sendiri yang pertama menggantikannya.')}</p></details></div>`;
  }

  // ---------------------------------------------------------------- the two pages of one team: our own team, its opponents
  const OP = opponentsUi(ctx, { squares, points, drillCard, entry: (title) => of(title) });
  const nav = (title, here) => `<nav class="subnav" aria-label="${T('AI model', 'Model AI')}"><a href="#${esc(ctx.modelTab(title))}"${here === 'us' ? ' aria-current="page"' : ''}>${T('Our team', 'Tim kita')}</a><a href="#${esc(ctx.enemyTab(title))}"${here === 'them' ? ' aria-current="page"' : ''}>${T('Opponents', 'Lawan')}</a></nav>`;
  const REAL_ONLY = () => `<div class="panel"><p class="empty">${T('The models learn from real records only. Leave the demo sandbox to see them.', 'Model hanya belajar dari catatan asli. Keluar dari demo untuk melihatnya.')}</p></div>`;
  const rivalPage = (title) => (S.mode === 'demo' ? `<div data-no-tr>${REAL_ONLY()}</div>` : `<div class="md" data-no-tr>${nav(title, 'them')}${OP.page(title, of(title))}</div>`);
  function page(title) {
    const { model } = of(title);
    const lead = `<div class="panel"><div class="lead">${esc(title)}: <em>${T('AI model', 'model AI')}</em></div><p>${T(`It starts from what is known about winning ${title} and learns again from every scrim report: how far we are from a champion, what we do ourselves, what opponents do, and what to practise first.`, `Mulai dari apa yang diketahui tentang cara memenangkan ${title}, lalu belajar lagi dari tiap laporan scrim: seberapa jauh kita dari tim juara, apa kebiasaan kita, apa kebiasaan lawan, dan apa yang dilatih dulu.`)}</p></div>`;
    if (S.mode === 'demo') return `<div data-no-tr>${lead}${REAL_ONLY()}</div>`;
    const left = firstPanel(model) + lanesPanel(model) + workedPanel(model); const right = statusPanel(model);
    return `<div class="md" data-no-tr>${nav(title, 'us')}${lead}<div class="duo"><div>${left}</div><div>${right}${lessonsPanel(model)}</div></div><div class="cols">${lostPanel(model)}${patternPanel(model)}</div>${laterPanel(model)}${sourcesPanel(model)}</div>`;
  }

  // ---------------------------------------------------------------- all seven
  function overview(titles) {
    const l = lang(); const list = titles.filter(hasModel); const pip = (f) => `<i class="p-${f.state}" title="${esc(`${X.nameOf(f, l)}: ${t2(X.STATE[f.state])}`)}"></i>`;
    const row = (title) => { const { model } = of(title); const f = model.first[0] || model.unknown[0]; const wk = weekOf(title); const o = model.own; const g = f && model.first[0] ? X.gainText(model, f, l) : '';
      return `<li><a class="mo-n" href="#${esc(ctx.modelTab(title))}">${esc(title)}</a><span class="mo-p" role="img" aria-label="${esc(T(`${model.at.champion} at champion level, ${model.at.close} close, ${model.at.of - model.at.measured} not measured, of ${model.at.of}`, `${model.at.champion} setingkat juara, ${model.at.close} mendekati, ${model.at.of - model.at.measured} belum terukur, dari ${model.at.of}`))}">${model.factors.map(pip).join('')}</span>
        <span class="mo-f">${f ? `<b>${model.first[0] ? T('Practise first', 'Latih dulu') : T('Start here', 'Mulai dari sini')}: ${esc(X.nameOf(f, l))}</b><small>${model.first[0] ? `${T('ours', 'kita')} ${X.levelText(f, f.us.v, l)}, ${T('champion', 'juara')} ${X.levelText(f, f.champ.v, l)}${g ? `, ${esc(g)}` : ''}` : T('not measured yet', 'belum terukur')}</small>` : `<b>${T('Champion level', 'Setingkat juara')}</b>`}</span>
        <span class="mo-l"><b>${X.big(o.noted, l)}</b><small>${o.noted >= o.need ? T(`${X.unitWord(model.unit, 2, l)} learned from, enough`, `${model.unit} dipelajari, cukup`) : T(`of ${o.need} ${X.unitWord(model.unit, 2, l)} it needs`, `dari ${o.need} ${model.unit} yang dibutuhkan`)}</small></span>
        <span class="mo-w">${wk.games ? T(`${wk.games} new this week, ${wk.noted} with moments`, `${wk.games} baru pekan ini, ${wk.noted} dengan momen`) : T('no new game this week', 'belum ada game baru pekan ini')}</span></li>`; };
    return `<div class="md" data-no-tr><div class="panel"><div class="lead">${T('Seven games, seven models', 'Tujuh game, tujuh model')}</div><p>${T('One learning model per team. Each knows what wins its game, measures our distance to a champion and says what to practise first.', 'Satu model belajar untuk tiap tim. Masing-masing tahu apa yang memenangkan game-nya, mengukur jarak kita ke tim juara, dan menyebut apa yang dilatih dulu.')}</p></div>
      <div class="panel"><p class="note mkey"><span><i class="p-champion"></i>${t2(X.STATE.champion)}</span><span><i class="p-close"></i>${t2(X.STATE.close)}</span><span><i class="p-below"></i>${t2(X.STATE.below)}</span><span><i class="p-unknown"></i>${t2(X.STATE.unknown)}</span></p><ul class="mo">${list.map(row).join('')}</ul></div></div>`;
  }

  // ---------------------------------------------------------------- taps
  async function onClick(b) {
    const d = b.dataset; if (d.mdPick || d.mrSave || d.mrOff) return OP.onClick(b);
    if (d.mdGo) { const el = document.getElementById(d.mdGo); const fold = el?.querySelector('details.fold'); if (fold) fold.open = true; el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); return true; }
    if (d.mdDrill) {
      const [title, f, i] = d.mdDrill.split('|'); const drill = drillsFor(title, f)[Number(i)]; const msg = `mdD-${sid(title)}-${f}-${i}`; if (!drill) return true; b.disabled = true;
      try { const said = await ctx.addDrill(title, drillBlock(drill, lang())); setMsg(msg, said, 'ok'); } catch (e) { setMsg(msg, e.message, 'err'); } finally { b.disabled = false; } return true;
    }
    if (d.mdLater) {
      const title = d.mdLater; const recs = []; const msg = `mdMsg-${sid(title)}`;
      try {
        for (let i = 0; i < 3; i++) { const id = `mdL-${sid(title)}-${i}`; const m = moments().read(id); if (Object.keys(m).length) recs.push(momentNote({ title, ref: document.getElementById(`${id}-ref`).value, moments: m, by: meName() })); }
        if (!recs.length) throw new Error('Tap at least one key moment.');
        b.disabled = true; for (const r of recs) await ctx.saveNote(r); render(); setMsg(msg, T(`Saved: the model has learned from ${recs.length} more.`, `Tersimpan: model sudah belajar dari ${recs.length} lagi.`), 'ok');
      } catch (e) { b.disabled = false; setMsg(msg, e.message, 'err'); } return true;
    }
    return false;
  }
  return { page, rivalPage, overview, onClick, onChange: OP.onChange, facts: (title, name) => OP.facts(title, of(title), name), model: (title) => of(title).model, weekOf, patternsOf, titles: MODEL_TITLES };
}
