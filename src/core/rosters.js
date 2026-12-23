// Rival rosters and player tracker. Seeded from the wec.iesf.org team pages (read 3 Nov 2026);
// staff add roles, clubs and game accounts, and record a weekly check against the site.

const need = (c, m) => { if (!c) throw new Error(m); };
export const CHECK_EVERY_DAYS = 7;
export const ACCOUNT_KIND = { 'Dota 2': 'OpenDota account ID', MLBB: 'MLBB game ID', 'MLBB Women': 'MLBB game ID', 'PUBG Mobile': 'PUBG Mobile character ID', CS2: 'Steam / HLTV / FACEIT profile', 'CS2 Women': 'Steam / HLTV / FACEIT profile', eFootball: 'eFootball ID' };
export const ROLE_HINT = { 'Dota 2': 'pos 1–5', MLBB: 'EXP, Jungle, Mid, Gold, Roam', 'MLBB Women': 'EXP, Jungle, Mid, Gold, Roam', 'PUBG Mobile': 'IGL, fragger, support, scout', CS2: 'IGL, AWP, entry, support, lurk', 'CS2 Women': 'IGL, AWP, entry, support, lurk', eFootball: '' };
export const rosterKey = (title, nation) => `${title}|${nation}`;

export function seedRosters(data) {
  const out = {};
  for (const t of data.teams) {
    let team = { title: t.title, nation: t.nation, code: t.code, coach: t.coach, note: t.note || '',
      players: t.players.map((p) => ({ ign: p.ign, captain: !!p.captain, role: p.role || '', club: p.club || '', account: p.account || '', accountNote: p.accountNote || '', note: '', flags: [...(p.flags || [])] })),
      // V1.38: a team first read later than the 3 Nov read (the eFootball players, 21 Nov) carries its own date.
      checks: [{ date: t.read || data.read, by: 'Hub (read from the IESF site)', result: 'seeded', added: [], removed: [] }], origin: 'operational' };
    // V1.21: later re-reads of the site ship as dated checks, so a change shows as "roster changed" with who
    // joined and who left, instead of silently replacing the first read. "*" marks the captain.
    for (const c of t.checks || []) {
      if (!c.date || !Array.isArray(c.names)) continue;
      const names = c.names.map((n) => n.replace(/^\*/, ''));
      team = recordCheck(team, { date: c.date, by: c.by || 'Hub (re-read from the IESF site)', names: names.join('\n') });
      const cap = c.names.find((n) => n.startsWith('*'))?.slice(1);
      if (cap) team.players = team.players.map((p) => ({ ...p, captain: p.ign === cap }));
      if (c.coach && c.coach !== team.coach) { team.checks.at(-1).coachFrom = team.coach; team.checks.at(-1).coachTo = c.coach; team.coach = c.coach; }
    }
    out[rosterKey(t.title, t.nation)] = team;
  }
  return out;
}
// Staff edits replace the seeded record for that team (stored whole, so history travels with it).
export const effective = (seed, edits, key) => edits[key] || seed[key] || null;

export function editPlayers(team, updates, by) {
  need(by && by.trim(), 'Who edited it is required.');
  const players = team.players.map((p) => {
    const u = updates[p.ign]; if (!u) return p;
    const n = { ...p };
    for (const k of ['role', 'club', 'account', 'note']) if (u[k] !== undefined) n[k] = String(u[k]).trim();
    if (u.account !== undefined && n.account !== p.account) n.accountNote = n.account ? `entered by ${by.trim()}` : '';
    if (/\d{9,}/.test(n.note)) throw new Error(`Note for ${p.ign} looks like a phone or ID number; keep personal contact details out.`);
    return n;
  });
  return { ...team, players, editedBy: by.trim(), editedAt: new Date().toISOString() };
}

// V1.64 a roster the staff found themselves (the organiser's page, a federation's announcement) for a nation the hub has
// none for. One player per line, the captain with a * in front.
export const MAX_ROSTER = 12;
export function newRoster({ title, nation, names, coach = '', source, by, date }) {
  need(by && by.trim(), 'Who checked it is required.');
  const list = [...new Set((names || '').split(/[\n,]/).map((x) => x.trim()).filter(Boolean))];
  need(list.length, 'Write the players, one per line.');
  need(list.length <= MAX_ROSTER, 'A roster has 12 players at most.');
  need(String(source || '').trim(), 'Write where the roster is published (a link or the publisher).');
  need(!/\d{9,}/.test(`${names} ${coach} ${source}`.replace(/https?:\/\/\S+/g, '')), 'Remove phone or ID numbers: game names only.');
  return { title, nation, code: '', coach: String(coach || '').trim().slice(0, 60), note: `Source: ${String(source).trim().slice(0, 200)}`,
    players: list.map((x) => ({ ign: x.replace(/^\*\s*/, '').slice(0, 40), captain: x.startsWith('*'), role: '', club: '', account: '', accountNote: '', note: '', flags: [] })),
    checks: [{ date, by: by.trim(), result: 'first entry', added: [], removed: [] }], origin: 'operational' };
}

// Weekly check: paste or type the names as they are published today.
export function recordCheck(team, { date, by, names }) {
  need(by && by.trim(), 'Who checked it is required.');
  need(date, 'Date is required.');
  const list = (names || '').split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
  need(list.length, 'Enter the names listed on the site today.');
  const cur = team.players.map((p) => p.ign);
  const added = list.filter((x) => !cur.includes(x)), removed = cur.filter((x) => !list.includes(x));
  const result = added.length || removed.length ? 'changed' : 'no change';
  const players = [...team.players.filter((p) => !removed.includes(p.ign)), ...added.map((ign) => ({ ign, captain: false, role: '', club: '', account: '', accountNote: '', note: '', flags: [`Added at the ${date} check — new to the roster.`] }))];
  return { ...team, players, checks: [...team.checks, { date, by: by.trim(), result, added, removed }] };
}
export function checkStatus(team, today) {
  const last = team.checks.at(-1);
  const days = Math.round((Date.parse(today) - Date.parse(last.date)) / 86400000);
  const changed = team.checks.filter((c) => c.result === 'changed' || c.coachTo);
  return { last, days, due: days >= CHECK_EVERY_DAYS, changed };
}

// A roster read from the WEC 2026 team pages stays that until somebody checks it for a later event: the pages say so.
export const fromWec = (team) => !!team?.code && team.checks.at(-1).date <= '2026-12-20';

// Dota hero pools for rival players: OpenDota aggregates shipped with the hub (club tournament games since 7.41).
export function dotaPool(nation, ign, data) {
  const a = data.rivalPools?.players?.[`${nation}|${ign}`];
  const m = nation === 'Mongolia' ? data.opp?.MGL?.players?.[ign] : null;
  const src = a || m; if (!src || !src.n) return src ? { n: 0, heroes: [], note: a?.note || '' } : null;
  const lane = +Object.entries(src.lanes || {}).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
  return { n: src.n, w: src.w, lane, heroes: src.heroes.map(([hero, games, wins]) => ({ hero, games, wins })), note: a?.note || '', source: a ? data.rivalPools._source : data.opp.MGL._source };
}
