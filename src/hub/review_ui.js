// V1.64 Tournament → Event review: every team writes down how an event went while people still remember it (roadmap
// check 20). One form per team, started from what the hub already holds (the result, the lines of the scrim reports),
// and a list of the agreed changes until each is marked as done. Rules live in src/core/event_review.js; text in both
// languages here. Until the database has the table, a review is kept on this device and can be copied.
import { catchUp } from '../core/catch_up.js';
import { REVIEW_DAYS, LINES, GOALS, reviewId, reviewRecord, reviewBoard, reviewToDo, tickChange, openChanges, reportLines, reviewText } from '../core/event_review.js';
import { playedEvents, FINISH } from '../core/season.js';
import { niceDay, shiftDay } from '../core/dates.js';
import { coachesOf } from '../core/people.js';
import { MONO } from './icons.js';

const MEDAL = ['gold', 'silver', 'bronze'];
export function reviewUi({ S, another = () => render(), esc, tag, banner, setMsg, render, meName, today, titles, canWrite, stored }) {
  S.reviews ||= []; S.rv ||= { event: null, title: null, edit: false };
  const lang = () => (S.lang === 'id' ? 'id' : 'en'); const T = (en, id) => (S.lang === 'id' ? id : en); const t = (x) => x[lang()];
  const day = (iso) => niceDay(iso, lang());
  const key = (id) => `hub-review:${id}`;
  const local = (id) => { try { return JSON.parse(localStorage.getItem(key(id)) || 'null'); } catch { return null; } };
  const keep = (id, x) => { try { if (x) localStorage.setItem(key(id), JSON.stringify(x)); else localStorage.removeItem(key(id)); } catch { /* private window: the text stays on screen */ } };
  const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const finishTag = (f) => (f ? `<span class="tag${MEDAL.includes(f) ? ` medal ${f}` : ' v-none'}">${esc(t(FINISH[f]))}</span>` : '');
  const state = (r) => (r.state === 'done' ? tag('c-High', T('Written', 'Sudah ditulis')) : r.state === 'draft' || local(reviewId(r.eventId, r.title)) ? tag('c-Low', T('Draft', 'Draf')) : `<span class="note">${T('Not written yet', 'Belum ditulis')}</span>`);

  function subscribe(db) {
    db.collection('event_reviews').onSnapshot((snap) => { S.reviews = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); render(); }, () => {});
  }
  async function save(rec) {
    if (S.db && stored()) await S.db.collection('event_reviews').doc(rec.id).set(rec);
    const i = S.reviews.findIndex((r) => r.id === rec.id); if (i >= 0) S.reviews[i] = rec; else S.reviews.push(rec);
  }

  // The saved review, or what the hub knows, in the shape of the form.
  const five = (xs, empty) => Array.from({ length: LINES }, (_, i) => xs?.[i] || empty);
  const text = (x) => ({ goal: x.goal || '', path: x.path || '', next: x.next || '', worked: five(x.worked, ''), change: five(x.change, { text: '', who: '', by: '' }).map((c) => ({ text: c.text || '', who: c.who || '', by: c.by || '' })) });
  const saved = (r) => text({ ...(r.rec || {}), path: r.rec?.path ?? (r.path ? t(r.path) : '') });
  const said = (v) => (typeof v === 'string' ? (GOALS[v] ? t(GOALS[v]) : v) : [v.text, v.who, v.by].filter(Boolean).join(', '));
  const rowOf = (B, title) => B.rows.find((r) => r.title === title);
  // Typed text is kept with what the form was filled with, so that both can be told apart later.
  function keepTyped(B, title) { const id = reviewId(B.event.id, title); const d = local(id); keep(id, { ...read(B, title), from: d?.from || saved(rowOf(B, title)), at: d ? d.at || '' : rowOf(B, title).rec?.at || '', ...(d?.clash?.length ? { clash: d.clash } : {}) }); }

  // What is on screen: the typed text first (this device), then the saved review, then what the hub knows.
  function values(B, r) {
    const id = reviewId(B.event.id, r.title); const base = saved(r); let d = local(id);
    // A colleague saved this review while it was being written here: their lines join mine.
    if (d && (d.at || '') !== (r.rec?.at || '')) { d.from ||= text({}); const c = catchUp(d.from, text(d), base); d = { ...d, ...c.value, from: base, at: r.rec?.at || '', clash: [...(d.clash || []), ...c.clashes.map((v) => ({ by: r.rec?.by || '', text: said(v) }))] }; keep(id, d); }
    const x = r.rec || {};
    const change = d?.change || x.change || []; const worked = d?.worked || x.worked || [];
    return { goal: d?.goal ?? x.goal ?? '', path: d?.path ?? x.path ?? (r.path ? t(r.path) : ''), next: d?.next ?? x.next ?? '',
      worked: Array.from({ length: LINES }, (_, i) => worked[i] || ''), change: Array.from({ length: LINES }, (_, i) => change[i] || { text: '', who: '', by: '' }), typed: !!d, clash: d?.clash || [] };
  }
  function read(B, title) {
    const id = slug(title); const v = (k) => document.getElementById(`rv-${id}-${k}`)?.value ?? '';
    return { eventId: B.event.id, title, goal: document.querySelector(`#rvForm [data-rv-goal][aria-pressed="true"]`)?.dataset.rvGoal || '', path: v('path'), next: v('next'),
      worked: Array.from({ length: LINES }, (_, i) => v(`w${i}`)), change: Array.from({ length: LINES }, (_, i) => ({ text: v(`c${i}`), who: v(`n${i}`), by: v(`d${i}`) })) };
  }

  function form(B, r) {
    const id = slug(r.title); const v = values(B, r); const R = reportLines(S.reports, r.title, { until: B.event.end });
    const bare = (k, name, value, ph = '') => `<input type="text" id="rv-${id}-${k}" aria-label="${name}" value="${esc(value)}" maxlength="240"${ph ? ` placeholder="${ph}"` : ''}>`;
    const from = (k, xs, head) => (xs.length ? `<div class="h3">${head}</div><ul class="plain rows rv-use">${xs.map((x) => `<li><div class="r-m">${esc(x.text)} <span class="note">${esc(day(x.date))}</span></div><button type="button" class="btn small" data-rv-use="${k}" data-text="${esc(x.text)}">${T('Use', 'Pakai')}</button></li>`).join('')}</ul>` : '');
    const main = `<form class="panel" id="rvForm" data-title="${esc(r.title)}"><h2 class="rv-h">${esc(r.title)} ${finishTag(r.finish)}</h2>
      <label class="field" for="rv-${id}-path">${T('How it ended', 'Akhirnya bagaimana')}<input type="text" id="rv-${id}-path" value="${esc(v.path)}" maxlength="300"></label>
      ${r.path ? `<p class="note">${T('Filled in from public reports. Correct it if it is wrong.', 'Terisi dari berita publik. Perbaiki kalau salah.')}</p>` : ''}
      ${v.clash.length ? banner('info', `<div>${T('Written at the same time by a colleague. Take over what should stay:', 'Ditulis rekan pada saat yang sama. Ambil yang perlu dipakai:')}<ul class="plain">${v.clash.map((c) => `<li>${esc(c.text)}${c.by ? ` <span class="note">${esc(c.by)}</span>` : ''}</li>`).join('')}</ul></div>`) : ''}
      <fieldset class="rv-f"><legend>${T('Against our own target', 'Dibanding target kita sendiri')}</legend><div class="chips">${Object.entries(GOALS).map(([k, g]) => `<button type="button" class="chip${v.goal === k ? ' on' : ''}" data-rv-goal="${k}" aria-pressed="${v.goal === k}">${esc(t(g))}</button>`).join('')}</div></fieldset>
      <fieldset class="rv-f"><legend>${T('What worked', 'Yang berhasil')}</legend>${v.worked.map((x, i) => bare(`w${i}`, T(`What worked, line ${i + 1}`, `Yang berhasil, baris ${i + 1}`), x, i ? '' : T('One thing we do again next time', 'Satu hal yang kita ulangi lain kali'))).join('')}</fieldset>
      <fieldset class="rv-f"><legend>${T('What changes', 'Yang diubah')}</legend>${v.change.map((c, i) => `<div class="rv-c">${bare(`c${i}`, T(`Change ${i + 1}`, `Perubahan ${i + 1}`), c.text, i ? '' : T('One thing we do differently', 'Satu hal yang kita ubah'))}
        <label class="field" for="rv-${id}-n${i}"><span>${T('Who', 'Siapa')}</span><input type="text" id="rv-${id}-n${i}" value="${esc(c.who)}" maxlength="80" list="rvPeople" autocomplete="off"></label><label class="field" for="rv-${id}-d${i}"><span>${T('Until', 'Sampai')}</span><input type="date" id="rv-${id}-d${i}" value="${esc(c.by)}" min="${esc(B.event.end)}"></label></div>`).join('')}</fieldset>
      <datalist id="rvPeople">${[...new Set([...coachesOf(r.title).map((c) => c.name), meName()].filter(Boolean))].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <label class="field" for="rv-${id}-next">${T('What the next team has to know (optional)', 'Yang harus diketahui tim berikutnya (opsional)')}<textarea id="rv-${id}-next" rows="3" maxlength="600">${esc(v.next)}</textarea></label>
      <p class="note">${T('About the work of the team. Nothing about anybody\'s health or private life.', 'Tentang kerja tim. Jangan tulis soal kesehatan atau kehidupan pribadi siapa pun.')}</p>
      <div class="toolbar"><button class="btn primary" type="button" data-rv-save="done">${T('Finish the review', 'Selesaikan evaluasi')}</button><button class="btn" type="button" data-rv-save="draft">${T('Save draft', 'Simpan draf')}</button>${r.rec?.status === 'done' ? `<button class="btn ghost" type="button" data-rv-close="1">${T('Cancel', 'Batal')}</button>` : ''}<span class="msg" id="rvMsg" role="status"></span></div></form>`;
    const side = R.n ? `<div class="panel"><h2>${T('From your scrim reports', 'Dari laporan scrim kalian')}</h2><p class="note">${T(`${R.n} report${R.n === 1 ? '' : 's'} in the two months before the event ended. "Use" puts the line in the review.`, `${R.n} laporan dalam dua bulan sebelum event selesai. "Pakai" memasukkan barisnya ke evaluasi.`)}</p>
      ${from('w', R.worked, T('What worked', 'Yang berhasil'))}${from('c', R.change, T('What you wanted to change', 'Yang ingin kalian ubah'))}${R.worked.length + R.change.length ? '' : `<p class="empty">${T('The reports hold results only.', 'Laporannya hanya berisi hasil.')}</p>`}</div>` : '';
    return side ? `<div class="duo"><div>${main}</div><div>${side}</div></div>` : main;
  }
  function view(B, r) {
    const x = r.rec; const write = canWrite(r.title);
    if (!x || (x.status !== 'done' && !write)) return `<div class="panel"><h2 class="rv-h">${esc(r.title)} ${finishTag(r.finish)}</h2>${r.path ? `<p>${esc(t(r.path))}</p>` : ''}<p class="empty">${T('The team\'s staff have not finished this review yet.', 'Staf tim ini belum menyelesaikan evaluasinya.')}</p></div>`;
    return `<div class="panel"><h2 class="rv-h">${esc(r.title)} ${finishTag(r.finish)}</h2>${x.path ? `<p>${esc(x.path)}</p>` : ''}
      ${x.goal ? `<p>${T('Against our own target', 'Dibanding target kita sendiri')}: <b>${esc(t(GOALS[x.goal]))}</b></p>` : ''}
      <div class="h3">${T('What worked', 'Yang berhasil')}</div><ul class="plain">${x.worked.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      <div class="h3">${T('What changes', 'Yang diubah')}</div><ul class="plain rows wide-tag rv-ch">${x.change.map((c, i) => changeRow({ ...c, i, id: x.id, title: r.title }, write)).join('')}</ul>
      ${x.next ? `<div class="h3">${T('For the next team', 'Untuk tim berikutnya')}</div><p>${esc(x.next)}</p>` : ''}
      <p class="note">${T(`Written by ${esc(x.by)}, ${esc(day(String(x.doneAt || x.at).slice(0, 10)))}.`, `Ditulis oleh ${esc(x.by)}, ${esc(day(String(x.doneAt || x.at).slice(0, 10)))}.`)}</p>
      <div class="toolbar">${write ? `<button class="btn" type="button" data-rv-edit="1">${T('Edit', 'Ubah')}</button>` : ''}<button class="btn" type="button" data-rv-copy="${esc(x.id)}">${T('Copy for WhatsApp', 'Salin untuk WhatsApp')}</button><span class="msg" id="rvMsg" role="status"></span></div></div>`;
  }
  const changeRow = (c, write, withTitle = false) => `<li>${c.doneAt ? tag('c-High', T('Done', 'Selesai')) : c.by < today() ? tag('c-Blocked', T('Late', 'Terlambat')) : tag('', T('Open', 'Berjalan'))}<div class="r-m">${withTitle ? `<b>${esc(c.title)}</b> ` : ''}${esc(c.text)} <span class="note">${esc(c.who)}, ${T('until', 'sampai')} ${esc(day(c.by))}</span></div>${write ? `<button type="button" class="btn small" data-rv-tick="${esc(c.id)}" data-i="${c.i}" data-done="${c.doneAt ? '' : '1'}">${c.doneAt ? T('Open again', 'Buka lagi') : T('Mark as done', 'Tandai selesai')}</button>` : ''}</li>`;

  function board() {
    const ts = titles(); const events = playedEvents(today(), ts); const event = events.find((e) => e.id === S.rv.event) || events[0];
    return event ? { ...reviewBoard(event, S.reviews, ts, today()), events } : null;
  }
  function page() {
    const B = board();
    const head = `<div class="lead">${T('Event review', 'Evaluasi event')}</div><p>${T(`How it ended, what worked, and what changes. Ten minutes per team, within ${REVIEW_DAYS} days, while people still remember.`, `Bagaimana akhirnya, apa yang berhasil, dan apa yang diubah. Sepuluh menit per tim, dalam ${REVIEW_DAYS} hari, selagi semua masih ingat.`)}</p>`;
    if (!B) return `<div class="panel" data-no-tr>${head}<p class="empty">${T('No event has been played yet. After the next one, its review opens here.', 'Belum ada event yang selesai. Setelah event berikutnya, evaluasinya dibuka di sini.')}</p></div>`;
    const mine = B.rows.filter((r) => canWrite(r.title)); const pick = B.rows.find((r) => r.title === S.rv.title) || mine.find((r) => r.state !== 'done') || mine[0] || B.rows[0];
    const when = B.done === B.total ? T('Complete.', 'Lengkap.') : B.left > 1 ? T(`Due ${day(B.due)}, ${B.left} days left.`, `Batas ${day(B.due)}, ${B.left} hari lagi.`) : B.left === 1 ? T(`Due ${day(B.due)}, tomorrow.`, `Batas ${day(B.due)}, besok.`) : B.left === 0 ? T('Due today.', 'Batasnya hari ini.') : T(`It was due on ${day(B.due)}.`, `Batasnya ${day(B.due)}.`);
    const editing = canWrite(pick.title) && (pick.state !== 'done' || S.rv.edit);
    // The review on screen already lists its own changes.
    const open = openChanges(S.reviews, titles(), today()).filter((c) => editing || c.id !== pick.rec?.id);
    return `<div class="panel" data-no-tr>${head}
        ${B.events.length > 1 ? `<label class="field" for="rvEvent">Event<select id="rvEvent">${B.events.map((e) => `<option value="${esc(e.id)}" ${e === B.event ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>` : ''}
        ${B.total === 1 ? `<p><b>${esc(B.event.name)}</b>. ${when}</p>` : `<div class="rm-sum"><b>${B.done}</b><span>${T(`of ${B.total} teams written`, `dari ${B.total} tim sudah ditulis`)}</span><span class="note">${esc(B.event.name)}. ${when}</span></div>
        <div class="rv-teams" role="group" aria-label="${T('Teams', 'Tim')}">${B.rows.map((r) => `<button type="button" data-rv-title="${esc(r.title)}" aria-pressed="${r === pick}"><span class="crest" data-mono="${MONO[r.title] || ''}" aria-hidden="true"></span><span class="rv-n"><b>${esc(r.title)}</b>${finishTag(r.finish)}</span>${state({ ...r, eventId: B.event.id })}</button>`).join('')}</div>`}
        ${stored() ? '' : banner('info', `<div>${T('Reviews are saved in the hub after the V1.64 database update. Until then yours stays on this device: copy it for the staff group when it is finished.', 'Evaluasi tersimpan di hub setelah pembaruan database V1.64. Sampai saat itu, evaluasimu tersimpan di perangkat ini: salin untuk grup staf kalau sudah selesai.')}</div>`)}</div>
      <div class="rv-body" data-no-tr>${editing ? form(B, pick) : view(B, pick)}
      ${open.length ? `<div class="panel"><h2>${T(`Changes still open${editing ? '' : ', other reviews'}`, `Perubahan yang belum selesai${editing ? '' : ', evaluasi lain'}`)}</h2><ul class="plain rows wide-tag rv-ch">${open.map((c) => changeRow(c, canWrite(c.title), true)).join('')}</ul></div>` : ''}</div>`;
  }

  // Every keystroke stays on this device until the review is saved.
  function onInput(el) {
    const f = el.closest?.('#rvForm'); if (!f) return false; const B = board(); if (!B) return true;
    S.rv.title = f.dataset.title; S.rv.edit = true; keepTyped(B, f.dataset.title); return true;
  }
  async function onClick(b) {
    const d = b.dataset;
    if (d.rvTitle) { S.rv.title = d.rvTitle; S.rv.edit = false; S.rv.edit = false; render(); return true; }
    if (d.rvEdit) { S.rv.edit = true; render(); return true; }
    if (d.rvGoal) { const on = b.getAttribute('aria-pressed') !== 'true'; for (const x of document.querySelectorAll('#rvForm [data-rv-goal]')) { const me = on && x === b; x.classList.toggle('on', me); x.setAttribute('aria-pressed', String(me)); } onInput(b); return true; }
    if (d.rvUse) { const f = document.getElementById('rvForm'); const id = slug(f.dataset.title); const boxes = Array.from({ length: LINES }, (_, i) => document.getElementById(`rv-${id}-${d.rvUse}${i}`)); const text = d.text.slice(0, 240);
      const free = boxes.find((x) => x.value === text) || boxes.find((x) => !x.value.trim()); if (!free) { setMsg('rvMsg', T(`Only ${LINES} lines: empty one first.`, `Hanya ${LINES} baris: kosongkan satu dulu.`), 'err'); return true; }
      free.value = text; onInput(free); b.textContent = T('Added', 'Masuk'); return true; }
    if (d.rvClose) { const B = board(); keep(reviewId(B.event.id, document.getElementById('rvForm').dataset.title), null); S.rv.edit = false; render(); return true; }
    if (d.rvSave) {
      const B = board(); const title = document.getElementById('rvForm').dataset.title; const id = reviewId(B.event.id, title);
      try {
        // Saved by somebody else at this very moment: show both before anything is written.
        const d0 = local(id); if (d0 && (d0.at || '') !== (rowOf(B, title).rec?.at || '')) { keepTyped(B, title); render(); setMsg('rvMsg', T('A colleague has just saved this review too. Look at both, then save again.', 'Rekan baru saja menyimpan evaluasi ini juga. Lihat keduanya, lalu simpan lagi.'), 'err'); return true; }
        const rec = reviewRecord(S.reviews.find((r) => r.id === id) || null, { ...read(B, title), by: meName(), done: d.rvSave === 'done' });
        await save(rec); if (stored()) keep(id, null); S.rv.title = title; S.rv.edit = false; render();
        setMsg('rvMsg', !stored() ? T('Saved on this device.', 'Tersimpan di perangkat ini.') : rec.status === 'done' ? T('Review saved.', 'Evaluasi tersimpan.') : T('Draft saved.', 'Draf tersimpan.'), 'ok');
      } catch (e) { setMsg('rvMsg', e.message, 'err'); }
      return true;
    }
    if (d.rvTick) {
      const rec = S.reviews.find((r) => r.id === d.rvTick);
      try { await save(tickChange(rec, +d.i, { by: meName(), done: !!d.done })); render(); } catch (e) { setMsg('rvMsg', e.message, 'err'); }
      return true;
    }
    if (d.rvCopy) { const rec = S.reviews.find((r) => r.id === d.rvCopy); try { await navigator.clipboard.writeText(reviewText(rec, lang())); setMsg('rvMsg', T('Copied: paste it in the staff group.', 'Tersalin: tempel di grup staf.'), 'ok'); } catch { setMsg('rvMsg', T('Copy did not work on this device.', 'Tidak bisa menyalin di perangkat ini.'), 'err'); } return true; }
    return false;
  }
  const onChange = (el) => { if (el.id !== 'rvEvent') return false; S.rv.event = el.value; S.rv.title = null; S.rv.edit = false; another(/^rv-/); return true; };

  // The line under the last event on the season card, and what My day asks for.
  function line(ts) {
    const B = reviewToDo(S.reviews, ts, today()); if (!B) return '';
    return `<a href="#tour-review">${B.done === B.total ? T('Review complete', 'Evaluasi lengkap') : T(`Review: ${B.done} of ${B.total} team${B.total === 1 ? '' : 's'}, due ${day(B.due)}`, `Evaluasi: ${B.done} dari ${B.total} tim, batas ${day(B.due)}`)}</a>`;
  }
  function todo(ts) {
    const B = reviewToDo(S.reviews, ts, today()); const missing = B ? B.rows.filter((r) => r.state !== 'done').map((r) => r.title) : [];
    return { event: B?.event || null, missing, late: !!B?.late, soon: !!B && B.left <= 3, open: openChanges(S.reviews, ts, today()).filter((c) => c.by <= shiftDay(today(), 0)) };
  }
  return { page, subscribe, onInput, onClick, onChange, line, todo };
}
