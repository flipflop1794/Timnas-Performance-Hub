// Did somebody change this field since the page was drawn? A page that is drawn again keeps only what was changed: an
// untouched field takes its new value, otherwise it would put back what a colleague has just changed.
export const drawnAs = (el) => (el.type === 'checkbox' || el.type === 'radio' ? el.defaultChecked : el.tagName === 'SELECT' ? (([...el.options].find((o) => o.defaultSelected) || el.options[0])?.value ?? '') : el.defaultValue);
const now = (el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value); const FIELDS = 'input:not([type=hidden]):not([type=file]),select[id],textarea[id]';
// The record card a field stands in, or the heading of its panel without counts in brackets: two days or two teams are two records.
export const place = (el) => el.closest('.obj[id]')?.id || (el.closest('.panel')?.querySelector('h2')?.textContent || '').replace(/\(\d+\)/g, '').replace(/\s+/g, ' ').trim();
// What a field is known by from one drawing of the page to the next. Tick boxes without an id go by their group and value.
export const keyOf = (el) => el.id || (el.type !== 'checkbox' ? '' : el.name ? `${el.name}=${el.value}` : `${Object.entries(el.dataset).filter(([k]) => k !== 'noTr').map((x) => x.join('=')).join('&')}=${el.value}`);
// A pressed button may clear its own form (the smallest box around it that has fields), nothing else on the page. Returns
// what stood in that form, or null for a button that changes the record the page shows: then nothing is carried over.
export function ownForm(b, main) {
  const read = (box) => new Map([...(box?.querySelectorAll(FIELDS) || [])].map((el) => [keyOf(el), now(el)])); const is = (...ks) => ks.some((k) => k in b.dataset);
  if (is('tick', 'rbDel', 'plMsglang')) return new Map();                          // these stand next to fields and clear none
  if (is('capManual', 'capFix')) return read(main.querySelector('.capedit'));      // the game form opens for another game
  if (is('cpTitle')) return null;
  if (is('cpDay')) return read(main.querySelector('#cpNote')?.closest('.panel'));   // another day of the same plan
  if (is('cpUnitday', 'plPlayer', 'compEvent')) return read(b.closest('.panel'));  // tabs that change their own panel only
  if (b.closest('[role=tab],.drseg')) return null; if (!main.contains(b)) return new Map();
  for (let n = b.closest('form,tr,details,.obj,li,.panel'); n && main.contains(n); n = n.parentElement?.closest('form,tr,details,.obj,li,.panel')) { const own = read(n); if (own.size || n.classList.contains('panel')) return own; }
  return read(main);
}
export const sameField = (el, x) => drawnAs(el) === x.d && place(el) === x.at;
export const own = (map, el) => map.has(keyOf(el)) && map.get(keyOf(el)) === now(el);
export function touched(el) {
  if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
  if (el.type === 'hidden') return true;   // its default always equals its value: nothing to compare with
  if (el.tagName === 'SELECT') { const os = [...el.options]; return el.value !== ((os.find((o) => o.defaultSelected) || os[0])?.value ?? ''); }
  return el.value !== el.defaultValue;
}
