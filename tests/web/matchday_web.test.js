// A match day of the FIFAe Finals on the website, as the eFootball coach lives it: the opponent is drawn the day before,
// the connection goes in the venue, a wrong result is put right, and everything arrives once it is back.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { backend, device, coach } from '../helpers/web_device.js';

before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) }); });
const NOW = '2027-01-15T00:30:00Z'; const foot = { ...coach, titles: ['eFootball'] };
const match = (x = {}) => ({ id: 'WM-9', title: 'eFootball', event: 'fifae-2026', date: '2027-01-15', time: '13:00', stage: 'Group', opponent: 'TBD', format: 'Bo3', done: {}, games: [], result: null, origin: 'operational', ...x });
const add = (B, m) => B.tables.wec_matches.push({ id: m.id, title: m.title, data: m, created_by: 'u-c', created_at: '2027-01-10T00:00:00Z', updated_by: 'u-c', updated_at: '2027-01-10T00:00:00Z' });
const kept = (B, id = 'WM-9') => JSON.parse(JSON.stringify(B.tables.wec_matches.find((r) => r.id === id).data));

test('opponent, checklist, notes and a corrected result, partly without a connection', async () => {
  const B = backend(); B.addUser(foot); add(B, match()); const D = device(B, foot); const p = await D.open('#today', {}, NOW);
  assert.ok(await p.until(() => /Match today/.test(p.text())), p.text().slice(0, 300)); assert.match(p.text(), /vs not known yet/); assert.match(p.text(), /0 of 10 ready/); assert.doesNotMatch(p.text(), /of 4 scrim reports/); assert.match(p.text(), /FIFAe Finals is on/);
  assert.ok(p.d.querySelector('[data-wm-result="WM-9"]'), 'the result can be entered on My day'); await p.click('[data-mday-open]'); assert.ok(await p.until(() => p.d.querySelector('[data-mday-edit="WM-9"]'))); assert.match(p.text(), /11:00/, 'the clock of T-2h');
  await p.click('[data-mday-edit="WM-9"]'); p.set('weO-WM-9', 'Japan'); p.set('weT-WM-9', '14:00'); await p.click('[data-mday-save="WM-9"]'); assert.ok(await p.until(() => kept(B).opponent === 'Japan')); assert.equal(kept(B).time, '14:00'); assert.match(p.text(), /vs Japan/);
  p.line(false); await p.click('[data-tick="WM-9|R1"]'); await p.click('[data-series="WM-9"]'); assert.ok(await p.until(() => p.d.getElementById('gnSave')));
  p.set('gnW', 'high press'); p.set('gnA', 'keep it'); await p.click('#gnSave'); assert.ok(await p.until(() => p.d.querySelector('[data-mday-note="WM-9|1"]')));
  await p.click('[data-mday-note="WM-9|1"]'); assert.equal(p.d.getElementById('gfW').value, 'high press'); p.set('gfA', 'press later'); await p.click('[data-mday-notesave="WM-9|1"]'); assert.match(p.text(), /press later/); assert.doesNotMatch(p.text(), /keep it/);
  p.w.location.hash = 'tour-runbook'; assert.ok(await p.until(() => p.d.getElementById('wrR-WM-9'))); p.set('wrR-WM-9', 'lost'); p.set('wrS-WM-9', '1-2'); await p.click('[data-wm-result="WM-9"]'); assert.ok(await p.until(() => p.d.querySelector('[data-mday-again]')));
  await p.click('[data-mday-again]'); assert.equal(p.d.getElementById('wrR-WM-9').value, 'lost'); p.set('wrR-WM-9', 'won'); p.set('wrS-WM-9', '2-1'); await p.click('[data-wm-result="WM-9"]'); assert.equal(kept(B).result, null, 'nothing sent yet');
  p.line(true); assert.ok(await p.until(() => kept(B).result), p.net()); const m = kept(B); assert.deepEqual([m.result.result, m.result.score, m.games.length, m.games[0].adjust, !!m.done.R1], ['won', '2-1', 1, 'press later', true]);
  await p.click('[data-mday-edit="WM-9"]'); assert.equal(p.d.querySelector('[data-mday-off]'), null, 'a match with a result stays'); p.close();
});
test('a match entered twice is taken off, for everybody', async () => {
  const B = backend(); B.addUser(foot); add(B, match()); add(B, match({ id: 'WM-10', opponent: 'Japan' })); const D = device(B, foot); let p = await D.open('#tour-runbook', { 'hub-lang': 'id' }, NOW);
  assert.ok(await p.until(() => p.d.querySelector('[data-mday-edit="WM-10"]'))); await p.click('[data-mday-edit="WM-10"]'); await p.click('[data-mday-off="WM-10"]'); assert.ok(await p.until(() => kept(B, 'WM-10').off)); assert.equal(p.d.querySelector('[data-mday-edit="WM-10"]'), null); p.close();
  p = await D.open('#tour-runbook', {}, NOW); assert.ok(await p.until(() => p.d.querySelector('[data-mday-edit="WM-9"]'))); assert.equal(p.d.querySelector('[data-mday-edit="WM-10"]'), null); p.close();
});
test('scouting an eFootball rival asks for a formation, not for bans', async () => {
  const B = backend(); B.addUser(foot); const p = await device(B, foot).open('#tour-scout', {}, NOW); assert.ok(await p.until(() => p.d.getElementById('scSave'))); assert.equal(p.d.querySelector('[data-sc-type="ban"]'), null); assert.match(p.text(), /Formation/); assert.doesNotMatch(p.text(), /Likely picks/); p.close();
});
test('PUBG Mobile plays a lobby: entered with two taps, a place instead of a win, no opponent card', async () => {
  const B = backend(); const c = { ...coach, titles: ['PUBG Mobile'] }; B.addUser(c); const p = await device(B, c).open('#tour-runbook', {}, '2027-09-20T01:00:00Z'); assert.ok(await p.until(() => p.d.getElementById('wmAdd')), p.text().slice(0, 200));
  assert.equal(p.d.getElementById('wmO').value, 'Lobby'); assert.equal(p.d.getElementById('wmD').value, '2027-09-20', 'today, in the middle of the event'); await p.click('#wmAdd'); assert.ok(await p.until(() => B.tables.wec_matches.length === 1), p.d.getElementById('wmAddMsg')?.textContent); const id = B.tables.wec_matches[0].id;
  p.w.location.hash = 'today'; assert.ok(await p.until(() => /Match today/.test(p.text()))); assert.equal(p.d.querySelector('.md-now [data-card]'), null); assert.deepEqual([...p.d.getElementById(`wrR-${id}`).options].map((o) => o.value), ['', 'placed']);
  p.set(`wrR-${id}`, 'placed'); p.set(`wrS-${id}`, '3rd, 45 points'); await p.click(`[data-wm-result="${id}"]`); assert.ok(await p.until(() => kept(B, id).result)); assert.match(p.text(), /placed 3rd, 45 points/); p.close();
});
test('a result entered today stands on the main dashboard, and a playing team is not asked for a scrim report', async () => {
  const B = backend(); const hc = { ...coach, id: 'u-h', email: 'h@example.test', roles: ['head_coach'], titles: [] }; B.addUser(hc); add(B, match({ opponent: 'Japan', result: { result: 'won', score: '2-1', by: 'C', at: '2027-01-15T05:00:00Z' } }));
  const p = await device(B, hc).open('#overview', {}, NOW); assert.ok(await p.until(() => /Results, last 7 days/.test(p.text()))); assert.match(p.text(), /eFootball vs Japan won 2-1/);
  p.w.location.hash = 'today'; assert.ok(await p.until(() => p.d.querySelector('.md-now'))); const h = [...p.d.querySelectorAll('.panel')].find((x) => /Scrim reports today/.test(x.textContent)); assert.ok(h); assert.doesNotMatch(h.textContent, /eFootball/); p.close();
});
test('MLBB: two won games noted, the result of the series stands ready to be saved', async () => {
  const B = backend(); B.addUser(coach); add(B, match({ title: 'MLBB', event: 'sea-games-2027', date: '2027-09-20', opponent: 'Malaysia' })); const p = await device(B, coach).open('#tour-series', {}, '2027-09-20T05:00:00Z'); assert.ok(await p.until(() => p.d.getElementById('gnSave')));
  for (const n of [1, 2]) { p.set('gnOut', 'won'); p.set('gnW', 'lord'); p.set('gnA', 'same'); await p.click('#gnSave'); assert.ok(await p.until(() => kept(B).games.length === n)); }
  p.w.location.hash = 'today'; assert.ok(await p.until(() => p.d.getElementById('wrS-WM-9'))); assert.equal(p.d.getElementById('wrS-WM-9').value, '2-0'); assert.equal(p.d.getElementById('wrR-WM-9').value, 'won'); await p.click('[data-wm-result="WM-9"]'); assert.ok(await p.until(() => kept(B).result?.score === '2-0')); p.close();
});
