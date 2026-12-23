import { localDay, dayAt } from './dates.js';
import { seasonList, daysUntil, follow } from './season.js';
// Competitor fields and verified notes per title. Fields as published on wec.iesf.org (read 3 Nov 2026).
// Notes come from the project decision log with their dates; staff add more in the hub. Threat tiers are
// staff judgements, never computed.

export const FIELDS = {
  'Dota 2': ['Greece', 'South Africa', 'Egypt', 'Venezuela', 'Argentina', 'Kazakhstan', 'Mongolia', 'Iran', 'Belarus', 'North Macedonia', 'New Zealand'],
  MLBB: ['Malaysia', 'Cambodia', 'Myanmar', 'Türkiye', 'Egypt', 'Nepal', 'Dominican Republic'],
  'MLBB Women': ['Egypt', 'Argentina', 'Türkiye'],
  'PUBG Mobile': ['Türkiye', 'Egypt', 'Morocco', 'Colombia', 'Brazil', 'Kyrgyzstan', 'Uzbekistan', 'Mongolia', 'Bangladesh', 'Malaysia', 'Myanmar', 'Belarus', 'Montenegro', 'Romania', 'Serbia'],
  CS2: ['Romania', 'South Africa', 'Egypt', 'United States', 'Argentina', 'Kazakhstan', 'Mongolia', 'Iran', 'Iraq', 'Lithuania', 'Australia'],
  'CS2 Women': ['Poland', 'South Africa', 'Morocco', 'United States', 'Brazil', 'Kyrgyzstan', 'Hong Kong, China', 'France', 'Netherlands', 'Portugal', 'Australia'],
  // The site lists 97 eFootball nations on 3 Nov; the finals format is not published. Kept as a list, not a bracket.
  eFootball: ['Iran', 'Djibouti', 'Madagascar', 'Namibia', 'Somalia', 'South Africa', 'Zimbabwe', 'Egypt', 'Libya', 'Morocco', 'Tunisia', 'Benin', 'Congo', 'DR Congo', 'Ghana', 'Mali', 'Nigeria', 'Senegal', 'The Gambia', 'Colombia', 'Guadeloupe', 'The Bahamas', 'Venezuela', 'Costa Rica', 'Cuba', 'Guatemala', 'Argentina', 'Bolivia', 'Brazil', 'Peru', 'Uruguay', 'Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Turkmenistan', 'Uzbekistan', 'Chinese Taipei', 'Hong Kong, China', 'Japan', 'Macau, China', 'Mongolia', 'Bangladesh', 'Bhutan', 'India', 'Nepal', 'Pakistan', 'Sri Lanka', 'Brunei Darussalam', 'Cambodia', 'Malaysia', 'Myanmar', 'Thailand', 'Bahrain', 'Iraq', 'Jordan', 'Kuwait', 'Lebanon', 'Oman', 'Syria', 'United Arab Emirates', 'Austria', 'Azerbaijan', 'Belarus', 'Bosnia and Herzegovina', 'Bulgaria', 'Croatia', 'Czech Republic', 'France', 'Georgia', 'Germany', 'Greece', 'Hungary', 'Iceland', 'Ireland', 'Italy', 'Kosovo', 'Lithuania', 'Luxembourg', 'Malta', 'Moldova', 'Montenegro', 'Netherlands', 'North Macedonia', 'Poland', 'Portugal', 'Romania', 'Russia', 'Serbia', 'Slovakia', 'Slovenia', 'Spain', 'Türkiye', 'Ukraine', 'Wales', 'Australia', 'New Zealand'],
};

// ---- V1.64: who we can meet, event by event ----
// Until V1.63 every scouting page accepted the WEC 2026 entry lists only, so nobody could write about, say, the
// Philippines in MLBB. Now the season calendar gives the lists (season.js `nations`, changed by the staff): the next
// event comes first, the events played stay behind it so old notes, results and cards keep their place. Entries per
// SEA Games event are not published, so every member of the federation stands on that list.
const WEC26 = { id: 'wec-2026', name: 'IESF WEC 2026', start: '2026-12-15', end: '2026-12-20', from: { en: 'entry lists on wec.iesf.org, read 3 Nov 2026', id: 'daftar peserta di wec.iesf.org, dibaca 3 Nov 2026' } };
let MEMO = { list: null, day: '', by: new Map() };
export function fieldsOf(title, asOf = localDay()) {
  const list = seasonList();
  if (MEMO.list !== list || MEMO.day !== asOf) MEMO = { list, day: asOf, by: new Map() };
  if (!MEMO.by.has(title)) {
    const all = [...list.filter((e) => e.id !== WEC26.id && (e.titles || []).includes(title)).map((e) => ({ id: e.id, name: e.name, start: e.start, end: e.end || e.start, from: e.nationsFrom || '', nations: ((Array.isArray(e.nations) ? e.nations : e.nations?.[title]) || []).filter((n) => n !== 'Indonesia') })),
      { ...WEC26, nations: FIELDS[title] || [] }].filter((e) => e.nations.length).map((e) => ({ ...e, over: e.end < asOf, days: daysUntil(asOf, e.start) }));
    MEMO.by.set(title, [...all.filter((e) => !e.over).sort((a, b) => a.start.localeCompare(b.start)), ...all.filter((e) => e.over).sort((a, b) => b.end.localeCompare(a.end))]);
  }
  return MEMO.by.get(title);
}
// The event the staff prepare for in this title: the next one with a list of nations, or null when nothing is ahead.
export const nextField = (title, asOf = localDay()) => fieldsOf(title, asOf).find((e) => !e.over) || null;
// Whose rosters are read again every week: the nations of the next event, in the last 60 days before it. (Until V1.63
// the hub kept asking for weekly checks of WEC 2026 teams after the event was over.)
export const WATCH_DAYS = 60;
export const rosterWatch = (title, asOf = localDay()) => { const e = nextField(title, asOf); return e && e.days <= WATCH_DAYS ? e.nations : []; };
// The nations of one event (default: the next one, or the last one played when nothing is ahead).
export const rivalsOf = (title, asOf = localDay(), event = '') => (fieldsOf(title, asOf).find((e) => e.id === event) || fieldsOf(title, asOf)[0])?.nations || [];
// Every nation the staff can write about in this title.
export const everyRival = (title, asOf = localDay()) => [...new Set(fieldsOf(title, asOf).flatMap((e) => e.nations))];
// also: opponents the staff added on the Opponent card page (a club, a scrim partner, a nation nobody listed).
export function needRival(title, nation, also = []) {
  if (!fieldsOf(title).length) throw new Error('Pick a title.');
  if (![...everyRival(title), ...(also || [])].includes(nation)) throw new Error(`${nation || 'Nation'} is not on the ${title} opponent list. Add it on the Opponent card page first.`);
}

