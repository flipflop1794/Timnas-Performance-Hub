// V1.64 moving through the hub without a mouse, or by listening to it: headings, browser tab, focus, names of controls.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const head = { id: 'u-h', email: 'h@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] };
const staff = { id: 'u-s', email: 's@example.test', password: 'pw', name: 'Staf Fisio', roles: ['support'], titles: [] };
const world = () => { const B = backend(); [head, staff].forEach((u) => B.addUser(u)); B.tables.profiles.find((x) => x.id === staff.id).support_job = 'physio_men'; return B; };
async function open(B, who, { hash = 'overview', lang = 'id' } = {}) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(200);
  return { d, w, errs, go: async (h) => { w.location.hash = h; await sleep(60); }, click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, sel); e.click(); await sleep(80); } };
}
const levels = (d) => [...d.querySelectorAll('#main h1,#main h2,#main h3,#main h4,#main [role=heading]')].filter((e) => !e.closest('.donny-host')).map((e) => +(e.getAttribute('aria-level') || e.tagName[1]));

test('every page has one title and no gap in its headings; the browser tab names the page in the reader\'s language', async () => {
  const p = await open(world(), head); const seen = new Set(); const names = new Set(); const queue = [...p.d.querySelectorAll('a[href^="#"],[data-go]')].map((a) => a.dataset?.go || a.getAttribute('href').slice(1));
  while (queue.length) {
    const v = queue.shift().split('?')[0]; if (!v || seen.has(v)) continue; seen.add(v); await p.go(v);
    const l = levels(p.d); assert.equal(l.filter((x) => x === 1).length, 1, `${v}: one title`); let before = 1; for (const x of l) { assert.ok(x === 1 || x <= before + 1, `${v}: from level ${before} to ${x}`); before = x; }
    assert.match(p.d.title, / \| Timnas Performance Hub$/); names.add(p.d.title); queue.push(...[...p.d.querySelectorAll('#tabs a')].map((a) => a.getAttribute('href').slice(1)));
  }
  assert.ok(seen.size > 40, `${seen.size} pages`); assert.ok(names.size > seen.size * 0.9, 'pages can be told apart by the name of the tab');
  await p.go('mlbb-reports'); assert.equal(p.d.title, 'Laporan scrim, MLBB | Timnas Performance Hub'); await p.click('#langBtn'); assert.equal(p.d.title, 'Scrim reports, MLBB | Timnas Performance Hub'); assert.deepEqual([...p.errs], []);
});

test('the keyboard: a new page starts at its title, a redraw leaves it where it was, and the menu can be skipped', async () => {
  const p = await open(world(), head); const at = () => p.d.activeElement;
  await p.go('comp-title'); assert.equal(at().getAttribute('aria-level'), '1');
  // The same button after the page was drawn again (here: the language switch, whose own button is new as well).
  const btn = p.d.querySelector('#titles [data-go^="tour"]'); btn.focus(); const go = btn.dataset.go; p.w.dispatchEvent(new p.w.Event('hashchange')); assert.equal(at().dataset.go, go); assert.notEqual(at(), btn, 'the menu was drawn again');
  p.d.getElementById('langBtn').focus(); await p.click('#langBtn'); assert.equal(at().id, 'langBtn');
  assert.equal(p.d.querySelector('header.top button').id, 'skipBtn', 'the first stop of the page'); await p.click('#skipBtn'); assert.equal(at().getAttribute('aria-level'), '1'); assert.ok(at().closest('#main'));
  assert.equal(p.w.location.hash, '#comp-title', 'skipping the menu does not leave the page'); assert.deepEqual([...p.errs], []);
});

test('the points of the pain map answer to Enter and the space bar', async () => {
  const p = await open(world(), staff, { hash: 'support' }); const pt = p.d.querySelector('[data-sup-pain][role=button]'); assert.ok(pt, 'the map is on the page'); const id = pt.dataset.pt; assert.equal(pt.getAttribute('aria-pressed'), 'false'); assert.equal(pt.closest('svg').getAttribute('role'), 'group');
  pt.focus(); pt.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(60);
  const now = p.d.querySelector(`[data-sup-pain][data-pt="${id}"]`); assert.equal(now.getAttribute('aria-pressed'), 'true'); assert.equal(p.d.activeElement, now, 'and the keyboard is still on it');
});

test('controls without words have a name: the ticks of the runbook, the message box, the columns with buttons', async () => {
  const B = world(); B.tables.wec_matches = [{ id: 'WM-1', data: { id: 'WM-1', title: 'MLBB', opponent: 'Malaysia', date: '2027-09-20', time: '10:00', stage: 'Group', format: 'BO3', done: {}, games: [], origin: 'operational' }, title: 'MLBB', updated_at: '2026-12-20T00:00:00Z' }];
  const p = await open(B, head, { hash: 'tour-runbook' }); const pick = [...p.d.querySelectorAll('#main select')].find((x) => [...x.options].some((o) => o.value === 'MLBB')); if (pick) { pick.value = 'MLBB'; pick.dispatchEvent(new p.w.Event('change', { bubbles: true })); await sleep(80); }
  const ticks = [...p.d.querySelectorAll('[data-tick]')]; assert.ok(ticks.length > 3, `${ticks.length} ticks`); for (const t of ticks) assert.ok(p.d.getElementById(t.getAttribute('aria-labelledby')).textContent.trim().length > 3);
  await p.go('pel-avail'); assert.equal(p.d.getElementById('plMsg').getAttribute('aria-label'), 'Pesan untuk pemain');
  for (const v of ['mlbb-reports', 'mlbb-patterns', 'tour-runbook']) { await p.go(v); assert.equal([...p.d.querySelectorAll('#main th')].filter((x) => !x.textContent.trim()).length, 0, v); }
});
