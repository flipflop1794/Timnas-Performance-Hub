// PUBG Mobile scoring: tournaments do not share one table, so scoring is always a profile.

export function scorer(profile) {
  if (!profile || !profile.placement || profile.per_elim == null) {
    throw new Error(`Scoring profile "${profile?.label || '?'}" is not usable (status: ${profile?.status || 'missing'}).`);
  }
  return {
    placementPts: (place) => profile.placement[place - 1] ?? 0,
    elimPts: (elims) => elims * profile.per_elim,
    total(row) { return this.placementPts(row.placement) + this.elimPts(row.elims); },
    label: profile.label, status: profile.status,
  };
}

export const MAPS = ['Erangel', 'Miramar', 'Sanhok', 'Vikendi', 'Livik', 'Rondo', 'Karakin', 'Nusa'];
// CSV parser for the hub's PUBGM log formats (header row required). Excel set to Indonesian writes semicolons, a pasted
// sheet has tabs, and a cell with a comma in it is quoted.
function cellsOf(line, sep) {
  const out = []; let cell = ''; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c !== '"') cell += c; else if (line[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === sep) { out.push(cell); cell = ''; } else cell += c;
  }
  return [...out, cell].map((x) => x.trim());
}
export function parseCSV(text) {
  const lines = text.trim().replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const first = lines.shift() || ''; const sep = [',', ';', '\t'].sort((x, y) => first.split(y).length - first.split(x).length)[0];
  const head = cellsOf(first, sep);
  return lines.map((l) => {
    const cells = cellsOf(l, sep);
    return Object.fromEntries(head.map((h, i) => { const v = cells[i] ?? ''; return [h, v !== '' && !isNaN(+v) ? +v : v]; }));
  });
}

export const MATCH_COLUMNS = ['match_id', 'date', 'session', 'event', 'map', 'lobby_strength', 'team', 'placement', 'elims', 'elims_early', 'elims_mid', 'elims_late', 'survival_s', 'drop_spot', 'drop_contested', 'vehicle_by_3min', 'died_phase', 'zone_entry', 'position', 'strategy'];
export const FIGHT_COLUMNS = ['match_id', 'team', 't_s', 'phase', 'initiator', 'zone_forced', 'knocks_for', 'knocks_against', 'finishes_for', 'team_deaths', 'third_party', 'notes'];

const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
export function validateMatches(rows, asOf = '') {
  const errors = [];
  rows.forEach((r, i) => {
    for (const c of ['match_id', 'map', 'team', 'placement', 'elims']) if (r[c] === '' || r[c] == null) errors.push(`row ${i + 2}: ${c} missing`);
    if (r.placement !== '' && r.placement != null && !whole(r.placement, 1, 16)) errors.push(`row ${i + 2}: placement ${r.placement} outside 1–16`);
    if (r.elims !== '' && r.elims != null && !whole(r.elims, 0, 99)) errors.push(`row ${i + 2}: elims ${r.elims} is not a whole number from 0 to 99`);
    if (asOf && r.map && !MAPS.includes(r.map)) errors.push(`row ${i + 2}: map ${r.map} is not one of ${MAPS.join(', ')}`);   // also shows a row with a cell too few
    if (asOf) { if (!isDay(String(r.date ?? ''))) errors.push(`row ${i + 2}: date ${r.date || '—'} must look like YYYY-MM-DD`); else if (r.date > asOf) errors.push(`row ${i + 2}: date ${r.date} is in the future`); }
    if (r.elims_early !== '' && r.elims_early != null && r.elims_early + r.elims_mid + r.elims_late !== r.elims) errors.push(`row ${i + 2}: phase elims do not add up to elims`);
  });
  // A lobby cannot have two teams in the same place, or one team twice.
  const seen = {}; const teams = {};
  rows.forEach((r) => {
    const k = `${r.match_id}:${r.placement}`; if (seen[k]) errors.push(`match ${r.match_id}: two teams placed ${r.placement}`); seen[k] = 1;
    const t = `${r.match_id}:${r.team}`; if (teams[t]) errors.push(`match ${r.match_id}: team ${r.team} is there twice`); teams[t] = 1;
  });
  return errors;
}
// The log as it counts: a match that was sent in twice counts once, with its latest values, and a row that is not a match result is left out.
const keyOf = (r) => `${r.match_id}|${r.date}|${r.team}`;
export function cleanLog(rows) {
  const by = new Map(); for (const r of rows) if (whole(r.placement, 1, 16) && whole(r.elims, 0, 99)) by.set(keyOf(r), r);
  return [...by.values()];
}
export const alreadyLogged = (rows, log) => { const have = new Set(log.map(keyOf)); return rows.filter((r) => have.has(keyOf(r))).length; };
const fightKey = (r) => JSON.stringify([r.match_id, r.team, r.t_s, r.phase, r.initiator, r.knocks_for, r.knocks_against, r.team_deaths, r.notes]);
export const cleanFights = (rows) => [...new Map(rows.map((r) => [fightKey(r), r])).values()];
