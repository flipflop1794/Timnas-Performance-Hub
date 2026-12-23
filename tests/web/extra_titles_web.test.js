// V1.64 a SEA Games title the hub had no team for, on the website: the Head Coach writes "Enters" in the season calendar,
// the team stands in the menu of everybody at once, its first steps and its report work, and taking the decision back
// closes the pages without losing what was written.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { EXTRA } from '../../src/core/titles.js';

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
const driver = { id: 'u-g', email: 'g@example.test', password: 'pw', name: 'Coach Balap', roles: ['title_coach'], titles: ['Gran Turismo 7'] };
const mlbb = { id: 'u-m', email: 'm@example.test', password: 'pw', name: 'Coach Mlbb', roles: ['title_coach'], titles: ['MLBB'] };
const boss = { id: 'u-a', email: 'a@example.test', password: 'pw', name: 'Admin', roles: ['admin'], titles: [] };
const lead = { id: 'u-l', email: 'l@example.test', password: 'pw', name: 'Pimpinan', roles: ['leadership'], titles: [] };
const world = () => { const B = backend(); [head, driver, mlbb, lead, boss].forEach((u) => B.addUser(u)); return B; };
async function open(B, who, { hash = 'overview', lang = 'id' } = {}) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(200);
  return { d, w, errs, text: () => d.getElementById('main').textContent, menu: () => d.getElementById('titles').textContent, msg: (id) => d.getElementById(id)?.textContent || '',
    go: async (h) => { w.location.hash = h; await sleep(120); },
    set: (id, v) => { const e = d.getElementById(id); assert.ok(e, id); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); },
    click: async (sel) => { const e = d.querySelector(sel); assert.ok(e, sel); e.click(); await sleep(100); } };
}
const enter = (B, ids, state = 'enter') => { B.tables.app_config = [{ key: 'season', data: { entries: Object.fromEntries(ids.map((id) => [id, { state, owner: '' }])) }, updated_at: new Date().toISOString() }]; };

test('"Enters" opens the team for everybody without a reload; its first steps lead to a roster and a report', async () => {
  const B = world(); const p = await open(B, head, { hash: 'tour-season' }); const other = await open(B, lead);
  assert.doesNotMatch(p.menu(), /Gran Turismo|Honor of Kings|Identity V/); assert.doesNotMatch(other.menu(), /Gran Turismo/); assert.match(p.d.getElementById('snSea').textContent, /siap, terbuka saat Indonesia ikut/);
  p.set('snE-hok-men', 'enter'); p.set('snO-hok-men', 'Staf A'); await p.click('[data-sn-entries]');
  assert.match(p.msg('snEMsg'), /Tersimpan\. Baru di menu: Honor of Kings\./); assert.match(p.menu(), /Honor of Kings/); assert.ok(p.d.querySelector('#snSea a[href="#t-hok"]'), 'the table links to its pages');
  await sleep(450); assert.match(other.menu(), /Honor of Kings/, 'the other screen has it too'); assert.match(other.text(), /Honor of Kings/, 'and the main dashboard its row');
  await p.go('t-hok'); assert.match(p.text(), /Langkah pertama tim ini/); assert.match(p.text(), /Staf A/); assert.match(p.text(), /Indonesia ikut Honor of Kings di SEA Games 2027/); assert.equal([...p.d.querySelectorAll('.steps .tag')].length, 1, 'only the person in charge is done');
  await p.click('.steps [data-rc-edit]'); p.set('rcNames', 'Pemain Satu\nPemain Dua'); await p.click('[data-rc-save]'); assert.match(p.text(), /2 pemain/); assert.match(p.text(), /Pemain Satu/);
  await p.go('t-hok-reports'); p.set('rp-Honor_of_Kings-partner', 'Tim Latih'); p.set('rp-Honor_of_Kings-won', '2'); p.set('rp-Honor_of_Kings-lost', '1'); p.set('rp-Honor_of_Kings-adjust', 'Rotasi lebih cepat'); await p.click('[data-report-save="Honor of Kings"]');
  assert.equal(B.tables.scrim_reports.length, 1); assert.equal(B.tables.scrim_reports[0].data.title, 'Honor of Kings'); assert.match(p.text(), /Tim Latih/);
  // The two buttons for words of what went wrong are the ones of the genre.
  assert.ok([...p.d.querySelectorAll('[data-rp-add]')].some((b) => /draft/i.test(b.textContent)));
  assert.deepEqual([...p.errs, ...other.errs], []);
});

