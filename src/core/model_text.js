// V1.65 what the seven models say, in words and in both languages: for the model page, My day, the opponent card, the
// weekly summary and the material of the AI coach. Every sentence is built from counted numbers; nothing is calculated here.
import { momentBy } from './moments.js';
import { niceDay } from './dates.js';

const L = (lang, en, id) => (lang === 'id' ? id : en);
export const unitWord = (unit, n, lang) => (lang === 'id' ? unit : n === 1 ? unit : unit === 'match' ? 'matches' : `${unit}s`);
export const num = (v, lang, d = 1) => { const s = Number(v).toFixed(d).replace(/\.0+$/, ''); return lang === 'id' ? s.replace('.', ',') : s; };
export const pct = (v) => `${Math.round(v * 100)}%`;
export const big = (n, lang) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'id' ? '.' : ',');
export const levelText = (f, v, lang) => (f.type === 'avg' ? num(v, lang) : pct(v));
export const oursText = (f, lang, lv = f.us) => levelText(f, lv.seen?.v ?? lv.v, lang);   // as counted: a coach can check it by hand
export const low = (s) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));   // "First lord" inside a sentence
export const nameOf = (f, lang) => f.name[lang];

// "9 of 22 games", "187 of 402 rounds", "22 games"
export function basisText(model, f, lang) {
  const u = f.us; if (!u?.n) return ''; const w = (n) => unitWord(model.unit, n, lang);
  if (f.type === 'avg') return `${u.n} ${w(u.n)}`;
  if (f.type === 'share') return L(lang, `${u.k} of ${u.n} rounds`, `${u.k} dari ${u.n} ronde`);
  const def = momentBy(model.title, f.k);
  if (def.kind === 'state') { const c = f.counts; return L(lang, `ahead ${c.has.n}, level ${c.even.n}, behind ${c.not.n}`, `unggul ${c.has.n}, imbang ${c.even.n}, tertinggal ${c.not.n}`); }
  return L(lang, `${num(u.k, lang)} of ${u.n} ${w(u.n)}`, `${num(u.k, lang)} dari ${u.n} ${w(u.n)}`);
}
// What reaching the champion's level is worth.
export function gainText(model, f, lang, gain = f.gain) {
  if (gain == null) return '';
  if (model.engine === 'points') return gain < 0.15 ? '' : L(lang, `+${num(gain, lang)} points per match`, `+${num(gain, lang)} poin per match`);
  const n = Math.round(gain); if (n < 1) return ''; return L(lang, `+${n} ${n === 1 ? 'win' : 'wins'} in 100 ${unitWord(model.unit, 2, lang)}`, `+${n} menang per 100 ${model.unit}`);
}
export const STATE = {
  champion: { en: 'Champion level', id: 'Setingkat juara' }, close: { en: 'Close', id: 'Mendekati' },
  below: { en: 'To practise', id: 'Perlu dilatih' }, unknown: { en: 'Not measured yet', id: 'Belum terukur' },
};
// Ours against a champion, one sentence.
export function gapText(model, f, lang) {
  const c = levelText(f, f.champ.v, lang); if (!f.measured) return L(lang, `A champion: ${c}. Ours is not measured yet.`, `Tim juara: ${c}. Tim kita belum terukur.`);
  const per = f.type === 'avg' ? L(lang, ` per ${model.unit}`, ` per ${model.unit}`) : '';
  return L(lang, `Ours: ${oursText(f, lang)}${per} (${basisText(model, f, lang)}). A champion: ${c}.`, `Tim kita: ${oursText(f, lang)}${per} (${basisText(model, f, lang)}). Tim juara: ${c}.`);
}
export const LATE = { en: 'A sign more than a cause: teams that are behind also die more. The model gives it no worth of its own.', id: 'Lebih merupakan tanda daripada sebab: tim yang tertinggal juga lebih sering mati. Model tidak memberinya nilai sendiri.' };
export function worthText(model, f, lang) {
  if (f.late) return LATE[lang === 'id' ? 'id' : 'en'];
  const g = gainText(model, f, lang); if (!g) return '';
  return model.engine === 'points' ? L(lang, `Reaching that level is worth about ${num(f.gain, lang)} points per match.`, `Mencapai tingkat itu bernilai sekitar ${num(f.gain, lang)} poin per match.`)
    : L(lang, `Reaching that level is worth about ${Math.round(f.gain)} more ${Math.round(f.gain) === 1 ? 'win' : 'wins'} in 100 ${unitWord(model.unit, 2, lang)}.`, `Mencapai tingkat itu bernilai sekitar ${Math.round(f.gain)} kemenangan lebih per 100 ${model.unit}.`);
}
// With it and without it: rows of counted games. Points: the average of each group.
export function withRows(model, f, lang, counts = f.counts) {
  if (!counts) return []; const def = momentBy(model.title, f.k); const has = f.name[lang]; const o = (v) => def.opts?.find(([x]) => x === v)?.[1][lang];
  const rows = def.kind === 'state' ? [[o('ahead'), counts.has], [o('even'), counts.even], [o('behind'), counts.not]]
    : def.kind === 'who' ? [[L(lang, 'We had it', 'Kita yang dapat'), counts.has], ...(counts.even.n ? [[L(lang, 'Nobody', 'Tidak ada'), counts.even]] : []), [L(lang, 'They had it', 'Lawan yang dapat'), counts.not]]
      : [[has, counts.has], [L(lang, 'Without it', 'Tanpa itu'), counts.not]];
  return rows.map(([label, c]) => ({ label, n: c.n, won: c.won, pts: c.pts, avg: c.n ? c.pts / c.n : null }));
}
export function countText(model, c, lang) {
  if (!c.n) return L(lang, `no ${model.unit} yet`, `belum ada ${model.unit}`);
  if (model.engine === 'points') return L(lang, `${num(c.pts / c.n, lang)} points on average, ${c.n} ${unitWord(model.unit, c.n, lang)}`, `rata-rata ${num(c.pts / c.n, lang)} poin, ${c.n} ${model.unit}`);
  return L(lang, `won ${num(c.won, lang)} of ${c.n}`, `menang ${num(c.won, lang)} dari ${c.n}`);
}
// How much the game itself is decided by a moment: where the model started and what it believes now.
export function learnedText(model, f, lang) {
  const l = f.learned; if (!l) return ''; const from = f.effect[0];
  if (model.engine === 'points') {
    const a = num(Math.abs(from), lang); const b = num(Math.abs(l.b), lang);
    return l.n ? L(lang, `Worth ${b} points a match in the model now (between ${num(l.lo, lang)} and ${num(l.hi, lang)}). It started at ${a} and has learned from ${l.n} matches.`, `Nilainya di model sekarang ${b} poin per match (antara ${num(l.lo, lang)} dan ${num(l.hi, lang)}). Mulai dari ${a}, sudah belajar dari ${l.n} match.`)
      : L(lang, `The model starts at ${a} points a match.`, `Model mulai dari ${a} poin per match.`);
  }
  const start = 1 / (1 + Math.exp(-from)); const u = unitWord(model.unit, 2, lang);
  return l.n ? L(lang, `In an even game the side that has it wins ${pct(l.p)} (between ${pct(l.lo)} and ${pct(l.hi)}). The model started at ${pct(start)} and has learned from ${l.n} ${u}.`, `Di game yang seimbang, tim yang mendapatkannya menang ${pct(l.p)} (antara ${pct(l.lo)} dan ${pct(l.hi)}). Model mulai dari ${pct(start)} dan sudah belajar dari ${l.n} ${u}.`)
    : L(lang, `In an even game the side that has it wins ${pct(start)}: the model's starting number.`, `Di game yang seimbang, tim yang mendapatkannya menang ${pct(start)}: angka awal model.`);
}

