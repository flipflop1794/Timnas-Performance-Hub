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
