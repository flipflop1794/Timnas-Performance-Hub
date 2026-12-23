// V1.64 who we can meet follows the season calendar: the SEA Games nations can be scouted, old lists stay for old notes.
import { EVERY_TITLE } from '../src/core/titles.js';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { applySeason, eventById, SEA_NATIONS } from '../src/core/season.js';
import { seasonEvent, withEvent } from '../src/core/season_edit.js';
import { fieldsOf, nextField, rivalsOf, everyRival, needRival, rivalEvents, mainEvent, staleAfter, coverage, medalWeight, rivalNote, nationProfile, crossTitle, TITLE_ORDER, EVENTS } from '../src/core/competitors.js';
import { fieldEdit, fieldOf } from '../src/core/workspace.js';
import { newRoster, recordCheck, checkStatus } from '../src/core/rosters.js';
import { nationList, nationName, NATIONS_ID } from '../src/core/nations.js';
import { liveEntry } from '../src/core/scouting.js';

const NOW = '2026-12-23';
afterEach(() => applySeason(null));

test('every SEA Games title accepts the ten other nations of the federation; the lists before stay behind them', () => {
  assert.equal(SEA_NATIONS.length, 10); assert.ok(!SEA_NATIONS.includes('Indonesia'));
  for (const t of ['MLBB', 'MLBB Women', 'PUBG Mobile']) {
    assert.deepEqual(fieldsOf(t, NOW).map((e) => [e.id, e.over]), [['sea-games-2027', false], ['wec-2026', true]], t);
    assert.deepEqual(rivalsOf(t, NOW), SEA_NATIONS);
    for (const n of SEA_NATIONS) assert.doesNotThrow(() => needRival(t, n));
  }
  assert.deepEqual(fieldsOf('eFootball', NOW).map((e) => e.id), ['fifae-2026', 'sea-games-2027', 'wec-2026']);
  assert.equal(nextField('Dota 2', NOW), null, 'nothing ahead with a list of nations'); assert.equal(rivalsOf('Dota 2', NOW).length, 11, 'the last list stays readable');
  // Notes on nations of the event that is over are still accepted.
  assert.equal(rivalNote({ title: 'MLBB', nation: 'Nepal', note: 'x', source: 's', kind: 'observed', by: 'A' }).nation, 'Nepal');
  assert.throws(() => needRival('MLBB', 'Peru'), /Peru is not on the MLBB opponent list\. Add it on the Opponent card page first\./);
  assert.throws(() => needRival('Chess', 'Peru'), /Pick a title/);
});

test('an opponent the staff added can be written about; the menu shows each nation once, the next event first', () => {
  const recs = [fieldEdit({ title: 'MLBB', nation: 'RRQ Hoshi', action: 'add', by: 'Coach' })]; const F = fieldOf('MLBB', recs, NOW);
  assert.deepEqual(F.groups.map((g) => [g.id, g.nations.length]), [['sea-games-2027', 10], ['added', 1], ['wec-2026', 4]], 'Malaysia, Cambodia and Myanmar stand with the SEA Games only');
  assert.equal(F.all.length, 15); assert.equal(new Set(F.all).size, 15);
  assert.equal(F.list[0], 'Philippines', 'most medals on record in MLBB first'); assert.equal(F.list.at(-1), 'RRQ Hoshi');
  assert.throws(() => liveEntry({ title: 'MLBB', nation: 'RRQ Hoshi', type: 'note', text: 'x', by: 'A' }), /opponent list/);
  assert.equal(liveEntry({ title: 'MLBB', nation: 'RRQ Hoshi', also: F.added, type: 'note', text: 'x', by: 'A' }).nation, 'RRQ Hoshi');
  assert.deepEqual(nationProfile('RRQ Hoshi', { rivals: recs }).titles, ['MLBB']);
});

test('coverage looks ahead: the next event, its days, a limit for old notes that follows the calendar', () => {
  assert.deepEqual([null, 269, 121, 120, 46, 45, 3].map(staleAfter), [90, 90, 90, 45, 45, 21, 21]);
  const C = coverage({}, NOW); const of = (t) => C.find((c) => c.title === t);
  assert.deepEqual([of('MLBB').event.name, of('MLBB').event.days, of('MLBB').field, of('MLBB').limit], ['SEA Games 2027', 269, 10, 90]);
  assert.equal(of('MLBB').next[0], 'Philippines', 'four SEA Games golds: scout them first');
  assert.equal(of('CS2').event, null); assert.deepEqual(of('CS2').next, [], 'an event that is over asks for nothing');
  assert.equal(of('eFootball').event.name, 'FIFAe Finals 2026'); assert.equal(of('eFootball').limit, 21);
  assert.ok(medalWeight('MLBB', 'Philippines') > medalWeight('MLBB', 'Malaysia')); assert.equal(medalWeight('MLBB', 'Philippines', '2019-01'), 0, 'later results do not count for an earlier day');
});

