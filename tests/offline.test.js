// V1.65 the offline layer over the real data layer and a stand-in database: what is typed without a connection waits,
// is shown, is joined with what colleagues saved, and is never lost or doubled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore, offlineDb, rememberPerson, lastPerson, wipe, PRIVATE } from '../src/web/offline.js';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
// A small raw layer with a switch for the connection.
function backend() {
  const T = {}; let v = 0; const net = { on: true, asked: 0 }; const subs = [];
  const off = () => { if (!net.on) { const e = new Error('Not saved: no connection. What you typed is still here; try again.'); e.code = 'network'; throw e; } net.asked++; };
  const table = (n) => (T[n] ||= new Map()); const put = (n, id, data) => { table(n).set(id, { data: structuredClone(data), version: `v${++v}` }); subs.filter((s) => s.n === n).forEach((s) => s.load()); };
  const raw = {
    collection: (n) => ({ doc: (id) => ({ set: async (d) => { off(); put(n, id, d); } }),
      onSnapshot(next, fail) { const load = async () => { try { off(); next({ docs: [...table(n)].map(([id, r]) => ({ id, exists: true, data: () => structuredClone(r.data) })) }); } catch (e) { fail?.(e); } }; const s = { n, load }; subs.push(s); load(); return () => subs.splice(subs.indexOf(s), 1); } }),
    doc: (p) => ({ set: async (d) => { off(); put(p, 'x', d); }, onSnapshot(next, fail) { const load = async () => { try { off(); const r = table(p).get('x'); next({ id: p, exists: !!r, data: () => r && structuredClone(r.data) }); } catch (e) { fail?.(e); } }; const s = { n: p, load }; subs.push(s); load(); return () => {}; } }),
    pull: async (n, id) => { off(); const r = table(n).get(n.startsWith('config/') ? 'x' : id); return r ? structuredClone(r) : null; },
    push: async (n, id, d, version) => { off(); const k = n.startsWith('config/') ? 'x' : id; const r = table(n).get(k); if ((r?.version || undefined) !== version) { const e = new Error('changed'); e.code = 'conflict'; throw e; } put(n, k, d); },
  };
  return { raw, T: table, net, put, reload: () => subs.forEach((s) => s.load()) };
}
const open = (B, store, x = {}) => offlineDb(B.raw, { store, uid: 'u1', online: () => B.net.on, wait: 20, later: (f) => setTimeout(f, 1), ...x });
const see = (db, n) => { const S = { docs: null, err: null, n: 0 }; db.collection(n).onSnapshot((s) => { S.docs = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); S.n++; }, (e) => { S.err = e; }); return S; };
const M = (x = {}) => ({ id: 'WM1', opponent: 'Contoh', done: {}, games: [], result: null, ...x });

