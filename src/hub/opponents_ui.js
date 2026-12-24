// V1.65 opponents on the page of a model: what they do, what is likely when they meet us, how often the model was right
// about them, and the form for one of their matches. Loads together with the model page (src/hub/model_ui.js). The numbers
// come from src/core/habits.js, the sentences from src/core/model_text.js. Text in both languages here.
import { opponents, habitsOf, meeting, hitRate, crowdOf, rivalGame, retireRivalGame, MIN_SEEN } from '../core/habits.js';
import { observations } from '../core/game_model.js';
import { drillsFor } from '../core/drills.js';
import { rowKind, CS2_MAPS, BR_MAPS } from '../core/comp_rows.js';
import * as X from '../core/model_text.js';
import { niceDay } from '../core/dates.js';
import { NATIONS_ID } from '../core/nations.js';
import { momentsOf, momentValue } from '../core/moments.js';
import { videoOf, clipOf } from '../core/clips.js';
import { heroPic } from './hero_pic.js';

const key = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
export function opponentsUi(ctx, kit) {
  const { S, another = () => render(), esc, tag, setMsg, render, meName, today, moments } = ctx; const { squares, points, drillCard, video } = kit;
  const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en'); const t2 = (o) => o[lang()]; const sid = (t) => t.replace(/\W+/g, '_');
  const pickOf = (title) => S.mdOpp?.[title] || ''; const nat = (n) => (S.lang === 'id' ? NATIONS_ID[n] : '') || n;   // a nation as the reader knows it
  const val = (id) => document.getElementById(id)?.value ?? '';

  const faces = new Set(ctx.pictures ? ctx.pictures() : []); const face = (title, h) => (/^MLBB/.test(title) ? heroPic(h, faces) : '');   // portraits come with the website, for MLBB only

  // Everything about the opponents of one title; `m` is the model's own cache entry, so it is computed once per change.
  function book(title, m) {
    if (!m.opps) { const list = opponents(title, m.data, m.model.obs); m.opps = { list, crowd: crowdOf(list), seen: new Map() }; }
    return m.opps;
  }
  const names = (title) => ctx.field(title);   // { groups: [{ name, nations }], partners }
  function chosen(title, B) {
    const F = names(title); const all = [...F.groups.flatMap((g) => g.nations), ...F.partners, ...B.list.map((t) => t.name)]; const want = all.find((n) => key(n) === key(pickOf(title))); if (want) return want;
    // Nobody picked yet: the team of the next event we know most about, then of any event, then a scrim partner.
    const known = (ns) => ns.map((n) => B.list.find((t) => t.key === key(n))).filter((t) => t?.n >= MIN_SEEN).sort((a, b) => b.n - a.n)[0]?.name; const next = F.groups[0]?.nations || [];
    return known(next) || known(F.groups.flatMap((g) => g.nations)) || B.list.find((t) => t.n)?.name || next[0] || F.partners[0] || '';
  }
  function detail(title, m, name) {
    const B = book(title, m); const k = key(name); if (!B.seen.has(k)) { const opp = B.list.find((t) => t.key === k) || { name, key: k, obs: [], n: 0, met: 0, ours: 0, last: '' }; const h = habitsOf(title, opp); B.seen.set(k, { opp, h, meet: meeting(m.model, h), hit: hitRate(title, opp, B.crowd) }); }
    return B.seen.get(k);
  }
  const matches = (n) => X.unitWord('match', n, lang());

  // ---------------------------------------------------------------- panels
  function picker(title, B, name) {
    const F = names(title); const seen = new Map(B.list.map((t) => [t.key, t])); const used = new Set(); const opt = (n) => { if (used.has(key(n))) return ''; used.add(key(n)); const c = seen.get(key(n))?.n || 0; return `<option value="${esc(n)}"${key(n) === key(name) ? ' selected' : ''}>${esc(nat(n))}${c ? ` (${c})` : ''}</option>`; };
    const groups = [[T('With matches', 'Sudah ada match'), B.list.filter((t) => t.n).map((t) => t.name)], ...F.groups.map((g) => [g.name || T('Added by the staff', 'Ditambahkan staf'), g.nations]), [T('Scrim partners', 'Partner scrim'), F.partners]].map(([label, ns]) => [label, ns.map(opt).join('')]).filter(([, h]) => h);
    return `<label class="field"><span>${T('Opponent', 'Lawan')}</span><select data-md-opp="${esc(title)}">${groups.map(([l, h]) => `<optgroup label="${esc(l)}">${h}</optgroup>`).join('')}</select></label>${ctx.canWrite(title) ? `<div class="toolbar"><button type="button" class="btn" data-md-go="mrForm-${sid(title)}">${T('Add a match', 'Tambah match')}</button></div>` : ''}`;
  }
  // Like the possession bar of a football broadcast: how the point is likely to be shared when the two meet.
  function bar(r, name) {
    const p = Math.round(r.p * 100); return `<div class="duel"><b>${p}%</b><span class="dbar" role="img" aria-label="${esc(T(`us ${p}%, ${name} ${100 - p}%`, `kita ${p}%, ${name} ${100 - p}%`))}"><i style="width:${p}%"></i><i></i><u style="left:${Math.round(r.mid * 100)}%"></u></span><b>${100 - p}%</b></div>`;
  }
  function meetPanel(title, model, name, d) {
    const l = lang(); const { rows, goals } = d.meet; const E = { them: 'v-worse', us: 'v-better', even: 'v-same', small: 'v-same' }; const N = nat(name);
    const head = `<h2 class="mh">${T(`If we meet ${esc(N)}`, `Jika bertemu ${esc(N)}`)}</h2>`;
    if (!rows.length && !goals) return `<div class="panel">${head}<p class="empty">${d.h.n ? T(`${d.h.n} ${matches(d.h.n)} seen. The comparison starts at ${MIN_SEEN} with key moments.`, `${d.h.n} match sudah dilihat. Perbandingan mulai dari ${MIN_SEEN} match dengan momen kunci.`) : T(`No match of ${esc(N)} yet. Watch one on video, add it below (one minute each), and the model compares them with us from the third match on.`, `Belum ada match ${esc(N)}. Tonton satu di video, masukkan di bawah (satu menit per match), dan model membandingkannya dengan kita mulai match ketiga.`)}</p></div>`;
    const worst = rows[0] && X.edgeOf(rows[0]) === 'them' ? rows[0] : null; const best = rows.at(-1) && X.edgeOf(rows.at(-1)) === 'us' ? rows.at(-1) : null; const drill = worst ? drillsFor(title, worst.k)[0] : null;
    const say = [worst ? T(`They are most dangerous here: ${X.low(X.nameOf(worst.f, l))}.`, `Paling berbahaya di sini: ${X.low(X.nameOf(worst.f, l))}.`) : '', best ? T(`Our best chance: ${X.low(X.nameOf(best.f, l))}.`, `Peluang terbaik kita: ${X.low(X.nameOf(best.f, l))}.`) : '', !worst && !best ? T('No point stands out for either side.', 'Tidak ada poin yang menonjol untuk salah satu pihak.') : ''].filter(Boolean).join(' ');
    return `<div class="panel">${head}<p>${esc(say)}</p><p class="note mkey"><span><i class="k-duel u"></i>${T('us', 'kita')}</span><span><i class="k-duel"></i>${esc(N)}</span><span><i class="k-even"></i>${T('evenly matched', 'kekuatan seimbang')}</span></p>
      ${goals ? `<div class="mduel"><p><b>${T('Expected goals of a match', 'Perkiraan gol dalam satu match')}</b></p><p>${T('us', 'kita')} <b>${X.num(goals.us, l)}</b>, ${esc(N)} <b>${X.num(goals.them, l)}</b></p></div>` : ''}
      ${rows.map((r) => `<div class="mduel"><p><b>${esc(X.nameOf(r.f, l))}</b>${tag(E[X.edgeOf(r)], t2(X.EDGE[X.edgeOf(r)]))}</p>${bar(r, N)}<p class="note">${esc(X.sidesText(model, r, N, l))}</p></div>`).join('')}
      <details class="howto"><summary>${T('How to read this', 'Cara membaca')}</summary><p class="note">${T('Our level and theirs were measured against other teams. The bar puts the two together: it is a likely split over many games, not a forecast of one. The mark shows where two equal teams would split it. A few matches move a level only a little: luck is large in them, so the rest is read from the other points of that team. The points are sorted by what they are worth in the game; the model does not say who wins.', 'Tingkat kita dan tingkat mereka diukur saat melawan tim lain. Batang ini menggabungkan keduanya: pembagian yang mungkin selama banyak game, bukan ramalan satu game. Tanda garis menunjukkan pembagian jika kedua tim sama kuat. Beberapa match saja hanya menggeser tingkat itu sedikit: faktor beruntungnya masih besar, jadi sisanya dibaca dari poin lain tim itu. Poin diurutkan menurut nilainya di game; model tidak menebak siapa yang menang.')}</p></details>
      ${drill ? `<div class="h3">${T(`Prepare for ${esc(N)}`, `Persiapan untuk ${esc(N)}`)}</div>${drillCard(model, drill, 0)}` : ''}</div>`;
  }
  function habitsPanel(title, model, name, d) {
    const l = lang(); const { h } = d; const pic = (f) => (f.type === 'moment' ? squares(f.them.n, f.them.k) : f.type === 'share' ? points(f.them.seen.v * 100, 100) : points(f.them.seen.v, Math.max(f.champ.v, f.avg, f.them.seen.v) * 1.25));
    const chips = (t, word) => (t.of ? `<div class="h3">${word}</div><ul class="mhero">${t.list.slice(0, 6).map((x) => `<li><b class="hn">${face(title, x.name)}${esc(x.name)}</b>${points(x.n, x.of)}<span>${esc(X.heroText(x, l))}</span></li>`).join('')}</ul>` : '');
    const main = h.tells.length ? `<ul class="mtell">${h.tells.map((f) => `<li>${pic(f)}<p>${esc(X.habitText(title, f, l))}${((c) => (c ? `<span class="mclip-i">${c}</span>` : ''))(video.habit(title, f, d.opp.obs, f.strong))}</p>${tag(f.strong ? 'v-worse' : 'v-better', f.strong ? T('strength', 'kekuatan') : T('weakness', 'kelemahan'))}</li>`).join('')}</ul>`
      : `<p class="empty">${h.n < MIN_SEEN ? T(`Appears after ${MIN_SEEN} matches.`, `Muncul setelah ${MIN_SEEN} match.`) : h.n < 20 ? T(`No clear habit yet: ${h.n} matches are too few to tell them from an average team.`, `Belum ada kebiasaan yang jelas: ${h.n} match masih terlalu sedikit untuk membedakan mereka dari tim rata-rata.`) : T('No habit stands out: on every point they are close to an average team.', 'Tidak ada kebiasaan yang menonjol: di semua poin mereka dekat dengan tim rata-rata.')}</p>`;
    return `<div class="panel"><h2>${T('What they do', 'Kebiasaan mereka')}</h2>${h.n || h.met ? `<p class="note">${T(`${h.n} ${matches(h.n)} seen`, `${h.n} match dilihat`)}${h.record.n ? T(`, they won ${X.num(h.record.won, l)} of ${h.record.n}`, `, mereka menang ${X.num(h.record.won, l)} dari ${h.record.n}`) : ''}${h.pts != null ? T(`, ${X.num(h.pts, l)} points a match`, `, ${X.num(h.pts, l)} poin per match`) : ''}${h.met ? T(`. Against us: we won ${X.num(h.ours, l)} of ${h.met}`, `. Lawan kita: kita menang ${X.num(h.ours, l)} dari ${h.met}`) : ''}.</p>` : ''}${main}
      ${chips(h.picks, T('Their picks', 'Pick mereka'))}${chips(h.bans, T('Their bans', 'Ban mereka'))}${chips(h.maps, T('Their maps', 'Map mereka'))}</div>`;
  }
  function hitPanel(d) {
    const l = lang(); const lines = X.hitText(d.hit, l);
    return `<div class="panel"><h2>${T('Was the model right about them?', 'Apakah model benar tentang mereka?')}</h2>${lines.length ? `<p>${T(`Asked before each of ${d.hit.games} ${matches(d.hit.games)}, knowing only the ones before.`, `Ditanya sebelum tiap ${d.hit.games} match, hanya tahu match sebelumnya.`)}</p><ul class="plain">${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="empty">${T('The check starts at their fourth match: the model says what they will do, then sees what they did.', 'Pemeriksaan mulai di match keempat: model menebak apa yang akan mereka lakukan, lalu melihat apa yang terjadi.')}</p>`}</div>`;
  }
  function listPanel(title, d) {
    const l = lang(); const list = d.opp.obs.filter((o) => !String(o.id).startsWith('log-')).slice(-5).reverse(); if (!list.length) return ''; const can = ctx.canWrite(title); const mine = new Map((S.rivals || []).filter((r) => r.kind === 'rival_game').map((r) => [r.id, r]));
    const res = (o) => (o.us != null ? `${o.us}-${o.them}` : o.y === 1 ? T('they won', 'mereka menang') : o.y === 0 ? T('they lost', 'mereka kalah') : o.live ? T('draft only', 'hanya draft') : '');
    const V = video.videos(title); const watch = (o) => { const v = videoOf(V, o); return v ? ` ${video.anchor(clipOf(title, o, v), `${niceDay(o.date, l)}${o.partner ? ` vs ${nat(o.partner)}` : ''}`)}` : ''; };
    const had = (o) => momentsOf(title).filter((m) => momentValue(m, o.m[m.k]) === 1).map((m) => X.low(m.name[l])).join(', ');   // what they had in that match, nothing else
    return `<div class="panel"><h2>${T('Their last matches', 'Match terakhir mereka')}</h2><ul class="mgames">${list.map((o) => { const r = mine.get(o.id); const h = had(o); return `<li><div><span class="mg-h"><span><b>${esc(niceDay(o.date, l))}${o.partner ? `, vs ${esc(nat(o.partner))}` : ''}</b> ${esc([o.map === 'Default Map' ? '' : o.map, res(o)].filter(Boolean).join(', '))}</span>${watch(o)}</span>${h ? `<span class="note">${T('Theirs', 'Milik mereka')}: ${esc(h)}</span>` : ''}</div>${r && can ? `<button type="button" class="linkbtn small" data-mr-off="${esc(r.id)}">${T('Take back', 'Batalkan')}</button>` : ''}</li>`; }).join('')}</ul></div>`;
  }

  // ---------------------------------------------------------------- the form: one match, about a minute
  function form(title, name, open) {
    const f = `mr-${sid(title)}`; const kind = rowKind(title); const heroes = kind === 'moba' ? ctx.heroes(title) : []; const nations = names(title).groups.flatMap((g) => g.nations); const dota = title === 'Dota 2'; const same = S.mrSame?.[title]?.name === name ? S.mrSame[title] : {};
    const sel = (id, label, opts) => `<label class="field" for="${id}"><span>${label}</span><select id="${id}">${opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
    const num = (id, label, max) => `<label class="field" for="${id}"><span>${label}</span><input type="number" inputmode="numeric" min="0" max="${max}" id="${id}"></label>`; const maps = (list) => sel(`${f}-map`, 'Map', [['', T('Pick', 'Pilih')], ...list.map((x) => [x, x])]);
    const res = kind === 'moba' ? `${sel(`${f}-res`, T('Result', 'Hasil'), [['', T('Pick', 'Pilih')], ['win', T('They won', 'Mereka menang')], ['loss', T('They lost', 'Mereka kalah')]])}${dota ? sel(`${f}-side`, T('Side', 'Sisi'), [['', T('Not seen', 'Tidak terlihat')], ['radiant', 'Radiant'], ['dire', 'Dire']]) : ''}${sel(`${f}-first`, T('Draft order', 'Urutan draft'), [['', T('Not seen', 'Tidak terlihat')], ['FP', T('They picked first', 'Mereka first pick')], ['SP', T('They picked second', 'Mereka second pick')]])}`
      : kind === 'cs' ? `${maps(CS2_MAPS)}${num(`${f}-us`, T('Their rounds', 'Ronde mereka'), 40)}${num(`${f}-them`, T('Rounds of the other side', 'Ronde lawannya'), 40)}${num(`${f}-ct`, T('Their CT rounds won', 'Ronde CT yang mereka menangkan'), 40)}`
        : kind === 'br' ? `${maps(BR_MAPS[title])}${num(`${f}-place`, T('Their placement', 'Peringkat mereka'), 16)}${num(`${f}-kills`, T('Their eliminations', 'Eliminasi mereka'), 80)}` : `${num(`${f}-us`, T('Their goals', 'Gol mereka'), 30)}${num(`${f}-them`, T('Goals of the other side', 'Gol lawannya'), 30)}`;
    const hero = (slot, n, word) => `<div class="h3">${word}</div><div class="form mhf">${Array.from({ length: n }, (_, i) => `<label class="field" for="${f}-${slot}${i}"><span class="vh">${word} ${i + 1}</span><input type="text" id="${f}-${slot}${i}" list="${f}-dl" autocomplete="off" placeholder="${i + 1}"></label>`).join('')}</div>`;
    return `<div class="panel" id="mrForm-${sid(title)}"><details class="fold"${open ? ' open' : ''}><summary><h2>${T(`Add a match of ${esc(nat(name))}`, `Tambah match ${esc(nat(name))}`)}</h2></summary><p class="note">${T(`From a video or a stream, seen from the side of ${esc(nat(name))}.`, `Dari video atau siaran, dilihat dari sisi ${esc(nat(name))}.`)}${kind === 'br' ? '' : ` ${T('If they played us, write Indonesia as the other team: then our own model learns from it too.', 'Jika lawannya kita, tulis Indonesia sebagai tim lawan: model kita sendiri ikut belajar.')}`}</p>
      <div class="form">${kind === 'br' ? '' : `<label class="field" for="${f}-vs"><span>${T('They played against (optional)', 'Melawan siapa (opsional)')}</span><input type="text" id="${f}-vs" maxlength="60" list="${f}-nl" autocomplete="off" value="${esc(same.vs || '')}"></label><datalist id="${f}-nl">${['Indonesia', ...nations].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`}
        <label class="field" for="${f}-date"><span>${T('Date', 'Tanggal')}</span><input type="date" id="${f}-date" max="${today()}" value="${esc(same.date || today())}"></label><label class="field" for="${f}-event"><span>${T('Event (optional)', 'Turnamen (opsional)')}</span><input type="text" id="${f}-event" maxlength="80" value="${esc(same.event || '')}"></label>${res}
        <label class="field wide" for="${f}-video"><span>${T('Video link, copied when the match starts (optional)', 'Tautan video, disalin saat match dimulai (opsional)')}</span><input type="text" id="${f}-video" autocomplete="off" placeholder="${same.video ? T('the same video: only the time, for example 1:02:30', 'video yang sama: cukup waktunya, misalnya 1:02:30') : 'https://'}"></label></div>
      ${moments().field(title, `${f}-m`, '', { open: true, team: nat(name) })}
      <details class="howto"><summary>${T('Minutes of the key moments (optional)', 'Menit momen kunci (opsional)')}</summary><p class="note">${T('The time the video shows at that moment, for the moments you tapped above.', 'Waktu yang ditunjukkan video pada momen itu, untuk momen yang Anda ketuk di atas.')}</p><fieldset class="vd-t">${video.asked(title).map((m) => `<label for="${f}-t-${m.k}"><span>${esc(m.name[lang()])}</span><input type="text" inputmode="numeric" autocomplete="off" id="${f}-t-${m.k}" placeholder="1:12:10"></label>`).join('')}</fieldset></details>
      ${kind === 'moba' ? `<details class="howto"><summary>${T('Draft (optional)', 'Draft (opsional)')}</summary>${hero('p', 5, T('Their picks', 'Pick mereka'))}${hero('b', dota ? 7 : 5, T('Their bans', 'Ban mereka'))}<datalist id="${f}-dl">${heroes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></details>` : ''}
      <div class="toolbar"><button type="button" class="btn primary" data-mr-save="${esc(title)}" data-name="${esc(name)}">${T('Save match', 'Simpan match')}</button><span class="msg" id="${f}-msg" role="status"></span></div></details></div>`;
  }

  // ---------------------------------------------------------------- the lobby (PUBG Mobile): all teams side by side
  function lobbyPanel(title, B) {
    const l = lang(); const list = B.list.map((t) => detail(title, kit.entry(title), t.name).h).filter((h) => h.pts != null && h.n >= MIN_SEEN).sort((a, b) => b.pts - a.pts).slice(0, 16); if (!list.length) return ''; const top = Math.max(...list.map((h) => h.pts)); const v = (h, k) => { const f = h.factors.find((x) => x.k === k); return f?.measured ? X.levelText(f, f.them.v, l) : '–'; };
    return `<div class="panel"><h2>${T('Teams of the lobby', 'Tim di lobi')}</h2><div class="tw"><table><thead><tr><th>${T('Team', 'Tim')}</th><th>${T('Points per match', 'Poin per match')}</th><th class="n">${T('Eliminations', 'Eliminasi')}</th><th class="n">${T('Free landing', 'Turun sepi')}</th><th class="n">${T('Early into the zone', 'Masuk zona cepat')}</th><th class="n">Match</th></tr></thead><tbody>${list.map((h) => `<tr><td><button type="button" class="linkbtn" data-md-pick="${esc(`${title}|${h.name}`)}">${esc(nat(h.name))}</button></td><td class="mpt">${points(h.pts, top)}<b>${X.num(h.pts, l)}</b></td><td class="n">${v(h, 'kills')}</td><td class="n">${v(h, 'drop')}</td><td class="n">${v(h, 'zone')}</td><td class="n">${h.n}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  function page(title, m) {
    const B = book(title, m); const name = chosen(title, B); const seen = B.list.filter((t) => t.n);
    const lead = `<div class="panel"><div class="lead">${esc(title)}: <em>${T('opponents', 'lawan')}</em></div><p>${T('What opponents do, learned from their matches on video, from our games against them and from the live log while scouting.', 'Kebiasaan lawan, dipelajari dari match mereka di video, dari game kita melawan mereka, dan dari catatan langsung saat memantau.')}${seen.length ? ` ${T(`${seen.reduce((a, t) => a + t.n, 0)} matches of ${seen.length} ${seen.length === 1 ? 'team' : 'teams'} so far.`, `Sejauh ini ${seen.reduce((a, t) => a + t.n, 0)} match dari ${seen.length} tim.`)}` : ''}</p></div>`;
    if (!name) return `${lead}<div class="panel"><p class="empty">${T('No opponent on the list yet. Add one on the Opponents page.', 'Belum ada lawan di daftar. Tambahkan di halaman Lawan.')}</p></div>`;
    const d = detail(title, m, name); const br = m.model.engine === 'points';
    return `${lead}<div class="panel"><div class="form">${picker(title, B, name)}</div></div>
      ${br ? `<div class="duo"><div>${habitsPanel(title, m.model, name, d)}${lobbyPanel(title, B)}</div><div>${hitPanel(d)}${listPanel(title, d)}</div></div>` : `<div class="duo"><div>${meetPanel(title, m.model, name, d)}</div><div>${habitsPanel(title, m.model, name, d)}</div></div><div class="cols">${listPanel(title, d)}${hitPanel(d)}</div>`}${ctx.canWrite(title) ? form(title, name, d.h.n < MIN_SEEN) : ''}`;
  }
  // The same knowledge in a few lines, for the opponent card, the brief before a match and the material of the AI. Null while
  // too little is known: then those pages stay as they were.
  function facts(title, m, name, language = lang()) {
    const d = detail(title, m, name); if (d.h.n < MIN_SEEN) return null; const lines = X.rivalLines(title, d, language); return lines.length ? { n: d.h.n, last: d.h.last, lines } : null;
  }

  // ---------------------------------------------------------------- taps
  async function onClick(b) {
    const d = b.dataset;
    if (d.mdPick) { const [title, name] = d.mdPick.split('|'); pick(title, name); if (d.mdOpen) location.hash = ctx.enemyTab(title); return true; }
    if (d.mrSave) {
      const title = d.mrSave; const f = `mr-${sid(title)}`; const list = (slot, n) => Array.from({ length: n }, (_, i) => val(`${f}-${slot}${i}`)).filter((x) => x.trim());
      try {
        const rec = rivalGame({ title, nation: d.name, vs: val(`${f}-vs`), event: val(`${f}-event`), date: val(`${f}-date`), res: val(`${f}-res`), side: val(`${f}-side`), first: val(`${f}-first`), moments: val(`${f}-m`), picks: list('p', 5), bans: list('b', 7), by: meName(), video: val(`${f}-video`), lastVideo: S.mrSame?.[title]?.name === d.name ? S.mrSame[title].video : '', times: Object.fromEntries(momentsOf(title).map((m) => [m.k, val(`${f}-t-${m.k}`)])),
          row: { map: val(`${f}-map`), us: val(`${f}-us`), them: val(`${f}-them`), ct: val(`${f}-ct`), place: val(`${f}-place`), kills: val(`${f}-kills`) } });
        // The next game of the same series: the teams, the date and the event stay, the rest starts empty.
        b.disabled = true; S.mdOpp = { ...(S.mdOpp || {}), [title]: d.name }; S.mrSame = { ...(S.mrSame || {}), [title]: { name: d.name, vs: rec.vs, date: rec.date, event: rec.event, video: rec.video?.url || '' } }; await ctx.saveNote(rec);
        render(); const x = document.getElementById(`mrForm-${sid(title)}`)?.querySelector('details'); if (x) x.open = true; setMsg(`${f}-msg`, T('Saved. The next game of the same match can follow.', 'Tersimpan. Game berikutnya dari match yang sama bisa langsung dimasukkan.'), 'ok');
      } catch (e) { b.disabled = false; setMsg(`${f}-msg`, e.message, 'err'); } return true;
    }
    if (d.mrOff) { const r = (S.rivals || []).find((x) => x.id === d.mrOff); if (r) { b.disabled = true; try { await ctx.saveNote(retireRivalGame(r, meName())); render(); } catch (e) { b.disabled = false; setMsg(`mr-${sid(r.title)}-msg`, e.message, 'err'); } } return true; }
    return false;
  }
  function pick(title, name) { S.mdOpp = { ...(S.mdOpp || {}), [title]: name }; another(/^mr-/); }
  const onChange = (el) => { if (!el.dataset?.mdOpp) return false; pick(el.dataset.mdOpp, el.value); return true; };
  return { page, facts, onClick, onChange, observations };
}
