// V1.65 a game entered by tapping: who played which hero, in pick order, and the short choices (result, first or second
// pick) as buttons. The buttons only write into the boxes of the form below them, so drafts, checks and saving stay the
// same, and a hero that is not offered is still typed there. Text in both languages here.
import { heroPic } from './hero_pic.js';

const fire = (el) => { for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); };
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// A select with two or three answers, shown as buttons. The select stays in the page (hidden) and holds the answer.
// keep: one of the answers always stands (a second tap does not clear it).
export function choice({ esc, id, label, value = '', options, keep = false }) {
  return `<div class="field qs" role="group" aria-label="${esc(label)}"><span>${esc(label)}</span><select id="${id}" hidden><option value=""></option>${options.map(([v, t]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <div class="km-b">${options.map(([v, t]) => `<button type="button" data-cap-seg="${id}" data-v="${esc(v)}"${keep ? ' data-keep="1"' : ''} aria-pressed="${v === value}">${esc(t)}</button>`).join('')}</div></div>`;
}
// Returns the new answer ('' after a second tap on the same one), or null when the form is gone.
export function tapChoice(button) {
  const sel = document.getElementById(button.dataset.capSeg); if (!sel) return null;
  if (button.dataset.keep && sel.value === button.dataset.v) return sel.value;
  sel.value = sel.value === button.dataset.v ? '' : button.dataset.v; fire(sel); return sel.value;
}

// One row per player with the heroes they usually play. rows: our places in the form, top row = first pick.
export function quickHtml({ esc, lang, fid, players, heroes, rows, faces, order = true }) {
  if (!rows.length || !players.some((p) => heroes[p]?.length)) return '';   // nobody's heroes are known yet: the boxes below do it
  const T = (en, id) => (lang === 'id' ? id : en);
  const face = (h) => heroPic(h, faces);
  const pic = (p, h) => `<button type="button" class="qp-h${face(h) ? '' : ' txt'}" data-cap-quick="${fid}" data-p="${esc(p)}" data-h="${esc(h)}" aria-pressed="false" aria-label="${esc(`${p}, ${h}`)}" title="${esc(h)}">${face(h) || `<span>${esc(h)}</span>`}</button>`;
  return `<section class="qp" data-qp="${fid}" data-rows="${rows.join(',')}" data-order="${order ? 1 : ''}" data-no-tr><h4>${T('Who played what', 'Siapa memakai hero apa')}</h4>
    <p class="note">${order ? T('Tap one hero per player, in pick order.', 'Ketuk satu hero per pemain, sesuai urutan pick.') : T('Tap one hero per player.', 'Ketuk satu hero per pemain.')}</p>
    <ul>${players.map((p) => `<li data-qp-p="${esc(p)}"><b>${esc(p)}</b><span class="qp-n" aria-hidden="true"></span><div>${(heroes[p] || []).map((h) => pic(p, h)).join('')}<button type="button" class="qp-h txt more" data-cap-quick="${fid}" data-p="${esc(p)}" aria-label="${esc(T(`Other hero for ${p}`, `Lain, hero untuk ${p}`))}"><span>${T('Other', 'Lain')}</span></button></div></li>`).join('')}</ul>
    <p class="note" role="status" data-qp-msg></p></section>`;
}
const boxes = (host) => host.dataset.rows.split(',').map((i) => ({ i, hero: document.getElementById(`cg-${host.dataset.qp}-${i}-hero`), player: document.getElementById(`cg-${host.dataset.qp}-${i}-player`) })).filter((x) => x.hero && x.player);

// A tap puts the player and the hero into the next free place; the same tap again takes them out.
export function tapHero(button, lang) {
  const host = button.closest('[data-qp]'); if (!host) return;
  const T = (en, id) => (lang === 'id' ? id : en);
  const { p, h } = button.dataset; const all = boxes(host); const say = host.querySelector('[data-qp-msg]'); say.textContent = '';
  const at = all.find((x) => same(x.player.value, p));
  if (at && h && same(at.hero.value, h)) { at.hero.value = ''; if (host.dataset.order) at.player.value = ''; fire(at.hero); return; }
  const row = at || (h && all.find((x) => same(x.hero.value, h) && !x.player.value)) || all.find((x) => !x.hero.value && !x.player.value) || all.find((x) => !x.player.value) || (h ? all.findLast((x) => !x.hero.value) : null);   // Dota 2 starts with five names: the sixth player takes the place of one without a hero
  if (!row) { say.textContent = T('Five players are in. Tap one of them again to take them out.', 'Lima pemain sudah masuk. Ketuk salah satu lagi untuk mengeluarkannya.'); return; }
  row.player.value = p; if (h) { row.hero.value = h; row.hero.classList.remove('flag'); }
  fire(row.hero);
  if (!h) { row.hero.focus(); row.hero.select?.(); }   // another hero: typed in its box
}

// The buttons, the names in the results table and the MVP list follow what the boxes hold.
export function syncQuick(root = document) {
  for (const b of root.querySelectorAll('[data-cap-seg]')) b.setAttribute('aria-pressed', String(document.getElementById(b.dataset.capSeg)?.value === b.dataset.v));
  for (const host of root.querySelectorAll('[data-qp]')) {
    const all = boxes(host); const fid = host.dataset.qp;
    for (const li of host.querySelectorAll('[data-qp-p]')) {
      const k = all.findIndex((x) => same(x.player.value, li.dataset.qpP)); const hero = k < 0 ? '' : all[k].hero.value; let hit = false;
      for (const b of li.querySelectorAll('[data-h]')) { const on = !!hero && same(hero, b.dataset.h); hit ||= on; b.setAttribute('aria-pressed', String(on)); }
      li.classList.toggle('in', !!hero); li.querySelector('.qp-n').textContent = hero ? [host.dataset.order ? `P${k + 1}` : '', hit && host.querySelector('.hp') ? hero : hit ? '' : hero].filter(Boolean).join(' ') : '';
    }
    for (const x of all) {
      const name = x.player.value || x.hero.value; const cell = document.querySelector(`[data-qp-name="${fid}-${x.i}"]`); if (cell && name) cell.textContent = name;
      const opt = document.querySelector(`#cg-${fid}-mvp option[value="${x.i}"]`); if (opt && name) opt.textContent = name;
    }
  }
}
