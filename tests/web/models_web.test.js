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
  await until(() => p.d.querySelector('.rg')); const maps = [...p.d.querySelectorAll('.rg>li')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()); assert.equal(maps.length, 2); assert.match(maps[0], /^WMap 1Mirage, 13-9 First pistol round us We started on T Rounds with our first kill 12 Of those, rounds lost 3$/); assert.match(maps[1], /^LMap 2Inferno, 7-13$/, 'a map without taps shows its score alone');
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
  await until(() => p.d.querySelector('.rg-m')); assert.equal(p.d.querySelector('.rg-m').textContent.replace(/\s+/g, ' ').trim(), 'Gold at 8:00 behind First lord us');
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
  const at = (i) => `mdL-${p.d.querySelectorAll('.mlat')[i].dataset.ref.replace(/\W+/g, '_')}`; const [g0, g2] = [at(0), at(2)]; await p.tap(g0, 'lord1', 'us'); await p.tap(g0, 'gold8', 'ahead'); await p.tap(g2, 'lord1', 'them'); await p.click('[data-md-later="MLBB"]'); await until(() => B.tables.scouting_notes.length === 2);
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

// ---------------------------------------------------------------- opponents
import { rivalGame } from '../../src/core/habits.js';
const seen = (n, x) => Array.from({ length: n }, (_, i) => { const date = shift(today(), -20 + i); return { ...rivalGame({ title: 'MLBB', nation: 'Malaysia', vs: 'Myanmar', date, res: 'win', moments: { lord1: 'us', turtle1: 'them' }, picks: 'Fanny, Khufra', bans: 'Ling', by: 'Coach Rio', ...x }, new Date()), id: `RG-s${i}`, at: `${date}T10:00:00Z` }; });

test('opponents: a match is added in a minute, the next game of the series follows, and it can be taken back', async () => {
  const B = backend(); B.addUser(coach); const p = await open(B, 'mlbb-enemy'); await until(() => p.d.querySelector('[data-mr-save]')); const name = p.d.querySelector('[data-mr-save]').dataset.name; assert.match(p.text(), new RegExp(`No match of ${name} yet`)); assert.ok(p.d.querySelector('#mrForm-MLBB details').open, 'without matches the form is open');
  const sel = p.d.querySelector('[data-md-opp]'); sel.value = 'Philippines'; sel.dispatchEvent(new p.w.Event('change', { bubbles: true })); await until(() => /Add a match of Philippines/.test(p.text())); assert.equal(p.d.querySelector('[data-md-opp]').value, 'Philippines');
  await p.click('[data-mr-save]'); await until(() => /Did they win or lose/.test(p.text())); assert.equal(B.tables.scouting_notes.length, 0);
  p.set('mr-MLBB-vs', 'Malaysia'); p.set('mr-MLBB-res', 'win'); p.set('mr-MLBB-first', 'FP'); p.set('mr-MLBB-date', shift(today(), -1)); p.set('mr-MLBB-event', 'Sample Cup'); await p.tap('mr-MLBB-m', 'lord1', 'us'); await p.tap('mr-MLBB-m', 'gold8', 'behind'); assert.match(p.d.querySelector('#mrForm-MLBB .km').textContent, /PhilippinesOpponent/, 'the taps carry the name of the team');
  p.set('mr-MLBB-p0', 'Fanny'); p.set('mr-MLBB-p1', 'Lunox'); p.set('mr-MLBB-b0', 'Ling'); await p.click('[data-mr-save]'); await until(() => B.tables.scouting_notes.length); const r = B.tables.scouting_notes[0].data;
  assert.deepEqual(plain({ kind: r.kind, nation: r.nation, vs: r.vs, event: r.event, result: r.result, first: r.first, moments: r.moments, picks: r.picks, bans: r.bans, by: r.by }), { kind: 'rival_game', nation: 'Philippines', vs: 'Malaysia', event: 'Sample Cup', result: 'win', first: 'FP', moments: { gold8: 'behind', lord1: 'us' }, picks: ['Fanny', 'Lunox'], bans: ['Ling'], by: 'Coach Rio' });
  await until(() => /Saved\. The next game/.test(p.text())); assert.equal(p.d.getElementById('mr-MLBB-vs').value, 'Malaysia'); assert.equal(p.d.getElementById('mr-MLBB-event').value, 'Sample Cup'); assert.equal(p.d.getElementById('mr-MLBB-res').value, ''); assert.equal(p.d.getElementById('mr-MLBB-p0').value, ''); assert.equal(p.d.querySelectorAll('#mrForm-MLBB [aria-pressed="true"]').length, 0);
  await until(() => /1 match seen/.test(p.text())); assert.match(p.text(), /1 match seen, they won 1 of 1/); assert.equal(p.d.getElementById('mr-MLBB-vs').value, 'Malaysia', 'also after the page has the new match'); await p.click('[data-mr-off]'); await until(() => B.tables.scouting_notes[0].data.retired); await until(() => /No match of Philippines yet/.test(p.text()));
});

