// V1.65 the taps for the key moments of a game (src/core/moments.js): the same small block in the scrim report, on the
// check screen of a game, on the model page for games saved without them, and for an opponent's match. The answers sit in
// one hidden box as JSON, so drafts and saving work like for any other field. Text in both languages here.
import { momentsOf } from '../core/moments.js';

const parse = (raw) => { try { const o = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw; return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const pack = (m) => (Object.keys(m).length ? JSON.stringify(m) : '');
export function momentsUi({ S, esc }) {
  const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en');
  const count = (n, of) => (n ? T(`${n} of ${of}`, `${n} dari ${of}`) : T('optional, ten seconds', 'opsional, sepuluh detik'));
  // An opponent's match is noted from that opponent's side: "Us" becomes the team's name.
  const THEIRS = { start: () => T('They started on', 'Mereka mulai di'), fk: () => T('Rounds with their first kill', 'Ronde dengan kill pertama mereka') };
  const name = (d, team) => (team && THEIRS[d.k] ? THEIRS[d.k]() : d.name[lang()]);
  const label = (o, team) => (team && o[0] === 'us' ? team : team && o[0] === 'them' ? T('Opponent', 'Lawannya') : o[1][lang()]);

  function field(title, id, value, { open = true, team = '' } = {}) {
    const defs = momentsOf(title); if (!defs.length) return ''; const m = Object.fromEntries(Object.entries(parse(value)).filter(([k, v]) => v !== '' && v != null && defs.some((d) => d.k === k))); const n = Object.keys(m).length;
    const row = (d) => (d.kind === 'count'
      ? `<div class="km-r"><label for="${id}-${d.k}">${esc(name(d, team))}</label><input type="number" inputmode="numeric" min="0" max="${d.max}" id="${id}-${d.k}" data-km-n="${d.k}" data-km-for="${id}" value="${esc(m[d.k] ?? '')}"></div>`
      : `<div class="km-r" role="group" aria-label="${esc(name(d, team))}"><span>${esc(name(d, team))}</span><div class="km-b">${d.opts.map((o) => `<button type="button" data-km="${d.k}" data-v="${o[0]}" data-km-for="${id}" aria-pressed="${m[d.k] === o[0]}">${esc(label(o, team))}</button>`).join('')}</div></div>`);
    return `<details class="km" data-no-tr${open ? ' open' : ''}><summary>${T('Key moments', 'Momen kunci')} <span class="note" data-km-c>${count(n, defs.length)}</span></summary>
      <input type="hidden" id="${id}" value="${esc(pack(m))}"><div class="km-g">${defs.map(row).join('')}</div></details>`;
  }
  function paint(host) {
    const h = host.querySelector('input[type="hidden"]'); if (!h) return; const m = parse(h.value);
    for (const b of host.querySelectorAll('[data-km]')) b.setAttribute('aria-pressed', String(m[b.dataset.km] === b.dataset.v));
    const c = host.querySelector('[data-km-c]'); if (c) c.textContent = count(Object.keys(m).length, host.querySelectorAll('.km-r').length);
  }
  function put(id, k, v) {
    const h = document.getElementById(id); if (!h) return null; const m = parse(h.value); if (v === '' || v == null) delete m[k]; else m[k] = v; h.value = pack(m);
    paint(h.closest('.km')); return h;
  }
  // A second tap on the same answer clears it. Both return the hidden box, for the form that keeps the draft.
  const onClick = (b) => (b.dataset.km ? put(b.dataset.kmFor, b.dataset.km, b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.v) : null);
  const onInput = (el) => (el?.dataset?.kmN ? put(el.dataset.kmFor, el.dataset.kmN, el.value === '' ? '' : Number(el.value)) : null);
  // After a redraw the hidden boxes hold what was typed; the buttons follow them.
  const sync = (root = document) => { for (const h of root.querySelectorAll('.km')) paint(h); };
  const read = (id) => parse(document.getElementById(id)?.value);
  // One game in words: "First lord: Us. Gold at 8:00: Behind."
  const words = (title, m, team = '') => momentsOf(title).filter((d) => m?.[d.k] != null).map((d) => { const o = d.opts?.find(([v]) => v === m[d.k]); return `${name(d, team)}: ${o ? label(o, team) : m[d.k]}`; }).join('. ');
  // The same for the page of a saved report, each with a link into the video where its minute is known (at: src/hub/video_ui.js).
  const small = (x) => (/^[A-Z]{1,2}$/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1));   // "CT" stays
  const line = (title, m, at, about) => momentsOf(title).filter((d) => m?.[d.k] != null).map((d) => { const o = d.opts?.find(([v]) => v === m[d.k]); return `<span class="km-w"><span>${esc(name(d, ''))}</span> <b>${esc(small(String(o ? label(o, '') : m[d.k])))}</b>${at ? at(d.k, `${about}, ${name(d, '')}`) : ''}</span>`; }).join(' ');
  return { field, onClick, onInput, sync, read, words, line };
}