test('opened without a connection: the records of the last visit are there, and it is said how old they are', async () => {
  const B = backend(); const store = memoryStore(); B.put('wec_matches', 'WM1', M()); const a = open(B, store); see(a, 'wec_matches'); await tick(20);
  B.net.on = false; const b = open(B, store); const s = see(b, 'wec_matches'); await tick(20);
  assert.equal(s.docs.WM1.opponent, 'Contoh'); assert.equal(s.err, null); const st = b.offline.state(); assert.equal(st.offline, true); assert.ok(st.since > Date.now() - 5000);
});
test('without a copy the failure is said, not an empty list', async () => { const B = backend(); B.net.on = false; const s = see(open(B, memoryStore()), 'vods'); await tick(40); assert.equal(s.docs, null); assert.equal(s.err.code, 'network'); });
test('nothing private is ever kept on the device', async () => {
  const B = backend(); const store = memoryStore(); const db = open(B, store); for (const n of PRIVATE) { B.put(n, 'x', { id: 'x' }); see(db, n); } await tick(30); assert.deepEqual(await store.keys('copies'), []);
  B.net.on = false; await assert.rejects(db.collection('support_reports').doc('r').set({ id: 'r' }), { code: 'network' }); assert.deepEqual(await store.keys('outbox'), []);
});
test('a tick typed offline is shown at once, sent later, and a colleague’s tick stays', async () => {
  const B = backend(); const store = memoryStore(); B.put('wec_matches', 'WM1', M()); const db = open(B, store); const s = see(db, 'wec_matches'); await tick(20);
  B.net.on = false; await db.collection('wec_matches').doc('WM1').set(M({ done: { R1: { by: 'A', at: '1' } } })); assert.equal(db.offline.justHeld(), true); assert.equal(s.docs.WM1.done.R1.by, 'A'); assert.equal(db.offline.state().waiting, 1);
  await db.collection('wec_matches').doc('WM1').set(M({ done: { R1: { by: 'A', at: '1' }, R2: { by: 'A', at: '2' } } })); assert.equal(db.offline.state().waiting, 1);
  B.net.on = true; B.put('wec_matches', 'WM1', M({ done: { R9: { by: 'B', at: '3' } } })); await tick(30);
  assert.deepEqual(Object.keys(B.T('wec_matches').get('WM1').data.done).sort(), ['R1', 'R2', 'R9']); assert.equal(db.offline.state().waiting, 0); assert.deepEqual(await store.keys('outbox'), []); assert.deepEqual(Object.keys(s.docs.WM1.done).sort(), ['R1', 'R2', 'R9']);
});
test('the device is closed in between: what was typed is still there, shown and sent', async () => {
  const B = backend(); const store = memoryStore(); B.put('wec_matches', 'WM1', M()); see(open(B, store), 'wec_matches'); await tick(20); B.net.on = false;
  await open(B, store).collection('wec_matches').doc('WM1').set(M({ result: { result: 'won', score: '2-1', by: 'A', at: '5' } }));
  const c = open(B, store); const s = see(c, 'wec_matches'); await tick(20); assert.equal(s.docs.WM1.result.score, '2-1');
  B.net.on = true; await c.offline.flush(); assert.equal(B.T('wec_matches').get('WM1').data.result.score, '2-1');
});
test('two answers to the same question: nothing is overwritten, a person decides', async () => {
  const B = backend(); const store = memoryStore(); B.put('wec_matches', 'WM1', M()); const db = open(B, store); const s = see(db, 'wec_matches'); await tick(20); B.net.on = false;
  await db.collection('wec_matches').doc('WM1').set(M({ result: { result: 'won', score: '2-1', by: 'A', at: '5' } })); B.net.on = true; B.put('wec_matches', 'WM1', M({ result: { result: 'won', score: '2-0', by: 'B', at: '4' } })); await tick(30);
  assert.equal(B.T('wec_matches').get('WM1').data.result.score, '2-0'); const [x] = db.offline.state().stuck; assert.equal(x.why, 'conflict'); assert.deepEqual(x.paths, ['result.score']); assert.equal(x.theirs.result.score, '2-0'); assert.equal(x.mine.result.score, '2-1');
  await db.offline.resolve('wec_matches/WM1', 'mine'); assert.equal(B.T('wec_matches').get('WM1').data.result.score, '2-1'); assert.equal(db.offline.state().stuck.length, 0); await tick(10); assert.equal(s.docs.WM1.result.score, '2-1');
});
test('keep theirs: the local change is let go and theirs is shown', async () => {
  const B = backend(); const store = memoryStore(); B.put('partners', 'p', { id: 'p', name: 'X' }); const db = open(B, store); const s = see(db, 'partners'); await tick(20); B.net.on = false; await db.collection('partners').doc('p').set({ id: 'p', name: 'mine' }); B.net.on = true; B.put('partners', 'p', { id: 'p', name: 'theirs' }); await tick(30);
  await db.offline.resolve('partners/p', 'theirs'); await tick(5); assert.equal(s.docs.p.name, 'theirs'); assert.deepEqual(await store.keys('outbox'), []); assert.equal(B.T('partners').get('p').data.name, 'theirs');
});
test('a new report is sent once, also when the first answer got lost', async () => {
  const B = backend(); const store = memoryStore(); const db = open(B, store); see(db, 'scrim_reports'); await tick(20); const c = B.raw.collection; let lost = true;
  B.raw.collection = (n) => { const x = c(n); return { ...x, doc: (id) => ({ set: async (d) => { await x.doc(id).set(d); if (lost) { lost = false; const e = new Error('no connection'); e.code = 'network'; throw e; } } }) }; };
  const db2 = open(B, memoryStore()); see(db2, 'scrim_reports'); await tick(20); await db2.collection('scrim_reports').doc('R1').set({ id: 'R1', worked: 'x' }); await tick(30); assert.equal(B.T('scrim_reports').size, 1); assert.equal(db2.offline.state().waiting, 0); assert.equal(db2.offline.state().stuck.length, 0);
});
test('an edit of a sent report, and anything the hub does not hold back, still fails openly', async () => {
  const B = backend(); const db = open(B, memoryStore()); see(db, 'scrim_reports'); await tick(10); B.net.on = false;
  await assert.rejects(db.collection('scrim_reports').doc('R1').set({ id: 'R1', _edit: true }), { code: 'network' }); await assert.rejects(db.collection('draft_books').doc('b').set({}), { code: 'network' }); await assert.rejects(db.collection('rivals').doc('l').set({ kind: 'live' }), { code: 'network' });
});
test('a refusal by the database is kept with its reason and can be let go', async () => {
  const B = backend(); const store = memoryStore(); const db = open(B, store); see(db, 'vods'); await tick(10); B.net.on = false; await db.collection('vods').doc('v').set({ id: 'v' }); const p = B.raw.push; B.raw.push = async () => { const e = new Error('You don\'t have permission'); e.code = 'permission_denied'; throw e; }; B.net.on = true; await db.offline.flush();
  assert.equal(db.offline.state().stuck[0].why, 'refused'); assert.match(db.offline.state().stuck[0].error, /permission/); await db.offline.resolve('vods/v', 'theirs'); assert.equal(db.offline.state().stuck.length, 0); B.raw.push = p;
});
test('no permission shows as such: nothing changed at the database, and still not saved', async () => {
  const B = backend(); const store = memoryStore(); B.put('vods', 'v', { id: 'v', n: 1 }); const db = open(B, store); see(db, 'vods'); await tick(20); B.net.on = false; await db.collection('vods').doc('v').set({ id: 'v', n: 2 });
  const p = B.raw.push; B.raw.push = async () => { const e = new Error('changed'); e.code = 'conflict'; throw e; }; B.net.on = true; await db.offline.flush(); const [x] = db.offline.state().stuck; assert.equal(x.why, 'refused'); assert.match(x.error, /permission/);
  B.raw.push = p; await db.offline.retry(); assert.equal(B.T('vods').get('v').data.n, 2); assert.equal(db.offline.state().stuck.length, 0);
});
test('connected, but no answer comes: after a while it counts as no connection, and a save waits on the device', async () => {
  const B = backend(); const store = memoryStore(); B.put('vods', 'v', { id: 'v', n: 1 }); see(open(B, store), 'vods'); await tick(20); const c = B.raw.collection; const never = new Promise(() => {});
  B.raw.collection = (n) => ({ ...c(n), onSnapshot: () => () => {}, doc: () => ({ set: () => never }) }); const db = open(B, store, { online: () => true, slow: 40, patience: 30 }); const s = see(db, 'vods'); await tick(30); assert.equal(s.docs.v.n, 1); assert.equal(db.offline.state().offline, false);
  await tick(30); assert.equal(db.offline.state().offline, true); await db.collection('vods').doc('v').set({ id: 'v', n: 2 }); assert.equal(s.docs.v.n, 2); assert.equal(db.offline.state().waiting, 1); await db.offline.flush(); assert.equal(B.T('vods').get('v').data.n, 2);
});
test('two tabs: the one that sends an older change does not delete a newer one', async () => {
  const B = backend(); const store = memoryStore(); B.put('vods', 'v', { id: 'v', n: 1 }); const a = open(B, store); see(a, 'vods'); await tick(20); B.net.on = false; await a.collection('vods').doc('v').set({ id: 'v', n: 2 }); const b = open(B, store); see(b, 'vods'); await tick(10); await a.collection('vods').doc('v').set({ id: 'v', n: 3 });
  B.net.on = true; await b.offline.flush(); assert.equal((await store.keys('outbox')).length, 0); assert.equal(B.T('vods').get('v').data.n, 3);
});
test('changed again while the first change is being sent: no conflict with oneself, the last word counts', async () => {
  const B = backend(); const store = memoryStore(); B.put('vods', 'v', { id: 'v', n: 1 }); const db = open(B, store); see(db, 'vods'); await tick(20); B.net.on = false; await db.collection('vods').doc('v').set({ id: 'v', n: 2 });
  const p = B.raw.push; let go; B.raw.push = async (...a) => { await new Promise((ok) => { go = ok; }); return p(...a); }; B.net.on = true; const f = db.offline.flush(); await tick(5); await db.collection('vods').doc('v').set({ id: 'v', n: 3 }); go(); B.raw.push = p; await f;
  assert.equal(B.T('vods').get('v').data.n, 3); assert.deepEqual([db.offline.state().waiting, db.offline.state().stuck.length], [0, 0]); assert.deepEqual(await store.keys('outbox'), []);
});
test('runbooks (a settings document) wait and join the same way', async () => {
  const B = backend(); const store = memoryStore(); B.put('config/runbooks', 'x', { runbooks: { MLBB: [{ id: 'R1', t: 0 }] } }); const db = open(B, store); let seen; db.doc('config/runbooks').onSnapshot((d) => { seen = d.data(); }); await tick(20); B.net.on = false;
  await db.doc('config/runbooks').set({ runbooks: { MLBB: [{ id: 'R1', t: 0 }, { id: 'R2', t: 5 }] } }); assert.equal(seen.runbooks.MLBB.length, 2); B.net.on = true; B.put('config/runbooks', 'x', { runbooks: { MLBB: [{ id: 'R1', t: 0 }], CS2: [{ id: 'R1', t: 1 }] } }); await tick(30);
  const d = B.T('config/runbooks').get('x').data.runbooks; assert.equal(d.MLBB.length, 2); assert.equal(d.CS2.length, 1);
});
test('one person per device: the next one finds nothing of the first, and signing out empties it', async () => {
  const s = memoryStore(); await rememberPerson(s, 'u1', { me: { name: 'A' } }); await s.put('copies', 'u1|vods', { at: Date.now(), docs: [] }); await rememberPerson(s, 'u2', { me: { name: 'B' } }); assert.deepEqual(await s.keys('copies'), []); assert.equal((await lastPerson(s)).uid, 'u2');
  assert.equal(await lastPerson(s, Date.now() + 31 * 864e5), null); await wipe(s); assert.equal(await lastPerson(s), null);
});