test('opponents: habits, the meeting with us and the check, in Indonesian; the drill goes into the plan', async () => {
  const B = backend(); B.addUser(coach); season(B, mlbbSessions({ sessions: 8, end: shift(today(), -1), get: { lord1: 0.25 } })); for (const n of seen(12)) put(B, 'scouting_notes', n);
  const p = await open(B, 'mlbb-enemy', 'id'); await until(() => /Jika bertemu Malaysia/.test(p.text())); const s = p.text(); assert.match(s, /Paling berbahaya di sini: lord pertama/); assert.match(s, /Lord pertama: biasanya milik mereka, 12 dari 12 match/); assert.match(s, /Turtle pertama: jarang milik mereka, 0 dari 12 match/); assert.match(s, /Fanny12 dari 12, menang 12|Fanny 12 dari 12, menang 12/); assert.match(s, /Momen kunci: \d+ dari \d+ tebakan benar/); assert.ok(!/undefined|NaN|null/.test(s));
  const bar = p.d.querySelector('.mduel .dbar'); assert.match(bar.getAttribute('aria-label'), /^kita \d+%, Malaysia \d+%$/); assert.ok(p.d.querySelector('[data-md-drill="MLBB|lord1|0"]'));
  assert.ok(p.d.querySelector('.subnav a[href="#mlbb-model"]')); assert.equal(p.d.querySelector('#tabs [aria-current="page"]').textContent, 'Model AI', 'the page belongs to the model tab');
});

test('an official match against Indonesia, noted from their side, is a game of our own model', async () => {
  const B = backend(); B.addUser(coach); for (const n of seen(5, { vs: 'Indonesia', res: 'loss' })) put(B, 'scouting_notes', n); const p = await open(B, 'mlbb-model'); await until(() => /5 games with key moments, 5 with a result/.test(p.text())); assert.match(p.text(), /First lord\s*0 of 5 games/);
});

