// V1.65 a game entered by tapping portraits and buttons (src/hub/quick_pick.js): MLBB in pick order, Dota 2 without
// numbers. Counted here so that a later change cannot quietly make the form slow again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync(new URL('../dist/hub.html', import.meta.url), 'utf8');
const wait = (ms = 25) => new Promise((r) => setTimeout(r, ms));
async function open(hash, { lang = 'en', storage = null } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { runScripts: 'dangerously', url: `https://example.test/#${hash}`, beforeParse(w) {
    w.localStorage.setItem('hub-lang', lang); for (const [k, v] of storage || []) w.localStorage.setItem(k, v); w.claude = { use: async () => null }; w.console.error = (...a) => { throw new Error(a.join(' ')); }; } });
  await wait(40); const d = dom.window.document; let taps = 0;
  const $ = (id) => d.getElementById(id);
  const tap = async (el) => { assert.ok(el, 'button is there'); taps++; el.click(); await wait(5); };
  const set = (id, v) => { const e = $(id); assert.ok(e, id); e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new dom.window.Event(t, { bubbles: true })); };
  const hero = (p, h) => [...d.querySelectorAll('[data-cap-quick]')].find((b) => b.dataset.p === p && (b.dataset.h || '') === h);
  const seg = (id, v) => d.querySelector(`[data-cap-seg="${id}"][data-v="${v}"]`);
  return { dom, d, $, tap, set, hero, seg, taps: () => taps, reset: () => { taps = 0; } };
}
const OURS = [['Aran', 'Tigreal'], ['Kevin', 'Fanny'], ['Drichel', 'Lunox'], ['Lyoni', 'Claude'], ['Jull.', 'Yu Zhong']];
async function firstGame(h) {
  await h.tap(h.d.querySelector('[data-cap-manual]'));
  assert.equal(h.d.querySelector('[data-qp]'), null, 'no portraits while nobody has a known hero');
  OURS.forEach(([p, x], i) => { h.set(`cg-MLBB-${i}-player`, p); h.set(`cg-MLBB-${i}-hero`, x); });
  await h.tap(h.seg('cg-MLBB-result', 'win')); await h.tap(h.seg('cg-MLBB-po', 'FP')); await h.tap(h.d.querySelector('[data-cap-confirm]'));
  assert.match(h.$('capMsg-MLBB').textContent, /Game 1 confirmed \(win\)/);
  for (const [k, v] of Object.entries({ partner: 'ONIC', focus: 'Lord setups', worked: 'early game', adjust: 'vision before lord', progress: '3' })) h.set(`rp-MLBB-${k}`, v);
  await h.tap(h.d.querySelector('[data-report-save="MLBB"]')); await wait(40);
  assert.match(h.$('rpMsg-MLBB').textContent, /Report saved/); h.reset();
}

test('MLBB: the next game is nine taps, in pick order, and nothing is typed', async () => {
  const h = await open('mlbb-reports'); await firstGame(h);
  await h.tap(h.d.querySelector('[data-cap-manual]'));
  assert.ok(h.$('cg-MLBB-result').hidden, 'the select is replaced by buttons');
  await h.tap(h.seg('cg-MLBB-result', 'loss')); await h.tap(h.seg('cg-MLBB-po', 'SP'));
  for (const [p, x] of [...OURS].reverse()) await h.tap(h.hero(p, x));
  assert.equal(h.$('cg-MLBB-0-player').value, 'Jull.'); assert.equal(h.$('cg-MLBB-0-hero').value, 'Yu Zhong', 'first tap is P1');
  assert.equal(h.hero('Jull.', 'Yu Zhong').getAttribute('aria-pressed'), 'true');
  assert.match(h.d.querySelector('[data-qp-p="Jull."] .qp-n').textContent, /^P1/); assert.match(h.d.querySelector('[data-qp-p="Aran"] .qp-n').textContent, /^P5/);
  assert.equal(h.d.querySelector('[data-qp-name="MLBB-0"]').textContent, 'Jull.', 'the results table names the player');
  assert.equal(h.d.querySelector('#cg-MLBB-mvp option[value="4"]').textContent, 'Aran');
  await h.tap(h.d.querySelector('[data-cap-confirm]'));
  assert.match(h.$('capMsg-MLBB').textContent, /Game 1 confirmed \(loss\)/); assert.equal(h.taps(), 9);
});

