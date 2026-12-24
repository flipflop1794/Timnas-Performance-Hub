// V1.64 "this roster is right": a team's staff confirm their own roster once a month, or write how it should be.
// Screenshots, reports and plans all match players by these names, so a wrong roster is wrong everywhere.
// One record per team: the names that were confirmed or proposed, by whom and when, and the last twelve answers.
import { hasContactNumber } from './pii.js';
import { localDay } from './dates.js';
import { daysUntil } from './season.js';

export const ROSTER_DAYS = 30;
const LOG = 12; const MAX = 60;
const need = (c, m) => { if (!c) throw new Error(m); };
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
export const rosterId = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// One player per line (or separated by commas): trimmed, each once, in the order typed.
export function cleanNames(text) {
  const seen = new Set(); const out = [];
  for (const raw of (Array.isArray(text) ? text : String(text || '').split(/[\n,]/))) {
    const n = String(raw).replace(/\s+/g, ' ').trim(); if (!n || seen.has(norm(n))) continue;
    need(n.length <= MAX, `"${n.slice(0, 20)}…" is too long for a name (60 characters at most).`); need(!hasContactNumber(n), 'Names only: no phone or ID numbers.');
    seen.add(norm(n)); out.push(n);
  }
  return out;
}
export function diffNames(from, to) {
  const has = (xs, n) => xs.some((x) => norm(x) === norm(n));
  return { added: to.filter((n) => !has(from, n)), removed: from.filter((n) => !has(to, n)) };
}
const exact = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
// Two people with the same list open: "typed" was written from "base", and the list is "now" by the time it is saved. Only
// what was changed since "base" is applied, so a colleague's new player stays.
export function mergeNames(base, typed, now) {
  if (exact(base, now)) return typed; const at = (xs, n) => xs.find((x) => norm(x) === norm(n));
  const out = now.filter((n) => typed.includes(n) || !base.includes(n) || at(typed, n)).map((n) => (base.includes(n) && !typed.includes(n) ? at(typed, n) : n));
  return [...out, ...typed.filter((n) => !at(base, n) && !at(out, n))];
}
const same = (a, b) => { const d = diffNames(a, b); return !d.added.length && !d.removed.length; };

// names: the list as it should be. The same as the current list = "this roster is right".
export function rosterCheck(prev, { title, current = [], names = current, by, at = new Date().toISOString() }) {
  need(title, 'Pick a title.'); need(String(by || '').trim(), 'Who confirms the roster is required.');
  const list = cleanNames(names); need(list.length, 'Write at least one player.');
  const ok = exact(cleanNames(current), list);   // a corrected spelling or a new order is a change too
  return { id: rosterId(title), origin: 'operational', title, ok, names: ok ? [...current] : list, by: String(by).trim(), at, log: [...(prev?.log || []), { at, by: String(by).trim(), ok }].slice(-LOG) };
}

// Where a team's roster stands: 'none' never confirmed, 'wait' a change is proposed and not applied yet, 'changed'
// somebody changed the list after the last confirmation, 'old' confirmed too long ago, 'ok'.
export function rosterState(rec, current = [], asOf = localDay()) {
  if (!rec?.names?.length) return { state: 'none' };
  const day = localDay(new Date(rec.at)); const base = { by: rec.by, day, age: daysUntil(day, asOf) };
  if (!rec.ok && same(rec.names, current) && !exact(rec.names, current)) return { ...base, state: 'wait', names: rec.names, added: rec.names.filter((n) => !current.includes(n)), removed: current.filter((n) => !rec.names.includes(n)) };
  if (!same(rec.names, current)) return rec.ok ? { ...base, state: 'changed' } : { ...base, state: 'wait', names: rec.names, ...diffNames(current, rec.names) };
  return { ...base, state: base.age > ROSTER_DAYS ? 'old' : 'ok' };
}
// Teams whose staff still have to look: { title, state }.
export const rostersToConfirm = (titles, checks, rosters, asOf) => titles.map((title) => ({ title, ...rosterState(checks.find((c) => c.title === title), rosters[title], asOf) })).filter((x) => ['none', 'changed', 'old'].includes(x.state));