// ---------------------------------------------------------------- where games are lost
export function turningText(model, t, lang) {
  if (t.points) {
    const [top, mid, out] = t.points; if (t.n < 5) return ''; const all = top.pts + mid.pts + out.pts; const u = unitWord('match', 2, lang);
    return L(lang, `${top.n} of ${t.n} ${u} ended in the top four and brought ${all ? Math.round((100 * top.pts) / all) : 0}% of all points. ${out.n} ended outside the top eight.`, `${top.n} dari ${t.n} match berakhir di empat besar dan membawa ${all ? Math.round((100 * top.pts) / all) : 0}% dari semua poin. ${out.n} berakhir di luar delapan besar.`);
  }
  const lost = (k) => t[k].n - t[k].won; const all = lost('ahead') + lost('even') + lost('behind'); if (t.n < 5 || all < 3) return '';
  const u = unitWord(model.unit, 2, lang); const n = (x) => num(x, lang); const at = HALF[t.key][lang];
  if (lost('behind') / all >= 0.6) return L(lang, `Lost early: in ${n(lost('behind'))} of ${n(all)} lost ${u} we were already behind ${at}.`, `Kalah sejak awal: di ${n(lost('behind'))} dari ${n(all)} ${u} yang kalah, kita sudah tertinggal ${at}.`);
  if (lost('ahead') / all >= 0.34) return L(lang, `Leads given away: ${n(lost('ahead'))} of ${n(all)} lost ${u} came from a lead ${at}.`, `Keunggulan terbuang: ${n(lost('ahead'))} dari ${n(all)} ${u} yang kalah berawal dari keunggulan ${at}.`);
  return L(lang, `No single point: ${n(all)} lost ${u} are spread over leads, level ${u} and deficits ${at}.`, `Tidak ada satu titik: ${n(all)} ${u} yang kalah tersebar, baik saat unggul, imbang, maupun tertinggal ${at}.`);
}
export const HALF = {
  gold8: { en: 'at 8:00', id: 'di menit 8' }, nw20: { en: 'at 20:00', id: 'di menit 20' }, ht: { en: 'at half-time', id: 'saat turun minum' }, half: { en: 'after the first half', id: 'setelah paruh pertama' },
};