test('events over all titles: the main one is the next with several of our titles', () => {
  assert.deepEqual(rivalEvents(NOW).map((e) => e.id), ['fifae-2026', 'sea-games-2027', 'wec-2026']); assert.equal(mainEvent(NOW).id, 'sea-games-2027');
  assert.equal(crossTitle({}, { event: 'sea-games-2027' }).length, 10); assert.ok(crossTitle({}, { event: 'sea-games-2027' }).every((r) => r.titles.length === 4));
  assert.deepEqual(nationProfile('Malaysia').events.map((e) => [e.id, e.titles.length]), [['sea-games-2027', 4], ['wec-2026', 3]]);
});

test('the staff write the nations of an event in the calendar, in either language; they can be scouted at once', () => {
  assert.equal(nationName('filipina'), 'Philippines'); assert.equal(nationName('TURKEY'), 'Türkiye'); assert.equal(nationName('Wakanda'), 'Wakanda');
  assert.deepEqual(nationList('Malaysia, Kamboja; Hong Kong, China\nIndonesia, malaysia'), ['Malaysia', 'Cambodia', 'Hong Kong, China']);
  assert.equal(new Set(Object.values(NATIONS_ID)).size, Object.keys(NATIONS_ID).length - 1, 'only the two English names of Ceko share one');
  const base = { by: 'Fayad', lang: 'id', asOf: NOW, titles: ['CS2'], source: 'https://esportsnationscup.com/en', start: '2027-11-01', month: true, name: 'Esports Nations Cup finals' };
  const rec = seasonEvent(eventById('enc-2027'), { ...base, nations: 'Vietnam, Filipina, Mongolia' });
  assert.deepEqual(rec.nations, ['Vietnam', 'Philippines', 'Mongolia']); assert.equal(rec.nationsFrom.id, 'diisi oleh Fayad');
  assert.equal(everyRival('CS2').includes('Vietnam'), false); applySeason(withEvent(null, rec));
  assert.equal(nextField('CS2', NOW).id, 'enc-2027'); assert.doesNotThrow(() => needRival('CS2', 'Vietnam')); assert.equal(rivalsOf('CS2', NOW).length, 3);
  assert.throws(() => seasonEvent(null, { ...base, nations: 'Team 7, x' }), /commas/);
  // A change that does not touch the nations keeps them, and where they came from.
  const sea = eventById('sea-games-2027'); const kept = seasonEvent(sea, { by: 'Fayad', lang: 'en', asOf: NOW, ...sea, place: 'Kuching', note: '', nations: undefined });
  assert.deepEqual(kept.nations, SEA_NATIONS); assert.match(kept.nationsFrom.en, /federation/i);
  assert.equal(seasonEvent(sea, { by: 'Fayad', lang: 'en', asOf: NOW, ...sea, place: 'Kuching', note: '', nations: SEA_NATIONS.join(', ') }).nationsFrom, sea.nationsFrom);
  // Cleared on purpose: nobody can be scouted for it, the lists of other events stay.
  applySeason(withEvent(null, seasonEvent(sea, { by: 'Fayad', lang: 'en', asOf: NOW, ...sea, place: 'x', note: '', nations: '' })));
  assert.equal(nextField('MLBB', NOW), null); assert.equal(rivalsOf('MLBB', NOW).length, 7);
});

test('a roster by hand: game names only, a source, then checked like the others', () => {
  const base = { title: 'MLBB', nation: 'Philippines', names: '*Player One\nPlayer Two, Player Three', source: 'https://example.org/roster', by: 'Analyst', date: '2027-08-01' };
  const tm = newRoster(base); assert.deepEqual(tm.players.map((p) => [p.ign, p.captain]), [['Player One', true], ['Player Two', false], ['Player Three', false]]);
  assert.match(tm.note, /example\.org/); assert.equal(checkStatus(tm, '2027-08-03').due, false); assert.equal(checkStatus(tm, '2027-08-08').due, true);
  assert.equal(recordCheck(tm, { date: '2027-08-08', by: 'A', names: 'Player One\nPlayer Two\nPlayer Four' }).checks.at(-1).result, 'changed');
  assert.throws(() => newRoster({ ...base, names: '' }), /one per line/); assert.throws(() => newRoster({ ...base, source: '' }), /where the roster is published/);
  assert.throws(() => newRoster({ ...base, names: 'A 081234567890' }), /phone or ID/); assert.throws(() => newRoster({ ...base, names: Array.from({ length: 13 }, (_, i) => `P${i}`).join('\n') }), /12 players/);
});

test('podiums: known titles, a date and a source on every line; nothing marked certain without one', () => {
  for (const e of EVENTS) { assert.ok(EVERY_TITLE.includes(e.title), e.title); assert.match(e.date, /^\d{4}(-\d\d(-\d\d)?)?$/); assert.ok(e.source, e.event); if (/one source/.test(e.source)) assert.equal(e.check, true, `${e.event}: one source = to confirm`); }
  assert.equal(new Set(EVENTS.map((e) => `${e.title}|${e.event}`)).size, EVENTS.length, 'each event once');
  assert.ok(TITLE_ORDER.every((t) => EVENTS.some((e) => e.title === t && e.event === 'IESF WEC 2026')), 'WEC 2026 on record for every title');
});
