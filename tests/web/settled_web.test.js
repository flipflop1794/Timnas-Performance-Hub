// V1.65: "Fix" on a saved game, end to end: the bans and picks as typed, the report's score on every page, and the side of a Dota 2 game.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { backend, device, coach, sleep } from '../helpers/web_device.js';
const boss = { ...coach, id: 'u-h', email: 'h@example.test', name: 'Kepala Contoh', roles: ['head_coach', 'admin'], titles: [] };
const NOW = '2026-12-24T02:00:00Z'; const en = { 'hub-lang': 'en' }; const P = ['Satu', 'Dua', 'Tiga', 'Empat', 'Lima'];
const make = () => { const B = backend(); B.addUser(boss); B.tables.roster_players = ['MLBB', 'Dota 2'].flatMap((title) => P.map((ign, i) => ({ title, ign, sort_order: i }))); return B; };
const last = (B, t) => B.tables[t].at(-1).data; const page = async (p, h) => { p.w.location.hash = h; p.w.dispatchEvent(new p.w.HashChangeEvent('hashchange')); await sleep(200); return p.text().replace(/\s+/g, ' '); };
async function played(p, title, heroes, more = () => {}) {
  await p.until(() => p.d.querySelector(`[data-cap-manual="${title}"]`)); const fid = p.d.querySelector('[id^=rpForm-]').id.slice(7); await p.click(`[data-cap-manual="${title}"]`); await more(fid);
  p.set(`cg-${fid}-result`, 'win'); heroes.forEach((h, i) => { p.set(`cg-${fid}-${i}-hero`, h); if (i < 5) p.set(`cg-${fid}-${i}-player`, P[i]); });
  await p.click('[data-cap-confirm]'); p.set(`rp-${fid}-partner`, 'ONIC'); p.set(`rp-${fid}-adjust`, 'ward first'); await p.click('[data-report-save]'); await sleep(500); return fid;
}
test('MLBB: a fixed result, hero and ban are stored, and every page shows the new score', async () => {
  const B = make(); const p = await device(B, boss).open('#mlbb-reports', en, NOW);
  const fid = await played(p, 'MLBB', ['Lancelot', 'Gusion', 'Fanny', 'Ling', 'Hayabusa', 'Tigreal', 'Franco', 'Khufra', 'Atlas', 'Akai'], (f) => { p.set(`cg-${f}-po`, 'FP'); p.set(`cb-${f}-ours-0`, 'Miya'); });
  assert.equal(last(B, 'scrim_reports').result.won, 1); await p.click('[data-cap-fix]'); p.set(`cg-${fid}-result`, 'loss'); p.set(`cb-${fid}-ours-0`, 'Karina'); p.set(`cg-${fid}-0-hero`, 'Aldous'); await p.click('[data-cap-confirm]'); await sleep(400);
  const g = last(B, 'scrim_games'); assert.ok(g.supersedes); assert.deepEqual(g.draft.filter((a) => a.action === 'ban').map((a) => a.hero), ['Karina']); assert.ok(g.draft.some((a) => a.hero === 'Aldous')); assert.ok(!g.draft.some((a) => a.hero === 'Lancelot'));
  assert.match(await page(p, 'mlbb-team'), /1 report · 0-1/); assert.match(await page(p, 'mlbb-scrims'), /0-1 vs ONIC/); assert.doesNotMatch(p.text(), /1-0 vs ONIC/);
  let copied = ''; Object.defineProperty(p.w.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true });
  await page(p, 'mlbb-reports'); await p.click('[data-rp-wa]'); assert.match(copied, /Result: 0-1/); p.close();
});
test('Dota 2: a game saved on the wrong side is turned round with one tap', async () => {
  const B = make(); const p = await device(B, boss).open('#dota-reports', en, NOW);
  await played(p, 'Dota 2', ['Axe', 'Lina', 'Lion', 'Pudge', 'Sniper', 'Zeus', 'Luna', 'Mirana', 'Razor', 'Tiny']); assert.equal(last(B, 'scrim_games').ourSide, 'radiant');
  await p.click('[data-cap-fix]'); await p.click('[data-cap-seg$="-our"][data-v="dire"]'); await p.click('[data-cap-confirm]'); await sleep(400);
  const g = last(B, 'scrim_games'); assert.equal(g.ourSide, 'dire'); assert.ok(g.players.filter((x) => x.team === 'ours').every((x) => x.side === 'dire' && P.includes(x.player))); p.close();
});
test('a fixed game whose note could not be saved is saved once: the form closes and says so', async () => {
  const B = make(); const write = B.write; const p = await device(B, boss).open('#mlbb-reports', en, NOW);
  const fid = await played(p, 'MLBB', ['Lancelot', 'Gusion', 'Fanny', 'Ling', 'Hayabusa', 'Tigreal', 'Franco', 'Khufra', 'Atlas', 'Akai'], (f) => p.set(`cg-${f}-po`, 'FP'));
  B.write = (u, t, ...a) => (t === 'scrim_report_corrections' ? { code: '42501', message: 'new row violates row-level security policy' } : write(u, t, ...a));
  await p.click('[data-cap-fix]'); p.set(`cg-${fid}-result`, 'loss'); await p.click('[data-cap-confirm]'); await sleep(400);
  assert.match(p.d.getElementById(`capMsg-${fid}`).textContent, /Game 1 fixed .*could not be saved/); assert.equal(p.d.querySelector('[data-cap-confirm]'), null); assert.equal(B.tables.scrim_games.length, 2);
  await p.click('[data-rp-edit]'); await p.click('[data-cap-fix]'); assert.match(p.d.getElementById(`rpMsg-${fid}`).textContent, /Save or cancel the report/); p.close();
});
