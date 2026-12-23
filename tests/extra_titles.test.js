// V1.64 the SEA Games titles that open with the season calendar (src/core/titles.js): nobody sees them before the calendar
// says that Indonesia enters; then every list of the hub has them; the records and forms of each game work.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { SEVEN, EXTRA, EVERY_TITLE, isExtra, extraBy } from '../src/core/titles.js';
import { applySeason, assignedTitles, openTitles, SEASON_TITLES, SEA_EVENTS, seaTitles, inCharge, enters, eventById, nextEvent, follow } from '../src/core/season.js';
import { TITLES, ownerNote } from '../src/core/staff.js';
import { REPORT_TITLES, GAME_SPEC, scrimReport, resultText, lastResults, reportWhatsApp, unitOf } from '../src/core/reports.js';
import { TITLE_ORDER, rivalsOf, needRival, fieldForm } from '../src/core/competitors.js';
import { ROW_KIND, cleanRows, rowsFields, MOBA_SIDES, BR_MAPS, COMP_QUESTION } from '../src/core/comp_rows.js';
import { ACCOUNT_KIND, ROLE_HINT, newRoster } from '../src/core/rosters.js';
import { HUB_TITLES } from '../src/core/milestones.js';
import { defaultRunbook } from '../src/core/matchday.js';
import { WEAKNESS_TAGS } from '../src/core/weakness.js';
import { MONO } from '../src/hub/icons.js';
import { tr } from '../src/hub/i18n.js';

afterEach(() => { assignedTitles([]); applySeason(null); });
const ids = SEA_EVENTS.map((e) => e.id);
const entries = (state, only = ids) => ({ entries: Object.fromEntries(only.map((id) => [id, { state, owner: '' }])) });
const lists = () => ({ season: SEASON_TITLES, staff: TITLES.map((t) => t.id), reports: REPORT_TITLES, rivals: TITLE_ORDER, hub: HUB_TITLES });

test('as long as nothing is decided the hub has its seven teams, everywhere', () => {
  assert.equal(SEVEN.length, 7); assert.equal(EXTRA.length, 7); assert.equal(new Set(EVERY_TITLE).size, 14);
  for (const [name, xs] of Object.entries(lists())) assert.deepEqual([...xs].sort(), [...SEVEN].sort(), name);
  assert.deepEqual([...new Set(SEA_EVENTS.map((e) => e.title))].filter((t) => !isExtra(t)).sort(), [...seaTitles()].sort(), 'the SEA Games teams are the ones that have a team');
  assert.equal(SEA_EVENTS.length, 13); assert.ok(SEA_EVENTS.every((e) => EVERY_TITLE.includes(e.title)), 'each of the 13 events has a title');
});

test('"Enters" opens the team in every list at once; "does not enter" and a taken back decision close it; the records of the seven never move', () => {
  const same = SEASON_TITLES; applySeason({ entries: { 'hok-men': { state: 'enter', owner: 'Staf A' }, 'e-racing-duo': { state: 'enter', owner: 'Staf B' }, 'pubg-mobile': { state: 'skip', owner: '' } } });
  assert.deepEqual(openTitles(), ['Honor of Kings', 'E-Racing']); assert.equal(SEASON_TITLES, same, 'the same list, changed in place: whoever holds it has the new teams');
  for (const [name, xs] of Object.entries(lists())) assert.deepEqual([...xs].sort(), [...SEVEN, 'Honor of Kings', 'E-Racing'].sort(), name);
  assert.ok(seaTitles().includes('E-Racing')); assert.ok(!seaTitles().includes('PUBG Mobile'), 'not entered: the SEA Games are not its next event'); assert.equal(nextEvent('2027-02-01', ['PUBG Mobile'])?.id, undefined);
  assert.equal(nextEvent('2027-02-01', ['Honor of Kings']).id, 'sea-games-2027'); assert.deepEqual(eventById('wec-2026').titles.length, 7, 'the WEC that was played keeps its seven');
  assert.equal(ownerNote('Honor of Kings'), 'Staf A'); assert.equal(TITLES.find((t) => t.id === 'E-Racing').coach, 'Staf B'); assert.ok(enters('E-Racing'), 'one of its two events is enough');
  applySeason(entries('skip')); assert.deepEqual(openTitles(), []); assert.deepEqual(seaTitles(), []); assert.equal(SEASON_TITLES.length, 7, 'the teams stay in the hub, only the event goes');
  applySeason(null); for (const xs of Object.values(lists())) assert.equal(xs.length, 7);
});

test('a title given to a person opens for that person before the calendar does', () => {
  assignedTitles(['Identity V', 'MLBB']); assert.deepEqual(openTitles(), ['Identity V']); assert.ok(REPORT_TITLES.includes('Identity V')); assert.ok(seaTitles().includes('Identity V')); assert.equal(inCharge('Identity V'), '');
  applySeason(entries('enter', ['arena-of-valor'])); assert.deepEqual(openTitles(), ['Identity V', 'Arena of Valor']);
});

test('follow: the new teams stand where the list wants them, and leave without taking a neighbour along', () => {
  const nav = follow([{ id: 'home' }, { id: 'well' }], (t) => ({ id: t }), (xs) => xs.findIndex((x) => x.id === 'well'));
  applySeason(entries('enter', ['pubg-pc', 'gran-turismo'])); assert.deepEqual(nav.map((x) => x.id), ['home', 'PUBG PC', 'Gran Turismo 7', 'well']);
  applySeason(entries('enter', ['gran-turismo'])); assert.deepEqual(nav.map((x) => x.id), ['home', 'Gran Turismo 7', 'well']); applySeason(null); assert.deepEqual(nav.map((x) => x.id), ['home', 'well']);
});

