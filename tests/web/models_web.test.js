// V1.65 on the website with a fake database: the taps for the key moments in the report and on the MLBB check screen.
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
const coach = { id: 'u-rio', email: 'rio@example.test', password: 'pw', name: 'Coach Rio', roles: ['title_coach'], titles: ['eFootball', 'CS2', 'MLBB', 'PUBG Mobile'] };
async function open(B, hash, lang = 'en', who = coach.id) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`, beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who); } });
  const d = dom.window.document; const w = dom.window;
  for (let i = 0; i < 160 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(200);
  const set = (id, v) => { const e = d.getElementById(id); assert.ok(e, `box ${id}`); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const click = async (sel) => { const e = d.querySelector(sel); assert.ok(e, `button ${sel}`); e.click(); await sleep(60); };
  const go = async (h) => { w.location.hash = h; w.dispatchEvent(new w.HashChangeEvent('hashchange')); await sleep(250); };
  const tap = (id, k, v) => click(`[data-km-for="${id}"][data-km="${k}"][data-v="${v}"]`);
  return { d, w, set, click, tap, go, text: () => d.getElementById('main').textContent.replace(/\s+/g, ' ') };
}
const plain = (x) => JSON.parse(JSON.stringify(x));   // the page's objects belong to another window
const until = async (f) => { for (let i = 0; i < 80 && !f(); i++) await sleep(50); };

test('CS2 report: taps are kept with their map, checked against the score, survive a second map and an edit', async () => {
  const B = backend(); B.addUser(coach); const p = await open(B, 't-cs2-reports'); await until(() => p.d.getElementById('rpr-CS2-0-m'));
  p.set('rpr-CS2-0-map', 'Mirage'); p.set('rpr-CS2-0-us', '13'); p.set('rpr-CS2-0-them', '9');
  await p.tap('rpr-CS2-0-m', 'p1', 'us'); await p.tap('rpr-CS2-0-m', 'p2', 'them'); await p.tap('rpr-CS2-0-m', 'start', 'T');
  assert.match(p.d.querySelector('.km summary').textContent, /3 of 5/);
  await p.tap('rpr-CS2-0-m', 'p2', 'them'); assert.match(p.d.querySelector('.km summary').textContent, /2 of 5/, 'a second tap clears the answer');
  p.set('rpr-CS2-0-m-fk', '25'); assert.match(p.d.getElementById('rpr-CS2-sum').textContent, /first kills cannot be more than the rounds played \(22\)/);
  p.set('rpr-CS2-0-m-fk', '12'); p.set('rpr-CS2-0-m-fkl', '3'); assert.match(p.d.getElementById('rpr-CS2-sum').textContent, /1 map: 1 won, 0 lost/);
  await p.click('[data-rr-add="CS2"]');
  assert.equal(p.d.querySelector('[data-km-for="rpr-CS2-0-m"][data-km="p1"][data-v="us"]').getAttribute('aria-pressed'), 'true', 'the first map keeps its taps');
  assert.deepEqual([...p.d.querySelectorAll('.km')].map((x) => x.open), [false, true], 'the map being typed is the open one');
  p.set('rpr-CS2-1-map', 'Inferno'); p.set('rpr-CS2-1-us', '7'); p.set('rpr-CS2-1-them', '13');
  for (const [k, v] of Object.entries({ partner: 'Team Z', adjust: 'Faster trade on B' })) p.set(`rp-CS2-${k}`, v);
  await p.click('[data-report-save="CS2"]'); await until(() => B.tables.scrim_reports.length);
  const rep = B.tables.scrim_reports[0].data;
  assert.deepEqual(plain(rep.rows[0].m), { p1: 'us', start: 'T', fk: 12, fkl: 3 }); assert.equal('m' in rep.rows[1], false, 'a map without taps stays as it was');
  await until(() => /Key moments \(1 of 2\)/.test(p.text())); assert.match(p.text(), /Map 1\s*First pistol round: Us\. We started on: T\. Rounds with our first kill: 12\. Of those, rounds lost: 3\./);
  await p.click(`[data-rp-edit="${rep.id}"]`); await sleep(120);
  assert.equal(p.d.querySelector('[data-km-for="rpr-CS2-0-m"][data-km="p1"][data-v="us"]').getAttribute('aria-pressed'), 'true', 'editing shows the taps again');
  await p.tap('rpr-CS2-1-m', 'p1', 'them'); await p.click('[data-report-save="CS2"]'); await until(() => B.tables.scrim_reports[0].data.rows[1].m);
  assert.deepEqual(plain(B.tables.scrim_reports[0].data.rows.map((r) => r.m)), [{ p1: 'us', start: 'T', fk: 12, fkl: 3 }, { p1: 'them' }]);
});

test('PUBG Mobile and eFootball: the taps read Indonesian, and an impossible answer is named', async () => {
  const B = backend(); B.addUser(coach); const p = await open(B, 'pubgm-reports', 'id'); await until(() => p.d.getElementById('rpr-PUBG_Mobile-0-m'));
  assert.match(p.text(), /Momen kunci opsional, sepuluh detik\s*Tempat turunSepiBerebutKendaraan sebelum 3:00YaTidakMasuk zonaCepatTerlambat/);
  p.set('rpr-PUBG_Mobile-0-place', '2'); p.set('rpr-PUBG_Mobile-0-kills', '6'); await p.tap('rpr-PUBG_Mobile-0-m', 'zone', 'early'); await p.tap('rpr-PUBG_Mobile-0-m', 'third', 'no');
  assert.deepEqual(JSON.parse(p.d.getElementById('rpr-PUBG_Mobile-0-m').value), { zone: 'early', third: 'no' });
  await p.go('t-efootball-reports'); await until(() => p.d.getElementById('rpr-eFootball-0-m'));
  p.set('rpr-eFootball-0-us', '0'); p.set('rpr-eFootball-0-them', '2'); await p.tap('rpr-eFootball-0-m', 'g1', 'us');
  assert.match(p.d.getElementById('rpr-eFootball-sum').textContent, /Match 1: kita tidak mencetak gol di match ini\. Cek momen kuncinya\./);
});

const REAL = JSON.parse(readFileSync(new URL('../fixtures/mlbb_real_screens.json', import.meta.url), 'utf8'));
const board = JSON.parse(JSON.stringify(REAL[3].raw));
board.players.forEach((x) => { x.name_seen = x.side === 'left' ? ['Aran', 'Kevin', 'Drichel', 'Lyoni', 'Jull.'][x.slot - 1] : `Opp${x.slot}`; x.hero = REAL[3].truthHeroes[x.side][x.slot - 1]; x.hero_sure = true; });

test('MLBB: the check screen keeps the taps with the game, and a correction keeps them too', async () => {
  const B = backend(); B.addUser(coach); B.ai = async () => ({ data: { captureId: 'cap-1', raw: board, model: 'm' } });
  const p = await open(B, 'mlbb-reports'); let input; await until(() => (input = p.d.querySelector('[data-cap-shot="MLBB"]')));
  Object.defineProperty(input, 'files', { value: [new p.w.File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9])], 's.png', { type: 'image/png' })] }); input.dispatchEvent(new p.w.Event('change', { bubbles: true }));
  await until(() => p.d.getElementById('cg-MLBB-m')); await p.tap('cg-MLBB-m', 'lord1', 'us'); await p.tap('cg-MLBB-m', 'gold8', 'behind');
  p.set('cg-MLBB-po', 'FP'); await p.click('[data-cap-confirm="MLBB"]');
  p.set('rp-MLBB-partner', 'Partner Q'); p.set('rp-MLBB-adjust', 'Vision before lord'); await p.click('[data-report-save="MLBB"]'); await until(() => B.tables.scrim_games.length);
  assert.deepEqual(plain(B.tables.scrim_games[0].data.moments), { gold8: 'behind', lord1: 'us' }, B.tables.scrim_games.length ? '' : p.text().slice(-400));
  await until(() => /Key moments \(1 of 1\)/.test(p.text())); assert.match(p.text(), /Game 1\s*Gold at 8:00: Behind\. First lord: Us\./);
  await p.click('[data-cap-fix]'); await until(() => p.d.getElementById('cg-MLBB-m'));
  assert.equal(p.d.querySelector('[data-km-for="cg-MLBB-m"][data-km="lord1"][data-v="us"]').getAttribute('aria-pressed'), 'true');
  await p.tap('cg-MLBB-m', 'gold8', 'even'); await p.click('[data-cap-confirm="MLBB"]'); await until(() => B.tables.scrim_games.length > 1);
  assert.deepEqual(plain(B.tables.scrim_games[1].data.moments), { gold8: 'even', lord1: 'us' }); await until(() => B.tables.scrim_report_corrections.length); assert.match(JSON.stringify(B.tables.scrim_report_corrections[0]), /key moments changed/);
});

// ---------------------------------------------------------------- the page of a model and the overview
import { mlbbSessions, csSessions } from '../helpers/model_games.js';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const put = (B, t, rec) => { B.tables[t].push({ id: rec.id, title: rec.title, data: rec, created_by: 'u-x', created_at: rec.createdAt || '2026-12-01T10:00:00Z', updated_at: rec.createdAt || '2026-12-01T10:00:00Z' }); };
function season(B, s) { for (const r of s.reports) put(B, 'scrim_reports', r); for (const g of s.games) put(B, 'scrim_games', { ...g, origin: 'operational' }); }

test('model page on day one: it says where to start, what a champion does, and invites the first report', async () => {
  const B = backend(); B.addUser(coach); const p = await open(B, 'mlbb-model'); await until(() => /AI model/.test(p.text()) && /Start here/.test(p.text())); const s = p.text();
  assert.match(s, /MLBB: AI model/); assert.match(s, /Start here: Gold lead at 8:00/); assert.match(s, /The model has not seen our team yet/); assert.match(s, /0 games with key moments, 0 with a result/); assert.match(s, /What champions do/); assert.ok(!/undefined|NaN|null/.test(s));
  assert.equal(p.d.querySelectorAll('.mrow').length, 5); assert.ok(p.d.querySelector('.md a[href="#mlbb-reports"]')); assert.equal(p.d.querySelector('[data-md-later]'), null, 'nothing to teach yet');
  for (const a of p.d.querySelectorAll('.md a[target="_blank"]')) assert.match(a.href, /^https:\/\//);
});

test('a drill goes into the next planned session, comes back in its report, and the page says whether it worked', async () => {
  const B = backend(); B.addUser(coach); season(B, mlbbSessions({ sessions: 8, end: shift(today(), -1), get: { lord1: 0.2 } }));
  const plan = { id: 'SC-1', title: 'MLBB', date: shift(today(), 1), partner: 'Partner Next', partnerLevel: 'Tier 2', focus: 'Draft', status: 'planned', matches: '4', by: 'Coach Rio', origin: 'operational', blocks: [], createdAt: '2026-12-01T10:00:00Z' }; put(B, 'scrim_sessions', plan);
  const p = await open(B, 'mlbb-model'); await until(() => /Practise first/.test(p.text())); assert.match(p.text(), /Practise first: First lord/); assert.match(p.text(), /24 games with key moments, 24 with a result/);
  const btn = p.d.querySelector('[data-md-drill^="MLBB|lord1|0"]'); btn.click(); await until(() => B.tables.scrim_sessions[0].data.blocks.length); const b = B.tables.scrim_sessions[0].data.blocks[0];
  assert.deepEqual(plain({ name: b.name, minutes: b.minutes, factor: b.factor }), { name: 'First lord, played four times', minutes: 45, factor: 'lord1' }); await until(() => /In the session of/.test(p.text())); assert.match(p.text(), /In the session of .* vs Partner Next\. It comes back in that scrim report/);
  p.d.querySelector('[data-md-drill^="MLBB|lord1|0"]').click(); await until(() => /Already in the session/.test(p.text())); assert.equal(B.tables.scrim_sessions[0].data.blocks.length, 1, 'not twice');
  assert.equal(B.tables.scrim_sessions[0].data.focus, 'Draft', 'the coach\'s own focus stays');
});

test('without a planned session the drill opens the plan, filled in, and the point it trains is saved with it', async () => {
  const B = backend(); B.addUser(coach); season(B, csSessions({ sessions: 6, end: shift(today(), -1), conv: 0.55 })); const p = await open(B, 't-cs2-model'); await until(() => /Practise first/.test(p.text()));
  const btn = p.d.querySelector('[data-md-drill]'); const name = btn.closest('.mdr').querySelector('b').textContent; const f = btn.dataset.mdDrill.split('|')[1]; btn.click(); await until(() => /t-cs2-scrims/.test(p.w.location.hash)); await until(() => p.d.getElementById('spBn0-CS2')?.value);
  assert.equal(p.d.getElementById('spBn0-CS2').value, name); assert.equal(p.d.getElementById('spBf0-CS2').value, f); await until(() => /the drill is in this plan/.test(p.d.getElementById('spMsg-CS2')?.textContent || ''));
  p.set('spD-CS2', shift(today(), 2)); p.set('spP-CS2', 'Partner Y'); await p.click('[data-scrim-plan="CS2"]'); await until(() => B.tables.scrim_sessions.length); assert.equal(B.tables.scrim_sessions[0].data.blocks[0].factor, f, p.d.getElementById('spMsg-CS2')?.textContent);
});

test('games saved without key moments teach the model later, once', async () => {
  const B = backend(); B.addUser(coach); const s = mlbbSessions({ sessions: 3, per: 2, end: shift(today(), -1), moments: false }); season(B, s); const p = await open(B, 'mlbb-model', 'id'); await until(() => /Ajari model/.test(p.text()));
  assert.match(p.text(), /6 game tersimpan tanpa momen kunci/); assert.match(p.text(), /Model sudah melihat hasil kita, tapi belum tahu jalannya game/); await p.click('[data-md-later="MLBB"]'); await until(() => /Ketuk minimal satu momen kunci/.test(p.text())); assert.equal(B.tables.scouting_notes.length, 0);
  await p.tap('mdL-MLBB-0', 'lord1', 'us'); await p.tap('mdL-MLBB-0', 'gold8', 'ahead'); await p.tap('mdL-MLBB-2', 'lord1', 'them'); await p.click('[data-md-later="MLBB"]'); await until(() => B.tables.scouting_notes.length === 2);
  assert.deepEqual(B.tables.scouting_notes.map((x) => plain(x.data.moments)), [{ gold8: 'ahead', lord1: 'us' }, { lord1: 'them' }]); assert.ok(B.tables.scouting_notes.every((x) => x.data.kind === 'moments' && s.games.some((g) => g.id === x.data.ref)));
  await until(() => /4 game tersimpan tanpa momen kunci/.test(p.text())); assert.match(p.text(), /2 game dengan momen kunci, 6 dengan hasil/); assert.match(p.text(), /Tersimpan: model sudah belajar dari 2 lagi/);
  assert.equal([...p.d.querySelectorAll('.mlat [aria-pressed="true"]')].length, 0, 'the next three games start empty');
});

test('the overview shows a head coach all seven and a coach only their own; readers get no buttons; the sandbox shows nothing', async () => {
  const hc = { id: 'u-hc', email: 'hc@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] }; const boss = { id: 'u-boss', email: 'boss@example.test', password: 'pw', name: 'Leader', roles: ['leadership'], titles: [] };
  const B = backend(); [coach, hc, boss].forEach((u) => B.addUser(u)); season(B, mlbbSessions({ sessions: 6, end: shift(today(), -1), get: { lord1: 0.2 } }));
  let p = await open(B, 'models', 'en', hc.id); await until(() => /Seven games/.test(p.text())); assert.equal(p.d.querySelectorAll('.mo>li').length, 7); assert.match(p.text(), /MLBB Practise first: First lord/i); assert.match(p.text(), /18\s*of 25 games it needs/); assert.match(p.d.querySelector('.mo-p').getAttribute('aria-label'), /at champion level/);
  p = await open(B, 'models'); await until(() => p.d.querySelector('.mo')); assert.deepEqual([...p.d.querySelectorAll('.mo-n')].map((x) => x.textContent), ['MLBB', 'PUBG Mobile', 'eFootball', 'CS2']);
  p = await open(B, 'mlbb-model', 'en', boss.id); await until(() => /Practise first/.test(p.text())); assert.equal(p.d.querySelector('[data-md-drill]'), null); assert.equal(p.d.querySelector('[data-md-later]'), null);
  p = await open(B, 'mlbb-model', 'en', hc.id); await until(() => /Practise first/.test(p.text())); await p.click('#modeBtn'); await until(() => /learn from real records only/.test(p.text())); assert.ok(!/First lord/.test(p.text()));
});
