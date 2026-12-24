// V1.65 My day for somebody with several teams: today's sessions are seen even when many old ones wait for a result, and
// the end of the day names the open teams in one line instead of a card for each.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { backend, device, coach } from '../helpers/web_device.js';
before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) }); });
const NOW = '2026-12-24T03:00:00Z'; const hc = { ...coach, id: 'u-h', email: 'h@example.test', roles: ['head_coach'], titles: [] };
const put = (B, id, title, date) => B.tables.scrim_sessions.push({ id, title, data: { id, title, date, time: '15:00', kind: 'scrim', partner: `P-${id}`, status: 'planned', origin: 'operational' }, created_by: 'u-h', created_at: '2026-12-20T00:00:00Z', updated_at: '2026-12-20T00:00:00Z' });
test('today first, waiting results after it; open teams in one line', async () => {
  const B = backend(); B.addUser(hc); for (let i = 0; i < 9; i++) put(B, `old${i}`, 'MLBB', `2026-12-${10 + i}`); put(B, 'now1', 'MLBB', '2026-12-24'); put(B, 'now2', 'CS2', '2026-12-24');
  const p = await device(B, hc).open('#today', {}, NOW); const panel = (h) => [...p.d.querySelectorAll('#main .panel')].find((x) => x.querySelector('h2')?.textContent === h); assert.ok(await p.until(() => panel('Scrims and practice coming up')));
  const lists = panel('Scrims and practice coming up').querySelectorAll('ul'); assert.equal(lists.length, 2); assert.match(lists[0].textContent, /P-now1[\s\S]*P-now2/); assert.doesNotMatch(lists[0].textContent, /P-old/); assert.equal(lists[1].children.length, 4); assert.match(lists[1].children[0].textContent, /P-old8/, 'the latest first');
  const end = panel('End of day'); assert.match(end.textContent, /Not logged yet: MLBB, CS2/); assert.equal(end.querySelectorAll('.obj').length, 0); assert.ok(end.querySelector('#dayCopy')); p.close();
});
test('"Log the result" waits for the start of the session; leadership reads the day without buttons for forms', async () => {
  const boss = { ...coach, id: 'u-b', email: 'b@example.test', roles: ['leadership'], titles: [] };
  const run = async (user, now) => { const B = backend(); B.addUser(user); put(B, 'now1', 'MLBB', '2026-12-24'); put(B, 'old1', 'MLBB', '2026-12-22');
    const p = await device(B, user).open('#today', {}, now); assert.ok(await p.until(() => /P-now1/.test(p.d.getElementById('main').textContent)));
    const out = { log: [...p.d.querySelectorAll('[data-rp-from-scrim]')].map((b) => b.dataset.rpFromScrim), btns: [...p.d.querySelectorAll('#main .panel .btn')].map((b) => b.id), text: p.d.getElementById('main').textContent }; p.close(); return out; };
  assert.deepEqual((await run(hc, NOW)).log, ['old1'], '10:00 WIB, the session starts at 15:00');
  assert.deepEqual((await run(hc, '2026-12-24T08:30:00Z')).log, ['now1', 'old1'], '15:30 WIB');
  const r = await run(boss, '2026-12-24T08:30:00Z'); assert.deepEqual(r.log, []); assert.ok(r.btns.every((x) => x === 'dayCopy'), r.btns.join()); assert.doesNotMatch(r.text, /File one/); assert.match(r.text, /Read-only view for leadership/); assert.match(r.text, /Scrim reports today/);
});
test('scrims page: what is planned stands above the form; with nothing planned the form comes first', async () => {
  const order = async (now, planned) => { const B = backend(); B.addUser(hc); if (planned) put(B, 'now1', 'MLBB', '2026-12-24');
    const p = await device(B, hc).open('#mlbb-scrims', {}, now); assert.ok(await p.until(() => /Plan a session/.test(p.d.getElementById('main').textContent) && (!planned || /P-now1/.test(p.d.getElementById('main').textContent))));
    const h = [...p.d.querySelectorAll('#main h2')].map((x) => x.textContent); const log = p.d.querySelectorAll('#main [data-rp-from-scrim]').length; p.close(); return { h: h.filter((x) => /^(Upcoming|Plan a session)/.test(x)), log }; };
  assert.deepEqual(await order(NOW, true), { h: ['Upcoming', 'Plan a session'], log: 0 }); assert.equal((await order('2026-12-24T08:30:00Z', true)).log, 1); assert.deepEqual((await order(NOW, false)).h, ['Plan a session', 'Upcoming']);
});
