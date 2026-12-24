// V1.65 one athlete on one page: what the hub already holds about a player, put together from the team's records. Nothing
// new is asked. Nothing about health is read here: readiness, wellbeing and the support staff's reports keep their own
// pages and their own access. A player is compared with their own earlier games only, never with a teammate.
import { STAT_DEFS, gameOf, latestGames, versionsOf } from './capture.js';
import { diffMeans, mean } from './stats.js';
import { person } from './people.js';
import { rowResult } from './comp_rows.js';
import { shiftDay } from './dates.js';
import { seconds, videoAt, ownVideos } from './video.js';

const L = (en, id) => ({ en, id });
export const WINDOW = 10;      // the last ten games …
export const BEFORE = 30;      // … against up to thirty before them
export const ENOUGH = 5;       // fewer games than this on either side: no verdict
export const TALK_DAYS = 28;
const OPEN = (g) => !['done', 'dropped'].includes(g.status);
export const STAT_NAME = {
  kills: L('Kills', 'Kill'), deaths: L('Deaths', 'Kematian'), assists: L('Assists', 'Assist'), gold: L('Gold', 'Gold'), rating: L('Rating (IRR)', 'Rating (IRR)'), hero_damage: L('Damage to heroes', 'Damage ke hero'),
  last_hits: L('Last hits', 'Last hit'), gpm: L('Gold per minute', 'Gold per menit'), xpm: L('XP per minute', 'XP per menit'), adr: L('Damage per round', 'Damage per ronde'),
};

