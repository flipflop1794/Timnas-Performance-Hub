// V1.64 the titles of the hub. Seven teams played IESF WEC 2026. SEA Games 2027 has seven more titles in its programme
// that never had a page here; whether Indonesia enters them is PB ESI's decision. So each of them is ready below, and
// its team opens in every menu and list the moment the Head Coach writes "Enters" in the season calendar (or an admin
// gives somebody that title). Until then nobody sees it. Everything that is special to one of these games stands here,
// in one place; the seven teams keep their own lines in reports.js, comp_rows.js, rosters.js and matchday.js.
export const SEVEN = ['Dota 2', 'PUBG Mobile', 'MLBB', 'MLBB Women', 'eFootball', 'CS2', 'CS2 Women'];

const DRAFT = 'e.g. Blue side: bans A, B; first pick C; rotations too slow in game 2';
const moba = (x) => ({ spec: { mode: 'wl', unit: 'games', detail: 'Draft and key heroes', hint: DRAFT }, rows: 'moba', sides: ['blue', 'red'], choices: ['Blue', 'Red'], account: 'Game ID', role: 'e.g. Jungle',
  prep: { t: -90, item: 'Draft book: bans, flex picks, side plans', owner: 'Title coach' }, ...x });
const race = (x) => ({ spec: { mode: 'points', unit: 'races', detail: 'Tracks, cars and tyres', hint: 'e.g. Track, car class: fourth to second; time lost in sector 2; one stop too late' }, formats: ['Qualifying', 'Sprint race', 'Endurance race', 'Time trial', 'Internal'], account: 'PSN ID', role: 'e.g. Driver 1',
  words: ['qualifying pace', 'race pace', 'braking points', 'tyre wear', 'pit timing', 'overtaking', 'defending', 'contact and penalties'],
  prep: { t: -90, item: 'Car, tyres and stops written down per track', owner: 'Title coach' }, ...x });

// short: in narrow tables; mono: two letters where another app would show a logo; view: the start of its page addresses.
// family: which word list the report form offers for "what failed" (WEAKNESS_TAGS); words: its own list.
export const EXTRA = [
  moba({ id: 'Honor of Kings', short: 'HoK', mono: 'HK', view: 't-hok', family: 'moba', comp: 'Played in tournament draft (Global Ban & Pick)?' }),
  moba({ id: 'Honor of Kings Women', short: 'HoK W', mono: 'HW', view: 't-hokw', family: 'moba', comp: 'Played in tournament draft (Global Ban & Pick)?' }),
  // Same points as PUBG Mobile (10-6-5-4-3-2-1-1, one per elimination): S.U.P.E.R. rule, PUBG Nations Cup and Champions League 2026.
  { id: 'PUBG PC', short: 'PUBG', mono: 'PC', view: 't-pubgpc', family: 'br', rows: 'br', maps: ['Erangel', 'Miramar', 'Taego', 'Rondo'], choices: ['Erangel', 'Miramar', 'Taego', 'Rondo'], account: 'PUBG account name', role: 'e.g. IGL',
    spec: { mode: 'points', unit: 'matches', detail: 'Maps, drops and rotations', hint: 'e.g. Erangel x2, Taego x1; contested drop failed twice; late rotation' }, prep: { t: -90, item: 'Drop and rotation plan per map; fallback drop agreed', owner: 'Title coach' } },
  race({ id: 'Gran Turismo 7', short: 'GT7', mono: 'GT', view: 't-gt7' }),
  // Two events, solo and duo. The programme does not name the game (read 23 Dec 2026).
  race({ id: 'E-Racing', short: 'E-Racing', mono: 'ER', view: 't-eracing', account: 'Game account' }),
  { id: 'Identity V', short: 'IDV', mono: 'IV', view: 't-idv', choices: ['Hunter first', 'Survivors first'], account: 'Game ID', role: 'e.g. Hunter', words: ['cipher speed', 'rescue timing', 'kiting', 'hunter pressure', 'item use', 'map and character bans', 'communication', 'mechanics'],
    spec: { mode: 'wl', unit: 'games', detail: 'Maps, Hunter and Survivors', hint: 'e.g. Map A: three escapes as Survivors, two eliminations as Hunter; rescue too late' }, prep: { t: -90, item: 'Map and character bans, Hunter and Survivors per map', owner: 'Title coach' } },
  moba({ id: 'Arena of Valor', short: 'AoV', mono: 'AV', view: 't-aov', family: 'moba', comp: 'Played in tournament draft?' }),
];
export const EVERY_TITLE = [...SEVEN, ...EXTRA.map((t) => t.id)];
export const isExtra = (title) => EXTRA.some((t) => t.id === title);
// One property of all seven as a map by title, to stand beside the lines of the other teams.
export const extraBy = (key) => Object.fromEntries(EXTRA.filter((t) => t[key] !== undefined).map((t) => [t.id, t[key]]));