// ---------------------------------------------------------------- our own patterns
export function whenText(p, lang) {
  const v = p.val; const D = {
    side: v === 'FP' ? ['On the blue side (first pick)', 'Di sisi biru (first pick)'] : ['As Radiant', 'Sebagai Radiant'], start: ['Starting on CT', 'Mulai di CT'], ot: ['In overtime', 'Saat overtime'],
    game: v === '1' ? ['First game of a session', 'Game pertama dalam sesi'] : ['From the fourth game on', 'Mulai game keempat'], after: ['Right after a loss', 'Tepat setelah kalah'],
    long: ['In sessions of three hours or more', 'Di sesi tiga jam atau lebih'], hard: ['In sessions with effort 8 or more', 'Di sesi dengan usaha 8 ke atas'], rest: ['After three days off or more', 'Setelah jeda tiga hari atau lebih'],
    standin: ['With a stand-in', 'Dengan pemain pengganti'], night: ['From 19:00 on', 'Mulai pukul 19.00'], length: [`In games longer than ${v} minutes`, `Di game lebih dari ${v} menit`],
    map: [`On ${v}`, `Di ${v}`], hero: [`With ${v}`, `Dengan ${v}`], against: [`Against ${v}`, `Melawan ${v}`], partner: [`Against ${v}`, `Melawan ${v}`] }[p.dim];
  return D ? D[lang === 'id' ? 1 : 0] : `${p.dim} ${v}`;
}
export function patternCount(p, c, lang) {
  if (p.linear) return L(lang, `${num(c.sum / c.n, lang)} points (${c.n})`, `${num(c.sum / c.n, lang)} poin (${c.n})`);
  return L(lang, `won ${num(c.sum, lang)} of ${c.n}`, `menang ${num(c.sum, lang)} dari ${c.n}`);
}
export const patternText = (p, lang) => `${whenText(p, lang)}: ${patternCount(p, p.yes, lang)}. ${L(lang, 'Otherwise', 'Selain itu')}: ${patternCount(p, p.no, lang)}.`;

// ---------------------------------------------------------------- the model about itself
export function examText(model, e, lang) {
  if (!e.n) return ''; const u = unitWord(model.unit, e.n, lang);
  if (e.linear) return L(lang, `Asked before each of the last ${e.n} matches was counted, the model missed the points by ${num(e.miss, lang)} on average. Always saying our usual score misses by ${num(e.simple, lang)}.`, `Ditanya sebelum tiap ${e.n} match terakhir dihitung, tebakan poin model meleset rata-rata ${num(e.miss, lang)}. Selalu menebak skor kita yang biasa meleset ${num(e.simple, lang)}.`);
  return L(lang, `Shown only the key moments, the model called the winner of ${e.right} of our last ${e.n} ${u}, each time before it had learned from that day. Always calling our usual result gets ${num(e.simple, lang)}.`, `Hanya dengan momen kunci, model menebak pemenang ${e.right} dari ${e.n} ${u} terakhir kita, setiap kali sebelum belajar dari hari itu. Selalu menebak hasil kita yang biasa benar ${num(e.simple, lang)}.`);
}
export function movedText(m, lang) {
  const [a, b] = [oursText(m.f, lang, m.from), oursText(m.f, lang, m.to)]; const n = nameOf(m.f, lang);
  return m.better ? L(lang, `${n}: better, ${a} to ${b}.`, `${n}: membaik, ${a} ke ${b}.`) : L(lang, `${n}: weaker, ${a} to ${b}.`, `${n}: menurun, ${a} ke ${b}.`);
}
export const gameLabel = (model, o, lang) => `${niceDay(o.date, lang)}, ${o.partner ? `vs ${o.partner}` : ''}${o.no ? `, ${unitWord(model.unit, 1, lang)} ${o.no}` : ''}`;
export function resultWord(model, o, lang) {
  if (model.engine === 'points') return L(lang, `place ${o.place}, ${o.kills} eliminations`, `peringkat ${o.place}, ${o.kills} eliminasi`);
  if (o.us != null && o.them != null) return `${o.us}-${o.them}`;
  return o.y === 1 ? L(lang, 'won', 'menang') : o.y === 0 ? L(lang, 'lost', 'kalah') : L(lang, 'draw', 'seri');
}

