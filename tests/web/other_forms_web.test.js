// V1.65: what one person types is neither lost to a button of another form nor saved for the wrong player, team or rival.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { backend, device, coach, mate, sleep } from '../helpers/web_device.js';
const boss = { ...coach, id: 'u-h', email: 'h@example.test', name: 'Kepala Contoh', roles: ['head_coach'], titles: [] }; const boss2 = { ...boss, id: 'u-h2', email: 'h2@example.test', name: 'Kepala Dua' };
const NOW = '2026-12-24T02:00:00Z'; const en = { 'hub-lang': 'en' };
const make = () => { const B = backend(); for (const u of [coach, mate, boss, boss2]) B.addUser(u); B.tables.roster_players = ['P1', 'P2', 'P3'].map((ign, i) => ({ title: 'MLBB', ign, sort_order: i })); return B; };
const val = (p, id) => p.d.getElementById(id)?.value; const rows = (B, t) => (B.tables[t] || []).map((r) => r.data);
const plan = async (p, kind = 'scrim') => { p.set('spD-MLBB', '2026-12-24'); p.set('spTm-MLBB', '19:00'); p.set('spK-MLBB', kind); p.set('spP-MLBB', 'Mitra Contoh'); p.set('spFo-MLBB', 'objective setups'); };

