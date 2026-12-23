// V1.64 the season calendar as the staff change it: an event added, moved, cancelled, its results, the SEA Games entries.
import { isExtra } from '../src/core/titles.js';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { SEASON, applySeason, seasonList, cancelledEvents, announced, seaEntries, nextEvent, countdown, upcomingEvents, matchEvents, eventOn, eventById, playedEvents, lastEvent, onLine } from '../src/core/season.js';
import { seasonEvent, withEvent, withoutEvent, withEntries, shortName, eventId, isBuiltIn } from '../src/core/season_edit.js';
import { roadmap, SEA_EVENTS } from '../src/core/milestones.js';
import { reviewRecord } from '../src/core/event_review.js';

afterEach(() => applySeason(null));
const X = (x = {}) => ({ name: 'Asian Esports Cup 2027', start: '2027-03-05', end: '2027-03-09', place: 'Hanoi, Vietnam', titles: ['MLBB', 'CS2'], source: 'https://example.org/aec', by: 'Head Coach', lang: 'en', asOf: '2026-12-23', at: '2026-12-23T03:00:00.000Z', ...x });

test('a new event: every countdown moves to it, matches and days belong to it, and it goes away again', () => {
  assert.equal(nextEvent('2027-01-18').id, 'sea-games-2027'); assert.equal(nextEvent('2026-12-23', ['CS2']), null);
  const rec = seasonEvent(null, X()); assert.deepEqual([rec.id, rec.short, rec.by], ['asian-esports-cup-2027', 'Asian Esports Cup', 'Head Coach']);
  const doc = withEvent(null, rec); applySeason(doc);
  assert.equal(nextEvent('2027-01-18').id, rec.id); assert.equal(countdown('2026-12-23', ['CS2']).days, 72); assert.equal(eventOn('2027-03-06', 'CS2').id, rec.id);
  assert.deepEqual(matchEvents('2027-01-18', 'MLBB').slice(0, 2).map((e) => e.id), [rec.id, 'sea-games-2027'], 'in the order of the days');
  assert.deepEqual(seasonList().map((e) => e.start), [...seasonList().map((e) => e.start)].sort()); assert.ok(onLine('2026-12-23', rec.start) > 0);
  applySeason(withoutEvent(doc, rec.id)); assert.equal(seasonList().length, SEASON.length); assert.equal(eventById(rec.id), null);
});

test('a built-in event is moved: its place keeps both languages, its results stay, and the original days can come back', () => {
  const sea = eventById('sea-games-2027'); const rec = seasonEvent(sea, X({ ...sea, name: sea.name, start: '2027-10-02', end: '2027-10-13', place: sea.place.en, note: sea.note.en, source: sea.source, titles: sea.titles }));
  assert.equal(rec.id, 'sea-games-2027'); assert.deepEqual(rec.place, sea.place, 'typed text that did not change keeps its translation');
  const doc = withEvent({ events: [] }, rec); applySeason(doc); assert.equal(eventById('sea-games-2027').start, '2027-10-02'); assert.equal(eventById('sea-games-2027').edited, true); assert.equal(seasonList().length, SEASON.length, 'replaced, not listed twice');
  assert.ok(isBuiltIn(rec.id)); applySeason(withoutEvent(doc, rec.id)); assert.equal(eventById('sea-games-2027').start, sea.start);
  // Days for an event of which only the month was known.
  const enc = eventById('enc-2027'); applySeason(withEvent(null, seasonEvent(enc, X({ name: enc.name, start: '2027-11-08', end: '2027-11-21', place: 'Riyadh', titles: enc.titles, source: enc.source }))));
  assert.equal(eventById('enc-2027').month, undefined); assert.equal(nextEvent('2027-10-01').id, 'enc-2027', 'now it is counted down to');
  const wec = eventById('wec-2026'); applySeason(withEvent(null, seasonEvent(wec, X({ name: wec.name, start: wec.start, end: wec.end, place: wec.place.en, titles: wec.titles, source: wec.source, results: { ...wec.results, CS2: 'groups' } }))));
  assert.equal(eventById('wec-2026').results.CS2, 'groups'); assert.equal(eventById('wec-2026').results.MLBB, 'gold'); assert.ok(eventById('wec-2026').paths.MLBB, 'how it ended stays'); assert.equal(lastEvent('2026-12-23').event.overall.en, 'overall champion');
});

test('an announced event gets its days and leaves the list without dates; a cancelled one leaves every countdown but keeps its records', () => {
  assert.deepEqual(announced().map((e) => e.id), ['wec-2027']);
  const w = seasonEvent(null, X({ id: 'wec-2027', name: 'IESF WEC 2027', start: '2027-12-01', end: '2027-12-08' })); applySeason(withEvent(null, w)); assert.deepEqual(announced(), []); assert.equal(eventById('wec-2027').start, '2027-12-01');
  const fifae = eventById('fifae-2026'); const off = seasonEvent(fifae, X({ ...fifae, place: fifae.place.en, note: fifae.note.en, cancelled: true })); applySeason(withEvent(null, off));
  assert.equal(nextEvent('2026-12-23').id, 'sea-games-2027'); assert.ok(!upcomingEvents('2026-12-23').some((e) => e.id === 'fifae-2026')); assert.deepEqual(cancelledEvents().map((e) => e.id), ['fifae-2026']);
  assert.equal(eventById('fifae-2026').name, 'FIFAe Finals 2026', 'matches and reviews of it still find it');
});

