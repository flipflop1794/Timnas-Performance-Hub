// V1.65 a match day without internet. The hub's own files are kept by the service worker (src/web/sw.js); this file keeps
// the records: a copy of what was last loaded, and what was typed without a connection until it can be sent.
// Nothing about an athlete's health is ever copied to a device. Signing out removes everything.
import { merge3, same } from '../core/merge3.js';

const KEEP = 30 * 864e5;                             // a copy older than this is not used any more
// Never on the device: health and wellbeing, the support staff's reports, who can train today.
export const PRIVATE = new Set(['wellbeing_checkins', 'wellbeing_load', 'readiness_store', 'support_reports', 'support_notices', 'daily_status']);
const HEAVY = new Set(['scrim_captures', 'mock_drafts']);      // large, and of no use without a connection
// What may wait on the device. 'merge': joined with what the database holds by then; 'new': added once, never changed.
const WAITS = { wec_matches: 'merge', opp_cards: 'merge', scrims: 'merge', rivals: 'merge', vods: 'merge', partners: 'merge', player_plans: 'merge', pelatnas_attendance: 'merge', 'config/runbooks': 'merge',
  scrim_reports: 'new', scrim_games: 'new', pubgm_logs: 'new' };
const OWN_QUEUE = new Set(['live', 'brief', 'scout_day']);     // live scouting has had its own queue since V1.25 (src/hub/app.js)
const PATIENCE = 12000;                              // a save without an answer for this long waits on the device instead
const network = (e) => e?.code === 'network'; const NO_ANSWER = Object.assign(new Error('Not saved: no connection. What you typed is still here; try again.'), { code: 'network' });
const LOADING = 'Not saved yet: the newest records are still loading. Try again in a moment.';
const NOT_YOURS = 'You don\'t have permission to save this record. Ask the Head Coach or admin to assign you to this title.';
const bare = (d) => { if (!d) return d; const c = { ...d }; delete c._entered; delete c._version; delete c._edit; return c; };
const newId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// ---------------------------------------------------------------- where the copies live
const SHELVES = ['copies', 'outbox', 'people'];
export function idbStore(name = 'hub-offline') {
  if (typeof indexedDB === 'undefined') return null; let open = null;
  const db = () => (open ||= new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of SHELVES) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error || new Error('storage is blocked')); }));
  const run = async (s, mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(s, mode); const q = f(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
  return { get: (s, k) => run(s, 'readonly', (o) => o.get(k)), all: (s) => run(s, 'readonly', (o) => o.getAll()), keys: (s) => run(s, 'readonly', (o) => o.getAllKeys()), put: (s, k, v) => run(s, 'readwrite', (o) => o.put(v, k)), del: (s, k) => run(s, 'readwrite', (o) => o.delete(k)), empty: (s) => run(s, 'readwrite', (o) => o.clear()) };
}
export function memoryStore() {   // for the tests
  const S = Object.fromEntries(SHELVES.map((s) => [s, new Map()])); const cp = (x) => (x === undefined ? x : structuredClone(x));
  return { get: async (s, k) => cp(S[s].get(k)), all: async (s) => [...S[s].values()].map(cp), keys: async (s) => [...S[s].keys()], put: async (s, k, v) => { S[s].set(k, cp(v)); }, del: async (s, k) => { S[s].delete(k); }, empty: async (s) => S[s].clear() };
}
// Signing out empties the device. Where the sign-in was ended from outside, what was not sent yet stays for the same person.
export async function wipe(store, { unsentToo = true } = {}) { for (const s of SHELVES) if (unsentToo || s !== 'outbox') await store.empty(s); }

// ---------------------------------------------------------------- who was signed in here
export async function rememberPerson(store, uid, person, now = Date.now()) {
  for (const k of await store.keys('copies')) if (!String(k).startsWith(`${uid}|`)) await store.del('copies', k);   // another person's copies do not stay
  for (const k of await store.keys('people')) if (k !== uid) await store.del('people', k);
  await store.put('people', uid, { ...person, uid, at: now });
}
export async function lastPerson(store, now = Date.now()) { return (await store.all('people')).filter((p) => now - p.at < KEEP).sort((a, b) => b.at - a.at)[0] || null; }

// ---------------------------------------------------------------- the records
// raw: createHubDb (src/web/db.ts), with pull(name, id) → { data, version } | null, push(name, id, data, version) and refresh().
export function offlineDb(raw, { store, uid, online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false), wait = 2500, slow = 9000, patience = PATIENCE, later = (f) => setTimeout(f, 1500), now = () => Date.now() }) {
  const last = new Map(); const subs = new Map(); const listeners = new Set(); let outbox = []; let seq = 0; let failing = false; let copyAt = 0; let sending = null; let closed = false; let heldAt = 0; let sentAt = 0;
  const copied = new Set(); const seen = new Map();   // lists shown from the copy; how often the database has answered for a list
  const key = (name) => `${uid}|${name}`; const okey = (e) => `${uid}|${e.name}/${e.id}`;
  const load = () => store.all('outbox').then((xs) => { outbox = xs.filter((e) => e.uid === uid).sort((a, b) => a.n - b.n); seq = Math.max(0, ...outbox.map((e) => e.n)); });
  const ready = load().then(() => tell(), () => {});
  const state = () => ({ offline: !online() || failing, since: copyAt, sentAt, waiting: outbox.filter((e) => !e.stuck).length, stuck: outbox.filter((e) => e.stuck).map(({ name, id, stuck, paths, error, base, mine, theirs }) => ({ key: `${name}/${id}`, name, id, why: stuck, paths: paths || [], error: error || '', base, mine, theirs })) });
  let told = ''; function tell() { const s = state(); const t = JSON.stringify([s.offline, s.waiting, s.stuck.map((x) => [x.key, x.why]), s.offline ? s.since : 0, s.sentAt]); if (t !== told) { told = t; for (const f of listeners) f(s); } }
  const answered = (ok) => { if (failing === ok) failing = !ok; tell(); };

  // What waits here is shown on top of what the database says.
  function withWaiting(name, docs) {
    const mine = outbox.filter((e) => e.name === name); if (!mine.length) return docs;
    const out = docs.map((d) => { const e = mine.find((x) => x.id === d.id); return e ? { id: d.id, data: { ...merge3(e.base, e.mine, bare(d.data), { prefer: 'mine' }).value, ...(d.data?._version ? { _version: d.data._version } : {}) } } : d; });
    for (const e of mine) if (!docs.some((d) => d.id === e.id)) out.push({ id: e.id, data: e.mine }); return out;
  }
  const snap = (docs) => ({ docs: docs.map((d) => ({ id: d.id, exists: true, data: () => d.data })) });
  const show = (name) => { const docs = last.get(name); if (docs) for (const s of subs.get(name) || []) s.next(withWaiting(name, docs)); };
  function listen(name, start, next, fail) {
    const s = { next }; if (!subs.has(name)) subs.set(name, new Set()); subs.get(name).add(s); let fresh = false; let shown = false; let saveSoon = false;
    const fromCopy = async () => {
      await ready; if (fresh || shown) return true; const c = await store.get('copies', key(name)).catch(() => null); if (fresh || shown) return true; if (!c || now() - c.at > KEEP) return false;
      shown = true; if (!last.has(name)) { last.set(name, c.docs); copied.add(name); } copyAt = Math.max(copyAt, c.at); next(withWaiting(name, last.get(name))); tell(); return true;
    };
    const timer = setTimeout(fromCopy, online() ? wait : 0); const late = setTimeout(() => { if (shown) answered(false); }, slow);   // connected, but no answer comes
    const stop = start((docs) => {
      fresh = true; copied.delete(name); seen.set(name, (seen.get(name) || 0) + 1); clearTimeout(timer); clearTimeout(late); last.set(name, docs); copyAt = now(); answered(true); next(withWaiting(name, docs)); if (outbox.some((e) => !e.stuck)) flush();
      if (!saveSoon) { saveSoon = true; later(() => { saveSoon = false; if (!closed) store.put('copies', key(name), { at: now(), docs: last.get(name) }).catch(() => {}); }); }
    }, async (e) => { if (!network(e)) { clearTimeout(timer); clearTimeout(late); return fail?.(e); } answered(false); if (fresh) return undefined; if (!(await fromCopy())) fail?.(e); return undefined; });
    return () => { clearTimeout(timer); clearTimeout(late); subs.get(name).delete(s); stop?.(); };
  }

  async function save(name, id, d, expected, write) {
    await ready; const mode = WAITS[name]; const held = outbox.find((e) => e.name === name && e.id === id);
    if (held && mode === 'merge') return hold(name, id, d, held);   // the earlier change of this record still waits: the new one joins it, so the order is kept
    // What is on the screen is the copy, and the database has not answered yet: writing it straight away would undo what a
    // colleague saved meanwhile. It is joined with the newest record first, or waits for it.
    if (copied.has(name) && !OWN_QUEUE.has(d?.kind)) { if (mode === 'merge') return hold(name, id, d, held); if (!mode && online() && !failing) throw new Error(LOADING); }
    // A correction to a report is a record of its own in the database and cannot wait here: then it is said, not swallowed.
    const may = mode && !d?._edit && !OWN_QUEUE.has(d?.kind) && !(name === 'scrim_reports' && d?.notes?.length); let timer;
    try { const w = write(); w.catch(() => {}); const r = await (may ? Promise.race([w, new Promise((_, no) => { timer = setTimeout(() => no(NO_ANSWER), failing ? Math.min(patience, 3000) : patience); })]) : w); answered(true); return r; } catch (e) {
      if (!network(e)) throw e; answered(false); if (!may) throw e; return hold(name, id, d, held);
    } finally { clearTimeout(timer); }
  }
  async function hold(name, id, d, held) {
    const base = held ? held.base : bare((last.get(name) || []).find((x) => x.id === id)?.data) ?? null;
    const e = { uid, n: held?.n ?? (seq += 1), name, id, base, mine: JSON.parse(JSON.stringify(bare(d))), at: now() }; try { await store.put('outbox', okey(e), e); } catch { throw NO_ANSWER; }   // no room, or a browser that keeps nothing: not saved, and said so
    outbox = [...outbox.filter((x) => x !== held), e].sort((a, b) => a.n - b.n); heldAt = now();
    if (!last.has(name)) last.set(name, []); show(name); tell(); if (online()) later(flush);
  }

  // ---------------------------------------------------------------- sending
  // { done: the record as it now stands } or { stuck: why a person has to look at it }.
  async function send(e) {
    if (WAITS[e.name] === 'new') { if (!(await raw.pull(e.name, e.id))) try { await raw.push(e.name, e.id, e.mine); } catch (x) { if (x.code !== 'conflict') throw x; } return { done: e.mine }; }   // already there: the first answer got lost
    let seen;
    for (let i = 0; i < 4; i++) {
      const cur = await raw.pull(e.name, e.id); if (!cur && e.base) return { stuck: 'gone' };
      if (i && cur?.version === seen) return { stuck: 'refused', error: NOT_YOURS }; seen = cur?.version;   // nothing changed, and still not saved: the database does not let this person
      const m = cur ? merge3(e.base, e.mine, bare(cur.data), { prefer: e.force ? 'mine' : 'theirs' }) : { value: e.mine, conflicts: [] };
      if (m.conflicts.length && !e.force) return { stuck: 'conflict', paths: m.conflicts, theirs: bare(cur.data) };
      if (cur && same(m.value, bare(cur.data))) return { done: m.value };
      try { await raw.push(e.name, e.id, m.value, cur?.version); return { done: m.value }; } catch (x) { if (x.code !== 'conflict') throw x; }   // changed again in this second: look once more
    }
    return { stuck: 'conflict', paths: [], theirs: null };
  }
  // In the database. Was it changed again meanwhile, here or in another tab? Then that change builds on what was just sent.
  async function settled(e, value, before) {
    // The page builds the next change on what now stands in the database, unless a newer answer has come in between.
    if ((seen.get(e.name) || 0) === before && last.has(e.name)) { const docs = last.get(e.name); const d = { id: e.id, data: value }; last.set(e.name, docs.some((x) => x.id === e.id) ? docs.map((x) => (x.id === e.id ? d : x)) : [...docs, d]); show(e.name); }
    let next = outbox.find((x) => x !== e && x.name === e.name && x.id === e.id); if (!next) { const kept = await store.get('outbox', okey(e)); if (kept && kept.at > e.at) next = kept; }
    outbox = outbox.filter((x) => x !== e && x !== next); if (!next) return store.del('outbox', okey(e));
    next.base = value; outbox = [...outbox, next].sort((a, b) => a.n - b.n); return store.put('outbox', okey(next), next);
  }
  function flush() {
    return (sending ||= (async () => {
      await ready;
      for (let e; (e = outbox.find((x) => !x.stuck));) {
        const before = seen.get(e.name) || 0; let r; try { r = await send(e); answered(true); } catch (x) { if (network(x)) { answered(false); break; } r = { stuck: 'refused', error: x.message }; }
        if (r.done) { await settled(e, r.done, before); if (!outbox.length) sentAt = now(); } else if (outbox.includes(e)) { Object.assign(e, r); await store.put('outbox', okey(e), e); }
        tell();
      }
    })().catch(() => {}).finally(() => { sending = null; }));
  }
  // A person decides about a record that both sides changed: 'mine' or 'theirs'.
  async function resolve(k, choice) {
    const e = outbox.find((x) => `${x.name}/${x.id}` === k); if (!e) return;
    if (choice === 'mine') { if (e.stuck === 'gone') e.base = null; for (const x of ['stuck', 'paths', 'theirs', 'error']) delete e[x]; e.force = true; await store.put('outbox', okey(e), e); tell(); await flush(); } else { outbox = outbox.filter((x) => x !== e); await store.del('outbox', okey(e)); show(e.name); tell(); }
  }
  // What was refused is tried once more, all of it: a game needs its report to be there first.
  async function retry() { for (const e of outbox.filter((x) => x.stuck === 'refused')) { delete e.stuck; delete e.error; await store.put('outbox', okey(e), e); } tell(); await flush(); }
  // Back again? The browser says so when the network returns; where it is connected but nothing answers, ask every 20 seconds.
  const again = () => { if (online() && (failing || outbox.some((e) => !e.stuck))) { if (failing) raw.refresh?.(); flush(); } };
  if (typeof window !== 'undefined') { window.addEventListener('online', () => { tell(); flush(); }); window.addEventListener('offline', () => tell()); setInterval(again, 20000); }

  const wrapCollection = (name) => {
    const c = raw.collection(name); if (PRIVATE.has(name) || HEAVY.has(name)) return c;
    const doc = (id) => ({ set: (d, expected) => save(name, id, d, expected, () => c.doc(id).set(d, expected)) });
    return { ...c, doc, add: async (d) => { const id = newId(); await doc(id).set(d); return { id }; }, onSnapshot: (next, fail) => listen(name, (ok, no) => c.onSnapshot((s) => ok(s.docs.map((x) => ({ id: x.id, data: x.data() }))), no), (docs) => next(snap(docs)), fail) };
  };
  const wrapDoc = (path) => {
    const d = raw.doc(path); const [, id] = path.split('/'); const one = (docs) => { const x = docs[0]; return { id, exists: !!x, data: () => x?.data }; };
    return { ...d, set: (x) => save(path, id, x, undefined, () => d.set(x)), onSnapshot: (next, fail) => listen(path, (ok, no) => d.onSnapshot((s) => ok(s.data() ? [{ id, data: s.data() }] : []), no), (docs) => next(one(docs)), fail) };
  };
  return { ...raw, collection: (name) => (name === 'config' ? { doc: (id) => wrapDoc(`config/${id}`) } : wrapCollection(name)), doc: wrapDoc,
    offline: { state, ready, flush, again, resolve, retry, listen: (f) => { listeners.add(f); f(state()); return () => listeners.delete(f); },
      justHeld: () => now() - heldAt < 1500,                                // the save that has just finished waits on this device
      close: () => { closed = true; },                                      // signing out: nothing is written to the device any more
      copies: async () => (await store.keys('copies')).length } };
}
