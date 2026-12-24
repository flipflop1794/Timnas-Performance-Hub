// V1.65: a page that moves to another record starts with that record's own values, a slow or refused save loses nothing,
// and two buttons pressed one after the other do not get in each other's way.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { backend, device, coach, mate, sleep, put } from '../helpers/web_device.js';
const boss = { ...coach, id: 'u-h', email: 'h@example.test', name: 'Kepala Contoh', roles: ['head_coach', 'admin'], titles: [] };
const NOW = '2026-12-24T02:00:00Z'; const en = { 'hub-lang': 'en' };
const make = () => { const B = backend(); for (const u of [coach, mate, boss]) B.addUser(u); B.tables.roster_players = [...['P1', 'P2', 'P3'].map((ign, i) => ({ title: 'MLBB', ign, sort_order: i })), ...['D1', 'D2'].map((ign, i) => ({ title: 'Dota 2', ign, sort_order: i }))];
  const write = B.write; B.refuse = new Set(); B.write = (u, t, ...a) => (B.refuse.has(t) ? { code: '42501', message: 'new row violates row-level security policy' } : write(u, t, ...a)); return B; };
const val = (p, id) => p.d.getElementById(id)?.value; const rows = (B, t) => (B.tables[t] || []).map((r) => r.data);
const vod = (p) => { p.set('vdU-MLBB', 'https://youtu.be/abcdefghijk'); p.set('vdE-MLBB', 'Event'); p.set('vdD-MLBB', '2026-12-20'); p.set('vdX-MLBB', 'typed note'); };

