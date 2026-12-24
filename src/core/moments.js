// V1.65 Key moments: at most five taps per game that tell how it was won or lost. They are what the seven models learn
// from (src/core/game_model.js). Every one is optional; a report without them is still a full report. The same taps
// describe an opponent's match watched on video, seen from that opponent's side.
// Kept inside the game (scrim_games: `moments`) or the row of the report (`m`), so no database change is needed.
const L = (en, id) => ({ en, id });
const WHO = [['us', L('Us', 'Kita')], ['them', L('Them', 'Lawan')]];
const WHO_OR_NONE = [WHO[0], ['none', L('Nobody', 'Tidak ada')], WHO[1]];
const STATE = [['ahead', L('Ahead', 'Unggul')], ['even', L('Even', 'Imbang')], ['behind', L('Behind', 'Tertinggal')]];
const YES = [['yes', L('Yes', 'Ya')], ['no', L('No', 'Tidak')]];

const MLBB = [
  { k: 'turtle1', at: 2, kind: 'who', opts: WHO, name: L('First turtle', 'Turtle pertama') },
  { k: 'tower1', at: 4, kind: 'who', opts: WHO, name: L('First turret', 'Turret pertama') },
  { k: 'gold8', at: 8, kind: 'state', opts: STATE, name: L('Gold at 8:00', 'Gold menit 8') },
  { k: 'lord1', at: 9, kind: 'who', opts: WHO, name: L('First lord', 'Lord pertama') },
];
const DOTA = [
  { k: 'lanes10', at: 10, kind: 'state', opts: STATE, name: L('Gold at 10:00', 'Gold menit 10') },
  { k: 'tower1', at: 12, kind: 'who', opts: WHO, name: L('First tower', 'Tower pertama') },
  { k: 'nw20', at: 20, kind: 'state', opts: STATE, name: L('Gold at 20:00', 'Gold menit 20') },
  { k: 'torm1', at: 21, kind: 'who', opts: WHO, name: L('First Tormentor', 'Tormentor pertama') },
  { k: 'rosh1', at: 23, kind: 'who', opts: WHO, name: L('First Roshan', 'Roshan pertama') },
];
const CS = [
  { k: 'p1', at: 1, kind: 'who', opts: WHO, name: L('First pistol round', 'Pistol round pertama') },
  { k: 'p2', at: 13, kind: 'who', opts: WHO, name: L('Second pistol round', 'Pistol round kedua') },
  { k: 'start', at: 0, kind: 'pick', opts: [['CT', L('CT', 'CT')], ['T', L('T', 'T')]], name: L('We started on', 'Kita mulai di') },
  { k: 'fk', at: 24, kind: 'count', max: 40, name: L('Rounds with our first kill', 'Ronde dengan kill pertama kita') },
  { k: 'fkl', at: 24, kind: 'count', max: 40, name: L('Of those, rounds lost', 'Dari itu, ronde yang kalah') },
];
const PUBGM = [
  { k: 'drop', at: 1, kind: 'flag', good: 'free', opts: [['free', L('Free', 'Sepi')], ['hot', L('Contested', 'Berebut')]], name: L('Landing', 'Tempat turun') },
  { k: 'car', at: 3, kind: 'flag', good: 'yes', opts: YES, name: L('Vehicle by 3:00', 'Kendaraan sebelum 3:00') },
  { k: 'zone', at: 10, kind: 'flag', good: 'early', opts: [['early', L('Early', 'Cepat')], ['late', L('Late', 'Terlambat')]], name: L('Into the zone', 'Masuk zona') },
  { k: 'four', at: 15, kind: 'flag', good: 'yes', opts: YES, name: L('All four alive at zone 4', 'Berempat masih hidup di zona 4') },
  { k: 'third', at: 16, kind: 'flag', good: 'no', opts: YES, name: L('Hit by a third team', 'Diserang tim ketiga') },
];
const FOOT = [
  { k: 'g1', at: 1, kind: 'who', opts: WHO_OR_NONE, name: L('First goal', 'Gol pertama') },
  { k: 'ht', at: 45, kind: 'state', opts: [['ahead', L('Ahead', 'Unggul')], ['even', L('Level', 'Imbang')], ['behind', L('Behind', 'Tertinggal')]], name: L('At half-time', 'Saat turun minum') },
  { k: 'late', at: 75, kind: 'who', opts: WHO_OR_NONE, name: L('Goal after 75:00', 'Gol setelah menit 75') },
  { k: 'set', at: 90, kind: 'who', opts: WHO_OR_NONE, name: L('Goal from a set piece', 'Gol dari bola mati') },
];
export const MOMENTS = { MLBB, 'MLBB Women': MLBB, 'Dota 2': DOTA, CS2: CS, 'CS2 Women': CS, 'PUBG Mobile': PUBGM, eFootball: FOOT };
export const momentsOf = (title) => MOMENTS[title] || [];
export const momentBy = (title, k) => momentsOf(title).find((m) => m.k === k) || null;

