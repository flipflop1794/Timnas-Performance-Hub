import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catchUp } from '../src/core/catch_up.js';
import { gameMoments, rowMoments, notesOf, momentNote } from '../src/core/moments.js';
import { lazyPart } from '../src/hub/lazy.js';

const F = { headline: '', lines: {}, attention: ['', '', ''] };
test('two people in one form: lines only one side changed are kept', () => {
  assert.deepEqual(catchUp(F, { ...F, headline: 'mine' }, { ...F, lines: { MLBB: 'theirs' }, attention: ['a', '', ''] }), { value: { headline: 'mine', lines: { MLBB: 'theirs' }, attention: ['a', '', ''] }, clashes: [] });
  assert.equal(catchUp({ ...F, headline: 'old' }, { ...F, headline: '' }, { ...F, headline: 'old' }).value.headline, '', 'an emptied line stays empty');
});
test('both wrote in the same line: the other text moves to a free line, or is reported', () => {
  assert.deepEqual(catchUp(F, { ...F, attention: ['mine', '', ''] }, { ...F, attention: ['theirs', '', ''] }), { value: { ...F, attention: ['mine', 'theirs', ''] }, clashes: [] });
  assert.deepEqual(catchUp(F, { ...F, headline: 'm', attention: ['1', '2', '3'] }, { ...F, headline: 't', attention: ['x', '', ''] }).clashes, ['t', 'x']);
});
test('a line I emptied is no free line; one entry completed by two people stays one', () => {
  const f = { change: [{ text: 'Hotel', who: '', by: '' }, { text: '', who: '', by: '' }], worked: ['a', '', ''] };
  assert.deepEqual(catchUp(f, { ...f, worked: ['', '', ''] }, { ...f, worked: ['b', '', ''] }), { value: { ...f, worked: ['', 'b', ''] }, clashes: [] });
  const r = catchUp(f, { ...f, change: [{ text: 'Hotel', who: 'Ani', by: '' }, f.change[1]] }, { ...f, change: [{ text: 'Hotel', who: '', by: '2027-01-10' }, f.change[1]] }); assert.deepEqual(r, { value: { ...f, change: [{ text: 'Hotel', who: 'Ani', by: '2027-01-10' }, f.change[1]] }, clashes: [] });
});
test('key moments: a correction can take one away, and notes do not slip to another game', () => {
  const v1 = { id: 'G1', moments: { lord1: 'us', tower1: 'us' } }; const by = (...g) => Object.fromEntries(g.map((x) => [x.id, x]));
  const v2 = { id: 'G2', supersedes: 'G1', moments: { tower1: 'us' } }; assert.deepEqual(gameMoments(v2, by(v1, v2), []), { tower1: 'us' });
  const v3 = { id: 'G3', supersedes: 'G1' }; assert.deepEqual(gameMoments(v3, by(v1, v3), []), v1.moments, 'a correction that does not speak of them keeps them');
  const n = momentNote({ title: 'MLBB', ref: 'R#2', moments: { lord1: 'us' }, by: 'Coach' }, new Date('2026-12-20T10:00:00Z')); const r = { id: 'R', rows: [{}, {}] };
  assert.deepEqual(rowMoments(r, 2, [n]), { lord1: 'us' }); const taken = { ...r, momentsIn: notesOf('R', [n]) }; assert.deepEqual(rowMoments(taken, 2, [n]), {});
  const late = { ...n, at: '2026-12-20T11:00:00Z' }; assert.deepEqual(rowMoments({ ...taken, editedAt: '2026-12-21T10:00:00Z' }, 2, [late]), { lord1: 'us' }, 'noted while the report was being corrected: still counts');
});
test('a part being fetched quietly still draws the page that waits for it, also when it fails', async () => {
  for (const ok of [true, false]) { let drawn = 0; const p = lazyPart(() => new Promise((y, n) => setTimeout(ok ? () => y({}) : n, 10)), () => drawn++); p.warm(); p.now(); p.now(); await new Promise((r) => setTimeout(r, 40)); assert.equal(drawn, 1); assert.equal(p.ready(), ok); assert.equal(p.failed(), !ok); }
});
