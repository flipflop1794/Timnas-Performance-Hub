// V1.65 a video link with its minute: reading what people paste, one record per game, and the way from a finding to the clip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seconds, clock, readVideo, videoAt, canJump, readStarts, readTimes, gameVideo, ownVideos } from '../src/core/video.js';
import { videosOf, videoOf, clipOf, knownAt, clipsFor, clipsOf, LEAD } from '../src/core/clips.js';
import { gameModel, patterns } from '../src/core/game_model.js';
import { ownVod, addMark, vodThemes } from '../src/core/analyst.js';
import { tagsOf } from '../src/core/weakness.js';
import { clipsOn } from '../src/core/athlete.js';

test('times as people type them, and as links carry them', () => {
  assert.deepEqual(['1:02:30', '62:30', '9:40', '0:05', '1h2m30s', '12m30s', '750', '750s', '1.02.30'].map(seconds), [3750, 3750, 580, 5, 3750, 750, 750, 750, 3750]);
  assert.equal(seconds(''), null); assert.equal(seconds(null), null); for (const x of ['abc', '9:4x', '-3', '1:2:3:4', '9:99']) assert.ok(Number.isNaN(seconds(x)), x);
  assert.deepEqual([3750, 580, 5, 0].map(clock), ['1:02:30', '9:40', '0:05', '0:00']);
});

test('a pasted link: every form of YouTube is one address, the time is read and taken out, tracking goes', () => {
  const yt = 'https://www.youtube.com/watch?v=abcDEF12345';
  for (const x of ['https://youtu.be/abcDEF12345?si=XyZ&t=90', 'youtu.be/abcDEF12345?t=90', 'https://www.youtube.com/live/abcDEF12345?feature=share&t=1m30s', 'https://m.youtube.com/watch?v=abcDEF12345&list=PL1&index=3&t=90s', 'http://www.youtube.com/watch?v=abcDEF12345&start=90']) assert.deepEqual(readVideo(x), { url: yt, start: 90, jumps: true }, x);
  assert.deepEqual(readVideo(`  ${yt}  `), { url: yt, start: null, jumps: true });
  assert.deepEqual(readVideo('https://www.twitch.tv/videos/123456?t=1h2m30s'), { url: 'https://www.twitch.tv/videos/123456', start: 3750, jumps: true });
  assert.deepEqual(readVideo('https://drive.google.com/file/d/1AbC/view?usp=sharing&t=5m8s'), { url: 'https://drive.google.com/file/d/1AbC/view', start: 308, jumps: true });
  assert.equal(readVideo('https://drive.google.com/file/d/1AbC/view?resourcekey=0-x').url, 'https://drive.google.com/file/d/1AbC/view?resourcekey=0-x', 'a key the file needs stays');
  assert.deepEqual(readVideo('https://www.facebook.com/watch/live/?v=99'), { url: 'https://www.facebook.com/watch/live/?v=99', start: null, jumps: false });
  for (const x of ['', 'game 2 at 12:30', 'javascript:alert(1)', 'ftp://x.y/z', 'https://', 'file:///c/x.mp4', 'https://a b.com']) assert.throws(() => readVideo(x), /A full video link/, x);
  assert.throws(() => readVideo(`https://x.example/${'a'.repeat(700)}`), /too long/);
});

test('the link opens at the second, where the player can', () => {
  assert.equal(videoAt('https://www.youtube.com/watch?v=a', 750), 'https://www.youtube.com/watch?v=a&t=750'); assert.equal(videoAt('https://www.twitch.tv/videos/1', 3750), 'https://www.twitch.tv/videos/1?t=1h2m30s');
  assert.equal(videoAt('https://drive.google.com/file/d/1/view', 308), 'https://drive.google.com/file/d/1/view?t=5m8s'); assert.equal(videoAt('https://vimeo.com/9', 65), 'https://vimeo.com/9#t=65s'); assert.equal(videoAt('https://x.example/scrim.mp4', 65), 'https://x.example/scrim.mp4#t=65');
  assert.equal(videoAt('https://www.facebook.com/watch/?v=1', 65), 'https://www.facebook.com/watch/?v=1'); assert.equal(videoAt('https://www.youtube.com/watch?v=a', 0), 'https://www.youtube.com/watch?v=a'); assert.ok(canJump('https://www.youtube.com/watch?v=a') && !canJump('https://www.facebook.com/watch/?v=1') && !canJump('x'));
});

