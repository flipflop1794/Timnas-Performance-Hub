// Made-up sessions with a known truth, for the model tests and the sample data of the screenshots. No real results.
import { rng } from '../../src/core/stats.js';
import { sigmoid } from '../../src/core/learn.js';
import { shiftDay } from '../../src/core/dates.js';
import { scrimReport } from '../../src/core/reports.js';

const PARTNERS = [['Sample Alpha', 'Tier 1 domestic'], ['Sample Bravo', 'Tier 2'], ['Sample Charlie', 'Tier 1 international'], ['Sample Delta', 'Tier 2']];
const LV = { 'Tier 1 international': 1.5, 'Tier 1 domestic': 0.5, 'Tier 2': -0.5, 'Academy / amateur': -1.5 };
const report = (title, x) => ({ ...scrimReport({ title, by: 'Sample Coach', adjust: 'One change', roster: 'Full national roster', ...x }), createdAt: `${x.date}T12:00:00.000Z` });

// MLBB: truth = weights on the log-odds scale; get = how often we take each moment.
export function mlbbSessions({ title = 'MLBB', sessions = 20, per = 3, end = '2026-12-20', seed = 1, truth = {}, get = {}, own = 0, twist = () => 0, moments = true } = {}) {
  const T = { turtle1: 0.3, tower1: 0.5, gold8: 0.9, lord1: 1.1, side: 0.3, ...truth }; const G = { turtle1: 0.5, tower1: 0.5, gold8: 0.5, lord1: 0.5, ...get };
  const r = rng(seed); const reports = []; const games = [];
  for (let s = 0; s < sessions; s++) {
    const date = shiftDay(end, -(sessions - 1 - s) * 2); const [partner, partnerLevel] = PARTNERS[s % PARTNERS.length]; let won = 0; let prev = null; const list = [];
    for (let n = 1; n <= per; n++) {
      const v = {}; for (const k of ['turtle1', 'tower1', 'lord1']) v[k] = r() < G[k] ? 1 : -1; const g = r(); v.gold8 = g < G.gold8 * 0.8 ? 1 : g > 1 - (1 - G.gold8) * 0.8 ? -1 : 0;
      const side = r() < 0.5 ? 1 : -1; let z = own - 0.35 * LV[partnerLevel] + T.side * side + twist({ n, prev, date, s, side });
      for (const k of ['turtle1', 'tower1', 'gold8', 'lord1']) z += T[k] * v[k];
      const y = r() < sigmoid(z) ? 1 : 0; won += y;
      const who = (x) => (x === 1 ? 'us' : 'them'); const team = (t, sideName, heroes) => heroes.map((hero, i) => ({ team: t, side: sideName, slot: i + 1, pick: i + 1, player: t === 'ours' ? `Player ${i + 1}` : '', hero, stats: { kills: 2, deaths: y ? 1 + Math.floor(r() * 3) : 2 + Math.floor(r() * 3), assists: 4 } }));
      list.push({ id: `GM-${title.replace(' ', '')}-${s}-${n}`, title, game: 'mlbb', date, partner, gameNo: n, ourSide: 'left', pickOrder: side === 1 ? 'FP' : 'SP', mapVariant: 'Default Map', result: y ? 'win' : 'loss', durationS: 700 + Math.floor(r() * 700),
        players: [...team('ours', 'left', ['Claude', 'Fanny', 'Lunox', 'Khufra', 'Chou']), ...team('partner', 'right', ['Granger', 'Ling', 'Yve', 'Atlas', 'Paquito'])], draft: [], createdAt: `${date}T0${n}:00:00.000Z`,
        ...(moments ? { moments: { turtle1: who(v.turtle1), tower1: who(v.tower1), gold8: v.gold8 === 1 ? 'ahead' : v.gold8 === -1 ? 'behind' : 'even', lord1: who(v.lord1) } } : {}) });
      prev = y;
    }
    const rep = { ...report(title, { date, partner, partnerLevel, won, lost: per - won, minutes: 90 + 30 * (s % 4), effort: 4 + (s % 5) }), id: `RP-${title.replace(' ', '')}-${s}` };
    reports.push(rep); for (const g of list) games.push({ ...g, reportId: rep.id });
  }
  return { reports, games, notes: [], partners: [] };
}

