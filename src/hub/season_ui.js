// V1.64 Tournament → Season calendar: the events the national teams prepare for, in one list that every countdown of
// the hub follows. The Head Coach and admins add, move or cancel an event, write down how one ended, and record which
// of the 13 SEA Games events Indonesia enters and who is in charge. Everybody else reads it. Rules: src/core/
// season_edit.js. Kept in app_config 'season'; text in both languages here.
import { SEA_EVENTS, seasonList, cancelledEvents, announced, nextEvent, daysUntil, eventById, seaEntries, openTitles, SEASON_TITLES, SEVEN_TITLES, FINISH } from '../core/season.js';
import { seasonEvent, withEvent, withoutEvent, withEntries, isBuiltIn, ENTRY } from '../core/season_edit.js';
import { isExtra } from '../core/titles.js';
import { niceDay } from '../core/dates.js';
import { touched } from './touched.js';
import { NATIONS_ID } from '../core/nations.js';

export function seasonUi({ S, esc, tag, banner, setMsg, render, today, meName, canEdit, stored, when, teamTab, saveDoc }) {
  S.sn ||= { edit: null, arm: '' };
  const lang = () => (S.lang === 'id' ? 'id' : 'en'); const T = (en, id) => (S.lang === 'id' ? id : en); const t = (x) => (x ? x[lang()] : '');
  const doc = () => S.season || {}; const editor = () => canEdit() && stored();
  const over = (e) => !!e.end && e.end < today();
  const el = (id) => document.getElementById(id);

  function state(e, next) {
    if (e.cancelled) return tag('c-Blocked', T('Cancelled', 'Dibatalkan'));
    if (over(e)) return tag('v-none', T('Played', 'Selesai'));
    if (e === next) { const n = daysUntil(today(), e.start); return tag('c-High', n > 0 ? T(`${n} day${n === 1 ? '' : 's'} to go`, `${n} hari lagi`) : T('On now', 'Sedang berlangsung')); }
    if (e.reported) return tag('c-Low', T('One source only', 'Baru satu sumber'));
    if (e.month) return tag('v-none', T('Days not published', 'Tanggal belum diumumkan'));
    return '';
  }
  const teams = (e) => (SEVEN_TITLES.every((x) => e.titles.includes(x)) && e.titles.length === SEVEN_TITLES.length ? T('All seven teams', 'Ketujuh tim') : e.titles.length ? e.titles.join(', ') : T('Titles not announced', 'Title belum diumumkan'));
  // Who else takes part: these nations are the opponents the staff can scout for the event.
  const nameOf = (n) => (lang() === 'id' ? NATIONS_ID[n] || n : n).replace(/^(Hong Kong|Macau), China$/, '$1');
  const rivals = (e) => (Array.isArray(e?.nations) ? e.nations : []);
  const opponents = (e) => (rivals(e).length ? `<details class="cal-o"><summary>${T(`${rivals(e).length} possible opponents`, `${rivals(e).length} calon lawan`)}</summary><p class="note">${esc(rivals(e).map(nameOf).join(', '))}.${e.nationsFrom ? ` ${T('Source', 'Sumber')}: ${esc(t(e.nationsFrom))}.` : ''}</p></details>` : '');
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const results = (e) => (over(e) && e.results && Object.keys(e.results).length ? `<div class="chips">${Object.entries(e.results).filter(([, f]) => FINISH[f]).map(([title, f]) => `<span class="tag asis${['gold', 'silver', 'bronze'].includes(f) ? ` medal ${f}` : ' v-none'}">${esc(title)}: ${esc(t(FINISH[f]))}</span>`).join('')}</div>` : '');

  function row(e, next) {
    const open = S.sn.edit === e.id && editor();
    return `<li${e.cancelled || over(e) ? ' class="past"' : ''}><b class="cal-d">${esc(when(e))}</b><div class="cal-m"><div class="cal-n"><b>${esc(e.name)}</b>${state(e, next)}</div>
      <span class="note">${esc(t(e.place))}. ${esc(teams(e))}.</span>${t(e.note) ? `<span class="note">${esc(t(e.note))}</span>` : ''}${results(e)}
      <span class="note">${e.source ? `<a href="${esc(e.source)}" target="_blank" rel="noopener">${esc(host(e.source) || T('Source', 'Sumber'))}</a>` : ''}${e.by ? `${e.source ? '. ' : ''}${T('Changed by', 'Diubah oleh')} ${esc(e.by)}, ${esc(niceDay(String(e.at || '').slice(0, 10), lang()))}` : ''}</span>${e.cancelled ? '' : opponents(e)}</div>
      ${editor() ? `<button type="button" class="btn small" data-sn-edit="${esc(e.id)}" aria-expanded="${open}">${T('Change', 'Ubah')}</button>` : ''}${open ? form(e) : ''}</li>`;
  }

  // One form for a new event and for a change. pre: an announced event that gets its days.
  function form(e, pre = null) {
    const x = e || pre || {}; const done = e && over(e); const box = (id, on, label) => `<label class="check" for="${id}"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> <span>${label}</span></label>`;
    return `<div class="cal-f" id="snForm" data-id="${esc(e?.id || '')}" data-pre="${esc(pre?.id || '')}">
      <div class="form"><label class="field wide" for="snName">${T('Event', 'Event')}<input type="text" id="snName" maxlength="60" value="${esc(x.name || '')}"></label>
        <label class="field" for="snStart">${T('First day', 'Hari pertama')}<input type="date" id="snStart" value="${esc(x.start || '')}"></label>
        <label class="field" for="snEnd">${T('Last day', 'Hari terakhir')}<input type="date" id="snEnd" value="${esc(x.month ? '' : x.end || '')}"></label>
        <label class="field wide" for="snPlace">${T('Place', 'Tempat')}<input type="text" id="snPlace" maxlength="80" value="${esc(x.place ? t(x.place) : '')}"></label></div>
      ${box('snMonth', x.month, T('Only the month is published (pick any day in it)', 'Baru bulannya yang diumumkan (pilih tanggal mana saja di bulan itu)'))}
      ${box('snRep', x.reported, T('Only one news source so far: show it, but do not count down to it', 'Baru satu sumber berita: tampilkan, tapi jangan dihitung mundur'))}
      <fieldset class="objpick cal-t"><legend class="note">${T('Our teams in this event', 'Tim kita di event ini')}</legend>${SEASON_TITLES.map((title, i) => `<label><input type="checkbox" id="snT${i}" data-sn-title value="${esc(title)}" ${(x.titles || []).includes(title) ? 'checked' : ''}> <span>${esc(title)}</span></label>`).join('')}</fieldset>
      ${done && e.titles.length ? `<div class="h3">${T('How it ended', 'Hasil akhirnya')}</div><div class="form">${e.titles.map((title, i) => `<label class="field" for="snR${i}">${esc(title)}<select id="snR${i}" data-sn-result="${esc(title)}"><option value="">${T('not written', 'belum ditulis')}</option>${Object.entries(FINISH).map(([k, f]) => `<option value="${k}" ${e.results?.[title] === k ? 'selected' : ''}>${esc(t(f))}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
      ${rivals(x).length || !x.nations ? `<label class="field" for="snNations">${T('Other nations taking part (optional)', 'Negara lain yang ikut (opsional)')}<textarea id="snNations" rows="2" placeholder="${T('Malaysia, Philippines, Thailand', 'Malaysia, Filipina, Thailand')}">${esc(rivals(x).map(nameOf).join(', '))}</textarea><span class="note">${T('With commas. The staff can then write scouting notes, VODs and opponent cards for them.', 'Pisahkan dengan koma. Setelah itu staf bisa menulis catatan scouting, VOD, dan kartu lawan untuk mereka.')}</span></label>` : ''}
      <label class="field" for="snSource">${T('Link where the days are published', 'Tautan yang memuat tanggalnya')}<input type="url" id="snSource" placeholder="https://" value="${esc(x.source && !pre ? x.source : '')}"></label>
      <label class="field" for="snNote">${T('Note (optional)', 'Catatan (opsional)')}<textarea id="snNote" rows="1" maxlength="240">${esc(x.note ? t(x.note) : '')}</textarea></label>
      <p class="note">${T('Only events of the national teams. Club leagues belong under Pelatnas → Availability.', 'Hanya event tim nasional. Liga klub dicatat di Pelatnas → Ketersediaan.')}</p>
      <div class="toolbar"><button type="button" class="btn primary" data-sn-save="1">${e ? T('Save the change', 'Simpan perubahan') : T('Add the event', 'Tambah event')}</button><button type="button" class="btn ghost" data-sn-close="1">${T('Close', 'Tutup')}</button>
        ${e && !done ? `<button type="button" class="btn" data-sn-cancel="${esc(e.id)}">${e.cancelled ? T('It takes place after all', 'Jadi diadakan lagi') : S.sn.arm === e.id ? T('Sure? Tap again', 'Yakin? Ketuk lagi') : T('Event is cancelled', 'Event dibatalkan')}</button>` : ''}
        ${e?.edited && isBuiltIn(e.id) ? `<button type="button" class="btn ghost" data-sn-undo="${esc(e.id)}">${T('Back to the original days', 'Kembali ke tanggal semula')}</button>` : ''}<span class="msg" id="snMsg" role="status"></span></div></div>`;
  }

  // The 13 SEA Games events: which have a page, which Indonesia enters, who is in charge.
  function entries() {
    const E = seaEntries(); const open = (x) => !isExtra(x.title) || openTitles().includes(x.title);
    const page = (x) => (open(x) ? `<a href="#${esc(teamTab(x.title))}">${esc(x.title)}</a>` : `<span class="note">${E[x.id]?.state === 'skip' ? T('not needed', 'tidak perlu') : T('ready, opens when Indonesia enters', 'siap, terbuka saat Indonesia ikut')}</span>`);
    const decided = SEA_EVENTS.filter((x) => ENTRY[E[x.id]?.state]).length;
    const rows = SEA_EVENTS.map((x) => { const r = E[x.id] || {};
      return `<tr><td><b>${esc(t(x.name))}</b></td><td>${page(x)}</td><td>${editor() ? `<select id="snE-${x.id}" aria-label="${esc(T(`Does Indonesia enter ${t(x.name)}?`, `Apakah Indonesia ikut ${t(x.name)}?`))}"><option value="">${T('not decided', 'belum pasti')}</option>${Object.entries(ENTRY).map(([k, l]) => `<option value="${k}" ${r.state === k ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select>` : ENTRY[r.state] ? tag(r.state === 'enter' ? 'c-High' : 'v-none', t(ENTRY[r.state])) : `<span class="note">${T('not decided', 'belum pasti')}</span>`}</td>
        <td>${editor() ? `<input type="text" id="snO-${x.id}" maxlength="80" list="snPeople" autocomplete="off" aria-label="${esc(T(`Who is in charge of ${t(x.name)}`, `Penanggung jawab ${t(x.name)}`))}" value="${esc(r.owner || '')}">` : esc(r.owner || '') || '<span class="note">—</span>'}</td></tr>`; }).join('');
    const sea = eventById('sea-games-2027');
    return `<div class="panel" data-no-tr id="snSea"><h2>${T('SEA Games 2027: the 13 esports events', 'SEA Games 2027: 13 nomor esports')}</h2>
      <p>${T(`${decided} of ${SEA_EVENTS.length} decided.`, `${decided} dari ${SEA_EVENTS.length} sudah diputuskan.`)}${sea && !sea.cancelled ? ` ${T(`${daysUntil(today(), sea.start)} days left.`, `Tinggal ${daysUntil(today(), sea.start)} hari.`)}` : ''}</p>
      <p class="note">${T('Whether Indonesia enters is a decision of PB ESI: write it down here once it is made. A new team then gets its own pages in the menu: roster, scrim plan, reports, analysis and opponents.', 'Ikut atau tidaknya Indonesia adalah keputusan PB ESI: catat di sini setelah diputuskan. Tim baru lalu mendapat halamannya sendiri di menu: roster, rencana scrim, laporan, analisis, dan lawan.')}</p>
      <div class="tw"><table class="text cal-e${editor() ? '' : ' ro'}"><thead><tr><th>${T('Event', 'Nomor')}</th><th>${T('Page in the hub', 'Halaman di hub')}</th><th>${T('Indonesia', 'Indonesia')}</th><th>${T('In charge', 'Penanggung jawab')}</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${editor() ? `<datalist id="snPeople">${[...new Set([meName(), ...Object.values(E).map((r) => r.owner)].filter(Boolean))].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist><div class="toolbar"><button type="button" class="btn primary" data-sn-entries="1">${T('Save the entries', 'Simpan pilihan nomor')}</button><span class="msg" id="snEMsg" role="status"></span></div>` : ''}
      ${doc().entriesBy ? `<p class="note">${T('Last changed by', 'Terakhir diubah oleh')} ${esc(doc().entriesBy)}, ${esc(niceDay(String(doc().entriesAt || '').slice(0, 10), lang()))}.</p>` : ''}</div>`;
  }

  function page() {
    const all = [...seasonList(), ...cancelledEvents()]; const next = nextEvent(today()); const ahead = all.filter((e) => !over(e) && !e.cancelled); const past = all.filter((e) => over(e) || e.cancelled).reverse(); const soon = announced();
    const pre = S.sn.edit?.startsWith?.('+') ? soon.find((e) => `+${e.id}` === S.sn.edit) || {} : null;
    return `<div class="panel" data-no-tr><div class="lead">${T('Season calendar', 'Kalender musim')}</div>
      <p>${T('The events the national teams prepare for. Every countdown in the hub follows this list.', 'Event yang dipersiapkan tim nasional. Semua hitung mundur di hub mengikuti daftar ini.')}</p>
      ${!stored() && canEdit() ? banner('info', `<div>${T('The calendar can be changed here after the V1.64 database update.', 'Kalender bisa diubah di sini setelah pembaruan database V1.64.')}</div>`) : ''}
      <ol class="cal">${ahead.map((e) => row(e, next)).join('') || `<li><p class="empty">${T('No event ahead. Add the next one.', 'Belum ada event di depan. Tambahkan event berikutnya.')}</p></li>`}</ol>
      ${soon.length ? `<div class="h3">${T('Announced, no dates yet', 'Sudah diumumkan, belum bertanggal')}</div><ol class="cal">${soon.map((e) => `<li><b class="cal-d">${T('No dates', 'Belum bertanggal')}</b><div class="cal-m"><div class="cal-n"><b>${esc(e.name)}</b></div><span class="note">${esc(t(e.place))}. ${esc(teams(e))}. <a href="${esc(e.source)}" target="_blank" rel="noopener">${esc(host(e.source))}</a></span></div>${editor() ? `<button type="button" class="btn small" data-sn-edit="+${esc(e.id)}">${T('Add the dates', 'Isi tanggalnya')}</button>` : ''}${pre?.id === e.id && editor() ? form(null, e) : ''}</li>`).join('')}</ol>` : ''}
      ${editor() ? (pre && !pre.id ? form(null) : `<div class="toolbar"><button type="button" class="btn" data-sn-edit="+">${T('Add an event', 'Tambah event')}</button></div>`) : ''}
      ${past.length ? `<details class="cal-past"><summary>${T(`Played or cancelled (${past.length})`, `Selesai atau dibatalkan (${past.length})`)}</summary><ol class="cal">${past.map((e) => row(e, next)).join('')}</ol></details>` : ''}
      <span class="msg" id="snPMsg" role="status"></span></div>${entries()}`;
  }

  const read = () => { const v = (id) => el(id)?.value ?? ''; const on = (id) => !!el(id)?.checked;
    return { name: v('snName'), start: v('snStart'), end: v('snEnd'), month: on('snMonth'), reported: on('snRep'), place: v('snPlace'), source: v('snSource'), note: v('snNote'), nations: el('snNations') ? v('snNations') : undefined, titles: [...document.querySelectorAll('[data-sn-title]:checked')].map((x) => x.value),
      results: Object.fromEntries([...document.querySelectorAll('[data-sn-result]')].map((x) => [x.dataset.snResult, x.value])) }; };
  const open = (id) => { S.sn.edit = id; S.sn.arm = ''; render(); el('snForm')?.scrollIntoView?.({ block: 'nearest' }); el('snName')?.focus?.({ preventScroll: true }); };

  async function onClick(b) {
    const d = b.dataset;
    if (d.snEdit) { open(S.sn.edit === d.snEdit ? null : d.snEdit); return true; }
    if (d.snClose) { S.sn.edit = null; S.sn.arm = ''; render(); return true; }
    const all = () => [...seasonList(), ...cancelledEvents()]; const base = { by: meName(), lang: lang(), asOf: today(), taken: all().map((e) => e.id) };
    if (d.snSave) {
      const f = el('snForm'); const prev = eventById(f.dataset.id);
      try {
        const rec = seasonEvent(prev, { ...base, ...read(), short: prev?.name === el('snName').value ? prev?.short : '', id: f.dataset.pre || undefined, cancelled: !!prev?.cancelled });
        await saveDoc(withEvent(doc(), rec)); S.sn.edit = null; render(); setMsg('snPMsg', T('Saved. Every countdown follows.', 'Tersimpan. Semua hitung mundur mengikuti.'), 'ok');
      } catch (e) { setMsg('snMsg', e.message, 'err'); }
      return true;
    }
    if (d.snCancel) {
      const e = eventById(d.snCancel); if (!e.cancelled && S.sn.arm !== e.id) { S.sn.arm = e.id; b.textContent = T('Sure? Tap again', 'Yakin? Ketuk lagi'); return true; }
      // The event as it stands on the calendar: a half-typed form is not saved by this button.
      try { await saveDoc(withEvent(doc(), seasonEvent(e, { ...base, ...e, by: meName(), at: '', place: t(e.place), note: t(e.note), nations: undefined, cancelled: !e.cancelled }))); S.sn.edit = null; S.sn.arm = ''; render(); setMsg('snPMsg', T('Saved.', 'Tersimpan.'), 'ok'); } catch (x) { setMsg('snMsg', x.message, 'err'); }
      return true;
    }
    if (d.snUndo) { try { await saveDoc(withoutEvent(doc(), d.snUndo)); S.sn.edit = null; render(); setMsg('snPMsg', T('Saved.', 'Tersimpan.'), 'ok'); } catch (x) { setMsg('snMsg', x.message, 'err'); } return true; }
    if (d.snEntries) {
      // Only what was changed here, on top of what the calendar holds now: a colleague may have filled in another event.
      const now = doc().entries || {}; const rows = Object.fromEntries(SEA_EVENTS.map((x) => { const s = el(`snE-${x.id}`), o = el(`snO-${x.id}`); const r = now[x.id] || {};
        return [x.id, { state: s && touched(s) ? s.value : r.state || '', owner: o && touched(o) ? o.value : r.owner || '' }]; }));
      const had = [...openTitles()];
      try {
        await saveDoc(withEntries(doc(), rows, { by: meName() })); render(); const now = openTitles().filter((x) => !had.includes(x));
        setMsg('snEMsg', now.length ? T(`Saved. New in the menu: ${now.join(', ')}.`, `Tersimpan. Baru di menu: ${now.join(', ')}.`) : T('Saved.', 'Tersimpan.'), 'ok');
      } catch (x) { setMsg('snEMsg', x.message, 'err'); }
      return true;
    }
    return false;
  }
  return { page, onClick };
}
