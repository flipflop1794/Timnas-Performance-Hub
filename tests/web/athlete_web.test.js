// V1.65 the page of one athlete and the morning check on the website: who sees and enters what, one tap on an ordinary
// morning, and the way from a name in the squad list to the player's own page.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { localDay, shiftDay } from '../../src/core/dates.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten by another test file */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const TODAY = localDay(); const ago = (n) => shiftDay(TODAY, -n);
const U = (id, name, roles, titles = []) => ({ id, email: `${id}@example.test`, password: 'pw', name, roles, titles });
const coach = U('u-m', 'Coach Mlbb', ['title_coach'], ['MLBB']); const other = U('u-p', 'Coach Pubgm', ['title_coach'], ['PUBG Mobile']); const head = U('u-h', 'Head Coach', ['head_coach']); const board = U('u-b', 'Board Member', ['leadership']); const physio = U('u-s', 'Physio', ['support']);
const FIVE = ['Arka', 'Bima', 'Cakra', 'Damar', 'Elang'];
function world() {
  const B = backend(); [coach, other, head, board, physio].forEach((u) => B.addUser(u));
  FIVE.forEach((ign, i) => B.tables.roster_players.push({ title: 'MLBB', ign, sort_order: i })); ['Surya', 'Tegar', 'Umar', 'Vino'].forEach((ign, i) => B.tables.roster_players.push({ title: 'PUBG Mobile', ign, sort_order: i }));
  const put = (table, id, title, data, at) => B.tables[table].push({ id, title, data: { id, title, origin: 'operational', ...data }, created_by: coach.id, created_at: at, updated_at: at });
  for (let i = 0; i < 40; i++) { const date = ago(42 - i); const at = `${date}T10:00:00.000Z`; const late = i >= 30;
    put('scrim_games', `g${i}`, 'MLBB', { game: 'mlbb', reportId: `r${i}`, date, gameNo: 1, partner: 'Partner', by: 'Coach Mlbb', result: i % 2 ? 'win' : 'loss', createdAt: at, players: FIVE.map((player, s) => ({ team: 'ours', slot: s, player, hero: ['Chou', 'Ling', 'Yve', 'Claude', 'Atlas'][s], stats: { kills: 3 + (i % 3), deaths: 2 + (i % 3) + (player === 'Bima' && !late ? 3 : 0), assists: 5 + (i % 4), gold: 9000 + 100 * (i % 7) } })) }, at); }
  put('scrim_reports', 'r39', 'MLBB', { date: ago(3), by: 'Coach Mlbb', partner: 'Partner', result: { won: 1, lost: 0 }, progress: 4, worked: 'Rotasi rapi. Bima sabar menunggu lord.', adjust: 'Latih vision.', playerNotes: 'Bima: panggilan makin jelas\nArka: ragu di tower kedua', createdAt: `${ago(3)}T10:00:00.000Z` }, `${ago(3)}T10:00:00.000Z`);
  return B;
}
async function open(B, who, hash = 'today', lang = 'en') {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', lang); w.__HUB_TEST_CLIENT__ = B.client(who.id); w.onerror = (m) => errs.push(String(m)); } });
  const w = dom.window, d = w.document;
  for (let i = 0; i < 120 && /Loading|Memuat/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(300);
  const p = { d, w, errs, text: () => d.getElementById('main').textContent.replace(/\s+/g, ' '), go: async (h) => { w.location.hash = h; await sleep(250); }, ds: () => [...d.querySelectorAll('.panel')].find((x) => /Who can train today|Siapa bisa latihan hari ini/.test(x.querySelector('h2')?.textContent || ''))?.textContent.replace(/\s+/g, ' ') || '',
    click: async (sel) => { const e = typeof sel === 'string' ? d.querySelector(sel) : sel; assert.ok(e, sel); e.click(); await sleep(80); }, set: (id, v) => { d.getElementById(id).value = v; } };
  return p;
}

test('an ordinary morning is one tap; the next morning starts from it; the board and other teams do not see it', async () => {
  const B = world(); const p = await open(B, coach);
  assert.match(p.ds(), /Save: 5 can train/); assert.equal(p.d.querySelectorAll('[data-ds][aria-pressed="true"]').length, 5); assert.equal(p.d.querySelectorAll('.ds-l input, .ds-l textarea').length, 0, 'nowhere to type a reason');
  await p.click('[data-ds="MLBB|Bima|limited"]'); await p.click('[data-ds="MLBB|Elang|out"]'); assert.match(p.ds(), /Save: 3 can train, 1 limited, 1 out/); await p.click('[data-ds-save]');
  const row = B.tables.daily_status[0]; assert.deepEqual([row.title, row.data.date, row.data.marks.Bima, row.data.marks.Elang, row.data.marks.Arka, row.data.by], ['MLBB', TODAY, 'limited', 'out', 'can', 'Coach Mlbb']);
  assert.match(p.ds(), /3 can train, 1 limited: Bima, 1 out: Elang Coach Mlbb, \d\d:\d\d WIB/); assert.equal(p.d.querySelector('[data-ds-save]'), null, 'saved: one line is left');
  // Next to the name on the team page and on the player's own page.
  await p.go('mlbb'); assert.match(p.text(), /Bima ?Limited today/); assert.doesNotMatch(p.text(), /Arka ?Can train/, 'only who is not all right is marked');
  await p.go('players?t=MLBB&p=Elang'); assert.match(p.text(), /Elang.*Out today/);
  // Tomorrow: yesterday's exceptions are where the form starts.
  row.data.date = ago(1); row.id = row.data.id = `DS-mlbb-${ago(1)}`; const q = await open(B, coach); assert.match(q.ds(), /Save: 3 can train, 1 limited, 1 out/); await q.click('[data-ds="MLBB|Elang|can"]'); await q.click('[data-ds-save]'); assert.match(q.ds(), new RegExp('1 limited: Bima \\(since')); assert.equal(B.tables.daily_status.length, 2);
  for (const who of [board, other]) { const x = await open(B, who); assert.doesNotMatch(x.text(), /Bima/, `${who.name} sees no name of this team`); assert.deepEqual(x.errs, []); }
  assert.equal((await open(B, board)).ds(), '', 'leadership has no such panel'); assert.deepEqual([...p.errs, ...q.errs], []);
});

test('the support staff fill in any team; the Head Coach sees all teams in a few lines', async () => {
  const B = world(); const s = await open(B, physio, 'support', 'id'); assert.match(s.ds(), /0 dari \d tim sudah diisi/); await s.click('[data-ds-open="PUBG Mobile"]'); await s.click('[data-ds="PUBG Mobile|Umar|limited"]'); await s.click('[data-ds-save="PUBG Mobile"]');
  assert.equal(B.tables.daily_status[0].data.marks.Umar, 'limited'); assert.equal(B.tables.daily_status[0].created_by, physio.id); assert.match(s.ds(), /3 bisa, 1 terbatas: Umar/);
  const h = await open(B, head); assert.match(h.ds(), /1 of \d teams filled in/); assert.match(h.ds(), /PUBG Mobile3 can train, 1 limited: Umar/); assert.ok([...h.d.querySelectorAll('.chip[data-ds-open]')].some((b) => b.textContent === 'MLBB'), 'the open teams are one tap away');
  await h.click('.chip[data-ds-open="MLBB"]'); await h.click('[data-ds-save="MLBB"]'); assert.match(h.ds(), /Everybody can ?MLBB/); assert.deepEqual([...s.errs, ...h.errs], []);
});

test('before the database update nothing is offered that could not be saved, and the page of an athlete still works', async () => {
  const B = world(); delete B.tables.daily_status; B.missing = new Set(['daily_status']); const p = await open(B, coach); assert.equal(p.ds(), ''); await p.go('players?t=MLBB&p=Bima'); assert.match(p.text(), /Won 5 of the last 10 games/); assert.doesNotMatch(p.text(), /Not filled in today|Can train, last/); assert.deepEqual(p.errs, []);
});

test('from a name in the squad list to the page of the player: games, a change that is sure, the coaches\' words, a goal', async () => {
  const B = world(); const p = await open(B, coach, 'mlbb'); const link = [...p.d.querySelectorAll('ul.people a')].find((a) => /Bima/.test(a.textContent)); assert.equal(link.getAttribute('href'), '#players?t=MLBB&p=Bima'); await p.go(link.getAttribute('href').slice(1)); await sleep(300);
  assert.match(p.text(), /Won 5 of the last 10 games/); assert.equal(p.d.querySelectorAll('.at-g li').length, 10); assert.match(p.text(), /Deaths ?2\.9before 6better/i); assert.match(p.text(), /Say it out loud: this got better\. Deaths per game: 6 before, 2\.9 in the last 10 games/);
  assert.match(p.text(), /Panggilan makin jelasPlayer note/); assert.match(p.text(), /Bima sabar menunggu lord\.Worked/); assert.doesNotMatch(p.text(), /ragu di tower/, 'a line about somebody else stays with them');
  // A goal that follows a number, then its update; the same record as before V1.65.
  p.set('gaG', 'Fewer deaths before the first lord'); p.set('gaM', 'Deaths per game in scrims'); p.set('gaSK', 'deaths'); p.set('gaST', '3.5'); await p.click('#gaAdd'); await sleep(400);
  const row = B.tables.player_plans[0]; assert.deepEqual([row.id, row.data.goals[0].stat], ['MLBB_Bima', { key: 'deaths', op: '<=', target: 3.5 }]); assert.match(p.text(), /on target ?Deaths 2\.9, target at most 3\.5/i);
  const gid = row.data.goals[0].id; p.set(`guS-${gid}`, 'at risk'); p.set(`guN-${gid}`, 'Two bad nights'); await p.click(`[data-goal-upd="${gid}"]`); await sleep(400); assert.equal(B.tables.player_plans[0].data.goals[0].status, 'at risk'); assert.match(p.text(), /For the next talk ?Goal at risk: Fewer deaths/);
  // The other players of the squad are one tap away, and the team's menu stays lit.
  assert.deepEqual([...p.d.querySelectorAll('.at-pick .subnav a')].map((a) => a.textContent), FIVE); await p.go('players?t=MLBB&p=Arka'); assert.match(p.text(), /Ragu di tower kedua/); assert.equal(p.d.querySelector('#tabs [aria-current="page"]').textContent, 'My team');
  assert.deepEqual(p.errs, []);
});

test('Indonesian, a team without a roster, and somebody else\'s team', async () => {
  const B = world(); const p = await open(B, coach, 'players?t=MLBB&p=Bima', 'id'); await sleep(300); assert.match(p.text(), /Menang 5 dari 10 game terakhir/); assert.match(p.text(), /tadinya 6/); assert.match(p.text(), /Sampaikan langsung: ini membaik/); assert.doesNotMatch(p.text(), /Won|before|Goals|The whole squad/);
  await p.go('players?t=PUBG%20Mobile&p=Surya'); assert.doesNotMatch(p.text(), /Surya/, 'a coach opens only the own team'); assert.match(p.text(), /Bima/);
  const h = await open(B, head, 'players?t=CS2'); await sleep(300); B.tables.roster_players.filter((r) => r.title === 'CS2').length || assert.match(h.text(), /No roster for CS2 yet|CS2/); assert.deepEqual([...p.errs, ...h.errs], []);
});