// Verified notes already in the project record (decision log v3–v9).
export const KNOWN = [
  { title: 'MLBB', nation: 'Myanmar', date: '2026-10-29', source: 'Asian Games 2026 results (decision log v3)', kind: 'observed', note: 'Won Asian Games 2026 MLBB gold: 4–0 vs Indonesia\'s Asian Games squad (a different roster from the WEC five), 2–0 vs Malaysia. Same five at WEC: to verify.' },
  { title: 'MLBB', nation: 'Malaysia', date: '2026-10-29', source: 'wec.iesf.org roster vs WEC25 (decision log v3)', kind: 'observed', note: 'WEC26 roster is not the Todak + SRG.OG core that won WEC25.' },
  { title: 'MLBB', nation: 'Cambodia', date: '2026-10-29', source: 'decision log v3', kind: 'observed', note: 'WEC26 roster = its ENC 2026 roster (ENC ranking #5).' },
  { title: 'MLBB', nation: 'Türkiye', date: '2026-10-29', source: 'decision log v3', kind: 'observed', note: 'Roster includes EKSI, Blotzfet, Rx (ENC ranking #4).' },
  { title: 'PUBG Mobile', nation: 'Myanmar', date: '2026-10-29', source: 'decision log v3', kind: 'observed', note: 'Roster includes a Yangon Galacticos-tagged player (PUBG Mobile World Cup 2025 champions). 12th at the Asian Games PUBGM event.' },
  { title: 'Dota 2', nation: 'Mongolia', date: '2026-11-03', source: 'OpenDota + wec.iesf.org (hub V1)', kind: 'observed', note: '4/5 players matched; captain Se not found, "11" ambiguous. NARMAN plays club Dota with Indonesia\'s Jhocam (Team Nemesis). Full pool report in Scouting.' },
  // 13 Nov 2026: team pages on wec.iesf.org re-read by the hub (roster checks in data/wec/rival_rosters.json).
  { title: 'MLBB', nation: 'Myanmar', date: '2026-11-13', source: 'wec.iesf.org team page MYA (re-read 13 Nov); GMA News on the Asian Games side', kind: 'observed', note: 'WEC roster fully replaced since 3 Nov: now J3X (C), Coin, Dear, Niko, Shyco; coach Thet Lynn Htut. The Asian Games gold side (4–0 over Indonesia in the final) was the core of Yangon Galacticos: whether these five are that core is still to verify.' },
  { title: 'MLBB', nation: 'Türkiye', date: '2026-11-13', source: 'wec.iesf.org team page TUR (re-read 13 Nov); Liquipedia / GosuGamers on Sunshine', kind: 'observed', note: 'WEC roster fully replaced since 3 Nov (EKSI, Blotzfet, Rx no longer listed): now Sunshine (C), Harikasın Samet, intangible, Saviom, Zeichnen; coach Jeff. Sunshine (Emre Sarı) played the M6 Swiss Stage with ULFHEDNAR.' },
  { title: 'MLBB', nation: 'Cambodia', date: '2026-11-13', source: 'wec.iesf.org team page CAM (re-read 13 Nov)', kind: 'observed', note: 'Three changes since 3 Nov: Ayzen, Darkside, Runnn in; SryimFelix, PPPPPP, Saa out. Linnn now captain; Wickyyy stays.' },
  { title: 'PUBG Mobile', nation: 'Türkiye', date: '2026-11-13', source: 'wec.iesf.org team page TUR; esportsworldcup.com PMWC 2026 report', kind: 'observed', note: 'WEC four includes HamsiG and S2GKam1kaze of S2G Esports, the 2026 PUBG Mobile World Cup winners (HamsiG: two-time world champion). Expect club-level coordination.' },
  { title: 'Dota 2', nation: 'Greece', date: '2026-11-03', source: 'OpenDota proPlayers', kind: 'observed', note: 'Skylark and Focus found (both JustBetter); SsaSpartan, dEsire, Thugitoo not yet matched.' },
  // 21–23 Nov 2026: desk research (research_notes/WEC26_deep_research_2026-11-21.md). The official team pages did not change
  // between 21 and 23 Nov. Liquipedia blocks automated reading, so its lines come from search summaries: open the page to confirm.
  { title: 'Dota 2', nation: 'Mongolia', date: '2026-11-23', source: 'Liquipedia IESF_World_Championship/2026 (search summary); wec.iesf.org team page MGL (read 23 Nov)', kind: 'observed', note: 'Liquipedia lists a sixth player, "sogeking", besides the official five (Se, 11, 423, NARMAN, sanctity). Possibly a substitute: confirm who plays on 16 Dec.' },
  { title: 'Dota 2', nation: 'Mongolia', date: '2026-11-21', source: 'cybersport.ru schedule (single source); escorenews shows Mongolia vs North Macedonia on day 1 instead', kind: 'hypothesis', note: 'Reported as Indonesia\'s first group match, 16 Dec (Bo1). The official schedule is not out: see the reported schedule in the Dota match-day runbook.' },
  { title: 'Dota 2', nation: 'Kazakhstan', date: '2026-11-23', source: 'cybersport.ru player page Kuka11; escorenews player page HardL (undated); Liquipedia (search summary)', kind: 'observed', note: 'Kuka11 has no club listed; HardL listed at CSKA Esports. Liquipedia\'s five match the official five ("b4x4zZz" is BAXA). Reported as Indonesia\'s second match on 16 Dec.' },
  { title: 'MLBB', nation: 'Malaysia', date: '2026-11-21', source: 'wec.iesf.org team page MAS (read 21 and 23 Nov); Liquipedia (search summary)', kind: 'observed', note: 'Official page lists Rokji (coach SaintDeLucaz); Liquipedia lists Rough (gold lane, RRQ Tora) with staff OzoraVeki. The official page is current; confirm on match day. Kyym (mid) plays for RRQ Tora.' },
  { title: 'PUBG Mobile', nation: 'Türkiye', date: '2026-11-23', source: 'Liquipedia PMGC 2026; eegaming.org PMGC 2026 format (16 Nov)', kind: 'observed', note: 'S2G Esports (HamsiG, S2GKam1kaze) is in PMGC 2026 in Istanbul; the Grand Finals are 11–13 Dec, two days before WEC (Istanbul is 4 h behind WIB). If S2G reaches the final, two of the four arrive late and jet-lagged.' },
  { title: 'PUBG Mobile', nation: 'Mongolia', date: '2026-11-23', source: 'esportsinsider.com (The MongolZ PUBG Mobile roster); PMGC 2026 qualified-teams lists', kind: 'observed', note: 'Fearless plays for The MongolZ, which is in PMGC 2026 (Grand Finals 11–13 Dec, Istanbul). Same calendar squeeze as Türkiye. Which of the other three (C1丨Demo, ATOMIC, KEENO) are club-mates: to check.' },
  // 23 Nov 2026 (V1.48, MLBB Women workspace): the women's scene has little public data; search summaries only.
  { title: 'MLBB Women', nation: 'Türkiye', date: '2026-11-23', source: 'Liquipedia MWI 2026 Türkiye qualifier (search summary); escharts.com MWI 2026', kind: 'hypothesis', note: 'Unohana (jungle) and Kujou (mid) played the Türkiye qualifier for the 2026 MLBB Women’s International. FUT Esports FE won that qualifier and finished 11th at MWI. Whether the WEC five are that club: to confirm.' },
  { title: 'MLBB Women', nation: 'Egypt', date: '2026-11-23', source: 'Liquipedia MWI 2026 (search summary); MWI 2026 playoff reports', kind: 'hypothesis', note: 'Syrinx and Nucci appear among the Egyptian players at MWI 2026, where Falcons Vega MENA (Egypt) reached the playoffs. Club and roles of the WEC five: to confirm.' },
  { title: 'MLBB Women', nation: 'Argentina', date: '2026-11-23', source: 'Liquipedia IESF WEC25 Women (search summary)', kind: 'hypothesis', note: 'Mizz played for Argentina at WEC25 (Kuala Lumpur). No 2026 club result found for the WEC five.' },
  { title: 'CS2', nation: 'Lithuania', date: '2026-11-21', source: 'search summaries (Luminosity roster news, about 24 Aug 2026)', kind: 'hypothesis', note: 'Captain Bymas was benched by Luminosity after two last-place finishes: possibly little top-level play since August. MAGILA was at Lazer Cats (may be stale).' },
  { title: 'CS2', nation: 'Romania', date: '2026-11-21', source: 'search summaries (FUT Esports roster; PGL Bucharest 2026 result)', kind: 'observed', note: 'lauNX plays for FUT Esports (won PGL Bucharest in April 2026, played the Cologne Major). MoDo at SINNERS, XELLOW at aimclub. Tier-1 club experience: plan for a structured team, not a pick-up five.' },
];
// ---- V1.21: public results on record (desk research, read 13 Nov 2026) ----
// What rival nations did at recent national-team events, from published results. Kept apart from staff
// scouting notes on purpose: it is context, not scouting, so it does not count towards scouting coverage.
// `check: true` = read from a search summary because the page itself (Liquipedia) blocks automated
// reading; a person should open the link and confirm before relying on it. `club: true` = a club result
// (players may differ from the national five). Nothing here is scored or predicted.
export const FORM_READ = '2026-12-23';   // first read 13 Nov; club results added 23 Nov; WEC 2026 and the SEA Games nations 23 Dec
const IESF24 = 'IESF, "WEC24 Complete: Indonesia Crowned Overall Champion!" — iesf.org/?p=28752';
const IESF25 = 'IESF WEC25 Kuala Lumpur report, 8 Dec 2025 — iesf.org/?p=29836';
const AG26 = 'Wikipedia, Esports at the 2026 Asian Games; AESF recap — aesf.com';
const WEC26_WON = 'iesf.org, "Indonesia Makes History as Three-Time IESF Grand Champion at WEC26"; en.antaranews.com/news/450857';
const LQ = (p) => `Liquipedia ${p} (search summary)`;
export const EVENTS = [
  { title: 'MLBB', event: 'WEC24 Riyadh', date: '2024-11', gold: 'Malaysia', silver: 'Philippines', bronze: ['Indonesia'], source: IESF24 },
  { title: 'MLBB', event: 'WEC25 Kuala Lumpur', date: '2025-12-07', gold: 'Malaysia', silver: 'Cambodia', bronze: ['Türkiye'], extra: 'Final 3–0. Indonesia 4th (lost the bronze match to Türkiye).', source: `${IESF25}; medcom.id` },
  { title: 'MLBB', event: 'SEA Games 2025 Bangkok', date: '2025-12-17', gold: 'Philippines', silver: 'Malaysia', bronze: ['Indonesia'], extra: 'Fourth SEA Games gold in a row for the Philippines.', source: 'spin.ph; Bernama; inet.detik.com/esport/d-8261610' },
  { title: 'MLBB', event: 'Asian Games 2026 Aichi-Nagoya', date: '2026-10-01', gold: 'Myanmar', silver: 'Indonesia', bronze: ['Malaysia', 'Mongolia'], source: AG26 },
  { title: 'MLBB Women', event: 'WEC24 Riyadh', date: '2024-11', gold: 'Indonesia', silver: 'Cambodia', bronze: ['Egypt'], source: IESF24 },
  { title: 'MLBB Women', event: 'WEC25 Kuala Lumpur', date: '2025-12-07', gold: 'Indonesia', silver: 'Cambodia', bronze: ['Egypt'], extra: 'Indonesia unbeaten; final 3–0 vs Cambodia.', source: `${IESF25}; hotspawn.com` },
  { title: 'Dota 2', event: 'WEC24 Riyadh', date: '2024-11', gold: 'Greece', silver: 'Sweden', bronze: ['Türkiye'], extra: 'Final 2–0.', source: `${IESF24}; battlenet.gr` },
  { title: 'Dota 2', event: 'WEC25 Kuala Lumpur', date: '2025-12', gold: null, silver: null, bronze: [], extra: 'Dota 2 main event listed as cancelled: no 2025 champion.', source: LQ('IESF/World_Esports_Championships/2025'), check: true },
  { title: 'PUBG Mobile', event: 'WEC24 Riyadh', date: '2024-11', gold: 'Türkiye', silver: 'Ukraine', bronze: ['Brazil'], source: IESF24 },
  { title: 'PUBG Mobile', event: 'Asian Games 2026 Aichi-Nagoya', date: '2026-09-29', gold: 'Thailand', silver: 'China', bronze: ['Pakistan'], extra: 'Thailand 128 pts over 12 matches. No WEC rival on the podium.', source: AG26 },
  { title: 'eFootball', event: 'Asian Games 2026 Aichi-Nagoya', date: '2026-10', gold: 'Iran', silver: 'Malaysia', bronze: ['Japan', 'Uzbekistan'], source: AG26 },
  { title: 'eFootball', event: 'FIFAe World Cup 25 ft. eFootball, Riyadh', date: '2025-12-13', gold: 'Poland (console) · Thailand (mobile)', silver: null, bronze: [], source: 'FIFA — inside.fifa.com, "Thailand, Poland crowned FIFAe World Cup eFootball"' },
];
// V1.64, read 23 Dec 2026: how WEC 2026 ended, and the SEA Games and FIFAe podiums of the nations we may meet next.
EVENTS.push(
  { title: 'MLBB', event: 'IESF WEC 2026', date: '2026-12-20', gold: 'Indonesia', silver: 'Myanmar', bronze: ['Malaysia'], extra: 'Malaysia beat Cambodia 2–1 for bronze. The final: 3–1 in the press, 2–0 on iesf.org.', source: `${WEC26_WON}; en.tempo.co/read/2126040; Bernama, 20 Dec 2026` },
  { title: 'MLBB Women', event: 'IESF WEC 2026', date: '2026-12-18', gold: 'Indonesia', silver: 'Egypt', bronze: [], extra: 'Final 3–2. Bronze not found.', source: `${WEC26_WON}; rri.co.id/olimpik/2996054` },
  { title: 'Dota 2', event: 'IESF WEC 2026', date: '2026-12', gold: 'Indonesia', silver: 'Belarus', bronze: [], extra: 'Final 2–0. Bronze not found.', source: `${WEC26_WON}; ggwp.id` },
  { title: 'PUBG Mobile', event: 'IESF WEC 2026', date: '2026-12', gold: 'Türkiye', silver: 'Kyrgyzstan', bronze: ['Indonesia'], extra: '203, 159 and 149 points after 18 matches; Malaysia fourth with 146.', source: 'Bernama, 20 Dec 2026; en.tempo.co/read/2126000' },
  { title: 'eFootball', event: 'IESF WEC 2026', date: '2026-12', gold: 'Jordan', silver: 'Thailand', bronze: [], extra: 'Final 3–2. Jordan had beaten Indonesia 2–0 in the quarterfinal.', source: `${WEC26_WON}; antaranews.com/berita/5927633` },
  { title: 'CS2', event: 'IESF WEC 2026', date: '2026-12', gold: 'Lithuania', silver: 'Kazakhstan', bronze: [], extra: 'Bronze not found.', source: `${WEC26_WON}; inet.detik.com/esport/d-8805853` },
  { title: 'CS2 Women', event: 'IESF WEC 2026', date: '2026-12', gold: 'Brazil', silver: 'Poland', bronze: [], extra: 'Final 2–1. Bronze not found.', source: WEC26_WON },
  { title: 'MLBB', event: 'SEA Games 2023 Cambodia', date: '2023-05', gold: 'Philippines', silver: 'Malaysia', bronze: ['Myanmar', 'Cambodia'], source: 'kompas.tv/article/406245 (one source)', check: true },
  { title: 'MLBB', event: 'SEA Games 2021 Hanoi', date: '2022-05', gold: 'Philippines', silver: 'Indonesia', bronze: ['Singapore'], extra: 'Final 3–1.', source: 'news.yahoo.com, SEA Games esports day 8' },
  { title: 'MLBB', event: 'SEA Games 2019 Philippines', date: '2019-12', gold: 'Philippines', silver: 'Indonesia', bronze: ['Malaysia'], extra: 'Final 3–2.', source: 'thejakartapost.com, 9 Dec 2019' },
  { title: 'MLBB', event: 'WEC23 Iasi', date: '2023-09', gold: 'Philippines', silver: 'Indonesia', bronze: [], extra: 'Final 3–1.', source: 'indosport.com, 3 Sep 2023' },
  { title: 'MLBB', event: 'WEC22 Bali', date: '2022-12', gold: 'Indonesia', silver: 'Philippines', bronze: [], extra: 'Final 3–0.', source: 'inet.detik.com/games-news/d-6455880' },
  { title: 'MLBB Women', event: 'SEA Games 2025 Bangkok', date: '2025-12-17', gold: 'Malaysia', silver: 'Philippines', bronze: ['Indonesia'], extra: 'Final 4–3. Indonesia lost 1–3 to the Philippines in the semifinal.', source: 'hotspawn.com; gmanetwork.com; rri.co.id/en/sport/2046460' },
  { title: 'MLBB Women', event: 'SEA Games 2023 Cambodia', date: '2023-05', gold: 'Indonesia', silver: 'Philippines', bronze: ['Malaysia', 'Vietnam'], extra: 'Final 3–2.', source: 'inet.detik.com/games-news/d-6722451' },
  { title: 'MLBB Women', event: 'Asian Esports Games 2024 Bangkok', date: '2024-11', gold: 'Indonesia', silver: 'Philippines', bronze: ['China'], extra: 'Final 4–2.', source: 'en.tempo.co/read/1946351' },
  { title: 'PUBG Mobile', event: 'SEA Games 2023 Cambodia, team', date: '2023-05', gold: 'Indonesia', silver: 'Vietnam', bronze: ['Malaysia'], source: 'sportskeeda.com' },
  { title: 'PUBG Mobile', event: 'SEA Games 2023 Cambodia, individual', date: '2023-05', gold: 'Cambodia', silver: 'Indonesia', bronze: ['Vietnam', 'Philippines'], source: 'gosugamers.net' },
  { title: 'PUBG Mobile', event: 'SEA Games 2021 Hanoi, team', date: '2022-05', gold: 'Indonesia', silver: 'Vietnam', bronze: ['Malaysia'], source: 'inet.detik.com/games-news/d-6091148' },
  { title: 'PUBG Mobile', event: 'SEA Games 2021 Hanoi, individual', date: '2022-05', gold: 'Vietnam', silver: 'Indonesia', bronze: ['Thailand'], source: 'skor.id' },
  { title: 'eFootball', event: 'FIFAe Asia 2026 Kuala Lumpur, console', date: '2026', gold: 'Indonesia', silver: 'Japan', bronze: [], extra: 'Final 2–1; Indonesia beat Malaysia in the semifinal.', source: 'the-afc.com' },
  { title: 'eFootball', event: 'FIFAe Asia 2026 Kuala Lumpur, mobile', date: '2026', gold: 'India', silver: 'Japan', bronze: [], source: 'the-aiff.com (one source)', check: true },
  { title: 'eFootball', event: 'FIFAe World Cup 2024 Riyadh, console 2v2', date: '2024-12', gold: 'Indonesia', silver: 'Brazil', bronze: [], source: 'FIFA — inside.fifa.com' },
  { title: 'eFootball', event: 'Asian Esports Games 2024 Bangkok, mobile', date: '2024-11', gold: 'Thailand', silver: 'Malaysia', bronze: ['India'], source: 'aesf.com (one source)', check: true },
);
// V1.64, read 23 Dec 2026: the SEA Games titles that open with the calendar (titles.js). In Honor of Kings the clubs of a
// country play for it at the Nation Clash.
const AG26_HOK = 'gizmologi.id (Honor of Kings at the Asian Games); sheepesports.com, medal table';
EVENTS.push(
  { title: 'Honor of Kings', event: 'HoK Nation Clash 2026 Penang', date: '2026-11-29', gold: 'China', silver: 'Malaysia', bronze: ['Indonesia'], extra: 'Two clubs per country. Final 4–0; Indonesia beat the Philippines 4–3 for third place.', source: 'gadgetpilipinas.net; boomesports.gg' },
  { title: 'Honor of Kings', event: 'Asian Games 2026 Aichi-Nagoya', date: '2026-09-28', gold: 'China', silver: 'Malaysia', bronze: ['Philippines', 'Hong Kong, China'], extra: 'Final 4–0. Indonesia went out in the quarterfinal, 0–2 against China.', source: AG26_HOK },
  { title: 'Honor of Kings', event: 'HoK Nation Clash 2025', date: '2025-10-26', gold: 'Malaysia', silver: 'Philippines', bronze: [], extra: 'Two clubs per country. Final 4–0.', source: 'skor.id; gmanetwork.com' },
  { title: 'PUBG PC', event: 'PUBG Nations Cup 2026 Seoul', date: '2026-06-28', gold: 'Brazil', silver: 'South Korea', bronze: [], extra: 'Brazil 124 points, South Korea 119. Thailand 6th with 96, Vietnam 7th with 94, the Philippines 14th with 55, Indonesia 16th with 46.', source: 'invenglobal.com; players.com.ua (the lower places: one source)', check: true },
  { title: 'PUBG PC', event: 'PUBG Nations Cup 2025 Seoul', date: '2025-07-27', gold: 'Vietnam', silver: 'China', bronze: ['Thailand'], extra: 'Vietnam 216 points in 18 matches.', source: 'pubgesports.com/en/news/8985; talkesport.com' },
  { title: 'Gran Turismo 7', event: 'Asian Games 2026 Aichi-Nagoya', date: '2026-09', gold: 'Malaysia', silver: 'Saudi Arabia', bronze: ['South Korea'], extra: 'Malaysia 36 points, Saudi Arabia and South Korea 25 each. Indonesia fifth with 19.', source: 'inet.detik.com/esport/d-8675537 (one source)', check: true },
  { title: 'Gran Turismo 7', event: 'TGR Asia Esports GT Championship 2026 Kuala Lumpur, by country', date: '2026-11-15', gold: 'Indonesia', silver: 'Philippines', bronze: ['Singapore'], extra: 'An Indonesian driver won all three races.', source: 'pokde.net; autoindustriya.com' },
  { title: 'Gran Turismo 7', event: 'TGR Asia Esports GT Championship 2025, by country', date: '2025-11', gold: 'Indonesia', silver: null, bronze: [], extra: 'Second and third place not found.', source: 'aap.com.au; techedt.com' },
  { title: 'Identity V', event: 'Asian Games 2026 Aichi-Nagoya', date: '2026-09-30', gold: 'China', silver: 'Japan', bronze: ['Malaysia', 'Chinese Taipei'], extra: 'Played on a version made for the Games. Indonesia went out in the group.', source: 'malaymail.com, 30 Sep 2026; taipeitimes.com, 1 Oct 2026; jabar.antaranews.com' },
  { title: 'Arena of Valor', event: 'SEA Games 2025 Bangkok, men', date: '2025-12', gold: 'Vietnam', silver: 'Thailand', bronze: ['Laos'], source: 'talkesport.com/wiki/sea-games/2025 (one source)', check: true },
  { title: 'Arena of Valor', event: 'SEA Games 2025 Bangkok, women', date: '2025-12', gold: 'Vietnam', silver: 'Laos', bronze: ['Timor-Leste'], extra: 'Thailand withdrew after a disqualification.', source: 'esportsinsider.com; e.vnexpress.net' },
  { title: 'Arena of Valor', event: 'Asian Games 2022 Hangzhou', date: '2023-09', gold: 'China', silver: 'Malaysia', bronze: ['Thailand'], source: 'esports.net, medal tally' },
  { title: 'Arena of Valor', event: 'SEA Games 2021 Hanoi', date: '2022-05', gold: 'Thailand', silver: 'Vietnam', bronze: ['Malaysia'], extra: 'Indonesia did not enter.', source: 'liputan6.com (one source)', check: true },
  { title: 'Arena of Valor', event: 'SEA Games 2019 Philippines', date: '2019-12', gold: 'Thailand', silver: 'Indonesia', bronze: ['Vietnam'], extra: 'Final 3–0.', source: 'oneesports.gg' },
);
// Results of nations in our fields that are not already visible from an event podium above.
export const FORM = [
  { title: 'MLBB', nation: 'Türkiye', date: '2025-12-07', event: 'WEC25 Kuala Lumpur', result: 'Bronze: beat Indonesia in the bronze match. First European MLBB medal at a WEC.', source: `${IESF25}; medcom.id` },
  { title: 'MLBB', nation: 'Malaysia', date: '2025-12-07', event: 'WEC25 Kuala Lumpur', result: 'Gold, back-to-back WEC titles (WEC24 and WEC25); 3–0 over Cambodia in the final.', source: IESF25 },
  { title: 'MLBB', nation: 'Cambodia', date: '2025-12-07', event: 'WEC25 Kuala Lumpur', result: 'Silver in both MLBB (0–3 to Malaysia in the final) and MLBB Women.', source: IESF25 },
  { title: 'MLBB', nation: 'Myanmar', date: '2026-10-01', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Gold: 4–0 over Indonesia in the best-of-seven final. Side built on the Yangon Galacticos core.', source: `${AG26}; rri.co.id; GMA News` },
  // 23 Nov: club results of the leagues our MLBB rivals' players come from (club: players may differ from the national five).
  { title: 'MLBB', nation: 'Malaysia', date: '2026-11-01', event: 'MPL Malaysia Season 18, grand final', result: 'Selangor Red Giants beat Team Rey 4–3 (SRG\'s sixth MPL MY title in a row). Team Rey is the club of Sepat and NovaXcobar in Season 17 data; SRG had Unii as a substitute.', source: 'Bernama, 1 Nov 2026; pokde.net', club: true },
  { title: 'MLBB', nation: 'Cambodia', date: '2026-11-15', event: 'MPL Cambodia Season 11, grand final', result: 'Vigor Apex beat Team Flash KH 4–2; TNR Esports third. Which of the WEC five (Linnn, Ayzen, Darkside, Runnn, Wickyyy) play for these clubs: to check.', source: 'escharts.com; Liquipedia MPL_Cambodia (search summary)', club: true, check: true },
  { title: 'MLBB', nation: 'Myanmar', date: '2026-08-02', event: 'MLBB Mid Season Cup 2026 (EWC), grand final', result: 'Myanmar club Yangon Galacticos lost 3–4 to Team Spirit: first Myanmar team in a major final since 2020. Whether the WEC five are that core: to verify.', source: 'GMA News; GosuGamers; esportsworldcup.com', club: true },
  { title: 'MLBB', nation: 'Nepal', date: '2026-06', event: 'Asian Games 2026 qualifier, East & South Asia', result: 'Group record 2–1, behind Mongolia, Hong Kong and Pakistan; not among the medallists.', source: 'esportsverse.in (AG 2026 MLBB qualifier standings); Moonton', check: true },
  { title: 'MLBB', nation: 'Egypt', date: '2025-12', event: 'WEC25 Kuala Lumpur', result: 'Took part (19-nation field); no podium.', source: 'europeangaming.eu, 10 Nov 2025 (WEC25 MLBB field)' },
  { title: 'MLBB', nation: 'Nepal', date: '2025-12', event: 'WEC25 Kuala Lumpur', result: 'Took part (19-nation field); no podium.', source: 'europeangaming.eu, 10 Nov 2025 (WEC25 MLBB field)' },
  { title: 'MLBB', nation: 'Dominican Republic', date: '2025-12', event: 'WEC25 Kuala Lumpur', result: 'Took part (19-nation field); no podium.', source: 'europeangaming.eu, 10 Nov 2025 (WEC25 MLBB field)' },
  { title: 'MLBB Women', nation: 'Egypt', date: '2025-12-07', event: 'WEC25 Kuala Lumpur', result: 'Bronze for the second WEC running (also WEC24). Met Indonesia in the upper-bracket final.', source: `${IESF25}; medcom.id` },
  { title: 'MLBB Women', nation: 'Türkiye', date: '2026-07', event: 'MLBB Women’s International 2026, Türkiye qualifier and finals', result: 'Turkish club FUT Esports FE won the Türkiye qualifier and finished 11th at MWI 2026 (won by Indonesia’s Team Vitality, 4–2 over NAVI PH).', source: 'escharts.com MWI 2026; Liquipedia (search summary)', club: true, check: true },
  { title: 'MLBB Women', nation: 'Egypt', date: '2026-07', event: 'MLBB Women’s International 2026', result: 'Egyptian club Falcons Vega MENA reached the playoffs.', source: 'GMA News / EWC 2026 MWI reports', club: true, check: true },
  { title: 'MLBB Women', nation: 'Türkiye', date: '2025-12', event: 'WEC25 Kuala Lumpur', result: 'Group stage: lost 0–2 to Indonesia.', source: 'hotspawn.com, "IESF WEC 2025: Indonesia recaptures MLBB female division"' },
  { title: 'Dota 2', nation: 'Greece', date: '2024-11', event: 'WEC24 Riyadh', result: 'Gold: 2–0 over Sweden in the final. Defending champion (no WEC25 Dota event).', source: `${IESF24}; battlenet.gr` },
  { title: 'Dota 2', nation: 'Kazakhstan', date: '2026-07', event: 'Esports Nations Cup 2026 national ranking', result: 'Projected #2 nation in Dota 2 (from its players\' points; a projection, not a result). Sources conflict on whether the ENC main event ran in Nov 2026 or moved to Nov 2027.', source: LQ('Dota 2 ENC 2026 National Ranking'), check: true },
  { title: 'Dota 2', nation: 'Mongolia', date: '2025', event: 'IESF 2025 South & South-East Asia qualifier, playoffs', result: 'Lost 0–2 to Indonesia. Group results: beat India and Bangladesh 1–0, lost 0–1 to Myanmar.', source: 'search summary (IESF 2025 SSEA qualifier)', check: true },
  { title: 'Dota 2', nation: 'Mongolia', date: '2026-07', event: 'ENC 2026 South & East Asia qualifier', result: 'Beat Pakistan 2–0 in the upper-bracket final.', source: LQ('Esports_Nations_Cup/2026/South_and_East_Asia'), check: true },
  { title: 'Dota 2', nation: 'South Africa', date: '2026-07', event: 'ENC 2026 Sub-Saharan Africa qualifier', result: 'Beat Nigeria 2–0.', source: LQ('Esports_Nations_Cup/2026/Sub-Saharan_Africa'), check: true },
  { title: 'Dota 2', nation: 'Argentina', date: '2026-07', event: 'ENC 2026 South America qualifier', result: 'Beat Chile 2–1; lost 0–2 to Ecuador.', source: LQ('Esports_Nations_Cup/2026/South_America'), check: true },
  { title: 'Dota 2', nation: 'New Zealand', date: '2026-07', event: 'ENC 2026 SEA & Oceania qualifier', result: 'Lost 0–2 to Myanmar in the upper-bracket quarterfinal.', source: LQ('Esports_Nations_Cup/2026/Southeast_Asia_and_Oceania'), check: true },
  { title: 'Dota 2', nation: 'North Macedonia', date: '2025', event: 'IESF Europe Qualifier 2025, group stage', result: 'Beat Belarus 2–0 (best of three).', source: 'hawk.live (IESF Europe Qualifier 2025)', check: true },
  { title: 'Dota 2', nation: 'Belarus', date: '2025', event: 'IESF Europe Qualifier 2025, group stage', result: 'Lost 0–2 to North Macedonia.', source: 'hawk.live (IESF Europe Qualifier 2025)', check: true },
  { title: 'Dota 2', nation: 'Iran', date: '2025', event: 'IESF West Asia Qualifier 2025', result: 'Beat Jordan 2–1.', source: 'hawk.live (IESF West Asia Qualifier 2025)', check: true },
  { title: 'Dota 2', nation: 'Iran', date: '2026-07', event: 'ENC 2026 MENA & Central Asia qualifier', result: 'Lost 0–2 to Kyrgyzstan; other scores unclear across sources. No official active roster listed on score sites.', source: 'egamersworld.com; hawk.live; escorenews.com', check: true },
  { title: 'Dota 2', nation: 'Greece', date: '2026-07-01', event: 'ENC 2026 Europe East qualifier', result: 'Qualified for the main event: beat Serbia 2–1 in the lower-bracket final (Czechia won the upper bracket).', source: 'esports.ru; dota2.ru (2 Jul 2026)', check: true },
  { title: 'Dota 2', nation: 'Venezuela', date: '2025-09', event: 'IESF World Championship 2025, Americas', result: 'Group A: level at the top with Colombia and Cuba.', source: 'ggscore.com / game-tournaments.com (IESF World Championship 2025)', check: true },
  { title: 'PUBG Mobile', nation: 'Türkiye', date: '2024-11', event: 'WEC24 Riyadh', result: 'Gold (defending WEC champion).', source: IESF24 },
  { title: 'PUBG Mobile', nation: 'Türkiye', date: '2026-08-16', event: 'PUBG Mobile World Cup at EWC 2026, Paris', result: 'Turkish club S2G Esports won (154 pts over 18 matches); two of its players (HamsiG, S2GKam1kaze) are in Türkiye\'s WEC four.', source: 'esportsworldcup.com, "PMWC at EWC26: S2G Esports weathers the storm"; wec.iesf.org team page TUR', club: true },
  { title: 'PUBG Mobile', nation: 'Türkiye', date: '2026', event: 'Esports Nations Cup 2026 ranking', result: 'Top three of the ENC PUBG Mobile ranking with Mongolia and Brazil (direct invites). Sources conflict on whether the ENC main event ran in Nov 2026 or was postponed to Nov 2027.', source: 'insider-gaming.com; PUBG Mobile press release (124 nations); esportsnationscup.com', check: true },
  { title: 'PUBG Mobile', nation: 'Brazil', date: '2024-11', event: 'WEC24 Riyadh', result: 'Bronze. Also top three of the ENC 2026 ranking.', source: `${IESF24}; insider-gaming.com` },
  { title: 'PUBG Mobile', nation: 'Mongolia', date: '2026', event: 'PUBG Mobile Global Open 2026 Season 2, Eastern Europe & Central Asia', result: 'The MongolZ (Fearless\'s club) won the region and qualified for PMGC 2026.', source: 'gogo.mn (Mongolian report, search summary)', club: true, check: true },
  { title: 'PUBG Mobile', nation: 'Mongolia', date: '2026', event: 'Esports Nations Cup 2026 ranking', result: 'Top three of the ENC PUBG Mobile ranking (direct invite).', source: 'insider-gaming.com; PUBG Mobile press release', check: true },
  { title: 'PUBG Mobile', nation: 'Myanmar', date: '2025-08', event: 'PUBG Mobile World Cup at EWC 2025', result: 'Myanmar club Yangon Galacticos won the World Cup.', source: 'esportsworldcup.com, "PMWC at EWC 25 champions: Yangon Galacticos"', club: true },
  { title: 'PUBG Mobile', nation: 'Malaysia', date: '2026-09-29', event: 'Asian Games 2026 Aichi-Nagoya (12-nation final)', result: '10th, 47 pts over 12 matches (26 eliminations).', source: 'sportskeeda.com; khaosodenglish.com (AG 2026 PUBG Mobile standings)' },
  { title: 'PUBG Mobile', nation: 'Uzbekistan', date: '2026-09-29', event: 'Asian Games 2026 Aichi-Nagoya (12-nation final)', result: '11th, 43 pts over 12 matches.', source: 'sportskeeda.com; khaosodenglish.com (AG 2026 PUBG Mobile standings)' },
  { title: 'PUBG Mobile', nation: 'Myanmar', date: '2026-09-29', event: 'Asian Games 2026 Aichi-Nagoya (12-nation final)', result: '12th (last), 28 pts over 12 matches.', source: 'sportskeeda.com; khaosodenglish.com (AG 2026 PUBG Mobile standings)' },
  { title: 'PUBG Mobile', nation: 'Egypt', date: '2026-07', event: 'ENC 2026 MENA qualifier', result: 'Third, behind Jordan and Saudi Arabia.', source: LQ('PUBG Mobile Esports_Nations_Cup/2026/MENA'), check: true },
  { title: 'PUBG Mobile', nation: 'Colombia', date: '2026-07', event: 'ENC 2026 North & Central America qualifier', result: 'Second, behind Mexico.', source: LQ('PUBG Mobile Esports_Nations_Cup/2026/North_and_Central_America'), check: true },
  { title: 'eFootball', nation: 'Iran', date: '2026-10', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Gold: beat Malaysia in the final.', source: AG26 },
  { title: 'eFootball', nation: 'Malaysia', date: '2026-10', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Silver: lost the final to Iran.', source: AG26 },
  { title: 'eFootball', nation: 'Japan', date: '2026-10', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Bronze.', source: AG26 },
  { title: 'eFootball', nation: 'Uzbekistan', date: '2026-10', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Bronze.', source: AG26 },
  { title: 'eFootball', nation: 'Poland', date: '2025-12-13', event: 'FIFAe World Cup 25 ft. eFootball', result: 'Console champion.', source: 'FIFA — inside.fifa.com' },
  { title: 'eFootball', nation: 'Thailand', date: '2025-12-13', event: 'FIFAe World Cup 25 ft. eFootball', result: 'Mobile champion.', source: 'FIFA — inside.fifa.com' },
  { title: 'eFootball', nation: 'Brazil', date: '2025-07', event: 'eFootball Championship 2025 World Finals, Tokyo', result: 'Mobile division won by Brazil\'s Juninho (individual event).', source: 'gekisaka.jp; sportsdunia.com', check: true, club: true },
];
// V1.64, read 23 Dec 2026: rivals in the SEA Games titles that open with the calendar.
FORM.push(
  { title: 'Honor of Kings', nation: 'Philippines', date: '2026-11-29', event: 'HoK Nation Clash 2026 Penang', result: 'Fourth: lost 3–4 to Indonesia.', source: 'boomesports.gg' },
  { title: 'Honor of Kings', nation: 'Thailand', date: '2026-09', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Out in the group; lost 0–2 to Indonesia.', source: 'gizmologi.id (one source)', check: true },
  { title: 'Honor of Kings Women', nation: 'Philippines', date: '2026-02', event: 'Honor of Kings Women’s Series 3, Jakarta', result: 'Philippine club HYVE won the final 2–0 against AG Global of Malaysia.', source: 'gmanetwork.com', club: true },
  { title: 'Honor of Kings Women', nation: 'Malaysia', date: '2026-02', event: 'Honor of Kings Women’s Series 3, Jakarta', result: 'Malaysian club AG Global, the champion before, lost the final 0–2.', source: 'gmanetwork.com', club: true },
  { title: 'PUBG PC', nation: 'Thailand', date: '2026-06-28', event: 'PUBG Nations Cup 2026 Seoul', result: 'Sixth with 96 points.', source: 'players.com.ua (one source)', check: true },
  { title: 'PUBG PC', nation: 'Vietnam', date: '2026-06-28', event: 'PUBG Nations Cup 2026 Seoul', result: 'Seventh with 94 points.', source: 'players.com.ua (one source)', check: true },
  { title: 'PUBG PC', nation: 'Philippines', date: '2026-06-28', event: 'PUBG Nations Cup 2026 Seoul', result: '14th with 55 points.', source: 'players.com.ua (one source)', check: true },
  { title: 'Gran Turismo 7', nation: 'Malaysia', date: '2026-11-15', event: 'TGR Asia Esports GT Championship 2026 Kuala Lumpur', result: 'Fourth by country with 81 points, as many as Singapore in third.', source: 'pokde.net' },
  { title: 'Identity V', nation: 'Thailand', date: '2026-09', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Beat Indonesia 2–0 in the group; lost the quarterfinal 0–2 to Japan.', source: 'jabar.antaranews.com; search summary', check: true },
  { title: 'Identity V', nation: 'Philippines', date: '2026-09', event: 'Asian Games 2026 Aichi-Nagoya', result: 'Beat Indonesia in the group; lost the quarterfinal 0–2 to Malaysia.', source: 'search summary', check: true },
  { title: 'Arena of Valor', nation: 'Thailand', date: '2025-12', event: 'Arena of Valor International Championship', result: 'Thai clubs won it from 2023 to 2025.', source: 'search summary', check: true, club: true },
);
// V1.64, read 23 Dec 2026: the SEA Games nations that had no line yet, and the last matches at WEC 2026.
FORM.push(
  { title: 'MLBB', nation: 'Cambodia', date: '2026-12-20', event: 'IESF WEC 2026', result: 'Fourth: lost the bronze match 1–2 to Malaysia. Lost 0–2 to Indonesia in the group.', source: 'Bernama, 20 Dec 2026; iesf.org' },
  { title: 'MLBB', nation: 'Malaysia', date: '2026-12-20', event: 'IESF WEC 2026', result: 'Bronze: 2–1 over Cambodia, after losing the semifinal 1–2 to Indonesia.', source: 'Bernama, 20 Dec 2026' },
  { title: 'MLBB', nation: 'Myanmar', date: '2026-12-20', event: 'IESF WEC 2026', result: 'Silver: lost the final to Indonesia.', source: 'en.tempo.co/read/2126040; iesf.org' },
  { title: 'MLBB Women', nation: 'Philippines', date: '2026-07-19', event: 'MLBB Women’s International 2026, final', result: 'Philippine club NAVI PH was runner-up: lost 2–4 to Team Vitality.', source: 'mb.com.ph, 19 Jul 2026', club: true },
  { title: 'MLBB Women', nation: 'Philippines', date: '2025-12-17', event: 'SEA Games 2025 Bangkok', result: 'Silver: beat Indonesia 3–1 in the semifinal, lost the final 3–4 to Malaysia.', source: 'gmanetwork.com; spin.ph; onesports.ph' },
  { title: 'MLBB Women', nation: 'Cambodia', date: '2026-07', event: 'MLBB Women’s International 2026', result: 'Cambodian club Galaxy Phoenix reached the semifinal, lost 0–3 to Geltek Cyber Team.', source: 'bo3.gg; en.moonton.com (search summary)', club: true, check: true },
  { title: 'MLBB Women', nation: 'Laos', date: '2025-12-16', event: 'SEA Games 2025 Bangkok', result: 'Knockout stage: lost 0–3 to Indonesia.', source: 'gmanetwork.com (search summary)', check: true },
  { title: 'PUBG Mobile', nation: 'Vietnam', date: '2026-09-29', event: 'Asian Games 2026 Aichi-Nagoya (12-nation final)', result: 'Level with Indonesia on 95 pts, behind the podium.', source: 'khaosodenglish.com, 29 Sep 2026' },
  { title: 'PUBG Mobile', nation: 'Malaysia', date: '2026-12-20', event: 'IESF WEC 2026', result: 'Fourth with 146 pts, three behind Indonesia.', source: 'Bernama, 20 Dec 2026' },
  { title: 'PUBG Mobile', nation: 'Cambodia', date: '2026-07', event: 'ENC 2026 Southeast Asia qualifier', result: 'Second, behind Indonesia and ahead of Malaysia.', source: 'inet.detik.com/esport/d-8576726' },
  { title: 'PUBG Mobile', nation: 'Philippines', date: '2026-06-20', event: 'Asian Games 2026 qualifier', result: 'Did not qualify.', source: 'mb.com.ph, 20 Jun 2026' },
  { title: 'eFootball', nation: 'Malaysia', date: '2024-12', event: 'FIFAe World Cup 2024 ft. eFootball', result: 'Mobile champion.', source: 'FIFA — inside.fifa.com' },
  { title: 'eFootball', nation: 'Malaysia', date: '2026', event: 'FIFAe Asia 2026 Kuala Lumpur, console', result: 'Lost the semifinal to Indonesia.', source: 'the-afc.com' },
  { title: 'eFootball', nation: 'Thailand', date: '2025-10', event: 'Asian Youth Games 2025 Bahrain, console (boys)', result: 'Gold: 3–0 over Indonesia in the final.', source: 'antaranews.com/berita/5201573' },
  { title: 'eFootball', nation: 'Italy', date: '2025-12-13', event: 'FIFAe World Cup 25 ft. eFootball', result: 'Console runner-up: beat Indonesia 2–1 on aggregate in the semifinal.', source: 'inet.detik.com/esport/d-8256953' },
);
const byDate = (a, b) => (b.date || '').localeCompare(a.date || '');
// How often a nation stood on a podium of this title (gold 3, silver 2, bronze 1). It only orders lists; it predicts nothing.
export const medalWeight = (title, nation, asOf = '9999') => EVENTS.reduce((a, e) => a + (e.title !== title || e.date > asOf ? 0 : e.gold === nation ? 3 : e.silver === nation ? 2 : (e.bronze || []).includes(nation) ? 1 : 0), 0);
// V1.23: staff keep the public results up to date in the hub. They are stored with the scouting notes
// (same collection, same title rules) but marked kind "result" (add or correct) or "result-retire" (hide one,
// with a reason), so they never count as scouting notes. A result is identified by title, nation, event and date:
// a staff result with the same key replaces the shipped one (a correction).
export const formKey = (f) => `${f.title}|${f.nation}|${(f.event || '').trim().toLowerCase()}|${f.date || ''}`;
export const isNote = (n) => !n.kind || n.kind === 'observed' || n.kind === 'hypothesis';
const RESULT_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
export function rivalResult(x) {
  for (const k of ['title', 'nation', 'event', 'date', 'result', 'source', 'by']) if (!x[k] || !String(x[k]).trim()) throw new Error(`${({ by: 'Who entered it', event: 'Event', date: 'Date', result: 'Result', source: 'Source', title: 'Title', nation: 'Nation' })[k]} is required.`);
  needRival(x.title, x.nation, x.also);
  const date = String(x.date).trim();
  if (!RESULT_DATE.test(date)) throw new Error('Date must be YYYY, YYYY-MM or YYYY-MM-DD.');
  if (x.asOf && date > x.asOf) throw new Error('A result cannot be dated in the future.');
  return { kind: 'result', title: x.title, nation: x.nation, event: x.event.trim(), date, result: x.result.trim(), source: x.source.trim(),
    club: !!x.club, check: !!x.check, by: x.by.trim(), at: new Date().toISOString(), origin: 'operational' };
}
export function retireResult(x) {
  if (!x.key || !x.title) throw new Error('Pick the result to retire.');
  if (!x.why || !x.why.trim()) throw new Error('Say why it is retired (wrong, duplicate, superseded).');
  if (!x.by || !x.by.trim()) throw new Error('Who entered it is required.');
  return { kind: 'result-retire', title: x.title, nation: x.nation || '', key: x.key, why: x.why.trim(), by: x.by.trim(), at: new Date().toISOString(), origin: 'operational' };
}
// Everything on record for one nation in one title: its own results plus the podiums it stood on,
// with the staff's additions, corrections and retirements applied.
export function formOf(title, nation, staff = []) {
  const podium = EVENTS.filter((e) => e.title === title && [e.gold, e.silver, ...(e.bronze || [])].includes(nation))
    .map((e) => ({ title, nation, date: e.date, event: e.event, result: e.gold === nation ? 'Gold' : e.silver === nation ? 'Silver' : 'Bronze', source: e.source, check: !!e.check, podium: true }));
  const mine = staff.filter((s) => s.title === title && s.nation === nation && s.kind === 'result')
    .sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  const latest = new Map(); for (const s of mine) latest.set(formKey(s), { ...s, staff: true });   // newest correction wins
  const retired = new Set(staff.filter((s) => s.title === title && s.kind === 'result-retire').map((s) => s.key));
  const own = [...FORM.filter((f) => f.title === title && f.nation === nation && !latest.has(formKey(f))), ...latest.values()];
  // A nation's own line for the same event says more than the bare medal: keep the richer one.
  const kept = podium.filter((p) => !own.some((o) => o.event === p.event));
  return [...own, ...kept].filter((f) => !retired.has(formKey(f))).sort(byDate);
}
// One title: recent podiums, and which nations on the list (default: the next event's) have any public result on record.
export function fieldForm(title, staff = [], field = rivalsOf(title)) {
  const rows = field.map((nation) => ({ nation, form: formOf(title, nation, staff) }));
  return { title, events: EVENTS.filter((e) => e.title === title).sort(byDate), withResults: rows.filter((r) => r.form.length), without: rows.filter((r) => !r.form.length).map((r) => r.nation) };
}

export const TIERS = ['main threat', 'contender', 'watch', 'not assessed'];

export function rivalNote(x) {
  for (const k of ['title', 'nation', 'note', 'source', 'by']) if (!x[k] || !String(x[k]).trim()) throw new Error(`${k === 'by' ? 'Who wrote it' : k[0].toUpperCase() + k.slice(1)} is required.`);
  needRival(x.title, x.nation, x.also);
  if (!['observed', 'hypothesis'].includes(x.kind)) throw new Error('Kind must be observed or hypothesis.');
  return { title: x.title, nation: x.nation, note: x.note.trim(), source: x.source.trim(), kind: x.kind, by: x.by.trim(), date: x.date || localDay(), origin: 'operational' };
}

// One title's competitor board: the nations of one event (default: the next one), notes per nation, staff tier, coverage.
export function board(title, notes = [], tiers = {}, field = rivalsOf(title), event = '') {
  const all = [...KNOWN.filter((k) => k.title === title), ...notes.filter((n) => n.title === title && isNote(n))];
  const rows = field.map((nation) => {
    const ns = all.filter((n) => n.nation === nation).sort((a, b) => b.date.localeCompare(a.date));
    const t = tiers[`${title}|${nation}`];
    return { nation, notes: ns, tier: t?.tier || 'not assessed', tierBy: t?.by || null, tierWhy: t?.why || null, multi: titleCount(nation, event) };
  });
  const order = (r) => TIERS.indexOf(r.tier);
  rows.sort((a, b) => order(a) - order(b) || b.notes.length - a.notes.length || medalWeight(title, b.nation) - medalWeight(title, a.nation) || a.nation.localeCompare(b.nation));
  const covered = rows.filter((r) => r.notes.length).length;
  return { title, field: field.length, rows, covered, coverage: field.length ? covered / field.length : 0 };
}

// ---- V1.5: cross-title competitor analysis ----
// In how many of our titles a nation stands on a list: at one event, or at any event we know.
export const titleCount = (nation, event = '') => TITLE_ORDER.filter((t) => fieldsOf(t).some((e) => (!event || e.id === event) && e.nations.includes(nation))).length;
// Every nation Indonesia can meet, across titles, with what the staff hold on it. Counts only; nothing is scored.
export const TITLE_ORDER = follow(['Dota 2', 'MLBB', 'MLBB Women', 'PUBG Mobile', 'CS2', 'CS2 Women', 'eFootball']);
const lc = (s) => (s || '').toLowerCase();

export function nationProfile(nation, { rivals = [], tiers = {}, vods = [], partners = [], scrims = [], matches = [] } = {}) {
  // An opponent the staff added themselves counts in the title they added it to.
  const titles = TITLE_ORDER.filter((t) => everyRival(t).includes(nation) || rivals.some((r) => r.kind === 'field' && r.action === 'add' && r.title === t && r.nation === nation));
  const per = titles.map((title) => {
    const notes = [...KNOWN, ...rivals.filter(isNote)].filter((n) => n.title === title && n.nation === nation).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const t = tiers[`${title}|${nation}`];
    const v = vods.filter((x) => x.title === title && x.nation === nation);
    const standIns = partners.filter((p) => p.title === title && p.resembles === nation);
    const sc = scrims.filter((s) => s.title === title && s.mirrors === nation);
    const done = sc.filter((s) => s.status === 'done');
    const wm = matches.filter((m) => m.title === title && m.opponent === nation);
    return { title, tier: t?.tier || 'not assessed', tierBy: t?.by || null, tierWhy: t?.why || null, notes, vods: v, vodsReviewed: v.filter((x) => x.reviewed).length,
      standIns, scrimsDone: done.length, scrimsPlanned: sc.filter((s) => s.status === 'planned').length, lastScrim: done.map((s) => s.date).sort().at(-1) || null, wecMatches: wm,
      updated: [...notes.map((n) => n.date), ...v.map((x) => x.added), ...(t?.at ? [dayAt(t.at)] : [])].filter(Boolean).sort().at(-1) || null };
  });
  // Where we can meet them: { id, name, over, titles } per event, the next one first.
  const events = []; for (const t of titles) for (const e of fieldsOf(t).filter((x) => x.nations.includes(nation))) { const o = events.find((x) => x.id === e.id); if (o) o.titles.push(t); else events.push({ id: e.id, name: e.name, start: e.start, over: e.over, titles: [t] }); }
  events.sort((a, b) => a.over - b.over || (a.over ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
  return { nation, titles, per, events };
}

// The events with a list of nations, over all titles: { id, name, over, titles, nations }, the next one first.
export function rivalEvents(asOf = localDay()) {
  const out = [];
  for (const t of TITLE_ORDER) for (const e of fieldsOf(t, asOf)) { const o = out.find((x) => x.id === e.id); if (o) { o.titles.push(t); o.nations = [...new Set([...o.nations, ...e.nations])]; } else out.push({ id: e.id, name: e.name, start: e.start, over: e.over, from: e.from, titles: [t], nations: [...e.nations] }); }
  return out.sort((a, b) => a.over - b.over || (a.over ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
}
// The event the staff as a whole prepare for: the next one with two or more of our titles, else the next one.
export const mainEvent = (asOf = localDay()) => { const all = rivalEvents(asOf); return all.find((e) => !e.over && e.titles.length > 1) || all[0] || null; };

// event: only the nations (and titles) of that event; without it, every nation on any list.
export function crossTitle(data = {}, { includeEfootballUnscouted = false, event = '' } = {}) {
  const at = (t) => (event ? fieldsOf(t).filter((e) => e.id === event).flatMap((e) => e.nations) : everyRival(t));
  const nations = [...new Set(TITLE_ORDER.flatMap(at))];
  const rows = nations.map((n) => {
    const whole = nationProfile(n, data); const titles = whole.titles.filter((t) => at(t).includes(n));
    const p = { ...whole, titles, per: whole.per.filter((x) => titles.includes(x.title)) };
    const onlyEf = p.titles.length === 1 && p.titles[0] === 'eFootball';
    const touched = p.per.some((x) => x.notes.length || x.tier !== 'not assessed' || x.vods.length || x.wecMatches.length);
    return { ...p, onlyEf, touched,
      threats: p.per.filter((x) => x.tier === 'main threat').length,
      notes: p.per.reduce((a, x) => a + x.notes.length, 0), vods: p.per.reduce((a, x) => a + x.vods.length, 0),
      scrimsDone: p.per.reduce((a, x) => a + x.scrimsDone, 0), updated: p.per.map((x) => x.updated).filter(Boolean).sort().at(-1) || null };
  }).filter((r) => includeEfootballUnscouted || !r.onlyEf || r.touched);
  const rank = (r) => [-r.threats, -r.titles.length, -r.notes];
  rows.sort((a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return a.nation.localeCompare(b.nation); });
  return rows;
}

// Scouting coverage per title and the next nations to scout, for the next event with a list of nations. Order:
// unscouted before stale (newest note too old for the time left); within each, the staff's tier first (an unscouted main threat
// beats a three-title "watch"), then the nations with the most medals on record in this title, then multi-title nations.
// V1.64: a note ages with the calendar. Three weeks is old in the last six weeks before an event; half a year before
// it, that rule only made noise. A title with nothing ahead has nothing to scout: event = null.
export const STALE_DAYS = 21;
export const staleAfter = (daysToEvent) => (daysToEvent == null || daysToEvent > 120 ? 90 : daysToEvent > 45 ? 45 : STALE_DAYS);
export function coverage(data = {}, asOf = localDay()) {
  return TITLE_ORDER.map((title) => {
    const ahead = nextField(title, asOf); const limit = staleAfter(ahead?.days);
    if (!ahead) return { title, event: null, limit, field: 0, noted: 0, tiered: 0, vodRev: 0, stale: [], next: [] };
    const field = ahead.nations;
    const ps = field.map((n) => ({ nation: n, ...nationProfile(n, data).per.find((x) => x.title === title) }));
    const noted = ps.filter((x) => x.notes.length).length;
    const tiered = ps.filter((x) => x.tier !== 'not assessed').length;
    const vodRev = ps.filter((x) => x.vodsReviewed).length;
    const ageOf = (x) => (x.updated ? Math.round((Date.parse(asOf) - Date.parse(x.updated)) / 86400000) : Infinity);
    const stale = ps.filter((x) => x.notes.length && ageOf(x) > limit);
    const rank = (x) => (TIERS.indexOf(x.tier) === 3 ? 2.5 : TIERS.indexOf(x.tier)); // not assessed sits between watch and below
    const by = (a, b) => rank(a) - rank(b) || medalWeight(title, b.nation, asOf) - medalWeight(title, a.nation, asOf) || titleCount(b.nation) - titleCount(a.nation) || a.nation.localeCompare(b.nation);
    const next = [...ps.filter((x) => !x.notes.length).sort(by), ...stale.sort(by)].slice(0, 3).map((x) => x.nation);
    return { title, event: { id: ahead.id, name: ahead.name, days: ahead.days }, limit, field: field.length, noted, tiered, vodRev, stale: stale.map((x) => x.nation), next };
  });
}