test('taken back: the team leaves the menu, its address leads home, and the report is still there', async () => {
  const B = world(); enter(B, ['gran-turismo']); const p = await open(B, head, { hash: 't-gt7-reports' }); assert.match(p.text(), /Gran Turismo 7/);
  p.set('rp-Gran_Turismo_7-partner', 'Internal'); p.set('rp-Gran_Turismo_7-played', '3'); p.set('rp-Gran_Turismo_7-points', '30'); p.set('rp-Gran_Turismo_7-chicken', '4'); p.set('rp-Gran_Turismo_7-adjust', 'Rem lebih awal di tikungan 3');
  await p.click('[data-report-save="Gran Turismo 7"]'); assert.match(p.text(), /Kemenangan \(4\) tidak boleh lebih dari jumlah balapan \(3\)/); assert.equal(p.d.activeElement.id, 'rp-Gran_Turismo_7-chicken', 'the box that is wrong');
  p.set('rp-Gran_Turismo_7-chicken', '1'); await p.click('[data-report-save="Gran Turismo 7"]'); assert.equal(B.tables.scrim_reports.length, 1); assert.match(p.text(), /Laporan tersimpan \(30 poin dalam 3 balapan, 1 menang vs Internal\)/); await sleep(450); assert.match(p.text(), /· 1 sesi · 30 poin dalam 3 balapan/); assert.doesNotMatch(p.text(), /chicken|match menang/i);
  await p.go('tour-season'); p.set('snE-gran-turismo', 'skip'); await p.click('[data-sn-entries]'); assert.doesNotMatch(p.menu(), /Gran Turismo/); assert.match(p.d.getElementById('snSea').textContent, /tidak perlu/);
  await p.go('t-gt7-reports'); assert.doesNotMatch(p.text(), /Isi laporan scrim/); assert.equal(B.tables.scrim_reports.length, 1, 'nothing is deleted');
  p.w.location.hash = 'tour-season'; await sleep(120); p.set('snE-gran-turismo', 'enter'); await p.click('[data-sn-entries]'); await p.go('t-gt7-reports'); assert.match(p.text(), /30 poin dalam 3 balapan/, 'and it is back with the decision');
  assert.deepEqual(p.errs, []);
});

test('a coach who only has a new title sees that team, before the calendar says anything; nobody else does', async () => {
  const B = world(); const g = await open(B, driver, { hash: 'today' }); assert.match(g.menu(), /Gran Turismo 7|GT7/); assert.doesNotMatch(g.menu(), /MLBB|Honor of Kings/);
  await g.go('t-gt7'); assert.match(g.text(), /Langkah pertama tim ini/); assert.doesNotMatch(g.text(), /Indonesia ikut/, 'that is not decided yet'); assert.equal(g.d.querySelectorAll('.steps a[href="#tour-season"]').length, 0, 'naming somebody is for the Head Coach');
  const m = await open(B, mlbb, { hash: 'mlbb' }); assert.doesNotMatch(m.menu(), /Gran Turismo/); await m.go('t-gt7'); assert.doesNotMatch(m.text(), /Gran Turismo 7/);
  assert.deepEqual([...g.errs, ...m.errs], []);
});

test('all seven at once: every page of every new team opens, in both languages', async () => {
  const B = world(); enter(B, ['hok-men', 'hok-women', 'pubg-pc', 'gran-turismo', 'e-racing-solo', 'identity-v', 'arena-of-valor']);
  for (const lang of ['id', 'en']) {
    const p = await open(B, head, { lang });
    for (const t of EXTRA) for (const tab of ['', '-scrims', '-reports', '-trends', '-rivals', '-meta']) {
      await p.go(`${t.view}${tab}`); assert.equal(p.d.querySelector('#titles [aria-pressed="true"]')?.textContent.trim(), t.id, `${t.view}${tab}`); assert.ok(p.text().trim().length > 60, `${t.view}${tab} is not empty`);
      assert.doesNotMatch(p.text(), /undefined|NaN|\[object/, `${t.view}${tab}`); }
    await p.go('overview'); for (const t of EXTRA) assert.match(p.text(), new RegExp(t.id)); assert.deepEqual(p.errs, []);
  }
});

test('an admin gives somebody a title that is not open yet, and saving an account never drops one', async () => {
  const B = world(); const p = await open(B, boss, { hash: 'admin-users' }); await sleep(200);
  const box = (u, t) => p.d.getElementById(`ad-${u}-title-${t}`); assert.ok(box('u-g', 'Gran_Turismo_7').checked, 'what the account has is on its list, although the title is not in the menu'); assert.match(box('u-g', 'Gran_Turismo_7').closest('fieldset').textContent, /Belum ada di menu\. Jika dicentang, halamannya terbuka untuk orang ini\./);
  assert.ok(!box('u-m', 'Identity_V').checked); box('u-m', 'Identity_V').checked = true; await p.click('[data-admin-save="u-m"]'); await sleep(150);
  assert.deepEqual(B.tables.user_titles.filter((r) => r.user_id === 'u-m').map((r) => r.title).sort(), ['Identity V', 'MLBB']);
  await p.click('[data-admin-save="u-g"]'); await sleep(150); assert.deepEqual(B.tables.user_titles.filter((r) => r.user_id === 'u-g').map((r) => r.title), ['Gran Turismo 7']);
  const m = await open(B, mlbb, { hash: 't-idv' }); assert.match(m.text(), /Langkah pertama tim ini/); assert.deepEqual([...p.errs, ...m.errs], []);
  // Before the database update it does not know these titles, so they are not offered.
  const C = world(); C.missing = new Set(['event_reviews', 'roster_checks', 'backup_checks']); const q = await open(C, boss, { hash: 'admin-users' }); await sleep(200);
  assert.equal(q.d.getElementById('ad-u-m-title-Identity_V'), null); assert.ok(q.d.getElementById('ad-u-m-title-MLBB')); assert.ok(q.d.getElementById('ad-u-g-title-Gran_Turismo_7').checked);
});