// CS2: a map played round by round from the four rates that make it.
export function csSessions({ title = 'CS2', sessions = 15, per = 2, end = '2026-12-20', seed = 2, fk = 0.5, conv = 0.75, sal = 0.25, ctUp = 0.05, maps = ['Mirage', 'Inferno', 'Nuke'], moments = true } = {}) {
  const r = rng(seed); const reports = [];
  for (let s = 0; s < sessions; s++) {
    const date = shiftDay(end, -(sessions - 1 - s) * 3); const rows = [];
    for (let n = 0; n < per; n++) {
      const start = r() < 0.5 ? 'CT' : 'T'; let us = 0; let them = 0; let ct = 0; let f = 0; let fl = 0; const p = {};
      for (let i = 1; us < 13 && them < 13 || (us >= 12 && them >= 12 && Math.abs(us - them) < 2); i++) {
        const isCt = i <= 12 ? start === 'CT' : i <= 24 ? start !== 'CT' : (i % 2 === 0); const first = r() < fk; const w = r() < (first ? conv : sal) + (isCt ? ctUp : -ctUp);
        if (first) { f++; if (!w) fl++; } if (w) { us++; if (isCt) ct++; } else them++; if (i === 1) p.p1 = w ? 'us' : 'them'; if (i === 13) p.p2 = w ? 'us' : 'them';
      }
      rows.push({ map: maps[(s + n) % maps.length], us: String(us), them: String(them), ct: String(ct), ...(moments ? { m: { ...p, start, fk: f, fkl: fl } } : {}) });
    }
    reports.push({ ...report(title, { date, partner: PARTNERS[s % 4][0], partnerLevel: PARTNERS[s % 4][1], rows }), id: `RP-${title.replace(' ', '')}-${s}` });
  }
  return { reports, games: [], notes: [], partners: [] };
}

// PUBG Mobile: points from placement and eliminations, moved by the habits of the match.
export function brSessions({ sessions = 12, per = 5, end = '2026-12-20', seed = 3, truth = {}, get = {}, moments = true } = {}) {
  const T = { drop: 1.5, car: 0.8, zone: 1.5, four: 3.5, third: 2, ...truth }; const G = { drop: 0.7, car: 0.8, zone: 0.5, four: 0.4, third: 0.6, ...get }; const r = rng(seed); const reports = []; const PTS = [10, 6, 5, 4, 3, 2, 1, 1];
  for (let s = 0; s < sessions; s++) {
    const date = shiftDay(end, -(sessions - 1 - s) * 3); const rows = [];
    for (let n = 0; n < per; n++) {
      const v = Object.fromEntries(Object.keys(T).map((k) => [k, r() < G[k] ? 1 : 0])); const mu = 0.5 + Object.keys(T).reduce((a, k) => a + T[k] * v[k], 0);
      const kills = Math.max(0, Math.round(mu * 0.5 * (0.4 + 1.2 * r()))); const want = mu * 0.5; let place = 16; for (let p = 8; p >= 1; p--) if (r() < want / (PTS[p - 1] + 3)) place = p; if (place === 16) place = 9 + Math.floor(r() * 8);
      rows.push({ map: ['Erangel', 'Miramar', 'Rondo'][n % 3], place: String(place), kills: String(kills), ...(moments ? { m: { drop: v.drop ? 'free' : 'hot', car: v.car ? 'yes' : 'no', zone: v.zone ? 'early' : 'late', four: v.four ? 'yes' : 'no', third: v.third ? 'no' : 'yes' } } : {}) });
    }
    reports.push({ ...report('PUBG Mobile', { date, partner: 'Sample lobby', rows }), id: `RP-PUBGM-${s}` });
  }
  return { reports, games: [], notes: [], partners: [] };
}

// eFootball: goals in three parts of the match.
export function footSessions({ sessions = 14, per = 3, end = '2026-12-20', seed = 4, gf = 1.6, ga = 1.2, lateGa = 1, moments = true } = {}) {
  const r = rng(seed); const reports = []; const pois = (l) => { let k = 0; let p = Math.exp(-l); let c = p; const u = r(); while (u > c && k < 9) { k++; p *= l / k; c += p; } return k; };
  for (let s = 0; s < sessions; s++) {
    const date = shiftDay(end, -(sessions - 1 - s) * 3); const rows = [];
    for (let n = 0; n < per; n++) {
      const a = [pois(gf * 0.45), pois(gf * 0.35), pois(gf * 0.2)]; const b = [pois(ga * 0.45), pois(ga * 0.35), pois(ga * 0.2 * lateGa)]; const us = a[0] + a[1] + a[2]; const them = b[0] + b[1] + b[2];
      const firstPart = [0, 1, 2].find((i) => a[i] + b[i] > 0); const g1 = firstPart == null ? 'none' : r() < a[firstPart] / (a[firstPart] + b[firstPart]) ? 'us' : 'them';
      const late = a[2] === b[2] ? 'none' : a[2] > b[2] ? 'us' : 'them'; const set = us && r() < 0.25 ? 'us' : them && r() < 0.25 ? 'them' : 'none';
      rows.push({ us: String(us), them: String(them), ...(moments ? { m: { g1, ht: a[0] > b[0] ? 'ahead' : a[0] < b[0] ? 'behind' : 'even', late, set } } : {}) });
    }
    reports.push({ ...report('eFootball', { date, partner: PARTNERS[s % 4][0], partnerLevel: PARTNERS[s % 4][1], rows }), id: `RP-EFB-${s}` });
  }
  return { reports, games: [], notes: [], partners: [] };
}