test('one report, one paste: a link per game, or one link and then only the times', () => {
  const L = 'https://youtu.be/aaaaaaaaaaa';
  assert.deepEqual(readStarts([{ no: 1, text: `${L}?t=65` }, { no: 2, text: '32:10' }, { no: 3, text: '1:04:00' }]).map((x) => [x.no, x.start]), [[1, 65], [2, 1930], [3, 3840]]);
  assert.deepEqual(readStarts([{ no: 1, text: '' }, { no: 2, text: L }]).map((x) => [x.no, x.start]), [[2, 0]]); assert.deepEqual(readStarts([]), []);
  assert.throws(() => readStarts([{ no: 1, text: '12:30' }]), /^Error: Game 1: paste the video link first/); assert.throws(() => readStarts([{ no: 1, text: L }, { no: 2, text: L }], 'Map'), /^Error: Map 2: this is the same moment as map 1/);
  assert.throws(() => readStarts([{ no: 1, text: L }, { no: 2, text: 'soon' }]), /^Error: Game 2: a full video link/);
});

test('minutes of the moments: from the video, inside the game, only for moments that were tapped', () => {
  const m = { turtle1: 'us', lord1: 'them' };
  assert.deepEqual(readTimes('MLBB', { turtle1: '34:20', lord1: 'https://youtu.be/aaaaaaaaaaa?t=2520', gold8: '40:00' }, { start: 1930, moments: m }), { turtle1: 2060, lord1: 2520 });
  assert.throws(() => readTimes('MLBB', { lord1: '9:40' }, { start: 1930, moments: m, at: 'Game 2: ' }), /^Error: Game 2: this time lies outside the game\. Take it from the video/); assert.throws(() => readTimes('MLBB', { lord1: 'late' }, { moments: m }), /12:30/);
});

