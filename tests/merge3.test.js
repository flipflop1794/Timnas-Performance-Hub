// V1.65 joining what was typed without a connection with what colleagues saved meanwhile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge3, same } from '../src/core/merge3.js';

test('what only one side changed is kept', () => {
  const base = { id: 'm1', done: { R1: { by: 'A', at: '1' } }, result: null, time: '14:00' };
  const mine = { ...base, done: { ...base.done, R2: { by: 'A', at: '2' } } }; const theirs = { ...base, time: '15:00', done: { R1: { by: 'A', at: '1' }, R3: { by: 'B', at: '3' } } };
  const r = merge3(base, mine, theirs); assert.deepEqual(r.conflicts, []); assert.deepEqual(r.value, { id: 'm1', result: null, time: '15:00', done: { R1: { by: 'A', at: '1' }, R3: { by: 'B', at: '3' }, R2: { by: 'A', at: '2' } } });
  assert.deepEqual(merge3(base, base, theirs).value, theirs); assert.deepEqual(merge3(base, mine, base).value, mine);
});
test('a tick taken back here stays taken back, one taken back there too', () => {
  const base = { done: { R1: { by: 'A', at: '1' }, R2: { by: 'A', at: '2' }, R3: { by: 'A', at: '3' } } };
  const r = merge3(base, { done: { R2: base.done.R2, R3: base.done.R3 } }, { done: { R1: base.done.R1, R3: base.done.R3 } }); assert.deepEqual(Object.keys(r.value.done), ['R3']); assert.deepEqual(r.conflicts, []);
});
test('entries of a list are joined, a changed entry is merged inside', () => {
  const g = (n, at, x = {}) => ({ game: n, at, adjust: `a${n}`, applied: null, ...x }); const base = { games: [g(1, 't1')] };
  const r = merge3(base, { games: [g(1, 't1', { applied: true }), g(2, 't2')] }, { games: [g(1, 't1'), g(2, 't3')] }); assert.deepEqual(r.conflicts, []); assert.deepEqual(r.value.games.map((x) => [x.at, x.applied]), [['t1', true], ['t3', null], ['t2', null]]);
  assert.deepEqual(merge3({ xs: [{ id: 'a' }, { id: 'b' }] }, { xs: [{ id: 'b' }] }, { xs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }).value.xs.map((x) => x.id), ['b', 'c']);
});
test('two answers to the same question are a conflict; who and when are not', () => {
  const base = { result: null, by: 'A', at: '2026-01-01T10:00' }; const mine = { result: { result: 'won', score: '2-1', by: 'A', at: '2026-01-01T12:00' }, by: 'A', at: '2026-01-01T12:00' }; const theirs = { result: { result: 'won', score: '2-0', by: 'B', at: '2026-01-01T11:00' }, by: 'B', at: '2026-01-01T11:00' };
  const r = merge3(base, mine, theirs); assert.deepEqual(r.conflicts, ['result.score']); assert.equal(r.value.result.score, '2-0'); assert.equal(merge3(base, mine, theirs, { prefer: 'mine' }).value.result.score, '2-1'); assert.equal(r.value.at, '2026-01-01T12:00'); assert.equal(r.value.by, 'A');
  assert.deepEqual(merge3({ t: 'x' }, { t: 'mine' }, { t: 'theirs' }).conflicts, ['t']); assert.deepEqual(merge3(null, { a: 1 }, { a: 1 }).conflicts, []);
});
test('lists of plain words are one answer', () => { assert.deepEqual(merge3({ m: ['a'] }, { m: ['a', 'b'] }, { m: ['a', 'c'] }).conflicts, ['m']); assert.ok(same({ a: undefined, b: [1, { c: null }] }, { b: [1, { c: undefined }] })); });