// ---------------------------------------------------------------- opponents
// "First lord: usually theirs, 14 of 16 matches"
export function habitText(title, f, lang) {
  const t = f.them; const def = f.type === 'moment' ? momentBy(title, f.k) : null; const name = nameOf(f, lang); const unit = unitWord('match', t.n, lang);
  if (f.type === 'avg') return L(lang, `${name}: ${oursText(f, lang, t)} ${f.strong ? '(strong)' : f.weak ? '(weak)' : ''}`.trim(), `${name}: ${oursText(f, lang, t)} ${f.strong ? '(kuat)' : f.weak ? '(lemah)' : ''}`.trim());
  if (f.type === 'share') return L(lang, `${name}: ${oursText(f, lang, t)}, ${t.k} of ${t.n} rounds`, `${name}: ${oursText(f, lang, t)}, ${t.k} dari ${t.n} ronde`);
  if (def.kind === 'state') return L(lang, `${name}: ${f.strong ? 'usually theirs' : f.weak ? 'rarely theirs' : 'open'}, ahead ${t.has}, level ${t.even}, behind ${t.n - t.has - t.even}`, `${name}: ${f.strong ? 'biasanya milik mereka' : f.weak ? 'jarang milik mereka' : 'terbuka'}, unggul ${t.has}, imbang ${t.even}, tertinggal ${t.n - t.has - t.even}`);
  const how = def.kind === 'flag' ? (f.strong ? ['almost always', 'hampir selalu'] : f.weak ? ['rarely', 'jarang'] : ['sometimes', 'kadang']) : f.strong ? ['usually theirs', 'biasanya milik mereka'] : f.weak ? ['rarely theirs', 'jarang milik mereka'] : ['open', 'terbuka'];
  return L(lang, `${name}: ${how[0]}, ${num(t.k, lang)} of ${t.n} ${unit}`, `${name}: ${how[1]}, ${num(t.k, lang)} dari ${t.n} ${unit}`);
}
// What our side and theirs have done so far, under the bar of one point of the meeting.
export function sidesText(model, r, name, lang) {
  const { f, g } = r; const def = f.type === 'moment' ? momentBy(model.title, f.k) : null;
  if (def?.kind === 'state') { const s = (x) => L(lang, `ahead ${x.has}, level ${x.even}, behind ${x.n - x.has - x.even}`, `unggul ${x.has}, imbang ${x.even}, tertinggal ${x.n - x.has - x.even}`); return `${L(lang, 'Us', 'Kita')}: ${r.known ? s(f.us) : L(lang, 'not measured, taken as average', 'belum terukur, dianggap rata-rata')}. ${name}: ${s(g.them)}.`; } const of = (x, k, u) => (f.type === 'share' ? pct(x.seen.v) : `${num(x.k, lang)} ${L(lang, 'of', 'dari')} ${x.n}`); const ours = r.known ? of(f.us) : L(lang, 'not measured, taken as average', 'belum terukur, dianggap rata-rata');
  return f.type === 'share' ? L(lang, `Ours: ${ours}. ${name}, ${low(nameOf(g, lang))}: ${of(g.them)}.`, `Kita: ${ours}. ${name}, ${low(nameOf(g, lang))}: ${of(g.them)}.`) : L(lang, `So far we had it in ${ours}, ${name} in ${of(g.them)}.`, `Sejauh ini kita mendapatkannya ${r.known ? 'di ' : ''}${ours}, ${name} di ${of(g.them)}.`);
}
// Who a point helps: by what it is worth in the game, so a clear split on something that hardly decides games says so.
export const EDGE = { them: { en: 'Costs us', id: 'Merugikan kita' }, us: { en: 'In our favour', id: 'Menguntungkan kita' }, even: { en: 'Even', id: 'Seimbang' }, small: { en: 'Matters little', id: 'Dampaknya kecil' } };
export const edgeOf = (r) => (r.edge <= -3 ? 'them' : r.edge >= 3 ? 'us' : Math.abs(r.p - r.mid) >= 0.1 ? 'small' : 'even');
export function hitText(h, lang) {
  const out = []; const m = h.moments;
  if (m.n) out.push(L(lang, `Key moments: ${m.hit} of ${m.n} calls right. A coin gets ${num(m.simple, lang)}.`, `Momen kunci: ${m.hit} dari ${m.n} tebakan benar. Lempar koin dapat ${num(m.simple, lang)}.`));
  if (h.picks.n) out.push(L(lang, `Picks: ${h.picks.hit} of ${h.picks.n} expected heroes were picked. The most common heroes of everybody else: ${h.picks.simple}.`, `Pick: ${h.picks.hit} dari ${h.picks.n} hero yang diduga memang di-pick. Hero yang paling umum di tim lain: ${h.picks.simple}.`));
  if (h.bans.n) out.push(L(lang, `Bans: ${h.bans.hit} of ${h.bans.n} expected bans came. The most common bans of everybody else: ${h.bans.simple}.`, `Ban: ${h.bans.hit} dari ${h.bans.n} ban yang diduga memang terjadi. Ban yang paling umum di tim lain: ${h.bans.simple}.`));
  return out;
}
export const heroText = (x, lang) => L(lang, `${x.n} of ${x.of}${x.known ? `, won ${num(x.won, lang)}` : ''}`, `${x.n} dari ${x.of}${x.known ? `, menang ${num(x.won, lang)}` : ''}`);

