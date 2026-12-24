// V1.65 A form that is still open while a colleague saves the same record. `from` is what the form was filled with,
// `mine` what stands in it now, `theirs` what the record holds now. Lines only one side changed are kept. Where both
// wrote in the same line, mine stays on screen and theirs goes to a free line of the same list, or into `clashes`, which
// the form shows. All three have the same shape: texts, lists of a fixed length, and objects of texts.
import { same } from './merge3.js';
const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const blank = (x) => (obj(x) ? Object.values(x).every(blank) : !String(x ?? '').trim());

function leaf(from, mine, theirs, clash) {
  if (same(mine, theirs) || same(from, theirs)) return mine;
  if (same(from, mine)) return theirs;
  // The same entry, each side filled in another part of it (who, until when): one entry with both.
  if (obj(mine) && obj(theirs) && mine.text && same(mine.text, theirs.text)) { let lost = false; const one = Object.fromEntries(Object.keys(mine).map((k) => [k, leaf(from?.[k] ?? '', mine[k], theirs[k], () => { lost = true; })])); if (lost) clash(theirs); return one; }
  if (!blank(theirs)) clash(theirs);
  return mine;
}
export function catchUp(from, mine, theirs) {
  const clashes = [];
  const list = (f, m, t) => {
    const lost = []; const out = m.map((x, i) => leaf(f?.[i], x, t?.[i], (v) => lost.push(v)));
    for (const v of lost) { if (out.some((x) => same(x, v))) continue; const free = out.findIndex((x, i) => blank(x) && blank(f?.[i]));   /* a line I emptied is not free */ if (free >= 0) out[free] = v; else clashes.push(v); }
    return out;
  };
  const walk = (f, m, t) => Object.fromEntries([...new Set([...Object.keys(m), ...Object.keys(t || {})])].map((k) => {
    const a = m[k] ?? (Array.isArray(t?.[k]) ? [] : obj(t?.[k]) ? {} : ''); const b = t?.[k] ?? (typeof a === 'string' ? '' : undefined); const c = f?.[k] ?? (typeof a === 'string' ? '' : undefined);
    return [k, Array.isArray(a) ? list(c, a, b) : obj(a) ? walk(c, a, b) : leaf(c, a, b, (v) => clashes.push(v))];
  }));
  return { value: walk(from, mine, theirs), clashes };
}