// ---------------------------------------------------------------- games
// A corrected game keeps its place in the day.
const inOrder = (games) => { const first = new Map([...versionsOf(games).values()].map((v) => [v.at(-1).id, v[0].createdAt])); const at = (g) => String(first.get(g.id)); return latestGames(games).sort((a, b) => a.date.localeCompare(b.date) || at(a).localeCompare(at(b)) || (a.gameNo || 0) - (b.gameNo || 0)); };
// The confirmed scrim games in which this player has a line, oldest first.
export function gamesOf(title, player, games = []) {
  return inOrder(games.filter((g) => g.title === title)).map((g) => ({ g, p: (g.players || []).find((x) => x.team === 'ours' && x.player === player) })).filter((x) => x.p)
    .map(({ g, p }) => ({ id: g.id, reportId: g.reportId || '', date: g.date, partner: g.partner || '', no: g.gameNo || 0, result: g.result, hero: p.hero || '', map: g.map || '', stats: p.stats || {} }));
}
const defsOf = (title, rows) => STAT_DEFS[gameOf(title) || (rows.some((r) => r.stats.adr != null) || /^CS2/.test(title) ? 'cs2' : '')] || [];
const round = (v) => (v == null || !Number.isFinite(v) ? null : Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

// Each statistic now and before. better / worse only when the difference is larger than the usual ups and downs between
// games (95% of the time); with fewer than five games on a side it is too early.
export function changes(title, rows) {
  const now = rows.slice(-WINDOW); const old = rows.slice(-(WINDOW + BEFORE), -WINDOW);
  return defsOf(title, rows).filter((d) => d.trail).map((d) => {
    const v = (xs) => xs.map((r) => r.stats[d.key]).filter((x) => x != null); const [a, b] = [v(now), v(old)]; if (!a.length) return null;
    const x = diffMeans(b, a); const enough = a.length >= ENOUGH && b.length >= ENOUGH; const clear = enough && (x.lo > 0 || x.hi < 0);
    return { key: d.key, label: d.label, now: round(mean(a)), before: b.length ? round(mean(b)) : null, n: a.length, nBefore: b.length, verdict: !b.length ? 'none' : !enough ? 'early' : !clear ? 'same' : d.higher == null ? 'moved' : x.d > 0 === d.higher ? 'better' : 'worse' };
  }).filter(Boolean);
}
// Heroes of the last sixty games: how often, how many won.
export function heroesOf(rows, last = 60) {
  const m = new Map(); for (const r of rows.slice(-last)) if (r.hero) { const h = m.get(r.hero) || { hero: r.hero, n: 0, won: 0 }; h.n++; if (r.result === 'win') h.won++; m.set(r.hero, h); }
  return [...m.values()].sort((a, b) => b.n - a.n || b.won - a.won || a.hero.localeCompare(b.hero));
}

// ---------------------------------------------------------------- what the coaches wrote about this player
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (s) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
// Name parts that are ordinary words in a report ("tim putri") or very common first names.
const COMMON = new Set(['putra', 'putri', 'muhammad', 'mohammad', 'achmad', 'ahmad', 'indah', 'cahya', 'coach', 'player']);
// What means this player in a text: the in-game name as a whole, and the parts of the names nobody else in the squad shares.
export function namesOf(title, player, squad = []) {
  const all = (x) => { const p = person(title, x); return { nick: [x, p?.nick].filter(Boolean).map((n) => words(n).join(' ')), parts: [...words(x), ...words(p?.nick), ...words(p?.name)] }; };
  const mine = all(player); const others = new Set(squad.filter((x) => x !== player).flatMap((x) => all(x).parts));
  return new Set([...mine.nick, ...mine.parts.filter((w) => w.length >= 4 && !COMMON.has(w) && !others.has(w))].filter(Boolean));
}
const says = (text, names) => { const t = ` ${words(text).join(' ')} `; return [...names].some((n) => t.includes(` ${n} `)); };
const FIELDS = [['playerNotes', L('Player note', 'Catatan pemain')], ['worked', L('Worked', 'Berhasil')], ['failed', L('Did not work', 'Belum berhasil')], ['adjust', L('Next session', 'Sesi berikutnya')], ['detail', L('Detail', 'Detail')]];
export const FIELD_NAME = Object.fromEntries(FIELDS);
// Newest first: { date, by, reportId, field, text }. A line that starts with the name belongs to the player as a whole;
// in every other text only the sentences that say the name.
export function notesOn(title, player, reports = [], squad = [], limit = 6) {
  const mine = namesOf(title, player, squad); const theirs = squad.filter((x) => x !== player).map((x) => namesOf(title, x, squad));
  const out = []; const head = (text) => text.replace(/^[\s\-•*]*([^:–—]{1,60})[:–—]\s*/, (all, name) => (says(name, mine) ? '' : all)).trim();
  for (const r of reports.filter((x) => x.title === title).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))) {
    for (const [field] of FIELDS) {
      for (const line of String(r[field] || '').split(/\n|;/).map((x) => x.trim().replace(/^[-•*]\s+/, '')).filter(Boolean)) {
        if (!says(line, mine)) continue; const whole = field === 'playerNotes' && !theirs.some((t) => says(line, t));
        const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1); const text = whole ? cap(head(line)) : line.split(/(?<=[.!?])\s+/).filter((x) => says(x, mine)).join(' '); if (text.length > 2) out.push({ date: r.date, by: r.by || '', reportId: r.id, field, text });
      }
    }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

// ---------------------------------------------------------------- attendance
export function presence(title, player, records = [], asOf, days = TALK_DAYS) {
  const from = shiftDay(asOf, -days + 1); const marks = records.filter((r) => r.title === title && r.date >= from && r.date <= asOf && r.marks?.[player]).sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ date: r.date, mark: r.marks[player] }));
  return { marks, there: marks.filter((m) => m.mark === 'present' || m.mark === 'late').length, late: marks.filter((m) => m.mark === 'late').length, missed: marks.filter((m) => m.mark === 'absent').length };
}

