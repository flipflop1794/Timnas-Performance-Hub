// V1.64 the line under every squad: who said this roster is right, and when. One tap confirms it; a change is written
// down name by name, and applied by whoever may edit rosters (Head Coach, admin, Coach Donny). Rules in
// src/core/roster_check.js; text in both languages here.
import { ROSTER_DAYS, cleanNames, mergeNames, rosterCheck, rosterState, rostersToConfirm } from '../core/roster_check.js';
import { niceDay } from '../core/dates.js';
import { nameLabel } from '../core/people.js';
import { isExtra } from '../core/titles.js';

export function rosterUi({ S, esc, tag, setMsg, render, meName, today, canWrite, canApply }) {
  S.rosterChecks ||= []; S.rosterEdit ||= null;
  const T = (en, id) => (S.lang === 'id' ? id : en); const day = (iso) => niceDay(iso, S.lang);
  const recOf = (title) => S.rosterChecks.find((r) => r.title === title) || null;
  const who = (title, names) => names.map((n) => esc(nameLabel(title, n))).join(', ');

  function subscribe(db) {
    db.collection('roster_checks').onSnapshot((snap) => { S.rosterChecks = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); render(); }, () => {});
  }
  async function store(rec) {
    if (S.db) await S.db.collection('roster_checks').doc(rec.id).set(rec);
    const i = S.rosterChecks.findIndex((r) => r.id === rec.id); if (i >= 0) S.rosterChecks[i] = rec; else S.rosterChecks.push(rec);
  }
  async function apply(title, names) {
    if (S.db) await S.db.doc('config/roster').set({ roster: { [title]: names } });
    S.roster = { ...S.roster, [title]: names };
  }

  // An applied change is done, and the roster counts as confirmed by whoever wrote it down. Left open, it would come back
  // as a proposal after the next change and undo it.
  async function applied(title, names, by = meName()) { await apply(title, names); await store(rosterCheck(recOf(title), { title, current: names, by })); }

  // Under the squad list of a team page.
  function line(title) {
    const squad = S.roster[title] || []; const st = rosterState(recOf(title), squad, today()); const write = canWrite(title);
    const btn = (attr, label, cls = '') => `<button type="button" class="btn small${cls}" data-rc-${attr}="${esc(title)}">${label}</button>`;
    const msg = '<span class="msg" id="rcMsg" role="status"></span>';
    if (S.rosterEdit === title && write) return `<div class="rc" data-no-tr><label class="field" for="rcNames">${T('The roster as it should be, one player per line', 'Roster yang seharusnya, satu pemain per baris')}<textarea id="rcNames" rows="${Math.max(5, squad.length + 1)}">${esc((st.names || squad).join('\n'))}</textarea></label>
      <p class="note">${T('Use the in-game name that screenshots show.', 'Pakai nama in-game yang muncul di screenshot.')}${canApply() ? '' : ` ${T('The Head Coach or an admin applies the change.', 'Pelatih Kepala atau admin yang menerapkan perubahannya.')}`}</p>
      <div class="toolbar">${btn('save', canApply() ? T('Save the roster', 'Simpan roster') : T('Send the change', 'Kirim perubahan'), ' primary')}<button type="button" class="btn small ghost" data-rc-close="1">${T('Cancel', 'Batal')}</button>${msg}</div></div>`;
    const by = st.by ? `${esc(st.by)}, ${esc(day(st.day))}` : '';
    const text = { none: T('Nobody has confirmed this roster yet.', 'Belum ada yang mengonfirmasi roster ini.'), ok: T(`Confirmed by ${by}`, `Dikonfirmasi ${by}`),
      old: T(`Last confirmed by ${by}. Is it still right?`, `Terakhir dikonfirmasi ${by}. Masih benar?`), changed: T(`The list changed after ${by}. Is it right now?`, `Daftarnya berubah setelah ${by}. Sekarang sudah benar?`),
      wait: `${T(`Change proposed by ${by}`, `Perubahan diusulkan ${by}`)}: ${[!st.added?.length && !st.removed?.length ? T('new order', 'urutan baru') : '', st.added?.length ? `${T('in', 'masuk')} ${who(title, st.added)}` : '', st.removed?.length ? `${T('out', 'keluar')} ${who(title, st.removed)}` : ''].filter(Boolean).join('; ')}` }[st.state];
    const mark = { ok: tag('c-High', T('Roster is right', 'Roster benar')), wait: tag('c-Low', T('Change waiting', 'Menunggu diterapkan')) }[st.state] || tag('c-Low', T('To confirm', 'Perlu dikonfirmasi'));
    // An empty roster has nothing to confirm, only a list to enter; a team that has just opened has that button in its first steps.
    if (!squad.length && st.state !== 'wait') return isExtra(title) ? '' : `<div class="rc" data-no-tr><div class="toolbar">${write ? btn('edit', T('Enter the roster', 'Isi roster'), ' primary') : ''}${msg}</div></div>`;
    const actions = st.state === 'wait' ? (canApply() ? btn('apply', T('Apply the change', 'Terapkan perubahan')) : '') + (write ? btn('edit', T('Correct it', 'Perbaiki')) : '')
      : write ? (st.state === 'ok' ? '' : btn('ok', T('Roster is right', 'Roster sudah benar'))) + btn('edit', T('Something changed', 'Ada yang berubah')) : '';
    return `<div class="rc" data-no-tr><div class="rc-t">${mark}<span>${text}</span></div><div class="toolbar">${actions}${msg}</div></div>`;
  }

  async function onClick(b) {
    const d = b.dataset; const title = d.rcOk || d.rcEdit || d.rcSave || d.rcApply;
    if (d.rcClose) { S.rosterEdit = null; render(); return true; }
    if (d.rcEdit) { S.rosterEdit = title; render(); document.getElementById('rcNames')?.focus(); return true; }
    if (!title) return false;
    let current = S.roster[title] || [];
    try {
      // The list may have changed since this page was drawn: what is saved starts from the one in the database now.
      if (d.rcSave && S.db) { const doc = S.db.doc('config/roster'); const x = doc.get ? (await doc.get()).data() : null; if (x?.roster) S.roster = { ...S.roster, [title]: x.roster[title] || [] }; current = S.roster[title] || []; }
      if (d.rcOk) { await store(rosterCheck(recOf(title), { title, current, by: meName() })); render(); setMsg('rcMsg', T(`Thank you. The hub asks again in ${ROSTER_DAYS} days.`, `Terima kasih. Hub bertanya lagi dalam ${ROSTER_DAYS} hari.`), 'ok'); }
      if (d.rcSave) {
        const box = document.getElementById('rcNames'); const st = rosterState(recOf(title), current, today()); const shown = cleanNames(st.names || current);
        const rec = rosterCheck(recOf(title), { title, current, names: mergeNames(cleanNames(box.dataset.base ?? box.defaultValue), cleanNames(box.value), shown), by: meName() });
        if (!rec.ok && canApply()) await applied(title, rec.names); else await store(rec);
         S.rosterEdit = null; render(); setMsg('rcMsg', rec.ok || canApply() ? T('Roster saved.', 'Roster tersimpan.') : T('Sent. The Head Coach sees it on My day.', 'Terkirim. Pelatih Kepala melihatnya di Hari saya.'), 'ok');
      }
      if (d.rcApply) { const rec = recOf(title); await applied(title, rec.names, rec.by); render(); setMsg('rcMsg', T('Roster saved.', 'Roster tersimpan.'), 'ok'); }
    } catch (e) { setMsg('rcMsg', e.message, 'err'); }
    return true;
  }
  // For My day: teams to confirm (only where this person may), and proposed changes to apply.
  const todo = (titles) => ({ confirm: rostersToConfirm(titles.filter(canWrite), S.rosterChecks, S.roster, today()).map((x) => x.title),
    apply: canApply() ? titles.filter((t) => rosterState(recOf(t), S.roster[t], today()).state === 'wait') : [] });
  return { line, subscribe, onClick, todo };
}