test('roster on the daily check: another team shows and saves its own names', async () => {
  const B = make(); const p = await device(B, boss).open('#well-day', en, NOW); await p.until(() => p.d.getElementById('wR'));
  p.set('wT', 'MLBB'); await sleep(60); assert.equal(val(p, 'wR'), 'P1, P2, P3'); p.set('wT', 'Dota 2'); await sleep(60); assert.equal(val(p, 'wR'), 'D1, D2');
  await p.click('#wRSave'); await sleep(400); assert.equal(p.d.getElementById('wRMsg').textContent, 'Saved.'); assert.deepEqual(B.tables.roster_players.map((r) => `${r.title}:${r.ign}`).sort(), ['Dota 2:D1', 'Dota 2:D2', 'MLBB:P1', 'MLBB:P2', 'MLBB:P3']); p.close();
});
test('another opponent, camp day or draft book never opens with the last one’s text', async () => {
  const B = make(); let p = await device(B, coach).open('#mlbb-enemy', en, NOW); await p.until(() => p.d.querySelector('[data-mr-save]'));
  const s = p.d.querySelector('[data-md-opp]'); const now = p.d.querySelector('[data-mr-save]').dataset.name; p.set('mr-MLBB-vs', 'Laos'); p.set('mr-MLBB-p0', 'Fanny');
  s.value = [...s.options].map((o) => o.value).find((n) => n !== now); s.dispatchEvent(new p.w.Event('change', { bubbles: true })); await sleep(100);
  assert.notEqual(p.d.querySelector('[data-mr-save]').dataset.name, now); assert.equal(val(p, 'mr-MLBB-vs'), ''); assert.equal(val(p, 'mr-MLBB-p0'), ''); p.close();
  p = await device(B, coach).open('#mlbb-draft', en, NOW); await p.until(() => p.d.querySelector('[data-dr-section="book"]')); await p.click('[data-dr-section="book"]');
  const o = [...p.d.getElementById('drBookOpp').options].map((x) => x.value); p.set('drBans', 'Fanny, Ling'); p.set('drBookOpp', o.find((x) => x !== val(p, 'drBookOpp'))); await sleep(80); assert.equal(val(p, 'drBans'), ''); p.close();
  p = await device(B, boss).open('#pel-plan', en, NOW); await p.until(() => p.d.querySelector('[data-cp-title]')); await p.click([...p.d.querySelectorAll('[role=tab][data-cp-title]')].find((x) => x.dataset.cpTitle === 'MLBB'));
  p.set('cpStart', '2026-12-07'); p.set('cpEnd', '2027-01-31'); await p.click('[data-cp-create]'); await p.until(() => p.d.querySelector('[data-cp-day]'));
  const [a, b] = [...p.d.querySelectorAll('[data-cp-day]')].map((x) => x.dataset.cpDay); await p.click(`[data-cp-day="${a}"]`); p.set('cpNote', 'only for the first day'); await p.click(`[data-cp-day="${b}"]`); assert.equal(val(p, 'cpNote'), ''); p.close();
});
test('adding an opponent keeps the opponent whose card is being written', async () => {
  const B = make(); const p = await device(B, boss).open('#comp-card', en, NOW); p.set('ocT', 'MLBB'); await sleep(60); p.set('ocK0', 'half-typed key'); p.set('feAdd', 'Klub Baru'); await p.click('[data-fe-add]'); await sleep(400);
  assert.equal(val(p, 'ocK0'), 'half-typed key'); assert.notEqual(val(p, 'ocN'), 'Klub Baru'); p.close();
});
test('a slow save: another button meanwhile does not leave a filled form, and a refusal keeps the text', async () => {
  let B = make(); let D = device(B, coach, { slow: { rival_vods: 1 } }); D.net.slowWrite = 500; let p = await D.open('#mlbb-rivals', en, NOW); await p.until(() => p.d.getElementById('vdU-MLBB')); vod(p);
  await p.click('[data-vod-add]'); await p.click('#langBtn'); await sleep(1100); assert.equal(rows(B, 'rival_vods').length, 1); assert.equal(val(p, 'vdU-MLBB'), '', 'saved, so the form is empty'); p.close();
  B = make(); D = device(B, coach, { slow: { rival_vods: 1 } }); D.net.slowWrite = 700; p = await D.open('#mlbb-rivals', en, NOW); await p.until(() => p.d.getElementById('vdU-MLBB')); vod(p); B.refuse.add('rival_vods');
  await p.click('[data-vod-add]'); put(B, 'scouting_notes', { id: 'N1', title: 'MLBB', nation: 'Malaysia', note: 'x', kind: 'observed', source: 's', by: 'z', date: '2026-12-24', origin: 'operational' }); B.notify('scouting_notes'); await sleep(1300);
  assert.equal(val(p, 'vdX-MLBB'), 'typed note', 'refused, so the text stays'); p.close();
});
test('attendance marks tapped while the first are being saved stay', async () => {
  const B = make(); put(B, 'scrim_sessions', { id: 'SC-1', title: 'MLBB', date: '2026-12-24', time: '19:00', kind: 'review', partner: '', status: 'planned', objectives: [], owner: 'x', origin: 'operational' });
  const D = device(B, coach, { slow: { pelatnas_attendance: 1 } }); D.net.slowWrite = 500; const p = await D.open('#pel-day', en, NOW); await p.until(() => p.d.querySelector('[data-pl-mark]'));
  await p.click('[data-pl-mark="SC-1|P1|present"]'); await p.click('[data-pl-saveatt]'); await p.click('[data-pl-mark="SC-1|P2|absent"]'); await sleep(1100);
  assert.equal(p.d.querySelector('[data-pl-mark="SC-1|P2|absent"]').getAttribute('aria-pressed'), 'true'); p.close();
});
test('a refused goal is not shown as stored, and trying again stores it once', async () => {
  const B = make(); const p = await device(B, coach).open('#players?t=MLBB&p=P1', en, NOW); await p.until(() => p.d.getElementById('gaG')); p.set('gaG', 'Goal one'); p.set('gaM', 'measure'); p.set('gaD', '2027-02-01');
  B.refuse.add('player_plans'); await p.click('#gaAdd'); await sleep(250); assert.equal(val(p, 'gaG'), 'Goal one'); B.refuse.clear(); await p.click('#gaAdd'); await sleep(400);
  assert.deepEqual(rows(B, 'player_plans').map((x) => x.goals.map((g) => g.goal)), [['Goal one']]); p.close();
});
test('a session’s load is saved once and the form moves to the next player', async () => {
  const B = make(); const p = await device(B, boss).open('#well-log', en, NOW); p.set('wT', 'MLBB'); await sleep(60); p.set('slP', 'P1'); p.set('slM', '90'); p.set('slR', '8'); await p.click('#slSave'); await sleep(500);
  assert.equal(val(p, 'slP'), 'P2'); assert.notEqual(val(p, 'slM'), '90'); assert.equal(rows(B, 'wellbeing_loads').length, 1); p.close();
});
test('a reload during a correction brings back the new report, not the old one as if it were new', async () => {
  const B = make(); put(B, 'scrim_reports', { id: 'RP-1', title: 'MLBB', partner: 'Mitra Lama', date: '2026-12-23', worked: 'old text', failed: 'f', adjust: 'a', nextAdjust: 'a', result: { mode: 'wl', won: 1, lost: 1, drawn: 0 }, planned: '', context: {}, checks: [], ratings: {}, scrimId: '', factors: [], at: '2026-12-23T10:00:00Z', createdAt: '2026-12-23T10:00:00Z', time: '', by: coach.name, origin: 'operational' }, 'u-c');
  const D = device(B, coach); const p = await D.open('#mlbb-reports', en, NOW); await p.until(() => p.d.querySelector('[data-rp-edit]') && p.d.getElementById('rp-MLBB-failed')); p.set('rp-MLBB-failed', 'half new'); await p.click('[data-rp-edit="RP-1"]'); await sleep(120); assert.equal(val(p, 'rp-MLBB-worked'), 'old text');
  const kept = { ...p.w.localStorage }; p.close(); const q = await D.open('#mlbb-reports', kept, NOW); await q.until(() => q.d.getElementById('rp-MLBB-worked')); assert.equal(val(q, 'rp-MLBB-worked'), ''); assert.equal(val(q, 'rp-MLBB-failed'), 'half new'); q.close();
});
test('support report: a typed group session that was not added stops the save instead of vanishing', async () => {
  const B = make(); const s = { ...coach, id: 'u-s', email: 's@example.test', name: 'Fisio Contoh', roles: ['support'], titles: [], job: 'physio_men' }; B.addUser(s); B.tables.profiles.find((x) => x.id === s.id).support_job = 'physio_men';
  const p = await device(B, s).open('#support', en, NOW); await p.until(() => p.d.getElementById('supGpDid')); p.set('supGpDid', 'Mobility for all'); await p.click('[data-sup-save]'); await sleep(200);
  assert.match(p.d.getElementById('supMsg').textContent, /group session is not in the report yet/); assert.equal(val(p, 'supGpDid'), 'Mobility for all'); assert.equal((B.tables.support_reports || []).length, 0); p.close();
});
test('support report: nobody is ticked by a redraw, and a row added during a slow save stays', async () => {
  const B = make(); const s = { ...coach, id: 'u-s', email: 's@example.test', name: 'Fisio Contoh', roles: ['support'], titles: [], job: 'physio_men' }; B.addUser(s); B.tables.profiles.find((x) => x.id === s.id).support_job = 'physio_men';
  const D = device(B, s, { slow: { support_reports: 1 } }); D.net.slowWrite = 500; const p = await D.open('#support', en, NOW); await p.until(() => p.d.querySelector('[data-sup-gp]'));
  const boxes = () => [...p.d.querySelectorAll('[data-sup-gp]')].filter((x) => x.checked).map((x) => x.value); const first = p.d.querySelector('[data-sup-gp]'); first.checked = true; first.dispatchEvent(new p.w.Event('change', { bubbles: true }));
  await p.click('[data-sup-add]'); await p.click('#langBtn'); await sleep(60); assert.deepEqual(boxes(), [first.value]);
  p.set('sR-0-athlete', first.value); p.set('sR-0-did', 'taping'); for (const x of p.d.querySelectorAll('[data-sup-gp]')) x.checked = false; await p.click('[data-sup-save]'); await p.click('[data-sup-add]');
  const n = p.d.querySelectorAll('[id^="sR-"][id$="-did"]').length - 1; p.set(`sR-${n}-did`, 'typed meanwhile'); await sleep(1100);
  assert.equal(rows(B, 'support_reports').length, 1); assert.ok([...p.d.querySelectorAll('[id^="sR-"][id$="-did"]')].some((x) => x.value === 'typed meanwhile')); p.close();
});
test('check-ins of yesterday: the next player keeps the date, and a player chosen meanwhile stays chosen', async () => {
  const B = make(); const D = device(B, boss, { slow: { wellbeing_checkins: 1 } }); D.net.slowWrite = 300; const p = await D.open('#well-log', en, NOW); p.set('wT', 'MLBB'); await sleep(60);
  const fill = (h) => { p.set('ciH', h); for (const x of p.d.querySelectorAll('select[id^="ci-"]')) p.set(x.id, '3'); }; p.set('ciP', 'P1'); p.set('ciD', '2026-12-23'); fill('8'); await p.click('#ciSave'); await sleep(700);
  assert.deepEqual([val(p, 'ciP'), val(p, 'ciD')], ['P2', '2026-12-23']); fill('7'); await p.click('#ciSave'); p.set('ciP', 'P1'); p.set('ciH', '4'); await sleep(700); assert.deepEqual([val(p, 'ciP'), val(p, 'ciH')], ['P1', '4']); p.close();
});
test('two saves at once: the one that is refused keeps its text and its message', async () => {
  const B = make(); const D = device(B, coach, { slow: { rival_vods: 1, scouting_notes: 1 } }); D.net.slowWrite = 400; const p = await D.open('#mlbb-rivals', en, NOW); await p.until(() => p.d.getElementById('vdU-MLBB')); B.refuse.add('rival_vods');
  vod(p); await p.click('[data-vod-add]'); await p.click('[data-comp-sort="recent"]'); await sleep(1000); assert.equal(val(p, 'vdX-MLBB'), 'typed note'); assert.match(p.d.getElementById('vdMsg-MLBB').textContent, /permission/); p.close();
});
test('live scouting and event review: the lists on the page and the record that is saved are the same', async () => {
  const B = make(); for (const [id, o] of [['WM-1', 'Vietnam'], ['WM-2', 'Malaysia']]) put(B, 'wec_matches', { id, title: 'MLBB', opponent: o, date: '2026-12-24', stage: '', games: [], checklist: {}, origin: 'operational' });
  let p = await device(B, boss).open('#tour-scout', en, NOW); p.set('scT', 'MLBB'); await sleep(60); p.set('scN', 'Malaysia'); await sleep(60); if ([...p.d.getElementById('scM').options].some((o) => o.value === 'WM-1')) { p.set('scM', 'WM-1'); await sleep(60); assert.equal(val(p, 'scN'), 'Vietnam'); } p.close();
  p = await device(B, boss).open('#tour-review', en, '2027-04-30T02:00:00Z'); await p.until(() => p.d.getElementById('rvEvent')); p.set('rvEvent', 'wec-2026'); await sleep(80); await p.click('[data-rv-title="eFootball"]');
  p.set('rv-efootball-path', 'only this event'); p.set('rvEvent', 'fifae-2026'); await sleep(80); assert.equal(val(p, 'rvEvent'), 'fifae-2026'); assert.equal(val(p, 'rv-efootball-path'), ''); p.close();
});
test('the next player’s check-in can be saved while the first is on its way; two taps store one', async () => {
  const B = make(); const D = device(B, boss, { slow: { wellbeing_checkins: 1 } }); D.net.slowWrite = 500; const p = await D.open('#well-log', en, NOW); p.set('wT', 'MLBB'); await sleep(60);
  const fill = (who, h) => { p.set('ciP', who); p.set('ciH', h); for (const x of p.d.querySelectorAll('select[id^="ci-"]')) p.set(x.id, '3'); };
  fill('P1', '8'); p.d.getElementById('ciSave').click(); p.d.getElementById('ciSave').click(); fill('P3', '6'); await p.click('#ciSave'); await sleep(1500);
  assert.deepEqual(rows(B, 'wellbeing_checkins').map((x) => [x.player, Number(x.sleepH)]).sort(), [['P1', 8], ['P3', 6]]); p.close();
});
test('camp plan: exercises typed for one weekday come back with that day, and are named until saved', async () => {
  const B = make(); const p = await device(B, boss).open('#pel-plan', en, NOW); await p.until(() => p.d.querySelector('[data-cp-title]')); await p.click([...p.d.querySelectorAll('[role=tab][data-cp-title]')].find((x) => x.dataset.cpTitle === 'MLBB'));
  p.set('cpStart', '2026-12-07'); p.set('cpEnd', '2027-01-31'); await p.click('[data-cp-create]'); await p.until(() => p.d.querySelector('[id^="cpU-"]')); const id = p.d.querySelector('[id^="cpU-"]').id;
  p.set(id, 'typed for Monday'); await p.click('[data-cp-unitday="Tue"]'); assert.notEqual(val(p, id), 'typed for Monday'); assert.match(p.d.getElementById('main').textContent, /Not saved yet: Mon\./);
  await p.click('[data-cp-unitday="Mon"]'); assert.equal(val(p, id), 'typed for Monday'); await p.click('[data-cp-saveunits]'); await sleep(400); assert.ok(Object.values(rows(B, 'camp_plans')[0].units.Mon).includes('typed for Monday'));
  await p.click('[data-cp-unitday="Tue"]'); assert.doesNotMatch(p.d.getElementById('main').textContent, /Not saved yet/); p.close();
});
test('camp plan: a day can be saved right after opening the page, without choosing the team first', async () => {
  const B = make(); let p = await device(B, boss).open('#pel-plan', en, NOW); await p.until(() => p.d.querySelector('[data-cp-title]')); await p.click([...p.d.querySelectorAll('[role=tab][data-cp-title]')].find((x) => x.dataset.cpTitle === 'MLBB'));
  p.set('cpStart', '2026-12-07'); p.set('cpEnd', '2027-01-31'); await p.click('[data-cp-create]'); await sleep(300); p.close();
  p = await device(B, boss).open('#pel-plan', en, NOW); await p.until(() => p.d.querySelector('[data-cp-saveday]')); const d = p.d.querySelector('[data-cp-saveday]').dataset.cpSaveday; p.set('cpNote', 'straight away'); await p.click('[data-cp-saveday]'); await sleep(400);
  assert.equal(rows(B, 'camp_plans')[0].days[d].note, 'straight away', p.d.getElementById('msg-cp-day').textContent); p.close();
});