const need = (c, m) => { if (!c) throw new Error(m); };
const parse = (raw) => { if (!raw) return {}; if (typeof raw === 'object') return raw; try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
// As typed → only what is known and possible. row: the result of the same game, to catch a slip of the finger
// (`us`, `them` as rounds or goals). where: "Map 2", for the sentence shown to the coach.
export function cleanMoments(title, raw, row = null, where = '') {
  const src = parse(raw); const out = {}; const at = where ? `${where}: ` : '';
  for (const m of momentsOf(title)) {
    const v = src[m.k]; if (v === '' || v == null) continue;
    if (m.kind === 'count') { const n = Number(v); need(Number.isInteger(n) && n >= 0 && n <= m.max, `${at}first kills must be whole numbers from 0 to ${m.max}.`); out[m.k] = n; }
    else if (m.opts.some(([o]) => o === v)) out[m.k] = v;
  }
  if (out.fkl != null) need(out.fk != null && out.fkl <= out.fk, `${at}rounds lost after our first kill cannot be more than the rounds with our first kill.`);
  if (row && out.fk != null && row.us != null) {
    need(out.fk <= row.us + row.them, `${at}first kills cannot be more than the rounds played (${row.us + row.them}).`);
    if (out.fkl != null) need(out.fkl <= row.them && out.fk - out.fkl <= row.us, `${at}first kills and the round score do not fit together. Check both numbers.`);
  }
  if (row && title === 'eFootball' && row.us != null) {
    const goals = { us: row.us, them: row.them };
    for (const k of ['g1', 'late', 'set']) if (goals[out[k]] === 0) need(false, `${at}${out[k] === 'us' ? 'our side' : 'the other side'} scored no goal in this match. Check the key moments.`);
    if (out.g1 === 'none') need(row.us + row.them === 0, `${at}there were goals in this match, so somebody scored first.`);
  }
  return out;
}
export const hasMoments = (m) => !!m && Object.keys(m).some((k) => k !== 'start');
export const optionLabel = (title, k, v, lang) => momentBy(title, k)?.opts?.find(([o]) => o === v)?.[1][lang] ?? String(v ?? '');

// One moment as a number the models can use: 1 = we had it, -1 = they had it, 0 = even or nobody, null = not noted.
export function momentValue(def, v) {
  if (v == null || v === '') return null;
  if (def.kind === 'who') return v === 'us' ? 1 : v === 'them' ? -1 : 0;
  if (def.kind === 'state') return v === 'ahead' ? 1 : v === 'behind' ? -1 : 0;
  if (def.kind === 'flag') return v === def.good ? 1 : 0;
  return null;
}

const stamp = (n) => `${n.id}@${n.at || ''}`;
export const notesOf = (reportId, notes = []) => notes.filter((n) => n.kind === 'moments' && String(n.ref).startsWith(`${reportId}#`)).map(stamp);
export const notedFor = (ref, notes = [], taken = []) => notes.filter((n) => n.kind === 'moments' && n.ref === ref && !taken.includes(stamp(n))).reduce((a, n) => ({ ...a, ...n.moments }), {});
// Row `no` of a report without saved games. Correcting a report takes the moments noted so far into its rows
// (`momentsIn` names those notes), so they no longer count: a row may have been removed, and "game 2" is another game.
export const rowMoments = (r, no, notes) => ({ ...((r.rows || [])[no - 1]?.m || {}), ...notedFor(`${r.id}#${no}`, notes, r.momentsIn || []) });
// A saved game. A corrected game has a new id: what was noted for the version before still belongs to it, unless the
// correction says itself which moments there were.
export function gameMoments(g, byId, notes) {
  let m = {}; const seen = new Set();
  for (let x = g; x && !seen.has(x.id); x = byId[x.supersedes]) { seen.add(x.id); m = { ...(x.moments || {}), ...notedFor(x.id, notes), ...m }; if (x.moments) break; }
  return m;
}
// Moments noted later for a game that is already saved (kept with the scouting records, kind "moments"), or for an
// opponent's match (kind "rival_game"). The newest answer per moment wins.
// row and before: the score of that game and what is noted already, so that the numbers fit together.
export function momentNote({ title, ref, moments, by, row = null, before = {} }, now = new Date()) {
  need(ref, 'Which game is this about?'); need(by && by.trim(), 'Who entered it is required.');
  const m = cleanMoments(title, moments); need(Object.keys(m).length, 'Tap at least one key moment.'); cleanMoments(title, { ...before, ...m }, row);
  return { id: `KM-${ref}`.slice(0, 120), kind: 'moments', title, nation: '', ref, moments: m, by: by.trim(), date: now.toISOString().slice(0, 10), at: now.toISOString(), origin: 'operational' };
}
