// A scrim report of PUBG Mobile, eFootball and CS2 on the website: the matches give the totals, boxes that do not apply
// stay out of sight, and the number of taps and typed characters stays small.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { backend, device, coach, sleep } from '../helpers/web_device.js';

before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) }); });
const plain = (x) => JSON.parse(JSON.stringify(x));
async function start(title, tab) {
  const B = backend(); B.addUser({ ...coach, titles: [title] }); const p = await device(B, coach).open(`#${tab}`); const fid = title.replace(/\W+/g, '_'); assert.ok(await p.until(() => p.d.getElementById(`rp-${fid}-rows`)));
  const n = { fields: 0, chars: 0, taps: 0 };
  return { B, p, fid, n, type: (id, v) => { n.fields++; n.chars += String(v).length; p.set(id, String(v)); }, tap: async (s) => { n.taps++; await p.click(s); }, row: (i, k) => `rpr-${fid}-${i}-${k}`, add: async () => { n.taps++; await p.click(`[data-rr-add="${fid}"]`); },
    finish: async () => { n.fields += 2; p.set(`rp-${fid}-partner`, 'Partner X'); p.set(`rp-${fid}-adjust`, 'One change'); n.taps++; await p.click(`[data-report-save="${title}"]`); assert.ok(await p.until(() => B.tables.scrim_reports.length === 1), p.d.getElementById(`rpMsg-${fid}`)?.textContent); return plain(B.tables.scrim_reports[0].data); } };
}
test('PUBG Mobile: four matches are two numbers each; points, places and wins are counted', async () => {
  const t = await start('PUBG Mobile', 'pubgm-reports'); assert.equal(t.p.d.querySelector('.rptot').open, false);
  for (const [i, [place, kills]] of [[1, 8], [9, 2], [3, 5], [16, 0]].entries()) { if (i) await t.add(); t.type(t.row(i, 'place'), place); t.type(t.row(i, 'kills'), kills); }
  const r = await t.finish(); assert.deepEqual([r.result.played, r.result.points, r.result.wins], [4, 30, 1]); assert.equal(r.rows.length, 4); assert.ok(t.n.fields <= 10 && t.n.taps <= 4 && t.n.chars <= 10, JSON.stringify(t.n)); t.p.close();
});
test('eFootball: penalties are asked only after a shoot-out, and go when it was none', async () => {
  const t = await start('eFootball', 't-efootball-reports'); const box = (k) => t.p.d.getElementById(t.row(0, k)).closest('label'); assert.equal(box('penUs').hidden, true);
  t.type(t.row(0, 'us'), 1); t.type(t.row(0, 'them'), 1); t.p.set(t.row(0, 'extra'), 'pk'); assert.equal(box('penUs').hidden, false); t.type(t.row(0, 'penUs'), 4); t.type(t.row(0, 'penThem'), 3);
  await t.add(); assert.equal(box('penUs').hidden, false, 'still there after the page is drawn again'); assert.equal(t.p.d.getElementById(t.row(0, 'penUs')).value, '4');
  t.p.set(t.row(0, 'extra'), ''); assert.equal(box('penUs').hidden, true); assert.equal(t.p.d.getElementById(t.row(0, 'penUs')).value, ''); t.p.set(t.row(0, 'extra'), 'pk'); t.type(t.row(0, 'penUs'), 4); t.type(t.row(0, 'penThem'), 3);
  t.type(t.row(1, 'us'), 0); t.type(t.row(1, 'them'), 2); const r = await t.finish(); assert.deepEqual([r.result.won, r.result.lost], [1, 1]); t.p.close();
});
test('CS2: two maps; only the total known is still possible', async () => {
  let t = await start('CS2', 't-cs2-reports'); t.type(t.row(0, 'map'), 'Mirage'); t.type(t.row(0, 'us'), 13); t.type(t.row(0, 'them'), 9); await t.add(); t.type(t.row(1, 'map'), 'Nuke'); t.type(t.row(1, 'us'), 10); t.type(t.row(1, 'them'), 13);
  let r = await t.finish(); assert.deepEqual([r.result.won, r.result.lost], [1, 1]); t.p.close();
  t = await start('CS2', 't-cs2-reports'); t.p.set('rp-CS2-won', '2'); t.p.set('rp-CS2-lost', '1'); await sleep(50); r = await t.finish(); assert.deepEqual([r.result.won, r.result.lost], [2, 1]); t.p.close();
});
