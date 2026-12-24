// Pre-match opponent card: one page per opponent per title, for the opponent brief in the match-day
// runbook. The hub fills what the staff already hold (tier, notes, reviewed VODs, roster, Dota pools);
// the title coach writes the plan. Draft until the title's focus owner (or title coach) approves it.

import { localDay } from './dates.js';
import { NATIONS_ID } from './nations.js';
import { dotaPool, fromWec } from './rosters.js';
import { formOf, nextField, staleAfter } from './competitors.js';

const need = (c, m) => { if (!c) throw new Error(m); };
// A note older than this is shown as "re-check". V1.64: the limit follows the calendar (competitors.js staleAfter): three
// weeks in the last six weeks before the title's next event, longer when the event is far away.
const age = (date, asOf) => Math.round((Date.parse(asOf) - Date.parse(date)) / 86400000);
const LANE = { 1: 'safe lane', 2: 'mid', 3: 'off lane', 4: 'jungle' };

// ours (Dota): our five's pools ({ player, pool: [{ hero, name, games }] }), for heroes both sides play.
// asOf: YYYY-MM-DD, for the age of each note.
export function autoCard({ title, nation, per, team, data, heroes = {}, ours = [], asOf = localDay(), rivals = [] }) {
  const limit = staleAfter(nextField(title, asOf)?.days);
  const notes = (per?.notes || []).map((n) => ({ ...n, ageDays: n.date ? age(n.date, asOf) : null, stale: !!n.date && age(n.date, asOf) > limit }));
  const roster = (team?.players || []).map((p) => {
    const pool = title === 'Dota 2' ? dotaPool(nation, p.ign, data) : null;
    return { ign: p.ign, captain: p.captain, role: p.role, club: p.club, flags: p.flags, pool: pool && { n: pool.n, lane: LANE[pool.lane] || '', probable: /^probable/.test(pool.note), top: pool.heroes.slice(0, 4).map((h) => ({ id: h.hero, name: heroes[h.hero]?.name || `#${h.hero}`, games: h.games, wins: h.wins })) } };
  });
  // Dota ban candidates follow the scouting rule: each player's most-played hero, only with 15+ games (presence, not win rate).
  const banCandidates = title === 'Dota 2' ? roster.filter((p) => p.pool && p.pool.n >= 15 && p.pool.top.length).map((p) => ({ hero: p.pool.top[0].name, player: p.ign, games: p.pool.top[0].games, of: p.pool.n, probable: p.pool.probable })).sort((a, b) => b.games - a.games) : [];
  // Heroes both sides play: each rival player's top heroes with 4+ games that one of ours also plays 4+ times.
  // A contested hero is a first-phase decision (ban it, or first-pick it), not a verdict on who plays it better.
  const contested = [];
  if (title === 'Dota 2') for (const p of roster) for (const h of (p.pool?.top || []).filter((x) => x.games >= 4)) {
    for (const u of ours) { const m = (u.pool || []).find((x) => x.hero === h.id && x.games >= 4); if (m) contested.push({ hero: h.name, them: p.ign, theirGames: h.games, us: u.player, ourGames: m.games }); }
  }
  const gaps = [];
  if (!roster.length) gaps.push('No roster on file.');
  if (title === 'Dota 2') { const none = roster.filter((p) => !p.pool || !p.pool.n).map((p) => p.ign); if (none.length) gaps.push(`No tournament data since 7.41 for: ${none.join(', ')}.`); }
  if (!notes.length) gaps.push('No staff notes yet.');
  else {
    const newest = Math.min(...notes.map((n) => n.ageDays ?? Infinity));
    if (newest > limit) gaps.push(`Newest note is ${newest} days old: re-check before the match.`);
    if (!notes.some((n) => n.kind === 'observed')) gaps.push('Only hypotheses so far: no observed fact.');
  }
  if (!(per?.vods || []).some((v) => v.reviewed)) gaps.push('No reviewed VOD.');
  if (per?.tier === 'not assessed' || !per) gaps.push('Threat tier not set.');
  return { title, nation, tier: per?.tier || 'not assessed', tierWhy: per?.tierWhy || '', tierBy: per?.tierBy || '',
    observed: notes.filter((n) => n.kind === 'observed').slice(0, 5), hypotheses: notes.filter((n) => n.kind === 'hypothesis').slice(0, 3),
    vods: (per?.vods || []).filter((v) => v.reviewed && v.reviewNote).map((v) => ({ event: v.event, url: v.url, takeaway: v.reviewNote })),
    roster, coach: team?.coach || '', checked: team?.checks.at(-1).date || '', fromWec: fromWec(team), banCandidates, contested, scrimsDone: per?.scrimsDone || 0, standIns: (per?.standIns || []).map((p) => p.name), gaps,
    wecMatches: (per?.wecMatches || []).map((m) => ({ date: m.date, stage: m.stage, result: m.result })),
    // V1.21: published national-team results (desk research), shown apart from the staff's own notes.
    results: formOf(title, nation, rivals).slice(0, 4) };
}

export function cardPlan(x) {
  const keys = (x.keys || []).map((k) => (k || '').trim()).filter(Boolean);
  need(keys.length >= 1, 'Write at least one key point (up to three).');
  need(keys.length <= 3, 'Three key points at most: keep the card short.');
  need(x.ourAnswer && x.ourAnswer.trim(), 'Write our answer (draft, drop plan, map veto or game plan).');
  need(x.by && x.by.trim(), 'Who wrote it is required.');
  const focus = Object.fromEntries(Object.entries(x.focus || {}).map(([k, v]) => [k, (v || '').trim()]).filter(([, v]) => v));
  return { keys, theirPlan: (x.theirPlan || '').trim(), ourAnswer: x.ourAnswer.trim(), focus, by: x.by.trim(), at: new Date().toISOString(), status: 'draft', approvedBy: null, approvedAt: null, origin: 'operational' };
}
export function approveCard(plan, { by }) {
  need(plan, 'Write the plan first.');
  need(by && by.trim(), 'Approver name is required.');
  return { ...plan, status: 'approved', approvedBy: by.trim(), approvedAt: new Date().toISOString() };
}

