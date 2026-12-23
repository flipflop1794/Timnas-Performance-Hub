// V1.47 one workspace per category (owner's request, 23 Nov 2026). Every title coach gets the same five tabs —
// My team, Opponents, Meta, Ask AI, Match prep — with the content and logic of their own game. MLBB Men is the
// template; the other categories switch on one by one (WORKSPACE_TITLES).
import { fieldsOf, medalWeight } from './competitors.js';
import { NATIONS_ID } from './nations.js';
import { localDay } from './dates.js';

export const WORKSPACE_TITLES = ['MLBB', 'MLBB Women'];

// ---------------------------------------------------------------- the opponent list per category
// Starts from the lists of the season calendar (competitors.js fieldsOf): the next event first. The category's staff can
// hide a nation or add one (a scrim partner, a club worth studying). Each change is a small record kept with the
// scouting notes (kind "field"); the newest per nation wins.
export function fieldEdit({ title, nation, action, by }) {
  const n = String(nation || '').trim().replace(/\s+/g, ' ');
  if (!fieldsOf(title).length) throw new Error('Pick a title.');
  if (!n || n.length > 60) throw new Error('Write the opponent name (up to 60 characters).');
  if (!['add', 'hide', 'show'].includes(action)) throw new Error('Choose add, hide or show.');
  if (!by || !String(by).trim()) throw new Error('Who made the change is required.');
  const at = new Date().toISOString();
  return { id: `FE-${title}-${n}-${at}`.replace(/[^\w-]+/g, '_').slice(0, 120), kind: 'field', title, nation: n, action, by: String(by).trim(), date: localDay(), at, origin: 'operational' };
}
// { list: the next event's nations (or the last one's), most medals on record in this title first, then the added ones;
//   all: also the nations of the other events; hidden: on a list but hidden; added: by the staff;
//   groups: [{ id, name, nations }] for a menu, each nation once, in the order of the published list }
export function fieldOf(title, records = [], asOf = localDay()) {
  const last = new Map();
  for (const r of records.filter((x) => x.kind === 'field' && x.title === title).sort((a, b) => String(a.at).localeCompare(String(b.at)))) last.set(r.nation.toLowerCase(), r);
  const events = fieldsOf(title, asOf); const published = [...new Set(events.flatMap((e) => e.nations))]; const isPub = (n) => published.some((p) => p.toLowerCase() === n.toLowerCase());
  const hidden = published.filter((n) => last.get(n.toLowerCase())?.action === 'hide');
  const added = [...last.values()].filter((r) => r.action === 'add' && !isPub(r.nation)).map((r) => r.nation).sort((a, b) => a.localeCompare(b));
  const seen = new Set(hidden); const groups = events.map((e) => ({ id: e.id, name: e.name, nations: e.nations.filter((n) => !seen.has(n) && seen.add(n)) }));
  if (added.length) groups.splice(1, 0, { id: 'added', name: '', nations: added });
  const list = [...[...(groups[0]?.nations || [])].sort((a, b) => medalWeight(title, b) - medalWeight(title, a)), ...added];
  return { list, all: [...new Set([...list, ...groups.flatMap((g) => g.nations)])], hidden, added, groups: groups.filter((g) => g.nations.length) };
}

// ---------------------------------------------------------------- Ask AI
// The opponent a question is about: the first opponent of the list named in it, in English or Indonesian ("Turkey", "Turki").
const ALIAS = { 'Türkiye': ['turkey', 'turki', 'turkiye'], 'Dominican Republic': ['dominika', 'dominican'] };
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function nationIn(question, list) {
  const q = ` ${fold(question).replace(/[^a-z0-9]+/g, ' ')} `;
  return list.find((n) => [fold(n), fold(NATIONS_ID[n]), ...(ALIAS[n] || [])].filter(Boolean).some((a) => q.includes(` ${a.replace(/[^a-z0-9]+/g, ' ').trim()} `))) || '';
}