test('MLBB: a second tap takes a player out, another hero is typed in the box, and a closed browser loses nothing', async () => {
  const h = await open('mlbb-reports'); await firstGame(h);
  await h.tap(h.d.querySelector('[data-cap-manual]'));
  await h.tap(h.hero('Aran', 'Tigreal')); await h.tap(h.hero('Kevin', 'Fanny'));
  await h.tap(h.hero('Aran', 'Tigreal'));
  assert.equal(h.$('cg-MLBB-0-player').value, ''); assert.equal(h.$('cg-MLBB-0-hero').value, '');
  await h.tap(h.hero('Drichel', ''));
  assert.equal(h.$('cg-MLBB-0-player').value, 'Drichel', 'the free place is used first'); assert.equal(h.d.activeElement.id, 'cg-MLBB-0-hero');
  h.set('cg-MLBB-0-hero', 'Yve'); assert.match(h.d.querySelector('[data-qp-p="Drichel"] .qp-n').textContent, /P1 Yve/);
  await h.tap(h.hero('Kevin', 'Fanny')); await h.tap(h.hero('Kevin', 'Fanny')); assert.equal(h.$('cg-MLBB-1-player').value, 'Kevin');
  await h.tap(h.seg('cg-MLBB-result', 'win')); await h.tap(h.seg('cg-MLBB-result', 'win')); assert.equal(h.$('cg-MLBB-result').value, '', 'a second tap clears the answer');
  await h.tap(h.seg('cg-MLBB-result', 'win')); await h.tap(h.d.querySelector('[data-km="lord1"][data-v="us"]'));
  const ls = h.dom.window.localStorage; const again = await open('mlbb-reports', { storage: Object.keys(ls).map((k) => [k, ls.getItem(k)]) });
  assert.equal(again.$('cg-MLBB-0-hero').value, 'Yve'); assert.equal(again.$('cg-MLBB-1-player').value, 'Kevin'); assert.equal(again.$('cg-MLBB-result').value, 'win');
  assert.equal(again.d.querySelector('[data-km="lord1"][data-v="us"]').getAttribute('aria-pressed'), 'true');
});

test('Dota 2: Dire turns the rows round, and a game needs no K/D/A, but never half of it', async () => {
  const h = await open('dota-reports'); await h.tap(h.d.querySelector('[data-cap-manual]')); const fid = 'Dota-2'; const key = h.d.querySelector('[id^="cg-"][id$="-our"]').id.slice(3, -4) || fid;
  assert.equal(h.$(`cg-${key}-0-side`).value, 'radiant');
  await h.tap(h.seg(`cg-${key}-our`, 'radiant')); assert.equal(h.$(`cg-${key}-our`).value, 'radiant', 'our team cannot be cleared by a second tap');
  await h.tap(h.seg(`cg-${key}-our`, 'dire'));
  assert.equal(h.$(`cg-${key}-0-side`).value, 'dire'); assert.equal(h.$(`cg-${key}-9-side`).value, 'radiant'); assert.ok(h.$(`cg-${key}-0-player`).value);
  ['Axe', 'Lina', 'Pudge', 'Lion', 'Juggernaut'].forEach((x, i) => h.set(`cg-${key}-${i}-hero`, x));
  await h.tap(h.seg(`cg-${key}-result`, 'win')); h.set(`cg-${key}-0-kills`, '4');
  await h.tap(h.d.querySelector('[data-cap-confirm]')); assert.match(h.$(`capMsg-${key}`).textContent, /K\/D\/A is required/);
  h.set(`cg-${key}-0-kills`, ''); await h.tap(h.d.querySelector('[data-cap-confirm]'));
  assert.match(h.$(`capMsg-${key}`).textContent, /Game 1 confirmed \(win\)/);
  await h.tap(h.d.querySelector('[data-cap-manual]')); assert.equal(h.$(`cg-${key}-our`).value, 'dire', 'the next game starts on the same side');
});