test('every one of them brings what a team page needs, and all of it exists in Indonesian', () => {
  applySeason(entries('enter')); const views = EXTRA.map((t) => t.view); assert.equal(new Set(views).size, 7); assert.equal(new Set(Object.values(MONO)).size, Object.keys(MONO).length, 'two letters per team, no two the same');
  const missing = []; const say = (x) => { if (x && !/^(Blue|Red|Erangel|Miramar|Taego|Rondo|PSN ID)$/.test(x) && tr(x) == null) missing.push(x); };
  for (const t of EXTRA) {
    assert.match(t.view, /^t-[a-z0-9]+$/); assert.ok(t.short.length <= 8, t.id); assert.ok(['wl', 'points'].includes(t.spec.mode)); assert.ok(GAME_SPEC[t.id] === t.spec); assert.ok(t.words?.length >= 6 || WEAKNESS_TAGS[t.family]?.length, `${t.id}: words for what failed`);
    assert.ok(ACCOUNT_KIND[t.id] && ROLE_HINT[t.id] && MONO[t.id].length === 2, t.id); assert.ok(defaultRunbook(t.id).some((x) => x.item === t.prep.item), `${t.id}: its own line in the runbook`);
    assert.equal(rivalsOf(t.id, '2026-12-23').length, 10, `${t.id}: the nations of the SEA Games`); assert.doesNotThrow(() => needRival(t.id, 'Vietnam'));
    [`${t.spec.detail} (optional)`, `${t.spec.detail}:`, t.spec.hint, t.account, t.role, t.prep.item, t.comp, ...(t.words || []), ...(t.choices || [])].forEach(say);
  }
  assert.deepEqual(missing, []);
  assert.ok(fieldForm('Honor of Kings', [], rivalsOf('Honor of Kings', '2026-12-23')).withResults.length >= 2, 'public results to start from');
});

const R = (x) => ({ date: '2026-12-22', by: 'Coach A', partner: 'Team X', adjust: 'Start in time', focus: '', worked: '', failed: '', ...x });
test('racing is reported in races and points, in both languages', () => {
  applySeason(entries('enter')); const r = scrimReport(R({ title: 'Gran Turismo 7', played: '3', points: '30', avgPlacement: '2.3', chicken: '1' }), '2026-12-23');
  assert.equal(r.result.unit, 'races'); assert.equal(resultText(r.result), '30 pts in 3 races, avg place 2.3, 1 win'); assert.equal(tr(resultText(r.result)), '30 poin dalam 3 balapan, rata-rata posisi 2,3, 1 menang'); assert.equal(unitOf('E-Racing', 1), 'race');
  assert.match(reportWhatsApp(r, 'id'), /30 poin dari 3 balapan/); assert.deepEqual(lastResults([r], 'Gran Turismo 7').map((x) => [x.k, x.points, x.result]), [['p', 10, '30 / 3']]);
  for (const [x, re, id] of [[{ played: '', points: '10' }, /number of races is required/, 'Jumlah balapan wajib diisi (minimal 1).'], [{ played: '2', points: '10', chicken: '3' }, /Wins \(3\) cannot be more than races played \(2\)/, 'Kemenangan (3) tidak boleh lebih dari jumlah balapan (2).']]) {
    assert.throws(() => scrimReport(R({ title: 'E-Racing', ...x }), '2026-12-23'), (e) => re.test(e.message) && tr(e.message) === id, e => e); }
});

test('the rows of a report know the game: sides in Honor of Kings, four maps on PC, no rows where nothing is known', () => {
  applySeason(entries('enter')); assert.deepEqual(MOBA_SIDES['Honor of Kings'], ['blue', 'red']); assert.deepEqual(BR_MAPS['PUBG PC'], ['Erangel', 'Miramar', 'Taego', 'Rondo']);
  const br = cleanRows('PUBG PC', [{ map: 'Taego', place: '1', kills: '7' }, { map: 'Sanhok', place: '5', kills: '2' }]); assert.deepEqual(br.map((x) => x.map), ['Taego', undefined], 'a map that is not played there is not taken over');
  assert.equal(String(rowsFields('PUBG PC', br).points), String(10 + 7 + 3 + 2), 'same points as the Nations Cup'); assert.equal(cleanRows('Honor of Kings', [{ side: 'blue', res: 'win' }, { side: 'dire', res: 'loss' }])[1].side, undefined);
  for (const t of ['Gran Turismo 7', 'E-Racing', 'Identity V']) assert.equal(ROW_KIND[t], undefined); assert.match(COMP_QUESTION['Honor of Kings Women'], /Global Ban & Pick/); assert.equal(COMP_QUESTION['PUBG PC'], undefined);
  assert.equal(newRoster({ title: 'Honor of Kings', nation: 'Malaysia', names: 'A\nB', by: 'Coach A', source: 'https://example.org' }).title, 'Honor of Kings');
  assert.deepEqual(Object.keys(extraBy('sides')).sort(), ['Arena of Valor', 'Honor of Kings', 'Honor of Kings Women']);
});