// Starter questions per game, in Bahasa Indonesia and English. A tap fills the box; the coach can change it.
// "{opp}" becomes the first opponent on the list.
export const STARTERS = {
  mlbb: [
    ['Apa yang sebaiknya kita ban lawan {opp}?', 'What should we ban against {opp}?'],
    ['Hero kita mana yang paling sering di-ban lawan latih?', 'Which of our heroes get banned most in scrims?'],
    ['Apa yang paling sering gagal di scrim 2 minggu terakhir, dan apa latihannya?', 'What keeps failing in the last 2 weeks of scrims, and how do we train it?'],
    ['Hero meta mana yang belum kita kuasai?', 'Which meta heroes do we not have covered?'],
    ['Buat rencana 3 sesi scrim minggu ini.', 'Plan three scrim sessions for this week.'],
  ],
  dota: [
    ['Hero andalan pemain {opp} apa saja?', 'What are {opp}\'s players\' best heroes?'],
    ['Apa dari patch terbaru yang penting buat kita?', 'What in the current patch matters for us?'],
    ['Apa 4 ban kita untuk Bo1 lawan {opp}?', 'What are our 4 bans for a Bo1 against {opp}?'],
  ],
  cs2: [
    ['Map mana yang paling lemah buat kita?', 'Which maps are we weakest on?'],
    ['Veto kita lawan {opp} sebaiknya bagaimana?', 'What should our veto be against {opp}?'],
    ['Kenapa kita sering kalah ronde pistol?', 'Why do we lose pistol rounds?'],
  ],
  pubgm: [
    ['Di mana kita paling banyak kehilangan poin?', 'Where do we lose the most points?'],
    ['Apakah kita perlu rotasi lebih awal?', 'Should we rotate earlier?'],
    ['Apa yang perlu kita tahu tentang {opp}?', 'What should we know about {opp}?'],
  ],
  efootball: [
    ['Bagaimana {opp} biasanya mencetak gol?', 'How does {opp} usually score?'],
    ['Formasi mana yang paling berhasil bulan ini?', 'Which formation worked best this month?'],
    ['Apa yang harus diubah saat tertinggal satu gol?', 'What should I change when a goal down?'],
  ],
};
export const gameKey = (title) => (/^MLBB/.test(title) ? 'mlbb' : /^CS2/.test(title) ? 'cs2' : title === 'Dota 2' ? 'dota' : title === 'PUBG Mobile' ? 'pubgm' : title === 'eFootball' ? 'efootball' : '');
export function starters(title, opponents = [], lang = 'id') {
  const opp = opponents[0] || '';
  return (STARTERS[gameKey(title)] || []).filter((s) => opp || !s[0].includes('{opp}')).map((s) => (lang === 'id' ? s[0] : s[1]).replace('{opp}', opp));
}

// What the assistant always knows, so the coach never explains it: category, our squad, the opponent list, the
// event, the matches entered so far. Each item has an id the answer can cite.
export function workspaceContext({ title, squad = [], coaches = [], opponents = [], event = null, matches = [], asOf = localDay() }) {
  return [
    { id: 'W1', text: `Category: ${title}. Our squad: ${squad.join(', ') || 'not entered'}${coaches.length ? `; coach ${coaches.join(', ')}` : ''}.` },
    { id: 'W2', text: `Opponents in this category (${opponents.length}): ${opponents.join(', ') || 'none listed'}.` },
    { id: 'W3', text: `${event ? `Next event: ${event.name}, ${event.start} to ${event.end || event.start}, ${event.place.en}.` : 'Next event: none with confirmed dates for this category.'} Today: ${asOf}.` },
    ...(matches.length ? [{ id: 'W4', text: `Matches entered: ${matches.map((m) => `${m.date} vs ${m.opponent}${m.stage ? ` (${m.stage})` : ''}${m.result ? `: ${m.result.result} ${m.result.score || ''}` : ''}`).join('; ')}.` }] : []),
  ];
}
// A screenshot read by the hub's screenshot reader, as material the assistant can cite ("S1", "S2"...).
export function shotMaterial(n, kind, raw) {
  const s = JSON.stringify(raw || {});
  return { id: `S${n}`, kind, text: s.length > 4000 ? `${s.slice(0, 4000)}…` : s };
}
