// Faults found by a review before V1.65 went live, each on the website's own code (src/web/offline.js has its own in
// tests/offline.test.js): the morning check before its records are there, games of a report saved offline, shared devices.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { backend, device, coach, mate, put, sleep } from '../helpers/web_device.js';

before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) }); });
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

test('who can train today: no form until the records are there, so an early tap cannot say "can" for somebody who is out', async () => {
  const B = backend(); B.addUser(coach); B.addUser(mate); B.tables.roster_players.push(...['Aran', 'Kevin'].map((ign, i) => ({ title: 'MLBB', ign, sort_order: i }))); const at = new Date().toISOString();
  put(B, 'daily_status', { id: `DS-mlbb-${today}`, title: 'MLBB', date: today, marks: { Aran: 'out', Kevin: 'can' }, by: 'Physio', at, done: at, origin: 'operational' });
  const p = await device(B, coach, { slow: { daily_status: 1500 } }).open('#today'); assert.equal(p.d.querySelector('[data-ds-save]'), null);
  assert.ok(await p.until(() => /1 can train, 1 out/.test(p.text())), 'then the record of the physio is shown'); p.close();
});
test('a report saved offline takes its games along, also when an objective result has to be entered again', async () => {
  const c2 = { ...coach, titles: ['Dota 2'] }; const B = backend(); B.addUser(c2);
  put(B, 'scrim_sessions', { id: 'SC-1', title: 'Dota 2', date: today, kind: 'scrim', partner: 'Partner X', owner: 'Coach Contoh', status: 'planned', objectives: ['OBJ-1'], blocks: [], origin: 'operational' });
  put(B, 'coaching_objectives', { id: 'OBJ-1', title: 'Dota 2', objective: { drill: 'x', success: 'y' }, problem: 'lanes', drill: 'x', success: 'y', status: 'accepted', stage: 'approved', sessions: [], reviews: [], decisions: [], createdAt: '2026-12-01T00:00:00Z', proposedBy: 'x', assignedTo: 'x', rec: { problem: 'lanes', drill: 'x', success: 'y', findings: [], priority: 2 }, origin: 'operational', approvedBy: 'x' });
  const p = await device(B, c2).open('#dota-reports'); if (!p.d.getElementById('rp-Dota_2-ob0')) { p.set('rp-Dota_2-scrim', 'SC-1'); await sleep(100); }
  await p.click('[data-cap-manual="Dota 2"]'); ['Axe', 'Lina', 'Lion', 'Pudge', 'Zeus'].forEach((h, i) => { p.set(`cg-Dota_2-${i}-hero`, h); const s = p.d.getElementById(`cg-Dota_2-${i}-player`); if (!s.value) p.set(s.id, 'stand-in'); });
  await p.click('[data-cap-seg="cg-Dota_2-result"][data-v="win"]'); await p.click('[data-cap-confirm]');
  p.set('rp-Dota_2-ob0', [...p.d.getElementById('rp-Dota_2-ob0').options][1].value); p.set('rp-Dota_2-obv0', '3 of 5'); p.set('rp-Dota_2-adjust', 'Ward early'); p.line(false);
  await p.click('[data-report-save="Dota 2"]'); await sleep(300); assert.match(p.d.getElementById('rpMsg-Dota_2').textContent, /an objective result was not/);
  p.line(true); assert.ok(await p.until(() => B.tables.scrim_games.length === 1)); assert.equal(B.tables.scrim_reports.length, 1); assert.equal(B.tables.scrim_games[0].data.reportId, B.tables.scrim_reports[0].id); p.close();
});
test('a shared device: half-typed work of one person does not greet the next', async () => {
  const B = backend(); B.addUser(coach); B.addUser(mate);
  const drafts = { 'hub-rp-draft-MLBB': JSON.stringify({ worked: 'rahasia tim', at: new Date().toISOString() }), 'hub-drafts-of': mate.id };
  const other = await device(B, coach).open('#mlbb-reports', drafts); assert.notEqual(other.d.getElementById('rp-MLBB-worked').value, 'rahasia tim'); assert.equal(other.w.localStorage.getItem('hub-drafts-of'), coach.id); other.close();
  const same = await device(B, mate).open('#mlbb-reports', drafts); assert.equal(same.d.getElementById('rp-MLBB-worked').value, 'rahasia tim', 'the same person finds their draft'); same.close();
});
