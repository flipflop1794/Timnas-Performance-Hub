// V1.64 Home → Weekly summary: one A4 page for leadership. The Head Coach writes on the left what the page on the right
// shows at once; the figures come from the week's records. Published pages keep the figures they were published with.
// Printing gives exactly that page (index.html, @media print). Rules in src/core/week_summary.js; both languages here.
import { catchUp } from '../core/catch_up.js';
import { same } from '../core/merge3.js';
import { LIMIT, TIGHT, attentionIdeas, briefOf, currentWeek, nextIdeas, resultText, summaryDue, summaryRecord, summaryText, weekFigures, weekList } from '../core/week_summary.js';
import { summaryMaterial, briefFromAi } from '../core/coach_ai.js';
import { daysUntil, nextEvent } from '../core/season.js';
import { PQ_TARGET } from '../core/targets.js';
import { niceDay, niceRange, shiftDay, localDay } from '../core/dates.js';
import { SEVEN } from '../core/titles.js';
import { MONO } from './icons.js';

const EMPTY = () => ({ headline: '', lines: {}, attention: ['', '', ''], nextWeek: ['', '', ''], flags: {}, ai: false });
const three = (xs) => Array.from({ length: LIMIT.items }, (_, i) => xs?.[i]?.text || '');

export function summaryUi({ S, another, esc, tag, banner, setMsg, render, sid, today, titles, canWrite, meName, ai, state, details, focus: focusOf = async () => '' }) {
  S.wsWeek ||= null; S.wsDraft ||= {}; S.wsEdit ||= null;
  const T = (en, id) => (S.lang === 'id' ? id : en); const day = (iso) => niceDay(iso, S.lang);
  const week = () => S.wsWeek || currentWeek(today()); const range = (w) => niceRange(shiftDay(w, -6), w, S.lang);
  const KEY = (w) => `hub-week:${w}`;
  const fromRecord = (r) => (r ? { ...EMPTY(), headline: r.headline?.text || '', lines: Object.fromEntries((r.titles || []).map((x) => [x.title, x.text])), attention: three(r.attention), nextWeek: three(r.nextWeek) } : EMPTY());
  const words = (d) => ({ headline: d.headline, lines: { ...d.lines }, attention: [...d.attention], nextWeek: [...d.nextWeek] });
  const start = (w) => { const d = fromRecord(briefOf(S.briefs, w)); d.from = words(d); return d; };
  // What is being written stays on this device until it is published.
  function draft(w) {
    if (!S.wsDraft[w]) { let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY(w)) || 'null'); } catch { /* no storage in this browser */ } S.wsDraft[w] = kept ? { ...EMPTY(), from: words(EMPTY()), ...kept } : start(w); }
    // Somebody published or changed this week while it was being written here: their lines join mine.
    const d = S.wsDraft[w]; const now = words(fromRecord(briefOf(S.briefs, w))); d.from ||= now;
    if (!same(d.from, now)) { const c = catchUp(d.from, words(d), now); const by = briefOf(S.briefs, w)?.publishedBy || ''; Object.assign(d, c.value, { from: now, clash: [...(d.clash || []), ...c.clashes.map((text) => ({ by, text }))] }); }
    return d;
  }
  const keep = (w) => { try { localStorage.setItem(KEY(w), JSON.stringify(S.wsDraft[w])); } catch { /* no storage in this browser */ } };
  const forget = (w) => { delete S.wsDraft[w]; try { localStorage.removeItem(KEY(w)); } catch { /* no storage in this browser */ } };
  const figures = (w) => weekFigures(state(), w, today());

  // ---------- the page itself ----------
  const tight = (d) => Object.values(d.lines).filter((x) => x?.trim()).length > TIGHT;
  const LETTER = { w: ['W', 'M'], d: ['D', 'S'], l: ['L', 'K'] };
  const last = (f) => `<span class="last5" role="img" aria-label="${esc(T('Last sessions, newest on the right', 'Sesi terakhir, terbaru di kanan'))}">${f.last.map((k) => (LETTER[k] ? `<i class="${k}">${T(...LETTER[k])}</i>` : `<i class="p">${esc(k ?? '–')}</i>`)).join('')}</span>`;
  function sheet(w, d, figs, rec) {
    const now = rec ? localDay(new Date(rec.publishedAt)) : today(); const after = shiftDay(w, 1);
    // The countdown runs from the day the page went out (a draft: today), not from the week's Sunday.
    const e = nextEvent(now > after ? now : after); const n = e ? daysUntil(now, e.start) : 0; const old = !figs.length;
    const event = e ? `<span>${esc(e.name)}</span><b>${n > 0 ? T(`${n} ${n === 1 ? 'day' : 'days'} to go`, `${n} hari lagi`) : T('On now', 'Sedang berlangsung')}</b>` : '';
    const row = (f) => { const line = d.lines[f.title] || '';
      return `<tbody><tr><td class="sh-n"><span class="crest" data-mono="${MONO[f.title] || ''}" aria-hidden="true"></span><b>${esc(f.title)}</b></td>
        <td class="sh-r">${f.sessions ? `<b>${esc(resultText(f, S.lang))}</b><span>${f.sessions} ${T(f.sessions === 1 ? 'session' : 'sessions', 'sesi')}</span>` : `<span>${T('No session reported', 'Belum ada sesi')}</span>`}</td><td class="sh-5">${last(f)}</td>
        <td class="sh-q">${f.q == null ? '<span>–</span>' : `<span class="sh-qn"><b>${f.q}</b>${f.change ? `<span>${f.change > 0 ? '▲' : '▼'} ${Math.abs(f.change)}</span>` : ''}</span><span class="meter"><i style="width:${Math.max(0, Math.min(100, f.q))}%"></i><u style="left:${PQ_TARGET}%"></u></span>`}</td>
        <td class="sh-x">${f.next ? `<b>${esc(day(f.next.date))}</b><span>vs ${esc(f.next.opponent)}</span>` : '<span>–</span>'}</td></tr>
        <tr class="sh-l"${line ? '' : ' hidden'}><td colspan="5" data-ws-out="l-${esc(sid(f.title))}">${esc(line)}</td></tr></tbody>`; };
    const list = (k, xs, head) => `<section${xs.some(Boolean) ? '' : ' hidden'} data-ws-box="${k}"><h3>${head}</h3><ul>${xs.map((t, i) => `<li data-ws-out="${k}${i}"${t ? '' : ' hidden'}>${esc(t)}</li>`).join('')}</ul></section>`;
    return `<article class="sheet${tight(d) ? ' tight' : ''}${figs.length > SEVEN.length ? ' many' : ''}" aria-label="${esc(T(`Weekly summary, ${range(w)}`, `Ringkasan mingguan, ${range(w)}`))}">
      <header class="sh-top"><div><div class="sh-h">${T('Weekly summary', 'Ringkasan mingguan')}</div><span>${T('Indonesia esports national teams', 'Tim nasional esports Indonesia')}, ${esc(range(w))}</span></div><div class="sh-e">${event}</div></header>
      <div class="sh-in"><p class="sh-say${d.headline ? '' : ' none'}" data-ws-out="h">${esc(d.headline || T('No sentence about this week yet.', 'Belum ada kalimat tentang minggu ini.'))}</p>
      ${old ? d.lines && Object.entries(d.lines).map(([t, x]) => `<p><b>${esc(t)}:</b> ${esc(x)}</p>`).join('') : `<table class="sh-t"><thead><tr><th>${T('Team', 'Tim')}</th><th>${T('This week', 'Minggu ini')}</th><th>${T('Last five', 'Lima terakhir')}</th><th>${T('Practice quality', 'Kualitas latihan')}</th><th>${T('Next match', 'Laga berikutnya')}</th></tr></thead>${figs.map(row).join('')}</table>`}
      <div class="sh-two">${list('a', d.attention, T('Needs attention', 'Perlu perhatian'))}${list('n', d.nextWeek, T('Next week', 'Minggu depan'))}</div></div>
      <footer class="sh-f"><b>${rec ? T(`Published by ${esc(rec.publishedBy)}, ${esc(day(localDay(new Date(rec.publishedAt))))}.`, `Diterbitkan ${esc(rec.publishedBy)}, ${esc(day(localDay(new Date(rec.publishedAt))))}.`) : T('Draft, not published yet.', 'Draf, belum diterbitkan.')}</b>
        ${T('Practice quality, 0 to 100, says how rigorously a team practises: sessions held, reports, follow-ups. It does not judge results or talent.', 'Kualitas latihan, 0 sampai 100, menunjukkan seberapa disiplin tim berlatih: sesi yang berjalan, laporan, tindak lanjut. Bukan penilaian hasil atau bakat.')}</footer></article>`;
  }

  // ---------- writing it ----------
  function form(w, d, figs) {
    const flag = (k) => (d.flags[k]?.length ? `<span class="note">${tag('c-Blocked', T(`Not in the figures: ${d.flags[k].join(', ')}`, `Tidak ada di data: ${d.flags[k].join(', ')}`))}</span>` : '');
    const box = (k, v, max, label, more = '') => `<label class="field" for="ws-${k}">${label || ''}<textarea id="ws-${k}" data-ws-in="${k}" rows="${v.length > 34 ? 2 : 1}" maxlength="${max}"${more}>${esc(v)}</textarea>${flag(k)}</label>`;
    const said = new Set([...d.attention, ...d.nextWeek]); const ideas = (k, xs) => { const left = xs.map((x) => T(x.en, x.id)).filter((t) => !said.has(t)); return left.length ? `<div class="ws-i">${left.map((t) => `<button type="button" class="chip" data-ws-use="${k}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''; };
    const st = state();
    return `<div class="panel ws-form"><div class="ph"><h2>${T('Write the page', 'Tulis halamannya')}</h2>${ai() ? `<button class="btn small" type="button" data-ws-ai="1">${T('First version with AI', 'Versi awal dengan AI')}</button>` : ''}</div>
      ${d.clash?.length ? banner('info', `<div>${T('Written at the same time by a colleague. Take over what should stay:', 'Ditulis rekan pada saat yang sama. Ambil yang perlu dipakai:')}<ul class="plain">${d.clash.map((c) => `<li>${esc(c.text)}${c.by ? ` <span class="note">${esc(c.by)}</span>` : ''}</li>`).join('')}</ul></div>`) : ''}
      <label class="field" for="ws-h">${T('The week in one sentence', 'Minggu ini dalam satu kalimat')}<textarea id="ws-h" data-ws-in="h" rows="2" maxlength="${LIMIT.headline}">${esc(d.headline)}</textarea>${flag('h')}</label>
      <fieldset><legend>${T('Needs attention, at most three', 'Perlu perhatian, maksimal tiga')}</legend>${d.attention.map((v, i) => box(`a${i}`, v, LIMIT.item, '', ` aria-label="${esc(T(`Needs attention ${i + 1}`, `Perlu perhatian ${i + 1}`))}"`)).join('')}${ideas('a', attentionIdeas(st, figs, today()))}</fieldset>
      <fieldset><legend>${T('Next week, at most three', 'Minggu depan, maksimal tiga')}</legend>${d.nextWeek.map((v, i) => box(`n${i}`, v, LIMIT.item, '', ` aria-label="${esc(T(`Next week ${i + 1}`, `Minggu depan ${i + 1}`))}"`)).join('')}${ideas('n', nextIdeas(st, w, today()))}</fieldset>
      <details class="fold"${Object.values(d.lines).some(Boolean) ? ' open' : ''}><summary>${T('A few words per team (optional)', 'Beberapa kata per tim (opsional)')}</summary>${figs.map((f) => box(`l-${sid(f.title)}`, d.lines[f.title] || '', LIMIT.line, esc(f.title))).join('')}</details>
      <div class="toolbar"><button class="btn primary" type="button" data-ws-publish="1">${T('Publish', 'Terbitkan')}</button>${briefOf(S.briefs, w) ? `<button class="btn" type="button" data-ws-stop="1">${T('Cancel', 'Batal')}</button>` : ''}<span class="msg" id="wsMsg" role="status"></span></div>
      <p class="note">${T('Leadership sees it on the Main dashboard once it is published. Until then it stays on this device.', 'Pimpinan melihatnya di Dasbor utama setelah diterbitkan. Sebelum itu tersimpan di perangkat ini.')}</p></div>`;
  }
  function page() {
    const w = week(); const rec = briefOf(S.briefs, w); const write = canWrite() && (!rec || S.wsEdit === w); const d = write ? draft(w) : fromRecord(rec); const figs = !write && rec ? rec.figures || [] : figures(w);
    const pick = `<label class="field" for="wsWeek">${T('Week', 'Minggu')}<select id="wsWeek" data-ws-week="1">${[...new Set([...weekList(today()), w])].sort().reverse().map((x) => `<option value="${x}"${x === w ? ' selected' : ''}>${esc(range(x))}${briefOf(S.briefs, x) ? ` ✓` : ''}</option>`).join('')}</select></label>`;
    return `<style media="print">@page{size:A4 portrait;margin:0}</style>
    <div class="panel" data-no-tr><div class="lead">${T('Weekly summary', 'Ringkasan mingguan')}</div>
      <p>${T('One page a week for leadership: what the week was, team by team, and what comes next.', 'Satu halaman seminggu untuk pimpinan: bagaimana minggu ini, per tim, dan apa yang berikutnya.')}</p>
      <div class="toolbar ends">${pick}<button class="btn${write ? '' : ' primary'}" type="button" data-ws-print="1">${T('Print or save as PDF', 'Cetak atau simpan PDF')}</button><button class="btn" type="button" data-ws-copy="1">${T('Copy as a message', 'Salin sebagai pesan')}</button>${rec && canWrite() && !write ? `<button class="btn" type="button" data-ws-edit="1">${T('Change it', 'Ubah')}</button>` : ''}<span class="msg" id="wsTopMsg" role="status"></span></div>
      ${!rec && !write ? banner('info', `<div>${T('The Head Coach has not published this week yet. The figures below come from the records.', 'Pelatih Kepala belum menerbitkan minggu ini. Angka di bawah berasal dari catatan yang ada.')}</div>`) : ''}</div>
    <div class="ws${write ? ' two' : ''}" data-no-tr>${write ? form(w, d, figs) : ''}${sheet(w, d, figs, write ? null : rec)}</div>
    ${details ? details(w < today() ? w : today()) : ''}`;
  }
  // The Main dashboard shows the sentence and leads to the page.
  function card() {
    const newest = [...(S.briefs || [])].filter((b) => b.status === 'published').sort((a, b) => b.weekEnding.localeCompare(a.weekEnding))[0]; const due = canWrite() ? summaryDue(S.briefs, S.reports, today()) : null;
    if (!newest && !canWrite()) return '';
    return `<div class="panel ws-card" id="briefPanel" data-no-tr><div class="ph"><h2>${T('Weekly summary', 'Ringkasan mingguan')}</h2>${newest ? `<span class="note">${esc(niceRange(shiftDay(newest.weekEnding, -6), newest.weekEnding, S.lang))}</span>` : ''}</div>
      ${newest ? `<p class="ws-say">${esc(newest.headline?.text)}</p>${newest.attention?.length ? `<ul class="plain">${newest.attention.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>` : ''}<p class="note">${T('Published by', 'Diterbitkan')} ${esc(newest.publishedBy)}, ${esc(day(localDay(new Date(newest.publishedAt))))}</p>` : `<p class="empty">${T('Nothing published yet.', 'Belum ada yang diterbitkan.')}</p>`}
      <div class="toolbar"><a class="btn small${due ? ' primary' : ''}" href="#brief">${due ? T(`Write ${esc(range(due.week))}`, `Tulis ${esc(range(due.week))}`) : T('Open the page', 'Buka halamannya')}</a></div></div>`;
  }

  // ---------- typing, tapping ----------
  const field = (d, k) => (k === 'h' ? { get: () => d.headline, set: (v) => { d.headline = v; } } : /^[an]\d$/.test(k) ? { get: () => d[k[0] === 'a' ? 'attention' : 'nextWeek'][+k[1]], set: (v) => { d[k[0] === 'a' ? 'attention' : 'nextWeek'][+k[1]] = v; } }
    : { get: () => d.lines[titles().find((t) => `l-${sid(t)}` === k)], set: (v) => { d.lines[titles().find((t) => `l-${sid(t)}` === k)] = v; } });
  // Each key press shows on the page beside it, without drawing everything again.
  function onInput(t) {
    const k = t?.dataset?.wsIn; if (!k) return false; const w = week(); const d = draft(w); S.wsEdit = w; const v = t.value.replace(/\n/g, ' '); if (field(d, k).get() === v) return true;
    field(d, k).set(v); if (d.flags[k]) { delete d.flags[k]; t.closest('.field')?.querySelector('.note')?.remove(); } keep(w);
    const out = document.querySelector(`[data-ws-out="${k}"]`); if (!out) return true; const s = v.trim();
    if (k === 'h') { out.textContent = s || T('No sentence about this week yet.', 'Belum ada kalimat tentang minggu ini.'); out.classList.toggle('none', !s); } else { out.textContent = s; (out.closest('.sh-l') || out).hidden = !s; out.closest('.sheet').classList.toggle('tight', tight(d)); const box = out.closest('[data-ws-box]'); if (box) box.hidden = ![...box.querySelectorAll('li')].some((x) => !x.hidden); }
    return true;
  }
  function onChange(t) { if (!t?.dataset?.wsWeek) return false; S.wsWeek = t.value; S.wsEdit = null; another(/^ws-/); return true; }
  async function onClick(t) {
    const b = t.dataset; const w = week();
    if (b.wsPrint) { window.print?.(); return true; }
    if (b.wsEdit) { S.wsEdit = w; render(); document.getElementById('ws-h')?.focus(); return true; }
    if (b.wsStop) { forget(w); S.wsEdit = null; render(); return true; }
    if (b.wsUse) {
      const d = draft(w); const xs = d[b.wsUse === 'a' ? 'attention' : 'nextWeek']; const i = xs.findIndex((x) => !x.trim());
      if (i < 0) { setMsg('wsMsg', T('Three is the maximum: clear one first.', 'Maksimal tiga: kosongkan satu dulu.'), 'err'); return true; }
      xs[i] = b.v; keep(w); render(); return true;
    }
    if (b.wsCopy) {
      const rec = briefOf(S.briefs, w); const mine = S.wsEdit === w || !rec; const d = mine ? draft(w) : null; const pack = (xs) => xs.filter((x) => x.trim()).map((text) => ({ text }));
      const r = mine ? { headline: { text: d.headline }, titles: Object.entries(d.lines).filter(([, x]) => x).map(([title, text]) => ({ title, text })), attention: pack(d.attention), nextWeek: pack(d.nextWeek) } : rec;
      if (!r.headline?.text) { setMsg('wsTopMsg', T('Write one sentence about the week first.', 'Tulis dulu satu kalimat tentang minggu ini.'), 'err'); return true; }
      try { await navigator.clipboard.writeText(summaryText(r, mine ? figures(w) : rec.figures || [], { lang: S.lang, weekEnding: w, asOf: today() })); setMsg('wsTopMsg', T('Copied.', 'Tersalin.'), 'ok'); } catch { setMsg('wsTopMsg', T('Copy did not work on this device.', 'Salin tidak berhasil di perangkat ini.'), 'err'); }
      return true;
    }
    if (b.wsAi) {
      setMsg('wsMsg', T('Writing… (10 to 20 seconds)', 'Menulis… (10 sampai 20 detik)'));
      try {
        const asOf = w < today() ? w : today(); const st = state(); const focus = Object.fromEntries(await Promise.all(st.titles.map(async (t) => [t, await focusOf(t)])));
        const material = summaryMaterial({ ...st, wecMatches: st.matches, tags: S.wtags, focus }, asOf, nextEvent(asOf)); const out = await ai().call({ action: 'summary', title: '', material });
        const r = briefFromAi(out.raw, material, meName()); const before = draft(w); const d = { ...EMPTY(), ai: true, from: before.from, clash: before.clash }; const put = (k, x) => { if (!x?.text) return; field(d, k).set(x.text); if (!x.ok) d.flags[k] = x.bad; };
        put('h', r.headline); r.titles.forEach((x) => put(`l-${sid(x.title)}`, x)); r.attention.forEach((x, i) => put(`a${i}`, x)); r.nextWeek.forEach((x, i) => put(`n${i}`, x)); S.wsDraft[w] = d; keep(w); render();
        setMsg('wsMsg', T('Read it, change what is not right, then publish.', 'Baca, ubah yang tidak tepat, lalu terbitkan.'), 'ok');
      } catch (e) { setMsg('wsMsg', e.message, 'err'); }
      return true;
    }
    if (b.wsPublish) {
      const seen = (S.wsDraft[w]?.clash || []).length; const d = draft(w);
      if ((d.clash || []).length > seen) { keep(w); render(); setMsg('wsMsg', T('A colleague has just published this week too. Look at both, then publish again.', 'Rekan baru saja menerbitkan minggu ini juga. Lihat keduanya, lalu terbitkan lagi.'), 'err'); return true; }
      if (Object.keys(d.flags).length) { setMsg('wsMsg', T('Check the marked lines first: they hold a number that is not in the figures.', 'Periksa dulu baris yang ditandai: ada angka yang tidak ada di data.'), 'err'); return true; }
      try {
        const rec = summaryRecord(briefOf(S.briefs, w), { weekEnding: w, headline: d.headline, lines: d.lines, attention: d.attention, nextWeek: d.nextWeek, figures: figures(w), by: meName(), ai: d.ai });
        if (S.db) await S.db.collection('leadership_briefs').doc(sid(rec.id)).set(rec);
        S.briefs = [...(S.briefs || []).filter((x) => x.id !== rec.id), rec]; forget(w); S.wsEdit = null; render(); setMsg('wsTopMsg', T('Published. Leadership sees it on the Main dashboard.', 'Terbit. Pimpinan melihatnya di Dasbor utama.'), 'ok');
      } catch (e) { setMsg('wsMsg', e.message, 'err'); }
      return true;
    }
    return false;
  }
  return { page, card, onInput, onChange, onClick, due: () => (canWrite() ? summaryDue(S.briefs, S.reports, today()) : null) };
}