// Found by a review before V1.65 went live: four ways in which a colleague's work could be overwritten or a note lost.
test('shown from the copy while the database is slow: a tap is joined with the newest record, never written over it', async () => {
  const B = backend(); const store = memoryStore(); B.put('wec_matches', 'WM1', M()); B.put('cycle', 'O1', { id: 'O1', v: 1 }); const a = open(B, store); see(a, 'wec_matches'); see(a, 'cycle'); await tick(20); a.offline.close();
  B.put('wec_matches', 'WM1', M({ result: { score: '2-0', by: 'B' }, done: { R3: { by: 'B', at: '1' } } })); B.put('cycle', 'O1', { id: 'O1', v: 2 });
  const slow = { ...B.raw, collection: (n) => { const c = B.raw.collection(n); return { ...c, onSnapshot: (next, fail) => c.onSnapshot((s) => setTimeout(() => next(s), 150), fail) }; } };
  const db = offlineDb(slow, { store, uid: 'u1', online: () => true, wait: 10, later: (f) => setTimeout(f, 1) }); const s = see(db, 'wec_matches'); see(db, 'cycle'); await tick(40); assert.equal(s.docs.WM1.result, null, 'the old copy is on the screen');
  await assert.rejects(db.collection('cycle').doc('O1').set({ id: 'O1', v: 9 }), /still loading/); assert.equal(B.T('cycle').get('O1').data.v, 2);
  await db.collection('wec_matches').doc('WM1').set(M({ done: { R1: { by: 'A', at: '2' } } })); await tick(40);
  const now = B.T('wec_matches').get('WM1').data; assert.equal(now.result.score, '2-0'); assert.deepEqual(Object.keys(now.done).sort(), ['R1', 'R3']); assert.equal(db.offline.state().waiting, 0);
  await tick(200); await db.collection('cycle').doc('O1').set({ id: 'O1', v: 9 }); assert.equal(B.T('cycle').get('O1').data.v, 9, 'once the answer is here, it is saved as usual');
});
test('after sending, the page stands on the joined record, so the next tap does not undo a colleague', async () => {
  const B = backend(); const store = memoryStore(); B.put('wec_matches', 'WM1', M()); let mute = false; const quiet = { ...B.raw, collection: (n) => { const c = B.raw.collection(n); return { ...c, onSnapshot: (next, fail) => c.onSnapshot((s) => { if (!mute) next(s); }, fail) }; } };
  const db = offlineDb(quiet, { store, uid: 'u1', online: () => B.net.on, wait: 20, later: (f) => setTimeout(f, 1) }); const s = see(db, 'wec_matches'); await tick(20); mute = true;   // no reload arrives
  B.net.on = false; await db.collection('wec_matches').doc('WM1').set(M({ done: { R1: { by: 'A', at: '1' } } })); B.net.on = true; B.put('wec_matches', 'WM1', M({ time: '16:00', done: { R3: { by: 'B', at: '1' } } }));
  await db.offline.flush(); assert.equal(s.docs.WM1.time, '16:00'); assert.deepEqual(Object.keys(s.docs.WM1.done).sort(), ['R1', 'R3']);
});
test('a correction to a report cannot wait on the device: without a connection it is refused, not swallowed', async () => {
  const B = backend(); const db = open(B, memoryStore()); B.put('scrim_reports', 'R1', { id: 'R1', notes: [] }); see(db, 'scrim_reports'); await tick(20); B.net.on = false;
  await assert.rejects(db.collection('scrim_reports').doc('R1').set({ id: 'R1', notes: [{ text: 'It was 3-1', by: 'A' }] }), { code: 'network' }); assert.equal(db.offline.state().waiting, 0);
});
test('after signing out nothing is copied to the device any more', async () => {
  const B = backend(); const store = memoryStore(); B.put('vods', 'V1', { id: 'V1' }); const db = open(B, store, { later: (f) => setTimeout(f, 30) }); see(db, 'vods'); await tick(10); db.offline.close(); await wipe(store); await tick(60); assert.deepEqual(await store.keys('copies'), []);
});