export function cardMarkdown(a, plan, { draftText = '', book = null } = {}) {
  const L = [];
  L.push(`# ${a.title}: Indonesia vs ${a.nation}`);
  L.push(`Opponent card · ${plan ? (plan.status === 'approved' ? `approved by ${plan.approvedBy}` : `DRAFT by ${plan.by}`) : 'no plan written'} · Internal, Timnas staff and players only.`);
  if (plan) {
    L.push('', '## Three things to know'); plan.keys.forEach((k, i) => L.push(`${i + 1}. ${k}`));
    if (plan.theirPlan) L.push('', '## What they are likely to do', plan.theirPlan);
    L.push('', '## Our answer', plan.ourAnswer);
    if (Object.keys(plan.focus).length) { L.push('', '## One focus per player'); for (const [k, v] of Object.entries(plan.focus)) L.push(`- ${k}: ${v}`); }
  }
  if (book) { L.push('', `## Draft book (v${book.version}, ${book.status === 'approved' ? `approved by ${book.approvedBy}` : `draft by ${book.by}`})`); for (const [k, v] of book.lines) if (v) L.push(`- ${k}: ${v}`); }
  if (draftText) L.push('', '## Draft plan', draftText);
  if (a.habits) { L.push('', `## What they do (${a.habits.n} matches seen)`); for (const h of a.habits.lines) L.push(`- ${h}`); }
  L.push('', `## Their roster${a.coach ? ` (coach ${a.coach})` : ''}`);
  for (const p of a.roster) L.push(`- ${p.ign}${p.captain ? ' (C)' : ''}${p.role ? ` — ${p.role}` : ''}${p.club ? ` · ${p.club}` : ''}${p.pool?.n ? ` · ${p.pool.top.map((h) => `${h.name} ${h.games}`).join(', ')} (${p.pool.n} club games${p.pool.probable ? ', account probable' : ''})` : ''}`);
  if (a.contested?.length) { L.push('', '## Heroes both sides play (club data)'); for (const c of a.contested) L.push(`- ${c.hero}: ${c.them} ${c.theirGames} games, our ${c.us} ${c.ourGames}`); }
  if (a.banCandidates.length) { L.push('', '## Most-played heroes (ban candidates, club data)'); for (const b of a.banCandidates) L.push(`- ${b.hero} — ${b.player}, ${b.games} of ${b.of} games${b.probable ? ' (account probable)' : ''}`); }
  L.push('', `## What we know (staff tier: ${a.tier}${a.tierWhy ? ` — ${a.tierWhy}` : ''})`);
  for (const n of a.observed) L.push(`- ${n.note} (${n.source}, ${n.date}${n.stale ? `, ${n.ageDays} days old: re-check` : ''})`);
  for (const n of a.hypotheses) L.push(`- Unconfirmed: ${n.note} (${n.source})`);
  for (const v of a.vods) L.push(`- VOD ${v.event}: ${v.takeaway}`);
  if (a.results?.length) {
    L.push('', '## Recent results (public)');
    for (const r of a.results) L.push(`- ${r.event} (${r.date}): ${r.result}${r.club ? ' [club]' : ''}${r.check ? ' [to confirm]' : ''} — ${r.source}`);
  }
  if (a.gaps.length) { L.push('', '## Gaps'); for (const g of a.gaps) L.push(`- ${g}`); }
  return L.join('\n');
}

// V1.46 the card as a short WhatsApp message for the players. Only the lines the coach ticked go out.
// pick: { keys: [bool, ...], their, answer, focus, draft }; draftText: the draft plan lines (MLBB), already in `lang`.
export function cardWhatsApp(a, plan, { pick = {}, draftText = '', lang = 'id' } = {}) {
  need(plan, 'Write the plan first.');
  const id = lang === 'id'; const on = (k) => pick[k] !== false;
  const keys = plan.keys.filter((_, i) => (pick.keys || [])[i] !== false);
  const focus = Object.entries(plan.focus || {});
  const L = [`*${a.title}: Indonesia vs ${(id && NATIONS_ID[a.nation]) || a.nation}*`,
    plan.status === 'approved' ? `${id ? 'Disetujui oleh' : 'Approved by'} ${plan.approvedBy}` : (id ? '_DRAF, belum disetujui_' : '_DRAFT, not approved yet_'), ''];
  keys.forEach((k, i) => L.push(`${i + 1}. ${k}`));
  if (on('their') && plan.theirPlan) L.push('', `${id ? 'Kemungkinan mereka' : 'What they are likely to do'}: ${plan.theirPlan}`);
  if (on('answer')) L.push('', `*${id ? 'Jawaban kita' : 'Our answer'}:* ${plan.ourAnswer}`);
  if (on('focus') && focus.length) { L.push('', id ? 'Fokus per pemain:' : 'One focus per player:'); for (const [k, v] of focus) L.push(`- ${k}: ${v}`); }
  if (pick.draft === true && draftText) L.push('', 'Draft:', draftText);
  need(L.length > 3, 'Tick at least one line to send.');
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
