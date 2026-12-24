// V1.64 moving through the hub: with a mouse, with the keyboard, or by listening to it. A page has one title and its
// parts below it; the browser tab says where you are; a new page opens at its start; a redraw leaves the keyboard where
// it was. Nothing here changes how a page looks.

// The headings of a page, in order and without a gap: its title is level 1. The size on screen comes from the classes.
export function outline(root) {
  const title = root.querySelector('.lead') || root.querySelector('.teamhead .th-n') || root.querySelector('h2');
  let before = 1;
  for (const el of root.querySelectorAll('h1,h2,h3,h4,h5,.lead,.h3,.teamhead .th-n')) {
    if (el.closest('.donny-host')) continue;   // Coach Donny's own pages
    const own = el === title ? 1 : el.matches('h1,h2,.lead,.th-n') ? 2 : el.matches('h3,.h3') ? 3 : 4;
    const level = own === 1 ? 1 : Math.min(own, before + 1); before = level;
    if (!/^H[1-6]$/.test(el.tagName)) el.setAttribute('role', 'heading');
    if (el.tagName !== `H${level}`) el.setAttribute('aria-level', String(level));
  }
  return title;
}

// A table wider than the screen, with nothing in it to stop at: the keyboard can stop at the table itself and move it with
// the arrow keys. It is named after the heading above it.
export function sideways(root) {
  const heads = [...root.querySelectorAll('[role="heading"],h1,h2,h3,h4')];
  for (const box of root.querySelectorAll('.tw')) {
    if (box.scrollWidth <= box.clientWidth + 1 || box.querySelector('a[href],button,input,select,textarea,summary,[tabindex]')) continue;
    const head = heads.filter((h) => h.compareDocumentPosition(box) & 4).pop();   // 4: the table follows the heading
    box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', head?.textContent.trim() || root.ownerDocument.title);
  }
}

// "Laporan scrim, MLBB | Timnas Performance Hub": read from the menu, so it is in the reader's language.
export function tabTitle(doc) {
  const text = (sel) => (doc.querySelector(sel)?.textContent || '').replace(/ · \d+$/, '').trim();
  const page = text('#tabs [aria-current="page"]'); const area = text('#titles [data-go][aria-pressed="true"]');
  const where = [page, area === page ? '' : area].filter(Boolean).join(', ');
  return where ? `${where} | Timnas Performance Hub` : 'Timnas Performance Hub';
}

// A page just opened. Coming from a link or a button it starts at its beginning (on a phone: right below the menu); going
// back or forward, it opens where one was. The keyboard goes to the title, so the next Tab is the page's first control.
const PLACE = new Map();   // how far down each page of the browser's history was
const scrolled = (win) => win.document.scrollingElement;
export function keepPlaces(win) {
  win.history.scrollRestoration = 'manual';   // the browser would do it before the new page is drawn, and stop half way
  win.addEventListener('pagehide', () => { win.history.scrollRestoration = 'auto'; });   // a reload may stay where it was
  win.addEventListener('scroll', () => { const id = win.history.state?.hub; if (id) PLACE.set(id, scrolled(win)?.scrollTop || 0); }, { passive: true });
}
export function arrive(win, title) {
  const doc = win.document; const box = scrolled(win); const id = win.history.state?.hub;
  if (id) box?.scrollTo?.(0, PLACE.get(id) || 0);
  else {
    const start = doc.querySelector('.wrap'); const bar = doc.querySelector('#tabs'); const y = start && box ? Math.round(start.getBoundingClientRect().top + box.scrollTop - (bar?.offsetHeight || 0)) : 0;
    if (box && box.scrollTop > y) box.scrollTo?.(0, y < 40 ? 0 : y);
  }
  toTitle(title);
}
export function toTitle(title) { if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); } }
// Gives this page a number in the browser's history, which is how going back is told from opening a page.
let n = 0;
export function visited(win) { if (!win.history.state?.hub) win.history.replaceState({ ...win.history.state, hub: `${Date.now()}-${++n}` }, ''); }

// Where the keyboard is before a redraw, and back to it after: the same control (its id, or its kind and data, and its
// place among those that share them), or else the panel it was in, when the control is gone.
export function focusMark(doc) {
  const a = doc.activeElement; if (!a || a === doc.body || !a.closest('header.top,#main') || a.closest('.donny-host')) return null;
  const safe = (v) => String(v).replace(/["\\]/g, '\\$&');
  const data = [...a.attributes].filter((x) => x.name === 'href' || x.name === 'for' || x.name.startsWith('data-')).map((x) => `[${x.name}="${safe(x.value)}"]`).join('');
  const sel = a.id ? `[id="${safe(a.id)}"]` : a.tagName.toLowerCase() + data;
  return { title: a.matches('#main h1,#main [aria-level="1"]'), sel, i: [...doc.querySelectorAll(sel)].indexOf(a), panel: [...doc.querySelectorAll('#main .panel')].indexOf(a.closest('.panel')) };
}
export function focusBack(doc, mark) {
  if (!mark || (doc.activeElement && doc.activeElement !== doc.body)) return;
  if (mark.title) { toTitle(doc.querySelector('#main [aria-level="1"],#main h1')); return; }   // a page that was just opened and drawn again as its data came in
  const same = doc.querySelectorAll(mark.sel)[mark.i]; const panel = mark.panel >= 0 ? doc.querySelectorAll('#main .panel')[mark.panel] : null;
  if (same) same.focus({ preventScroll: true }); else if (panel) { panel.tabIndex = -1; panel.focus({ preventScroll: true }); }
}
