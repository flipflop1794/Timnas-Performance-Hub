// Two people on the same page at the same time, and two quick taps by one: nothing anybody wrote may disappear unseen.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { backend, device, coach, mate, put, sleep } from '../helpers/web_device.js';
import { localDay, shiftDay } from '../../src/core/dates.js';

before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) }); });
const hc = { id: 'u-h', email: 'h@example.test', name: 'Head Coach', roles: ['head_coach'], titles: [] }, ad = { id: 'u-a', email: 'a@example.test', name: 'Admin Dua', roles: ['admin'], titles: [] };
const t0 = localDay(); const world = () => { const B = backend(); [coach, mate, hc, ad].forEach((u) => B.addUser(u)); return B; };
const plain = (x) => JSON.parse(JSON.stringify(x));   // records come from another window
const season = (B) => plain(B.tables.app_config.find((r) => r.key === 'season').data);

test('season calendar: entries and dates of a colleague stay when somebody else saves', async () => {
  const B = world(); const a = await device(B, hc).open('#tour-season'), b = await device(B, ad).open('#tour-season'); assert.ok(await a.until(() => a.d.getElementById('snE-hok-men') && b.d.getElementById('snE-hok-men')));
  await a.click('[data-sn-edit="sea-games-2027"]'); await b.click('[data-sn-edit="sea-games-2027"]');
  b.set('snE-hok-men', 'enter'); b.set('snO-hok-men', 'Pak Budi'); await b.click('[data-sn-entries]'); assert.ok(await a.until(() => a.d.getElementById('snE-hok-men').value === 'enter'), 'an untouched field shows the new value');
  a.set('snE-identity-v', 'skip'); await a.click('[data-sn-entries]'); await sleep(400); assert.deepEqual(season(B).entries['hok-men'], { state: 'enter', owner: 'Pak Budi' }); assert.equal(season(B).entries['identity-v'].state, 'skip');
  if (!b.d.getElementById('snForm')) await b.click('[data-sn-edit="sea-games-2027"]');
  b.set('snStart', '2027-09-20'); b.set('snEnd', '2027-10-01'); await b.click('[data-sn-save]'); assert.ok(await a.until(() => a.d.getElementById('snStart')?.value === '2027-09-20'));
  a.set('snNote', 'Bring jackets'); await a.click('[data-sn-save]'); await sleep(400); assert.equal(season(B).events[0].start, '2027-09-20'); a.close(); b.close();
});
test('event review: two coaches of one team write at once, both texts stay', async () => {
  const B = world(); const a = await device(B, coach).open('#tour-review'), b = await device(B, mate).open('#tour-review'); assert.ok(await a.until(() => a.d.getElementById('rvForm') && b.d.getElementById('rvForm')));
  a.set('rv-mlbb-w0', 'A: drafts'); a.set('rv-mlbb-next', 'A: hotel'); b.set('rv-mlbb-w0', 'B: turtle calls'); b.set('rv-mlbb-next', 'B: visa'); await b.click('[data-rv-save="draft"]');
  assert.ok(await a.until(() => /B: visa/.test(a.text())), 'the line both wrote is shown'); assert.equal(a.d.getElementById('rv-mlbb-w1').value, 'B: turtle calls'); assert.equal(a.d.getElementById('rv-mlbb-next').value, 'A: hotel');
  await a.click('[data-rv-save="draft"]'); await sleep(400); assert.deepEqual(plain(B.tables.event_reviews[0].data.worked), ['A: drafts', 'B: turtle calls']); a.close(); b.close();
});
test('weekly summary: a colleague publishes while I write, my text stays and theirs joins it', async () => {
  const B = world(); const a = await device(B, hc).open('#brief'), b = await device(B, ad).open('#brief'); assert.ok(await a.until(() => a.d.getElementById('ws-h') && b.d.getElementById('ws-h')));
  a.set('ws-h', 'A: a long careful sentence'); a.set('ws-a0', 'A: one'); b.set('ws-h', 'B quick'); b.set('ws-a0', 'B: cover needed'); await b.click('[data-ws-publish]');
  assert.ok(await a.until(() => /B quick/.test(a.text()))); assert.equal(a.d.getElementById('ws-h').value, 'A: a long careful sentence'); assert.equal(a.d.getElementById('ws-a1').value, 'B: cover needed');
  await a.click('[data-ws-publish]'); await sleep(400); assert.deepEqual(plain(B.tables.leadership_briefs[0].data.attention.map((x) => x.text)), ['A: one', 'B: cover needed']); a.close(); b.close();
});
test('two drills tapped one after the other are both in the session', async () => {
  const B = world(); put(B, 'scrim_sessions', { id: 'SC-1', origin: 'operational', title: 'MLBB', date: shiftDay(t0, 1), time: '19:00', kind: 'scrim', format: 'BO3', partner: 'Partner X', owner: 'x', status: 'planned', objectives: [], focus: '', blocks: [] });
  const p = await device(B, coach, { slow: { scrim_sessions: 300 } }).open('#mlbb-model'); assert.ok(await p.until(() => p.d.querySelectorAll('[data-md-drill]').length > 1)); await sleep(700);
  const u = [...new Set([...p.d.querySelectorAll('[data-md-drill]')].map((x) => x.dataset.mdDrill))]; for (const x of u.slice(0, 2)) await p.click(`[data-md-drill="${x}"]`);
  await sleep(600); assert.equal(B.tables.scrim_sessions[0].data.blocks.length, 2); p.close();
});
test('key moments of saved games: each answer goes to the game it was tapped for, batch after batch', async () => {
  const B = world(); for (let i = 0; i < 8; i++) put(B, 'scrim_reports', { id: `RP-${i}`, origin: 'operational', title: 'MLBB', date: shiftDay(t0, -1 - i), createdAt: `${shiftDay(t0, -1 - i)}T10:00:00Z`, partner: `Partner ${i}`, by: 'x', rows: [{ res: 'win', r: 'win' }], result: { mode: 'wl', won: 1, lost: 0, drawn: 0 }, notes: [] });
  const p = await device(B, coach).open('#mlbb-model'); assert.ok(await p.until(() => p.d.querySelector('[data-md-later]'))); const refs = () => [...p.d.querySelectorAll('#mdLater-MLBB [data-ref]')].map((x) => x.dataset.ref); const want = {};
  for (const v of ['us', 'them']) { const now = refs(); for (const r of now) { want[r] = v; await p.click(`#mdLater-MLBB [data-ref="${r}"] [data-km="lord1"][data-v="${v}"]`); } await p.click('[data-md-later]'); assert.ok(await p.until(() => !refs().includes(now[0]))); assert.equal(p.d.querySelector('#mdLater-MLBB [data-km="lord1"][aria-pressed="true"]'), null, 'the next games start empty'); }
  await sleep(300); assert.deepEqual(Object.fromEntries(B.tables.scouting_notes.map((r) => [r.data.ref, r.data.moments.lord1])), want); assert.equal(Object.keys(want).length, 6); p.close();
});
test('an opponent match taken back leaves the page, and an applied roster change does not come back', async () => {
  const B = world(); const g = { kind: 'rival_game', title: 'MLBB', nation: 'Malaysia', vs: 'Laos', event: '', date: t0, result: 'win', moments: { lord1: 'us' }, picks: [], bans: [], by: 'Coach Contoh', at: new Date().toISOString(), origin: 'operational' }; put(B, 'scouting_notes', { ...g, id: 'RG-1' }); put(B, 'scouting_notes', { ...g, id: 'RG-2', vs: 'Cambodia' });
  const p = await device(B, coach).open('#mlbb-enemy'); assert.ok(await p.until(() => p.d.querySelector('[data-mr-off="RG-1"]'))); await p.click('[data-mr-off="RG-1"]'); assert.ok(await p.until(() => !p.d.querySelector('[data-mr-off="RG-1"]'))); p.close();
  ['Aran', 'Kevin'].forEach((ign, i) => B.tables.roster_players.push({ title: 'MLBB', ign, sort_order: i })); const c = await device(B, coach).open('#mlbb'); assert.ok(await c.until(() => c.d.querySelector('[data-rc-edit]'))); await c.click('[data-rc-edit]'); c.set('rcNames', 'Aran\nNewbie'); await c.click('[data-rc-save]'); await sleep(300); c.close();
  const h = await device(B, hc).open('#mlbb'); assert.ok(await h.until(() => h.d.querySelector('[data-rc-apply]'))); await h.click('[data-rc-apply]'); await sleep(400); assert.equal(B.tables.roster_checks[0].data.ok, true);
  B.tables.roster_players = B.tables.roster_players.filter((r) => r.ign !== 'Newbie'); B.tables.roster_players.push({ title: 'MLBB', ign: 'Super Sub', sort_order: 9 }); B.notify('roster_players'); assert.ok(await h.until(() => /list changed/.test(h.d.querySelector('.rc').textContent))); assert.equal(h.d.querySelector('[data-rc-apply]'), null); h.close();
});
test('a player picker nobody touched stays on its player when the roster grows', async () => {
  const don = { id: 'u-r', email: 'r@example.test', name: 'Coach Donny', roles: ['readiness_owner'], titles: [] }; const B = world(); B.addUser(don);
  const teams = ['MLBB', 'Dota 2']; for (const title of teams) ['Aran', 'Kevin'].forEach((ign, i) => B.tables.roster_players.push({ title, ign, sort_order: i + 1 }));
  const p = await device(B, don).open('#well-log'); const sel = () => p.d.getElementById('ciP'); assert.ok(await p.until(() => sel()?.options.length === 2)); assert.equal(sel().value, 'Aran'); p.set('ciH', '8');
  for (const title of teams) B.tables.roster_players.push({ title, ign: 'Aaron', sort_order: 0 }); B.notify('roster_players'); assert.ok(await p.until(() => sel().options.length === 3)); assert.equal(sel().value, 'Aran'); assert.equal(p.d.getElementById('ciH').value, '8'); p.close();
});
test('a language switch is no colleague: no notice in a review that nobody else has saved', async () => {
  const B = world(); const p = await device(B, coach).open('#tour-review'); assert.ok(await p.until(() => p.d.getElementById('rvForm'))); p.set('rv-mlbb-path', 'Own words'); await p.click('#langBtn'); await sleep(200); assert.equal(p.d.getElementById('rv-mlbb-path').value, 'Own words'); assert.equal(p.d.querySelector('#rvForm .banner'), null); p.close();
});
