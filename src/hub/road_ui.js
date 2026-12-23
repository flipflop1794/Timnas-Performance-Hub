// V1.65 the training road on the page of a model: the proposal, the form in which the coach changes and starts it, and
// how the running plan is going. Loads together with the model page (src/hub/model_ui.js); the dates, targets and counts
// come from src/core/road.js. Text in both languages here.
import { proposeRoad, layOut, roadRecord, roadOf, endRoad, roadProgress, roadOutlook, worthTraining, WEEKS, MAX_ROAD, LAST_WEEKS } from '../core/road.js';
import { drillsFor } from '../core/drills.js';
import { niceDay, shiftDay } from '../core/dates.js';
import * as X from '../core/model_text.js';

export function roadUi(ctx, { drillCard, evidence }) {
  const { S, esc, tag, setMsg, render, meName, today } = ctx; const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en'); const sid = (t) => t.replace(/\W+/g, '_');
  const draft = (title) => S.mdRoad?.[title] || null; const setDraft = (title, d) => { S.mdRoad = { ...(S.mdRoad || {}), [title]: d }; };
  const short = (d) => niceDay(d, lang()).replace(/ \d{4}$/, '');   // the year is clear from the event at the end
  const span = (a, b) => { const [x, y] = [short(a), short(b)]; const m = (s) => s.slice(s.indexOf(' ') + 1); return m(x) === m(y) ? `${x.split(' ')[0]}–${y}` : `${x} – ${y}`; };
  const weeks = (n) => T(`${n} ${n === 1 ? 'week' : 'weeks'}`, `${n} minggu`); const active = (title) => roadOf(S.rivals, title);
  const progress = (m, title) => { const r = active(title); if (!r) return null; if (m.road?.rec !== r) m.road = { rec: r, x: roadProgress(m.model, r, today()) }; return m.road.x; };
  const nameOf = (model, k) => X.nameOf(model.factors.find((f) => f.k === k), lang());
  const target = (f, b) => T(`target ${X.levelText(f, b.target, lang())}`, `target ${X.levelText(f, b.target, lang())}`);

  // The whole way at a glance: one stretch per block as long as it lasts, the last two weeks, the chequered line.
  function track(blocks, event, label) {
    const end = event?.start || ''; const lastDay = blocks.at(-1)?.to || today(); const free = end ? Math.max(0, Math.round((Date.parse(end) - Date.parse(lastDay)) / 864e5) - 1) : 0; const rest = Math.min(free, LAST_WEEKS * 7);
    return `<div class="mtrack" role="img" aria-label="${esc(label)}">${blocks.map((b) => `<i class="${b.state === 'done' ? (b.reached ? 'ok' : 'done') : b.state || 'next'}" style="flex-grow:${b.length || b.weeks * 7}${b.state === 'now' ? `;--p:${Math.round((100 * b.day) / b.length)}%` : ''}"></i>`).join('')}${free > rest ? `<i class="free" style="flex-grow:${free - rest}"></i>` : ''}${rest ? `<i class="rest" style="flex-grow:${rest}"></i>` : ''}${end ? '<i class="fin"></i>' : ''}</div>`;
  }
  // What follows the last block until the event.
  function tail(blocks, event) {
    if (!event) return ''; const last = blocks.at(-1)?.to || shiftDay(today(), -1); const sharp = shiftDay(event.start, -LAST_WEEKS * 7); const from = shiftDay(last, 1); const out = [];
    if (from < sharp) out.push([short(from), T('Plan again', 'Susun lagi'), T('By then the model knows more about the team.', 'Saat itu model sudah lebih mengenal tim.')]);
    if (from < event.start) out.push([span(from > sharp ? from : sharp, shiftDay(event.start, -1)), T('Nothing new', 'Tidak ada materi baru'), T('Repeat what works and play full matches as at the event.', 'Ulangi yang sudah jalan dan mainkan match penuh seperti di turnamen.')]);
    out.push([niceDay(event.start, lang()), event.name, '']); return out.map(([d, n, t]) => `<li class="after"><span class="d">${esc(d)}</span><span class="n"><b>${esc(n)}</b>${t ? `<small>${esc(t)}</small>` : ''}</span></li>`).join('');
  }
  function bring(model, blocks) {
    const l = lang(); const x = roadOutlook(model, blocks); const pts = model.engine === 'points'; const top = pts ? Math.max(12, x.then) : 100; const say = (v) => (pts ? X.num(v, l) : `${Math.round(v)}`); if (!(x.then - x.now >= (pts ? 0.15 : 1))) return '';
    return `<div class="h3">${pts ? T('Points per match the model expects', 'Poin per match yang diperkirakan model') : T(`Wins in 100 ${X.unitWord(model.unit, 2, l)} the model expects`, `Kemenangan per 100 ${model.unit} yang diperkirakan model`)}</div>
      <div class="mgr">${[[T('Today', 'Hari ini'), x.now], [T('With every target reached', 'Jika semua target tercapai'), x.then]].map(([n, v]) => `<div><span>${n}</span><span class="mbar" aria-hidden="true"><i style="width:${Math.min(100, Math.round((100 * v) / top))}%"></i></span><b>${say(v)}</b></div>`).join('')}</div>
      <p class="note">${T('Against the partners we play now. An expectation, not a promise: how fast a team improves is not in any data.', 'Melawan partner yang kita hadapi sekarang. Ini perkiraan, bukan janji: seberapa cepat sebuah tim berkembang tidak ada di data mana pun.')}</p>`;
  }

  // ---------------------------------------------------------------- the form: a proposal, or a running plan being changed
  const rowsOf = (title, model, event) => { const d = draft(title); if (d?.blocks) return d.blocks; return proposeRoad(model, { from: today(), event }).blocks.map(({ k, weeks: w }) => ({ k, weeks: w })); };
  function form(title, model, event, old) {
    const l = lang(); const rows = rowsOf(title, model, event); const out = rows.length ? layOut(model, { blocks: rows, from: today(), old }) : { past: [], blocks: [] }; const can = ctx.canWrite(title); const order = [...worthTraining(model), ...model.factors.filter((f) => !worthTraining(model).includes(f))];
    const row = (b, i) => { const f = model.factors.find((x) => x.k === b.k); const now = b.start == null ? T('not measured yet', 'belum terukur') : T(`now ${X.levelText(f, b.start, l)}`, `sekarang ${X.levelText(f, b.start, l)}`);
      return `<li><span class="d">${esc(span(b.from, b.to))}</span>${can ? `<span class="n"><select data-md-road="k|${esc(title)}|${i}" aria-label="${esc(T(`Point of block ${i + 1}`, `Poin blok ${i + 1}`))}">${order.map((x) => `<option value="${x.k}"${x.k === b.k ? ' selected' : ''}>${esc(X.nameOf(x, l))}</option>`).join('')}</select></span><span class="w"><select data-md-road="weeks|${esc(title)}|${i}" aria-label="${esc(T(`Length of block ${i + 1}`, `Lama blok ${i + 1}`))}">${WEEKS.map((w) => `<option value="${w}"${w === b.weeks ? ' selected' : ''}>${weeks(w)}</option>`).join('')}</select></span>`
        : `<span class="n"><b>${esc(X.nameOf(f, l))}</b></span><span class="w">${weeks(b.weeks)}</span>`}<span class="t"><b>${esc(target(f, b))}</b><small>${esc(now)}</small></span>${can ? `<button type="button" class="btn small" data-md-road="del|${esc(title)}|${i}" aria-label="${esc(T(`Remove block ${i + 1}: ${X.nameOf(f, l)}`, `Hapus blok ${i + 1}: ${X.nameOf(f, l)}`))}">${T('Remove', 'Hapus')}</button>` : ''}</li>`; };
    const name = event ? esc(event.name) : ''; const late = event && out.blocks.length && out.blocks.at(-1).to >= event.start;
    return `<div class="panel" id="mdRoad-${sid(title)}"><h2>${old ? T('Change the plan', 'Ubah rencana') : event ? T(`Proposed training road to ${name}`, `Usulan jalur latihan menuju ${name}`) : T('Proposed training road', 'Usulan jalur latihan')}</h2>
      <p>${old ? T('Finished blocks stay as they are. The running block goes on as long as its point stays first in the list.', 'Blok yang selesai tidak berubah. Blok yang sedang berjalan tetap jalan selama poinnya masih di urutan pertama.') : T('The gaps to a champion as blocks of one to four weeks, the most valuable first. Change what does not fit. Once it starts, the hub measures every block from the scrim reports.', 'Jarak ke tim juara dijadikan blok satu sampai empat minggu, yang paling bernilai di depan. Ubah yang tidak cocok. Setelah dimulai, hub mengukur tiap blok dari laporan scrim.')}</p>
      ${out.blocks.length ? `${track(out.blocks, event, T(`${out.blocks.length} blocks`, `${out.blocks.length} blok`))}<ol class="mblk${can ? ' edit' : ''}">${out.blocks.map(row).join('')}${tail(out.blocks, event)}</ol>${late ? `<p class="warn-line">${T('The last block runs into the event. Make one shorter or take one out.', 'Blok terakhir melewati awal turnamen. Pendekkan atau hapus satu blok.')}</p>` : ''}${bring(model, out.blocks)}` : `<p class="empty">${T('No block yet.', 'Belum ada blok.')}</p>`}
      ${can ? `<div class="toolbar"><button type="button" class="btn primary" data-md-road="start|${esc(title)}">${old ? T('Save the plan', 'Simpan rencana') : T('Start this plan', 'Mulai rencana ini')}</button>${rows.length < MAX_ROAD ? `<button type="button" class="btn" data-md-road="add|${esc(title)}">${T('Add a block', 'Tambah blok')}</button>` : ''}${draft(title)?.blocks ? `<button type="button" class="btn" data-md-road="reset|${esc(title)}">${T('Proposal of the model', 'Usulan model')}</button>` : ''}${old ? `<button type="button" class="btn" data-md-road="cancel|${esc(title)}">${T('Cancel', 'Batal')}</button>` : ''}<span class="msg" id="mdR-${sid(title)}" role="status"></span></div>`
      : `<p class="note">${T('The coach of the team starts it.', 'Pelatih tim yang memulainya.')}</p>`}</div>`;
  }

  // ---------------------------------------------------------------- a plan that is running
  const soFar = (model, b) => { const l = lang(); const f = b.f; if (!b.games) return b.state === 'next' ? '' : T(`no ${model.unit} with this point noted`, `belum ada ${model.unit} yang mencatat poin ini`); const lv = b.level;
    const n = f.type === 'avg' ? T(`${X.num(lv.raw, l)} on average in ${lv.n} ${X.unitWord(model.unit, lv.n, l)}`, `rata-rata ${X.num(lv.raw, l)} di ${lv.n} ${model.unit}`) : f.type === 'share' ? T(`${lv.k} of ${lv.n} rounds (${X.pct(lv.raw)})`, `${lv.k} dari ${lv.n} ronde (${X.pct(lv.raw)})`) : T(`${X.num(lv.k, l)} of ${lv.n} ${X.unitWord(model.unit, lv.n, l)} (${X.pct(lv.raw)})`, `${X.num(lv.k, l)} dari ${lv.n} ${model.unit} (${X.pct(lv.raw)})`); return n; };
  function running(title, m, x, rec) {
    const { model } = m; const l = lang(); const can = ctx.canWrite(title); const b = x.now; const ev = rec.event; const left = (n) => (n === 0 ? T('last day', 'hari terakhir') : T(`${n} ${n === 1 ? 'day' : 'days'} left`, `${n} hari lagi`));
    const word = (z) => (z.state === 'done' ? (z.reached ? tag('v-better', T('target reached', 'target tercapai')) : z.now == null ? tag('v-none', T('not measured', 'tidak terukur')) : tag('v-worse', T('not reached', 'belum tercapai'))) : z.state === 'now' ? tag(z.reached ? 'v-better' : 'v-same', z.reached ? T('on target', 'sesuai target') : T('running', 'berjalan')) : '');
    const row = (z) => `<li class="${z.state}"><span class="d">${esc(span(z.from, z.to))}</span><span class="n"><b>${esc(X.nameOf(z.f, l))}</b>${soFar(model, z) ? `<small>${esc(soFar(model, z))}</small>` : ''}</span><span class="t"><b>${esc(target(z.f, z))}</b>${z.start == null ? '' : `<small>${T('started at', 'mulai dari')} ${X.levelText(z.f, z.start, l)}</small>`}</span><span class="s">${word(z)}</span></li>`;
    const head = b ? `${T(`Block ${b.i} of ${x.blocks.length}`, `Blok ${b.i} dari ${x.blocks.length}`)}: ${esc(X.nameOf(b.f, l))}` : x.over ? T('Every block is done', 'Semua blok selesai') : T(`Starts ${esc(niceDay(x.next.from, l))}: ${esc(X.nameOf(x.next.f, l))}`, `Mulai ${esc(niceDay(x.next.from, l))}: ${esc(X.nameOf(x.next.f, l))}`);
    const text = b ? `${T('Target', 'Target')} ${X.levelText(b.f, b.target, l)}${b.start == null ? '' : T(`, started at ${X.levelText(b.f, b.start, l)}`, `, mulai dari ${X.levelText(b.f, b.start, l)}`)}. ${T('In this block so far', 'Di blok ini sejauh ini')}: ${soFar(model, b)}. ${left(b.left)}.`
      : x.over ? T(`${x.reached} of ${x.done} targets reached. Ask the model for the next plan.`, `${x.reached} dari ${x.done} target tercapai. Minta rencana berikutnya dari model.`) : '';
    const drill = b ? drillsFor(title, b.k)[0] : null; const proof = b ? evidence(model, b.f) : ''; const top = model.first.find((f) => f.state !== 'champion'); const other = b && top && top.k !== b.k ? top : null;
    return `<div class="panel" id="mdRoad-${sid(title)}"><h2 class="mh">${head}</h2>${text ? `<p>${esc(text)}</p>` : ''}${track(x.blocks, ev, T(`${x.done} of ${x.blocks.length} blocks done, ${x.reached} targets reached`, `${x.done} dari ${x.blocks.length} blok selesai, ${x.reached} target tercapai`))}
      ${b ? `<div class="mtwo"><div>${drill ? `<div class="h3">${T('How to practise it', 'Cara melatihnya')}</div>${drillCard(model, drill, 0)}` : ''}</div>${proof ? `<div><div class="h3">${T('What it has been worth to us', 'Nilainya bagi kita sejauh ini')}</div>${proof}</div>` : ''}</div>` : ''}
      ${other ? `<p class="note">${esc(T(`The largest gap today is another point: ${X.low(X.nameOf(other, l))}. ${X.gapText(model, other, l)}`, `Jarak terbesar hari ini ada di poin lain: ${X.low(X.nameOf(other, l))}. ${X.gapText(model, other, l)}`))}</p>` : ''}
      <details class="fold"${x.over ? ' open' : ''}><summary><h3>${ev ? T(`The whole plan to ${esc(ev.name)}`, `Seluruh rencana menuju ${esc(ev.name)}`) : T('The whole plan', 'Seluruh rencana')}</h3></summary><ol class="mblk run">${x.blocks.map(row).join('')}${tail(x.blocks, ev)}</ol>
      <p class="note">${T(`Started by ${esc(rec.by)} on ${esc(niceDay(rec.date, l))}. Only ${X.unitWord(model.unit, 2, l)} played inside a block count for it.`, `Dimulai oleh ${esc(rec.by)} pada ${esc(niceDay(rec.date, l))}. Hanya ${model.unit} yang dimainkan di dalam blok yang dihitung.`)}</p></details>
      ${can ? `<div class="toolbar"><button type="button" class="btn${x.over ? ' primary' : ''}" data-md-road="${x.over ? 'end' : 'edit'}|${esc(title)}">${x.over ? T('Plan the next blocks', 'Susun blok berikutnya') : T('Change the plan', 'Ubah rencana')}</button>${x.over ? '' : `<button type="button" class="btn" data-md-road="end|${esc(title)}">${T('End the plan', 'Akhiri rencana')}</button>`}<span class="msg" id="mdR-${sid(title)}" role="status"></span></div>` : ''}</div>`;
  }
  const eventOf = (title) => { const e = ctx.event(title); return e ? { id: e.id, name: e.name, start: e.start } : null; };
  // { top: the running plan, above everything else; below: the proposal, after the gaps it is made from }
  function panels(title, m) {
    const rec = active(title); if (rec && !draft(title)?.edit) { const x = progress(m, title); if (x.blocks.length) return { top: running(title, m, x, rec), below: '', now: !!x.now }; }
    const p = form(title, m.model, eventOf(title), rec && draft(title)?.edit ? rec : null); return rec ? { top: p, below: '' } : { top: '', below: p };
  }
  // One line for the overview, My day and the weekly summary: null without a running plan.
  function line(title, m) {
    const x = progress(m, title); if (!x || !x.blocks.length) return null; const l = lang(); const b = x.now;
    return { small: b ? `${soFar(m.model, b)}, ${target(b.f, b)}` : '', i: b?.i || 0, of: x.blocks.length, k: b?.k || x.next?.k || '', reached: x.reached, done: x.done, over: x.over, text: b ? T(`Block ${b.i} of ${x.blocks.length}: ${X.low(X.nameOf(b.f, l))}, ${b.left} ${b.left === 1 ? 'day' : 'days'} left`, `Blok ${b.i} dari ${x.blocks.length}: ${X.low(X.nameOf(b.f, l))}, ${b.left} hari lagi`) : x.over ? T(`Plan finished: ${x.reached} of ${x.done} targets reached`, `Rencana selesai: ${x.reached} dari ${x.done} target tercapai`) : T(`Plan starts ${niceDay(x.next.from, l)}`, `Rencana mulai ${niceDay(x.next.from, l)}`) };
  }

  // ---------------------------------------------------------------- taps
  const editing = (title) => { const rec = active(title); if (!rec || !draft(title)?.edit) return null; return rec; };
  const show = (title) => setTimeout(() => document.getElementById(`mdRoad-${sid(title)}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 60);
  function onChange(el) {
    const [what, title, i] = el.dataset.mdRoad.split('|'); if (what !== 'k' && what !== 'weeks') return; const model = ctx.modelOf(title); const rows = rowsOf(title, model, eventOf(title)).map((b) => ({ ...b })); const b = rows[Number(i)]; if (!b) return;
    if (what === 'k') b.k = el.value; else b.weeks = Number(el.value); setDraft(title, { ...(draft(title) || {}), blocks: rows }); render();
  }
  async function onClick(b) {
    const [what, title, i] = b.dataset.mdRoad.split('|'); const model = ctx.modelOf(title); const event = eventOf(title); const rows = () => rowsOf(title, model, event).map((x) => ({ ...x })); const msg = `mdR-${sid(title)}`; const d = draft(title) || {};
    if (what === 'del') { const r = rows(); r.splice(Number(i), 1); setDraft(title, { ...d, blocks: r }); render(); return true; }
    if (what === 'add') { const r = rows(); const free = worthTraining(model).find((f) => !r.some((x) => x.k === f.k)) || model.factors.find((f) => f.k !== r.at(-1)?.k) || model.factors[0]; setDraft(title, { ...d, blocks: [...r, { k: free.k, weeks: r.at(-1)?.weeks || 2 }] }); render(); return true; }
    if (what === 'reset') { setDraft(title, d.edit ? { edit: true, blocks: proposeRoad(model, { from: today(), event }).blocks.map(({ k, weeks: w }) => ({ k, weeks: w })) } : null); render(); return true; }
    if (what === 'edit') { const x = roadProgress(model, active(title), today()); setDraft(title, { edit: true, blocks: x.blocks.filter((z) => z.state !== 'done').map((z) => ({ k: z.k, weeks: z.weeks })) }); render(); show(title); return true; }
    if (what === 'cancel') { setDraft(title, null); render(); return true; }
    if (what === 'end') { const rec = active(title); if (!rec) return true; b.disabled = true; try { await ctx.saveNote(endRoad(rec, meName())); setDraft(title, null); render(); show(title); } catch (e) { b.disabled = false; setMsg(msg, e.message, 'err'); } return true; }
    if (what === 'start') {
      b.disabled = true;
      try { const old = editing(title); const rec = roadRecord(model, { blocks: rows(), from: today(), event, by: meName(), old }); await ctx.saveNote(rec); setDraft(title, null); render(); show(title); }
      catch (e) { b.disabled = false; setMsg(msg, e.message, 'err'); } return true;
    }
    return false;
  }
  return { panels, line, onClick, onChange, nameOf };
}