// ---------------------------------------------------------------- short lines for other pages and for the AI
// Our team in a few lines: what a coach would tell an assistant. Counted numbers only; what a point is worth and who wins
// stay out, because the AI may not predict results. extra: { patterns, turning, block (a sentence about the running block) }.
export function modelLines(model, { patterns = [], turning = null, block = '' } = {}, lang = 'en') {
  const o = model.own; const u = (n) => unitWord(model.unit, n, lang); if (!o.games) return []; const out = [L(lang, `The hub's ${model.title} model knows ${o.games} of our ${u(2)}, ${o.noted} of them with key moments.`, `Model ${model.title} di hub mengenal ${o.games} ${u(2)} kita, ${o.noted} di antaranya dengan momen kunci.`)];
  if (block) out.push(L(lang, `Training plan now: ${block}`, `Rencana latihan sekarang: ${block}`));
  model.first.filter((f) => f.state !== 'champion').slice(0, 3).forEach((f, i) => out.push(`${L(lang, `Gap ${i + 1}`, `Jarak ${i + 1}`)}, ${low(nameOf(f, lang))}. ${gapText(model, f, lang)}`));
  for (const f of model.factors.filter((x) => x.state === 'champion').slice(0, 2)) out.push(`${L(lang, 'Already at champion level', 'Sudah setingkat juara')}: ${low(nameOf(f, lang))}. ${gapText(model, f, lang)}`);
  if (turning) { const t = turningText(model, turning, lang); if (t) out.push(t); }
  for (const p of patterns.slice(0, 3)) out.push(`${patternText(p, lang)}${p.strong ? '' : ` ${L(lang, 'An early sign only.', 'Baru tanda awal.')}`}`);
  return out;
}
// One opponent in a few lines; d is what the opponents page holds: { h: habits, meet }.
export function rivalLines(title, d, lang = 'en') {
  const { h, meet } = d; const heroes = (t) => t.list.filter((x) => x.n >= 2).slice(0, 4).map((x) => L(lang, `${x.name} (${x.n} of ${x.of})`, `${x.name} (${x.n} dari ${x.of})`)).join(', '); const out = h.tells.map((f) => `${habitText(title, f, lang)}.`);
  for (const [t, en, id] of [[h.picks, 'They pick most', 'Paling sering mereka pick'], [h.bans, 'They ban most', 'Paling sering mereka ban'], [h.maps, 'Their maps', 'Map mereka']]) { const x = heroes(t); if (x) out.push(`${L(lang, en, id)}: ${x}.`); }
  const [worst, best] = [meet.rows[0], meet.rows.at(-1)]; if (worst && edgeOf(worst) === 'them') out.push(L(lang, `Most dangerous for us: ${low(nameOf(worst.f, lang))}.`, `Paling berbahaya bagi kita: ${low(nameOf(worst.f, lang))}.`)); if (best && edgeOf(best) === 'us') out.push(L(lang, `Our best chance: ${low(nameOf(best.f, lang))}.`, `Peluang terbaik kita: ${low(nameOf(best.f, lang))}.`));
  return out;
}