// ---------------------------------------------------------------- the whole sheet
// data: { games, reports, plans: goals of this player, attendance, squad }
// A team of one (eFootball): every match of a report is the athlete's own.
export function soloRows(title, reports = []) {
  return reports.filter((r) => r.title === title && r.rows?.length).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
    .flatMap((r) => r.rows.map((x, i) => ({ id: `${r.id}#${i + 1}`, reportId: r.id, date: r.date, partner: r.partner || '', no: i + 1, result: { win: 'win', loss: 'loss', draw: 'draw' }[rowResult(title, x)] || '', hero: '', map: x.map || '', score: x.us != null && x.them != null ? `${x.us}–${x.them}` : '', stats: {} })));
}
// What the analyst marked about this player in our own videos, the newest first, each with its link.
export function clipsOn(title, player, vods, { max = 6 } = {}) {
  const me = String(player).toLowerCase(); const list = ownVideos(vods, title).flatMap((v) => (v.marks || []).filter((m) => String(m.player || '').toLowerCase() === me).map((m) => ({ date: v.date, event: v.event, t: m.t, s: seconds(m.t) || 0, tag: m.tag, note: m.note, by: m.by, href: videoAt(v.url, Math.max(0, (seconds(m.t) || 0) - 5)) })));
  return list.sort((a, b) => b.date.localeCompare(a.date) || a.s - b.s).slice(0, max);
}
export function athleteSheet(title, player, data = {}, asOf) {
  const own = gamesOf(title, player, data.games); const rows = own.length || (data.squad || []).length !== 1 ? own : soloRows(title, data.reports); const goals = (data.goals || []).slice().sort((a, b) => Number(OPEN(b)) - Number(OPEN(a)) || Number(b.status === 'at risk') - Number(a.status === 'at risk') || String(a.due || '9').localeCompare(String(b.due || '9')));
  const sheet = { title, player, who: person(title, player), rows, last: rows.slice(-WINDOW), won: rows.slice(-WINDOW).filter((r) => r.result === 'win').length, changes: changes(title, rows), heroes: heroesOf(rows), notes: notesOn(title, player, data.reports, data.squad), goals, open: goals.filter(OPEN), presence: presence(title, player, data.attendance, asOf) };
  return { ...sheet, clips: clipsOn(title, player, data.vods), talk: talk(sheet, asOf) };
}

// Up to three things worth saying in the next talk with this player, each with its number. Counted, not judged: the coach
// knows the reasons, the page only says what to ask about.
export function talk(s, asOf) {
  const out = []; const num = (v, l) => (v == null ? '–' : l === 'id' ? String(v).replace('.', ',') : String(v)); const n = (x) => L(`${STAT_NAME[x.key].en} per game: ${num(x.before, 'en')} before, ${num(x.now, 'en')} in the last ${x.n} games.`, `${STAT_NAME[x.key].id} per game: tadinya ${num(x.before, 'id')}, sekarang ${num(x.now, 'id')} di ${x.n} game terakhir.`);
  for (const g of s.open.filter((x) => x.status === 'at risk' || (x.due && x.due < asOf))) out.push({ k: 'goal', t: L(`Goal ${g.due && g.due < asOf ? 'past its date' : 'at risk'}: ${g.goal}`, `Target ${g.due && g.due < asOf ? 'lewat tanggal' : 'terancam'}: ${g.goal}`) });
  for (const x of s.changes.filter((c) => c.verdict === 'worse')) out.push({ k: 'worse', t: L(`Ask what changed. ${n(x).en}`, `Tanyakan apa yang berubah. ${n(x).id}`) });
  if (s.presence.missed >= 2) out.push({ k: 'missed', t: L(`Missed ${s.presence.missed} of the last ${s.presence.marks.length} sessions.`, `Tidak hadir di ${s.presence.missed} dari ${s.presence.marks.length} sesi terakhir.`) });
  for (const x of s.changes.filter((c) => c.verdict === 'better')) out.push({ k: 'better', t: L(`Say it out loud: this got better. ${n(x).en}`, `Sampaikan langsung: ini membaik. ${n(x).id}`) });
  const pool = s.heroes.filter((h) => h.n >= 5); const low = pool.filter((h) => h.won / h.n <= 0.35).sort((a, b) => b.n - a.n)[0];
  if (low) out.push({ k: 'hero', t: L(`${low.hero}: won ${low.won} of ${low.n}. Keep it, or put it aside for now?`, `${low.hero}: menang ${low.won} dari ${low.n}. Tetap dipakai, atau disimpan dulu?`) });
  if (!s.open.length) out.push({ k: 'none', t: L('No open goal. Agree on one or two, each with how it is measured.', 'Belum ada target terbuka. Sepakati satu atau dua, masing-masing dengan cara mengukurnya.') });
  return out.slice(0, 3);
}
