// V1.65 two changes of one record put together. `base` is the record as this device last saw it, `mine` what was typed
// here without a connection, `theirs` what the database holds now. Whatever only one side changed is kept; lists of
// entries are joined; two different answers to the same question are a conflict, and a person decides (src/web/offline.js).
const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export function same(a, b) {
  if (a === b) return true; if (a == null && b == null) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!obj(a) || !obj(b)) return false; const ks = new Set([...Object.keys(a), ...Object.keys(b)]); return [...ks].every((k) => same(a[k], b[k]));
}
// An entry of a list is known by its id, or by the moment it was written.
const nameOf = (x) => (obj(x) ? x.id ?? x.at ?? null : null);
const listed = (xs) => Array.isArray(xs) && xs.every((x) => nameOf(x) != null) && new Set(xs.map(nameOf)).size === xs.length;
// Who and when follow the change they belong to: the later stamp wins, that is never a question for a person.
const STAMPS = new Set(['at', 'by', 'updatedAt', 'updatedBy']);
const stampOf = (x) => String(x?.updatedAt || x?.at || '');

// → { value, conflicts: ['result.score', …] }. Where a conflict is, value holds theirs, or mine with { prefer: 'mine' }.
export function merge3(base, mine, theirs, { prefer = 'theirs' } = {}, path = '') {
  if (same(mine, theirs) || same(base, mine)) return { value: theirs, conflicts: [] };
  if (same(base, theirs)) return { value: mine, conflicts: [] };
  if (obj(mine) && obj(theirs)) {
    const b = obj(base) ? base : {}; const out = {}; const conflicts = []; const later = stampOf(mine) >= stampOf(theirs) ? mine : theirs;
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const r = STAMPS.has(k) && !same(mine[k], theirs[k]) ? { value: later[k], conflicts: [] } : merge3(b[k], mine[k], theirs[k], { prefer }, path ? `${path}.${k}` : k);
      if (r.value !== undefined) out[k] = r.value; conflicts.push(...r.conflicts);
    }
    return { value: out, conflicts };
  }
  if (listed(mine) && listed(theirs) && (base == null || listed(base))) {
    const B = new Map((base || []).map((x) => [nameOf(x), x])); const M = new Map(mine.map((x) => [nameOf(x), x])); const T = new Map(theirs.map((x) => [nameOf(x), x])); const out = []; const conflicts = [];
    const add = (id) => { const r = merge3(B.get(id), M.get(id), T.get(id), { prefer }, `${path}[${id}]`); if (r.value !== undefined) out.push(r.value); conflicts.push(...r.conflicts); };
    for (const x of theirs) add(nameOf(x)); for (const x of mine) if (!T.has(nameOf(x))) add(nameOf(x));   // removed on one side and unchanged on the other: gone
    return { value: out, conflicts };
  }
  return { value: prefer === 'mine' ? mine : theirs, conflicts: [path || 'record'] };
}
