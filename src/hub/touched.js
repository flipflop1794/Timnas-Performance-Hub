// Did somebody change this field since the page was drawn? A page that is drawn again keeps only what was changed: an
// untouched field takes its new value, otherwise it would put back what a colleague has just changed.
export const drawnAs = (el) => (el.type === 'checkbox' || el.type === 'radio' ? el.defaultChecked : el.tagName === 'SELECT' ? (([...el.options].find((o) => o.defaultSelected) || el.options[0])?.value ?? '') : el.defaultValue);
const now = (el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value); const FIELDS = 'input[id]:not([type=hidden]):not([type=file]),select[id],textarea[id]';
const place = (el) => (el.closest('.panel')?.querySelector('h2')?.textContent || '').replace(/[\d\s]+/g, ' ').trim();
// A pressed button may clear its own form (the smallest box around it that has fields), nothing else on the page. Returns
// what stood in that form, or null for a tab that changes the page: it shows another record under the same field names, so nothing is carried over.
export function ownForm(b, main) {
  const read = (box) => new Map([...(box?.querySelectorAll(FIELDS) || [])].map((el) => [el.id, now(el)])); const is = (...ks) => ks.some((k) => k in b.dataset);
  if (is('tick', 'rbDel', 'plMsglang')) return new Map();                          // these stand next to fields and clear none
  if (is('capManual', 'capFix')) return read(main.querySelector('.capedit'));      // the game form opens for another game
  if (is('cpUnitday', 'plPlayer', 'compEvent')) return read(b.closest('.panel'));  // tabs that change their own panel only
  if (b.closest('[role=tab],.drseg')) return null; if (!main.contains(b)) return new Map();
  for (let n = b.closest('form,details,.obj,li,.panel'); n && main.contains(n); n = n.parentElement?.closest('form,details,.obj,li,.panel')) { const own = read(n); if (own.size || n.classList.contains('panel')) return own; }
  return read(main);
}
// Half-typed text outside that form, with what the page had drawn there: it goes back only into the same field of the same record.
export const others = (main, own) => [...main.querySelectorAll(FIELDS)].filter((el) => touched(el) && !(own.has(el.id) && own.get(el.id) === now(el))).map((el) => ({ id: el.id, v: now(el), d: drawnAs(el), at: place(el) }));
export const sameField = (el, x) => drawnAs(el) === x.d && place(el) === x.at;
export function touched(el) {
  if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
  if (el.type === 'hidden') return true;   // its default always equals its value: nothing to compare with
  if (el.tagName === 'SELECT') { const os = [...el.options]; return el.value !== ((os.find((o) => o.defaultSelected) || os[0])?.value ?? ''); }
  return el.value !== el.defaultValue;
}