test('results of an event that is over open its review and stand on the season card', () => {
  const doc = withEvent(null, seasonEvent(null, X({ results: { MLBB: 'gold' } }))); assert.equal(doc.events[0].results, undefined, 'no result before it is over');
  applySeason(doc); const e = eventById('asian-esports-cup-2027'); const done = seasonEvent(e, X({ asOf: '2027-03-10', results: { MLBB: 'silver', CS2: 'groups', 'Dota 2': 'gold', x: 'gold' } }));
  assert.deepEqual(done.results, { MLBB: 'silver', CS2: 'groups' }, 'only its own teams'); applySeason(withEvent(doc, done));
  assert.equal(playedEvents('2027-03-12')[0].id, e.id); assert.deepEqual(lastEvent('2027-03-12').results, [['MLBB', 'silver'], ['CS2', 'groups']]);
  assert.equal(reviewRecord(null, { eventId: e.id, title: 'MLBB', by: 'Coach' }).finish, 'silver');
});

test('what is refused: no name, no source, days the wrong way round, a phone number; a month and a single source are shown, not counted', () => {
  for (const [x, re] of [[{ name: ' ' }, /name of the event/], [{ start: '' }, /first day/], [{ start: '2072-03-05' }, /year/], [{ end: '2027-03-01' }, /before the first day/], [{ end: '2027-07-01' }, /more than 60 days/], [{ source: '' }, /link/], [{ source: 'http://example.org/a' }, /link/], [{ source: 'javascript:alert(1)' }, /link/], [{ note: 'Call 0812 3456 7890' }, /phone/], [{ by: '' }, /Who changed/]]) assert.throws(() => seasonEvent(null, X(x)), re, JSON.stringify(x));
  const m = seasonEvent(null, X({ month: true, start: '2027-02-14', end: '' })); assert.deepEqual([m.start, m.end, m.month], ['2027-02-01', '2027-02-28', true]); applySeason(withEvent(null, m)); assert.equal(nextEvent('2027-01-18').id, 'sea-games-2027');
  const r = seasonEvent(null, X({ reported: true, end: '' })); assert.equal(r.end, ''); applySeason(withEvent(null, r)); assert.equal(nextEvent('2027-01-18').id, 'sea-games-2027'); assert.ok(upcomingEvents('2027-01-18').some((e) => e.id === r.id));
  assert.equal(seasonEvent(null, X({ end: '' })).end, '2027-03-05', 'one day'); assert.equal(seasonEvent(null, X({ place: '' })).place.id, 'tempat belum diumumkan');
  assert.equal(shortName('Esports World Championship Asia Qualifier 2027'), 'Esports World'); assert.equal(eventId('Asian Esports Cup 2027', '2027-03-05', ['asian-esports-cup-2027']), 'asian-esports-cup-2027-2');
});

test('a damaged setting never breaks the calendar', () => {
  for (const doc of [undefined, {}, { events: 'x' }, { events: [null, {}, { id: 'a' }, { id: 'b', name: 'B', start: 'soon', place: {}, titles: [] }] }, { entries: 'x' }]) { applySeason(doc); assert.equal(seasonList().length, SEASON.length); assert.equal(nextEvent('2026-12-23').id, 'fifae-2026'); }
});

test('SEA Games entries: 13 events with an id that never changes; an event Indonesia does not enter needs no page (check 5)', () => {
  assert.equal(SEA_EVENTS.length, 13); assert.equal(new Set(SEA_EVENTS.map((e) => e.id)).size, 13); assert.deepEqual(SEA_EVENTS.map((e) => e.id).slice(0, 5), ['mlbb-men', 'mlbb-women', 'efootball-mobile', 'efootball-mixed', 'pubg-mobile']);
  const five = () => roadmap({}, '2026-12-23').items.find((m) => m.n === 5); assert.match(five().now.en, /^5 of 13\. Pages ready, waiting for the decision to enter: Honor of Kings men/);
  const rows = Object.fromEntries(SEA_EVENTS.map((e) => [e.id, { state: isExtra(e.title) ? 'skip' : 'enter', owner: e.id === 'mlbb-men' ? ' Coach  A ' : '' }])); rows['hok-men'] = { state: 'maybe', owner: '' }; rows['hok-women'] = { state: 'maybe', owner: '' }; rows['identity-v'] = { state: 'enter', owner: '' };
  const doc = withEntries({ events: [1] }, rows, { by: 'Head Coach', at: 'now' }); assert.deepEqual([doc.events, doc.entriesBy, doc.entries['mlbb-men'], doc.entries['hok-women']], [[1], 'Head Coach', { state: 'enter', owner: 'Coach A' }, undefined]);
  applySeason(doc); assert.equal(seaEntries()['gran-turismo'].state, 'skip'); assert.match(five().now.en, /^6 of 8\. Pages ready, waiting for the decision to enter: Honor of Kings men, Honor of Kings women\. Not entered: PUBG PC team/); assert.equal(five().status, 'part');
  rows['hok-men'].state = 'enter'; rows['hok-women'].state = 'skip'; applySeason(withEntries(null, rows, { by: 'H' })); assert.equal(five().status, 'done');
  assert.throws(() => withEntries(null, { 'mlbb-men': { state: 'enter', owner: 'Coach 081234567890' } }, { by: 'H' }), /phone/);
});