const report = (i, title = 'MLBB', x = {}) => ({ id: `R-${i}`, title, date: `2026-12-${String(i).padStart(2, '0')}`, createdAt: `2026-12-${String(i).padStart(2, '0')}T12:00:00Z`, partner: 'Tim Contoh', partnerLevel: 'Tier 1 domestic', result: { mode: 'wl', won: 1, lost: 1 }, by: 'x', origin: 'operational', ...x });
const rows = (a, b) => [{ res: 'loss', m: { turtle1: a, lord1: b } }, { res: 'win', m: { turtle1: 'us', lord1: 'us' } }];
const link = (r, no, x = {}) => gameVideo({ title: r.title, report: r, no, url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', start: 1000 * no, by: 'Analis', ...x }, null, new Date('2026-12-20T03:00:00Z'));

test('a game video is one record of the video library: marks stay when the link changes, a retired one is gone from every list', () => {
  const r = report(3); const v = link(r, 2); assert.deepEqual([v.id, v.kind, v.ref, v.event, v.date, v.start, v.marks], ['OV-R-3-2', 'own', 'R-3#2', 'Scrim vs Tim Contoh, game 2', '2026-12-03', 2000, []]);
  const marked = addMark(v, { t: '35:10', player: 'Team', tag: tagsOf('MLBB')[0], note: 'late to the lord', by: 'Analis' }); const again = gameVideo({ title: 'MLBB', report: r, no: 2, url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', start: 5, by: 'Lain' }, marked);
  assert.equal(again.id, v.id); assert.equal(again.marks.length, 1); assert.equal(again.by, 'Analis'); assert.equal(ownVideos([v, { ...link(r, 1), retired: true }, { kind: 'rival', title: 'MLBB' }], 'MLBB').length, 1);
  const own = ownVod({ title: 'MLBB', url: 'https://youtu.be/aaaaaaaaaaa?t=30', event: 'Scrim', date: '2026-12-03', by: 'A' }); assert.deepEqual([own.url, own.start], ['https://www.youtube.com/watch?v=aaaaaaaaaaa', 30]);
  assert.equal(vodThemes([{ ...marked, retired: true }], 'MLBB', '2026-12-10').length, 0); assert.match(vodThemes([marked], 'MLBB', '2026-12-10')[0].clips[0].url, /t=2110$/);
});

test('where a key moment opens: typed first, then the clock of the game, then its earliest time, else the start', () => {
  const r = report(3); const o = { id: 'R-3#1', reportId: 'R-3', no: 1 }; const v = { url: 'https://www.youtube.com/watch?v=a', start: 1000, times: { lord1: 1700 } };
  assert.deepEqual(clipOf('MLBB', o, v, 'lord1'), { href: `https://www.youtube.com/watch?v=a&t=${1700 - LEAD}`, how: 'typed', t: 1700, seek: false }); assert.deepEqual([clipOf('MLBB', o, v, 'gold8').how, clipOf('MLBB', o, v, 'gold8').t], ['clock', 1480], 'the time in the video, not on the clock of the game'); assert.match(clipOf('MLBB', o, v, 'gold8').href, /t=1470$/);
  assert.deepEqual([clipOf('MLBB', o, v, 'turtle1').how, clipOf('MLBB', o, v, 'turtle1').t], ['from', 1120]); assert.deepEqual([knownAt('MLBB', 'gold8'), knownAt('MLBB', 'lord1'), knownAt('CS2', 'p1'), knownAt('eFootball', 'g1')], [true, false, true, false], 'nobody has to type a minute that follows from the start'); assert.equal(clipOf('MLBB', o, v, 'tower1').how, 'start'); assert.equal(clipOf('MLBB', o, null, 'lord1'), null); assert.equal(clipOf('MLBB', o, { url: 'https://www.facebook.com/x', start: 0 }, 'gold8').seek, true);
  // The link of a whole session opens the session and claims no minute; a link for the game goes before it.
  const V = videosOf('MLBB', { reports: [{ ...r, vod: 'https://youtu.be/sssssssssss' }, { ...report(4), vod: 'game 2, minute 12' }], vods: [link(r, 2)] }); assert.equal(V.size, 2); assert.equal(clipOf('MLBB', o, videoOf(V, o), 'gold8').how, 'whole'); assert.equal(videoOf(V, { ...o, id: 'R-3#2', no: 2 }).start, 2000); assert.equal(videoOf(V, { id: 'R-4#1', reportId: 'R-4', no: 1 }), null);
  // The link typed on the check screen of a game, also after the game was corrected.
  const g = (id, x) => ({ id, title: 'MLBB', reportId: 'R-9', gameNo: 1, createdAt: '2026-12-09T10:00:00Z', vod: '', ...x }); assert.equal(videosOf('MLBB', { games: [g('G1', { vod: 'https://youtu.be/ggggggggggg?t=20' })] }).get('R-9#1').start, 20);
});

test('behind a finding of the model: what went wrong first, newest first, and one that worked; nothing without a video', () => {
  const reports = [1, 2, 3, 4, 5, 6].map((i) => report(i, 'MLBB', { rows: rows('them', 'them') })); const vods = [link(reports[5], 1, { times: { lord1: 1650 } }), link(reports[4], 1), link(reports[4], 2), link(reports[0], 1)];
  const model = gameModel('MLBB', { reports }, { asOf: '2026-12-20' }); const V = videosOf('MLBB', { vods, reports }); const f = model.factors.find((x) => x.k === 'lord1'); const c = clipsFor('MLBB', f, model.ours, V);
  assert.deepEqual(c.bad.map((x) => [x.o.id, x.how]), [['R-6#1', 'typed'], ['R-5#1', 'from'], ['R-1#1', 'from']]); assert.deepEqual(c.good.map((x) => x.o.id), ['R-5#2']); assert.equal(c.games, 4); assert.ok(c.bad.every((x) => x.v === -1));
  assert.deepEqual(clipsFor('MLBB', f, model.ours, new Map()), { bad: [], good: [], games: 0 });
  // Deaths, goals and first kills are numbers: the games on the wrong side of the average come first.
  const foot = [1, 2, 3].map((i) => report(i, 'eFootball', { rows: [{ us: i, them: 4 - i }] })); const F = gameModel('eFootball', { reports: foot }, { asOf: '2026-12-20' }); const w = clipsFor('eFootball', F.factors.find((x) => x.k === 'ga'), F.ours, videosOf('eFootball', { vods: foot.map((r) => link(r, 1)) })); assert.equal(w.bad[0].o.them, 2); assert.equal(w.good[0].o.them, 1);
  const cs = [report(1, 'CS2', { rows: [{ map: 'Mirage', us: 5, them: 13, m: { fk: 5, fkl: 2 } }] }), report(2, 'CS2', { rows: [{ map: 'Nuke', us: 13, them: 7, m: { fk: 14, fkl: 3 } }] })]; const C = gameModel('CS2', { reports: cs }, { asOf: '2026-12-20' }); const k = clipsFor('CS2', C.factors.find((x) => x.k === 'fk'), C.ours, videosOf('CS2', { vods: cs.map((r) => link(r, 1)) })); assert.deepEqual([k.bad.map((x) => x.o.id), k.good.map((x) => x.o.id)], [['R-1#1'], ['R-2#1']]);
});

test('behind a pattern: the lost games of a weakness first, the won ones of a strength', () => {
  const reports = Array.from({ length: 12 }, (_, i) => report(i + 1, 'MLBB', { rows: [{ res: 'win' }, { res: i % 4 ? 'loss' : 'win' }] })); const model = gameModel('MLBB', { reports }, { asOf: '2026-12-20' }); const p = patterns(model).find((x) => x.dim === 'game' && x.val === '1'); assert.ok(p?.good);
  const V = videosOf('MLBB', { vods: reports.flatMap((r) => [link(r, 1), link(r, 2)]) }); const good = clipsOf('MLBB', p.ids, model.ours, V, { good: true }); assert.equal(good.length, 3); assert.ok(good.every((x) => x.o.no === 1 && x.o.y === 1)); assert.equal(good[0].o.id, 'R-12#1');
  const lost = clipsOf('MLBB', model.ours.map((o) => o.id), model.ours, V, { good: false, max: 2 }); assert.ok(lost.every((x) => x.o.y === 0)); assert.equal(clipsOf('MLBB', p.ids, model.ours, new Map()).length, 0);
});

test('the athlete page shows what the analyst marked about this player, newest first, a few seconds before the mark', () => {
  const v = (id, date, marks, x = {}) => ({ id, kind: 'own', title: 'MLBB', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', event: `Scrim ${id}`, date, marks, ...x }); const m = (t, player, note = 'n') => ({ t, player, tag: 'x', note, by: 'A' });
  const vods = [v('1', '2026-12-01', [m('12:30', 'Pemain B', 'early'), m('0:03', 'pemain b'), m('5:00', 'Pemain A')]), v('2', '2026-12-05', [m('1:02:30', 'Pemain B', 'late')]), v('3', '2026-12-06', [m('9:00', 'Pemain B')], { retired: true }), v('4', '2026-12-07', [m('9:00', 'Pemain B')], { title: 'CS2' })];
  const c = clipsOn('MLBB', 'Pemain B', vods); assert.deepEqual(c.map((x) => [x.date, x.t]), [['2026-12-05', '1:02:30'], ['2026-12-01', '0:03'], ['2026-12-01', '12:30']]); assert.match(c[0].href, /[?&]t=3745$/); assert.doesNotMatch(c[1].href, /[?&]t=/, 'never before the start'); assert.equal(clipsOn('MLBB', 'Pemain B', vods, { max: 1 }).length, 1); assert.deepEqual(clipsOn('MLBB', 'Pemain C', vods), []);
});