test('PUBG Mobile: the teams of the logged lobbies are listed with their points', async () => {
  const B = backend(); B.addUser(coach); const rows = []; for (let i = 0; i < 4; i++) [['INA', 3, 5], ['MGL', 1, 9], ['THA', 10, 2]].forEach(([team, placement, elims]) => rows.push({ match_id: `m${i}`, date: shift(today(), -5 + i), team, placement, elims, drop_contested: 0, vehicle_by_3min: 1, zone_entry: 'early', map: 'Erangel' }));
  B.tables.pubgm_logs.push({ id: 'l1', title: 'PUBG Mobile', data: { kind: 'matches', rows, origin: 'operational' }, created_by: 'u-x', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' });
  const p = await open(B, 'pubgm-enemy'); await until(() => /Teams of the lobby/.test(p.text())); assert.match(p.text(), /MGL\s*19/); await p.click('[data-md-pick="PUBG Mobile|THA"]'); await until(() => /Add a match of THA/.test(p.text())); assert.ok(!p.d.getElementById('mr-PUBG_Mobile-vs'), 'a lobby has no single opponent');
});

// ---------------------------------------------------------------- practice that comes back, and the road to an event
test('a drill of the model comes back in the report of its session, and the page then says whether it worked', async () => {
  const B = backend(); B.addUser(coach); const t0 = today(); const tag = (s, p) => ({ reports: s.reports.map((r) => ({ ...r, id: p + r.id })), games: s.games.map((g) => ({ ...g, id: p + g.id, reportId: p + g.reportId })) });
  season(B, tag(csSessions({ sessions: 7, seed: 5, end: shift(t0, -20), conv: 0.55 }), 'a')); season(B, tag(csSessions({ sessions: 7, seed: 3, end: shift(t0, -1), conv: 0.92 }), 'b'));
  const first = shift(t0, -18); const rep = B.tables.scrim_reports.filter((r) => r.data.date >= first).sort((x, y) => x.data.date.localeCompare(y.data.date))[0]; rep.data.drills = [{ name: 'Five against four', criterion: 'x', met: 'yes', factor: 'conv' }];
  put(B, 'scrim_sessions', { id: 'SC-9', title: 'CS2', date: t0, partner: 'Partner Next', partnerLevel: 'Tier 2', focus: 'Trades', status: 'planned', matches: '1', by: 'Coach Rio', origin: 'operational', blocks: [{ name: 'Hold the lead', minutes: 30, objective: 'Trades', criterion: '3 of 4', factor: 'conv' }], createdAt: '2026-12-01T10:00:00Z' });
  const p = await open(B, 't-cs2-model'); await until(() => /Did the practice work/.test(p.text())); assert.match(p.text(), /Rounds won with five against four better\s*Before: \d+% in \d+ maps\. Since then: \d+% in \d+\. Trained 1 time since .*, target met 1/);
  // The planned session of today: its drill is asked for in the report, and the answer carries the point it trains.
  await p.go('t-cs2-reports'); await until(() => p.d.querySelector('[data-rp-fill]')); const chip = [...p.d.querySelectorAll('[data-rp-fill]')].find((b) => /SC-9/.test(b.dataset.rpFill)); assert.ok(chip, 'the planned session is offered'); chip.click(); await until(() => p.d.getElementById('rp-CS2-dr0')); assert.match(p.text(), /Planned drills\s*Hold the lead/);
  p.set('rp-CS2-dr0', 'no'); p.set('rpr-CS2-0-map', 'Mirage'); p.set('rpr-CS2-0-us', '13'); p.set('rpr-CS2-0-them', '9'); p.set('rp-CS2-adjust', 'Trade in pairs'); const n = B.tables.scrim_reports.length; await p.click('[data-report-save="CS2"]'); await until(() => B.tables.scrim_reports.length > n);
  assert.deepEqual(plain(B.tables.scrim_reports.at(-1).data.drills || null), [{ name: 'Hold the lead', criterion: '3 of 4', met: 'no', factor: 'conv' }], p.d.getElementById('rpMsg-CS2')?.textContent);
  await p.go('t-cs2-model'); await until(() => /Trained 2 times/.test(p.text())); assert.match(p.text(), /Trained 2 times since .*, target met 1/);
});

test('the training road: proposed, changed, started, measured, changed again and ended', async () => {
  const B = backend(); B.addUser(coach); season(B, mlbbSessions({ sessions: 8, end: shift(today(), -1), get: { lord1: 0.2 } })); const p = await open(B, 'mlbb-model'); await until(() => /Proposed training road/.test(p.text())); const t0 = today();
  assert.match(p.text(), /Proposed training road to SEA Games 2027/); const picks = () => [...p.d.querySelectorAll('.mblk select[data-md-road^="k|"]')]; const lens = () => [...p.d.querySelectorAll('.mblk select[data-md-road^="weeks|"]')]; const n = picks().length; assert.ok(n >= 3); assert.equal(picks()[0].value, 'lord1'); assert.match(p.text(), /Wins in 100 games the model expects\s*Today\s*\d+\s*With every target reached\s*\d+/); assert.match(p.text(), /Nothing new\s*Repeat what works/);
  const change = async (el, v) => { el.value = v; el.dispatchEvent(new p.w.Event('change', { bubbles: true })); await sleep(80); };
  await change(lens()[0], '1'); assert.equal(lens()[0].value, '1'); await change(picks()[1], 'turtle1'); assert.equal(picks()[1].value, 'turtle1'); while (picks().length > 2) await p.click(`[data-md-road="del|MLBB|${picks().length - 1}"]`); await p.click('[data-md-road="add|MLBB"]'); assert.equal(picks().length, 3); await p.click('[data-md-road="del|MLBB|2"]');
  await p.click('[data-md-road="start|MLBB"]'); await until(() => B.tables.scouting_notes.length === 1); const r = plain(B.tables.scouting_notes[0].data); assert.equal(r.kind, 'road'); assert.equal(r.by, 'Coach Rio'); assert.equal(r.event.id, 'sea-games-2027'); assert.deepEqual(r.blocks.map((b) => [b.k, b.weeks, b.from]), [['lord1', 1, t0], ['turtle1', lensOf(r), shift(t0, 7)]]);
  await until(() => /Block 1 of 2: First lord/.test(p.text())); assert.ok(!/Practise first:/.test(p.text()), 'one instruction at a time'); assert.match(p.text(), /In this block so far: no game with this point noted\. 6 days left/); assert.match(p.text(), /The whole plan to SEA Games 2027/);
  await p.click('[data-md-road="edit|MLBB"]'); await until(() => /Change the plan/.test(p.text())); assert.equal(picks()[0].value, 'lord1'); await change(lens()[0], '3'); await p.click('[data-md-road="cancel|MLBB"]'); await until(() => /Block 1 of 2/.test(p.text()));
  await p.click('[data-md-road="edit|MLBB"]'); await change(lens()[0], '3'); await sleep(1100); await p.click('[data-md-road="start|MLBB"]'); await until(() => B.tables.scouting_notes.length === 2); const r2 = plain(B.tables.scouting_notes[1].data); assert.equal(r2.blocks[0].target, r.blocks[0].target); assert.equal(r2.blocks[0].to, shift(t0, 20)); await until(() => /20 days left/.test(p.text()));
  await p.click('[data-md-road="end|MLBB"]'); await until(() => /Proposed training road/.test(p.text())); assert.match(p.text(), /Practise first: First lord/); assert.ok(B.tables.scouting_notes[1].data.retired);
});
const lensOf = (r) => r.blocks[1].weeks;

// ---------------------------------------------------------------- the models on the pages coaches already use
const solo = { id: 'u-solo', email: 'solo@example.test', password: 'pw', name: 'Coach Solo', roles: ['title_coach'], titles: ['MLBB'] };
test('My day: a coach reads the one point and its drill; the Head Coach reads a line per team', async () => {
  const hc = { id: 'u-hc', email: 'hc@example.test', password: 'pw', name: 'Head Coach', roles: ['head_coach'], titles: [] }; const B = backend(); [solo, hc].forEach((u) => B.addUser(u)); season(B, mlbbSessions({ sessions: 8, end: shift(today(), -1), get: { lord1: 0.2 } }));
  let p = await open(B, 'today', 'en', solo.id); await until(() => /practise first: first lord/.test(p.text())); assert.match(p.text(), /MLBB: practise first: first lord\s*AI model\s*Ours: \d+% \(\d+ of 24 games\)\. A champion: 56%/); assert.ok(p.d.querySelector('.md [data-md-drill="MLBB|lord1|0"]')); assert.equal(p.d.querySelectorAll('.md .btn.primary').length, 0, 'the page keeps its own main action');
  p = await open(B, 'today', 'id', hc.id); await until(() => /Model AI, latih dulu/.test(p.text())); assert.match(p.text(), /MLBB.{0,400}?Model AI, latih dulu: lord pertama \(kita \d+%, juara 56%\)\. Buka/); assert.match(p.text(), /Model AI: menunggu momen kunci di laporan scrim\. Buka/); assert.ok(!/undefined|NaN/.test(p.text()));
  await p.go('mlbb'); await until(() => p.d.querySelector('.mday')); assert.match(p.d.querySelector('.mday').textContent, /Model AI, latih dulu: lord pertama/);
});

test('the plan of a session: one tap puts a drill of the model into the first free row and keeps what was typed', async () => {
  const B = backend(); B.addUser(solo); season(B, mlbbSessions({ sessions: 8, end: shift(today(), -1), get: { lord1: 0.2 } })); const p = await open(B, 'mlbb-scrims', 'en', solo.id); await until(() => p.d.querySelector('[data-md-fill]')); const chips = [...p.d.querySelectorAll('[data-md-fill]')]; assert.equal(chips.length, 3); assert.equal(chips[0].dataset.mdFill, 'MLBB|lord1|0');
  p.set('spP-MLBB', 'Partner Y'); p.set('spBn0-MLBB', 'My own drill'); chips[0].click(); await sleep(60); assert.equal(p.d.getElementById('spBn1-MLBB').value, 'First lord, played four times'); assert.equal(p.d.getElementById('spBf1-MLBB').value, 'lord1'); assert.equal(p.d.getElementById('spBm1-MLBB').value, '45'); assert.equal(p.d.getElementById('spP-MLBB').value, 'Partner Y'); assert.ok(p.d.getElementById('spFo-MLBB').value); assert.equal(chips[0].getAttribute('aria-pressed'), 'true');
  chips[0].click(); await sleep(40); assert.equal(p.d.getElementById('spBn2-MLBB').value, '', 'not twice'); p.set('spBn2-MLBB', 'x'); p.set('spBn3-MLBB', 'y'); chips[1].click(); await sleep(40); assert.match(p.d.getElementById('spMsg-MLBB').textContent, /All four drill rows are full/);
});

test('opponent card and the brief before a match carry the habits the model has counted', async () => {
  const B = backend(); B.addUser(solo); season(B, mlbbSessions({ sessions: 4, end: shift(today(), -1) })); for (const n of seen(6)) put(B, 'scouting_notes', n); const p = await open(B, 'comp-card', 'en', solo.id); await until(() => p.d.getElementById('ocN'));
  const sel = p.d.getElementById('ocN'); sel.value = 'Malaysia'; sel.dispatchEvent(new p.w.Event('change', { bubbles: true })); await until(() => /What they do, from 6 matches/.test(p.text())); assert.match(p.text(), /First lord: usually theirs, 6 of 6 matches\./); assert.match(p.text(), /They pick most: Fanny \(6 of 6\), Khufra \(6 of 6\)\./);
  await p.click('.oppcard [data-md-open]'); await until(() => /mlbb-enemy/.test(p.w.location.hash)); await until(() => /If we meet Malaysia/.test(p.text()));
});