test('a planned scrim can be cancelled, two taps plan one session, and other forms keep their text', async () => {
  const B = make(); const D = device(B, coach, { slow: { scrim_sessions: 1 } }); D.net.slowWrite = 300; const p = await D.open('#mlbb-scrims', en, NOW);
  await plan(p); const b = p.d.querySelector('[data-scrim-plan="MLBB"]'); b.click(); b.click(); await p.until(() => p.d.querySelector('[data-scrim-cancel]')); await sleep(400);
  assert.equal(B.tables.scrim_sessions.length, 1, 'two taps, one session');
  p.set('spFo-MLBB', 'half-typed plan'); await p.click('[data-scrim-cancel]'); await p.until(() => rows(B, 'scrim_sessions')[0]?.status === 'cancelled');
  assert.equal(rows(B, 'scrim_sessions')[0].status, 'cancelled'); assert.equal(val(p, 'spFo-MLBB'), 'half-typed plan'); p.close();
});
test('another opponent on the card page or in live scouting starts with its own form', async () => {
  const B = make(); const p = await device(B, boss).open('#comp-card', en, NOW); p.set('ocT', 'MLBB'); await sleep(60);
  const ns = [...p.d.getElementById('ocN').options].map((o) => o.value).slice(0, 2); p.set('ocN', ns[0]); await sleep(60);
  p.set('ocK0', 'key for the first'); p.set('ocA', 'answer for the first'); p.w.dispatchEvent(new p.w.Event('online')); p.set('ocN', ns[1]); await sleep(60);
  assert.equal(p.d.getElementById('ocN').value, ns[1]); assert.equal(val(p, 'ocK0'), ''); assert.equal(val(p, 'ocA'), '');
  p.w.location.hash = 'tour-scout'; await sleep(200); p.set('scT', 'MLBB'); await sleep(60); p.set('scN', ns[0]); await sleep(60); p.set('scK0', 'point for the first'); p.set('scN', ns[1]); await sleep(60);
  assert.notEqual(val(p, 'scK0'), 'point for the first'); p.close();
});
test('live scouting: nothing typed while an entry is on its way is lost, and a corrected brief replaces the first', async () => {
  const B = make(); const D = device(B, boss, { slow: { scouting_notes: 1 } }); D.net.slowWrite = 400; const table = () => Object.entries(B.tables).find(([, r]) => r.some((x) => /brief|live/.test(x.data?.kind || '')))?.[1] || [];
  const p = await D.open('#tour-scout', en, NOW); p.set('scT', 'MLBB'); await sleep(60);
  const log = async (x) => { p.set('scX', x); await p.click('#scSave'); }; await log('note one'); await log('note two');
  await p.until(() => !p.w.localStorage.getItem('hub-live-queue'), 12000); assert.deepEqual(table().filter((r) => r.data.kind === 'live').map((r) => r.data.text ?? r.data.note).sort(), ['note one', 'note two']);
  for (const x of ['first version', 'second version']) { for (const i of [0, 1, 2]) p.set(`scK${i}`, `${x} ${i}`); await p.click('#scApprove'); await p.until(() => !p.w.localStorage.getItem('hub-live-queue'), 12000); }
  const briefs = table().filter((r) => r.data.kind === 'brief'); assert.equal(briefs.length, 1); assert.equal(briefs[0].data.points[0], 'second version 0'); p.close();
});
test('camp: dates that cannot be used do not reset the answer, and a colleague\'s answer is not overwritten by an old page', async () => {
  const B = make(); const p = await device(B, coach).open('#pel-avail', en, NOW); const q = await device(B, mate).open('#pel-avail', en, NOW);
  const rec = () => rows(B, 'pelatnas_availability').find((r) => r.player === 'P1');
  p.set('plStatus', 'Available for part of it'); p.set('plFrom', '2027-01-01'); p.set('plTo', '2027-02-01'); p.set('plANote', 'after playoffs'); p.set('plCFrom', '2027-01-05'); p.set('plCTo', '2027-01-06');
  await p.click('[data-pl-addconf]'); assert.equal(val(p, 'plStatus'), 'Available for part of it'); assert.equal(val(p, 'plANote'), 'after playoffs'); assert.equal(val(p, 'plCFrom'), '');
  await p.click('[data-pl-saveavail]'); await p.until(rec); assert.equal(rec().status, 'Available for part of it'); assert.equal(rec().conflicts.length, 1);
  await q.until(() => val(q, 'plStatus') === 'Available for part of it', 4000); q.set('plANote', 'mate note'); await q.click('[data-pl-saveavail]'); await q.until(() => rec().note === 'mate note');
  assert.equal(rec().status, 'Available for part of it'); assert.equal(rec().conflicts.length, 1); p.close(); q.close();
});
test('attendance: the note stays while marking, and two people add up', async () => {
  const B = make(); const p = await device(B, coach).open('#mlbb-scrims', en, NOW); await plan(p, 'review'); await p.click('[data-scrim-plan]'); await p.until(() => B.tables.scrim_sessions.length);
  p.w.location.hash = 'pel-day'; await sleep(200); const q = await device(B, mate).open('#pel-day', en, NOW); const id = rows(B, 'scrim_sessions')[0].id; const mark = (x, who, m) => x.click(`[data-pl-mark="${id}|${who}|${m}"]`);
  const note = p.d.querySelector('.pl-note').id; p.set(note, 'bus was late'); await mark(p, 'P1', 'present'); assert.equal(val(p, note), 'bus was late'); await mark(p, 'P2', 'absent'); await p.click('[data-pl-saveatt]');
  const rec = () => rows(B, 'pelatnas_attendance')[0]; await p.until(rec); assert.equal(rec().note, 'bus was late');
  await q.until(() => q.d.querySelector(`[data-pl-mark="${id}|P1|present"]`)?.getAttribute('aria-pressed') === 'true', 4000);
  await mark(q, 'P3', 'late'); await q.click('[data-pl-saveatt]'); await q.until(() => rec().marks.P3); assert.deepEqual({ ...rec().marks }, { P1: 'present', P2: 'absent', P3: 'late' }); assert.equal(rec().note, 'bus was late'); p.close(); q.close();
});
test('own roster: two editors add up, and a corrected spelling is saved', async () => {
  const B = make(); const names = () => B.tables.roster_players.filter((r) => r.title === 'MLBB').map((r) => r.ign); const p = await device(B, boss).open('#mlbb', en, NOW); const q = await device(B, boss2).open('#mlbb', en, NOW);
  for (const x of [p, q]) await x.click('[data-rc-edit]'); q.set('rcNames', 'P1\nP2\np3'); p.set('rcNames', 'P1\nP2\nP3\nNewGuy'); await p.click('[data-rc-save]'); await p.until(() => names().includes('NewGuy')); await sleep(600);
  await q.click('[data-rc-save]'); await q.until(() => names().includes('p3')); assert.deepEqual(names(), ['P1', 'P2', 'p3', 'NewGuy']); p.close(); q.close();
});
test('team page: "Roster is right" leaves a half-typed observation alone', async () => {
  const B = make(); const p = await device(B, coach).open('#mlbb', en, NOW); p.set('obO', 'half-typed observation'); await p.click('[data-rc-ok]'); await sleep(200);
  assert.equal(val(p, 'obO'), 'half-typed observation'); p.close();
});
test('a queue of scouting notes that was not sent holds the sign-out and goes with it', async () => {
  const B = make(); const D = device(B, boss); const p = await D.open('#tour-scout', en, NOW); p.line(false); await sleep(60); p.set('scX', 'offline note'); await p.click('#scSave'); await sleep(100);
  await p.click('#signOutBtn'); assert.match(p.net(), /not sent yet/); p.close();
});
test('correcting an old report sets a half-typed new one aside and brings it back', async () => {
  const B = make(); const r = { id: 'RP-1', title: 'MLBB', date: '2026-12-23', partner: 'Mitra Lama', by: 'Coach Contoh', worked: 'old text', failed: 'old', adjust: 'x', nextAdjust: 'x', result: { mode: 'wl', won: 1, lost: 1, drawn: 0 }, planned: '', context: {}, checks: [], ratings: {}, scrimId: '', filledFrom: '', factors: [], origin: 'operational', at: '2026-12-23T10:00:00Z' };
  B.tables.scrim_reports.push({ id: r.id, title: r.title, data: r, created_by: 'u-c', created_at: r.at, updated_by: 'u-c', updated_at: r.at });
  const p = await device(B, coach).open('#mlbb-reports', en, NOW); await p.until(() => p.d.querySelector('[data-rp-edit]')); p.set('rp-MLBB-failed', 'new and half typed');
  await p.click('[data-rp-edit="RP-1"]'); await sleep(120); assert.notEqual(val(p, 'rp-MLBB-failed'), 'new and half typed'); await p.click('[data-rp-editx]'); assert.equal(val(p, 'rp-MLBB-failed'), 'new and half typed'); p.close();
});
test('ticking the match checklist leaves a typed result alone', async () => {
  const B = make(); const m = { id: 'WM-1', title: 'MLBB', event: 'sea-games-2027', date: '2026-12-24', time: '13:00', stage: '', opponent: 'Malaysia', format: 'Bo3', done: {}, games: [], result: null, origin: 'operational' };
  B.tables.wec_matches.push({ id: m.id, title: m.title, data: m, created_by: 'u-h', created_at: NOW, updated_by: 'u-h', updated_at: NOW });
  const p = await device(B, boss).open('#tour-runbook', en, NOW); p.set('tourT', 'MLBB'); await sleep(80); p.set('wmE', 'sea-games-2027'); assert.ok(await p.until(() => p.d.getElementById('wrS-WM-1'))); p.set('wrS-WM-1', '2-1'); await p.click('[data-tick]'); await sleep(150);
  assert.equal(val(p, 'wrS-WM-1'), '2-1'); assert.equal(p.d.querySelector('[data-tick]').getAttribute('aria-pressed'), 'true'); p.close();
});
