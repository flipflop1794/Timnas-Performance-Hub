// V1.65 "Who can train today": three buttons per player and one Save. Everybody starts at "can train", except who was
// limited or out yesterday, so an ordinary morning is one tap. On My day of the coaches, on the support staff's page and,
// as a mark, next to the name on the team page. Rules: src/core/day_status.js; both languages here.
import { STATES, WORD, BY_HOUR, dayRecord, dayBoard, startMarks, recordOf } from '../core/day_status.js';
import { niceDay, clockAt } from '../core/dates.js';
import { person } from '../core/people.js';

export function dayStatusUi({ S, esc, tag, setMsg, render, meName, today, on, canRead, canWrite }) {
  S.dayStatus ||= []; S.ds ||= { open: '', pick: {} };
  const T = (en, id) => (S.lang === 'id' ? id : en); const t2 = (x) => x[S.lang === 'id' ? 'id' : 'en'];
  const nick = (title, p) => person(title, p)?.nick || p; const squad = (title) => S.roster[title] || []; const CLS = { can: 'c-High', limited: 'c-Low', out: 'c-Blocked' };
  const board = (title) => dayBoard(S.dayStatus, title, squad(title), today()); const usable = (title) => on() && (S.dsLoaded || !S.db) && canRead(title) && squad(title).length > 0;
  const marksOf = (title) => ({ ...startMarks(S.dayStatus, title, squad(title), today()), ...(S.ds.pick[title] || {}) });

  function subscribe(db) {
    db.collection('daily_status').onSnapshot((snap) => { S.dsLoaded = true; S.dayStatus = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); render(); }, () => {});
  }
  // "5 can train, 1 limited: Aran" in words.
  function says(title, B, names = true) {
    const who = (k) => B.rows.filter((r) => r.state === k).map((r) => esc(nick(title, r.player)) + (r.since && r.since < today() ? ` (${T('since', 'sejak')} ${esc(niceDay(r.since, S.lang))})` : '')).join(', ');
    return [B.can === B.total ? T('Everybody can train', 'Semua bisa latihan') : T(`${B.can} can train`, `${B.can} bisa`), ...['limited', 'out'].filter((k) => B[k]).map((k) => `${B[k]} ${t2(WORD[k]).toLowerCase()}${names ? `: ${who(k)}` : ''}`), B.open ? T(`${B.open} not filled in`, `${B.open} belum diisi`) : ''].filter(Boolean).join(', ');
  }
  function form(title) {
    const m = marksOf(title); const n = (k) => squad(title).filter((p) => m[p] === k).length;
    const label = [`${n('can')} ${T('can train', 'bisa')}`, ...['limited', 'out'].filter(n).map((k) => `${n(k)} ${t2(WORD[k]).toLowerCase()}`)].join(', ');
    return `<div class="ds-f"><ul class="ds-l">${squad(title).map((p) => `<li><b>${esc(nick(title, p))}</b><span class="ds-b" role="group" aria-label="${esc(nick(title, p))}">${STATES.map((k) => `<button type="button" class="${k}" data-ds="${esc(`${title}|${p}|${k}`)}" aria-pressed="${m[p] === k}">${esc(t2({ can: { en: 'Can', id: 'Bisa' }, limited: WORD.limited, out: WORD.out }[k]))}</button>`).join('')}</span></li>`).join('')}</ul>
      <div class="toolbar"><button type="button" class="btn primary" data-ds-save="${esc(title)}">${T('Save', 'Simpan')}: ${esc(label)}</button>${S.ds.open === title ? `<button type="button" class="btn ghost" data-ds-close="1">${T('Cancel', 'Batal')}</button>` : ''}<span class="msg" id="dsMsg" role="status"></span></div></div>`;
  }
  const why = () => `<p class="note">${T('Three answers and no reason: whoever needs the reason asks the support staff. Read by the coaches and the support staff.', 'Tiga jawaban, tanpa alasan: yang perlu tahu alasannya bertanya ke tim pendukung. Dibaca pelatih dan tim pendukung.')}</p>`;
  const stamp = (r) => `<span class="note">${esc(r.by)}, ${esc(clockAt(r.at))}</span>`; const opened = (title) => (S.ds.open === title && canWrite(title) ? `<li class="ds-in">${form(title)}</li>` : '');
  const row = (title) => { const B = board(title); const r = B.rec;
    return `<li><b class="r-n">${esc(title)}</b><div class="r-m">${r ? `${says(title, B)} ${stamp(r)}` : ''}</div>${r && canWrite(title) && S.ds.open !== title ? `<button type="button" class="btn small" data-ds-open="${esc(title)}">${T('Change', 'Ubah')}</button>` : ''}</li>${opened(title)}`; };

  // One team: the form until it is saved, then one line. Several teams: a row for each with somebody limited or out, one
  // line for the teams in which everybody can train and one for those that are still open; a tap on a name opens its form.
  function panel(titles) {
    const ts = titles.filter(usable); if (!ts.length) return ''; const h = `<h2>${T('Who can train today?', 'Siapa bisa latihan hari ini?')}</h2>`; const msg = '<span class="msg" id="dsMsg" role="status"></span>';
    if (ts.length === 1) {
      const title = ts[0]; const B = board(title); const w = canWrite(title); if (!w && !B.rec) return '';
      if (w && (!B.rec || S.ds.open === title)) return `<div class="panel" data-no-tr>${h}${form(title)}${why()}</div>`;
      return `<div class="panel" data-no-tr>${h}<div class="ds-1"><p>${says(title, B)} ${stamp(B.rec)}</p>${w ? `<button type="button" class="btn small" data-ds-open="${esc(title)}">${T('Change', 'Ubah')}</button>` : ''}</div>${msg}</div>`;
    }
    const B = Object.fromEntries(ts.map((x) => [x, board(x)])); const free = (x) => S.ds.open !== x || !canWrite(x); const fine = ts.filter((x) => B[x].can === B[x].total && free(x)); const none = ts.filter((x) => !B[x].rec && free(x)); const eye = ts.filter((x) => !fine.includes(x) && !none.includes(x)); const done = ts.filter((x) => B[x].rec && !B[x].open).length;
    const line = (label, xs, cls) => (xs.length ? `<li><b class="r-n">${label}</b><div class="r-m chips">${xs.map((x) => (canWrite(x) ? `<button type="button" class="${cls}" data-ds-open="${esc(x)}">${esc(x)}</button>` : `<span>${esc(x)}</span>`)).join('')}</div></li>` : '');
    return `<div class="panel" data-no-tr>${h}<p>${done === ts.length ? T('Every team is filled in.', 'Semua tim sudah diisi.') : T(`${done} of ${ts.length} teams filled in. Aim: every team before ${BY_HOUR}:00.`, `${done} dari ${ts.length} tim sudah diisi. Target: semua tim sebelum pukul ${BY_HOUR}.00.`)}</p>
      <ul class="plain rows teams">${eye.map(row).join('')}${line(T('Everybody can', 'Semua bisa'), fine, 'linkbtn')}${line(T('Still open', 'Belum diisi'), none, 'chip')}</ul>${S.ds.open ? '' : msg}${why()}</div>`;
  }
  // Next to a name in a squad list: only who is limited or out today.
  const mark = (title, player) => { if (!usable(title)) return ''; const k = recordOf(S.dayStatus, title, today())?.marks[player]; return k && k !== 'can' ? ` ${tag(CLS[k], T(`${t2(WORD[k])} today`, `${t2(WORD[k])} hari ini`))}` : ''; };

  async function onClick(b) {
    const d = b.dataset;
    if (d.ds) { const [title, player, k] = d.ds.split('|'); S.ds.pick[title] = { ...(S.ds.pick[title] || {}), [player]: k }; render(); return true; }
    if (d.dsOpen) { S.ds.open = d.dsOpen; delete S.ds.pick[d.dsOpen]; render(); return true; }
    if (d.dsClose) { delete S.ds.pick[S.ds.open]; S.ds.open = ''; render(); return true; }
    if (!d.dsSave) return false;
    const title = d.dsSave;
    try {
      const rec = dayRecord(recordOf(S.dayStatus, title, today()), { title, day: today(), marks: marksOf(title), squad: squad(title), by: meName() });
      if (S.db) await S.db.collection('daily_status').doc(rec.id).set(rec);
      S.dayStatus = [...S.dayStatus.filter((r) => r.id !== rec.id), rec]; delete S.ds.pick[title]; S.ds.open = ''; render(); setMsg('dsMsg', T('Saved.', 'Tersimpan.'), 'ok');
    } catch (e) { setMsg('dsMsg', e.message, 'err'); }
    return true;
  }
  return { panel, mark, subscribe, onClick, board, readable: usable };
}
