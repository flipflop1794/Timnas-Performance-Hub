// Timnas Performance Hub V1.8 — page shell. Analysis lives in src/core, src/dota, src/pubgm;
// evidence/demo boundaries in src/hub/pipeline.js; the coaching cycle in src/core/cycle.js.
import { DATA } from './data.gen.js';
import { parseHeroes, parsePlayerMatches, fromOpenDotaPlayerMatches } from '../dota/data.js';
import { importMatch, IMPORT_HELP } from '../dota/importer.js';
import { CM_ORDER, evaluateDraft, compareDrafts, suggest } from '../dota/draft.js';
import { scoutingReport } from '../dota/scout.js';
import { dotaAdapter } from '../dota/training.js';
import { runCoaches } from '../core/coaches.js';
import { KPIS, compareWindows } from '../core/measure.js';
import { SOURCES } from '../core/registry.js';
import { CONTEXT_LABEL, tagOrigin, assertOperational } from '../core/records.js';
import { DEFAULT_RULES, snapshot, changedSince, updateRule, provisional, mergeRules, rulesMaterial } from '../core/rules.js';
import { propose, review, logSession, decide, nextStep, trail, REVIEW, DECISIONS, EXECUTION, RESULT } from '../core/cycle.js';
import { parseCSV, scorer, validateMatches, cleanLog, cleanFights, alreadyLogged, MATCH_COLUMNS, FIGHT_COLUMNS } from '../pubgm/scoring.js';
import { standings, teamSummary } from '../pubgm/analytics.js';
import { simulate, DEFAULT_ASSUMPTIONS } from '../pubgm/simulator.js';
import { dotaTeamPipeline, dotaMatchPipeline, pubgmPipeline, todayList, PUBGM_MIN_MATCHES } from './pipeline.js';
import { mmss, round, pct } from '../core/stats.js';
import { STAFF, TITLES as WEC_TITLES, WELLBEING, owner, ownerNote, reviewersFor, queueFor } from '../core/staff.js';
import { playersOf, coachesOf, nameLabel, person } from '../core/people.js';
import { historyOf } from '../core/history.js';
import { arrive, focusBack, focusMark, keepPlaces, outline, sideways, tabTitle, toTitle, visited } from './moves.js';
// Website build: the signed-in account (src/web/main.ts). Absent in the Claude artifact build.
const HUB_USER = (typeof window !== 'undefined' && window.__HUB_USER__) || null;
const PLATFORM = (typeof window !== 'undefined' && window.__HUB_PLATFORM__) || null;
// V1.16: approvers are the Head Coach, admins and every assistant coach (enforced in the database). On the
// website the approver and reviewer are always the signed-in person; the artifact build keeps typed names.
const CAN_APPROVE = !HUB_USER || HUB_USER.roles.some((r) => ['admin', 'head_coach', 'assistant_coach'].includes(r));
// V1.19: an account with only the Leadership role reads everything and saves nothing (the database refuses).
// V1.32: a title coach (no admin, Head Coach, assistant or readiness role) gets a shorter Today page.
const TITLE_COACH = !!HUB_USER && HUB_USER.roles.includes('title_coach') && !HUB_USER.roles.some((r) => ['admin', 'head_coach', 'assistant_coach', 'readiness_owner'].includes(r));
// V1.34: an account with only the support role (team doctor, physio, physical coach, psychologist).
const SUPPORT_ONLY = !!HUB_USER && HUB_USER.roles.length > 0 && HUB_USER.roles.every((r) => r === 'support');
// V1.58: support staff who file but do not read everyone's reports get two tabs: Daily report and Weekly progress.
const SUPPORT_WRITER = !!HUB_USER && !!HUB_USER.canSupport && !HUB_USER.roles.some((r) => ['admin', 'head_coach', 'readiness_owner'].includes(r));
const LEADERSHIP_ONLY = !!HUB_USER && HUB_USER.roles.length > 0 && HUB_USER.roles.every((r) => r === 'leadership');
// V1.15: newer parts switch on only when the live database / server has them (all on in the artifact build).
const FEAT = { capture: true, draftRoom: true, donny: true, pelatnas: true, ai: true, aiPlan: true, coachAi: true, coachAiFn: true, practiceAi: true, brainAi: true, readAi: true, support: true, supportAi: true, recapAi: false, reviews: true, daily: true, ...(PLATFORM?.features || {}) };
// V1.27 pre-match brief, day scouting summary and Brainstorm: only when the deployed function has those actions.
const brainAiOn = () => S.mode !== 'demo' && FEAT.ai && FEAT.brainAi && !!PLATFORM?.ai;
// V1.27 feedback on an AI output: useful / not useful / wrong (+ one line). It is how the AI gets better over time.
function feedbackBar(feature, ref, title) {
  if (S.mode === 'demo') return '';
  const mine = feedbackFor(S.rivals, feature, ref).filter((r) => r.by === (meName() || S.me) && r.rating !== 'edited');
  const fid = sid(`${feature}-${ref}`);
  if (mine.length) return `<p class="note">Thanks: you marked this ${esc(mine.at(-1).rating)}${mine.at(-1).reason ? ` (${esc(mine.at(-1).reason)})` : ''}.</p>`;
  return `<div class="toolbar fb"><span class="note">Was this useful?</span>${FEEDBACK_RATINGS.map((r) => `<button class="btn small" type="button" data-fb="${esc(JSON.stringify({ feature, ref, title, rating: r }))}">${esc(r)}</button>`).join('')}
    <input type="text" id="fbR-${fid}" maxlength="200" placeholder="Why (one line; needed for wrong)" aria-label="Why"><span class="msg" id="fbM-${fid}" role="status"></span></div>`;
}
// V1.26 AI buttons for practice and meta: only when the deployed function has the new actions.
const practiceAiOn = () => S.mode !== 'demo' && FEAT.ai && FEAT.practiceAi && !!PLATFORM?.ai;
if (HUB_USER && !HUB_USER.staffKey) {
  const ROLE_LABEL = { admin: 'Admin', head_coach: 'Head Coach', assistant_coach: 'Assistant coach', readiness_owner: 'Readiness owner', title_coach: 'Title coach', analyst: 'Analyst', leadership: 'Leadership' };
  STAFF.push({ id: 'user', name: HUB_USER.name, role: HUB_USER.roles.map((r) => ROLE_LABEL[r] || r).join(', '), focus: HUB_USER.titles.length ? HUB_USER.titles : follow(WEC_TITLES.filter((t) => !isExtra(t.id)).map((t) => t.id)) });
}
// V1.64: a title given to this person opens for them, whatever the calendar says (src/core/titles.js).
if (HUB_USER) assignedTitles(HUB_USER.titles);
import { staffObservation, recommendationRecord } from '../core/records.js';
import { TIERS, board as rivalBoard, rivalNote, crossTitle, nationProfile, coverage, formOf, fieldForm, FORM_READ, formKey, rivalResult, retireResult, isNote, fieldsOf, nextField, rosterWatch, rivalEvents, mainEvent, medalWeight, WATCH_DAYS } from '../core/competitors.js';
import { planScrim, completeScrim, summary as scrimSummary, formatsOf, KINDS as SCRIM_KINDS } from '../core/scrims.js';
import { clockAt as startClock, isOff, defaultRunbook, tLabel, wecMatch, tick, gameNote, markApplied, REPORTED_SCHEDULE, onTracker, nextGame, isRival, LOBBY } from '../core/matchday.js';
import { VOD_TAGS, vod, reviewVod, LEVELS, partner as partnerRec, partnerStats, AREAS, GOAL_STATUS, goal as goalRec, updateGoal, plan as newPlan } from '../core/library.js';
import { weeklyBrief } from '../core/brief.js';
import { localDay, shiftDay, niceDay, niceRange, niceDates, dayAt, clockAt } from '../core/dates.js';
import { streak, coachBadges, newlyEarned } from '../core/streaks.js';
import { countdown, eventById, eventOn, nextEvent, matchEvents, FINISH, applySeason, assignedTitles, follow } from '../core/season.js';
import { EXTRA, EVERY_TITLE, extraBy, isExtra } from '../core/titles.js';
import { settle } from '../core/settled.js';
import { scrimReport, addNote as reportNote, byDay as reportDays, reportSummary, reportsCsv, reportsSheets, scrimLogCsv, resultText, reportWhatsApp, GAME_SPEC, PROGRESS, ROSTER_PLAYED, FIX_CHECK } from '../core/reports.js';
import { isScrimLog, TIME_SLOTS } from '../core/scrim_log.js';
import { seedRosters, effective, editPlayers, recordCheck, newRoster, checkStatus, fromWec, dotaPool, ACCOUNT_KIND, ROLE_HINT, rosterKey, CHECK_EVERY_DAYS } from '../core/rosters.js';
import { loadReadiness, READINESS_SLOT } from '../readiness/contract.js';
import { mockProvider, MOCK_TITLES } from '../readiness/mockProvider.js';
import { donnyProvider, httpSource, DONNY_REPO } from '../readiness/donnyProvider.js';
import { LOST, lazyPart } from './lazy.js';
import { readinessView } from '../readiness/view.js';
import { addTexts, translateDom, dateDom, tr as trId, plural, pluralDom } from './i18n.js';
import { NATIONS_ID } from '../core/nations.js';
import { icon, MONO } from './icons.js';
import { autoCard, cardPlan, approveCard, cardMarkdown, cardWhatsApp } from '../core/oppcard.js';
import { draftPlan, lineText, draftPlanText, dataDepth, LOW as LOW_SAMPLE } from '../core/draft_plan.js';
import { WORKSPACE_TITLES, fieldOf, fieldEdit, nationIn, starters, workspaceContext, shotMaterial } from '../core/workspace.js';
import { MLBB_RANK, META_SOURCES, HIGH_BAN, mlbbIdeas } from '../core/meta_live.js';
import { weaknessCounts } from '../core/weakness.js';
import { usedFocus } from '../core/recap.js';
import { usageSummary, PRICES_READ } from '../core/ai_cost.js';
import { checkin, session as loadSession, teamDay, ITEMS, ITEM_LABEL, THRESHOLDS, MIN_BASELINE_DAYS } from '../core/wellbeing.js';
import { captureUi, heroesFor, mmssInput, capDupInput, capEnter } from './capture_ui.js';
import { META_CATEGORIES, OD_MIN, OURS_MIN, metaEntry, confirmMeta, retireMeta, metaOf, currentPatch, extractedEntries, openDotaRows, ourFacts, metaFit, metaFitMaterial } from '../core/meta.js';
import { sessionBlocks, drillResults, planMaterial, cameBack, weeklyTrend, weeklyText, weeklyMaterial, MAX_BLOCKS, DRILL_MET, blocksMinutes } from '../core/practice.js';
import { matchdayUi } from './matchday_ui.js';
import { liveEntry, liveOf, liveSummary, opponentBrief, preMatchBrief, approveBrief, approvedBrief, briefShareText, liveSpec, POINT_MAX, prematchMaterial, materialIds, scoutDayMaterial, daySummaryRecord } from '../core/scouting.js';
import { BRAIN_MAX, planBrainMaterial, checkReply, sessionText } from '../core/brainstorm.js';
import { numbersIn, numbersOk, grounded, aiFeedback, aiEdit, feedbackFor, feedbackStats, FEEDBACK_RATINGS } from '../core/ai_feedback.js';
import { draftRecords } from './draft_records.js';
import { dropBroken, heroKey } from './hero_pic.js';
import { heroPool } from '../dota/proficiency.js';
import { pelatnasUi } from './pelatnas_ui.js';
import { squadUi } from './squad_ui.js';
import { dayStatusUi } from './day_status_ui.js';
import { offlineUi } from './offline_ui.js';
import { reviewUi } from './review_ui.js';
import { rosterUi } from './roster_ui.js';
import { newTeamUi } from './new_team_ui.js';
import { loadUi } from './load_ui.js';
import { momentsUi } from './moments_ui.js';
import { touched, ownForm, own, sameField, keyOf, drawnAs, place } from './touched.js';
import { cleanNames, mergeNames } from '../core/roster_check.js';
import { momentsOf, rowMoments, notesOf } from '../core/moments.js';
import { weekUi } from './week_ui.js';
import { summaryUi } from './summary_ui.js';
import { backupUi } from './backup_ui.js';
import { dailySessionsUi, dailyLink } from './daily_sessions_ui.js';
import { dailyText } from './daily_sessions_strings.js';
import { canAddDailyReport, canWriteSession, sessionFromReport } from '../core/daily_sessions.js';
import { gameOf, latestGames } from '../core/capture.js';
import { readGameOf, proposeMatch, confirmMatch, matchLine, FOOTBALL_LABEL, CS_LABEL } from '../core/match_read.js';
import { rowKind, cleanRows, rowsFields, tiesOf, tiesText, mapPool, placementPoints, snapMap, CS2_MAPS, PUBGM_POINTS, MOBA_SIDES, BR_MAPS, COMP_QUESTION } from '../core/comp_rows.js';
import { ownVideos } from '../core/video.js';
import { reportGamesUi } from './report_games.js';
import { gameBreakdown, breakdownText, BASE_MIN, FLAG_PCT, ownVod, addMark, vodThemes, THEME_AT, partnerPlan, STANDIN_DAYS, IDLE_DAYS, daySummary, dayText } from '../core/analyst.js';
import { tagsOf, WEAKNESS_TAGS } from '../core/weakness.js';
import { coachAiUi } from './coach_ai_ui.js';
import { supportUi } from './support_ui.js';
import { wearableUi } from './wearable_ui.js';
import { JOBS as SUPPORT_JOBS } from '../core/support.js';
import { standInRecord } from '../core/patterns.js';
import { weeks as trendWeeks, period as trendPeriod, PERIOD_WEEKS as TR_PERIODS, teamTrends, playerTrends, MIN_VALUES as TR_MIN } from '../core/trends.js';
import { practiceQuality, PARTS as PQ_PARTS, MIN_SESSIONS as PQ_MIN } from '../core/practice_quality.js';
import { statGoal } from '../core/patterns.js';

// ---------- state ----------
const SHIPPED = '2026-11-03';
// The default rule profiles as the hub uses them (the PUBG Mobile scoring rule carries its table).
const DEFAULT_RULES_HUB = DEFAULT_RULES.map((r) => (r.id === 'pubgm-scoring' ? { ...r, table: DATA.profiles.standard_10_6.placement, perElim: 1 } : r));
const S = {
  mode: 'live', // 'live' = operational data only; 'demo' = demo sandbox
  heroes: parseHeroes(DATA.heroesCsv),
  players: parsePlayerMatches(DATA.inaCsv),
  matches: Object.fromEntries(DATA.matches.map((m) => [m.id, { m, origin: 'operational', retrieved: SHIPPED, source: 'Shipped with V1 (OpenDota)' }])),
  opp: DATA.opp,
  asOf: Math.floor(Date.now() / 1000),
  rules: JSON.parse(JSON.stringify(DEFAULT_RULES_HUB)),
  pubgm: { team: null, logged: { matches: [], fights: [] }, sim: null },
  draft: { firstUs: true, steps: [], opp: 'MGL', saved: {} },
  cycle: [], db: null, dbState: 'connecting', mcp: undefined,
  me: HUB_USER ? (HUB_USER.staffKey || 'user') : (() => { try { return localStorage.getItem('hub-me') || 'aufa'; } catch { return 'aufa'; } })(),
  // Rosters: Dota 2 and PUBGM from wec.iesf.org (3 Nov); MLBB core and eFootball from the project decision log; MLBB Women (V1.39) from src/core/people.js; others to be entered.
  roster: { 'Dota 2': ['Whitemon', 'Fbz', 'Jhocam', 'jikroy', 'Mikoto'], 'PUBG Mobile': ['AKxSatarrrGOLD', 'AKxAmetzGOLD', 'AKxVinzGOLD', 'AKxZaoo7GOLD'],
    MLBB: ['Aran', 'Kevin', 'Drichel', 'Lyoni', 'Jull.'], 'MLBB Women': ['Cinnyyy', 'Chel', 'Fumi Eko', 'Vival', 'Vivian'], eFootball: ['ELGA'], CS2: playersOf('CS2').map((x) => x.nick), 'CS2 Women': playersOf('CS2 Women').map((x) => x.nick) },
  rivals: [], tiers: {}, scrims: [], reports: [],
  runbooks: {}, wecMatches: [], tourTitle: nextEvent(localDay())?.titles[0] || 'Dota 2', tourMatch: null, vods: [], partners: [], plans: {}, planTitle: 'Dota 2', planPlayer: null, lang: (() => { try { return localStorage.getItem('hub-lang') === 'en' ? 'en' : 'id'; } catch { return 'id'; } })(), /* V1.21: Bahasa Indonesia unless the viewer chose English */ rd: { title: 'All titles', date: localDay(), data: null, key: null }, rivalSeed: seedRosters(DATA.rivalRosters), rosterEdits: {}, oppCards: {}, crTitle: '', crNation: 'All', ocTitle: '', ocNation: '', compNation: '', compEvent: '', compAllEf: false, briefDate: localDay(),
  showAll: (() => { try { return localStorage.getItem('hub-showall') === '1'; } catch { return false; } })(),
  well: { checkins: [], loads: [] }, wellTitle: 'Dota 2', wellDate: localDay(),
  selMatch: 9057681759, selNation: 'MGL', selDay: null, freshPools: {}, importReport: null, lastFlag: null,
};
// V1.13 AI capture, debrief, patterns and trails (src/hub/capture_ui.js). Created on first use, once
// every helper below exists.
let CAP = null;
let RG = null; const rgUi = () => (RG ||= reportGamesUi({ S, esc, noted: (r, no) => rowMoments(r, no, S.rivals), moments: () => kmUi(), linkOf: (r, no) => (S.mode === 'demo' ? null : mdSoon(r.title)?.linkOf(r, no)), heroes: PLATFORM ? heroesFor('MLBB')?.names : [] }));   // the games of a saved report
// V1.65 a corrected game or report is the same on every page (src/core/settled.js).
const settled = () => Object.assign(S, settle({ reports: S.reports, games: S.games, scrims: S.scrims }));
const capUiReal = () => (CAP ||= captureUi({ S, settled, esc, tag, banner, setMsg, val, render, meName, sid, fillReport, moments: () => kmUi(), gameBlocks: (r, list) => rgUi().blocks(r, list), gameList: (t, ids) => mdSoon(t)?.gameList(t, ids), localToday: localDay, shiftDay, PLATFORM: PLATFORM && !FEAT.ai ? { ...PLATFORM, ai: null } : PLATFORM, reportNote,
  // V1.52: the recap reader fills the result rows too (the form is redrawn with the rows, then the totals follow).
  recapOn: () => FEAT.recapAi, applyRows: (fid, title, read) => { const was = rrCollect(fid, title); const raw = read.map((x, i) => ({ ...x, m: was[i]?.m || '' })); storeDraft(fid, { ...rpDraft(fid), rows: JSON.stringify(raw), at: new Date().toISOString() }); render(); rrApply(fid, title, raw); },
  staffObservation, recommendationRecord, propose, saveObj, owner, rulesFor: (title) => snapshot(S.rules, title === 'PUBG Mobile' ? ['pubgm-scoring'] : title === 'Dota 2' ? ['dota-patch'] : []) }));
// Scrim capture switched off (its tables are not in the database yet): the hub works as V1.12 did.
const CAP_OFF = { gamesSection: () => '', reportGames: () => '', debriefSection: () => '', beforeSave: () => null, afterSave: async () => {}, standInLine: () => '', waitingCount: () => 0, onChange: () => false, onClick: async () => false, subscribe: () => {},
  patternsPage: () => `<div class="panel">${banner('warn', '<div>Patterns switch on after the V1.13 database update (Staff → Users & access lists what is pending).</div>')}</div>` };
const capUi = () => (FEAT.capture ? capUiReal() : CAP_OFF);
// V1.38: MLBB and MLBB Women file games the Scrim Log way (needs game capture switched on; otherwise the typed score stays).
const logMode = (title) => isScrimLog(title) && FEAT.capture;
const titleOfFid = (fid) => Object.keys(GAME_SPEC).find((t) => sid(t) === fid) || '';
let SQ = null;
// V1.63 the season line, the squad board, the team header (src/hub/squad_ui.js).
const sqUi = () => (SQ ||= squadUi({ S, esc, tag, reviewLine: (titles) => (S.mode === 'demo' ? '' : rvUi().line(titles || WEC_TITLES.map((t) => t.id).filter(titleVisible))) }));
// V1.64 "this roster is right" under every squad (src/hub/roster_ui.js). Rosters are saved by the Head Coach, admins and Coach Donny.
let RC = null;
const rcUi = () => (RC ||= rosterUi({ S, esc, tag, setMsg, render, meName, today: () => localDay(), canWrite: (t) => S.mode !== 'demo' && (!HUB_USER || canWriteSession(HUB_USER, t)), canApply: () => !HUB_USER || HUB_USER.roles.some((r) => ['admin', 'head_coach', 'readiness_owner'].includes(r)) }));
// V1.64 what comes first for a team that has just opened (src/hub/new_team_ui.js).
let NT = null;
const ntUi = () => (NT ||= newTeamUi({ S, esc, tag, canWrite: (t) => S.mode !== 'demo' && (!HUB_USER || canWriteSession(HUB_USER, t)), canSetDates: () => canSetDates() && (FEAT.reviews || !HUB_USER), nationLabel: (n) => nationLabel(n), topRival: (t) => fieldOf(t, S.rivals).list.find((n) => medalWeight(t, n) > 0) || '' }));
// V1.64 minutes and effort of a session (src/hub/load_ui.js).
let LD = null;
const ldUi = () => (LD ||= loadUi({ S, esc, today: () => localDay(), trendSvg: (x) => trendSvg(x), fill: (fid, v) => fillReport(fid, v) }));
// V1.65 the taps for the key moments of a game (src/hub/moments_ui.js).
let KM = null;
const kmUi = () => (KM ||= momentsUi({ S, esc }));
// V1.65 today's match, and correcting a match, a result or a note between games (src/hub/matchday_ui.js).
let MT = null;
const mtUi = () => (MT ||= matchdayUi({ S, esc, tag, setMsg, render, meName, today: () => localDay(), save: (m) => saveMatch(m), runbook: (t) => runbookFor(t), nations: (t) => fieldOf(t, S.rivals).all, formats: formatsOf, nationName: (n) => nationLabel(n), canWrite: (t) => S.mode !== 'demo' && (!HUB_USER || canWriteSession(HUB_USER, t)) }));
// V1.64 this week per team, with a message ready for the team's group (src/hub/week_ui.js).
let WK = null;
const wkUi = () => (WK ||= weekUi({ S, esc, setMsg, focus: (t, lang) => mdSoon(t)?.focusLine(t, lang) || '', today: () => localDay(), titles: () => WEC_TITLES.map((t) => t.id).filter(titleVisible), reportTab: (t) => REPORT_TAB[t], teamTab: (t) => TEAM_TAB[t], base: PLATFORM ? `${location.origin}/` : '',
  state: () => ({ reports: S.reports, scrims: S.scrims, reviews: S.reviews || [], rosterChecks: S.rosterChecks || [], rosters: S.roster, matches: S.wecMatches, cards: S.oppCards, on: { reviews: FEAT.reviews } }) }));
// V1.64 the weekly summary for leadership, one printed page (src/hub/summary_ui.js). Who may publish: the database rule.
let WS = null;
const wsUi = () => (WS ||= summaryUi({ S, another: (x) => another(x), esc, tag, banner, setMsg, render, sid, meName, today: () => today(), titles: () => PQ_ORDER.filter(titleVisible),
  canWrite: () => S.mode === 'live' && FEAT.coachAi && (!HUB_USER || HUB_USER.isAdmin || HUB_USER.roles.includes('head_coach')), ai: () => (FEAT.ai && FEAT.coachAiFn ? PLATFORM?.ai : null),
  state: () => ({ titles: PQ_ORDER.filter(titleVisible), reports: S.reports, scrims: S.scrims, cycle: S.cycle, matches: S.wecMatches, cards: S.oppCards, reviews: S.reviews || [], rosterChecks: S.rosterChecks || [], rosters: S.roster, on: { reviews: FEAT.reviews } }),
  focus: async (t) => (await mdWait(t))?.focusLine(t, 'id') || '',
  details: LEADERSHIP_ONLY ? null : (asOf) => { S.briefDate = asOf; return `<details class="fold panel noprint"><summary>All counts of the week, for the staff</summary><div class="toolbar"><button class="btn small" type="button" id="brCopy">Copy text</button><button class="btn small" type="button" id="brDl">Download .md</button><span class="msg" id="brMsg"></span></div><div class="brief" data-no-tr>${mdHtml(briefText())}</div></details>`; } }));
// V1.64 is there a backup that works (src/hub/backup_ui.js): admins only, read once when the hub opens.
let BK = null;
const bkUi = () => (BK ||= backupUi({ S, esc, banner }));
const loadBackups = () => { if (FEAT.reviews && HUB_USER?.isAdmin && PLATFORM?.admin?.backups) PLATFORM.admin.backups().then((r) => { S.backups = r; }, () => { S.backups = null; }).then(() => render()); };
let RV = null;
// V1.64 the review of an event, one per team (src/hub/review_ui.js).
const rvUi = () => (RV ||= reviewUi({ S, another: (x) => another(x), esc, tag, banner, setMsg, render, meName, today: () => localDay(), titles: () => WEC_TITLES.map((t) => t.id).filter(titleVisible), canWrite: (t) => S.mode !== 'demo' && (!HUB_USER || canWriteSession(HUB_USER, t)), stored: () => !!FEAT.reviews }));
// V1.64 the season calendar (src/hub/season_ui.js): changed by the Head Coach and admins (the database rule), read by all.
let SN = null;
const snUi = () => { const p = SNP.now(); return p ? (SN ||= p.seasonUi({ S, esc, tag, banner, setMsg, render, meName, today: () => localDay(), canEdit: () => S.mode !== 'demo' && canSetDates(), stored: () => !!FEAT.reviews, when: (e) => sqUi().when(e), teamTab: (t) => TEAM_TAB[t],
  saveDoc: async (doc) => { if (S.db) await S.db.doc('config/season').set(doc); S.season = doc; applySeason(doc); } })) : null; };
let DR = null;
const drUi = () => { drRec(); const p = DRP.now(); return p ? (DR ||= p.draftRoomUi({ S, another: (x) => another(x), esc, tag, banner, setMsg, val, render, meName, sid, focus: () => focusOn(), HUB_USER, CAN_APPROVE, pictures: !!PLATFORM })) : null; };
let DB = null;
const drRec = () => (DB ||= draftRecords(S, () => render()));
let PL = null;
let CP = null;
// V1.20 coach AI (src/hub/coach_ai_ui.js): weekly leadership summary, preparation packs, weaknesses, PUBGM screenshots.
let CO = null;
let SU = null;
let WR = null;
// V1.64 Coach Donny's system loads when it is opened; until then a page says that it is loading.
const DN = lazyPart(() => import('../readiness/donny/part.ts'), () => render());
// V1.65 the Draft Room and the season calendar too: a few people, now and then.
const DRP = lazyPart(() => import('./draftroom_ui.js'), () => render());
const CPP = lazyPart(() => import('./camp_plan_ui.js'), () => render());
// The Indonesian for the rules' advice comes with the pages that show it.
const ADVICE_ID = lazyPart(() => import('./i18n_advice.js').then((m) => { addTexts(m.ADVICE, m.adviceRules); return m; }), () => render());
// The Indonesian for public results and events too; until it is there the page shows the source's own words.
const RID = lazyPart(() => import('../core/results_id.js'), () => render());
const inId = (f) => (text, lang) => (lang === 'id' && text ? RID.now()?.[f](text, lang) ?? text : text);
const publicEvent = inId('publicEvent'); const publicResult = inId('publicResult'); const publicSource = inId('publicSource');
const XL = lazyPart(() => import('../core/xlsx.js'));
const SNP = lazyPart(() => import('./season_ui.js'), () => render());
// V1.65 the guide too: long texts, opened now and then.
const GD = lazyPart(() => import('./guide.js'), () => render());
// V1.65 the game models: their page, their numbers and their drills (src/hub/model_ui.js).
const MD = lazyPart(() => import('./model_ui.js'), () => render());
// V1.65 the roadmap: the texts of the twenty checks, read by a few people now and then.
const RP = lazyPart(() => import('./roadmap_ui.js'), () => render());
let MU = null;
const mdUi = () => { const p = MD.now(); return p ? (MU ||= p.modelUi({ S, another: (x) => another(x), esc, tag, setMsg, render, meName: () => meName(), today: () => localDay(), moments: () => kmUi(), data: (t) => modelData(t),
  canWrite: (t) => S.mode !== 'demo' && !LEADERSHIP_ONLY && (!HUB_USER || canWriteSession(HUB_USER, t)), reportTab: (t) => REPORT_TAB[t], modelTab: (t) => MODEL_TAB(t), saveNote: (r) => saveMeta(r), saveVod: (v) => saveVod(v), pictures: PLATFORM ? () => (heroesFor('MLBB')?.names || []).map(heroKey) : null, addDrill: (t, b) => addDrill(t, b), heroes: (t) => heroesFor(t)?.names || [], enemyTab: (t) => `${TEAM_TAB[t]}-enemy`, event: (t) => nextEvent(localDay(), [t]),
  field: (t) => ({ groups: fieldOf(t, S.rivals).groups, partners: S.partners.filter((x) => x.title === t).map((x) => x.name) }) })) : null; };
const modelPart = (draw) => { const ui = mdUi(); return ui ? draw(ui) : `<div class="panel">${lazyNote(MD)}</div>`; };
const hasModel = (t) => momentsOf(t).length > 0;
// V1.65 one page per athlete (src/hub/athlete_ui.js) and who can train today (src/hub/day_status_ui.js).
const AT = lazyPart(() => import('./athlete_ui.js'), () => render());
let AU = null; let DS = null;
const dsUi = () => (DS ||= dayStatusUi({ S, esc, tag, setMsg, render, meName: () => meName(), today: () => localDay(), on: () => FEAT.daily && S.mode !== 'demo', canRead: (t) => !LEADERSHIP_ONLY && (titleVisible(t) || SUPPORT_WRITER), canWrite: (t) => !HUB_USER || SUPPORT_WRITER || HUB_USER.roles.includes('readiness_owner') || canWriteSession(HUB_USER, t) }));
const atUi = () => { const p = AT.now(); return p ? (AU ||= p.athleteUi({ S, esc, tag, meName: () => meName(), today: () => localDay(), dayAt, titles: () => PQ_ORDER.filter(titleVisible), teamTab: (t) => TEAM_TAB[t], canWrite: (t) => !LEADERSHIP_ONLY && (!HUB_USER || canWriteSession(HUB_USER, t)),
  goals: (t, x) => S.plans[planKey(t, x)]?.goals || [], dayStatus: (t) => dsUi().readable(t), readiness: () => S.wellAccess === 'ok' && !!HUB_USER, pictures: PLATFORM ? () => (heroesFor('MLBB')?.names || []).map(heroKey) : null, camp: (t, x) => plUi().playerLine(t, x),
  publicPool: (t, x) => { const pl = t === 'Dota 2' && Object.values(S.players).find((y) => y.name === x || y.account === x); return pl?.games?.length ? { games: pl.games.length, won: pl.games.filter((g) => g.win).length, heroes: heroPool(pl, S.heroes).pool.slice().sort((a, b) => b.games - a.games) } : null; } })) : null; };
// V1.65 a match day without internet (src/hub/offline_ui.js): the line above every page, and a part of the match-day page.
let NU = null;
const nUi = () => (NU ||= offlineUi({ S, esc, render, PLATFORM, notes: () => liveQueue().length, today: () => localDay(), say: (x) => msgText('net', x), warm: () => [MD, AT, GD, DRP, SNP, CPP, RID, ADVICE_ID, XL].forEach((p) => p.warm()) }));
// What the models say on other pages. The first view of a page does not wait for their part: it is fetched a moment later
// and the page is drawn again. Records only, so the demo sandbox shows nothing.
let MD_SOON = null;
const mdSoon = (t) => { if (!hasModel(t) || S.mode === 'demo') return null; if (MD.ready()) return mdUi(); MD_SOON ||= setTimeout(() => MD.now(), 1200); return null; };
const mdLine = (t) => mdSoon(t)?.dayLine(t) || '';
// A video of the library (src/core/video.js); on the page at once, without waiting for the database to send it back.
async function saveVod(v) { if (S.db) await S.db.collection('vods').doc(v.id).set(v); S.vods = [...S.vods.filter((x) => x.id !== v.id), v]; }
const mdFacts = (t, nation, lang) => (nation ? mdSoon(t)?.facts(t, nation, lang) || null : null);   // { n, last, lines } or null
const mdWait = async (t) => (hasModel(t) && S.mode !== 'demo' ? MD.wait().then(() => mdUi(), () => null) : null);   // for the material of the AI
const lazyNote = (part = DN) => (part.failed() ? banner('block', `<div>${esc(LOST)} <button type="button" class="btn small" data-reload>Reload the page</button></div>`) : '<p class="note" role="status">Loading…</p>');
// V1.62 Coach Donny's athlete panel (his screen, src/readiness/donny/wearables.tsx): made once, moved into the page.
let WP = null;
const wrUi = () => (WR ||= wearableUi({ S, esc, tag, setMsg, render, PLATFORM, today: () => localDay(), panelMount: () => (WP ||= DN.now()?.mountWearPanel() || null), panelWait: () => lazyNote() }));
const supUi = () => (SU ||= supportUi({ S, esc, tag, banner, setMsg, val, render, PLATFORM, HUB_USER, FEAT, wearPanel: () => wrUi().donnyPanel(), checkins: () => S.checkins, today: () => localDay(), meName: () => meName(), titles: () => WEC_TITLES.map((t) => t.id) }));
const coUi = () => (CO ||= coachAiUi({ modelReady: (t) => mdWait(t), S, esc, tag, banner, setMsg, val, render, sid, PLATFORM, HUB_USER, CAN_APPROVE, today: () => today(),
  titles: () => PQ_ORDER, titleVisible: (t) => titleVisible(t), cardFor: (t, n) => prepCardFor(t, n), meName: () => meName(), prepImage: (f) => capUiReal().prepImage(f),
  saveScrims: (xs) => saveScrimList(xs), propose: (t, label, w) => proposeWeakness(t, label, w), onSaved: (rows) => savePubgmRows(rows),
  aiOn: () => FEAT.ai && FEAT.coachAi && FEAT.coachAiFn && !!PLATFORM?.ai, afterOn: () => FEAT.recapAi }));
// Focus mode (website only, per device): hide screens that are not used yet, so coaches see what matters first.
// Nothing is deleted; "Show all tools" brings everything back.
// V1.41: also the screens with no entries on the live site after the camp's first week (draft rooms, camp
// attendance and availability). A tab bar with hidden screens ends in "More · n", which shows them all.
const FOCUS_HIDE = new Set(['board', 'staff-measure', 'tour-series', 'dota-post', 'dota-draft', 'dota-review', 'pubgm-sim', 'mlbb-draft', 't-mlbbw-draft',
  'pel-day', 'pel-avail', ...(FEAT.donny ? ['well-day', 'well-log'] : [])]);
// V1.46 screens taken off the website's menus (never used; the data and the links stay): "Is it working?", the PUBG
// Mobile strategy sim, and the Juara Umum board for everyone but leadership, the Head Coach and admins.
const REMOVED = new Set(HUB_USER ? ['staff-measure', 'pubgm-sim', ...(HUB_USER.isAdmin || HUB_USER.roles.some((r) => ['leadership', 'head_coach'].includes(r)) ? [] : ['board'])] : []);
// V1.46 short coach menu: a title coach of a pilot title sees Today, their game and Opponents; "More" shows the rest.
// V1.47: the short menu is the category workspace (src/core/workspace.js WORKSPACE_TITLES).
const COACH_MENU = TITLE_COACH && HUB_USER.titles.length === 1 && WORKSPACE_TITLES.includes(HUB_USER.titles[0]);
const focusHidden = (id, view) => focusOn() && FOCUS_HIDE.has(id) && id !== view;
const focusOn = () => !!HUB_USER && !S.showAll;   // the website (coaches); the offline file shows everything
// V1.32 less noise: Weaknesses and Patterns open from the Analysis tab (sub-links on the page); per-title
// Competitors notes live under Competitors → Notes per title. Their links keep working.
const SUB_OF = {};
for (const team of ['dota', 'pubgm', 'mlbb', 't-mlbbw', 't-efootball', 't-cs2', 't-cs2w']) { SUB_OF[`${team}-weak`] = `${team}-trends`; SUB_OF[`${team}-patterns`] = `${team}-trends`; SUB_OF[`${team}-brain`] = `${team}-trends`; SUB_OF[`${team}-enemy`] = `${team}-model`; }
const BAR_HIDE = new Set(['mlbb-rivals', 't-mlbbw-rivals', 't-efootball-rivals', 't-cs2-rivals', 't-cs2w-rivals', 'pubgm-rivals', 'dota-scout']);
const tabShown = (id, view) => (SUPPORT_ONLY && ['readiness', 'players', 'well-day', 'well-log'].includes(id) ? false : SUB_OF[id] ? false : BAR_HIDE.has(id) || REMOVED.has(id) ? id === view : !focusHidden(id, view));
const canSetDates = () => !HUB_USER || HUB_USER.isAdmin || HUB_USER.roles.includes('head_coach');
const plUi = () => (PL ||= pelatnasUi({ S, esc, tag, banner, setMsg, val, render, meName, sid, localDay, shiftDay, titleVisible: (t) => titleVisible(t), canSetDates }));
// V1.35 camp plan: each title's staff edit their own plan (the database enforces the same rule).
const cpUi = () => { const p = CPP.now(); return p ? (CP ||= p.campPlanUi({ S, esc, tag, banner, setMsg, val, render, meName, sid, localDay, titleVisible: (t) => titleVisible(t), canEdit: (t) => !HUB_USER || canWriteSession(HUB_USER, t), loadsVisible: () => S.wellAccess === 'ok' })) : null; };
const heroByName = () => Object.fromEntries(Object.values(S.heroes).map((h) => [h.name.toLowerCase(), h.id]));
const accounts = () => Object.values(S.players).map((p) => p.account);
const WEC_DOTA = ['Greece', 'South Africa', 'Egypt', 'Venezuela', 'Argentina', 'Kazakhstan', 'Mongolia', 'Iran', 'Belarus', 'North Macedonia', 'New Zealand'];

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const hname = (id) => S.heroes[id]?.name || `#${id}`;
// A name that starts with a small letter (eFootball) keeps it.
const tag = (cls, text) => `<span class="tag ${cls}${/^[a-z][A-Z]/.test(text) ? ' asis' : ''}">${esc(text)}</span>`;
const ctxTag = (c) => (c ? tag(`x-${c}`, CONTEXT_LABEL[c] || c) : '');
const banner = (kind, html) => `<div class="banner ${kind}">${html}</div>`;
const monogram = (name) => String(name || '').split(/[\s.@]+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const lockedPage = (title, html) => `<div class="panel"><div class="lead">${title}</div>${banner('info', html)}</div>`;
const rule = (id) => S.rules.find((r) => r.id === id);
const today = () => localDay();

function scoringNow() {
  const r = rule('pubgm-scoring');
  return { sc: scorer({ label: r.version, status: r.status, placement: r.table, per_elim: r.perElim }), id: r.version, status: r.status };
}

function findingList(F, { limit = 99 } = {}) {
  if (!F.length) return '<p class="empty">No findings for this data.</p>';
  const all = F.length > 1 && F[0].context && F.every((f) => f.context === F[0].context) ? F[0].context : '';   // the same label on every line is said once
  return `${all ? `<p class="note"><span>All findings:</span> ${ctxTag(all)}</p>` : ''}<ul class="findings">${F.slice(0, limit).map((f) => `<li><span class="sev ${f.severity < 0 ? 'neg' : f.severity > 0 ? 'pos' : ''}" aria-hidden="true"></span><div>
    <div class="t">${f.at != null ? `<span class="ts">${mmss(f.at)}</span> ` : ''}${esc(f.title)}</div>
    <div class="meta">${tag(`k-${f.kind}`, f.kind)}${tag(`c-${f.confidence}`, f.confidence)}${all ? '' : ctxTag(f.context)}${f.n != null ? `<span class="note">n = ${f.n}</span>` : ''}</div>
    ${f.detail ? `<div class="d">${esc(f.detail)}</div>` : ''}</div></li>`).join('')}</ul>`;
}
function evidenceBox(ev) {
  if (!ev.length) return '';
  const e = ev[0];
  return `<dl class="kv small"><dt>Source</dt><dd>${esc(e.source)} · retrieved ${esc(e.retrieved)}</dd><dt>Roster context</dt><dd>${ctxTag(e.context)}</dd>
    <dt>Window</dt><dd>${esc(e.window || '—')}${e.patch ? ` · ${esc(e.patch)}` : ''}</dd><dt>Completeness</dt><dd>${esc(e.completeness)}</dd>
    ${e.limitations.length ? `<dt>Limits</dt><dd>${e.limitations.map(esc).join('<br>')}</dd>` : ''}</dl>`;
}
function recList(R, title, { limit = 99 } = {}) {
  if (S.mode === 'demo') return '<p class="empty">Demo sandbox: recommendations are not generated from demo data.</p>';
  if (!R.length) return '<p class="empty">No recommendation triggered by this evidence.</p>';
  const inCycle = new Set(S.cycle.filter((o) => o.title === title && !['retired', 'rejected'].includes(o.status)).map((o) => o.rec.problem));
  return `<div class="recs">${R.slice(0, limit).map((r, i) => `<div class="rec"><div class="p">${esc(r.problem)} ${tag(`c-${r.confidence}`, r.confidence)} ${r.contexts.map(ctxTag).join('')}</div><dl>
    <dt>Evidence</dt><dd>${r.evidence.map((e) => `${e.at != null ? `<span class="ts">${mmss(e.at)}</span> ` : ''}${esc(e.title)} <span class="note">(${esc(e.kind)}, n=${e.n ?? '—'})</span>`).join('<br>')}</dd>
    <dt>Why</dt><dd>${esc(r.explanation)}</dd><dt>Drill</dt><dd>${esc(r.drill)}</dd><dt>Success</dt><dd>${esc(r.success)}</dd>
    <dt>Uncertainty</dt><dd>${r.uncertainty.length ? r.uncertainty.map(esc).join('<br>') : 'None recorded'}</dd></dl>
    <div class="toolbar">${inCycle.has(r.problem) ? tag('c-Medium', 'In the coaching cycle') : r.sufficient
      ? `<button class="btn" type="button" data-propose="${i}" data-title="${esc(title)}">Send to coach review</button>`
      : `<span class="note">Not enough evidence to propose as a practice objective.</span>`}</div></div>`).join('')}</div>`;
}
function coachPanel(o) {
  if (!o) return '';
  const li = (arr, f) => (arr.length ? arr.map(f).join('') : '<li>—</li>');
  return `<p class="note">${esc(o.verdict.independence)}</p><div class="coaches">
    <section class="coach A"><header><span class="letter">A</span><h3>Strategic rules</h3></header><p class="note">${esc(o.a.focus)}</p>
      <ul>${li(o.a.points, (p) => `<li>${p.stance === 'fix' ? '<b>Fix</b>' : '<b>Build on</b>'} · ${esc(p.text)}</li>`)}</ul></section>
    <section class="coach B"><header><span class="letter">B</span><h3>Execution rules</h3></header><p class="note">${esc(o.b.focus)}</p>
      <ul>${li(o.b.points, (p) => `<li>${p.at != null ? `<span class="ts">${mmss(p.at)}</span> ` : ''}${esc(p.text.replace(/^\d+:\d\d — /, ''))}</li>`)}</ul></section>
    <section class="coach C"><header><span class="letter">C</span><h3>Challenge rules</h3></header><p class="note">${esc(o.c.focus)}</p>
      <ul>${li(o.c.challenges, (c) => `<li><b>${c.verdict === 'downgrade' ? 'Downgrade' : 'Caution'}</b> · ${esc(c.text)}</li>`)}
      ${o.c.exploits.map((e) => `<li><b>Exploit</b> · ${esc(e.text)}</li>`).join('')}</ul></section></div>
  <div class="verdict"><div class="h3">Where the rule sets disagree, and what is missing</div>
    ${o.verdict.disputed.length ? `<p><b>Disputed:</b> ${o.verdict.disputed.map((d) => `${esc(d.rec.problem)} — ${esc(d.why)}`).join(' · ')}</p>` : '<p class="note">No proposal was downgraded by the challenge rules.</p>'}
    ${o.verdict.disagreements.length ? `<p class="note"><b>Challenges raised:</b> ${o.verdict.disagreements.length}</p>` : ''}
    <ul class="plain note">${o.verdict.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
    <p class="note"><b>${esc(o.verdict.humanReview)}</b></p></div>`;
}
const CLUB_BANNER = '<details class="howto"><summary>Club data (OpenDota, patch 7.41), not national-team performance</summary><p class="note"><b>Real data, club context.</b> OpenDota tournament lobbies since patch 7.41 — the players\' club games, not the national five together. Nothing here describes national-team performance.</p></details>';
const DEMO_BANNER = banner('synth', '<div><b>DEMO SANDBOX — synthetic data.</b> Shown only to demonstrate the software. It never feeds Today, objectives, the coaching cycle, measurement or exports.</div>');
function rulesFlag(view) {
  const p = provisional(S.rules, view);
  if (!p.length) return '';
  return banner('warn', `<div><b>Provisional rules affect this view:</b> ${p.map((r) => `${esc(r.label)} — ${esc(r.version)} (${esc(r.status)})`).join('; ')}. <a href="#staff-rules">Rules &amp; decisions</a></div>`);
}

// ---------- capabilities / persistence ----------
async function saveObj(o) {
  assertOperational([o], 'coaching cycle');
  const i = S.cycle.findIndex((x) => x.id === o.id);
  if (i >= 0) S.cycle[i] = o; else S.cycle.push(o);
  if (S.db) await S.db.collection('cycle').doc(o.id).set(o);
}
async function saveRules() { if (S.db) await S.db.collection('config').doc('rules').set({ rules: S.rules }); }
async function initCaps() {
  try {
    const raw = await window.claude?.use?.('db'); const db = raw && watched(raw);
    if (!db) { S.dbState = 'off'; render(); return; }
    S.db = db; S.dbState = 'live'; nUi().subscribe(db);
    const t = setTimeout(() => { S.dbState = 'slow'; render(); }, 10000);
    const fail = () => { S.dbState = 'off'; render(); };
    // V1.16: a failed load shows a notice instead of looking like "no records yet" (cleared by the next good load).
    const on = (ref, label, next) => ref.onSnapshot((x) => { if (S.loadErr?.[label]) delete S.loadErr[label]; next(x); },
      (e) => { if (e?.code === 'permission_denied') return; S.loadErr = { ...(S.loadErr || {}), [label]: true }; render(); });
    db.collection('dota_matches').onSnapshot((snap) => {
      clearTimeout(t);
      for (const d of snap.docs) { const x = d.data(); if (x?.m && Number.isFinite(x.m.start) && x.origin === 'operational') S.matches[x.m.id] = { m: x.m, origin: 'operational', retrieved: x.retrieved || dayAt(x.at), source: x.source || 'Shared store' }; }
      render();
    }, fail);
    db.collection('pubgm_logs').onSnapshot((snap) => {
      const m = [], f = [];
      for (const d of snap.docs) { const x = d.data(); if (!x || x.origin !== 'operational') continue; (x.kind === 'fights' ? f : m).push(...tagOrigin(x.rows || [], 'operational')); }
      S.pubgm.logged = { matches: cleanLog(m), fights: cleanFights(f) }; render();
    }, fail);
    db.collection('cycle').onSnapshot((snap) => { S.cycle = snap.docs.map((d) => d.data()).filter((o) => o?.origin === 'operational'); render(); }, fail);
    on(db.collection('rivals'), 'Scouting notes', (snap) => { S.rivals = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); render(); if (liveQueue().length) syncLive(); });   // V1.25: send live entries left on this phone
    on(db.collection('rival_tiers'), 'Threat tiers', (snap) => { S.tiers = Object.fromEntries(snap.docs.map((d) => { const x = d.data(); return [`${x.title}|${x.nation}`, x]; })); render(); });
    db.collection('scrims').onSnapshot((snap) => {
      S.scrims = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational');
      settled(); S.scrimLoad = 'ready'; S.scrimRefreshFailed = false; render();
    }, () => {
      if (S.scrimLoad === 'ready') S.scrimRefreshFailed = true;
      else S.scrimLoad = 'error';
      render();
    });
    db.collection('scrim_reports').onSnapshot((snap) => { S.reports = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); settled(); S.reportLoad = 'ready'; render(); }, () => { S.reportLoad = 'error'; render(); });
    if (FEAT.capture) try { capUi().subscribe(db); } catch { /* older store without the V1.13 collections */ }
    if (FEAT.draftRoom) try { drRec().subscribe(db); } catch { /* older store without the V1.14 collections */ }
    if (FEAT.pelatnas) try { plUi().subscribe(db); } catch { /* older store without the V1.16 collections */ }
    if (FEAT.pelatnas) try { db.collection('camp_plans').onSnapshot((snap) => { S.camp_plans = snap.docs.map((x) => x.data()).filter((x) => x?.origin === 'operational'); render(); }, () => {}); } catch { /* older store without the V1.35 camp plans */ }
    if (FEAT.coachAi) try { coUi().subscribe(db); } catch { /* older store without the V1.20 collections */ }
    try { supUi().subscribe(db); } catch { /* support tables not in the database yet */ }
    if (FEAT.reviews) try { rvUi().subscribe(db); rcUi().subscribe(db); } catch { /* older store without the V1.64 reviews */ }
    if (FEAT.daily && !LEADERSHIP_ONLY) try { dsUi().subscribe(db); } catch { /* older store without the V1.65 morning check */ }
    loadBackups();
    on(db.collection('wec_matches'), 'WEC matches', (snap) => { S.wecMatches = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational' && !isOff(x)); render(); });
    on(db.doc('config/season'), 'Season calendar', (d) => { S.season = d.data() || null; applySeason(S.season); render(); });
    on(db.doc('config/runbooks'), 'Runbooks', (d) => { const x = d.data(); if (x?.runbooks) S.runbooks = x.runbooks; render(); });
    on(db.collection('vods'), 'VOD library', (snap) => { S.vods = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((x) => x?.origin === 'operational'); render(); });
    on(db.collection('partners'), 'Sparring partners', (snap) => { S.partners = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((x) => x?.origin === 'operational'); render(); });
    on(db.collection('player_plans'), 'Player plans', (snap) => { S.plans = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]).filter(([, x]) => x?.origin === 'operational')); render(); });
    on(db.collection('rival_rosters'), 'Rival rosters', (snap) => { S.rosterEdits = Object.fromEntries(snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational' && x.key).map((x) => [x.key, x])); render(); });
    on(db.collection('opp_cards'), 'Opponent cards', (snap) => { S.oppCards = Object.fromEntries(snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational' && x.key).map((x) => [x.key, x])); render(); });
    on(db.doc('config/roster'), 'Rosters', (d) => { const x = d.data(); if (x?.roster) S.roster = { ...S.roster, ...x.roster }; render(); });
    // Wellbeing collections are readable and writable by editors only (declared in the page's db rules).
    db.collection('wellbeing_checkins').onSnapshot((snap) => { S.well.checkins = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); S.wellAccess = 'ok'; render(); }, () => { S.wellAccess = 'denied'; render(); });
    on(db.collection('wellbeing_load'), 'Training load', (snap) => { S.well.loads = snap.docs.map((d) => d.data()).filter((x) => x?.origin === 'operational'); render(); });
    on(db.doc('config/rules'), 'Rules', (d) => { const x = d.data(); if (x?.rules) S.rules = mergeRules(x.rules, DEFAULT_RULES_HUB); render(); });
    on(db.collection('dota_pools'), 'Dota hero pools', (snap) => {
      for (const d of snap.docs) { const x = d.data(); if (x?.games && S.players[d.id]) { S.players[d.id].games = x.games; S.freshPools[d.id] = x.at; } }
      render();
    });
  } catch { S.dbState = 'off'; render(); }
}
async function browserFetchText(url) {
  if (HUB_USER) { const r = await fetch(url); if (!r.ok) throw new Error(`OpenDota answered ${r.status}. Try again later or use the file / paste route.`); return r.text(); }
  if (S.mcp === undefined) S.mcp = (await window.claude?.use?.('mcp')) || null;
  if (!S.mcp) throw new Error('Fetching needs the Claude desktop app. Use the file or paste route below — it works everywhere.');
  await S.mcp.callTool('host:claude_browser', 'navigate', { url });
  const r = await S.mcp.callTool('host:claude_browser', 'get_page_text', { max_chars: 4000000 });
  const text = typeof r.payload === 'string' ? r.payload : (r.content || []).find((c) => c.type === 'text')?.text || JSON.stringify(r.payload ?? '');
  const a = Math.min(...['{', '['].map((c) => { const i = text.indexOf(c); return i < 0 ? Infinity : i; }));
  const b = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  return a === Infinity || b < a ? text : text.slice(a, b + 1);
}

// ---------- data contexts ----------
function pubgmData() {
  const demo = S.mode === 'demo';
  const rows = demo ? tagOrigin(parseCSV(DATA.pubgmMatchesCsv), 'demo') : S.pubgm.logged.matches;
  const fights = demo ? tagOrigin(parseCSV(DATA.pubgmFightsCsv), 'demo') : S.pubgm.logged.fights;
  const teams = [...new Set(rows.map((r) => r.team))];
  let team = S.pubgm.team;
  if (!teams.includes(team)) team = demo ? 'INA (demo)' : teams.find((t) => /^INA|indonesia/i.test(t)) || teams[0] || null;
  const { sc, id, status } = scoringNow();
  return { rows, fights, teams, team, sc, scoringId: id, scoringStatus: status, origin: demo ? 'demo' : 'operational' };
}
const pubgmRun = (d, filter = () => true) => {
  const rows = d.rows.filter(filter); const ids = new Set(rows.map((r) => r.match_id));
  return pubgmPipeline({ rows, fights: d.fights.filter((f) => ids.has(f.match_id)), team: d.team, sc: d.sc, origin: d.origin, scoringId: d.scoringId });
};
const dotaTeam = () => dotaTeamPipeline(S.players, S.heroes, S.asOf, Object.keys(S.freshPools).length ? `refreshed ${Object.values(S.freshPools)[0].slice(0, 10)}` : SHIPPED);

// ---------- routing ----------
// Every title outside the two engine-backed ones (Dota 2, PUBG Mobile) gets the same four tabs.
const GAME_HUBS = [
  { id: 'mlbb', label: 'MLBB', title: 'MLBB', team: 'mlbb', draftRoom: true },
  { id: 'mlbbw', label: 'MLBB Women', title: 'MLBB Women', team: 't-mlbbw', draftRoom: true },
  { id: 'efootball', label: 'eFootball', title: 'eFootball', team: 't-efootball' },
  { id: 'cs2', label: 'CS2', title: 'CS2', team: 't-cs2' },
  { id: 'cs2w', label: 'CS2 Women', title: 'CS2 Women', team: 't-cs2w' },
  // V1.64: the SEA Games titles. Their pages exist from the start; the menu shows a team once it is open (follow, below).
  ...EXTRA.map((t) => ({ id: t.view, label: t.id, title: t.id, team: t.view, extra: true })),
];
const hubTabs = (h) => [[h.team, 'Team'], [`${h.team}-scrims`, 'Scrims & practice'], [`${h.team}-reports`, 'Scrim reports'], ...(hasModel(h.title) ? [[`${h.team}-model`, 'AI model'], [`${h.team}-enemy`, 'Opponents']] : []), [`${h.team}-trends`, 'Analysis'], ...(FEAT.coachAi && tagsOf(h.title).length ? [[`${h.team}-weak`, 'Weaknesses']] : []), ...(gameOf(h.title) && FEAT.capture ? [[`${h.team}-patterns`, 'Patterns']] : []), [`${h.team}-rivals`, 'Competitors'], [`${h.team}-meta`, 'Meta'], ...(FEAT.brainAi ? [[`${h.team}-brain`, 'Brainstorm']] : []), ...(h.draftRoom && FEAT.draftRoom ? [[`${h.team}-draft`, 'Draft Room']] : [])];
const hubNav = (h) => ({ id: h.id, label: h.label, tabs: hubTabs(h) });
const TITLES = follow([
  { id: 'home', label: 'Today', tabs: [['today', 'My day'], ['overview', 'Main dashboard'], ...(HUB_USER ? [['daily-sessions', 'Daily sessions']] : []), ['board', 'Juara Umum board'], ['reports-all', 'Scrim reports'], ['models', 'AI models'], ['brief', 'Weekly summary']] },
  ...(FEAT.pelatnas ? [{ id: 'pelatnas', label: 'Pelatnas', tabs: [['pel-plan', 'Camp plan'], ['pel-day', 'Schedule & attendance'], ['pel-avail', 'Availability']] }] : []),
  { id: 'comp', label: 'Competitors', tabs: [['comp-overview', 'All nations'], ['comp-nation', 'Nation profile'], ['comp-rosters', 'Rosters & players'], ['comp-card', 'Opponent card'], ['comp-coverage', 'Scouting coverage'], ['comp-title', 'Notes per title']] },
  { id: 'tour', label: 'Tournament', tabs: [['tour-scout', 'Live scouting'], ['tour-runbook', 'Match-day runbook'], ...(FEAT.coachAi ? [['tour-prep', 'Preparation packs']] : []), ['tour-series', 'Between games'], ['tour-review', 'Event review'], ['tour-season', 'Season calendar']] },
  { id: 'dota', label: 'Dota 2', tabs: [['dota-team', 'Team'], ['dota-scrims', 'Scrims & practice'], ['dota-reports', 'Scrim reports'], ['dota-model', 'AI model'], ['dota-enemy', 'Opponents'], ['dota-trends', 'Analysis'], ...(FEAT.coachAi ? [['dota-weak', 'Weaknesses']] : []), ...(FEAT.capture ? [['dota-patterns', 'Patterns']] : []), ['dota-post', 'Post-match'], ['dota-scout', 'Competitors'], ['dota-meta', 'Meta'], ...(FEAT.brainAi ? [['dota-brain', 'Brainstorm']] : []), ['dota-draft', 'Draft room'], ['dota-review', 'Series review']] },
  { id: 'pubgm', label: 'PUBG Mobile', tabs: [['pubgm-team', 'Team'], ['pubgm-scrims', 'Scrims & practice'], ['pubgm-reports', 'Scrim reports'], ['pubgm-model', 'AI model'], ['pubgm-enemy', 'Opponents'], ['pubgm-trends', 'Analysis'], ...(FEAT.coachAi ? [['pubgm-weak', 'Weaknesses']] : []), ['pubgm-log', 'Log & import'], ['pubgm-rivals', 'Competitors'], ['pubgm-meta', 'Meta'], ...(FEAT.brainAi ? [['pubgm-brain', 'Brainstorm']] : []), ['pubgm-sim', 'Strategy sim']] },
  ...GAME_HUBS.filter((h) => !h.extra).map(hubNav),
  { id: 'well', label: 'Performance', tabs: [['readiness', 'Athlete readiness'], ['support', SUPPORT_WRITER ? 'Daily report' : 'Support staff'], ...(SUPPORT_WRITER ? [['support-week', 'Weekly progress']] : []), ['players', 'Athletes'], ['well-day', 'Wellbeing check'], ['well-log', 'Log check-in & load']] },
  { id: 'guide', label: 'Guide', tabs: [['guide', 'How to use the hub']] },
  { id: 'staff', label: 'Staff', tabs: [['staff-cycle', 'Coaching cycle'], ['staff-quality', 'Practice quality'], ['staff-measure', 'Is it working?'], ['staff-rules', 'Rules & decisions'], ['staff-sources', 'Sources & limits'], ...(CAN_APPROVE ? [['staff-roadmap', 'Roadmap']] : []), ...(HUB_USER?.isAdmin ? [['admin-users', 'Users & access']] : [])] },
], (title) => hubNav(GAME_HUBS.find((h) => h.title === title)), (xs) => xs.findIndex((t) => t.id === 'well'));
const viewOf = () => { const h = location.hash.slice(1).split('?')[0]; return TITLES.some((t) => t.tabs.some(([id]) => id === h)) || (V[h] && (coachNav() || []).some((t) => t.tabs.some(([id]) => id === h))) ? h : 'today'; };
const viewParams = () => new URLSearchParams(location.hash.split('?')[1]);
// V1.47 one workspace per category: five tabs, the same in every category. Pages inside My team (trends, weaknesses,
// patterns, roster, practice) keep "My team" lit.
function wsTabs(t) {
  const rp = REPORT_TAB[t]; if (!rp) return null; const team = rp.replace(/-reports$/, '');
  return { team, tabs: [[rp, 'My team'], ...(hasModel(t) ? [[`${team}-model`, 'AI model']] : []), ['comp-card', 'Opponents'], [`${team}-meta`, 'Meta'], [`${team}-brain`, 'Ask AI'], ['tour-runbook', 'Match prep']],
    mine: [`${team}-trends`, `${team}-weak`, `${team}-patterns`, TEAM_TAB[t], `${team}-scrims`, `${team}-draft`, 'players', 'tour-review', 'tour-season'] };
}
function coachNav() {
  if (!COACH_MENU || S.showAll) return null;
  const t = HUB_USER.titles[0]; const w = wsTabs(t); if (!w) return null;
  return [{ id: 'ws', label: SHORT[t] || t, tabs: w.tabs, mine: w.mine }];
}
function renderNav(view) {
  const cn = coachNav(); const has = (t) => t.tabs.some(([id]) => id === view || SUB_OF[view] === id) || (t.mine || []).includes(view);
  const inCoach = cn ? cn.find(has) : null;
  const title = inCoach || TITLES.find((t) => t.tabs.some(([id]) => id === view));
  const pending = S.cycle.filter((o) => o.status === 'proposed').length;
  const me = STAFF.find((x) => x.id === S.me);
  // V1.19: Home always returns to the Main dashboard. V1.63: on the dashboard only Home is lit, not Today as well.
  const home = SUPPORT_ONLY ? '' : `<button type="button" id="homeBtn" data-go="overview" aria-label="Home: Main dashboard" aria-pressed="${view === 'overview'}">${icon('home')}<span class="lbl">Home</span></button>`;
  // V1.57 (owner's ask, 25 Nov): every section the person can open is on the menu, always, as up to V1.54. No Menu
  // to open and close (V1.55). V1.63: a side menu on laptops, tiles on phones and tablets; still nothing hidden.
  // Order: Home, the sections (the seven titles together), the name, sandbox, focus mode, language, Keluar (last, V1.56).
  const groups = cn || TITLES.filter(groupVisible); let rows = home ? 1 : 0; const buttons = rows + groups.length; let inTeams = false;
  const gbtn = (t) => {
    const ti = cn ? HUB_USER.titles[0] : groupTitle(t.id); const teams = !cn && !!ti;
    const head = teams === inTeams ? '' : teams ? '<span class="grp">Teams</span>' : '<span class="rule"></span>'; inTeams = teams; rows += head ? 2 : 1;
    return `${head}<button type="button" data-go="${t.tabs[0][0]}"${ti ? ` data-mono="${MONO[ti] || ''}"` : ''} aria-pressed="${t === title && !(home && view === 'overview')}">${ti ? '' : icon(t.id === 'home' ? 'today' : t.id)}${esc(t.label)}${t.id === 'staff' && pending ? ` · ${pending}` : ''}</button>`;
  };
  const out = HUB_USER ? `<button type="button" id="signOutBtn" class="util out">${icon('out')}Sign out</button>` : '';
  const who = HUB_USER ? `<span class="me" data-no-tr title="${esc(HUB_USER.email)}">${esc(HUB_USER.name)}</span>`
    : `<label class="me" for="meSel">I am <select id="meSel">${STAFF.map((x) => `<option value="${x.id}" ${x.id === S.me ? 'selected' : ''}>${esc(x.name.split(' ')[0])}</option>`).join('')}</select></label>`;
  $('#titles').innerHTML = home + groups.map(gbtn).join('') + who
    + (cn || SUPPORT_ONLY ? '' : `<button type="button" id="modeBtn" class="util mode ${S.mode}" aria-pressed="${S.mode === 'demo'}">${S.mode === 'demo' ? 'Leave demo sandbox' : 'Demo sandbox'}</button>`)
    + (HUB_USER && !SUPPORT_ONLY ? `<button type="button" id="focusBtn" class="util mode" aria-pressed="${!S.showAll}" title="${COACH_MENU ? 'The short menu shows the screens a title coach uses most' : 'Focus mode hides screens not in use yet'}">${COACH_MENU ? (S.showAll ? 'Short menu' : 'More') : S.showAll ? 'Focus mode' : 'Show all tools'}</button>` : '')
    + `<button type="button" id="langBtn" class="util lang"><b${S.lang === 'en' ? ' class="on"' : ''}>EN</b> <b${S.lang === 'id' ? ' class="on"' : ''}>ID</b><span class="vh" lang="${S.lang === 'id' ? 'en' : 'id'}" data-no-tr>, ${S.lang === 'id' ? 'switch to English' : 'ganti ke Bahasa Indonesia'}</span></button>`
    + out;
  $('#titles').style.setProperty('--n', rows); $('#titles').style.setProperty('--b', buttons);
  const folded = inCoach ? 0 : title.tabs.filter(([id]) => !SUB_OF[id] && !BAR_HIDE.has(id) && !REMOVED.has(id) && !(SUPPORT_ONLY && !tabShown(id, view)) && focusHidden(id, view)).length;
  $('#tabs').innerHTML = title.tabs.filter(([id]) => inCoach || tabShown(id, view)).map(([id, label]) => `<a href="#${id}" ${id === view || SUB_OF[view] === id || (inCoach && id === title.tabs[0][0] && (title.mine || []).includes(view)) ? 'aria-current="page"' : ''}>${id === 'daily-sessions' ? dailyLabel(label) : esc(label)}</a>`).join('')
    + (folded ? `<button type="button" id="focusMore" class="more" title="Screens not in use yet. Show all tools">More · ${folded}</button>` : '');
}

// ---------- views ----------
const V = {};
let DAILY;
V['daily-sessions'] = () => DAILY.page();
V.support = () => (SUPPORT_WRITER || HUB_USER?.roles.includes('readiness_owner') ? dsUi().panel(PQ_ORDER) : '') + supUi().page();
V['support-week'] = () => supUi().weekPage();
const dailyLabel = (text) => esc(dailyText(text, S.lang));
// V1.32: the scrim report is the daily session report too, so the separate "Log a session" button is gone here.
const dailyEntry = () => '';
// V1.36: the squad by full name (BTN TIMNAS WEC 2026 list), nickname beside it; anyone on the hub's roster not on the list stays as written.
const athleteLink = (title, player) => `#players?t=${encodeURIComponent(title)}&p=${encodeURIComponent(player)}`;
function squadHtml(title, squad) {
  // V1.64: the roster decides who is on the list; the people list gives the full names and the captain.
  const known = playersOf(title); const C = coachesOf(title);
  const P = squad.length ? squad.map((x) => person(title, x) || { name: x }) : known;
  if (!P.length) return '<p class="empty">Roster not entered in the hub yet (TBD: confirm with the title coach).</p>';
  const card = (name, under, mark = '', to = '') => `<li><span class="av" data-mono="${esc(monogram(name))}" aria-hidden="true"></span><div>${to ? `<a href="${to}" data-no-tr><b>${esc(name)}</b></a>` : `<b data-no-tr>${esc(name)}</b>`}${mark}${under ? `<span class="note">${under}</span>` : ''}</div></li>`;
  const nick = (x) => (x.nick && x.nick !== x.name ? `<span data-no-tr>${esc(x.nick)}</span>` : '');
  return `<ul class="people">${P.map((x, i) => card(x.name, nick(x), `${x.role === 'captain' ? ` ${tag('t-plain', 'Captain')}` : ''}${squad[i] ? dsUi().mark(title, squad[i]) : ''}`, squad[i] && S.mode !== 'demo' ? athleteLink(title, squad[i]) : '')).join('')}</ul>
    ${C.length ? `<div class="h3">Coaches</div><ul class="people">${C.map((c) => card(c.name, `${c.role === 'coach' ? 'Coach' : 'Assistant coach'}${nick(c) ? `, ${nick(c)}` : ''}`)).join('')}</ul>` : ''}`;
}
function linkedRecord(title, record, state, card) {
  if (S.mode === 'demo') return `<div class="panel"><p>${dailyLabel('Leave the demo sandbox to log or view daily sessions.')}</p></div>`;
  const message = state === 'ready' || !titleVisible(title) ? 'Session unavailable.'
    : state === 'error' ? 'Session records could not be loaded. Reload to try again.' : 'Loading session records…';
  return `<div class="panel"><a href="#daily-sessions">${dailyLabel('Back to daily sessions')}</a><h2 data-session-heading tabindex="-1">${esc(title)}</h2>
    ${titleVisible(title) && record ? card(record) : `<p class="note">${dailyLabel(message)}</p>`}</div>`;
}
let LAST = { recs: {} }; // recommendation records shown on the current view, for the propose buttons

function todayCard(item) {
  if (item.kind === 'reviewed') {
    const o = item.obj; const rv = o.reviews.at(-1);
    return `<li>${tag('c-Verified', o.status === 'modified' ? 'Modified by coach' : 'Accepted by coach')} <b>${esc(o.rec.problem)}</b><br><span class="note">${esc(rv.reviewer)}, ${esc(dayAt(rv.at))} · Drill: ${esc(o.objective.drill)}</span><br><span class="note">Done when: ${esc(o.objective.success)}</span><br><span class="note">Next: ${esc(nextStep(o, S.rules))}</span></li>`;
  }
  if (item.kind === 'awaiting-review') return `<li>${tag('c-Low', 'Proposed — awaiting coach review')} <b>${esc(item.obj.rec.problem)}</b><br><span class="note">Not a training decision until the title coach reviews it. <a href="#staff-cycle">Review</a></span></li>`;
  return `<li>${tag('c-Low', 'Engine proposal — not reviewed')} <b>${esc(item.rec.problem)}</b> ${item.rec.contexts.map(ctxTag).join('')}<br><span class="note">${esc(item.rec.uncertainty[0] || '')}</span></li>`;
}
function queueParts(meId) {
  const q = queueFor(meId, S.cycle);
  return { reviews: q.filter((o) => o.status === 'proposed'),
    toLog: q.filter((o) => ['accepted', 'modified'].includes(o.status) && (!o.sessions.length || o.decisions.some((d) => d.sessionId === o.sessions.at(-1).id))),
    toDecide: q.filter((o) => o.sessions.length && !o.decisions.some((d) => d.sessionId === o.sessions.at(-1).id)) };
}
// V1.21 iteration 5: one ranked list of what needs doing, each with the screen that fixes it.
// "now" = already late; "today" = should happen today; "this week" = due soon. Counts only, nothing scored.
const SCRIMS_TAB = { 'Dota 2': 'dota-scrims', 'PUBG Mobile': 'pubgm-scrims', ...Object.fromEntries(GAME_HUBS.map((h) => [h.title, `${h.team}-scrims`])) };
const URGENCY = { now: ['u-now', 'now'], today: ['u-today', 'today'], week: ['u-week', 'this week'] };
// V1.63 two columns on a laptop: the work on the left, where things stand on the right; one below the other on phones.
const duo = (left, right) => (right.trim() ? `<div class="duo"><div>${left}</div><div>${right}</div></div>` : left);
function attentionItems(me) {
  const t0 = today(); const mine = me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((t) => t.id);
  const items = []; const add = (level, label, n, detail, href, action) => { if (n) items.push({ level, label, n, detail, href, action }); };
  const firstTitle = (xs) => xs[0];
  // Late: scrims that happened but have no result yet.
  const late = S.scrims.filter((x) => mine.includes(x.title) && x.status === 'planned' && x.date < t0);
  const lateTitles = [...new Set(late.map((x) => x.title))];
  add('now', 'Scrim results not logged', late.length, lateTitles.join(', '), `#${SCRIMS_TAB[firstTitle(lateTitles)] || 'today'}`, 'Log results');
  if (HUB_USER?.isAdmin) { const x = bkUi().missed(); if (x) add('now', 'Nights without a proven backup', x.nights, '', '#admin-users', 'See what is wrong'); }
  const q = queueParts(me.id);
  add('now', 'Decisions due after a logged session', q.toDecide.length, '', '#staff-cycle', 'Decide');
  add('today', 'Proposals waiting for your review', q.reviews.length, '', '#staff-cycle', 'Review');
  // Reports: titles with sessions this week but no report for 2+ days (or none yet).
  const stale = mine.filter((t) => GAME_SPEC[t] && !eventOn(t0, t)?.titles.includes(t)).map((t) => ({ t, s: reportSummary(S.reports, t, t0) })).filter((r) => !r.s.last || r.s.daysSince >= 2);
  add('today', 'Titles without a scrim report for 2+ days', stale.length, stale.map((r) => r.t).join(', '), `#${REPORT_TAB[stale[0]?.t] || 'today'}`, 'File a report');
  if (FEAT.pelatnas) { const x = plUi().todayLine(); add('today', 'Sessions today without attendance', x.sessions - x.taken, '', '#pel-day', 'Take attendance'); add('week', 'Players who have not answered about availability', x.open, '', '#pel-avail', 'Availability'); add('today', 'Camp plan days not marked yet', (S.camp_plans?.length && cpUi()?.todayLine()) || 0, '', '#pel-plan', 'Mark the days'); }
  if ((me.id === 'donny' || me.id === 'fayad') && S.wellAccess !== 'denied') {
    const talk = WEC_TITLES.reduce((a, t) => a + teamDay(S.roster[t.id] || [], t0, S.well.checkins, S.well.loads).toCheck.length, 0);
    add('today', 'Players to talk to (wellbeing flags)', talk, '', '#well-day', 'Daily check');
  }
  // V1.64 Sunday (WIB): the reminders for the teams' groups, for those who run the week.
  if (CAN_APPROVE && new Date(`${t0}T00:00:00Z`).getUTCDay() === 0) { const x = wkUi().openTeams(mine); add('today', 'Weekly reminders to send', x.length, x.join(', '), '#reports-all', 'Copy the messages'); }
  // V1.64 the page for leadership, from Friday on; a day after the week it is late.
  { const x = wsUi().due(); if (x) add(x.level, 'Weekly summary to write', 1, niceRange(shiftDay(x.week, -6), x.week, S.lang), '#brief', 'Write the page'); }
  // V1.64 the last event: a review still missing (late after 14 days), and agreed changes whose day has come.
  { const x = rvUi().todo(mine); add(x.late ? 'now' : x.soon ? 'today' : 'week', 'Event review not written yet', x.missing.length, x.event ? `${x.event.name}: ${x.missing.join(', ')}` : '', '#tour-review', 'Write the review');
    add('now', 'Changes from the event review to finish', x.open.length, [...new Set(x.open.map((c) => c.title))].join(', '), '#tour-review', 'Open the review'); }
  // V1.64 our own rosters: a proposed change to apply, then the ones nobody confirmed in the last 30 days.
  if (FEAT.reviews) { const x = rcUi().todo(mine); add('today', 'Roster changes to apply', x.apply.length, x.apply.join(', '), `#${TEAM_TAB[x.apply[0]]}`, 'Open the roster'); add('week', 'Rosters to confirm', x.confirm.length, x.confirm.join(', '), `#${TEAM_TAB[x.confirm[0]]}`, 'Confirm the roster'); }
  // Rivals of the next event: a changed roster in the last 14 days, and (from 60 days before it) weekly roster checks that are due.
  const since = shiftDay(t0, -RIVAL_CHANGE_DAYS); const rivalTitles = mine.filter((t) => t !== 'eFootball');
  const teams = rivalTitles.flatMap((title) => (nextField(title, t0)?.nations || []).map((nation) => ({ title, nation, tm: rosterOf(title, nation) }))).filter((x) => x.tm);
  const changed = teams.filter((x) => checkStatus(x.tm, t0).changed.some((c) => c.date >= since));
  add('today', 'Rival rosters changed in the last 14 days', changed.length, changed.map((x) => `${x.nation} (${SHORT[x.title] || x.title})`).join(', '), '#comp-rosters', 'Re-check scouting');
  // Grouped per title, so a batch of seeded rosters reads as "CS2: 11" instead of one long count.
  const due = teams.filter((x) => rosterWatch(x.title, t0).includes(x.nation) && checkStatus(x.tm, t0).due);
  const dueBy = [...new Set(due.map((x) => x.title))].map((ti) => `${SHORT[ti] || ti}: ${due.filter((x) => x.title === ti).length}`).join(' · ');
  add('week', 'Rival roster checks due (weekly)', due.length, dueBy, '#comp-rosters', 'Check rosters');
  const order = { now: 0, today: 1, week: 2 };
  return items.sort((a, b) => order[a.level] - order[b.level]);
}
function attentionPanel(me) {
  const items = attentionItems(me);
  return `<div class="panel attention"><h2>Needs attention now</h2>
    ${items.length ? `<ul class="plain rows">${items.map((x) => `<li>${tag(...URGENCY[x.level])}<div class="r-m"><span>${esc(x.label)}</span>: <b>${x.n}</b>${x.detail ? ` <span class="note">${esc(x.detail)}</span>` : ''}</div><a class="btn small" href="${esc(x.href)}">${esc(x.action)}</a></li>`).join('')}</ul>` : '<p class="empty">Nothing urgent. Plan the next session.</p>'}</div>`;
}
function queueHtml(meId) {
  const me = STAFF.find((x) => x.id === meId);
  const { reviews, toLog, toDecide } = queueParts(meId);
  const flagged = S.cycle.filter((o) => changedSince(o.rules, S.rules).length && !['retired', 'rejected'].includes(o.status));
  const item = (o, what) => `<li><div class="r-m"><b>${esc(o.title)}</b> · ${esc(o.rec.problem)} <span class="note">${esc(what)}</span></div><a href="#staff-cycle">Open</a></li>`;
  return `<div class="panel"><h2>${esc(me.name)} — ${esc(me.role)}</h2><p class="note">Focus: ${esc(me.focus.join(', '))}${me.oversight ? ` · oversees ${esc(me.oversight)}` : ''}</p>
    ${reviews.length + toLog.length + toDecide.length + (meId === 'fayad' ? flagged.length : 0) ? `<div class="stats"><div class="stat"><span class="k">To review</span><span class="v">${reviews.length}</span></div><div class="stat"><span class="k">To practise / log</span><span class="v">${toLog.length}</span></div><div class="stat"><span class="k">Decisions due</span><span class="v">${toDecide.length}</span></div>${meId === 'fayad' ? `<div class="stat"><span class="k">Rule changes to re-check</span><span class="v">${flagged.length}</span></div>` : ''}</div>` : ''}
    ${reviews.length + toLog.length + toDecide.length ? `<ul class="plain rows">${reviews.map((o) => item(o, 'review: accept, modify or reject')).join('')}${toDecide.map((o) => item(o, `decide after ${o.sessions.at(-1).id}`)).join('')}${toLog.map((o) => item(o, 'run the drill and log the session')).join('')}</ul>` : '<p class="empty">Nothing in your queue.</p>'}</div>`;
}
function wellTodayPanel() {
  if (S.wellAccess === 'denied') return `<div class="panel"><h2>Wellbeing</h2>${banner('info', HUB_USER ? '<div>Wellbeing records are limited to the readiness owner and admins.</div>' : '<div>Wellbeing records are visible to editors only.</div>')}</div>`;
  const date = localDay();
  const rows = WEC_TITLES.map((t) => ({ t: t.id, d: teamDay(S.roster[t.id] || [], date, S.well.checkins, S.well.loads) }));
  const flagged = rows.flatMap((r) => r.d.toCheck.map((x) => ({ title: r.t, ...x })));
  return `<div class="panel"><h2>Wellbeing today</h2><div class="tw"><table><thead><tr><th>Title</th><th class="n">Check-ins</th><th class="n">To talk to</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${esc(r.t)}</td><td class="n">${r.d.total ? `${r.d.done}/${r.d.total}` : 'roster not entered'}</td><td class="n">${r.d.toCheck.length}</td></tr>`).join('')}</tbody></table></div>
    ${flagged.length ? `<ul class="plain">${flagged.map((f) => `<li><b>${esc(f.player)}</b> (${esc(f.title)}): ${f.flags.filter((x) => x.level === 'check').map((x) => esc(x.text)).join(' ')}</li>`).join('')}</ul>` : '<p class="note">No flags today.</p>'}<div class="toolbar"><a class="btn" href="#well-day">Daily check</a></div></div>`;
}
V['tour-season'] = () => (S.mode === 'demo' ? `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>` : (snUi() ? snUi().page() : `<div class="panel">${lazyNote(SNP)}</div>`));
V['tour-review'] = () => (S.mode === 'demo' ? `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>` : rvUi().page());
V['pel-plan'] = () => (cpUi() ? cpUi().page() : `<div class="panel">${lazyNote(CPP)}</div>`);
V['pel-day'] = () => plUi().dayPage();
V['pel-avail'] = () => plUi().availPage();
V.today = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p>Today shows operational evidence only. Leave the demo sandbox to see it.</p></div>`;
  const me = STAFF.find((x) => x.id === S.me) || STAFF[0];
  const d = dotaTeam();
  const pd = pubgmData(); const p = pubgmRun(pd);
  // V1.63: what each team trains, one row a team, next to the work it needs (was a panel per title at the bottom).
  const ownCards = TITLE_COACH && HUB_USER.titles.length <= 2;
  const objectives = (title) => {
    let L; let head = '';
    if (title === 'Dota 2' && !focusOn()) { L = todayList(S.cycle, d.recs, 'Dota 2'); head = CLUB_BANNER; }
    else if (title === 'PUBG Mobile' && !focusOn()) { L = todayList(S.cycle, p.insufficient ? [] : p.recs, 'PUBG Mobile'); if (p.insufficient) head = banner('block', `<div><b>Not enough operational evidence.</b> ${esc(p.insufficient)} <a href="#pubgm-log">Log scrims</a>.</div>`); }
    else L = todayList(S.cycle, [], title);
    const model = ownCards ? '' : mdLine(title);   // a coach with the card at the top does not read it twice
    return `<li><b class="r-n" data-no-tr>${esc(title)}</b><div class="r-m">${head}${L.length ? `<ul class="plain today">${L.map(todayCard).join('')}</ul>` : model ? '' : '<span class="note">No objective yet: add what you see in VOD or scrims.</span>'}${model}</div><a class="btn small" href="#${TEAM_TAB[title] || 'mlbb'}">Add observation</a></li>`;
  };
  const titles = me.id === 'donny' ? [] : me.id === 'fayad' ? ['PUBG Mobile', 'eFootball', 'MLBB Women', 'Dota 2', 'MLBB'] : me.focus;
  const ownBriefs = HUB_USER && FEAT.coachAi && !HUB_USER.seesAllTitles && HUB_USER.titles.length <= 2 ? HUB_USER.titles.filter((t) => GAME_SPEC[t]).map((t) => coUi().briefCard(t)).join('') : '';
  // A coach's own page: the place is kept while the part loads, so nothing jumps under the finger.
  const ownModels = ownCards ? HUB_USER.titles.filter(hasModel).map((t) => { const ui = mdUi(); return ui ? ui.dayCard(t) : MD.failed() ? '' : '<div class="panel mdwait"><p class="note" role="status">Loading…</p></div>'; }).join('') : '';
  const ownWeeks = TITLE_COACH ? HUB_USER.titles.filter((t) => GAME_SPEC[t]).map((t) => wkUi().mine(t)).join('') : '';
  const camp = () => { const x = plUi().todayLine(); return `<div class="panel"><h2>Pelatnas</h2><ul class="plain"><li>${esc(x.campText)}</li><li>${x.open ? `<b>${x.open}</b> player${x.open === 1 ? '' : 's'} have not answered about availability. <a href="#pel-avail">Availability</a>` : 'Every player has answered about availability.'}</li><li>${x.sessions ? `Attendance taken for ${x.taken} of ${x.sessions} session${x.sessions === 1 ? '' : 's'} today. <a href="#pel-day">Take attendance</a>` : 'No sessions planned today.'}</li></ul></div>`; };
  return `<div class="panel"><div class="lead">What do we <em>train today</em>?</div>
    <p>Accepted objectives first. Anything not yet reviewed is a proposal, not a training decision.</p></div>
    ${duo(`${mtUi().day(PQ_ORDER.filter((t) => titleVisible(t) && (!TITLE_COACH || HUB_USER.titles.includes(t))))}${dsUi().panel(PQ_ORDER.filter((t) => titleVisible(t) && (!ownCards || HUB_USER.titles.includes(t))))}${me.id === 'donny' ? wellTodayPanel() : ''}${ownBriefs}${ownModels}${ownWeeks}${attentionPanel(me)}
      ${titles.length ? `<div class="panel"><h2>Objectives by team</h2><ul class="plain rows teams">${titles.map(objectives).join('')}</ul></div>` : ''}
      ${TITLE_COACH ? '' : comingUpPanel(me) + dayPanel(me)}`,
    `${supUi().noticesPanel(me.focus || [])}${TITLE_COACH ? comingUpPanel(me) : ''}${TITLE_COACH && HUB_USER.titles.length === 1 ? '' : reportsTodayPanel(me)}${TITLE_COACH ? '' : queueHtml(me.id)}
      ${FEAT.pelatnas && !TITLE_COACH ? camp() : ''}${me.id === 'fayad' ? wellTodayPanel() : ''}${TITLE_COACH ? '' : rivalChangesToday(me)}`)}`;
};
// Planned sessions of this person's titles, the ones without a result first in time.
// A session has no result before it starts (times are in WIB; without a readable time the day decides).
const begun = (x) => { if (x.date !== localToday()) return x.date < localToday();
  const at = startClock(x.time, 0); return !at || at <= new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }); };
function comingUpPanel(me) {
  const mine = me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((t) => t.id);
  const plan = S.scrims.filter((x) => mine.includes(x.title) && x.status === 'planned').sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || ''))); if (!plan.length) return '';
  // V1.65: today and later first. Sessions that wait for a result used to fill the list and hide today's.
  const t0 = today(); const ahead = plan.filter((x) => x.date >= t0).slice(0, 8); const missing = plan.filter((x) => x.date < t0).reverse(); const past = missing.slice(0, 4); const rest = missing.slice(4);
  const row = (x) => `<li><b class="r-n">${esc(x.date)}${x.time ? ` <span class="note">${esc(x.time)}</span>` : ''}</b><div class="r-m">${esc(x.title)} · ${esc(x.kind)}${x.partner ? ` vs ${esc(x.partner)}` : ''}${x.mirrors ? ` (stand-in for ${esc(x.mirrors)})` : ''}</div>${begun(x) && GAME_SPEC[x.title] && S.mode !== 'demo' ? `<button type="button" class="btn small" data-rp-from-scrim="${esc(x.id)}">Log the result</button>` : ''}</li>`;
  return `<div class="panel"><h2>Scrims and practice coming up</h2>${ahead.length ? `<ul class="plain rows days">${ahead.map(row).join('')}</ul>` : '<p class="empty">Nothing planned from today on.</p>'}${past.length ? `<div class="h3">Result not logged.</div><ul class="plain rows days">${past.map(row).join('')}</ul>${rest.length ? `<p class="note" data-no-tr>${L2('Older, also without a result', 'Lebih lama, juga tanpa hasil')}: ${[...new Set(rest.map((x) => x.title))].map((t) => `<a href="#${SCRIMS_TAB[t] || 'today'}">${esc(t)} (${rest.filter((x) => x.title === t).length})</a>`).join(', ')}</p>` : ''}` : ''}</div>`;
}

// V1.42: scrim reports today, near the top of My day. Titles without a report today come first, the longest
// gap first (never reported before any gap), so the teams that need a nudge are at the top.
function reportsGap(rows) {
  const gap = (s) => (s.last ? s.daysSince : Infinity);
  return [...rows].sort((a, b) => (a.s.daysSince === 0) - (b.s.daysSince === 0) || gap(b.s) - gap(a.s));
}
function reportsTodayPanel(me) {
  const mine = me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((t) => t.id); const t0 = localToday();
  const rows = reportsGap(mine.filter((t) => GAME_SPEC[t] && !eventOn(t0, t)?.titles.includes(t)).map((t) => ({ t, s: reportSummary(S.reports, t, t0) })));
  if (!rows.length) return '';
  const done = rows.filter((r) => r.s.daysSince === 0).length;
  const line = (r) => (r.s.daysSince === 0 ? `${tag('c-Verified', 'filed today')} <b class="r-n">${esc(r.t)}</b> <a href="#${REPORT_TAB[r.t]}">Open</a>`
    : `${tag(r.s.daysSince > 1 ? 'c-Low' : r.s.last ? 'v-same' : 'c-Blocked', r.s.last ? `${r.s.daysSince} day(s) ago` : 'never')} <b class="r-n">${esc(r.t)}</b>${LEADERSHIP_ONLY ? '' : ` <a href="#${REPORT_TAB[r.t]}">File one</a>`}`);
  return `<div class="panel"><h2>Scrim reports today: ${done} of ${rows.length} filed</h2>
    <p class="note">A report takes two minutes: the result, the one change for next time, save, then "Copy for WhatsApp".</p>
    <ul class="plain rows wide-tag">${rows.map((r) => `<li>${line(r)}</li>`).join('')}</ul></div>`;
}

// V1.21 iteration 4: rival rosters that changed in the last 14 days, for the titles this person follows.
// A changed five means the old scouting (VODs, hero pools, opponent card) may no longer fit.
const RIVAL_CHANGE_DAYS = 14;
function rivalChangesToday(me) {
  const mine = me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((t) => t.id);
  const since = shiftDay(today(), -RIVAL_CHANGE_DAYS);
  const rows = mine.filter((t) => t !== 'eFootball').flatMap((title) => (nextField(title, today())?.nations || []).flatMap((nation) => {
    const tm = rosterOf(title, nation); if (!tm) return [];
    return checkStatus(tm, today()).changed.filter((c) => c.date >= since).map((c) => ({ title, nation, c }));
  })).sort((a, b) => b.c.date.localeCompare(a.c.date) || a.title.localeCompare(b.title));
  if (!rows.length) return '';
  const what = (c) => [c.added.length ? `in: ${c.added.join(', ')}` : '', c.removed.length ? `out: ${c.removed.join(', ')}` : '', c.coachTo ? `coach → ${c.coachTo}` : ''].filter(Boolean).join(' · ');
  return `<div class="panel"><h2>Rival roster changes (last ${RIVAL_CHANGE_DAYS} days)</h2>
    <p class="note">Re-check scouting, hero pools and opponent cards for these teams: the players you prepared for may not be the ones you meet.</p>
    <ul class="plain">${rows.map((x) => `<li>${tag('c-Blocked', SHORT[x.title] || x.title)} <button class="linkbtn" type="button" data-nation="${esc(x.nation)}">${esc(x.nation)}</button> <span class="note">${esc(x.c.date)}</span> — ${esc(what(x.c))}</li>`).join('')}</ul>
    <div class="toolbar"><a class="btn" href="#comp-rosters">Rosters &amp; players</a></div></div>`;
}

// Juara Umum board: every title on one page, for the Head Coach and the BOD conversation.
const PLAN_V3 = { 'MLBB Women': 75, MLBB: 40, eFootball: 40, 'PUBG Mobile': 35, 'Dota 2': 35, CS2: 10, 'CS2 Women': 5 };
V.board = () => {
  const since = shiftDay(localDay(), -7);
  const today = localDay();
  const rows = WEC_TITLES.map((t) => {
    const objs = S.cycle.filter((o) => o.title === t.id);
    const active = objs.filter((o) => ['accepted', 'modified'].includes(o.status)).length;
    const pending = objs.filter((o) => o.status === 'proposed').length;
    const sess7 = objs.reduce((a, o) => a + o.sessions.filter((x) => x.date >= since).length, 0);
    const met = objs.flatMap((o) => o.sessions).filter((x) => x.result === 'met').length;
    const roster = S.roster[t.id] || [];
    const wd = teamDay(roster, today, S.well.checkins, S.well.loads);
    let evidence;
    if (t.id === 'Dota 2') { const nat = Object.values(S.matches).filter((r) => { try { return dotaMatchPipeline(r, accounts(), S.heroes).context.context === 'national'; } catch { return false; } }).length; evidence = nat ? `${nat} national match(es) imported` : 'Club data only — no national scrims yet'; }
    else if (t.id === 'PUBG Mobile') { const n = new Set(S.pubgm.logged.matches.map((r) => r.match_id)).size; evidence = n ? `${n} scrim match(es) logged` : 'No scrims logged'; }
    else evidence = 'Staff observations only';
    // V1.63: what the coaches write in their scrim reports is the main evidence now, in every title.
    const reps = S.reports.filter((r) => r.title === t.id); if (reps.length) evidence = `${reps.length} scrim report${reps.length === 1 ? '' : 's'}, last ${reps.reduce((a, r) => (r.date > a ? r.date : a), '')}`;
    const blockers = [...provisional(S.rules, t.id === 'Dota 2' ? 'dota-draft' : t.id === 'PUBG Mobile' ? 'pubgm-team' : 'none').filter((r) => r.status === 'blocked' || r.status === 'unverified').map((r) => r.label)];
    if (!roster.length) blockers.push('Roster not entered in hub');
    const rb = rivalBoard(t.id, S.rivals, S.tiers); const ss = scrimSummary(S.scrims, t.id, localDay());
    return { t, own: ownerNote(t.id), objs: objs.length, active, pending, sess7, met, wd, roster, evidence, blockers, rb, ss };
  });
  const wec = eventById('wec-2026'); const over = today > wec.end;
  const finish = (f) => (f ? tag(['gold', 'silver', 'bronze'].includes(f) ? `medal ${f}` : 'v-none', TL(FINISH[f].en, FINISH[f].id)) : '');
  return `<div class="panel"><div class="lead">Road to <em>Juara Umum</em></div>
    <p>One line per title: who owns it, what evidence exists, whether the coaching cycle is running, and what blocks it. Medal tables are not computed here: no scoring rule for an overall title has been entered.</p>
    ${over ? banner('info', `<div data-no-tr><b>${TL('IESF WEC 2026 is over: Indonesia is overall champion, with 3 golds and 1 bronze.', 'IESF WEC 2026 selesai: Indonesia juara umum, dengan 3 emas dan 1 perunggu.')}</b> ${TL('This board was set up for it. Write the review, then set the target for the SEA Games.', 'Papan ini dibuat untuk event itu. Tulis evaluasinya, lalu tentukan target untuk SEA Games.')}</div>`) : banner('warn', '<div><b>Overall-title (Juara Umum) scoring: not published.</b> Owner: PB ESI intl. relations. Until it is, gold count is the working target (BOD plan: Juara Umum primary, 4 golds stretch).</div>')}
    <div class="tw"><table class="board-t text"><thead><tr><th>Title</th><th>Focus owner</th><th>Title coach</th><th>Evidence</th><th class="n">Objectives (active / to review)</th><th class="n">Sessions 7 d</th><th class="n">Scrims 7 d / planned</th><th class="n">Rivals with notes</th><th class="n">Wellbeing check-ins today</th><th>Blockers</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><b>${esc(r.t.id)}</b></td><td>${esc(r.own)}</td><td>${esc(r.t.coach)}</td><td>${esc(r.evidence)}</td><td class="n">${r.active} / ${r.pending}</td><td class="n">${r.sess7}</td><td class="n">${r.ss.last7} / ${r.ss.upcoming.length}</td><td class="n">${r.rb.covered}/${r.rb.field}</td><td class="n">${r.roster.length ? `${r.wd.done}/${r.wd.total}` : '—'}</td><td class="note">${r.blockers.map(esc).join('; ') || '—'}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="cols"><div class="panel"><h2>Where the cycle is not running</h2><ul class="plain">${rows.filter((r) => !r.active).map((r) => `<li><b>${esc(r.t.id)}</b> — no accepted objective. ${r.pending ? `${r.pending} waiting for ${esc(owner(r.t.id).name)}.` : 'Nothing proposed yet.'}</li>`).join('') || '<li>Every title has an accepted objective.</li>'}</ul></div>
    <div class="panel"><h2>BOD planning assumptions for WEC 2026 (29 Oct, v3)</h2><p class="note">Staff estimates of each title's gold chance from the BOD plan. Not computed by the hub and not evidence: shown so the staff can see where the plan expects golds and revise it.</p>
      <div class="tw"><table><thead><tr><th>Title</th><th class="n">Plan estimate</th>${over ? '<th>Result</th>' : ''}</tr></thead><tbody>${Object.entries(PLAN_V3).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v}%</td>${over ? `<td data-no-tr>${finish(wec.results[k])}</td>` : ''}</tr>`).join('')}</tbody></table></div>
      <p class="note">${over ? `The plan expected about 2.4 golds. Indonesia won ${Object.values(wec.results).filter((x) => x === 'gold').length}.` : 'v3 total ≈ 2.4 golds base, 16% chance of 4+ (decision log). Revise in the planning workbook, not here.'}</p></div></div>`;
};

// ---------- competitors & scrims (all titles) ----------
const sid = (x) => x.replace(/[^A-Za-z0-9_\-.]/g, '_');
// V1.21: one public result line (event podium or nation result), with club / to-confirm flags.
const MEDAL_ID = { Gold: 'Emas', Silver: 'Perak', Bronze: 'Perunggu' }; const medalWord = (m) => (S.lang === 'id' && MEDAL_ID[m]) || m;   // "Gold" is also the gold in a game: that one stays
const monthDay = (d) => (/^\d{4}-\d{2}$/.test(d || '') ? niceDay(d, S.lang) : d);   // only the month is known; whole days are written nicely later (dateDom)
const formLine = (f) => `<div>${tag(f.podium ? `medal ${f.result.toLowerCase()}` : 'k-observed', f.podium ? medalWord(f.result) : publicEvent(f.event, S.lang))} <span data-no-tr>${esc(f.podium ? publicEvent(f.event, S.lang) : publicResult(f.result, S.lang))}</span>${f.club ? ` ${tag('c-Low', 'club')}` : ''}${f.check ? ` ${tag('c-Low', 'to confirm')}` : ''} <span class="note" data-no-tr>— ${esc(monthDay(f.date))} · ${esc(publicSource(f.source, S.lang))}${f.staff ? ` · ${L2('entered by', 'diisi oleh')} ${esc(f.by)}` : ''}</span></div>`;
const noteLine = (n) => `<div>${tag(`k-${n.kind}`, n.kind)} <span data-no-tr>${esc(publicResult(n.note, S.lang))} <span class="note">— ${esc(publicSource(n.source, S.lang))}, ${esc(n.date)}${n.by ? `, ${esc(n.by)}` : ''}</span></span></div>`;
// First few lines, the rest folded so a long history does not push the table off the screen.
const firstOf = (xs, k, line) => `${xs.slice(0, k).map(line).join('')}${xs.length > k ? `<details><summary class="note">${xs.length - k} more</summary>${xs.slice(k).map(line).join('')}</details>` : ''}`;
function fieldFormPanel(title, ev = fieldsOf(title)[0]) {
  const field = ev?.nations || []; const F = fieldForm(title, S.rivals, field);
  if (!F.events.length && !F.withResults.length) return '';
  const inField = (n) => (n && field.includes(n) ? `<b>${esc(n)}</b>` : esc(n || '—'));
  const podiums = (list) => `<div class="tw"><table class="text"><thead><tr><th>Event</th>${Object.keys(MEDAL_ID).map((m) => `<th data-no-tr>${medalWord(m)}</th>`).join('')}<th>Note</th></tr></thead><tbody>${list.map((e) => `<tr><td><span data-no-tr>${esc(publicEvent(e.event, S.lang))}</span> <span class="note">${esc(monthDay(e.date))}</span>${e.check ? ` ${tag('c-Low', 'to confirm')}` : ''}</td><td>${inField(e.gold)}</td><td>${inField(e.silver)}</td><td>${(e.bronze || []).map(inField).join(', ') || '—'}</td><td class="note" data-no-tr>${esc(publicResult(e.extra || '', S.lang))} ${esc(publicSource(e.source, S.lang))}</td></tr>`).join('')}</tbody></table></div>`;
  const NEW = 5; const old = F.events.slice(NEW);
  return `<div class="panel"><h2>Recent results on record — ${esc(title)}</h2>
    <p class="note">Published national-team results (desk research, read ${esc(FORM_READ)}). Context for the staff, not scouting: it does not count towards scouting coverage. "To confirm": read from a summary; open the source before relying on it. "Club": a club result, the players may differ. <span data-no-tr>${esc(L2(`In bold: nations we may meet at ${ev?.name || 'the next event'}.`, `Tebal: negara yang mungkin kita hadapi di ${ev?.name || 'event berikutnya'}.`))}</span></p>
    ${F.events.length ? podiums(F.events.slice(0, NEW)) : ''}${old.length ? `<details><summary data-no-tr>${esc(L2(`${old.length} older event${old.length > 1 ? 's' : ''}`, `${old.length} event sebelumnya`))}</summary>${podiums(old)}</details>` : ''}
    <p class="note" data-no-tr>${esc(L2(`${F.withResults.length} of ${field.length} nations of ${ev?.name || ''} have a public result on record.`, `${F.withResults.length} dari ${field.length} negara di ${ev?.name || ''} punya hasil publik yang tercatat.`))}${F.without.length && F.without.length <= 20 ? ` ${esc(L2(`Nothing found yet: ${F.without.join(', ')}. Fill these gaps with VODs and scrim intel.`, `Belum ditemukan: ${F.without.map(nationLabel).join(', ')}. Isi celah ini dengan VOD dan info scrim.`))}` : ''}</p></div>`;
}
// V1.21 iteration 4: when did anything last change for a rival in this title? Staff notes, tier, a roster
// check that found a change, or a newer public result. Dates as stored (public results may be a month or year).
function rivalChanges(title, nation, notes = []) {
  const tm = rosterOf(title, nation); const t = S.tiers[`${title}|${nation}`];
  const roster = tm ? checkStatus(tm, today()).changed.map((c) => ({ date: c.date, what: 'roster' })) : [];
  const all = [...notes.map((n) => ({ date: n.date, what: 'note' })), ...(t?.at ? [{ date: dayAt(t.at), what: 'tier' }] : []), ...roster,
    ...formOf(title, nation, S.rivals).map((f) => ({ date: f.date, what: 'result' }))].filter((x) => x.date).sort((a, b) => b.date.localeCompare(a.date));
  return { last: all[0] || null, rosterChanged: roster.length ? roster.sort((a, b) => b.date.localeCompare(a.date))[0].date : null };
}
const CHANGE_LABEL = { roster: 'roster change', note: 'staff note', tier: 'tier set', result: 'public result' };
// A public result, offered as a pre-filled staff note: the coach checks it and saves (nothing is saved for them).
const formNoteBtn = (title, f) => (S.mode === 'demo' ? '' : `<div class="rowacts"><button type="button" class="linkbtn small" data-form-note="${esc(JSON.stringify({ title, nation: f.nation, note: `${publicEvent(f.event, S.lang)} (${niceDay(f.date, S.lang)}): ${f.podium ? medalWord(f.result) : publicResult(f.result, S.lang)}`, source: publicSource(f.source, S.lang), kind: f.check ? 'hypothesis' : 'observed' }))}">Use as note</button>`
  // V1.23: correct or retire a public result in place (fills the results form below; nothing is saved until Save).
  + ` <button type="button" class="linkbtn small" data-result-edit="${esc(JSON.stringify({ title, nation: f.nation, event: f.event, date: f.date, result: f.podium ? f.result : publicResult(f.result, S.lang), source: f.source, club: !!f.club, check: !!f.check }))}">Correct</button>`
  + ` <button type="button" class="linkbtn small" data-result-pick="${esc(JSON.stringify({ title, key: formKey({ ...f, title }) }))}">Retire</button></div>`);
// V1.23: the staff keep the public results current: add a result, correct one (same event and date replaces
// the shipped line) or retire one with a reason. Stored with the scouting notes, title rules apply.
function resultsEditor(title) {
  if (S.mode === 'demo') return '';
  const fid = sid(title);
  const all = fieldOf(title, S.rivals).all.flatMap((n) => formOf(title, n, S.rivals));
  return `<details id="rrD-${fid}"><summary class="btn">Add, correct or retire a public result</summary>
    <p class="note">For published national-team results only (tournaments, qualifiers, rankings), with a source. Same event and date as an existing line = a correction that replaces it.</p>
    <div class="form">
      <label class="field" for="rrN-${fid}">Nation<select id="rrN-${fid}">${nationOpts(title)}</select></label>
      <label class="field wide" for="rrE-${fid}">Event<input type="text" id="rrE-${fid}" placeholder="e.g. WEC26 regional qualifier"></label>
      <label class="field" for="rrDt-${fid}">Date, or only the month<input type="text" id="rrDt-${fid}" placeholder="2026-12-16"></label>
      <label class="field" for="rrB-${fid}">By<input type="text" id="rrB-${fid}" value="${esc(meName())}"></label></div>
    <label class="field" for="rrR-${fid}">Result<input type="text" id="rrR-${fid}" placeholder="e.g. Gold: 3–1 over Malaysia"></label>
    <label class="field" for="rrS-${fid}">Source<input type="text" id="rrS-${fid}" placeholder="Link or publisher, read date"></label>
    <div class="form"><label class="check" for="rrC-${fid}"><input type="checkbox" id="rrC-${fid}"> Club result (players may differ)</label><label class="check" for="rrK-${fid}"><input type="checkbox" id="rrK-${fid}"> To confirm (read from a summary)</label></div>
    <div class="toolbar"><button class="btn primary" type="button" data-result-save="${esc(title)}">Save result</button></div>
    <div class="form"><label class="field" for="rrX-${fid}">Retire a result<select id="rrX-${fid}"><option value="">—</option>${all.map((f) => `<option value="${esc(formKey({ ...f, title }))}">${esc(`${nationLabel(f.nation)} · ${publicEvent(f.event, S.lang)} (${niceDay(f.date, S.lang)})`)}</option>`).join('')}</select></label>
      <label class="field wide" for="rrW-${fid}">Why (required)<input type="text" id="rrW-${fid}" placeholder="Wrong, duplicate or superseded"></label></div>
    <div class="toolbar"><button class="btn" type="button" data-result-retire="${esc(title)}">Retire selected result</button><span class="msg" id="rrMsg-${fid}" role="status"></span></div></details>`;
}
// ---------- V1.24 analyst and coach helpers (computed from the hub's own records; nothing predicted) ----------
// 5. Game breakdown draft per confirmed game (Patterns tab).
function breakdownPanel(title) {
  const games = latestGames((S.games || []).filter((g) => g.title === title)).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 6);
  if (!games.length) return '';
  const all = S.games || [];
  return `<div class="panel"><h2>Game breakdowns — ${esc(title)}</h2>
    <p class="note">A first draft per confirmed game for the analyst: the draft, the time, and each player's numbers against their own usual level (median of at least ${BASE_MIN} earlier confirmed games; ${FLAG_PCT}% or more away is a stand-out). Edit it, add your notes, then add it to the scrim report as a follow-up note.</p>
    ${games.map((g) => { const b = gameBreakdown(g, all); const rep = S.reports.find((r) => r.id === g.reportId); const fid = sid(g.id);
      return `<details class="obj"><summary><b>${esc(g.date)} · game ${g.gameNo} vs ${esc(g.partner || '—')}</b> · ${esc(g.result)} · ${esc(b.duration)}${b.flagged ? ` ${tag('c-Medium', `${b.flagged} stand-out${b.flagged > 1 ? 's' : ''}`)}` : ''}</summary>
        <div class="tw"><table><thead><tr><th>Player</th><th>Hero</th><th>K/D/A</th><th>Against usual level</th></tr></thead><tbody>${b.players.map((p) => `<tr><td data-no-tr>${esc(nameLabel(title, p.player))}</td><td>${esc(p.hero)}</td><td>${esc(p.kda)}</td><td>${p.flags.length ? p.flags.map((f) => `${tag(f.better ? 'c-Verified' : 'c-Blocked', `${f.stat} ${f.pct > 0 ? '+' : ''}${f.pct}%`)} <span class="note">${f.value} vs ${f.usual}</span>`).join(' ') : `<span class="note">${p.baseN >= BASE_MIN ? 'Nothing stands out' : 'Not enough earlier games'}</span>`}</td></tr>`).join('')}</tbody></table></div>
        <label class="field" for="bd-${fid}">Breakdown (edit before adding)<textarea id="bd-${fid}" rows="6">${esc(breakdownText(b, S.lang))}</textarea></label>
        <div class="toolbar">${rep && S.mode !== 'demo' ? `<button class="btn primary" type="button" data-bd-note="${esc(g.id)}">Add to the scrim report</button>` : '<span class="note">No scrim report linked to this game.</span>'}<span class="msg" id="bdMsg-${fid}" role="status"></span></div></details>`; }).join('')}</div>`;
}
// 6. VOD review of our own games: timestamped marks with a label, grouped into recurring themes (Weaknesses tab).
function ownVodPanel(title) {
  if (S.mode === 'demo') return '';
  const fid = sid(title); const t0 = today();
  const vods = ownVideos(S.vods, title).sort((a, b) => b.date.localeCompare(a.date) || (a.no || 0) - (b.no || 0)).slice(0, 15);
  const themes = vodThemes(S.vods, title, t0);
  const roster = ['Team', ...((S.roster[title] || []).map((p) => (typeof p === 'string' ? p : p.name || p.ign)).filter(Boolean))];
  const labels = tagsOf(title);
  return `<div class="panel"><h2>VOD review — our games</h2>
    <p class="note">Analysts mark moments in our own scrim or match videos: time, player (or Team), a label from the same list as Weaknesses, and one line. The same label for the same player marked ${THEME_AT}+ times in two or more games in 28 days becomes a recurring theme, with links that open each moment. Videos pasted under a scrim report are in this list by themselves.</p>
    ${themes.length ? `<div class="h3">Themes (28 days)</div><ul class="plain">${themes.slice(0, 8).map((x) => `<li>${x.recurring ? tag('c-Blocked', 'recurring') : tag('k-observed', `${x.n}×`)} <b>${esc(x.player)}</b> · ${esc(x.tag)} <span class="note">${x.n} mark(s) in ${x.games} game(s)</span>
      <details><summary class="note">Moments</summary><ul class="plain">${x.clips.slice(0, 6).map((c) => `<li><a class="clip" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.t)}</a> ${esc(c.event)}: ${esc(c.note)}</li>`).join('')}</ul></details>
      ${x.recurring ? `<button class="btn small" type="button" data-ov-theme="${esc(JSON.stringify({ title, player: x.player, tag: x.tag, n: x.n, games: x.games }))}">Turn into a proposal</button>` : ''}</li>`).join('')}</ul>` : '<p class="note">No marks in the last 28 days yet.</p>'}
    <details><summary class="btn">Add a VOD of our game</summary><div class="form">
      <label class="field" for="ovU-${fid}">Video link<input type="text" id="ovU-${fid}" placeholder="https://…"></label>
      <label class="field wide" for="ovE-${fid}">Which game<input type="text" id="ovE-${fid}" placeholder="Scrim vs Team X, game 2"></label>
      <label class="field" for="ovD-${fid}">Date<input type="date" id="ovD-${fid}" value="${esc(t0)}" max="${esc(t0)}"></label></div>
      <div class="toolbar"><button class="btn primary" type="button" data-ov-add="${esc(title)}">Add VOD</button></div></details>
    ${vods.length ? `<div class="form">
      <label class="field" for="ovV-${fid}">VOD<select id="ovV-${fid}">${vods.map((v) => `<option value="${esc(v.id)}">${esc(`${v.date} · ${v.event} (${(v.marks || []).length})`)}</option>`).join('')}</select></label>
      <label class="field" for="ovT-${fid}">Time<input type="text" id="ovT-${fid}" placeholder="12:30" inputmode="numeric"></label>
      <label class="field" for="ovP-${fid}">Player<select id="ovP-${fid}">${roster.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
      <label class="field" for="ovL-${fid}">Label<select id="ovL-${fid}">${labels.map((l) => `<option>${esc(l)}</option>`).join('')}</select></label></div>
      <label class="field" for="ovN-${fid}">What happened<input type="text" id="ovN-${fid}" placeholder="e.g. went in without vision on lord"></label>
      <div class="toolbar"><button class="btn primary" type="button" data-ov-mark="${esc(title)}">Add mark</button></div>` : ''}
    <span class="msg" id="ovMsg-${fid}" role="status"></span></div>`;
}
// 7. Sparring partner plan (Scrims & practice tab).
function partnerPlanPanel(title) {
  const P = partnerPlan(title, { partners: S.partners, reports: S.reports, wtags: S.wtags || [], tiers: S.tiers, scrims: S.scrims, asOf: today() });
  if (!P.rows.length && !P.unbanked.length && !P.suggestions.length) return '';
  return `<div class="panel"><h2>Sparring partner plan — ${esc(title)}</h2>
    <p class="note">From scrim reports and the partner bank. Suggestions say why: a recurring weakness to re-test against the partner where it showed up, a stand-in for every rival the staff rate as main threat or contender (within ${STANDIN_DAYS} days), enough sessions against Tier 1, Tier 1 contacts not played for ${IDLE_DAYS}+ days.</p>
    ${P.suggestions.length ? `<ul class="plain">${P.suggestions.map((s) => `<li>${tag(s.kind.startsWith('standin') ? 'c-Medium' : s.kind === 'weakness' ? 'c-Blocked' : 'c-Low', ({ weakness: 'weakness', standin: 'stand-in', 'standin-missing': 'stand-in', level: 'level', idle: 'contact' })[s.kind])} ${esc(s.text)}</li>`).join('')}</ul>` : '<p class="note">No suggestion right now.</p>'}
    ${P.rows.length ? `<div class="tw"><table class="text"><thead><tr><th>Partner</th><th>Level</th><th>Plays like</th><th class="n">Sessions</th><th>Record</th><th class="n">Plan followed</th><th>Last</th><th>Labels against them</th></tr></thead><tbody>${P.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.level)}</td><td>${esc(r.resembles || '—')}</td><td class="n">${r.sessions}</td><td>${r.sessions ? (r.matches ? `${r.points} pts / ${r.matches}` : `${r.won}-${r.lost}`) : '—'}</td><td class="n">${r.progress ?? '—'}</td><td class="note">${esc(r.last || '—')}</td><td class="note">${esc(Object.entries(r.labels).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join(', ') || '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${P.unbanked.length ? `<p class="note">In reports but not in the partner bank: ${P.unbanked.map(esc).join(', ')}. Add them to the bank to see them here.</p>` : ''}</div>`;
}
// 8. End-of-day summary (Today page), with a message to paste in the staff group.
function dayPanel(me) {
  const mine = me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((t) => t.id);
  const rows = daySummary(mine.filter((t) => GAME_SPEC[t]), today(), { reports: S.reports, scrims: S.scrims, wtags: S.wtags || [] });
  const active = rows.filter((r) => r.sessions || r.planned); const open = active.filter((r) => !r.sessions && r.notLogged); const told = active.filter((r) => !open.includes(r));
  return `<div class="panel"><h2>End of day</h2>
    ${active.length ? `${open.length ? `<p><b>Not logged yet:</b> <span data-no-tr>${esc(open.map((r) => r.title).join(', '))}</span></p>` : ''}<div class="cols tight">${told.map((r) => `<div class="obj"><h3>${esc(r.title)}</h3><p>${r.sessions} report(s)${r.result ? ` · <b>${esc(r.result)}</b>` : ''}${r.progress != null ? ` · plan followed ${r.progress}/5` : ''}${r.notLogged ? ` · <b>${r.notLogged} not logged</b>` : ''}</p>
      ${Object.keys(r.fix).length ? `<p class="note">Did we fix it? ${Object.entries(r.fix).map(([k, n]) => `${esc(k)}: ${n}`).join(' · ')}</p>` : ''}
      ${r.labels.length ? `<p class="note">What failed: ${r.labels.map((x) => `${esc(x.tag)} (${x.n})`).join(', ')}</p>` : ''}
      ${r.priorities.length ? `<div class="h3">Tomorrow</div><ol>${r.priorities.map((p) => `<li>${esc(p.text)}</li>`).join('')}</ol>` : ''}</div>`).join('')}</div>
      <div class="toolbar"><button class="btn" type="button" id="dayCopy">Copy for the staff group</button><span class="msg" id="dayMsg" role="status"></span></div>` : '<p class="empty">No sessions or reports today yet.</p>'}</div>`;
}
function competitorsPanel(title) {
  // V1.27: a scouting note handed over from a Brainstorm session (one-shot pre-fill; the coach still saves it).
  const np = S.notePrefill?.title === title ? S.notePrefill : null; if (np) S.notePrefill = null;
  // V1.64: the opponents of one event at a time, the next event first; opponents the staff added stand with the next event.
  const evs = fieldsOf(title); const ev = evs.find((e) => e.id === S.compEvent) || evs[0];
  if (!ev) return `<div class="panel" data-no-tr><h2>${esc(L2(`Competitors — ${title}`, `Kompetitor — ${title}`))}</h2><p class="empty">${esc(L2('No event with a list of nations yet. Add one in the season calendar.', 'Belum ada event dengan daftar negara. Tambahkan di kalender musim.'))}</p></div>`;
  const B = rivalBoard(title, S.rivals, S.tiers, [...ev.nations, ...(ev === evs[0] ? fieldOf(title, S.rivals).added : [])], ev.id);
  const big = B.field > 20;
  const shown0 = big ? B.rows.filter((r) => r.notes.length || r.tier !== 'not assessed' || formOf(title, r.nation, S.rivals).length) : B.rows;
  const fid = sid(title);
  const recent = S.compSort === 'recent';
  const ch = Object.fromEntries(shown0.map((r) => [r.nation, rivalChanges(title, r.nation, r.notes)]));
  // Default order is the staff's threat tier (board order); "latest change first" puts fresh news on top.
  const shown = recent ? [...shown0].sort((a, b) => (ch[b.nation].last?.date || '').localeCompare(ch[a.nation].last?.date || '') || a.nation.localeCompare(b.nation)) : shown0;
  const formCell = (r) => { const fm = formOf(title, r.nation, S.rivals); return fm.length ? `<td>${firstOf(fm, 2, (f) => formLine(f).replace(/<\/div>$/, `${formNoteBtn(title, f)}</div>`))}</td>` : '<td class="nil"><span class="note">None found</span></td>'; };
  // How many of our titles a nation enters says something only where the entry lists are published.
  const many = new Set(shown.map((r) => r.multi)).size > 1;
  const phone = !!globalThis.matchMedia?.('(max-width:640px)').matches; const tierTag = (r) => tag(r.tier === 'main threat' ? 'c-Blocked' : r.tier === 'contender' ? 'c-Low' : r.tier === 'watch' ? 'c-Medium' : 'k-observed', r.tier);
  // On a phone every nation is one line that opens: eleven nations with all their notes were nine screens.
  const line = (r) => { const c = ch[r.nation]; const n = r.notes.length, m = formOf(title, r.nation, S.rivals).length; const sum = [n ? L2(`${n} note${n === 1 ? '' : 's'}`, `${n} catatan`) : '', m ? L2(`${m} result${m === 1 ? '' : 's'}`, `${m} hasil`) : ''].filter(Boolean).join(', ') || L2('nothing yet', 'belum ada');
    return `<details class="rv-l"><summary><b>${esc(r.nation)}</b> ${r.tier === 'not assessed' ? '' : tierTag(r)}${c.rosterChanged ? ` ${tag('c-Blocked', 'roster changed')}` : ''} <span class="note"><span data-no-tr>${esc(sum)}</span>${c.last ? `, ${esc(monthDay(c.last.date))}` : ''}</span></summary>${r.tierBy ? `<p class="note">${esc(r.tierBy)}: ${esc(r.tierWhy)}</p>` : ''}${n ? `<div>${firstOf(r.notes, 3, noteLine)}</div>` : ''}${m ? formCell(r).replace(/^<td>/, '<div>').replace(/<\/td>$/, '</div>') : ''}${S.mode === 'demo' ? '' : `<p><button class="linkbtn" type="button" data-card="${esc(title)}|${esc(r.nation)}">Opponent card</button></p>`}</details>`; };
  return `<div class="panel"><h2>Competitors — ${esc(title)}</h2>${evSwitch(evs, ev.id)}
    <p class="note" data-no-tr>${esc(evFrom(ev))} ${esc(L2(`${B.covered} with notes. Threat tiers are staff judgements with a reason, never computed.`, `${B.covered} dengan catatan. Tier ancaman adalah penilaian staf dengan alasan, tidak pernah dihitung.`))}</p>
    <div class="drseg" role="group" aria-label="Sort"><button type="button" data-comp-sort="tier" aria-pressed="${!recent}">By threat tier</button><button type="button" data-comp-sort="recent" aria-pressed="${recent}">Latest change first</button></div>
    ${shown.length && phone ? `<div class="rv-ls">${shown.map(line).join('')}</div>` : shown.length ? `<div class="tw"><table class="comp-t text"><thead><tr><th>Nation</th><th>Staff tier</th>${many ? '<th class="n">Titles entered</th>' : ''}<th>Last change</th><th>What we know</th><th>Recent results</th></tr></thead><tbody>
      ${shown.map((r) => { const c = ch[r.nation]; return `<tr><td><b>${esc(r.nation)}</b>${c.rosterChanged ? `<br>${tag('c-Blocked', 'roster changed')}` : ''}${S.mode === 'demo' ? '' : `<br><button class="linkbtn small" type="button" data-card="${esc(title)}|${esc(r.nation)}">Opponent card</button>`}</td><td>${tierTag(r)}${r.tierBy ? `<br><span class="note">${esc(r.tierBy)}: ${esc(r.tierWhy)}</span>` : ''}</td>${many ? `<td class="n">${r.multi}</td>` : ''}
        <td class="note">${c.last ? `${esc(monthDay(c.last.date))}<br>${esc(CHANGE_LABEL[c.last.what])}` : '—'}</td>
        ${r.notes.length ? `<td>${firstOf(r.notes, 3, noteLine)}</td>` : '<td class="nil"><span class="note">Nothing yet</span></td>'}${formCell(r)}</tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">No nation assessed yet.</p>'}
    ${big ? `<details><summary class="note" data-no-tr>${esc(L2(`All ${B.field} nations`, `Semua ${B.field} negara`))}</summary><p class="note" data-no-tr>${B.rows.map((r) => esc(nationLabel(r.nation))).join(', ')}</p></details>` : ''}
    ${S.mode === 'demo' ? '' : `<div class="acts"><details id="rvD-${fid}"${np ? ' open' : ''}><summary class="btn">Add a note or set a tier</summary><div class="form">
      <label class="field" for="rvN-${fid}">Nation<select id="rvN-${fid}">${nationOpts(title, np?.nation || '')}</select></label>
      <label class="field" for="rvK-${fid}">Kind<select id="rvK-${fid}"><option value="observed">Observed</option><option value="hypothesis" ${np ? 'selected' : ''}>Hypothesis</option></select></label>
      <label class="field wide" for="rvS-${fid}">Source<input type="text" id="rvS-${fid}" placeholder="VOD link, Liquipedia page, scrim" value="${esc(np?.source || '')}"></label>
      <label class="field" for="rvB-${fid}">By<input type="text" id="rvB-${fid}" value="${esc(STAFF.find((x) => x.id === S.me)?.name || '')}"></label></div>
      <label class="field" for="rvT-${fid}">Note<textarea rows="2" id="rvT-${fid}" placeholder="Roster, style, draft habits, recent results">${esc(np?.note || '')}</textarea></label>
      <div class="toolbar"><button class="btn primary" type="button" data-rival-note="${esc(title)}">Save note</button></div>
      <div class="form"><label class="field" for="tiT-${fid}">Tier<select id="tiT-${fid}">${TIERS.map((t) => `<option>${t}</option>`).join('')}</select></label><label class="field wide" for="tiW-${fid}">Why (required)<input type="text" id="tiW-${fid}"></label></div>
      <div class="toolbar"><button class="btn" type="button" data-rival-tier="${esc(title)}">Set tier for selected nation</button><span class="msg" id="rvMsg-${fid}"></span></div></details>${resultsEditor(title)}</div>`}</div>${fieldFormPanel(title, ev)}${vodPanel(title)}`;
}
function scrimsPanel(title) {
  // V1.27: a session idea handed over from a Brainstorm session (one-shot pre-fill of the plan form).
  const pf = S.planPrefill?.[title] || null; if (pf) delete S.planPrefill[title];
  const Sm = scrimSummary(S.scrims, title, localDay());
  const objs = S.cycle.filter((o) => o.title === title && ['accepted', 'modified'].includes(o.status));
  const fid = sid(title);
  const owner = STAFF.find((x) => x.id === S.me)?.name || '';
  const objName = (id) => S.cycle.find((o) => o.id === id)?.rec.problem || id;
  const card = (sc) => `<div class="obj"><header><div><span class="note">${esc(sc.date)}${sc.time ? ` ${esc(sc.time)}` : ''} · ${esc(sc.kind)}${sc.format ? ` · ${esc(sc.format)}` : ''} · owner ${esc(sc.owner)}</span><h3>${sc.partner ? `vs ${esc(sc.partner)}` : esc(sc.kind)}${sc.result?.score ? ` <span class="score">${esc(sc.result.score)}</span>` : ''}${sc.mirrors ? ` <span class="note">(stand-in for ${esc(sc.mirrors)})</span>` : ''}</h3></div>${tag(sc.status === 'done' ? 'v-same' : sc.status === 'cancelled' ? 'c-Blocked' : sc.date < localDay() ? 'c-Low' : 't-plain', sc.status === 'planned' && sc.date < localDay() ? 'not logged' : sc.status)}</header>
    ${sc.focus ? `<p><b>Focus:</b> ${esc(sc.focus)}${sc.drill ? ` <span class="note">· Drill: ${esc(sc.drill)}</span>` : ''}${sc.measure ? ` <span class="note">· Check: ${esc(sc.measure)}</span>` : ''}</p>` : ''}
    ${(sc.blocks || []).length ? `<ol class="note">${sc.blocks.map((b) => `<li><b>${esc(b.name)}</b> · ${b.minutes} min · ${esc(b.objective)} <i>(${esc(b.criterion)})</i></li>`).join('')}</ol><p class="note">${blocksMinutes(sc.blocks)} min of drills</p>` : ''}
    ${sc.dailyReport ? `<p data-no-tr>${esc(sc.dailyReport.objective)}</p><a href="${esc(dailyLink('session', sc.id))}">${dailyLabel('Open session report')}</a>` : sc.objectives?.length ? `<p class="note">Practising: ${sc.objectives.map((id) => esc(objName(id))).join('; ')}</p>` : ''}
    ${S.mode === 'live' && sc._version && canAddDailyReport(sc, HUB_USER) ? `<a href="${esc(dailyLink('session', sc.id))}">${dailyLabel('Add daily report')}</a>` : ''}
    ${!sc.result && sc.status === 'planned' && S.mode !== 'demo' && GAME_SPEC[title] && begun(sc) ? `<div class="toolbar"><button class="btn primary" type="button" data-rp-from-scrim="${esc(sc.id)}">Log the result (scrim report)</button></div>` : ''}
    ${sc.result ? `<p>${[sc.result.matchIds.length ? `matches ${sc.result.matchIds.map(esc).join(', ')}` : '', esc(sc.result.notes || sc.result.cancelledWhy)].filter(Boolean).join(' · ')} <span class="note">Logged by ${esc(sc.result.by)}</span></p>` : S.mode === 'demo' ? '' : `<details><summary class="linkbtn">Did not take place?</summary><div class="form">
      <label class="field" for="scN-${sc.id}">Why (optional)<input type="text" id="scN-${sc.id}"></label></div>
      <div class="toolbar"><button class="btn" type="button" data-scrim-cancel="${esc(sc.id)}">Mark as cancelled</button><span class="msg" id="scMsg-${sc.id}"></span></div></details>`}</div>`;
  const record = HUB_USER && viewParams().get('record');
  if (record) return linkedRecord(title, S.scrims.find((s) => s.title === title && s.id === record), S.scrimLoad, card);
  // V1.65: what is planned stands above the form that plans more; with nothing planned the form comes first.
  const waiting = Sm.overdue.length + Sm.upcoming.length > 0;
  const ahead = `<div class="panel"><h2>Upcoming${Sm.overdue.length ? ' and overdue' : ''}</h2>${waiting ? `<div class="cols tight">${[...Sm.overdue, ...Sm.upcoming].map(card).join('')}</div>` : '<p class="empty">Nothing planned.</p>'}</div>`;
  return `<div class="panel"><h2>Scrims &amp; practice — ${esc(title)}</h2>${dailyEntry(title)}
    <div class="stats"><div class="stat"><span class="k">Planned</span><span class="v">${Sm.upcoming.length}</span></div><div class="stat"><span class="k">Overdue to log</span><span class="v">${Sm.overdue.length}</span></div><div class="stat"><span class="k">Done, last 7 days</span><span class="v">${Sm.last7}</span></div>
    <div class="stat"><span class="k">Done with an objective</span><span class="v">${Sm.done.length ? `${Sm.withObjective}/${Sm.done.length}` : '—'}</span></div><div class="stat"><span class="k">Rivals practised against (stand-ins)</span><span class="v">${Sm.mirrored.length}</span></div></div>
    <details class="howto"><summary>How to read this</summary><p class="note">Attach accepted objectives to a scrim; logging its result also logs a session on each of them. Use "stand-in for" when a sparring partner plays like a rival nation.</p></details></div>
  ${waiting ? ahead : ''}
  ${S.mode !== 'demo' && FEAT.ai && FEAT.aiPlan && PLATFORM?.ai ? planSuggestPanel(title, fid) : ''}
  ${S.mode === 'demo' ? '' : `<div class="panel"><h2>Plan a session</h2><div class="form pairs">
    <label class="field" for="spD-${fid}">Date<input type="date" id="spD-${fid}" value="${today()}"></label><label class="field" for="spTm-${fid}">Time<input type="text" id="spTm-${fid}" placeholder="19:00 WIB"></label>
    <label class="field" for="spK-${fid}">Kind<select id="spK-${fid}">${SCRIM_KINDS.map((k) => `<option value="${esc(k)}">${dailyLabel(k)}</option>`).join('')}</select></label>
    <label class="field" for="spF-${fid}">Format<select id="spF-${fid}"><option value=""></option>${formatsOf(title).map((k) => `<option ${k === 'Lobby (BR)' ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="field" for="spP-${fid}">Sparring partner<input type="text" id="spP-${fid}" placeholder="Team name" list="pbList-${fid}"></label><datalist id="pbList-${fid}">${S.partners.filter((p) => p.title === title).map((p) => `<option value="${esc(p.name)}">${esc(p.level)}${p.resembles ? ` · like ${esc(p.resembles)}` : ''}</option>`).join('')}</datalist>
    <label class="field wide" for="spFo-${fid}">Focus of the session (optional)<input type="text" id="spFo-${fid}" maxlength="200" placeholder="e.g. Vision before lord" value="${esc(pf?.focus || '')}"></label>
    <label class="field wide" for="spDr-${fid}">Drill (optional)<input type="text" id="spDr-${fid}" maxlength="300" value="${esc(pf?.drill || '')}"></label>
    <label class="field wide" for="spMe-${fid}">How we will know it worked (optional)<input type="text" id="spMe-${fid}" maxlength="200"></label></div>
    <details class="more"${owner ? '' : ' open'}><summary>Partner level, stand-in and owner</summary><div class="form">
    <label class="field" for="spL-${fid}">Partner level<select id="spL-${fid}"><option value=""></option><option>Tier 1 international</option><option>Tier 1 domestic</option><option>Tier 2</option><option>Academy / amateur</option></select></label>
    <label class="field" for="spMi-${fid}">Stand-in for (rival nation)<select id="spMi-${fid}">${nationOpts(title, '', '')}</select></label>
    <label class="field" for="spO-${fid}">Owner<input type="text" id="spO-${fid}" value="${esc(owner)}"></label></div></details>
    ${mdSoon(title)?.suggest(title) || ''}${blockRows(fid)}
    ${objs.length ? `<fieldset class="objpick"><legend class="note">Objectives to practise</legend>${objs.map((o) => `<label><input type="checkbox" name="spObj-${fid}" value="${esc(o.id)}"> ${esc(o.rec.problem)}</label>`).join('')}</fieldset>` : '<p class="note">No accepted objective for this title yet: the scrim will be logged without one.</p>'}
    <div class="toolbar"><button class="btn primary" type="button" data-scrim-plan="${esc(title)}">Add to plan</button><span class="msg" id="spMsg-${fid}"></span></div></div>`}
  ${waiting ? '' : ahead}<div class="panel"><h2>Done</h2>${Sm.done.slice(0, 4).map(card).join('') || '<p class="empty">No scrims logged yet.</p>'}
    ${Sm.done.length > 4 ? `<details class="more"><summary>Older sessions (${Math.min(Sm.done.length, 12) - 4})</summary>${Sm.done.slice(4, 12).map(card).join('')}</details>` : ''}
    ${Object.keys(Sm.partners).length ? `<div class="h3">Sparring partners</div><p class="note">${Object.entries(Sm.partners).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<span data-no-tr>${esc(k)}</span> ${v.length}`).join(', ')}</p>` : ''}</div>${partnerPanel(title)}`;
}
// V1.17 next-session plan: the AI suggests one focus from the title's latest reports, findings and objectives.
function planSuggestPanel(title, fid) {
  const sug = S.planSug?.[title];
  const n = S.reports.filter((r) => r.title === title).length;
  return `<div class="panel"><h2>Suggest the next session (AI)</h2>
    <p class="note">Reads the last ${Math.min(n, 10)} scrim report${n === 1 ? '' : 's'} of ${esc(title)}, the pattern findings and accepted objectives, and suggests one focus with a drill and how to check it. It only uses what your staff wrote; you decide.</p>
    <div class="toolbar"><button class="btn" type="button" data-plan-suggest="${esc(title)}" ${n ? '' : 'disabled'}>${sug ? 'Suggest again' : 'Suggest a focus'}</button><span class="msg" id="psMsg-${fid}" role="status"></span></div>
    ${!n ? '<p class="empty">File a scrim report first.</p>' : ''}
    ${sug ? `<div class="obj"><header><div><span class="note">Suggestion · based on ${sug.based_on?.length ? esc(sug.based_on.join(', ')) : 'the reports'}</span><h3>${esc(sug.focus || 'Not enough material yet')}</h3></div>${tag('c-Low', 'suggestion')}</header>
      ${sug.drill ? `<p><b>Drill:</b> ${esc(sug.drill)}</p>` : ''}${sug.measure ? `<p><b>How we will know:</b> ${esc(sug.measure)}</p>` : ''}<p class="note">${esc(sug.why || '')}</p>
      ${sug.alternatives?.length ? `<p class="note">Other options: ${sug.alternatives.map(esc).join(' · ')}</p>` : ''}${(sug.blocks || []).length ? `<ol class="note">${sug.blocks.map((b) => `<li><b>${esc(b.name)}</b> · ${esc(b.minutes)} min · ${esc(b.objective)} <i>(${esc(b.criterion)})</i></li>`).join('')}</ol>` : ''}${feedbackBar('plan', `${title}|${sug.focus || ''}`.slice(0, 120), title)}
      ${sug.focus ? `<div class="toolbar"><button class="btn primary" type="button" data-plan-use="${esc(title)}">Use in the plan below</button></div>` : ''}</div>` : ''}</div>`;
}
// ---------- V1.26 Focus 1: timed drills, drill results, weekly trend ----------
const blocksOfScrim = (id) => (S.scrims.find((x) => x.id === id)?.blocks) || [];
// Drill rows in "Plan a session" (filled by the AI suggestion or typed; the coach edits before "Add to plan").
function blockRows(fid) {
  const pre = S.planBlocks?.[fid] || [];
  return `<details class="more"${pre.length ? ' open' : ''}><summary>Timed drills (optional)</summary>
    <p class="note">Up to ${MAX_BLOCKS} drills, each with its minutes, objective and how we will know it worked. They come back in the scrim report as "met / not met / not tried".</p>
    ${[0, 1, 2, 3].map((i) => { const b = pre[i] || {}; return `<div class="form">
      <label class="field" for="spBn${i}-${fid}">Drill ${i + 1}<input type="text" id="spBn${i}-${fid}" maxlength="80" value="${esc(b.name || '')}"></label>
      <label class="field" for="spBm${i}-${fid}">Minutes<input type="number" inputmode="numeric" min="5" max="180" id="spBm${i}-${fid}" value="${esc(b.minutes || '')}"></label>
      <label class="field" for="spBo${i}-${fid}">Objective<input type="text" id="spBo${i}-${fid}" maxlength="200" value="${esc(b.objective || '')}"></label>
      <label class="field" for="spBc${i}-${fid}">Success criterion<input type="text" id="spBc${i}-${fid}" maxlength="200" value="${esc(b.criterion || '')}"></label><input type="hidden" id="spBf${i}-${fid}" value="${esc(b.factor || '')}"></div>`; }).join('')}</details>`;
}
const readBlocks = (fid) => sessionBlocks([0, 1, 2, 3].map((i) => ({ name: val(`spBn${i}-${fid}`), minutes: val(`spBm${i}-${fid}`), objective: val(`spBo${i}-${fid}`), criterion: val(`spBc${i}-${fid}`), factor: val(`spBf${i}-${fid}`) })));
// In the scrim report: the planned drills of the selected session, a call per drill, and what came back.
function drillsSection(title, fid, dv) {
  const blocks = blocksOfScrim(dv('scrim'));
  const back = cameBack(title, { reports: S.reports, wtags: S.wtags || [], asOf: today() });
  const backLines = [...back.unfixed.map((u) => `Still "No change" on ${u.date}: ${u.adjustment}`), ...back.flagged.map((f) => `Keeps coming back: ${f.label} (${f.n} in 14 days)`), ...back.drillsMissedTwice.map((d) => `Drill not met twice: ${d.name}`)];
  return `${blocks.length ? `<div class="h3">Planned drills</div>${blocks.map((b, i) => `<div class="form"><label class="field" for="rp-${fid}-dr${i}">${esc(b.name)} <span class="note">(${b.minutes} min · ${esc(b.criterion)})</span><select id="rp-${fid}-dr${i}"><option value="">—</option>${DRILL_MET.map((m) => `<option value="${m}" ${dv(`dr${i}`) === m ? 'selected' : ''}>${esc(m === 'yes' ? 'met' : m === 'no' ? 'not met' : m)}</option>`).join('')}</select></label></div>`).join('')}` : ''}
    ${backLines.length ? `<p class="note"><b>Compared with earlier sessions:</b> ${backLines.map(esc).join(' · ')}</p>` : ''}`;
}
// Trends tab: the weekly trend per title, computed; the AI may draft the wording; a coach approves before copying.
function weeklyPanel(title) {
  const w = weeklyTrend(title, { reports: S.reports, wtags: S.wtags || [], asOf: today() }); const fid = sid(title);
  const draft = S.weekly?.[title]; const ok = S.weeklyOk?.[title];
  return `<div class="panel"><h2>Weekly trend — ${esc(title)}</h2>
    <p class="note">Last 14 days against the 14 before, from scrim reports, weakness labels and drill results. ${w.lowSample ? `Small sample (${w.reports} report(s)): early signs only.` : `${w.reports} report(s).`}</p>
    <div class="lines" data-no-tr>${weeklyText(w, S.lang).split('\n').map((l) => `<p>${esc(S.lang === 'id' ? l : plural(l))}</p>`).join('')}</div>
    ${practiceAiOn() ? `<div class="toolbar"><button class="btn" type="button" data-wk-draft="${esc(title)}">${draft ? 'Draft again (AI)' : 'Draft the wording (AI)'}</button><span class="msg" id="wkMsg-${fid}" role="status"></span></div>` : ''}
    ${draft ? `<div class="obj"><header><div><span class="note">AI draft · every number comes from the trend above</span><h3>${esc(draft.headline || '')}</h3></div>${tag(ok ? 'c-Verified' : 'c-Low', ok ? 'approved' : 'draft')}</header>
      <ul class="plain">${(draft.lines || []).map((l) => `<li>${esc(l.text)} <span class="note">— ${esc((l.sources || []).join(', '))}</span></li>`).join('')}</ul>
      ${draft.practise_next?.length ? `<p><b>Practise next:</b> ${draft.practise_next.map(esc).join(' · ')}</p>` : ''}
      ${draft.dropped ? `<p class="note">${draft.dropped} line(s) left out: a number not in the trend.</p>` : ''}${feedbackBar('weekly', `${title}|${w.to}`, title)}
      <div class="toolbar">${ok ? `<button class="btn" type="button" data-wk-copy="${esc(title)}">Copy for the staff group</button>` : `<button class="btn primary" type="button" data-wk-ok="${esc(title)}">Approve</button>`}</div></div>` : ''}</div>`;
}
const OBS_TITLES = follow(['MLBB', 'MLBB Women', 'eFootball', 'CS2', 'CS2 Women', 'Dota 2', 'PUBG Mobile']);
function observationForm(defTitle) {
  return `<div class="form"><label class="field" for="obT">Title<select id="obT">${OBS_TITLES.map((t) => `<option ${t === defTitle ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="field" for="obBy">Observed by<input type="text" id="obBy" list="staffNames" value="${esc(STAFF.find((x) => x.id === S.me)?.name || '')}"></label>
    <label class="field wide" for="obSrc">Source<input type="text" id="obSrc" placeholder="Scrim ID, VOD link, match"></label>
    <label class="field" for="obN">Games it is based on<input type="number" id="obN" min="1" placeholder="e.g. 4"></label>
    <label class="field" for="obK">Kind<select id="obK"><option value="observed">Observed (in games)</option><option value="hypothesis">Hypothesis (needs checking)</option></select></label>
    <label class="field" for="obC">Roster context<select id="obC"><option value="national">National team</option><option value="mixed">Partial roster</option><option value="club">Club games</option></select></label></div>
    <label class="field" for="obO">Observation (the problem)<textarea rows="2" id="obO" placeholder="e.g. Red-side drafts lose the lane-priority heroes in phase 1"></textarea></label>
    <div class="form two"><label class="field" for="obD">Proposed drill<textarea rows="2" id="obD"></textarea></label><label class="field" for="obS">Success criterion (measurable)<textarea rows="2" id="obS"></textarea></label></div>
    <datalist id="staffNames">${STAFF.map((x) => `<option value="${esc(x.name)}"></option>`).join('')}${WEC_TITLES.filter((t) => !/TBD|see WEC/.test(t.coach)).map((t) => `<option value="${esc(t.coach)}"></option>`).join('')}</datalist>
    <div class="toolbar"><button class="btn primary" type="button" id="obSave">Send to review</button><span class="msg" id="obMsg"></span></div>`;
}
// ---------- scrim reports (all titles) ----------
const localToday = localDay;
const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '');
const trendTag = (t) => (t === 'up' ? tag('v-better', 'improving') : t === 'down' ? tag('v-worse', 'slipping') : t === 'steady' ? tag('v-same', 'steady') : '');
// V1.36: scrim reports can be edited; the database keeps every earlier version (record_history).
const canEditReport = (r) => S.mode !== 'demo' && (!HUB_USER || HUB_USER.roles.some((x) => ['admin', 'head_coach', 'assistant_coach'].includes(x)) || r.by === (HUB_USER?.name || meName()));
const fmtWib = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? String(at || '') : `${d.toLocaleString(S.lang === 'id' ? 'id-ID' : 'en-GB', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} WIB`; };
async function loadRpHist(force = false) {
  if (!S.db?.history || (!force && Date.now() - (S.rpHistAt || 0) < 60000)) return;
  S.rpHistAt = Date.now();
  try { S.rpHist = await S.db.history('scrim_reports'); render(); } catch { /* history not available yet */ }
}
function scrimEditBar(r) {
  const h = historyOf(S.rpHist || [], r.id, 'scrim'); const last = h.at(-1);
  if (!h.length && !canEditReport(r)) return '';
  return `<div class="toolbar">${h.length ? `<button type="button" class="linkbtn" data-rp-hist="${esc(r.id)}">${tag('c-Medium', `Edited ${h.length}× · last by ${last.by || '—'}, ${fmtWib(last.at)}`)}</button>` : ''}${canEditReport(r) ? `<button type="button" class="btn" data-rp-edit="${esc(r.id)}">Edit</button>` : ''}</div>`;
}
function rpHistOverlay() {
  if (!S.rpHistFor) return '';
  const r = S.reports.find((x) => x.id === S.rpHistFor); const h = historyOf(S.rpHist || [], S.rpHistFor, 'scrim');
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="rpHistT"><div class="overlay-box">
    <div class="overlay-head"><b id="rpHistT">Edit history</b><button type="button" class="linkbtn" data-rp-histx="1" aria-label="Close">✕</button></div>
    ${r ? `<p class="note">${esc(r.date)} · vs <span data-no-tr>${esc(r.partner)}</span> · <span data-no-tr>${esc(r.by)}</span></p>` : ''}
    ${[...h].reverse().map((e) => `<div class="hist"><p class="note">${esc(fmtWib(e.at))} · <span data-no-tr>${esc(e.by || '—')}</span></p>
      ${e.changes.map((c) => `<p>${esc(c.field)}: ${c.before ? `<s class="note" data-no-tr>${esc(c.before)}</s> → ` : '<span class="note">(empty)</span> → '}<span data-no-tr>${esc(c.after || '—')}</span></p>`).join('')}</div>`).join('')}
    ${r ? `<div class="hist"><p class="note">${esc(fmtWib(r.createdAt))} · <span data-no-tr>${esc(r.by)}</span></p><p class="note">Report created</p></div>` : ''}
    <p class="note">Recorded by the database at every save: it cannot be changed or deleted.</p></div></div>`;
}
// The report's values as the form's draft (for editing).
function reportDraft(r) {
  const R = r.result || {}; const pts = R.mode === 'points';
  return { date: r.date, time: r.time || '', by: r.by, partner: r.partner, level: r.partnerLevel || '', format: r.format || '', roster: r.roster || '', scrim: r.scrimId || '',
    won: pts ? '' : String(R.won ?? ''), lost: pts ? '' : String(R.lost ?? ''), drawn: pts ? '' : (R.drawn ? String(R.drawn) : ''), played: pts ? String(R.played ?? '') : '', points: pts ? String(R.points ?? '') : '',
    avg: pts && R.avgPlacement != null ? String(R.avgPlacement) : '', chicken: pts && R.wins ? String(R.wins) : '', focus: r.focus, progress: String(r.progress || ''), worked: r.worked || '', failed: r.failed || '',
    min: String(r.minutes || ''), eff: String(r.effort || ''), detail: r.detail || '', players: r.playerNotes || '', adjust: r.adjust || '', vod: r.vod || '', fix: r.fixCheck || '', rows: JSON.stringify((r.rows || []).map((x, i) => { const m = rowMoments(r, i + 1, S.rivals); return Object.keys(m).length ? { ...x, m } : x; })), comp: r.comp || '', at: new Date().toISOString() };
}
// One day of the list in words: "1 session, 45 points in 5 matches, plan 4/5".
function dayLine(d, spec) {
  const race = spec.unit === 'races'; const one = d.played === 1; const res = spec.mode === 'points' ? L2(`${d.points} points in ${d.played} ${race ? (one ? 'race' : 'races') : one ? 'match' : 'matches'}`, `${d.points} poin dalam ${d.played} ${race ? 'balapan' : 'match'}`) : `${d.won}-${d.lost}${d.drawn ? `-${d.drawn}` : ''}`;
  return [L2(`${d.n} session${d.n > 1 ? 's' : ''}`, `${d.n} sesi`), res, d.progress != null ? L2(`plan ${d.progress}/5`, `rencana ${d.progress}/5`) : ''].filter(Boolean).join(', ');
}
function reportCard(r) {
  const spec = GAME_SPEC[r.title];
  const pl = PROGRESS.find(([n]) => n === r.progress)?.[1] || '';
  const L = (x) => (S.lang === 'id' ? trId(x) ?? x : x); const typed = r._entered?.by && r._entered.by !== r.by ? r._entered : null;
  const head = [`${niceDay(r.date, S.lang)}${r.time ? ` ${r.time}` : ''}`, L(r.format || ''), L(r.roster || ''), L2(`written by ${r.by}`, `ditulis ${r.by}`), typed ? L2(`entered by ${typed.by} on ${niceDay(localDay(new Date(typed.at)), 'en')}, ${clockAt(typed.at)}`, `dimasukkan ${typed.by} pada ${niceDay(localDay(new Date(typed.at)), 'id')}, ${clockAt(typed.at)}`) : ''].filter(Boolean).join(', ');
  return `<div class="obj"><header><div><span class="note" data-no-tr>${esc(head)}</span><h3>vs ${esc(r.partner)}${r.partnerLevel ? ` <span class="note">(${esc(r.partnerLevel)})</span>` : ''}</h3></div>${r.progress != null ? tag(r.progress >= 4 ? 'c-Verified' : r.progress <= 2 ? 'c-Blocked' : 'c-Low', `Plan ${r.progress}/5`) : ''}</header>
    <p><b>${esc(resultText(r.result))}</b>${r.minutes || r.effort ? ` · <span data-no-tr>${esc(ldUi().short(r))}</span>` : ''}${r.focus || pl ? ` · <span class="note">${[r.focus ? `Practised: ${esc(r.focus)}` : '', pl ? esc(pl) : ''].filter(Boolean).join(' · ')}</span>` : ''}</p>${r.rows?.length ? rgUi().rows(r) : ''}${r.ties ? `<p class="note">${esc(tiesText(r.ties))}</p>` : ''}${r.comp ? `<p class="note">${esc(r.comp === 'yes' ? 'Played on competitive settings.' : 'Not played on competitive settings.')}</p>` : ''}
    ${r.worked ? `<p><b>Worked:</b> ${esc(r.worked)}</p>` : ''}${r.failed ? `<p><b>Failed:</b> ${esc(r.failed)}</p>` : ''}
    ${r.detail ? `<p><b>${esc(spec.detail)}:</b> ${esc(r.detail)}</p>` : ''}${r.playerNotes ? `<p><b>Player notes:</b> ${esc(r.playerNotes)}</p>` : ''}
    ${r.prevAdjust ? `<p class="note"><b>Last adjustment</b> (${esc(r.prevAdjust)}): ${esc(r.fixCheck || 'not checked')}</p>` : ''}
    <p class="rpnext"><b>Next session:</b> ${esc(r.adjust)}</p>${capUi().reportGames(r)}${mdSoon(r.title)?.videos(r) || ''}${safeUrl(r.vod) ? `<p class="note">VOD: <a href="${esc(safeUrl(r.vod))}" target="_blank" rel="noopener">${esc(r.vod)}</a></p>` : r.vod ? `<p class="note">VOD: ${esc(r.vod)}</p>` : ''}
    ${FEAT.coachAi ? coUi().afterNote(r) : ''}${scrimEditBar(r)}
    ${(r.notes || []).map((n) => `<p class="note">Correction ${esc(Number.isNaN(Date.parse(n.at)) ? String(n.at || '').slice(0, 10) : localDay(new Date(n.at)))} — ${esc(n.by)}: ${esc(n.text)}</p>`).join('')}
    ${S.mode === 'demo' ? '' : `<details><summary class="note">Add a correction</summary><label class="field" for="rpN-${r.id}">Correction or follow-up<textarea rows="2" id="rpN-${r.id}" placeholder="e.g. Score was 2-0, not 2-1"></textarea></label>
      <div class="toolbar"><button class="btn" type="button" data-report-note="${esc(r.id)}">Add note</button><span class="msg" id="rpNMsg-${r.id}"></span></div></details>`}</div>`;
}

// ---------- scrim report trends: two small charts, one measure each (no dual axis) ----------
// V1.63: the caption says the latest day's numbers, and those of the day you point at or tap (showDay below).
function trendSvg({ days, values, kind, min = 0, max, ticks, fmt, label, tip, head = '', wide = false }) {
  const W = wide && window.innerWidth >= 1000 ? 480 : 320, H = 132, L = 38, R = 6, T = 10, B = 22, iw = W - L - R, ih = H - T - B, n = days.length, band = iw / n;
  const y = (v) => T + ih - ((v - min) / (max - min)) * ih; const x = (i) => L + band * i + band / 2;
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="tg"/><text x="${L - 5}" y="${y(v) + 3.5}" class="tl" text-anchor="end">${fmt(v)}</text>`).join('');
  const xl = (n <= 5 ? days.map((d, i) => i) : [0, Math.floor((n - 1) / 2), n - 1]).map((i) => `<text x="${x(i)}" y="${H - 6}" class="tl" text-anchor="${i === n - 1 ? 'end' : 'middle'}"${i === n - 1 ? ` dx="${Math.min(12, band / 2)}"` : ''}>${days[i]}</text>`).join('');
  let marks = '';
  if (kind === 'bar') {
    const w = Math.max(4, band * 0.62);
    marks = values.map((v, i) => {
      if (v == null) return '';
      const x0 = x(i) - w / 2, y0 = y(v), base = T + ih, r = Math.min(4, w / 2, base - y0);
      const d = r > 0 ? `M${x0},${base}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + w - r}Q${x0 + w},${y0} ${x0 + w},${y0 + r}V${base}Z` : `M${x0},${base}H${x0 + w}V${base - 1}H${x0}Z`;
      return `<g class="tm"><rect x="${L + band * i}" y="${T}" width="${band}" height="${ih}" class="th"/><path d="${d}" class="tb"/><title>${esc(tip(i))}</title></g>`;
    }).join('');
  } else {
    const pts = values.map((v, i) => (v == null ? null : [x(i), y(v)]));
    const segs = []; let cur = [];
    for (const p of pts) { if (p) cur.push(p); else if (cur.length) { segs.push(cur); cur = []; } }
    if (cur.length) segs.push(cur);
    marks = segs.filter((sg) => sg.length > 1).map((sg) => `<polyline points="${sg.map((p) => p.join(',')).join(' ')}" class="tline"/>`).join('')
      + pts.map((p, i) => (p ? `<g class="tm"><rect x="${L + band * i}" y="${T}" width="${band}" height="${ih}" class="th"/><circle cx="${p[0]}" cy="${p[1]}" r="4" class="tdot"/><title>${esc(tip(i))}</title></g>` : '')).join('');
  }
  const last = values.findLastIndex((v) => v != null);
  return `<figure class="trend"><figcaption>${head || `<span>${esc(label)}</span>`}<span class="tv">${last < 0 ? '' : esc(tip(last))}</span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}<line x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}" class="ta"/>${marks}${xl}</svg></figure>`;
}
function showDay(target) {
  const g = target?.closest?.('.trend .tm'); if (!g || g.classList.contains('at')) return; const fig = g.closest('.trend');
  fig.querySelectorAll('.tm.at').forEach((x) => x.classList.remove('at')); g.classList.add('at'); fig.querySelector('.tv').textContent = g.querySelector('title')?.textContent || '';
}
function reportTrends(title) {
  const t0 = localToday(); const days = Array.from({ length: 14 }, (_, i) => shiftDay(t0, i - 13));
  const byDate = Object.fromEntries(reportDays(S.reports, title).map((d) => [d.date, d]));
  if (!days.some((d) => byDate[d])) return '';
  const pts = GAME_SPEC[title].mode === 'points';
  const res = days.map((d) => { const r = byDate[d]; if (!r) return null; if (pts) return r.points; const n = r.won + r.lost + r.drawn; return n ? Math.round((r.won / n) * 100) : null; });
  const prog = days.map((d) => byDate[d]?.progress ?? null);
  const maxPts = Math.max(10, ...res.filter((v) => v != null)); const step = Math.ceil(maxPts / 2 / 10) * 10;
  const tipRes = (i) => { const r = byDate[days[i]]; return pts ? `${days[i]}: ${r.points} pts in ${r.played} ${GAME_SPEC[title].unit}, ${r.n} session(s)` : `${days[i]}: ${r.won}-${r.lost}${r.drawn ? `-${r.drawn}` : ''} (${res[i]}%), ${r.n} session(s)`; };
  return `<div class="panel"><h2>Last 14 days</h2><div class="trends">
    ${trendSvg({ days, values: res, kind: 'bar', max: pts ? step * 2 : 100, ticks: pts ? [0, step, step * 2] : [0, 50, 100], fmt: (v) => (pts ? `${v}` : `${v}%`), label: pts ? 'Points by day' : `Win rate by day (${GAME_SPEC[title].unit} won)`, tip: tipRes })}
    ${!prog.some((v) => v != null) ? '' : trendSvg({ days, values: prog, kind: 'line', min: 1, max: 5, ticks: [1, 3, 5], fmt: (v) => `${v}`, label: 'Plan followed by day (1–5)', tip: (i) => `${days[i]}: plan followed ${prog[i]}/5 (average of ${byDate[days[i]].n} report(s))` })}
    ${ldUi().dayChart(title, days)}</div><p class="note">Point at or tap a day for its numbers. Days without a report are left empty.</p></div>`;
}

// ---------- V1.16 Trends (src/core/trends.js): weekly, team and players, with a fair "is it moving?" verdict ----------
const VERDICT_TAG = { better: ['v-better', 'Better'], worse: ['v-worse', 'Worse'], 'no clear change': ['v-same', 'No clear change'], 'not enough data': ['v-none', 'Not enough data'] };
const verdictTag = (v) => { const [cls, label] = VERDICT_TAG[v] || ['v-none', v]; return tag(cls, S.lang === 'id' ? (trId(label) ?? label) : label); };
const trFmt = (m, v) => (v == null ? '—' : m.type === 'prop' ? `${Math.round(v * 100)}%` : `${round(v, 1)}`);
function trendChart(m, W) {
  const prop = m.type === 'prop'; const vals = m.values.map((v) => (v == null ? null : prop ? Math.round(v * 100) : round(v, 2)));
  const have = vals.filter((v) => v != null);
  const [min, max] = prop ? [0, 100] : m.key === 'plan' ? [1, 5] : [0, Math.max(1, Math.ceil(Math.max(...have, 0) * 1.15))];
  const ticks = prop ? [0, 50, 100] : m.key === 'plan' ? [1, 3, 5] : [0, round(max / 2, 1), max];
  return trendSvg({ days: W.map((w) => w.to), values: vals, kind: 'line', min, max, ticks, fmt: (v) => (prop ? `${v}%` : `${v}`), label: m.label, wide: true, head: `<b>${esc(m.label)} ${verdictTag(m.verdict)}</b>`,
    tip: (i) => `${W.by === 'day' ? W[i].to : `Week ${W[i].from} to ${W[i].to}`}: ${trFmt(m, m.values[i])} (${m.counts[i]} value${m.counts[i] === 1 ? '' : 's'})` });
}
const periodLabel = (n) => (n === 1 ? 'Last 1 week' : `Last ${n} weeks`);
// V1.31 CS2: the Active Duty pool over the chosen period, and maps not practised for 14 days.
function mapPoolPanel(title, W) {
  const c = W.compare; const P = mapPool(S.reports, title, { from: c.from, to: c.to, asOf: today() });
  const idle = P.filter((m) => m.idle).map((m) => m.map);
  return `<div class="panel"><h2>Map pool</h2>${idle.length ? banner('warn', `<div><b>Not practised in the last 14 days:</b> ${esc(idle.join(', '))}</div>`) : '<p class="note">Every Active Duty map was practised in the last 14 days.</p>'}
    <div class="tw"><table><thead><tr><th>Map</th><th class="n">Maps played</th><th class="n">Won-lost</th><th class="n">Rounds for-against</th><th>Last played</th></tr></thead><tbody>
    ${P.map((m) => `<tr><td><b>${esc(m.map)}</b></td><td class="n">${m.played || '—'}</td><td class="n">${m.played ? `${m.won}-${m.lost}` : '—'}</td><td class="n">${m.played ? `${m.roundsFor}-${m.roundsAgainst}` : '—'}</td><td>${m.last ? esc(m.last) : '<span class="note">never</span>'}</td></tr>`).join('')}</tbody></table></div>
    <details class="howto"><summary>How to read this</summary><p class="note">From the per-map results in the scrim reports, ${esc(c.from)} to ${esc(c.to)}. Few maps are a small sample: read win-loss as a hint.</p></details></div>`;
}
function trendsPage(title) {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Trends use operational records only.</p></div>`;
  const n = TR_PERIODS.includes(S.trWeeks) ? S.trWeeks : 4; const W = trendPeriod(today(), n);
  let pubgm = null;
  if (title === 'PUBG Mobile') { const d = pubgmData(); pubgm = { rows: d.rows, team: d.team, points: (r) => d.sc.total(r) }; }
  const team = teamTrends(title, { reports: S.reports, pubgm, games: readGameOf(title) === 'efootball' && FEAT.capture ? latestGames((S.games || []).filter((g) => g.title === title)) : [] }, W);
  const perPlayer = !!gameOf(title) || readGameOf(title) === 'cs2'; const games = perPlayer && FEAT.capture ? latestGames((S.games || []).filter((g) => g.title === title)) : [];
  const players = playerTrends(games, W);
  const changes = S.cycle.filter((o) => o.title === title).flatMap((o) => (o.reviews || []).filter((r) => ['accepted', 'modified'].includes(r.decision) && dayAt(r.at) >= W[0].from).map((r) => ({ at: String(r.at).slice(0, 10), what: o.rec?.problem || o.id, drill: o.objective?.drill || '' })))
    .sort((a, b) => a.at.localeCompare(b.at));
  const versus = (m) => `<p class="note">this period ${trFmt(m, m.after)} (${m.nAfter}) vs ${trFmt(m, m.before)} (${m.nBefore}) the ${n === 1 ? 'week' : `${n} weeks`} before</p>`;
  return `<div class="panel"><div class="lead">${esc(title)}: <em>trends</em></div>
    <p>Is practice turning into improvement? ${W.by === 'day' ? 'Day by day' : 'Week by week'} from scrim reports${perPlayer ? ', confirmed scrim games (per player)' : ''}${title === 'PUBG Mobile' ? ' and the match log' : ''}. Nothing extra to type.</p>
    <div class="subnav" role="group" aria-label="Period">${TR_PERIODS.map((k) => `<button type="button" data-tr-weeks="${k}" aria-pressed="${k === n}">${periodLabel(k)}</button>`).join('')}</div>
    <p class="note">${esc(W.compare.from)} to ${esc(W.compare.to)}, compared with ${esc(W.compare.prevFrom)} to ${esc(W.compare.prevTo)}.</p>
    ${S.reportLoad === 'error' ? banner('block', '<div>Scrim reports could not be loaded: these trends are incomplete.</div>') : ''}
    <details class="howto"><summary>How to read this</summary><p class="note">"Better" or "Worse" only when this period differs from the period before by more than chance (95% interval), with at least ${TR_MIN} games or reports on each side. Partner strength changes week to week: read a change against who you played (Scrim reports). It shows a change in practice numbers, not in tournament chances.</p></details></div>
  ${team.length ? `<div class="panel"><h2>Team</h2><div class="trendgrid">${team.map((m) => `<div class="trendrow">${trendChart(m, W)}${versus(m)}</div>`).join('')}</div></div>`
    : `<div class="panel"><h2>Team</h2><p class="empty">No scrim reports in this period yet. File reports under Scrim reports and the lines appear here.</p></div>`}
  ${ldUi().panel(title)}
  ${rowKind(title) === 'cs' ? mapPoolPanel(title, W) : ''}
  ${perPlayer ? `<div class="panel"><h2>Players</h2>${players.length ? `<div class="tw"><table><thead><tr><th>Player</th><th>Per game</th>${W.map((w) => `<th class="n">${esc(w.to)}</th>`).join('')}<th>Change</th></tr></thead><tbody>
      ${players.flatMap((p) => p.measures.map((m, i) => `<tr>${i ? '<td></td>' : `<td><b data-no-tr>${esc(nameLabel(title, p.player))}</b><br><span class="note">${p.games} game${p.games === 1 ? '' : 's'}</span></td>`}<td>${esc(m.label)}${m.better === 'down' ? ' <span class="note">(lower is better)</span>' : ''}</td>${m.values.map((v, k) => `<td class="n" title="${m.counts[k]} game(s)">${trFmt(m, v)}</td>`).join('')}<td>${verdictTag(m.verdict)}</td></tr>`)).join('')}</tbody></table></div>
      <details class="howto"><summary>How to read this</summary><p class="note">From coach-confirmed scrim games only (screenshot capture or typed in). ${W.by === 'day' ? 'Daily' : 'Weekly'} averages per game; stand-ins are left out.</p></details>`
    : `<p class="empty">No confirmed scrim games in this period. Add games to a scrim report (screenshot or by hand) to see each player's line.</p>`}</div>` : ''}
  <div class="panel"><h2>What the staff changed in this period</h2>${changes.length ? `<ul class="plain">${changes.map((c) => `<li><b>${esc(c.at)}</b> accepted: ${esc(c.what)}${c.drill ? ` <span class="note">— drill: ${esc(c.drill)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="empty">No objective accepted in this period.</p>'}
    <details class="howto"><summary>How to read this</summary><p class="note">Read the lines against these dates: a change after an objective started is a hint, not proof, that the practice worked.</p></details></div>`;
}
for (const [view, title] of [['dota-trends', 'Dota 2'], ['pubgm-trends', 'PUBG Mobile']]) V[view] = () => trendsPage(title) + weeklyPanel(title);
for (const [view, title] of [['dota-weak', 'Dota 2'], ['pubgm-weak', 'PUBG Mobile']]) V[view] = () => coUi().weaknessPage(title) + ownVodPanel(title);

// V1.46 "What repeats": weakness labels that came back in the last 14 days, each with the reports behind it.
// Shown on the Scrim reports page only when a label appears in 2 or more reports, so an empty week adds nothing.
function repeatsPanel(title) {
  if (!FEAT.coachAi || S.mode === 'demo') return '';
  const rows = weaknessCounts(S.wtags || [], title, localToday(), 14).filter((w) => w.n >= 2).slice(0, 4); if (!rows.length) return '';
  const inCycle = new Set(S.cycle.filter((o) => o.title === title && !['retired', 'rejected'].includes(o.status)).map((o) => o.rec?.problem));
  const rep = (id) => S.reports.find((r) => r.id === id);
  return `<div class="panel"><h2>What repeats (last 14 days)</h2>
    <p class="note">From the labels on what failed in your reports. Open a line to see the reports behind it.</p>
    ${rows.map((w) => `<details><summary><b>${esc(w.tag)}</b> <span data-no-tr>· ${esc(L2(`${w.n} reports`, `${w.n} laporan`))} <span class="note">(${esc(L2(`${w.prev} in the 14 days before`, `${w.prev} di 14 hari sebelumnya`))})</span></span></summary>
      <ul class="plain">${w.reports.map(rep).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date)).map((r) => `<li><span class="note">${esc(r.date)} · vs <span data-no-tr>${esc(r.partner)}</span></span><br><span data-no-tr>${esc(r.failed || r.adjust || '')}</span></li>`).join('')}</ul>
      ${w.n >= 3 ? (inCycle.has(`Recurring weakness: ${w.tag}`) ? `<p>${tag('c-Medium', 'in the coaching cycle')}</p>` : `<div class="toolbar"><button class="btn" type="button" data-co-weak-propose="${esc(`${title}|${w.tag}`)}">Make it a training focus</button></div>`) : ''}</details>`).join('')}</div>`;
}
// V1.47 inside "My team" of a category workspace: one small sub-menu, and the support staff's lines for this team.
function wsTeamNav(title, here) {
  if (!coachNav()) return '';
  const w = wsTabs(title); if (!w) return '';
  const items = [[REPORT_TAB[title], 'Scrim reports', 'reports'], [`${w.team}-trends`, 'Trends', 'trends'], [TEAM_TAB[title], 'Roster', 'team'], ['players', 'Athletes', 'players']];
  return `<nav class="subnav" aria-label="My team">${items.map(([h, l, k]) => `<a href="#${h}" ${k === here ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>${here === 'reports' ? wrUi().coachPanel(title) : ''}${here === 'reports' && FEAT.support ? supUi().noticesPanel([title]) : ''}`;
}
// V1.59 streaks and milestones for a title's coaches (and analysts), at the top of their Scrim reports page: the title's
// report streak (whoever files), their own login streak, the WEC countdown and the milestones. Personal: no ranking.
const TL = (en, id) => (S.lang === 'id' ? id : en);
const loginSet = (userId) => (Array.isArray(S.checkins) ? new Set(S.checkins.filter((c) => c.user_id === userId).map((c) => String(c.day).slice(0, 10))) : null);
const titleDaySet = (title, extra) => { const s = new Set(S.reports.filter((r) => r.title === title).map((r) => r.date)); if (extra) s.add(extra); return s; };
const titleBadges = (title, extra) => coachBadges({ reportDays: titleDaySet(title, extra), reports: S.reports.filter((r) => r.title === title).length + (extra ? 1 : 0), loginDays: HUB_USER ? loginSet(HUB_USER.id) : null, asOf: localToday() });
const achChips = (list) => list.map((b) => `<span class="ach-b${b.earned ? ' on' : ''}${b.lost ? ' lost' : ''}">${b.earned ? '✓' : b.lost ? '✕' : '○'} ${esc(b.label[S.lang === 'id' ? 'id' : 'en'])}${!b.earned && !b.lost && b.need ? ` <small>${b.have || 0}/${b.need}</small>` : ''}</span>`).join('');
// V1.59 for the Head Coach team (they read everyone's logins): each coach's login streak, under the reports table.
function coachLogins(t0) {
  if (!HUB_USER || !HUB_USER.roles.some((r) => ['admin', 'head_coach', 'readiness_owner'].includes(r)) || !Array.isArray(S.checkins)) return '';
  const coaches = (PLATFORM?.actionOwners || []).filter((p) => p.roles.some((r) => ['title_coach', 'analyst'].includes(r)) && !p.roles.some((r) => ['admin', 'head_coach', 'assistant_coach', 'readiness_owner'].includes(r)));
  if (!coaches.length) return '';
  const name = (p) => `${esc(p.name)}${p.titles.length === 1 ? ` (${esc(SHORT[p.titles[0]] || p.titles[0])})` : ''}`;
  const L = coaches.map((p) => ({ p, n: streak(loginSet(p.id), t0).n })); const on = L.filter((x) => x.n).sort((a, b) => b.n - a.n); const off = L.filter((x) => !x.n);
  return `<p class="note" data-no-tr><b>${esc(TL("Coaches' logins, days in a row", 'Login pelatih, hari beruntun'))}:</b> ${on.map((x) => `${name(x.p)} ${x.n}`).join(', ') || esc(TL('nobody right now', 'belum ada'))}.${off.length && on.length ? ` ${esc(TL('Not at the moment', 'Sedang tidak'))}: ${off.map((x) => name(x.p)).join(', ')}.` : ''}</p>`;
}
function achCard(title) {
  if (!HUB_USER || HUB_USER.seesAllTitles || !HUB_USER.titles.includes(title) || S.mode === 'demo') return '';
  const t0 = localToday(); const R = titleDaySet(title); const s = streak(R, t0); const LG = loginSet(HUB_USER.id); const lg = LG ? streak(LG, t0) : null;
  const ev = countdown(t0, [title]); const short = SHORT[title] || title;
  const n = (v, en, id) => `<div class="ach-n"><b>${v}</b><span>${esc(TL(en, id))}</span></div>`;
  return `<div class="panel ach" data-no-tr><div class="ach-top">${n(`🔥 ${s.n}`, `day${s.n === 1 ? '' : 's'} of ${short} reports in a row`, `hari laporan ${short} beruntun`)}${lg ? n(`✅ ${lg.n}`, `login day${lg.n === 1 ? '' : 's'} in a row`, 'hari login beruntun') : ''}${ev?.state === 'soon' ? n(ev.days, `days to ${ev.event.short}`, `hari lagi menuju ${ev.event.short}`) : ''}</div>
    <p class="note">${esc(R.has(t0) ? TL("Today's report is in ✓", 'Laporan hari ini sudah masuk ✓') : TL('No report yet today: file one to keep the streak.', 'Belum ada laporan hari ini: isi satu untuk menjaga streak.'))}</p>
    <div class="ach-bs">${achChips(titleBadges(title))}</div>
    <p class="note">${esc(TL(`Every ${short} scrim report counts, whoever files it. Up to 2 days off a week never break a streak; a login counts once a day.`, `Semua laporan scrim ${short} dihitung, siapa pun yang mengisi. Libur sampai 2 hari per minggu tidak memutus streak; login dihitung sekali sehari.`))}</p></div>`;
}
function reportsPanel(title) {
  loadRpHist();
  const record = HUB_USER && viewParams().get('record');
  if (record) return linkedRecord(title, S.reports.find((r) => r.title === title && r.id === record), S.reportLoad, reportCard);
  const spec = GAME_SPEC[title]; const fid = sid(title); const t0 = localToday();
  const mine = S.reports.filter((r) => r.title === title);
  const Sm = reportSummary(S.reports, title, t0); const days = reportDays(S.reports, title);
  const pts = spec.mode === 'points';
  const planned = S.scrims.filter((x) => x.title === title && x.status === 'planned').sort((a, b) => a.date.localeCompare(b.date));
  const stale = Sm.daysSince != null && Sm.daysSince >= 3;
  const unit = spec.unit;
  // V1.52: "Before today's session" (change, chosen focus, what keeps coming back, WhatsApp copy) takes this place.
  const card = FEAT.coachAi ? coUi().briefCard(title) : '';
  const ready = card || (Sm.carryOver ? `<div class="panel"><h2>Start the next session from here</h2><p>${esc(Sm.carryOver.adjust)}</p><p class="note">Adjustment written by ${esc(Sm.carryOver.by)} on ${esc(Sm.carryOver.date)}. If the next report does not mention it, ask whether it was tried.</p></div>` : '');
  const form = S.mode === 'demo' ? '' : reportForm(title, { fid, spec, pts, unit, planned, t0 });
  // V1.63: the report form is the page's work, so it comes first; numbers, charts and streaks stand beside it (below, on a phone).
  const status = `<div class="panel"><h2>Scrim reports — ${esc(title)}</h2>${dailyEntry(title)}
    <div class="stats"><div class="stat"><span class="k">Sessions, last 7 days</span><span class="v">${Sm.sessions}</span></div>
    <div class="stat"><span class="k">${pts ? 'Points, last 7 days' : 'Record, last 7 days'}</span><span class="v">${Sm.sessions ? (pts ? `${Sm.points} (${Sm.matches}${spec.unit === 'races' ? '' : ' m'})` : `${Sm.won}-${Sm.lost}${Sm.drawn ? `-${Sm.drawn}` : ''}`) : '—'}</span></div>
    <div class="stat"><span class="k">Plan followed (average, 1–5)</span><span class="v">${Sm.progress ?? '—'}</span>${trendTag(Sm.trend)}</div>
    <div class="stat"><span class="k">Last report</span><span class="v">${Sm.last ? (Sm.daysSince === 0 ? 'today' : `${Sm.daysSince} d ago`) : '—'}</span></div></div>
    ${stale ? banner('synth', `<div><b>No report for ${Sm.daysSince} days.</b> If sessions took place, please file them.</div>`) : ''}
    ${(() => { const n = gameOf(title) ? capUi().waitingCount(title) : 0; return n ? banner('synth', `<div><b>${n} screenshot${n > 1 ? 's were' : ' was'} read but never confirmed into a game.</b> If ${n > 1 ? 'they were' : 'it was'} a real game, add ${n > 1 ? 'them' : 'it'} again under Games and confirm; a discarded or duplicate screenshot can be ignored.</div>`) : ''; })()}
    ${!mine.length ? '<p class="empty">No report yet.</p>' : ''}
    <details class="howto"><summary>How to read this</summary><p class="note">Progress is the coach's rating of how closely the team followed the plan of the day. It is not computed, and ratings from different coaches are not directly comparable.</p></details></div>${reportTrends(title)}`;
  return `${wsTeamNav(title, 'reports')}${FEAT.coachAi ? coUi().afterTop(title) : ''}${duo(form ? `${ready}${form}` : status, form ? `${status}${repeatsPanel(title)}${achCard(title)}` : ready)}${rpHistOverlay()}
  <div class="panel"><h2>Day by day</h2>${days.length ? days.slice(0, 14).map((d) => `<details ${d.date === t0 ? 'open' : ''}><summary><b>${esc(d.date)}</b> <span data-no-tr>${dayLine(d, spec)}</span>${d.focus.length ? ` <span class="note" data-no-tr>${esc(d.focus.join('; '))}</span>` : ''}</summary>${d.sessions.map(reportCard).join('')}</details>`).join('') : '<p class="empty">Nothing filed yet.</p>'}
    ${days.length > 14 ? `<p class="note">${days.length - 14} older day(s) are in the Excel download.</p>` : ''}
    ${mine.length ? `<div class="toolbar"><button class="btn primary" type="button" data-report-xlsx="${esc(title)}">Download Excel</button><button class="btn" type="button" data-report-csv="${esc(title)}">CSV</button>${logMode(title) ? `<button class="btn" type="button" data-scrimlog-csv="${esc(title)}">Download games (Scrim Log format)</button>` : ''}<span class="msg" id="rpCsvMsg-${fid}"></span></div>` : ''}</div>`;
}
V['reports-all'] = () => {
  const t0 = localToday(); const dayList = Array.from({ length: 7 }, (_, i) => shiftDay(t0, i - 6));
  const rows = WEC_TITLES.filter((t) => titleVisible(t.id)).map((t) => ({ t, s: reportSummary(S.reports, t.id, t0), pts: GAME_SPEC[t.id].mode === 'points', per: dayList.map((d) => S.reports.filter((r) => r.title === t.id && r.date === d).length) }));
  const missing = reportsGap(rows.filter((r) => !r.per.at(-1)));
  return `<div class="panel"><div class="lead">Scrim <em>reports</em></div>
    <p>What every coach filed in the last seven days, all titles. Open a title's <b>Scrim reports</b> tab to file or read the details.</p>
    ${S.reports.length ? '' : '<p class="empty">No reports filed yet. Coaches file them from each title\'s Scrim reports tab.</p>'}
    <div class="tw"><table class="rp-all"><thead><tr><th>Title</th><th class="opt">Title coach</th><th>Last 7 days</th><th class="n">Sessions</th><th class="n">Result</th><th class="n">Plan followed</th><th class="n opt">Streak</th><th class="nw">Last report</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><b>${esc(r.t.id)}</b></td><td class="opt">${esc(r.t.coach)}</td><td data-no-tr>${sqUi().strip(dayList.map((day, i) => ({ day, n: r.per[i] })))}</td><td class="n">${r.s.sessions}</td><td class="n">${r.s.sessions ? (r.pts ? `${r.s.points} pts` : `${r.s.won}-${r.s.lost}`) : '—'}</td><td class="n">${r.s.progress ?? '—'} ${trendTag(r.s.trend)}</td><td class="n opt" data-no-tr>${((n) => (n ? `🔥 ${n}` : '0'))(streak(titleDaySet(r.t.id), t0).n)}</td><td class="nw">${r.s.last ? `${esc(r.s.last.date)} · ${esc(r.s.last.by)}` : '<span class="note">none</span>'}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">Last 7 days: a filled day has a report, a darker one two or more. Not every title trains every day, so an empty day is not automatically a miss.</p>
    ${coachLogins(t0)}
    ${S.reports.length ? '<div class="toolbar"><button class="btn primary" type="button" data-report-xlsx="*">Download all (Excel)</button><button class="btn" type="button" data-report-csv="*">CSV</button><span class="msg" id="rpCsvMsg-all"></span></div><p class="note">Excel: a summary sheet, then one sheet per title, newest first, with filters on every column.</p>' : ''}</div>
  ${CAN_APPROVE && S.mode !== 'demo' ? wkUi().board() : ''}
  <div class="cols"><div class="panel"><h2>No report yet today</h2>${missing.length ? `<ul class="plain rows teams short">${missing.map((r) => `<li><b class="r-n">${esc(r.t.id)}</b><div class="r-m"><span class="note">last ${r.s.last ? esc(r.s.last.date) : 'never'}</span></div><a class="btn small" href="#${REPORT_TAB[r.t.id]}">File</a></li>`).join('')}</ul>` : '<p class="note">Every title has a report for today.</p>'}</div>
  <div class="panel"><h2>Next session starts from</h2>${rows.filter((r) => r.s.carryOver).length ? `<ul class="plain rows teams">${rows.filter((r) => r.s.carryOver).map((r) => `<li><b class="r-n">${esc(r.t.id)}</b><div class="r-m">${esc(r.s.carryOver.adjust)} <span class="note">${esc(r.s.carryOver.by)}, ${esc(r.s.carryOver.date)}</span></div></li>`).join('')}</ul>` : '<p class="empty">Nothing yet.</p>'}</div></div>`;
};


// ---------- fast report entry: drafts, quick picks, progress buttons ----------
// Drafts are a per-device convenience (this browser only). The saved report is what counts.
const RP_KEYS = ['rows', 'comp', 'ob0', 'ob1', 'ob2', 'ob3', 'obv0', 'obv1', 'obv2', 'obv3', 'date', 'time', 'by', 'partner', 'level', 'format', 'roster', 'scrim', 'won', 'lost', 'drawn', 'played', 'points', 'avg', 'chicken', 'focus', 'progress', 'worked', 'failed', 'detail', 'players', 'adjust', 'vod', 'fix', 'dr0', 'dr1', 'dr2', 'dr3', 'min', 'eff'];
const RP_RE = new RegExp(`^rp-(.+)-(${RP_KEYS.join('|')})$`);
const RP_KEEP_AFTER_SAVE = ['time', 'by', 'level', 'format', 'roster', 'focus', 'comp'];
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const RP_OPTIONAL = ['time', 'level', 'format', 'roster', 'scrim', 'detail', 'players', 'vod', 'avg', 'chicken', 'drawn'];
const PROG_SHORT = { 1: 'Far off', 2: 'Mostly off', 3: 'Partly', 4: 'Mostly', 5: 'Fully' };
const rpDrafts = {};
function rpDraft(fid) {
  if (!rpDrafts[fid]) { let d = {}; try { d = JSON.parse(localStorage.getItem(`hub-rp-draft-${fid}`) || '{}') || {}; } catch { d = {}; } rpDrafts[fid] = d; }
  return rpDrafts[fid];
}
function storeDraft(fid, d) {
  rpDrafts[fid] = d; if (S.rpEdit?.[fid]) return;   // a correction is not kept on the device: after a reload it would look like a new report
  try { if (Object.keys(d).some((k) => k !== 'at' && d[k] !== '')) localStorage.setItem(`hub-rp-draft-${fid}`, JSON.stringify(d)); else localStorage.removeItem(`hub-rp-draft-${fid}`); } catch { /* per-device convenience only */ }
}
const draftBack = (fid) => { storeDraft(fid, S.rpAside?.[fid] || {}); if (S.rpAside) delete S.rpAside[fid]; };
function draftField(el) {
  const m = el?.id?.match(RP_RE); if (!m) return;
  const d = { ...rpDraft(m[1]), [m[2]]: el.value, at: new Date().toISOString() }; storeDraft(m[1], d);
  el.removeAttribute('aria-invalid'); updateLeft(m[1]);
}
function fillReport(fid, values) {
  for (const [k, v] of Object.entries(values)) {
    const el = document.getElementById(`rp-${fid}-${k}`); if (!el || el.readOnly) continue;   // the signed-in author is never overwritten
    if (el.tagName === 'SELECT' && v && ![...el.options].some((o) => o.value === v)) continue;
    el.value = v; draftField(el);
    if (k === 'progress') document.querySelectorAll(`[data-rp-prog="${fid}"]`).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === String(v))));
    if (RP_OPTIONAL.includes(k) && v && !(k === 'roster' && v === ROSTER_PLAYED[0])) { const det = el.closest('details'); if (det) det.open = true; }
  }
}
const ERR_FIELD = [[/future|Date/, 'date'], [/^Wins \(/, 'chicken'], [/Who wrote/, 'by'], [/sparring partner/, 'partner'], [/Matches played|[Rr]aces/, 'played'], [/Total points|points is required/i, 'points'], [/placement|finishing place/, 'avg'], [/Won|Lost|Drawn|at least one|whole number/, 'won'], [/practise/, 'focus'], [/1 to 5/, 'progress'], [/^Length/, 'min'], [/worked or what failed/, 'worked'], [/adjustment|change for the next/, 'adjust'], [/Player notes/, 'players']];
function markInvalid(fid, message) {
  const key = ERR_FIELD.find(([re]) => re.test(message))?.[1]; if (!key) return;
  const el = key === 'progress' ? document.querySelector(`[data-rp-prog="${fid}"]`) : document.getElementById(`rp-${fid}-${key}`); if (!el) return;
  const det = el.closest('details'); if (det) det.open = true;
  if (key !== 'progress') el.setAttribute('aria-invalid', 'true');
  el.focus();
}
// V1.29 frictionless report: a planned session fills the setup; the form says live what is still needed.
const plannedFocus = (x) => (x.objectives || []).map((id) => S.cycle.find((o) => o.id === id)?.rec?.problem).filter(Boolean).join('; ');
function scrimValues(x) {
  const v = { partner: x.partner, scrim: x.id, format: x.format, level: x.partnerLevel, focus: x.focus || plannedFocus(x), min: String(blocksMinutes(x.blocks) || '') };
  return Object.fromEntries(Object.entries(v).filter(([, y]) => y));
}
// V1.42 two-minute report: three things are needed; focus, what worked or failed and the plan rating are optional.
const RP_NEEDED = [['partner', 'sparring partner'], ['result', 'result'], ['adjust', 'change for next time']];
function rpMissing(fid, pts, { values } = {}) {
  const g = values ? (k) => String(values[k] ?? '') : (k) => String(val(`rp-${fid}-${k}`));
  const n = (k) => Number(g(k)) || 0; const has = (k) => g(k).trim() !== '';
  const games = (S.cap?.[fid]?.ready || []).length;
  // Scrim Log: the result comes only from the games (an edited report keeps its saved result).
  const log = logMode(titleOfFid(fid));
  const ok = { partner: has('partner'), result: log ? games > 0 || (!!S.rpEdit?.[fid] && n('won') + n('lost') > 0) : (pts ? n('played') > 0 && has('points') : n('won') + n('lost') + n('drawn') > 0) || games > 0,
    focus: has('focus'), story: has('worked') || has('failed'), adjust: has('adjust'), progress: has('progress') };
  return RP_NEEDED.filter(([k]) => !ok[k]).map(([k, l]) => (k === 'result' && log ? 'at least one game' : l));
}
const rpLeftText = (m) => (m.length ? `${RP_NEEDED.length - m.length} of ${RP_NEEDED.length} done — still needed: ${m.join(', ')}.` : 'Everything needed is filled in. Ready to save.');
function updateLeft(fid) {
  const el = document.getElementById(`rpLeft-${fid}`); if (!el) return;
  el.textContent = rpLeftText(rpMissing(fid, !!document.getElementById(`rp-${fid}-played`)));
  if (S.lang === 'id') translateDom(el.parentElement, 'id'); else pluralDom(el.parentElement);
}
const chip = (fid, values, label, extra = '') => `<button type="button" class="chip${extra}" data-rp-fill="${esc(JSON.stringify({ fid, v: values }))}">${esc(label)}</button>`;
// ---------- V1.30 eFootball and CS2: result screenshots read by the AI, checked by the coach (src/core/match_read.js) ----------
const mrOn = () => S.mode === 'live' && FEAT.ai && FEAT.readAi && FEAT.capture && !!PLATFORM?.ai;
const mrState = (fid) => (S.mr ||= {})[fid] ||= { pending: null, queue: [], ready: [] };
const CS_STATS_SHOWN = ['kills', 'deaths', 'assists', 'adr'];
function readSection(title, fid) {
  const rg = readGameOf(title); if (!rg || S.mode === 'demo') return '';
  const st = mrState(fid); const p = st.pending; const foot = rg === 'efootball';
  const unit = foot ? 'Goals' : 'Rounds';
  const intro = `<p class="note">Upload the ${foot ? 'match stats screen shown after the match' : 'scoreboard shown at the end of each map'}. The AI reads the score and the numbers, you check them, and they fill the result below. One screenshot per ${foot ? 'match' : 'map'}.</p>`;
  const ready = st.ready.length ? `<ul class="plain">${st.ready.map((g, i) => `<li><b>${foot ? 'Match' : 'Map'} ${i + 1}:</b> ${esc(g.result)} · <span data-no-tr>${esc(matchLine(g))}</span> <button type="button" class="linkbtn" data-mr-drop="${esc(JSON.stringify({ fid, i }))}">Remove</button></li>`).join('')}</ul>` : '';
  // V1.32: a coach who cannot switch the AI on does not see a setup message.
  if (!mrOn() && HUB_USER && !HUB_USER.isAdmin) return ready ? `<div class="obj"><b>Results from screenshots</b>${ready}</div>` : '';
  if (!mrOn()) return `<div class="obj"><b>Results from screenshots</b>${intro}${ready}${banner('warn', '<div>Screenshot reading needs the AI on the website. Type the score below instead.</div>')}</div>`;
  let check = '';
  if (p) {
    const sides = foot ? [['home', `Left: ${p.names.home || 'home'}`], ['away', `Right: ${p.names.away || 'away'}`]] : [['a', `First: ${p.names.a || 'team A'}`], ['b', `Second: ${p.names.b || 'team B'}`]];
    const o = p.ourSide || ''; const sc = foot ? p.goals : p.rounds; const other = (s) => (foot ? (s === 'home' ? 'away' : 'home') : (s === 'a' ? 'b' : 'a'));
    const nb = (id, v, label, max) => `<label class="field" for="${id}">${label}<input type="number" inputmode="numeric" min="0" max="${max}" id="${id}" value="${v ?? ''}"></label>`;
    const statRows = foot ? Object.entries(p.stats).filter(([, v]) => v.home != null || v.away != null) : [];
    check = `<div class="obj">${p.issues.map((x) => banner(x.level === 'block' ? 'block' : 'warn', `<div>${esc(x.text)}</div>`)).join('')}
      <div class="form"><label class="field" for="mrSide-${fid}">Which side is ours?<select id="mrSide-${fid}"><option value=""></option>${sides.map(([v, l]) => `<option value="${v}" ${v === o ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        ${nb(`mrO-${fid}`, o ? sc[o] : '', `${unit} (us)`, foot ? 30 : 40)}${nb(`mrT-${fid}`, o ? sc[other(o)] : '', `${unit} (them)`, foot ? 30 : 40)}
        ${foot ? `${nb(`mrPo-${fid}`, o && p.penalties ? p.penalties[o] : '', 'Penalties (us, if any)', 30)}${nb(`mrPt-${fid}`, o && p.penalties ? p.penalties[other(o)] : '', 'Penalties (them, if any)', 30)}`
    : `<label class="field" for="mrMap-${fid}">Map<select id="mrMap-${fid}"><option value=""></option>${CS2_MAPS.map((m) => `<option ${m === p.map ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`}</div>
      ${foot ? (statRows.length ? `<div class="tw"><table><thead><tr><th>Statistic</th><th class="n" data-no-tr>${esc(p.names.home || 'Left')}</th><th class="n" data-no-tr>${esc(p.names.away || 'Right')}</th></tr></thead><tbody>${statRows.map(([k, v]) => `<tr><td>${esc(FOOTBALL_LABEL[k])}</td><td class="n">${v.home ?? '—'}</td><td class="n">${v.away ?? '—'}</td></tr>`).join('')}</tbody></table></div>` : '')
    : `<div class="tw"><table><thead><tr><th>Team</th><th>Name on screen</th><th>Our player</th>${CS_STATS_SHOWN.map((k) => `<th class="n">${CS_LABEL[k]}</th>`).join('')}</tr></thead><tbody>${p.players.map((x) => `<tr><td data-no-tr>${x.side ? esc((x.side === 'a' ? p.names.a : p.names.b) || x.side.toUpperCase()) : '?'}</td><td data-no-tr>${esc(x.nameSeen)}${x.unsure ? ` ${tag('c-Low', 'check')}` : ''}</td><td data-no-tr>${esc(x.player || '—')}</td>${CS_STATS_SHOWN.map((k) => `<td class="n">${x.stats[k] ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
      <p class="note">Numbers you cannot see on the screenshot stay empty; nothing is guessed.${st.queue.length ? ` ${st.queue.length} more screenshot(s) waiting.` : ''}</p>
      <div class="toolbar"><button class="btn primary" type="button" data-mr-ok="${esc(title)}">Use this ${foot ? 'match' : 'map'}</button><button class="btn" type="button" data-mr-no="${esc(title)}">Discard</button></div></div>`;
  }
  return `<div class="obj" id="mrBox-${fid}"><b>Results from screenshots</b>${intro}${ready}${check}
    ${p ? '' : `<div class="toolbar"><label class="btn primary filebtn">Upload ${foot ? 'match stats' : 'scoreboard'} screenshot(s)<input type="file" accept="image/*" multiple data-mr-file="${esc(title)}" hidden></label></div>`}
    <span class="msg" id="mrMsg-${fid}" role="status"></span></div>`;
}
async function mrRead(title, files) {
  const fid = sid(title); const st = mrState(fid);
  for (const f of files) {
    setMsg(`mrMsg-${fid}`, 'Reading the screenshot… (5–15 s)');
    const img = await capUiReal().prepImage(f);
    const out = await PLATFORM.ai.call({ action: 'match_result', title, image: img, day: localToday() });
    const p = proposeMatch({ title, raw: out.raw, roster: (S.roster[title] || []).filter(Boolean), aliases: S.aliases?.[title]?.aliases || {} });
    if (p.issues.some((x) => x.level === 'block')) throw new Error(p.issues.find((x) => x.level === 'block').text);
    p.captureId = out.captureId || '';
    if (st.pending) st.queue.push(p); else st.pending = p;
  }
  render();
}
async function mrClick(t) {
  const ds = t.dataset;
  if (ds.mrOk) {
    const title = ds.mrOk; const fid = sid(title); const st = mrState(fid); const p = st.pending; if (!p) return;
    try {
      const g = confirmMatch(p, { ourSide: val(`mrSide-${fid}`), ours: val(`mrO-${fid}`), theirs: val(`mrT-${fid}`), penOurs: val(`mrPo-${fid}`), penTheirs: val(`mrPt-${fid}`), map: document.getElementById(`mrMap-${fid}`) ? val(`mrMap-${fid}`) : undefined },
        { gameNo: st.ready.length + 1, captureIds: p.captureId ? [p.captureId] : [] });
      st.ready.push(g); st.pending = st.queue.shift() || null; rrAddFromGame(fid, title, g); render();
      setMsg(`mrMsg-${fid}`, `Added: ${g.result} ${matchLine(g)}. The result below is filled; keep going or save the report.`, 'ok');
    } catch (err) { setMsg(`mrMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (ds.mrNo) { const st = mrState(sid(ds.mrNo)); st.pending = st.queue.shift() || null; render(); return; }
  if (ds.mrDrop) {
    try { const { fid, i } = JSON.parse(ds.mrDrop); const st = mrState(fid); st.ready.splice(i, 1); st.ready.forEach((g, k) => { g.gameNo = k + 1; }); render(); } catch { /* malformed */ }
  }
}
// After the report is saved: one scrim_games record per confirmed screenshot, linked to the report.
async function mrAfterSave(title, fid, r) {
  const st = mrState(fid); if (!st.ready.length) return 0;
  const n = st.ready.length;
  for (const [i, g] of st.ready.entries()) {
    const rec = { ...g, id: `${r.id}-m${i + 1}`, reportId: r.id, date: r.date, partner: r.partner, by: r.by, gameNo: i + 1, createdAt: new Date().toISOString() };
    if (S.db) await S.db.collection('scrim_games').doc(rec.id).set(rec);
    const list = (S.games ||= []); const k = list.findIndex((x) => x.id === rec.id); if (k >= 0) list[k] = rec; else list.push(rec);
  }
  S.mr[fid] = { pending: null, queue: [], ready: [] };
  return n;
}

// ---------- V1.31 results per map / match / game on competitive settings (src/core/comp_rows.js) ----------
const RR_LABEL = { cs: 'Map', br: 'Match', foot: 'Match', moba: 'Game' };
const rrRows = (raw) => { try { const r = JSON.parse(raw || '[]'); return Array.isArray(r) ? r : []; } catch { return []; } };
function rowsSummary(title, raw) {
  let rows; try { rows = cleanRows(title, raw); } catch (e) { return { text: e.message, err: true }; }
  if (!rows.length) return { text: '' };
  const f = rowsFields(title, rows); const kind = rowKind(title);
  if (kind === 'br') {
    const place = rows.reduce((a, r) => a + placementPoints(r.place), 0); const elim = rows.reduce((a, r) => a + r.kills, 0);
    return { text: `${f.played} match${f.played === '1' ? '' : 'es'}: ${f.points} pts (placement ${place} + eliminations ${elim}) · average place ${f.avg} · ${f.chicken} chicken dinner${f.chicken === '1' ? '' : 's'}`, fields: f };
  }
  const unit = { cs: 'map', foot: 'match', moba: 'game' }[kind];
  const ties = tiesOf(title, rows);
  return { text: `${rows.length} ${unit}${rows.length === 1 ? '' : unit === 'match' ? 'es' : 's'}: ${f.won} won, ${f.lost} lost${f.drawn ? `, ${f.drawn} drawn` : ''}${ties ? ` · ${tiesText(ties)}` : ''}`, fields: f };
}
function rowsSection(title, fid, dv) {
  const kind = rowKind(title); if (!kind) return '';
  // V1.38: Scrim Log titles take side and result from each game, so only the competitive-settings question stays.
  if (logMode(title)) return COMP_QUESTION[title] ? `<div class="form"><label class="field wide" for="rp-${fid}-comp">${esc(COMP_QUESTION[title])}<select id="rp-${fid}-comp"><option value="">—</option><option value="yes" ${dv('comp') === 'yes' ? 'selected' : ''}>Yes</option><option value="no" ${dv('comp') === 'no' ? 'selected' : ''}>No</option></select></label></div>` : '';
  const rows = rrRows(dv('rows')); const n = Math.max(rows.length, kind === 'moba' ? 0 : 1);
  const id = (i, k) => `rpr-${fid}-${i}-${k}`;
  const numIn = (i, k, label, v, max, min = 0, off = false) => `<label class="field"${off ? ' hidden' : ''} for="${id(i, k)}">${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" id="${id(i, k)}" value="${esc(v ?? '')}"></label>`;
  const selIn = (i, k, label, v, opts) => `<label class="field" for="${id(i, k)}">${label}<select id="${id(i, k)}">${opts.map(([o, l]) => `<option value="${esc(o)}" ${String(v ?? '') === o ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const row = (r, i) => {
    const x = r || {}; let cells;
    if (kind === 'cs') cells = `${selIn(i, 'map', 'Map', x.map, [['', ''], ...CS2_MAPS.map((m) => [m, m])])}${numIn(i, 'us', 'Rounds won', x.us, 40)}${numIn(i, 'them', 'Rounds lost', x.them, 40)}${numIn(i, 'ct', 'CT rounds won (optional)', x.ct, 40)}`;
    else if (kind === 'br') cells = `${selIn(i, 'map', 'Map (optional)', x.map, [['', ''], ...BR_MAPS[title].map((m) => [m, m])])}${numIn(i, 'place', 'Placement', x.place, 16, 1)}${numIn(i, 'kills', 'Eliminations', x.kills, 80)}`;
    else if (kind === 'foot') cells = `${numIn(i, 'us', 'Goals for', x.us, 30)}${numIn(i, 'them', 'Goals against', x.them, 30)}${selIn(i, 'extra', 'Extra time / penalties', x.extra, [['', 'No'], ['et', 'Extra time'], ['pk', 'Penalties']])}${numIn(i, 'penUs', 'Penalties scored', x.penUs, 30, 0, x.extra !== 'pk')}${numIn(i, 'penThem', 'Penalties conceded', x.penThem, 30, 0, x.extra !== 'pk')}`;
    else cells = `${selIn(i, 'side', 'Side', x.side, [['', ''], ...MOBA_SIDES[title].map((s) => [s, cap(s)])])}${selIn(i, 'res', 'Result', x.res, [['', ''], ['win', 'Win'], ['loss', 'Loss']])}`;
    const pts = kind === 'br' && Number(x.place) >= 1 && Number(x.place) <= 16 && x.kills !== '' && x.kills != null ? `= ${placementPoints(Number(x.place)) + Number(x.kills)} pts` : '';
    return `<div class="rrow"><b class="rrn">${RR_LABEL[kind]} ${i + 1}</b><div class="form">${cells}</div>${kind === 'br' ? `<span class="note" id="${id(i, 'pts')}">${pts}</span>` : ''}${n > 1 || kind === 'moba' ? `<button type="button" class="linkbtn" data-rr-del="${esc(JSON.stringify({ fid, i }))}">Remove</button>` : ''}${kmUi().field(title, id(i, 'm'), x.m, { open: i === n - 1 })}</div>`;
  };
  const head = kind === 'cs' ? 'Per map (Active Duty pool)' : kind === 'br' ? 'Per match: placement and eliminations' : kind === 'foot' ? 'Per match' : 'Per game (optional): side and result';
  const hint = kind === 'br' ? `<span class="note">Scoring: ${PUBGM_POINTS.join('-')} for places 1 to 8, then 0; +1 per elimination.</span>` : '';
  const sum = rowsSummary(title, rows);
  // Dota 2 and other drafts: a game is entered with its players above; side and result alone is the short way, folded until used (V1.65).
  const comp = COMP_QUESTION[title] ? `<div class="form"><label class="field wide" for="rp-${fid}-comp">${esc(COMP_QUESTION[title])}<select id="rp-${fid}-comp"><option value="">—</option><option value="yes" ${dv('comp') === 'yes' ? 'selected' : ''}>Yes</option><option value="no" ${dv('comp') === 'no' ? 'selected' : ''}>No</option></select></label></div>` : '';
  const fold = kind === 'moba';
  return `<div class="rrows">${fold ? `<details class="more"${n ? ' open' : ''}><summary>${head}</summary>` : `<div class="h3">${head}</div>`}${hint}
    <input type="hidden" id="rp-${fid}-rows" data-rr-title="${esc(title)}" value="${esc(JSON.stringify(rows))}">
    ${Array.from({ length: n }, (_, i) => row(rows[i], i)).join('')}
    <div class="toolbar"><button class="btn" type="button" data-rr-add="${esc(fid)}">+ Add ${RR_LABEL[kind].toLowerCase()}</button></div>
    <p class="note${sum.err ? ' err' : ''}" id="rpr-${fid}-sum" aria-live="polite">${esc(sum.text)}</p>
    ${fold ? '</details>' : ''}${comp}</div>`;
}
const RR_FIELDS = { cs: ['map', 'us', 'them', 'ct'], br: ['map', 'place', 'kills'], foot: ['us', 'them', 'extra', 'penUs', 'penThem'], moba: ['side', 'res'] };
function rrCollect(fid, title) {
  const kind = rowKind(title); const out = []; const keys = [...RR_FIELDS[kind], ...(momentsOf(title).length ? ['m'] : [])];   // m: the key moments (V1.65)
  for (let i = 0; i < 12 && document.getElementById(`rpr-${fid}-${i}-${RR_FIELDS[kind][0]}`); i++) out.push(Object.fromEntries(keys.map((k) => [k, val(`rpr-${fid}-${i}-${k}`)])));
  return out;
}
function rrApply(fid, title, raw) {
  const hidden = document.getElementById(`rp-${fid}-rows`);
  let was = null; try { was = rowsSummary(title, JSON.parse(hidden?.value || '[]')).fields; } catch { /* nothing yet */ }
  if (hidden) { hidden.value = JSON.stringify(raw); draftField(hidden); }
  const sum = rowsSummary(title, raw);
  // Rows taken back take their total with them: it stands folded, and nobody would see it being saved.
  if (was && !sum.fields) for (const [k, v] of Object.entries(was)) { const box = document.getElementById(`rp-${fid}-${k}`); if (box && box.value === String(v ?? '')) { box.value = ''; draftField(box); } }
  const el = document.getElementById(`rpr-${fid}-sum`); if (el) { el.textContent = sum.text; el.classList.toggle('err', !!sum.err); if (S.lang === 'id') translateDom(el.parentElement, 'id'); }
  if (rowKind(title) === 'br') raw.forEach((x, i) => { const p = document.getElementById(`rpr-${fid}-${i}-pts`); if (p) p.textContent = Number(x.place) >= 1 && Number(x.place) <= 16 && x.kills !== '' ? `= ${placementPoints(Number(x.place)) + Number(x.kills)} pts` : ''; });
  if (sum.fields) fillReport(fid, sum.fields);
}
function rowsInput(el) {
  const m = el?.id?.match(/^rpr-(.+)-(\d+)-([A-Za-z]+)$/); if (!m) return;
  const title = document.getElementById(`rp-${m[1]}-rows`)?.dataset.rrTitle; if (!title) return;
  // The two penalty boxes belong to a shoot-out only.
  if (m[3] === 'extra') for (const k of ['penUs', 'penThem']) { const box = document.getElementById(`rpr-${m[1]}-${m[2]}-${k}`); if (box) { box.closest('label').hidden = el.value !== 'pk'; if (el.value !== 'pk') box.value = ''; } }
  rrApply(m[1], title, rrCollect(m[1], title));
}
function rowsClick(t) {
  if (t.dataset.rrAdd) {
    const fid = t.dataset.rrAdd; const title = document.getElementById(`rp-${fid}-rows`)?.dataset.rrTitle; if (!title) return;
    const raw = rrCollect(fid, title); raw.push({}); storeDraft(fid, { ...rpDraft(fid), rows: JSON.stringify(raw), at: new Date().toISOString() }); render();
    document.getElementById(`rpr-${fid}-${raw.length - 1}-${RR_FIELDS[rowKind(title)][0]}`)?.focus();
    return;
  }
  try {
    const { fid, i } = JSON.parse(t.dataset.rrDel); const title = document.getElementById(`rp-${fid}-rows`)?.dataset.rrTitle; if (!title) return;
    const raw = rrCollect(fid, title); raw.splice(i, 1); rrApply(fid, title, raw); render();
  } catch { /* malformed */ }
}
// A screenshot confirmed for CS2 / eFootball becomes a row (map and rounds, or goals and penalties).
function rrAddFromGame(fid, title, g) {
  const raw = rrCollect(fid, title).filter((x) => Object.values(x).some((v) => v !== ''));
  raw.push(g.game === 'cs2' ? { map: snapMap(g.map), us: String(g.score.ours), them: String(g.score.theirs), ct: '' }
    : { us: String(g.score.ours), them: String(g.score.theirs), extra: g.penalties ? 'pk' : '', penUs: g.penalties ? String(g.penalties.ours) : '', penThem: g.penalties ? String(g.penalties.theirs) : '' });
  rrApply(fid, title, raw);
}

// V1.32: the planned session's objectives, one result each (logged as a coaching-cycle session when saved).
const OBJ_RESULTS = ['met', 'partly-met', 'not-met', 'not-measured'];
function objectivesSection(fid, dv) {
  const sc = S.scrims.find((x) => x.id === dv('scrim')); const ids = (sc?.objectives || []).slice(0, 4); if (!ids.length) return '';
  const name = (id) => S.cycle.find((o) => o.id === id)?.rec?.problem || id;
  return `<div class="h3">Objectives of this session</div>${ids.map((id, i) => `<div class="form"><label class="field" for="rp-${fid}-ob${i}">${esc(name(id))}<select id="rp-${fid}-ob${i}"><option value="">skip</option>${OBJ_RESULTS.map((r) => `<option value="${r}" ${dv(`ob${i}`) === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <label class="field" for="rp-${fid}-obv${i}">Measured value (optional)<input type="text" id="rp-${fid}-obv${i}" value="${esc(dv(`obv${i}`))}"></label></div>`).join('')}`;
}
// V1.52: with the recap reader on the website, the paste box is the first thing on the form.
const RECAP_TOP = () => !!PLATFORM?.ai && FEAT.ai && FEAT.recapAi && FEAT.capture;
function reportForm(title, { fid, spec, pts, unit, planned, t0 }) {
  const d = rpDraft(fid); let auto = {}; const dv = (k, def = '') => (d[k] != null && !(d[k] === '' && auto[k] != null) ? d[k] : auto[k] != null ? auto[k] : def);
  const mine = S.reports.filter((r) => r.title === title).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const last = mine[0];
  const uniq = (xs) => [...new Set(xs.filter(Boolean))];
  const plannedToday = planned.filter((x) => x.date === t0 && x.partner);
  const partners = uniq(mine.map((r) => r.partner)).filter((p) => !plannedToday.some((x) => x.partner === p)).slice(0, 5);
  const objectives = S.cycle.filter((o) => o.title === title && ['accepted', 'modified'].includes(o.status)).map((o) => o.rec.problem);
  const focuses = uniq([usedFocus(S.wtags || [], title)?.after.focus, ...objectives, ...mine.map((r) => r.focus)]).slice(0, 5);   // V1.52: the focus the coach chose from the note comes first
  const scores = title === 'eFootball' ? [['1-0', 1, 0, 0], ['0-1', 0, 1, 0], ['Draw', 0, 0, 1], ['2-0', 2, 0, 0], ['1-1', 1, 1, 0], ['0-2', 0, 2, 0]] : [['2-0', 2, 0, 0], ['2-1', 2, 1, 0], ['1-2', 1, 2, 0], ['0-2', 0, 2, 0], ['1-0', 1, 0, 0], ['0-1', 0, 1, 0]];
  const hasDraft = Object.keys(d).some((k) => k !== 'at' && d[k] !== '');
  // V1.29: one session planned today and nothing typed yet: start from it (partner, format, focus, drills).
  if (!hasDraft && plannedToday.length === 1) auto = scrimValues(plannedToday[0]);
  const br = rowKind(title) === 'br'; const races = unit === 'races'; const failWords = tagsOf(title).length ? tagsOf(title) : extraBy('words')[title] || WEAKNESS_TAGS[extraBy('family')[title]] || [];
  const isDefault = (k, v) => (k === 'roster' && v === ROSTER_PLAYED[0]) || (k === 'format' && br && v === 'Lobby (BR)');
  const optOpen = RP_OPTIONAL.some((k) => d[k] && !isDefault(k, d[k]) && !(k === 'time' && logMode(title))) ? ' open' : '';
  const num = (k, label, attrs = 'min="0" max="999"') => `<label class="field" for="rp-${fid}-${k}">${label}<input type="number" inputmode="${k === 'avg' ? 'decimal' : 'numeric'}" ${attrs} id="rp-${fid}-${k}" value="${esc(dv(k))}"></label>`;
  const txt = (k, label, ph = '', area = false) => (area
    ? `<label class="field" for="rp-${fid}-${k}">${label}<textarea rows="2" id="rp-${fid}-${k}" placeholder="${esc(ph)}">${esc(dv(k))}</textarea></label>`
    : `<label class="field" for="rp-${fid}-${k}">${label}<input type="text" id="rp-${fid}-${k}" placeholder="${esc(ph)}" value="${esc(dv(k))}"></label>`);
  const sel = (k, label, opts, def = '') => `<label class="field" for="rp-${fid}-${k}">${label}<select id="rp-${fid}-${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === dv(k, def) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const prog = dv('progress');
  const step = (n, label, hint) => `<div class="rpstep"><span class="rpn">${n}</span><div><b>${label}</b>${hint ? `<span class="note">${hint}</span>` : ''}</div></div>`;
  // V1.29: three steps (result → story → check and save), the voice note first in step 2, what is still missing shown live.
  const ed = S.rpEdit?.[fid];
  const log = logMode(title);
  // The matches typed above give the totals; the boxes stay for a session of which only the total is known.
  const byRow = ['cs', 'foot', 'br'].includes(rowKind(title)) && !log; const total = byRow && !rowsSummary(title, rrRows(dv('rows'))).fields && (pts ? ['played', 'points'] : ['won', 'lost']).some((k) => dv(k) !== '');
  const slotSel = () => { const cur = dv('time'); const opts = TIME_SLOTS.includes(cur) || !cur ? TIME_SLOTS : [cur, ...TIME_SLOTS];
    return `<label class="field" for="rp-${fid}-time">Time slot<select id="rp-${fid}-time"><option value=""></option>${opts.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`; };
  return `<div class="panel rp" id="rpForm-${fid}"><h2>${ed ? 'Edit scrim report' : 'File a scrim report'} — ${esc(title)}</h2>
    ${ed ? `<p class="note draftnote">Editing the report of ${esc(ed.date)} vs <span data-no-tr>${esc(ed.partner)}</span>. Saving keeps the old version in the edit history (who, what, date and time). <button type="button" class="linkbtn" data-rp-editx="${esc(fid)}">Cancel editing</button></p>` : ''}
    <p class="note">Two minutes: the result, the one change for next time, save. Everything else is optional. Screenshots or a voice note fill the boxes for you.</p>
    ${hasDraft ? `<p class="note draftnote">Draft kept on this device${d.at ? ` (last typed ${esc(new Date(d.at).toTimeString().slice(0, 5))})` : ''}. <button type="button" class="linkbtn" data-rp-clear="${esc(fid)}">Clear form</button></p>` : ''}
    ${auto.partner ? `<p class="note draftnote">Filled from today's plan: vs ${esc(auto.partner)}. Change anything that is different.</p>` : ''}
    ${RECAP_TOP() && !ed ? capUi().debriefSection(title, fid) : ''}
    ${log ? step(1, 'Session and games', 'Partner and time slot, then each game the Scrim Log way.') : step(1, 'Result', 'Who you played and the score.')}
    ${last ? `<div class="toolbar">${chip(fid, { partner: last.partner, level: last.partnerLevel, format: last.format, roster: last.roster, focus: last.focus, by: last.by }, 'Copy setup from last report', ' wide')}<span class="note">vs ${esc(last.partner)}, ${esc(last.date)}</span></div>` : ''}
    <div class="form rphead">
      <label class="field" for="rp-${fid}-date">Date<input type="date" id="rp-${fid}-date" value="${esc(dv('date', t0))}" max="${t0}"></label>
      ${HUB_USER ? `<label class="field" for="rp-${fid}-by">Written by<input type="text" id="rp-${fid}-by" value="${esc(HUB_USER.name)}" readonly></label>`
        : `<label class="field" for="rp-${fid}-by">Written by<input type="text" id="rp-${fid}-by" list="staffNames" value="${esc(dv('by', meName()))}"></label>`}
      <label class="field" for="rp-${fid}-partner">Sparring partner<input type="text" id="rp-${fid}-partner" list="pbList-${fid}" placeholder="Team name, or internal" value="${esc(dv('partner'))}"></label>
      ${log ? slotSel() : ''}
    </div><datalist id="pbList-${fid}">${S.partners.filter((p) => p.title === title).map((p) => `<option value="${esc(p.name)}">${esc(p.level)}${p.resembles ? ` · like ${esc(p.resembles)}` : ''}</option>`).join('')}</datalist>
    ${plannedToday.length || partners.length ? `<div class="chips"><span class="note">Quick pick:</span>${plannedToday.map((x) => chip(fid, scrimValues(x), `Planned today: ${x.partner}`, ' planned')).join('')}${partners.map((p) => chip(fid, { partner: p }, p)).join('')}</div>` : ''}
    ${capUi().gamesSection(title, fid)}${readSection(title, fid)}${rowsSection(title, fid, dv)}
    ${gameOf(title) && (S.cap?.[fid]?.ready || []).length ? '<p class="note">Filled from the confirmed games above.</p>' : ''}
    ${log || pts || ['cs', 'foot'].includes(rowKind(title)) || (gameOf(title) && (S.cap?.[fid]?.ready || []).length) ? '' : `<div class="chips"><span class="note">Quick score:</span>${scores.map(([l, w, lo, dr]) => chip(fid, { won: String(w), lost: String(lo), drawn: dr ? String(dr) : '' }, l)).join('')}</div>`}
    ${log ? `<input type="hidden" id="rp-${fid}-won" value="${esc(dv('won'))}"><input type="hidden" id="rp-${fid}-lost" value="${esc(dv('lost'))}">` : `${byRow ? `<details class="more rptot"${total ? ' open' : ''}><summary>${L2('Only the total is known?', 'Hanya tahu totalnya?')}</summary>` : ''}<div class="form rphead">
    ${pts ? `${num('played', races ? 'Races' : 'Matches played')}${num('points', 'Total points')}` : `${num('won', `${esc(cap(unit))} won`)}${num('lost', `${esc(cap(unit))} lost`)}`}
    </div>${byRow ? '</details>' : ''}`}
    ${step(2, 'The change for next time', 'Needed: one concrete change. The rest helps the analysis but is optional.')}
    ${RECAP_TOP() && !ed ? '' : capUi().debriefSection(title, fid)}
    ${txt('adjust', 'The one change for the next session (needed)', 'One concrete change to try next time', true)}
    ${last?.adjust ? `<div class="fixcheck"><span class="note">Last time (${esc(last.date)}, vs ${esc(last.partner)}) the adjustment was:</span> <b>${esc(last.adjust)}</b>
      <input type="hidden" id="rp-${fid}-prevadj" value="${esc(last.adjust)}">
      <div class="form">${sel('fix', 'Did we fix it?', [['', '—'], ...FIX_CHECK.map((x) => [x, x])])}</div>
      <div class="chips">${chip(fid, { focus: last.adjust }, "Make it today's focus")}</div></div>` : ''}
    ${txt('focus', 'What was this session meant to practise? (optional)', 'e.g. Early rotations; fallback drop; set-piece defending', true)}
    ${focuses.filter((f) => f !== last?.adjust).length ? `<div class="chips"><span class="note">Recent and active objectives:</span>${focuses.filter((f) => f !== last?.adjust).map((f) => chip(fid, { focus: f }, f.length > 48 ? `${f.slice(0, 46)}…` : f)).join('')}</div>` : ''}
    <div class="form two">${txt('worked', 'What worked (optional)', '', true)}${txt('failed', 'What failed (optional)', '', true)}</div>
    ${failWords.length ? `<div class="chips"><span class="note">Add to what failed:</span>${failWords.map((w) => `<button type="button" class="chip" data-rp-add="${esc(JSON.stringify({ fid, k: 'failed', w }))}">${esc(w)}</button>`).join('')}</div>` : ''}
    ${drillsSection(title, fid, dv)}${objectivesSection(fid, dv)}
    ${step(3, 'Check and save', '')}
    <div class="field"><span id="rp-${fid}-proglabel">How closely did the team follow the plan? (optional)</span><input type="hidden" id="rp-${fid}-progress" value="${esc(prog)}">
      <div class="seg" role="group" aria-labelledby="rp-${fid}-proglabel">${PROGRESS.map(([n, l]) => `<button type="button" data-rp-prog="${esc(fid)}" data-v="${n}" aria-pressed="${String(prog) === String(n)}" title="${esc(l)}"><b>${n}</b> ${esc(PROG_SHORT[n])}</button>`).join('')}</div></div>
    ${ldUi().field(fid, dv)}
    <details class="more"${optOpen}><summary>More details (optional)</summary><div class="form">
      ${log ? '' : `<label class="field" for="rp-${fid}-time">Time<input type="text" id="rp-${fid}-time" placeholder="19:00 WIB" value="${esc(dv('time'))}"></label>`}
      ${sel('level', 'Partner level', [['', ''], ...['Tier 1 international', 'Tier 1 domestic', 'Tier 2', 'Academy / amateur'].map((x) => [x, x])])}
      ${sel('format', 'Format', [['', ''], ...formatsOf(title, dv('format')).map((x) => [x, x])], br ? 'Lobby (BR)' : '')}
      ${sel('roster', 'Who played', ROSTER_PLAYED.map((x) => [x, x]))}
      ${planned.length ? sel('scrim', 'Close a planned session', [['', ''], ...planned.map((x) => [x.id, `${x.date}${x.partner ? ` vs ${x.partner}` : ` ${x.kind}`}`])]) : ''}
      ${pts ? `${num('avg', races ? 'Average finishing place (optional)' : 'Average placement (optional)', 'min="1" max="25" step="0.1"')}${num('chicken', races ? 'Race wins (optional)' : 'Match wins (optional)', 'min="0" max="99"')}` : log ? '' : num('drawn', `${esc(cap(unit))} drawn (optional)`)}
      </div>
      ${txt('detail', `${esc(spec.detail)} (optional)`, spec.hint, true)}
      ${txt('players', 'Player notes (optional, performance only)', 'e.g. Player A: strong first lane, hesitates at the second tower', true)}
      ${txt('vod', 'VOD link or timestamp (optional)')}</details>
    <p class="note">One report per sparring partner · a saved report can be edited (every change is kept in its history) · performance notes only.</p>
    <div class="savebar"><p class="note" id="rpLeft-${fid}" aria-live="polite">${esc(rpLeftText(rpMissing(fid, pts, { values: { ...auto, ...d, progress: prog } })))}</p>
      <div class="toolbar"><button class="btn primary" type="button" data-report-save="${esc(title)}">${ed ? 'Save changes' : 'Save report'}</button>${!ed && S.rpLast?.[fid] ? `<button class="btn" type="button" data-rp-wa="${esc(fid)}" title="The report you just saved, ready to paste in the team's WhatsApp group">Copy for WhatsApp</button>` : ''}${(() => { const m = S.rpDone?.[fid]; return m && Date.now() - m.at < 20000 ? `<span class="msg ok" id="rpMsg-${fid}" role="status">${esc(m.text)}</span>` : `<span class="msg" id="rpMsg-${fid}" role="status"></span>`; })()}${(() => { const m = S.rpStreak?.[fid]; return m && Date.now() - m.at < 30000 ? `<span class="msg ok ach-msg" data-no-tr>${esc(m.text)}</span>` : ''; })()}</div></div></div>`;
}


// ---------- website: users & access (admins only; the database enforces it too) ----------
const ROLES = [['support', 'Support staff (team doctor, physio, physical coach, psychologist): daily report only'], ['admin', 'Admin'], ['head_coach', 'Head Coach'], ['assistant_coach', 'Assistant coach'], ['readiness_owner', 'Readiness owner'], ['title_coach', 'Title coach'], ['analyst', 'Analyst'], ['leadership', 'Leadership: Ketua BTN, Dewan Pengawas (read only)']];
async function loadAdminUsers() {
  S.admin = { ...(S.admin || {}), loading: true, error: '' };
  try { S.admin.users = await PLATFORM.admin.listUsers(); } catch (e) { S.admin.error = e.message; }
  // AI usage this calendar month (WIB); a missing table (AI not set up yet) just hides the panel.
  if (PLATFORM.admin.aiUsage) { try { S.admin.usage = await PLATFORM.admin.aiUsage(`${localDay().slice(0, 8)}01T00:00:00+07:00`); } catch { S.admin.usage = null; } }
  if (PLATFORM.admin.storageUsage && FEAT.capture) { try { S.admin.storage = await PLATFORM.admin.storageUsage(); } catch { S.admin.storage = null; } }
  S.admin.loading = false; render();
}
// V1.15: what the live database and server already have; the rest stays hidden until switched on.
function featuresPanel() {
  if (!PLATFORM?.features) return '';
  const row = (on, name, what) => `<li>${on ? tag('c-High', 'active') : tag('s-proposed', 'pending')} <b>${esc(name)}</b>${on ? '' : ` <span class="note">— ${what}</span>`}</li>`;
  const f = FEAT;
  return `<div class="panel"><h2>What is switched on</h2><ul class="plain">
    ${row(f.capture, 'Scrim capture, Patterns, player trail (V1.13)', 'run <code>supabase/RUN_ON_LIVE_V1_13_TO_V1_15.sql</code> once in Supabase → SQL Editor')}
    ${row(f.draftRoom, 'Draft Room (V1.14)', 'same SQL file')}
    ${row(f.donny, "Coach Donny's readiness system (V1.15)", 'same SQL file')}
    ${row(f.pelatnas, 'Pelatnas board: dates, availability, attendance (V1.16)', 'apply <code>supabase/migrations/20261116120000_pelatnas.sql</code> in Supabase → SQL Editor')}
    ${row(f.support, 'Support staff reports (V1.34)', 'apply <code>supabase/migrations/20261130120000_support_role.sql</code>, then <code>20261130120100_support_reports.sql</code>')}
    ${row(f.reviews, 'Event reviews, roster confirmation, backup check (V1.64)', 'apply <code>supabase/migrations/20261223120000_event_reviews.sql</code> in Supabase → SQL Editor')}
    ${row(f.daily, 'Who can train today (V1.65)', 'apply <code>supabase/migrations/20261224010000_day_status.sql</code> in Supabase → SQL Editor')}
    ${row(f.ai, 'AI: read screenshots, Say it once, Look for patterns', 'deploy the <code>scrim-ai</code> function and set the Claude API key (docs/HUB_V1_13.md, steps 2–3)')}
  </ul><p class="note">Pending parts are hidden for everyone, and the rest of the hub works as before. Reload after switching something on.</p></div>`;
}
// V1.16: screenshot storage. Supabase Free holds 1 GB; screenshots are kept 90 days (policy), then removed
// here by an admin after a confirmation. The confirmed games and their numbers stay.
const STORAGE_LIMIT = 1024 ** 3; const CAPTURE_KEEP_DAYS = 90;
function storagePanel(st, old) {
  if (!st) return '';
  const share = st.bytes / STORAGE_LIMIT; const mb = (b) => `${(b / 1024 ** 2).toFixed(0)} MB`;
  return `<div class="panel" id="storagePanel"><h2>Screenshot storage</h2>
    <p><b>${mb(st.bytes)}</b> of 1 GB (Supabase Free) · ${st.files} file${st.files === 1 ? '' : 's'}${st.oldest ? ` · oldest ${esc(String(st.oldest).slice(0, 10))}` : ''}</p>
    ${share >= 0.8 ? banner('block', `<div><b>Storage ${Math.round(share * 100)}% full.</b> New screenshots will fail when it is full. Delete screenshots older than ${CAPTURE_KEEP_DAYS} days below.</div>`) : share >= 0.6 ? banner('warn', `<div>Storage ${Math.round(share * 100)}% full.</div>`) : ''}
    ${old && old.length ? `${banner('block', `<div><b>Delete ${old.length} screenshot${old.length === 1 ? '' : 's'} older than ${CAPTURE_KEEP_DAYS} days?</b> This cannot be undone. The games read from them stay saved.</div>`)}
      <div class="toolbar"><button class="btn primary" type="button" id="stPurge">Delete ${old.length} file${old.length === 1 ? '' : 's'}</button><button class="btn" type="button" id="stCancel">Cancel</button><span class="msg" id="stMsg" role="status"></span></div>`
    : `<div class="toolbar"><button class="btn" type="button" id="stFind">Find screenshots older than ${CAPTURE_KEEP_DAYS} days</button><span class="msg" id="stMsg" role="status"></span></div>`}</div>`;
}
// V1.27: what the staff think of each AI feature: the base for team preferences and quality reviews after WEC.
function aiFeedbackPanel() {
  const rows = feedbackStats(S.rivals);
  return `<div class="panel"><h2>AI feedback from the staff</h2>
    <p class="note">From "Was this useful?" under every AI output, and from coaches' edits of AI drafts before approving. It is the base for each title's team preferences (approved by the Head Coach) and a monthly AI quality review.</p>
    ${rows.length ? `<div class="tw"><table class="text"><thead><tr><th>AI feature</th><th class="n">Useful</th><th class="n">Not useful</th><th class="n">Wrong</th><th class="n">Edited before approval</th><th class="n">Useful share</th><th>Latest reasons</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="n">${r.useful}</td><td class="n">${r.notUseful}</td><td class="n">${r.wrong}</td><td class="n">${r.edited}</td><td class="n">${r.usefulShare != null ? `${r.usefulShare}%` : '—'}${r.rated && r.rated < 10 ? ' <span class="note">(few)</span>' : ''}</td><td class="note">${r.reasons.map((x) => `${esc(x.title)}: ${esc(x.reason)}`).join(' · ') || '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No feedback yet.</p>'}</div>`;
}
function usagePanel(rows) {
  if (!rows) return '';
  const u = usageSummary(rows); const usd = (x) => `$${x < 1 ? x.toFixed(3) : x.toFixed(2)}`;
  const ACT = { scoreboard: 'Game screenshots', draft: 'Draft screenshots', debrief: 'Say it once', digest: 'Look for patterns' };
  const line = ([k, a]) => `<tr><td>${esc(ACT[k] || k)}</td><td class="n">${a.calls}</td><td class="n">${a.failed || '—'}</td><td class="n">${usd(a.cost)}</td></tr>`;
  return `<div class="panel"><h2>AI use this month</h2>${u.total.calls ? `<div class="tw"><table><thead><tr><th>What</th><th class="n">Calls</th><th class="n">Failed</th><th class="n">Estimated cost</th></tr></thead><tbody>${Object.entries(u.byAction).map(line).join('')}
    <tr><td><b>Total</b></td><td class="n"><b>${u.total.calls}</b></td><td class="n">${u.total.failed || '—'}</td><td class="n"><b>${usd(u.total.cost)}</b></td></tr></tbody></table></div>
    <p class="note">${u.perScreenshot != null ? `About ${usd(u.perScreenshot)} per game screenshot. ` : ''}${Math.round(u.cacheShare * 100)}% of input read from the prompt cache (cheaper).${u.total.unpriced ? ` ${u.total.unpriced} call(s) on a model without a price here are not counted.` : ''} Estimate from token counts and list prices read ${PRICES_READ}; the Claude Console bill is the real figure. Set the monthly spend limit there.</p>` : '<p class="empty">No AI calls this month.</p>'}</div>`;
}
// The titles an account can be given: every team in the menu, what it already has, and, once the database knows them, the
// SEA Games titles that are not open yet (giving one to somebody opens its pages for that person).
const titlesFor = (u) => EVERY_TITLE.filter((t) => FEAT.reviews || u.titles.includes(t) || WEC_TITLES.some((x) => x.id === t));
V['admin-users'] = () => {
  if (!HUB_USER?.isAdmin || !PLATFORM?.admin) return `<div class="panel">${banner('block', '<div>Admins only.</div>')}</div>`;
  S.admin ||= { users: null, loading: false, error: '' };
  if (!S.admin.users && !S.admin.loading && !S.admin.error) setTimeout(loadAdminUsers, 0);
  const users = S.admin.users || [];
  const roleName = (k) => (ROLES.find(([r]) => r === k)?.[1] || k).split(/[:(]/)[0].trim();
  const all = (u) => u.roles.some((r) => ['admin', 'head_coach', 'assistant_coach', 'leadership'].includes(r));
  // Nobody waits unseen: accounts without a role come first, then by name.
  const people = [...users].sort((a, b) => (a.roles.length > 0) - (b.roles.length > 0) || String(a.display_name || a.email).localeCompare(String(b.display_name || b.email)));
  const row = (u) => `<details class="person"><summary><span class="av" data-mono="${esc(monogram(u.display_name || u.email))}" aria-hidden="true"></span><span class="p-n" data-no-tr><b>${esc(u.display_name || u.email)}</b><span class="note">${esc(u.email)}</span></span>
      <span class="p-r">${u.roles.length ? u.roles.map((k) => tag('t-plain', roleName(k))).join(' ') : tag('c-Blocked', 'no access')}</span><span class="p-t note">${all(u) ? 'All titles' : `<span data-no-tr>${esc(u.titles.join(', '))}</span>` }</span><span class="btn small">Edit</span></summary>
    <div class="form"><label class="field" for="ad-${u.id}-name">Display name<input type="text" id="ad-${u.id}-name" value="${esc(u.display_name)}"></label>
    <label class="field wide" for="ad-${u.id}-staff">Staff routing<select id="ad-${u.id}-staff"><option value="">— (title coach / analyst)</option>${STAFF.filter((x) => x.id !== 'user').map((x) => `<option value="${x.id}" ${u.staff_key === x.id ? 'selected' : ''}>${esc(x.name)} — ${esc(x.role)}</option>`).join('')}</select></label>
    <label class="field" for="ad-${u.id}-job">Support staff job<select id="ad-${u.id}-job"><option value="">— (not support staff)</option>${Object.entries(SUPPORT_JOBS).map(([k, j]) => `<option value="${k}" ${u.support_job === k ? 'selected' : ''}>${esc(j.label)}</option>`).join('')}</select></label></div>
    <fieldset class="objpick two"><legend class="note">Roles</legend>${ROLES.map(([k, l]) => `<label><input type="checkbox" id="ad-${u.id}-role-${k}" ${u.roles.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
    <fieldset class="objpick two"><legend class="note">Assigned titles</legend>${(() => { const box = (t) => `<label><input type="checkbox" id="ad-${u.id}-title-${sid(t)}" ${u.titles.includes(t) ? 'checked' : ''}> <span data-no-tr>${esc(t)}</span></label>`; const open = titlesFor(u).filter((t) => WEC_TITLES.some((x) => x.id === t)); const shut = titlesFor(u).filter((t) => !open.includes(t)); return open.map(box).join('') + (shut.length ? `<p class="note" data-no-tr>${L2('Not in the menu yet. Ticking one opens its pages for this person.', 'Belum ada di menu. Jika dicentang, halamannya terbuka untuk orang ini.')}</p>${shut.map(box).join('')}` : ''); })()}</fieldset>
    <div class="toolbar"><button class="btn primary" type="button" data-admin-save="${esc(u.id)}">Save access</button><span class="msg" id="adMsg-${u.id}" role="status"></span></div></details>`;
  return `<div class="panel"><div class="lead">Users &amp; <em>access</em></div>
    <p>Who can sign in and what they can see. The database enforces these rules for every request; this page only changes them.</p>
    <details class="howto"><summary>Who may do what</summary><ul class="plain"><li><b>Admin, Head Coach, assistant coaches:</b> read every title. Admin and Head Coach write every title; assistant coaches write their assigned titles. Head Coach and every assistant coach approve proposals, draft books and opponent cards for all titles.</li>
    <li><b>Leadership (Ketua BTN, Dewan Pengawas):</b> read every title and land on the Main dashboard; they cannot save, approve or see wellbeing data.</li>
    <li><b>Title coaches, analysts:</b> read and write only their assigned titles.</li><li><b>Wellbeing:</b> readiness owner and admins only (until visibility is decided).</li></ul></details>
    <p class="note">To add someone: Supabase dashboard → Authentication → Users → Invite user (their email). They set a password from the email, then appear here with no access until you tick a role.</p>
    <div class="toolbar"><button class="btn" type="button" id="adReload">Reload list</button><button class="btn" type="button" id="adExport">Export all data (JSON)</button><span class="msg" id="adExportMsg" role="status"></span></div>
    ${S.admin.error ? banner('block', `<div>${esc(S.admin.error)}</div>`) : ''}</div>
  <div class="panel"><h2>People (${users.length})</h2><div class="persons">${S.admin.loading && !users.length ? '<p>Loading…</p>' : people.map(row).join('') || '<p class="empty">Nobody yet.</p>'}</div></div>
  ${duo(`${usagePanel(S.admin.usage)}${aiFeedbackPanel()}`, `${FEAT.reviews ? bkUi().panel() : ''}${featuresPanel()}${storagePanel(S.admin.storage, S.admin.old)}`)}`;
};
// Title coaches and analysts see only their assigned games (the database hides the rest anyway).
const restricted = () => !!HUB_USER && !HUB_USER.seesAllTitles;
const titleVisible = (t) => !restricted() || HUB_USER.titles.includes(t);
function groupTitle(gid) { return gid === 'dota' ? 'Dota 2' : gid === 'pubgm' ? 'PUBG Mobile' : GAME_HUBS.find((h) => h.id === gid)?.title || null; }
function groupVisible(g) { if (SUPPORT_ONLY) return ['well', 'guide'].includes(g.id); const t = groupTitle(g.id); return !t || titleVisible(t); }
// Which title a view belongs to (for the "not assigned" notice).
function viewTitle(view) {
  const g = TITLES.find((t) => t.tabs.some(([id]) => id === view)); if (!g) return null;
  if (g.id === 'dota') return 'Dota 2'; if (g.id === 'pubgm') return 'PUBG Mobile';
  return GAME_HUBS.find((h) => h.id === g.id)?.title || null;
}

// ---------- title hubs (MLBB, MLBB Women, eFootball, CS2, CS2 Women) ----------
function teamPage(title) {
  const objs = S.cycle.filter((o) => o.title === title && !['retired', 'rejected'].includes(o.status));
  const base = GAME_HUBS.find((h) => h.title === title)?.team || (title === 'Dota 2' ? 'dota' : 'pubgm'); const t0 = localToday();
  const squad = S.roster[title] || [];
  const Sm = reportSummary(S.reports, title, t0); const spec = GAME_SPEC[title];
  const matches = S.wecMatches.filter((m) => m.title === title && m.date >= t0 && !m.result).sort((a, b) => a.date.localeCompare(b.date));
  return `${S.mode === 'demo' ? `<div class="panel"><div class="lead">${esc(title)}</div></div>` : isExtra(title) ? ntUi().panel(title, base) : ''}${duo(`<div class="panel"><h2>Squad</h2>${squadHtml(title, squad)}${FEAT.reviews && S.mode !== 'demo' ? rcUi().line(title) : ''}
      <p class="note">Focus owner: ${esc(ownerNote(title))}.</p></div>
    <div class="panel"><h2>Objectives</h2>${mdLine(title)}${objs.length ? `<ul class="plain">${objs.map((o) => `<li>${tag(`s-${o.status}`, o.status)} ${esc(o.rec.problem)} <span class="note">— ${esc(nextStep(o, S.rules))}</span></li>`).join('')}</ul>` : '<p class="empty">No objectives yet.</p>'}
    <p class="note">What staff see in VOD or scrims enters the coaching cycle as a staff observation.</p>
    ${S.mode === 'demo' ? '' : `<details><summary class="btn">Add a staff observation</summary>${observationForm(title)}</details>`}</div>`,
    `<div class="panel"><h2>Scrim reports, last 7 days</h2>${Sm.sessions ? `<p><b>${spec.mode === 'points' ? (spec.unit === 'races' ? `${Sm.points} points in ${Sm.matches} races` : `${Sm.points} points in ${Sm.matches} matches`) : `${Sm.won}-${Sm.lost}${Sm.drawn ? `-${Sm.drawn}` : ''}`}</b> over ${Sm.sessions} session${Sm.sessions > 1 ? 's' : ''}${Sm.progress != null ? ` · plan followed ${Sm.progress}/5` : ''} ${trendTag(Sm.trend)}</p>${ldUi().line(title)}` : '<p class="empty">No report in the last 7 days.</p>'}
      ${Sm.carryOver ? `<p class="note">Next session starts from: ${esc(Sm.carryOver.adjust)} (${esc(Sm.carryOver.by)}, ${esc(Sm.carryOver.date)})</p>` : ''}<div class="toolbar"><a class="btn" href="#${base}-reports">${S.mode === 'demo' ? 'Open reports' : 'File or read reports'}</a></div></div>
    ${matches.length ? `<div class="panel"><h2>Matches coming up</h2><ul class="plain rows days">${matches.map((m) => matchRow(m, '<a href="#tour-runbook">Runbook</a>')).join('')}</ul></div>` : ''}`)}`;
}
// V1.65 the game models: one page per team, one overview of all seven for the people who see every team.
const MODEL_TAB = (t) => TEAM_TAB[t] + '-model';
V.models = () => modelPart((ui) => ui.overview(PQ_ORDER.filter(titleVisible)));
V['dota-model'] = () => modelPart((ui) => ui.page('Dota 2'));
V['pubgm-model'] = () => modelPart((ui) => ui.page('PUBG Mobile'));
V['dota-enemy'] = () => modelPart((ui) => ui.rivalPage('Dota 2'));
V['pubgm-enemy'] = () => modelPart((ui) => ui.rivalPage('PUBG Mobile'));
// What a model may read: the hub's own records of its game. Shipped or fetched public Dota 2 matches count as other teams'.
const modelData = (t) => ({ reports: S.reports, games: S.games || [], notes: S.rivals, partners: S.partners,
  ...(t === 'PUBG Mobile' ? (() => { const d = pubgmData(); return { pubgm: { rows: d.rows, team: d.team, points: (r) => d.sc.total(r) } }; })() : {}),
  ...(t === 'Dota 2' ? { dota: { matches: Object.values(S.matches).map((x) => x.m), accounts: new Set(accounts()) } } : {}) });
// A drill of the model goes into the next planned session of the coming week; without one it opens the plan form, filled in.
async function addDrill(title, block) {
  const t0 = localDay(); const day = (x) => `${niceDay(x.date, S.lang)}${x.partner ? ` ${S.lang === 'id' ? 'lawan' : 'vs'} ${x.partner}` : ''}`; const up = scrimSummary(S.scrims, title, t0).upcoming.filter((x) => x.date <= shiftDay(t0, 7));
  const has = up.find((x) => (x.blocks || []).some((b) => b.name === block.name)); if (has) return L2(`Already in the session of ${day(has)}.`, `Sudah ada di sesi ${day(has)}.`);
  const next = up.find((x) => (x.blocks || []).length < MAX_BLOCKS);
  if (next) {
    const rec = { ...next, blocks: [...(next.blocks || []), ...sessionBlocks([block])], focus: next.focus || block.objective };
    if (S.db) await S.db.collection('scrims').doc(rec.id).set(rec); S.scrims = S.scrims.map((x) => (x.id === rec.id ? rec : x));   // a second drill right after this one starts from here
    return L2(`In the session of ${day(next)}. It comes back in that scrim report: met or not met.`, `Masuk ke sesi ${day(next)}. Drill ini muncul lagi di laporan scrim-nya: tercapai atau belum.`);
  }
  const fid = sid(title); S.planBlocks = { ...(S.planBlocks || {}), [fid]: [...(S.planBlocks?.[fid] || []).filter((b) => b.name !== block.name), block].slice(-MAX_BLOCKS) }; S.planPrefill = { ...(S.planPrefill || {}), [title]: { focus: block.objective, drill: '' } };
  setTimeout(() => { location.hash = `${TEAM_TAB[title]}-scrims`; setTimeout(() => { document.getElementById(`spD-${fid}`)?.scrollIntoView?.({ block: 'center' }); setMsg(`spMsg-${fid}`, 'No session is planned for the coming week: the drill is in this plan. Pick the date and partner, then "Add to plan".', 'ok'); }, 120); }, 0);
  return L2('No session is planned for the coming week. Opening the plan…', 'Belum ada sesi yang direncanakan pekan ini. Membuka rencana…');
}
for (const h of GAME_HUBS) {
  if (hasModel(h.title)) { V[`${h.team}-model`] = () => modelPart((ui) => ui.page(h.title)); V[`${h.team}-enemy`] = () => modelPart((ui) => ui.rivalPage(h.title)); }
  V[h.team] = () => wsTeamNav(h.title, 'team') + teamPage(h.title);
  V[`${h.team}-scrims`] = () => scrimsPanel(h.title) + partnerPlanPanel(h.title);
  V[`${h.team}-reports`] = () => reportsPanel(h.title);
  V[`${h.team}-trends`] = () => trendsPage(h.title) + weeklyPanel(h.title);
  V[`${h.team}-weak`] = () => coUi().weaknessPage(h.title) + ownVodPanel(h.title);
  if (gameOf(h.title)) V[`${h.team}-patterns`] = () => capUi().patternsPage(h.title) + breakdownPanel(h.title);
  if (h.draftRoom) V[`${h.team}-draft`] = () => (FEAT.draftRoom ? (drUi() ? drUi().page(h.title) : `<div class="panel">${lazyNote(DRP)}</div>`) : HUB_USER && !HUB_USER.isAdmin ? '<div class="panel"><p class="empty">Not available yet.</p></div>' : `<div class="panel">${banner('warn', '<div>The Draft Room switches on after the V1.14 database update.</div>')}</div>`);
  V[`${h.team}-rivals`] = () => competitorsPanel(h.title);
}
V['dota-scrims'] = () => scrimsPanel('Dota 2') + partnerPlanPanel('Dota 2');
V['dota-reports'] = () => reportsPanel('Dota 2');
V['dota-patterns'] = () => capUi().patternsPage('Dota 2') + breakdownPanel('Dota 2');
V.guide = () => (GD.now() ? GD.now().guidePage : () => `<div class="panel">${lazyNote(GD)}</div>`)({ lang: S.lang, feat: PLATFORM?.features ? FEAT : {}, isAdmin: HUB_USER ? HUB_USER.isAdmin : true, esc, tag });
V['pubgm-scrims'] = () => scrimsPanel('PUBG Mobile') + partnerPlanPanel('PUBG Mobile');
V['pubgm-reports'] = () => reportsPanel('PUBG Mobile');
V['pubgm-rivals'] = () => competitorsPanel('PUBG Mobile');
const ANA_TITLE = { dota: 'Dota 2', pubgm: 'PUBG Mobile', mlbb: 'MLBB', 't-mlbbw': 'MLBB Women', 't-efootball': 'eFootball', 't-cs2': 'CS2', 't-cs2w': 'CS2 Women', ...Object.fromEntries(EXTRA.map((t) => [t.view, t.id])) };
function anaNav(team, here) {
  const items = [['trends', 'Trends'], ...(V[`${team}-weak`] && FEAT.coachAi && tagsOf(ANA_TITLE[team]).length ? [['weak', 'Weaknesses']] : []), ...(V[`${team}-patterns`] && FEAT.capture ? [['patterns', 'Patterns']] : []), ...(V[`${team}-brain`] && FEAT.brainAi && (!HUB_USER || here === 'brain') ? [['brain', 'Ask the AI (Brainstorm)']] : [])];
  return items.length > 1 ? `<nav class="subnav" aria-label="Analysis">${items.map(([k, l]) => `<a href="#${team}-${k}" ${k === here ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>` : '';
}
for (const team of Object.keys(ANA_TITLE)) for (const k of ['trends', 'weak', 'patterns', 'brain']) { const f = V[`${team}-${k}`]; if (f) V[`${team}-${k}`] = () => (k === 'trends' ? wsTeamNav(ANA_TITLE[team], 'trends') : '') + (k === 'brain' && coachNav() ? '' : anaNav(team, k)) + f(); }
V['comp-title'] = () => {
  const ts = WEC_TITLES.map((t) => t.id).filter((t) => titleVisible(t));
  const t = ts.includes(S.compTitle) ? S.compTitle : ts.includes(soonTitle()) ? soonTitle() : ts[0];
  return `<div class="panel"><div class="lead">Notes per title</div></div><nav class="subnav" aria-label="Title">${ts.map((x) => `<button type="button" data-comp-title="${esc(x)}" aria-pressed="${x === t}">${esc(x)}</button>`).join('')}</nav>${t === 'Dota 2' ? dotaScout() : ''}${t ? competitorsPanel(t) : ''}<div class="toolbar"><a class="btn" href="#comp-card">Open the opponent card</a></div>`;
};

V['dota-team'] = () => {
  const d = dotaTeam(); LAST.recs['Dota 2'] = d.recs;
  return `${S.mode === 'demo' ? '' : teamPage('Dota 2')}<div class="panel"><h2>Dota 2 national five — club evidence</h2>${CLUB_BANNER}${rulesFlag('dota-team')}
    <div class="tw"><table class="text"><thead><tr><th>Player</th><th>Club position</th><th class="n">Club games</th><th>Most-played in club tournaments (6+ games, last 120 days)</th><th>Data</th></tr></thead><tbody>
    ${d.pools.map((p) => `<tr><td><b data-no-tr>${esc(nameLabel('Dota 2', p.player))}</b><br><span class="note">acc ${p.account}</span></td><td>${esc(p.posLabel)}</td><td class="n">${p.games}</td>
      <td><div class="chips">${p.pool.filter((e) => e.tier === 'Established').sort((a, b) => b.games - a.games).slice(0, 7).map((e) => `<span class="chip ${e.stale ? 'stale' : ''}" title="last played ${e.daysSince} days before ${esc(SHIPPED)}">${esc(e.name)} <small>${e.games}</small></span>`).join('')}</div></td>
      <td class="note${S.freshPools[p.player] ? '' : ' nil'}">${S.freshPools[p.player] ? `refreshed ${esc(S.freshPools[p.player].slice(0, 10))}` : `retrieved ${SHIPPED}`}</td></tr>`).join('')}</tbody></table></div>
    <details class="howto"><summary>How to read this</summary><p class="note">These counts describe club experience on a hero, not readiness for the national team. Faded chips: last played over 45 days ago. Win rates are left out: at these sample sizes they say little.</p>${evidenceBox(d.evidence)}</details>
    <div class="toolbar"><button class="btn" type="button" id="refreshPools">Refresh from OpenDota (desktop app)</button><span class="msg" id="poolMsg"></span></div>
    </div>
  <p class="note">Proposals from this data are reviewed under <a href="#staff-cycle">Staff → Coaching cycle</a>.</p>`;
};

function draftState() {
  const st = { ours: [], theirs: [], ourBans: [], theirBans: [] };
  S.draft.steps.forEach((h, i) => { const [kind, side] = CM_ORDER[i]; const us = (side === 'A') === S.draft.firstUs; if (kind === 'pick') (us ? st.ours : st.theirs).push(h); else (us ? st.ourBans : st.theirBans).push(h); });
  return st;
}
V['dota-draft'] = () => {
  const P = dotaTeam().pools;
  const oppAgg = S.opp[S.draft.opp];
  const oppPools = oppAgg ? scoutingReport(oppAgg, S.heroes, P).players : [];
  const ctx = { heroes: S.heroes, pools: P, oppPools };
  const i = S.draft.steps.length, done = i >= CM_ORDER.length, st = draftState();
  const [kind, side] = done ? ['', ''] : CM_ORDER[i];
  const usTurn = !done && ((side === 'A') === S.draft.firstUs);
  let sug = [];
  if (!done && usTurn) sug = suggest(st, ctx, { kind, top: 6 });
  if (!done && !usTurn) {
    const taken = new Set(S.draft.steps);
    sug = oppPools.flatMap((op) => [...op.pool].sort((a, b) => b.games - a.games).slice(0, 4).filter((e) => !taken.has(e.hero)).map((e) => ({ hero: e.hero, name: e.name, score: e.games / 10, reasons: [`${op.player}: ${e.games} club tournament games`] }))).sort((a, b) => b.score - a.score).slice(0, 6);
  }
  const ev = evaluateDraft(st, ctx);
  const board = CM_ORDER.map(([k, sd], j) => { const us = (sd === 'A') === S.draft.firstUs; const h = S.draft.steps[j]; return `<div class="slot ${us ? 'us' : 'them'} ${k} ${j === i ? 'cur' : ''}"><span class="s">${j + 1} · ${us ? 'Our' : 'Their'} ${k}</span><span class="h">${h ? esc(hname(h)) : '—'}</span></div>`; }).join('');
  const names = Object.values(S.heroes).map((h) => `<option value="${esc(h.name)}"></option>`).join('');
  return `<div class="panel"><h2>Draft room — Captains Mode</h2>${rulesFlag('dota-draft')}
    <p class="note">A preparation tool. Suggestions weigh our players' <b>club</b> hero experience, composition gaps and denial of the opponent's club comfort heroes. Counterpick and synergy are not scored. The coach decides.</p>
    <div class="form"><label class="field" for="dFirst">First action<select id="dFirst"><option value="us" ${S.draft.firstUs ? 'selected' : ''}>Indonesia</option><option value="them" ${!S.draft.firstUs ? 'selected' : ''}>Opponent</option></select></label>
    <label class="field" for="dOpp">Opponent<select id="dOpp"><option value="">No scouting data</option>${Object.values(S.opp).map((o) => `<option value="${o.code}" ${S.draft.opp === o.code ? 'selected' : ''}>${esc(o.nation)}</option>`).join('')}</select></label>
    <label class="field" for="dHero">${done ? 'Draft complete' : `Step ${i + 1}: ${usTurn ? 'our' : 'their'} ${kind}`}<input type="text" id="dHero" list="heroNames" placeholder="Type a hero" ${done ? 'disabled' : ''}></label></div>
    <datalist id="heroNames">${names}</datalist>
    <div class="toolbar"><button class="btn primary" type="button" id="dLock" ${done ? 'disabled' : ''}>Lock in</button><button class="btn" type="button" id="dUndo" ${i ? '' : 'disabled'}>Undo</button><button class="btn" type="button" id="dReset">Reset</button>
      <button class="btn" type="button" id="dSaveA">Save as Draft A</button><button class="btn" type="button" id="dSaveB">Save as Draft B</button><span class="msg" id="dMsg"></span></div>
    <div class="board">${board}</div></div>
  <div class="cols"><div class="panel"><h2>${done ? 'Draft finished' : usTurn ? `Our ${kind}: suggestions` : `Their ${kind}: what to expect`}</h2>
      ${done ? '<p class="empty">All 24 steps filled.</p>' : sug.length ? `<div class="sugg">${sug.map((s) => `<button type="button" data-hero="${s.hero}"><b>${esc(s.name)}</b><span class="sc"></span><small>${s.reasons.map(esc).join(' · ')}</small></button>`).join('')}</div>` : '<p class="empty">No evidence-backed suggestion here.</p>'}</div>
    <div class="panel"><h2>Our draft so far</h2>
      <div class="terms"><div class="stat"><span class="k">Club comfort</span><span class="v">${round(ev.terms.execution, 2)}</span></div><div class="stat"><span class="k">Composition gaps</span><span class="v">${round(ev.terms.structure, 1)}</span></div><div class="stat"><span class="k">Denial</span><span class="v">${round(ev.terms.denial, 2)}</span></div><div class="stat"><span class="k">Matchups</span><span class="note">not scored</span></div></div>
      ${ev.assignment.length ? `<div class="h3">Who plays what</div><div class="chips">${ev.assignment.map((a) => `<span class="chip">${esc(hname(a.hero))} <small>${esc(a.player)}</small></span>`).join('')}</div>` : ''}
      <div class="h3">Vulnerabilities</div>${ev.vulns.length ? `<ul class="plain">${ev.vulns.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>` : '<p class="empty">None flagged yet.</p>'}</div></div>
  <div class="panel"><h2>Compare two drafts</h2>${Object.keys(S.draft.saved).length < 2 ? '<p class="empty">Save a draft as A and another as B.</p>' : (() => {
    const c = compareDrafts(S.draft.saved.A, S.draft.saved.B, ctx, ['Draft A', 'Draft B']);
    return `<p><b>A</b>: ${S.draft.saved.A.ours.map(hname).join(', ')}<br><b>B</b>: ${S.draft.saved.B.ours.map(hname).join(', ')}</p><p><b>${c.preferred}</b> scores higher on these terms (margin ${round(c.margin, 2)}):</p><ul class="plain">${c.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>${c.caveat ? `<p class="note">${esc(c.caveat)}</p>` : ''}`;
  })()}</div>`;
};

function goldChart(m, a) {
  if (!m.gadv) return '';
  const sign = a.side === 'radiant' ? 1 : -1; const g = m.gadv.map((v) => v * sign);
  const W = Math.max(280, Math.min(720, (window.innerWidth || 1024) - 70)), H = 220, L = 52, R = 12, T = 14, B = 26;
  const lim = Math.ceil(Math.max(2000, ...g.map(Math.abs)) / 5000) * 5000;
  const x = (i) => L + (i / (g.length - 1)) * (W - L - R), y = (v) => T + (1 - (v + lim) / (2 * lim)) * (H - T - B);
  const mins = g.length - 1, step = mins > 40 || W < 480 ? 10 : 5, roshTeamOurs = a.side === 'radiant' ? 2 : 3;
  const say = (i) => `${i}': ${g[i] > 0 ? '+' : ''}${(g[i] / 1000).toFixed(1)}k`; const bw = (W - L - R) / (g.length - 1);
  return `<figure class="trend chart"><figcaption><span>Net worth difference by minute, our side positive</span><span class="tv" data-no-tr>${say(g.length - 1)}</span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Net worth difference by minute, our side positive">
    ${[-lim, -lim / 2, 0, lim / 2, lim].map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)" stroke-width="${t === 0 ? 1.5 : 1}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${t > 0 ? '+' : ''}${t / 1000}k</text>`).join('')}
    ${Array.from({ length: Math.floor(mins / step) + 1 }, (_, k) => k * step).map((mm) => `<text x="${x(mm)}" y="${H - 8}" text-anchor="middle">${mm}'</text>`).join('')}
    <path d="${g.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}" class="tline"/>
    ${m.obj.filter((o) => o[1] === 'CHAT_MESSAGE_ROSHAN_KILL').map((r, k) => { const xi = x(Math.min(mins, r[0] / 60)); const us = +r[3] === roshTeamOurs; return `<line x1="${xi}" x2="${xi}" y1="${T}" y2="${H - B}" stroke="${us ? 'var(--good)' : 'var(--bad)'}" stroke-dasharray="3 3"/><text x="${xi > W - 76 ? xi - 4 : xi + 3}" y="${T + 10 + (k % 3) * 14}"${xi > W - 76 ? ' text-anchor="end"' : ''}>${us ? 'Our' : 'Their'} Rosh</text>`; }).join('')}
    ${g.map((v, i) => `<g class="tm"><rect x="${(x(i) - bw / 2).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H - T - B}" class="th"/><title>${say(i)}</title></g>`).join('')}
  </svg><p class="note">Dashed lines: Roshan kills.</p></figure>`;
}
function importReportBox() {
  const r = S.importReport; if (!r) return '';
  return banner(r.ok ? 'ok' : 'block', `<div><b>${r.ok ? `Imported match ${r.match.id}` : 'Import failed'}.</b>${r.problems.length ? `<ul class="plain">${r.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}${r.warnings.length ? `<ul class="plain">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</div>`);
}
V['dota-post'] = () => {
  const ids = Object.keys(S.matches).map(Number).sort((a, b) => S.matches[b].m.start - S.matches[a].m.start);
  if (!S.matches[S.selMatch]) S.selMatch = ids[0];
  const rec = S.matches[S.selMatch];
  let body = '';
  if (rec) {
    try {
      const r = dotaMatchPipeline(rec, accounts(), S.heroes); const a = r.analysis; LAST.recs['Dota 2'] = r.recs;
      body = `<div class="panel"><h2>${esc(a.ourTeam || 'Our side')} vs ${esc(a.opponent || 'opponent')} — ${a.won ? 'won' : 'lost'} in ${mmss(a.duration)} ${ctxTag(r.context.context)}</h2>
        ${r.context.context !== 'national' ? banner('real', `<div><b>${r.context.tracked}/5 national players in this match.</b> This is a club match: it describes those players in their club, not the national team.</div>`) : ''}
        ${rulesFlag('dota-post')}${goldChart(rec.m, a)}${evidenceBox(r.evidence)}</div>
        <div class="cols"><div class="panel"><h2>Findings, in match order</h2>${findingList([...r.evidence].sort((x, y) => (x.at ?? -1) - (y.at ?? -1)))}</div>
        <div class="panel"><h2>Proposals for the title coach</h2>${recList(r.recs, 'Dota 2')}</div></div>
        <div class="panel"><details class="fold"><summary><h2>Rule-based review</h2></summary>${coachPanel(r.coach)}</details></div>`;
    } catch (e) { body = banner('block', `<div>${esc(e.message)}</div>`); }
  }
  return `<div class="panel"><h2>Import a match</h2>
    <details class="howto"><summary>How to get the file</summary><ol class="plain">${IMPORT_HELP.map((h) => `<li>${esc(h)}</li>`).join('')}</ol></details>
    <div class="form"><label class="field" for="mFile">Load OpenDota JSON file<input type="file" id="mFile" accept=".json,application/json,.txt"></label>
    <label class="field" for="mSel">Imported matches<select id="mSel">${ids.map((id) => `<option value="${id}" ${id === S.selMatch ? 'selected' : ''}>${id} · ${esc(S.matches[id].m.rteam || '?')} vs ${esc(S.matches[id].m.dteam || '?')}</option>`).join('')}</select></label></div>
    <details class="howto"><summary>Other ways to import</summary><label class="field" for="mPaste">Or paste the JSON<textarea id="mPaste" placeholder='{"match_id": …, "players": […]}'></textarea></label>
    <div class="toolbar"><button class="btn primary" type="button" id="mParse">Import pasted JSON</button></div>
    <p class="note"><b>Desktop shortcut (Claude desktop app only, not yet verified on the published page):</b></p>
    <div class="toolbar"><input type="text" id="mId" inputmode="numeric" placeholder="Match ID" aria-label="Match ID" style="max-width:200px"><button class="btn" type="button" id="mFetch">Fetch via browser pane</button></div></details><div class="msg" id="mMsg"></div>
    ${importReportBox()}</div>${body}`;
};

function dotaScout() {
  const P = dotaTeam().pools; const agg = S.opp[S.selNation];
  const list = WEC_DOTA.map((n) => { const o = Object.values(S.opp).find((x) => x.nation === n); return `<option value="${o ? o.code : ''}" ${o && o.code === S.selNation ? 'selected' : ''} ${o ? '' : 'disabled'}>${esc(n)}${o ? '' : ' — not scouted'}</option>`; }).join('');
  let body = '';
  if (agg) {
    const r = scoutingReport(agg, S.heroes, P);
    const o = runCoaches(r.findings, [], dotaAdapter, { clubData: true, matchupsLoaded: false });
    body = `<div class="panel"><h2>Scouting report — ${esc(r.nation)}</h2>${banner('real', '<div><b>Club evidence of their players.</b> No national-team draft data exists for this five.</div>')}${rulesFlag('dota-scout')}
      <p class="note">Coach: ${esc(r.coach)}.</p><details class="howto"><summary>Where the data comes from</summary><p class="note">${esc(agg._source)}</p></details>
      <div class="tw"><table class="text"><thead><tr><th>Player</th><th>Likely role</th><th class="n">Club games</th><th>Most played</th><th class="n">Heroes with 5+ games</th></tr></thead><tbody>
      ${r.players.map((p) => `<tr><td><b>${esc(p.player)}</b></td><td>${esc(p.posLabel)}</td><td class="n">${p.games}</td><td><div class="chips">${[...p.pool].sort((a, b) => b.games - a.games).slice(0, 5).map((e) => `<span class="chip">${esc(e.name)} <small>${e.games}</small></span>`).join('')}</div></td><td class="n">${p.depth}</td></tr>`).join('')}
      ${agg.roster.filter((x) => !x.account).map((x) => `<tr><td><b>${esc(x.ign)}</b></td><td colspan="4">${tag('v-none', 'No data')} <span class="note">${esc(x.match_status)}</span></td></tr>`).join('')}</tbody></table></div></div>
      <div><div class="panel"><h2>Countermeasures to consider</h2><div class="h3">Ban candidates (most played)</div><ol class="plain">${r.banPlan.map((b) => `<li><b>${esc(b.name)}</b> — ${esc(b.player)}, ${b.games} games (${pct(b.share)} of their games)</li>`).join('')}</ol>
        <div class="h3">Contested heroes</div>${r.contested.length ? bothPlay(r.contested.slice(0, 10)) : '<p class="empty">None.</p>'}
        <div class="h3">Not available</div><ul class="plain">${r.blocked.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div>
      </div>
      <details class="howto"><summary>More detail: findings and rule-based review</summary><div class="h3">Findings</div>${findingList(r.findings.map((f) => ({ ...f, context: 'club' })))}<div class="h3">Rule-based review</div>${coachPanel(o)}</details>`;
  }
  return `<div class="panel"><h2>Player-pool scouting</h2><p class="note">Built from each registered player's club tournament games on OpenDota. Loaded: Mongolia.</p><div class="form"><label class="field" for="nSel">Opponent<select id="nSel">${list}</select></label></div></div>${body}`;
}
// Heroes both sides play, as a small table: names can be numbers ("423"), so theirs and ours have their own column and
// the games stand in brackets. Our names as the roster spells them.
function bothPlay(list) {
  const ours = (n) => (S.roster['Dota 2'] || []).find((p) => p.toLowerCase() === String(n).toLowerCase()) || n; const g = (n) => ` <span class="note">(${n})</span>`;
  return `<div class="tw" data-no-tr><table><thead><tr><th>Hero</th><th>${esc(TL('Them (games)', 'Mereka (game)'))}</th><th>${esc(TL('Us (games)', 'Kita (game)'))}</th></tr></thead><tbody>${list.map((c) => `<tr><td><b>${esc(c.name || c.hero)}</b></td><td>${esc(c.them)}${g(c.theirGames)}</td><td>${esc(ours(c.us))}${g(c.ourGames)}</td></tr>`).join('')}</tbody></table></div>`;
}
V['dota-scout'] = () => `${dotaScout()}<details class="howto"><summary>Notes, tiers and VODs</summary>${competitorsPanel('Dota 2')}</details>`;

V['dota-review'] = () => {
  const recs = Object.values(S.matches).map((rec) => { try { return dotaMatchPipeline(rec, accounts(), S.heroes); } catch { return null; } }).filter(Boolean);
  const nat = recs.filter((r) => r.context.context === 'national');
  const byArea = {};
  for (const r of nat) for (const f of r.evidence) if (f.severity < 0) (byArea[f.area] ||= new Set()).add(r.analysis.matchId);
  const rec = Object.entries(byArea).filter(([, s]) => s.size >= 2);
  return `<div class="panel"><h2>Series / match-day review — national-team matches only</h2>
    ${nat.length ? '' : banner('info', `<div><b>No national-team matches imported yet.</b> ${recs.length} club match(es) are in the hub; they are excluded here so club results are not read as national-team form. Import pelatnas scrims with all five players.</div>`)}
    ${nat.length ? `<h3 class="h3">Recurring problems (2+ matches)</h3>${rec.length ? `<ul class="plain">${rec.map(([a, s]) => `<li><b>${esc(a)}</b> — ${s.size} of ${nat.length} matches</li>`).join('')}</ul>` : '<p class="empty">Nothing repeats yet.</p>'}` : ''}
    <div class="tw"><table><thead><tr><th>Match</th><th>Context</th><th>Result</th><th class="n">Problems</th></tr></thead><tbody>
    ${recs.map((r) => `<tr><td>${r.analysis.matchId}</td><td>${ctxTag(r.context.context)}</td><td>${r.analysis.won ? 'Won' : 'Lost'}</td><td class="n">${r.evidence.filter((f) => f.severity < 0).length}</td></tr>`).join('')}</tbody></table></div></div>`;
};

// PUBG Mobile
function pubgmHeader(d) {
  return `${S.mode === 'demo' ? DEMO_BANNER : `<p class="note"><b>Operational data only.</b> ${S.pubgm.logged.matches.length} logged match rows, ${S.pubgm.logged.fights.length} fight rows.</p>`}${rulesFlag('pubgm-team')}
    ${d.teams.length ? `<label class="field" for="pTeam">Our team label<select id="pTeam">${d.teams.map((t) => `<option ${t === d.team ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}`;
}
V['pubgm-team'] = () => {
  const d = pubgmData(); const p = pubgmRun(d); LAST.recs['PUBG Mobile'] = p.recs;
  const top = S.mode === 'demo' ? '' : teamPage('PUBG Mobile');
  if (p.insufficient) return `${top}<div class="panel"><h2>From the match log</h2>${pubgmHeader(d)}${banner('info', `<div><b>Not enough evidence.</b> ${esc(p.insufficient)}</div>`)}<div class="toolbar"><a class="btn primary" href="#pubgm-log">Log scrims</a>${S.mode === 'live' ? '<button class="btn" type="button" id="modeBtn2">See the demo sandbox</button>' : ''}</div></div>`;
  const me = teamSummary(d.rows, d.team, d.sc); const st = standings(d.rows, d.sc);
  const classes = ['favourable', 'unfavourable', 'avoidable', 'necessary', 'necessary-lost', 'even'];
  return `${top}<div class="panel"><h2>Tournament performance ${ctxTag(S.mode === 'demo' ? 'demo' : 'national')}</h2>${pubgmHeader(d)}
    <div class="stats"><div class="stat"><span class="k">Points</span><span class="v">${me.total}</span></div><div class="stat"><span class="k">Per match</span><span class="v">${round(me.ppm, 1)}</span><span class="note">${round(me.placePPM, 1)} place + ${round(me.elimPPM, 1)} elim</span></div>
    <div class="stat"><span class="k">Avg placement</span><span class="v">${round(me.avgPlace, 1)}</span></div><div class="stat"><span class="k">Top-8</span><span class="v">${me.top8}/${me.matches}</span></div></div>${evidenceBox(p.evidence)}</div>
  <div class="cols"><div class="panel"><h2>Findings</h2>${findingList(p.evidence)}</div><div class="panel"><h2>Proposals for the title coach</h2>${recList(p.recs, 'PUBG Mobile')}</div></div>
  <div class="cols"><div class="panel"><h2>Drops</h2>${p.drops.table.length ? `<div class="tw"><table><thead><tr><th>Drop</th><th class="n">Times</th><th class="n">Contested</th><th class="n">Out zone 1</th><th class="n">Vehicle by 3:00</th><th class="n">Pts/match</th></tr></thead><tbody>
    ${p.drops.table.map((x) => `<tr><td>${esc(x.spot)}</td><td class="n">${x.n}</td><td class="n">${x.contestedOf ? x.contested : '–'}</td><td class="n">${x.earlyOut}</td><td class="n">${x.vehicleOf ? x.vehicle : '–'}</td><td class="n">${round(x.ppm, 1)}</td></tr>`).join('')}</tbody></table></div><p class="note">From staff tags, not coordinates.</p>` : '<p class="empty">No drop spot written down yet.</p>'}</div>
   <div class="panel"><h2>Fights</h2>${p.ff.rows.length ? `<div class="stats">${classes.map((c) => `<div class="stat"><span class="k">${esc(c)}</span><span class="v">${p.ff.rows.filter((r) => r.cls === c).length}</span></div>`).join('')}</div>` : '<p class="empty">No fights logged.</p>'}</div></div>
  <div class="panel"><h2>Lobby standings</h2><div class="tw"><table><thead><tr><th>#</th><th>Team</th><th class="n">Pts</th><th class="n">WWCD</th><th class="n">Avg place</th></tr></thead><tbody>
    ${st.map((t, i) => `<tr ${t.team === d.team ? 'class="me"' : ''}><td>${i + 1}</td><td>${esc(t.team)}</td><td class="n">${t.total}</td><td class="n">${t.wwcd}</td><td class="n">${round(t.avgPlace, 1)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="panel"><details class="fold"><summary><h2>Rule-based review</h2></summary>${coachPanel(p.coach)}</details></div>`;
};

const MATCH_TEMPLATE = `${MATCH_COLUMNS.join(',')}\nS101,2026-11-10,D1,Pelatnas scrim,Erangel,4,INA,6,5,2,3,0,1610,Yasnaya,0,1,4,early,edge,balanced`;
const FIGHT_TEMPLATE = `${FIGHT_COLUMNS.join(',')}\nS101,INA,640,2,us,0,2,1,2,0,0,compound fight east`;
export function checkPubgmImport(mText, fText) {
  const errs = [];
  const rows = mText ? parseCSV(mText) : [], fights = fText ? parseCSV(fText) : [];
  if (/SYNTHETIC/i.test(mText + fText)) errs.push('These rows are marked SYNTHETIC. Demo data cannot be imported as operational data.');
  if (rows.length) { const missing = ['match_id', 'date', 'session', 'map', 'team', 'placement', 'elims', 'died_phase'].filter((c) => !(c in rows[0])); if (missing.length) errs.push(`Match CSV is missing column(s): ${missing.join(', ')}. Copy the template header.`); }
  errs.push(...validateMatches(rows, today()));
  fights.forEach((r, i) => { if (!r.match_id || !r.team) errs.push(`fight row ${i + 2}: match_id and team are required`); });
  if (!rows.length && !fights.length) errs.push('Paste or load at least one CSV.');
  return { rows, fights, errs };
}
// V1.28: the log page in plain steps, with a column guide a coach can read (what to write, an example, needed or not).
const MATCH_GUIDE = [
  ['match_id', 'Match code; the same for every team in that match and in the fight rows', true],
  ['date', 'Date, YYYY-MM-DD', true], ['session', 'Session or day code', true], ['event', 'Name of the scrim or event'], ['map', 'Map name', true],
  ['lobby_strength', 'How strong the lobby was, 1–5 (staff estimate)'], ['team', 'Team tag as shown in the lobby', true], ['placement', 'Final place, 1–16', true],
  ['elims', 'Total kills', true], ['elims_early, elims_mid, elims_late', 'Kills early, mid and late game (optional; must add up to elims)'],
  ['survival_s', 'Seconds survived'], ['drop_spot', 'Where the team landed'], ['drop_contested', '1 if another team landed there too, else 0'],
  ['vehicle_by_3min', '1 if the team had a vehicle by minute 3, else 0'], ['died_phase', 'Zone in which the team was wiped out; 0 = alive at the end', true],
  ['zone_entry', 'early, late or forced'], ['position', 'edge or center'], ['strategy', 'aggressive, balanced or passive'],
];
const FIGHT_GUIDE = [
  ['match_id', 'Same match code as in the match rows', true], ['team', 'Team tag (usually ours)', true], ['t_s', 'When the fight started, seconds from match start'],
  ['phase', 'Zone number at the time'], ['initiator', 'us or them: who started it'], ['zone_forced', '1 if the zone forced the fight, else 0'],
  ['knocks_for, knocks_against', 'Knocks we made / knocks we took'], ['finishes_for', 'Finishes we made'], ['team_deaths', 'Our players who died'],
  ['third_party', '1 if a third team joined, else 0'], ['notes', 'One short line'],
];
function guideTable(rows, template) {
  const [head, ex] = template.split('\n').map((l) => l.split(',')); const exOf = (cols) => cols.split(', ').map((c) => ex[head.indexOf(c)] ?? '').join(', ');
  return `<div class="tw"><table class="text"><thead><tr><th>Column</th><th>What to write</th><th>Example</th><th>Needed</th></tr></thead><tbody>${rows.map(([c, what, need]) => `<tr><td><code data-no-tr>${esc(c)}</code></td><td>${esc(what)}</td><td data-no-tr data-iso>${esc(exOf(c))}</td><td>${need ? '✓' : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
V['pubgm-log'] = () => `${FEAT.coachAi ? coUi().brSection() : ''}<div class="panel"><h2>Log scrims and fights</h2>
  ${S.mode === 'demo' ? DEMO_BANNER + '<p class="empty">Logging is switched off in the demo sandbox.</p>' : `
  <p>Record every PUBG Mobile scrim match here. Team, Trends and the Strategy sim read from this log.</p>
  ${S.dbState === 'live' ? '<p class="note"><b>Shared log connected.</b></p>' : banner('synth', `<div><b>Shared log not connected</b> (${esc(S.dbState)}). Rows stay in this browser tab only and are lost on reload.</div>`)}
  <div class="stats"><div class="stat"><span class="k">Match rows logged</span><span class="v">${S.pubgm.logged.matches.length}</span></div><div class="stat"><span class="k">Fight rows logged</span><span class="v">${S.pubgm.logged.fights.length}</span></div></div>
  <h3>How to log</h3><ol>
    <li>Press <b>Copy template</b> and paste it into a spreadsheet (Excel or Google Sheets). Fill one row per team per match, the whole lobby, not only us.</li>
    <li>Optional: fill the fight template, one row per fight you tag from the VOD.</li>
    <li>Copy the filled rows (with the header row) into the boxes below, or load the CSV file.</li>
    <li>Press <b>Check and save</b>. If a row is wrong, the hub says which row and why; nothing is saved until every row is right.</li></ol>
  <div class="cols"><div><h3>1. Match results <span class="note">(needed)</span></h3><p class="note">One row per team per match.</p>
    <label class="field" for="lMatches">Match rows (CSV)<textarea id="lMatches" placeholder="${esc(MATCH_TEMPLATE)}"></textarea></label>
    <div class="toolbar"><button class="btn" type="button" data-copy="match">Copy template</button><input type="file" id="lMatchFile" accept=".csv,text/csv" aria-label="Load match CSV file"></div></div>
  <div><h3>2. Fights <span class="note">(optional)</span></h3><p class="note">One row per fight, with the same match code.</p>
    <label class="field" for="lFights">Fight rows (CSV)<textarea id="lFights" placeholder="${esc(FIGHT_TEMPLATE)}"></textarea></label>
    <div class="toolbar"><button class="btn" type="button" data-copy="fight">Copy template</button><input type="file" id="lFightFile" accept=".csv,text/csv" aria-label="Load fight CSV file"></div></div></div>
  <div class="toolbar"><button class="btn primary" type="button" id="lSave">Check and save</button></div><div id="lMsg" class="msg" role="status"></div>
  <p class="note">${S.pubgm.logged.matches.length} match rows · ${S.pubgm.logged.fights.length} fight rows logged.</p></div>
  <div class="panel"><h2>What to write in each column</h2>
    <details${globalThis.matchMedia?.('(max-width:640px)').matches ? '' : ' open'}><summary><b>Match rows</b></summary>${guideTable(MATCH_GUIDE, MATCH_TEMPLATE)}</details>
    <details><summary><b>Fight rows</b></summary>${guideTable(FIGHT_GUIDE, FIGHT_TEMPLATE)}</details>
    <p class="note">0/1 columns: 1 = yes, 0 = no. Leave a cell empty when you do not know; never guess a number.</p>`}</div>`;

V['pubgm-sim'] = () => {
  const d = pubgmData();
  const nm = new Set(d.rows.filter((r) => r.team === d.team).map((r) => r.match_id)).size;
  if (nm < PUBGM_MIN_MATCHES) return `<div class="panel"><h2>Strategy simulator</h2>${pubgmHeader(d)}${banner('info', `<div><b>Not enough logged matches (${nm}).</b> The simulator needs at least ${PUBGM_MIN_MATCHES} of our matches to draw from.</div>`)}</div>`;
  const cfg = S.pubgm.sim || (S.pubgm.sim = { matches: 6, ourPts: 0, rival: '', rivalPts: 0, assumptions: JSON.parse(JSON.stringify(DEFAULT_ASSUMPTIONS)) });
  const out = simulate({ rows: d.rows, team: d.team, sc: d.sc, matches: cfg.matches, iters: 3000, assumptions: cfg.assumptions, rival: cfg.rival ? { team: cfg.rival, ourPoints: cfg.ourPts, theirPoints: cfg.rivalPts } : null });
  const max = Math.max(...out.results.map((r) => r.p90)) * 1.08 || 1;
  return `<div class="panel"><h2>Strategy simulator</h2>${pubgmHeader(d)}${rulesFlag('pubgm-sim')}
    <p>Ranges of points from our own logged matches (or editable assumptions where a plan has fewer than 6 logged matches). Not a prediction of event results.</p>
    <div class="form"><label class="field" for="sN">Matches left<input type="number" id="sN" min="1" max="24" value="${cfg.matches}"></label><label class="field" for="sOur">Our points now<input type="number" id="sOur" value="${cfg.ourPts}"></label>
    <label class="field" for="sRival">Rival<select id="sRival"><option value="">None</option>${d.teams.filter((t) => t !== d.team).map((t) => `<option ${t === cfg.rival ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><label class="field" for="sRivalPts">Rival points now<input type="number" id="sRivalPts" value="${cfg.rivalPts}"></label></div>
    <div class="toolbar"><button class="btn primary" type="button" id="sRun">Run</button></div>
    ${out.results.map((r) => `<div class="simrow"><div><b>${esc(r.label)}</b><br><span class="note">${esc(r.basis === 'data' ? 'from our matches' : 'assumption-based')}</span></div>
      <div class="simtrack"><span class="rng" style="left:${(r.p10 / max) * 100}%;width:${((r.p90 - r.p10) / max) * 100}%"></span><span class="med" style="left:${(r.p50 / max) * 100}%"></span></div>
      <div class="note">P10 <b>${round(r.p10)}</b> · median <b>${round(r.p50)}</b> · P90 <b>${round(r.p90)}</b>${r.pBeatRival != null ? `<br>Ahead of ${esc(cfg.rival)} in ${pct(r.pBeatRival)} of simulated runs` : ''}</div></div>`).join('')}
    <p class="note">${esc(out.caveat)}</p></div>
  <div class="panel"><h2>Assumptions</h2><div class="tw"><table><thead><tr><th>Plan</th><th>Elims ×</th><th>Early-exit change</th><th>Placement shift</th></tr></thead><tbody>
    ${Object.entries(cfg.assumptions).map(([k, a]) => `<tr><td>${esc(a.label)}</td><td><input type="number" step="0.1" id="as-${k}-elimMult" value="${a.elimMult}" aria-label="${esc(a.label)} elimination multiplier"></td><td><input type="number" step="0.01" id="as-${k}-earlyExitAdd" value="${a.earlyExitAdd}" aria-label="${esc(a.label)} early exit change"></td><td><input type="number" step="1" id="as-${k}-placeShift" value="${a.placeShift}" aria-label="${esc(a.label)} placement shift"></td></tr>`).join('')}</tbody></table></div><p class="note">Staff judgements, not measured effects.</p></div>`;
};


// Staff: coaching cycle
const opt = (arr, sel) => arr.map((x) => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const firstOpen = () => S.cycle.find((x) => x.status === 'proposed')?.id;   // one review form stands open; the others open with a tap
function cycleCard(o) {
  const changed = changedSince(o.rules, S.rules);
  const t = trail(o);
  const open = !['retired'].includes(o.status);
  return `<article class="obj" id="${esc(o.id)}"><header><div><span class="note">${esc(o.title)} · ${esc(o.id)} · proposed ${esc(dayAt(o.createdAt))} by ${esc(o.proposedBy)} · <b>for ${esc(o.assignedTo || owner(o.title).name)}</b></span>
      <h3>${esc(o.rec.problem)}</h3></div>${tag(`s-${o.status}`, o.status.replace('-', ' '))}</header>
    ${changed.length ? banner('block', `<div><b>Rules changed since proposal:</b> ${changed.map((c) => `${esc(c.label || c.id)} ${esc(c.from)} → ${esc(c.to)}`).join('; ')}. Re-check the evidence before practising.</div>`) : ''}
    <dl class="kv small"><dt>Evidence</dt><dd>${o.rec.evidence.map((e) => `${esc(e.title)} <span class="note">(${esc(e.kind)}, n=${e.n ?? '—'}, ${esc(CONTEXT_LABEL[e.context] || e.context)}, ${esc(e.source)}, ${esc(e.retrieved)})</span>`).join('<br>')}</dd>
      ${o.rec.uncertainty.length ? `<dt>Uncertainty</dt><dd>${o.rec.uncertainty.map(esc).join('<br>')}</dd>` : ''}
      <dt>Drill</dt><dd>${esc(o.objective.drill)}</dd><dt>Success</dt><dd>${esc(o.objective.success)}</dd><dt>Next step</dt><dd><b>${esc(nextStep(o, S.rules))}</b></dd></dl>
    ${o.reviews.length ? `<div class="h3">Reviews</div><ul class="plain">${o.reviews.map((r) => `<li><b>${esc(r.decision)}</b> by ${esc(r.reviewer)}, ${esc(fmtWib(r.at))}${r.reason ? ` — ${esc(r.reason)}` : ''}</li>`).join('')}</ul>` : ''}
    ${t.length ? `<div class="h3">Sessions → decisions</div><ul class="plain">${t.map(({ session: s, decision: d }) => `<li><b>${esc(s.id)}</b> ${esc(s.date)} · ${esc(s.owner)} · ${esc(s.execution)} · result <b>${esc(s.result)}</b>${s.measure ? ` (${esc(s.measure)})` : ''}${s.context?.opponent ? ` · vs ${esc(s.context.opponent)}` : ''}${d ? ` → <b>${esc(d.decision)}</b> by ${esc(d.by)}: ${esc(d.reason)}` : ' → <i>no decision yet</i>'}</li>`).join('')}</ul>` : ''}
    ${open ? `<div class="acts">${CAN_APPROVE ? `<details ${o.id === firstOpen() ? 'open' : ''}><summary class="btn">Review</summary><div class="form">
      <label class="field" for="rv-d-${o.id}">Decision<select id="rv-d-${o.id}">${opt(REVIEW)}</select></label>${HUB_USER ? `<label class="field" for="rv-n-${o.id}">Reviewer<input type="text" id="rv-n-${o.id}" value="${esc(HUB_USER.name)}" readonly></label>` : `<label class="field" for="rv-n-${o.id}">Reviewer<input type="text" id="rv-n-${o.id}" list="rv-l-${o.id}" value="${esc(STAFF.find((x) => x.id === S.me)?.name || '')}"></label><datalist id="rv-l-${o.id}">${reviewersFor(o.title).map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`}
      <label class="field" for="rv-r-${o.id}">Reason (required to modify or reject)<input type="text" id="rv-r-${o.id}"></label></div>
      <div class="form"><label class="field" for="rv-dr-${o.id}">Changed drill (if modifying)<input type="text" id="rv-dr-${o.id}"></label><label class="field" for="rv-s-${o.id}">Changed success criterion<input type="text" id="rv-s-${o.id}"></label></div>
      <div class="toolbar"><button class="btn primary" type="button" data-act="review" data-id="${esc(o.id)}">Save review</button></div></details>`
      : o.status === 'proposed' ? '<p class="note">Waiting for review by the Head Coach or an assistant coach.</p>' : ''}
    ${['accepted', 'modified'].includes(o.status) ? `<details><summary class="btn">Log a session</summary><div class="form">
      <label class="field" for="ss-o-${o.id}">Owner<input type="text" id="ss-o-${o.id}"></label><label class="field" for="ss-d-${o.id}">Date<input type="date" id="ss-d-${o.id}" value="${today()}"></label>
      <label class="field" for="ss-e-${o.id}">Executed<select id="ss-e-${o.id}">${opt(EXECUTION)}</select></label><label class="field" for="ss-r-${o.id}">Result vs success criterion<select id="ss-r-${o.id}">${opt(RESULT)}</select></label>
      <label class="field" for="ss-m-${o.id}">Measured value<input type="text" id="ss-m-${o.id}" placeholder="e.g. 3 of 4 reps"></label><label class="field" for="ss-op-${o.id}">Scrim opponent<input type="text" id="ss-op-${o.id}"></label>
      <label class="field" for="ss-p-${o.id}">Patch / version<input type="text" id="ss-p-${o.id}"></label><label class="field" for="ss-n-${o.id}">Notes<input type="text" id="ss-n-${o.id}"></label></div>
      <div class="toolbar"><button class="btn primary" type="button" data-act="session" data-id="${esc(o.id)}">Save session</button></div></details>` : ''}
    <details><summary class="btn">Decide next step</summary><div class="form">
      <label class="field" for="dc-d-${o.id}">Decision<select id="dc-d-${o.id}">${opt(DECISIONS)}</select></label><label class="field" for="dc-b-${o.id}">Decided by<input type="text" id="dc-b-${o.id}"${HUB_USER ? ` value="${esc(HUB_USER.name)}" readonly` : ''}></label>
      <label class="field" for="dc-r-${o.id}">Reason<input type="text" id="dc-r-${o.id}"></label></div>
      <div class="toolbar"><button class="btn primary" type="button" data-act="decide" data-id="${esc(o.id)}">Save decision</button></div></details></div>` : ''}
    <div class="msg" id="msg-${esc(o.id)}" role="status"></div></article>`;
}
// V1.19 Main dashboard: one page for the Ketua BTN, the Dewan Pengawas and the staff. Built only from the records
// the staff keep (reports, sessions, objectives, WEC matches), team level only: no individual wellbeing, no
// compensation, no win probabilities. Every number links to the page it comes from.
const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
// V1.63: one row per national team, the same numbers for the squad board and its CSV.
const recordText = (sm, spec, words = false) => (spec.mode === 'points' ? (words ? `${sm.points} pts in ${sm.matches} ${spec.unit}` : `${sm.points} ${TL('pts', 'poin')} / ${sm.matches}`) : `${sm.won}-${sm.lost}${sm.drawn ? `-${sm.drawn}` : ''}`);
const teamOf = (title) => REPORT_TAB[title].replace(/-reports$/, '');
function squadRows(titles, t0) {
  const pq = practiceQuality(titles, { scrims: S.scrims, reports: S.reports, cycle: S.cycle }, t0, 7); const W = trendWeeks(t0, 4);
  return titles.map((title) => {
    const q = pq.find((r) => r.title === title); const sm = reportSummary(S.reports, title, t0); const spec = GAME_SPEC[title];
    return { title, q, sm, spec, sessions: sm.sessions, progress: sm.progress, record: recordText(sm, spec), verdict: teamTrends(title, { reports: S.reports }, W).find((m) => m.key === (spec.mode === 'points' ? 'ppm' : 'win'))?.verdict || '',
      next: matchesAhead([title], t0)[0] || null, overdue: S.scrims.filter((x) => x.title === title && x.followUp && x.followUp.status !== 'Done' && x.followUp.due < t0).length };
  });
}
const matchesAhead = (titles, t0) => S.wecMatches.filter((m) => titles.includes(m.title) && m.date >= t0 && !m.result).sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)));
const matchRow = (m, extra = '') => `<li><b class="r-n">${esc(m.date)}${m.time ? ` <span class="note">${esc(m.time)}</span>` : ''}</b><div class="r-m">${esc(m.title)} vs ${esc(m.opponent)} <span class="note">${esc(m.stage || 'stage TBD')}</span></div>${extra}</li>`;
// V1.65: the squad board as an Excel file (one row per title, the same numbers as on screen). As CSV, Excel read a "2-1" as 2 January.
function overviewSheet() {
  const t0 = today();
  const head = ['Date (WIB)', 'Title', 'Practice quality (0-100)', 'Change vs week before', 'Sessions, last 7 days', 'Result, last 7 days', 'Plan followed (1-5)', 'Results trend (2 weeks vs 2 before)', 'Next match', 'Overdue follow-ups', 'Last report', 'Next session starts from'];
  return { name: 'National teams', columns: head.map((header, i) => ({ header, width: i === 11 ? 60 : i > 6 || i === 1 ? 20 : 13, wrap: i === 11 })), rows: squadRows(PQ_ORDER.filter(titleVisible), t0).map((r) => [t0, r.title, r.q.score ?? '', r.q.change ?? '', r.sessions, r.sessions ? recordText(r.sm, r.spec, true) : '', r.progress ?? '', r.verdict,
    r.next ? `${r.next.date}${r.next.time ? ` ${r.next.time}` : ''} vs ${r.next.opponent}` : '', r.overdue, r.sm.last ? r.sm.last.date : '', r.sm.carryOver?.adjust || '']) };
}
V.overview = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">The dashboard uses operational records only.</p></div>`;
  const t0 = today(); const titles = PQ_ORDER.filter(titleVisible); const rows = squadRows(titles, t0);
  const waiting = S.cycle.filter((o) => titles.includes(o.title) && o.status === 'proposed');
  const scored = rows.filter((r) => r.q.score != null); const ahead = matchesAhead(titles, t0); const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const tile = (k, v, note = '', href = '') => `<div class="stat"><span class="k">${esc(k)}</span><span class="v">${href ? `<a href="${href}">${v}</a>` : v}</span>${note ? `<span class="note">${note}</span>` : ''}</div>`;
  const brief = wsUi().card(); const told = (S.briefs || []).some((b) => b.status === 'published');
  return `<div class="panel"><div class="lead">Main <em>dashboard</em></div>
    <p>Where each national team stands, from the staff's own records. Team level only: no individual wellbeing values, no compensation, no win probabilities.</p></div>
  ${sqUi().season(t0, restricted() ? titles : null)}
  <div class="stats">
    ${tile('Sessions, last 7 days', String(sum((r) => r.q.sessions)), `${rows.filter((r) => r.q.sessions).length} of ${titles.length} titles`, '#reports-all')}
    ${tile('Practice quality', scored.length ? String(Math.round(scored.reduce((a, r) => a + r.q.score, 0) / scored.length)) : '—', 'average of titles with records, 0–100', '#staff-quality')}
    ${tile('Overdue follow-ups', String(sum((r) => r.overdue)), 'next actions past their due date', HUB_USER ? '#daily-sessions' : '')}
    ${tile('Proposals waiting', String(waiting.length), 'for Head Coach or assistant coach review', '#staff-cycle')}</div>
  ${S.scrimLoad === 'error' || S.reportLoad === 'error' ? `<div class="panel">${banner('block', '<div>Sessions or reports could not be loaded: these numbers are incomplete.</div>')}</div>` : ''}
  ${told ? brief : ''}
  <div class="panel"><div class="ph"><h2>National teams</h2><div class="toolbar"><span class="msg" id="ovCsvMsg"></span><button class="btn small" type="button" id="ovCsv">Download Excel</button></div></div>
    ${sqUi().board(rows.map((r) => ({ ...r, href: `#${TEAM_TAB[r.title]}`, trendHref: `#${teamOf(r.title)}-trends`, trend: r.verdict ? verdictTag(r.verdict) : '' })), t0)}
    <details class="howto"><summary>How to read this</summary><p class="note">Last five: the newest session is on the right; PUBG Mobile shows points per match. Last 7 days: a filled day had a session, a darker one two or more. Practice quality: how rigorously the title practises (sessions held, objectives, reports, follow-ups), 0–100, ▲▼ against the week before; the mark on the bar is 70, the target proposed on the roadmap. Results trend: last 2 weeks against the 2 before; "Better" or "Worse" only when the change is beyond chance.</p></details></div>
  <div class="cols3"><div class="panel"><h2>Matches coming up</h2>${ahead.length ? `<ul class="plain rows days">${ahead.slice(0, 8).map((m) => matchRow(m)).join('')}</ul>` : '<p class="empty">No match entered yet (Tournament → Match-day runbook).</p>'}${mtUi().results(titles)}
    <div class="toolbar"><a class="btn small" href="#staff-quality">Practice quality</a></div></div>${FEAT.support ? supUi().overviewLine() : ''}${told ? '' : brief}</div>`;
};

// V1.16: practice quality across titles (src/core/practice_quality.js). Priority titles first (decided 12 Nov 2026).
const PQ_ORDER = follow(['MLBB', 'MLBB Women', 'Dota 2', 'PUBG Mobile', 'eFootball', 'CS2', 'CS2 Women']);
V['staff-quality'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Practice quality uses operational records only.</p></div>`;
  const win = S.pqDays || 7;
  const rows = practiceQuality(PQ_ORDER.filter(titleVisible), { scrims: S.scrims, reports: S.reports, cycle: S.cycle }, today(), win);
  const pc = (p) => (p ? `${Math.round(p.value * 100)}%${p.hit != null ? ` <span class="note">${p.hit}/${p.n}</span>` : ` <span class="note">n=${p.n}</span>`}` : '<span class="note">—</span>');
  const chg = (r) => (r.change == null ? '' : ` <span class="note">${r.change > 0 ? '▲' : r.change < 0 ? '▼' : '='} ${Math.abs(r.change)}</span>`);
  return `<div class="panel"><div class="lead">Practice <em>quality</em></div>
    <p>How rigorously each title practises, from the records the staff already keep: sessions held as planned, objectives, reports and follow-ups. It measures the process, not results or talent. A part with no records is left out (—), not counted as zero.</p>
    <div class="form"><label class="field" for="pqDays">Window<select id="pqDays">${[7, 14, 28].map((d) => `<option value="${d}" ${d === win ? 'selected' : ''}>Last ${d} days</option>`).join('')}</select></label></div>
    ${S.scrimLoad === 'error' || S.reportLoad === 'error' ? banner('block', '<div>Sessions or reports could not be loaded: these numbers are incomplete.</div>') : ''}
    <div class="tw"><table class="text"><thead><tr><th>Title</th><th class="n">Score</th><th class="n">Sessions (days)</th>${PQ_PARTS.map(([, l]) => `<th class="n">${esc(l)}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((r) => `<tr><td><b>${esc(r.title)}</b></td><td class="n">${r.score == null ? '<span class="note">no records</span>' : `<b>${r.score}</b>${chg(r)}${r.lowSample ? ` ${tag('c-Low', 'few sessions')}` : ''}`}</td>
      <td class="n">${r.sessions} (${r.days})</td>${PQ_PARTS.map(([k]) => `<td class="n">${pc(r.parts[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="note">Score: the average of the parts that have records, 0–100. ▲▼: change from the ${win} days before, shown only when both periods have at least ${PQ_MIN} sessions. "Reports filed by next day" counts scrim reports and daily reports entered by the end of the day after the session (WIB). "Plan followed" is the coach's 1–5 rating on scrim reports.</p></div>`;
};
// V1.63: the product roadmap (src/core/milestones.js), for the people who run the hub: admins, Head Coach, assistants.
let RM;
V['staff-roadmap'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">The roadmap uses operational records only.</p></div>`;
  const part = RP.now(); if (!part) return `<div class="panel">${lazyNote(RP)}</div>`;
  return (RM ||= part.roadmapUi({ S, esc, tag, banner })).page(today(), { ...(FEAT.daily ? { dayStatus: S.dayStatus } : {}), reports: S.reports, scrims: S.scrims, cycle: S.cycle, briefs: S.briefs || [], matches: S.wecMatches, cards: S.oppCards, reviews: S.reviews || [], rosterChecks: S.rosterChecks || [], rosters: S.roster, backups: S.backups || null },
    { broken: S.scrimLoad === 'error' || S.reportLoad === 'error' });
};
// V1.33: proposals the hub draws from the Dota 2 club data (were on the Dota Team page), next to the review queue.
function dotaSuggestPanel() {
  if (!titleVisible('Dota 2')) return '';
  const d = dotaTeam(); LAST.recs['Dota 2'] = d.recs;
  return `<div class="panel"><details class="fold"><summary><h2>Suggestions from the Dota 2 club data</h2> <span class="note">${d.recs.length}</span></summary>${recList(d.recs, 'Dota 2')}
    <details class="howto"><summary>More detail: findings and rule-based review</summary><div class="h3">Findings</div>${findingList(d.evidence)}<div class="h3">Rule-based review</div>${coachPanel(d.coach)}</details></details></div>`;
}
V['staff-cycle'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">The coaching cycle holds operational records only.</p></div>`;
  const groups = [['proposed', 'Awaiting review'], ['accepted', 'In practice'], ['modified', 'In practice (modified)'], ['evidence-needed', 'Gathering evidence'], ['rejected', 'Rejected'], ['retired', 'Closed']];
  return `<div class="panel"><div class="lead">Coaching <em>cycle</em></div>
    <p>Evidence → proposed objective → review by the focus owner → practice session → result → next decision. Dota 2 and MLBB go to Aufa; PUBG Mobile, eFootball and MLBB Women to Fayad, who oversees every title; wellbeing to Donny. Reviews, sessions and decisions keep their names, times and reasons.</p>
    ${S.dbState === 'live' ? '' : banner('synth', `<div><b>Shared store ${esc(S.dbState)}.</b> Records stay in this tab only.</div>`)}</div>
    ${groups.map(([st, label]) => { const list = S.cycle.filter((o) => o.status === st); return list.length ? `<div class="panel"><h2>${esc(label)} (${list.length})</h2>${list.map(cycleCard).join('')}</div>` : ''; }).join('') || '<div class="panel"><p class="empty">No objectives yet. Add a staff observation on a team page, or send a suggestion below to coach review.</p></div>'}
    ${dotaSuggestPanel()}
    <div class="panel"><h2>Export</h2><p class="note">Operational records only, as JSON for the decision log or a spreadsheet.</p><div class="toolbar"><button class="btn" type="button" id="exportBtn">Show export</button></div><textarea id="exportBox" readonly hidden aria-label="Exported records"></textarea></div>`;
};

V['staff-measure'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Measurement uses operational records only.</p></div>`;
  const objs = S.cycle; const sess = objs.flatMap((o) => o.sessions.map((s) => ({ ...s, title: o.title, status: o.status })));
  const count = (st) => objs.filter((o) => o.reviews.some((r) => r.decision === st)).length;
  const measured = sess.filter((s) => s.result !== 'not-measured');
  const d = pubgmData(); const mine = d.rows.filter((r) => r.team === d.team);
  const dates = [...new Set(mine.map((r) => r.date))].sort();
  let cmpHtml = banner('info', `<div><b>Not enough logged PUBG Mobile matches</b> for a before/after comparison (${mine.length}; 16 needed, 8 per side).</div>`);
  if (mine.length >= 16 && dates.length >= 2) {
    const split = S.splitDate && dates.includes(S.splitDate) ? S.splitDate : dates[Math.floor(dates.length / 2)]; S.splitDate = split;
    const A = mine.filter((r) => r.date < split), B = mine.filter((r) => r.date >= split); const k = KPIS.pubgm;
    const cmp = [compareWindows(k[0], A.map((r) => d.sc.total(r)), B.map((r) => d.sc.total(r))), compareWindows(k[3], A.map((r) => r.placement <= 8), B.map((r) => r.placement <= 8)), compareWindows(k[4], A.map((r) => r.died_phase > 0 && r.died_phase <= 2), B.map((r) => r.died_phase > 0 && r.died_phase <= 2))];
    cmpHtml = `<label class="field" for="mSplit">Change introduced on<select id="mSplit">${opt(dates, split)}</select></label><div class="tw"><table><thead><tr><th>Indicator</th><th class="n">Before</th><th class="n">After</th><th>Verdict</th></tr></thead><tbody>
      ${cmp.map((c) => `<tr><td>${esc(c.label)}</td><td class="n">${round(c.before ?? NaN, 2)}</td><td class="n">${round(c.after ?? NaN, 2)}</td><td><b>${esc(c.status)}</b>${c.flags.length ? `<br><span class="note">${c.flags.map(esc).join('; ')}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  return `<div class="panel"><div class="lead">Is the hub <em>helping</em>?</div><p>Workflow use and indicator changes only. The hub does not estimate win probability or claim that a drill caused a change.</p>
    <div class="stats"><div class="stat"><span class="k">Proposed</span><span class="v">${objs.length}</span></div><div class="stat"><span class="k">Accepted</span><span class="v">${count('accepted')}</span></div><div class="stat"><span class="k">Modified</span><span class="v">${count('modified')}</span></div><div class="stat"><span class="k">Rejected</span><span class="v">${count('rejected')}</span></div>
    <div class="stat"><span class="k">Sessions</span><span class="v">${sess.length}</span></div><div class="stat"><span class="k">Criterion met</span><span class="v">${measured.length ? `${measured.filter((s) => s.result === 'met').length}/${measured.length}` : '—'}</span></div>
    <div class="stat"><span class="k">Decisions</span><span class="v">${objs.reduce((a, o) => a + o.decisions.length, 0)}</span></div></div>
    ${objs.length < 5 ? '<p class="note">Fewer than 5 objectives: too early to judge whether the workflow is useful.</p>' : ''}</div>
  <div class="panel"><h2>Before / after — PUBG Mobile (operational logs)</h2>${cmpHtml}</div>`;
};

// "dota-draft" is a link, "Dota 2: Draft room" is a place on the menu.
const screenName = (id) => { const g = TITLES.find((x) => x.tabs.some(([k]) => k === id)); const tab = g?.tabs.find(([k]) => k === id); return tab ? `<span>${esc(g.label)}</span>: <span>${esc(tab[1])}</span>` : esc(id); };
V['staff-rules'] = () => {
  const r = rule('pubgm-scoring');
  // The shipped event formats are those of WEC 2026 (15-20 Dec): after it they stand folded until somebody enters the next one.
  const past = (x) => /-format$/.test(x.id) && !x.history?.length && today() > '2026-12-20';
  const row = (x) => `<tr><td><b>${esc(x.label)}</b><br><span class="note">${esc(x.title)}</span></td><td>${esc(x.version)}</td><td>${tag(x.status === 'confirmed' ? 'c-Verified' : x.status === 'blocked' ? 'c-Blocked' : 'c-Low', x.status)}</td>
    <td><details><summary>Source and pages</summary><p class="note">${esc(x.source)}${x.history?.length ? `<br>Last change: ${esc(x.history.at(-1).by)}, ${esc(dayAt(x.history.at(-1).at))} — ${esc(x.history.at(-1).reason)}` : ''}</p><p class="note">${x.affects.map((a) => screenName(a)).join(', ')}</p></details></td></tr>`;
  const table = (xs) => `<div class="tw"><table class="text"><thead><tr><th>Rule</th><th>Version</th><th>Status</th><th style="width:34%">Details</th></tr></thead><tbody>${xs.map(row).join('')}</tbody></table></div>`;
  return `<div class="panel"><div class="lead">Rules &amp; decisions</div><p>Every analysis names the rules it depends on. Changing a profile flags the affected views and every objective proposed under the old version.</p>
    ${S.lastFlag ? banner('synth', `<div><b>Changed:</b> ${esc(S.lastFlag.label)}. Affected views: ${S.lastFlag.affected.map(screenName).join(', ')}. Objectives flagged: ${S.lastFlag.objs}.</div>`) : ''}
    ${table(S.rules.filter((x) => !past(x)))}
    ${S.rules.some(past) ? `<details class="more"><summary data-no-tr>${esc(L2(`Formats of WEC 2026, which is over (${S.rules.filter(past).length})`, `Format WEC 2026 yang sudah selesai (${S.rules.filter(past).length})`))}</summary><p class="note" data-no-tr>${esc(L2('Once the format of the next event is published, enter it below: it then moves up into the list.', 'Begitu format event berikutnya terbit, isi di bawah: aturannya lalu naik ke daftar.'))}</p>${table(S.rules.filter(past))}</details>` : ''}</div>
  <div class="panel"><h2>Update a rule</h2><div class="form">
    <label class="field" for="ruId">Rule<select id="ruId">${S.rules.map((x) => `<option value="${esc(x.id)}">${esc(x.label)} (${esc(x.title)})</option>`).join('')}</select></label>
    <label class="field" for="ruVer">New version<input type="text" id="ruVer" placeholder="e.g. rulebook v2"></label>
    <label class="field" for="ruSt">Status<select id="ruSt">${opt(['confirmed', 'provisional', 'unverified', 'blocked'])}</select></label>
    <label class="field" for="ruBy">Changed by<input type="text" id="ruBy" value="${esc(HUB_USER?.name || '')}"${HUB_USER ? ' readonly' : ''}></label><label class="field" for="ruWhy">Source / reason<input type="text" id="ruWhy"></label></div>
    <details class="more"><summary>PUBG Mobile points</summary><div class="form"><label class="field" for="ruTable">PUBGM placement points 1–16 (scoring rule only)<input type="text" id="ruTable" value="${esc(r.table.join(','))}"></label><label class="field" for="ruElim">Points per elimination<input type="number" id="ruElim" value="${r.perElim}"></label></div></details>
    <div class="toolbar"><button class="btn primary" type="button" id="ruSave">Save rule change</button><span class="msg" id="ruMsg"></span></div></div>
  <div class="panel"><h2>Decisions that need people</h2><ul class="plain">
    <li>Dota 2 draft rules, patch and series length of the next event — PB ESI intl. relations</li><li>PUBG Mobile scoring table and substitute rule of the next event — PB ESI intl. relations</li>
    <li>Live-coaching and external-tool rules during matches — PB ESI intl. relations</li><li>Pelatnas dates, venue, budget — PB ESI BOD</li>
    <li>Who reviews hub proposals per title (title coach or Head Coach) — Head Coach</li><li>Who logs scrims per title (analyst) — Head Coach / BOD (support staff headcount)</li></ul>
    <p class="note">Recorded from the project decision log; the hub does not change these.</p></div>`;
};

V['staff-sources'] = () => `<div class="panel"><div class="lead">Sources &amp; limits</div><p>Every dataset the hub reads: when it was collected, how complete it is, and who may see it.</p><div class="tw"><table class="text"><thead><tr><th>Source</th><th>Collected</th><th>Scope</th><th>Status</th><th>Access</th></tr></thead><tbody>
  ${SOURCES.map((s) => `<tr><td><b>${esc(s.name)}</b><br><span class="note">${/^https?:/.test(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a>` : esc(s.url)}</span></td><td>${esc(s.collected)}</td><td>${esc(s.scope)}<br><span class="note">${esc(s.completeness)}</span></td><td class="note">${esc(s.status)}</td><td class="note">${esc(s.access)}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Built ${esc(fmtWib(__BUILT_AT__))}${$('.edition')?.textContent ? ` · ${esc($('.edition').textContent)}` : ''}.</p></div>`;

// Wellbeing (Donny). Editors only; screening flags, never diagnoses or scores.
const WELL_NOTE = 'Health and mental-wellbeing data, recorded with the players\' consent (confirmed 3 Nov 2026). Visible to editors of this page only; whether access narrows to Donny alone is still open. Flags are prompts to talk to the player, not diagnoses.';
V['well-day'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Wellbeing uses operational records only.</p></div>`;
  if (S.wellAccess === 'denied') return `${lockedPage('Wellbeing check', HUB_USER ? '<div><b>Restricted.</b> Wellbeing records are limited to the readiness owner (Coach Donny) and admins until the Head Coach decides who else may see them.</div>' : '<div><b>Editors only.</b> Ask the page owner for edit access to see wellbeing records.</div>')}`;
  const t = S.wellTitle, roster = S.roster[t] || [];
  const d = teamDay(roster, S.wellDate, S.well.checkins, S.well.loads);
  return `<div class="panel"><h2>Daily check — ${esc(t)}</h2>${banner('synth', `<div>${esc(WELL_NOTE)}</div>`)}
    <div class="form"><label class="field" for="wT">Title<select id="wT">${WEC_TITLES.map((x) => `<option ${x.id === t ? 'selected' : ''}>${esc(x.id)}</option>`).join('')}</select></label><label class="field" for="wD">Date<input type="date" id="wD" value="${esc(S.wellDate)}"></label></div>
    ${roster.length ? `<p>${d.done} of ${d.total} players checked in.</p><div class="tw"><table><thead><tr><th>Player</th><th class="n">Wellness /25</th><th class="n">Sleep h</th><th>Flags</th></tr></thead><tbody>
      ${d.rows.map((r) => { const c = S.well.checkins.find((x) => x.player === r.player && x.date === S.wellDate); return `<tr><td><b>${esc(r.player)}</b></td><td class="n">${c ? c.wellness : '—'}</td><td class="n">${c ? c.sleepH : '—'}</td><td>${r.flags.map((f) => `<div class="${f.level === 'check' ? 'flag-check' : 'note'}">${esc(f.text)}</div>`).join('')}</td></tr>`; }).join('')}</tbody></table></div>`
      : banner('info', '<div>No roster for this title in the hub yet. Add it below (names as on the official roster).</div>')}
    <p class="note">Flags: wellness ${THRESHOLDS.wellnessSD} SD below the player's own 28-day average (after ${MIN_BASELINE_DAYS} check-ins); under ${THRESHOLDS.shortSleepH} h sleep ${THRESHOLDS.shortSleepDays} days running; 7-day session load above ${THRESHOLDS.loadRatio}× the previous 3-week average. Thresholds are Donny's to change.</p></div>
  <div class="panel"><h2>Roster — ${esc(t)}</h2><label class="field" for="wR">Players (comma-separated)<input type="text" id="wR" value="${esc(roster.join(', '))}"></label><div class="toolbar"><button class="btn" type="button" id="wRSave">Save roster</button><span class="msg" id="wRMsg"></span></div></div>`;
};
V['well-log'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Wellbeing uses operational records only.</p></div>`;
  const t = S.wellTitle, roster = S.roster[t] || [];
  const sel = (id, lo, hi) => `<select id="${id}">${Array.from({ length: hi - lo + 1 }, (_, i) => `<option ${i + lo === 3 ? 'selected' : ''}>${i + lo}</option>`).join('')}</select>`;
  return `<div class="panel"><h2>Check-in</h2>${banner('synth', `<div>${esc(WELL_NOTE)}</div>`)}
    <div class="form"><label class="field" for="wT">Title<select id="wT">${WEC_TITLES.map((x) => `<option ${x.id === t ? 'selected' : ''}>${esc(x.id)}</option>`).join('')}</select></label>
    <label class="field" for="ciP">Player<select id="ciP">${roster.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label><label class="field" for="ciD">Date<input type="date" id="ciD" value="${esc(S.wellDate)}"></label>
    <label class="field" for="ciH">Sleep hours<input type="number" id="ciH" step="0.5" min="0" max="16" value="7"></label>
    ${ITEMS.map((k) => `<label class="field" for="ci-${k}">${esc(ITEM_LABEL[k])} (1–5)${sel(`ci-${k}`, 1, 5)}</label>`).join('')}
    <label class="field" for="ciBy">Entered by<input type="text" id="ciBy" value="${esc(STAFF.find((x) => x.id === S.me)?.name || '')}"></label></div>
    <div class="toolbar"><button class="btn primary" type="button" id="ciSave" ${roster.length ? '' : 'disabled'}>Save check-in</button><span class="msg" id="ciMsg"></span></div>
    <p class="note">5 = very good on every item (fresh, not sore, not stressed). Keep notes out of this form; talk to the player instead.</p></div>
  <div class="panel"><h2>Session load</h2><div class="form">
    <label class="field" for="slP">Player<select id="slP">${roster.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label><label class="field" for="slD">Date<input type="date" id="slD" value="${esc(S.wellDate)}"></label>
    <label class="field" for="slK">Session<select id="slK"><option>scrim</option><option>individual practice</option><option>physical training</option><option>review</option><option>official match</option></select></label>
    <label class="field" for="slM">Minutes<input type="number" id="slM" min="1" max="600" value="120"></label><label class="field" for="slR">Session RPE (0–10, asked 30 min after)<input type="number" id="slR" min="0" max="10" value="5"></label></div>
    <div class="toolbar"><button class="btn primary" type="button" id="slSave" ${roster.length ? '' : 'disabled'}>Save load</button><span class="msg" id="slMsg"></span></div></div>`;
};

// ---------- V1.4: tournament week, VOD library, partner bank, player plans, weekly brief ----------
const meName = () => STAFF.find((x) => x.id === S.me)?.name || '';
const titleSelect = (id, cur) => `<select id="${id}">${WEC_TITLES.map((x) => `<option ${x.id === cur ? 'selected' : ''}>${esc(x.id)}</option>`).join('')}</select>`;
const runbookFor = (t) => S.runbooks[t] || defaultRunbook(t);
async function saveRunbooks() { if (S.db) await S.db.doc('config/runbooks').set({ runbooks: S.runbooks }); }
async function saveMatch(m) {
  assertOperational([m], 'WEC match tracker');
  const i = S.wecMatches.findIndex((x) => x.id === m.id); const old = S.wecMatches[i]; if (isOff(m)) S.wecMatches = S.wecMatches.filter((x) => x.id !== m.id); else if (i >= 0) S.wecMatches[i] = m; else S.wecMatches.push(m);
  // Refused by the database: the page shows what is stored again, not what was tried.
  if (S.db) try { await S.db.collection('wec_matches').doc(m.id).set(m); } catch (err) {
    const at = S.wecMatches.indexOf(m); if (at >= 0) S.wecMatches.splice(at, 1, ...(old ? [old] : [])); else if (old && !S.wecMatches.some((x) => x.id === old.id)) S.wecMatches.push(old); throw err; }
}
const liveRuleBanner = () => { const r = rule('wec-live-coaching'); return r && r.status !== 'confirmed' ? banner('warn', `<div><b>Coaching-contact rules: ${esc(r.status)}.</b> When coaches may talk to players (between games, pauses, draft) differs per event. Use this sheet only within what the event's own rules allow; the Head Coach confirms them first (Staff → Rules & decisions).</div>`) : ''; };
const SIDES = { 'Dota 2': ['Radiant', 'Dire'], MLBB: ['Blue', 'Red'], 'MLBB Women': ['Blue', 'Red'], CS2: ['CT start', 'T start'], 'CS2 Women': ['CT start', 'T start'], 'PUBG Mobile': ['Erangel', 'Miramar', 'Sanhok', 'Vikendi', 'Livik', 'Rondo'], eFootball: ['Home', 'Away'], ...extraBy('choices') };

// ---------- V1.25 Live scouting (WEC): log first on the phone, sync when the connection allows ----------
// The queue lives in this browser (localStorage) until the database has the entry; the entry id is made on the
// phone, so a retry never creates a duplicate. The page keeps working with no connection once it is open.
const LIVE_Q = 'hub-live-queue';
const liveQueue = () => { try { return JSON.parse(localStorage.getItem(LIVE_Q) || '[]') || []; } catch { return []; } };
const setLiveQueue = (q) => { try { if (q.length) localStorage.setItem(LIVE_Q, JSON.stringify(q)); else localStorage.removeItem(LIVE_Q); } catch { /* storage blocked: entries stay in memory */ } };
// A note is written once: its id in the database is enough. A brief or a day summary can be corrected under the same id.
const liveStored = (r) => S.rivals.some((x) => x.id === r.id && ((r.kind !== 'brief' && r.kind !== 'scout_day') || Object.keys(r).every((k) => JSON.stringify(x[k]) === JSON.stringify(r[k]))));
const inTime = (p, ms = 15000) => Promise.race([p, new Promise((_, no) => { setTimeout(() => no(new Error('No answer from the server.')), ms); })]);   // it stays in the queue and is sent again
async function syncLive() {
  if (!S.db || S.liveSyncing) return;
  const q = liveQueue(); if (!q.length) return;
  // The queue is read again for every entry: more can be typed while one is on its way, and only what was sent leaves it.
  S.liveSyncing = true; const tried = new Set(); let r;
  while ((r = liveQueue().find((x) => !tried.has(JSON.stringify(x))))) {
    const was = JSON.stringify(r); tried.add(was);
    try { if (!liveStored(r)) { await inTime(S.db.collection('rivals').doc(r.id).set(r)); S.rivals = [...S.rivals.filter((x) => x.id !== r.id), r]; } } catch (err) { if (!liveStored(r)) { S.liveErr = err.message; continue; } }
    setLiveQueue(liveQueue().filter((x) => JSON.stringify(x) !== was));
  }
  S.liveSyncing = false; if (!liveQueue().length) S.liveErr = '';
  if (viewOf() === 'tour-scout') render();
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { syncLive(); });
// Every live entry this device can see: the database's plus the ones still waiting on this phone.
const allLive = () => { const q = liveQueue(); const here = new Set(q.map((r) => r.id)); return [...S.rivals.filter((r) => (r.kind === 'live' || r.kind === 'brief' || r.kind === 'scout_day') && !here.has(r.id)), ...q]; };
function scState() {
  const me = STAFF.find((x) => x.id === S.me) || STAFF[0];
  const mine = (me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((t) => t.id)).filter((t) => fieldsOf(t).length);
  S.sc ||= {};
  if (!fieldsOf(S.sc.title).length) S.sc.title = mine.includes(soonTitle()) ? soonTitle() : mine[0] || 'MLBB';
  const field = fieldOf(S.sc.title, S.rivals).all;
  if (!field.includes(S.sc.nation)) S.sc.nation = field[0];
  if (!liveSpec(S.sc.title).types.includes(S.sc.type)) S.sc.type = 'strategy';
  return { mine, field };
}
function opponentBriefFor(title, nation) {
  const { card, standIn, book } = prepCardFor(title, nation);
  const tm = rosterOf(title, nation);
  const ch = tm ? checkStatus(tm, today()).changed.filter((c) => c.result === 'changed' && c.date >= shiftDay(today(), -14)).at(-1) : null;
  return opponentBrief({ title, nation, card, live: liveOf(allLive(), title, nation), standIn, book, rosterChanged: ch || null, days: allLive() });
}
const briefList = (xs, empty) => (xs.length ? `<ul class="plain">${xs.map((x) => `<li>${esc(x.text)} <span class="note">— ${esc(x.src)}</span></li>`).join('')}</ul>` : `<p class="note">${esc(empty)}</p>`);
V['tour-scout'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Live scouting uses operational records only.</p></div>`;
  const { mine } = scState(); const { title, nation, type } = S.sc; const t0 = today(); const kit = liveSpec(title); const picks = kit.types.includes('pick');
  const matches = (S.wecMatches || []).filter((m) => m.title === title).sort((a, b) => a.date.localeCompare(b.date));
  const match = matches.find((m) => m.id === S.sc.matchId) || null;
  const heroes = heroesFor(title)?.names || [];
  const opp = rosterOf(title, nation); const oppNames = (opp?.players || []).map((p) => p.ign);
  const live = liveOf(allLive(), title, nation); const today0 = live.filter((e) => e.date === t0);
  const waiting = liveQueue().length;
  const B = opponentBriefFor(title, nation);
  const P = preMatchBrief({ match, brief: B, liveToday: today0 });
  const ok = approvedBrief(allLive(), title, nation, match?.id || '', t0);
  const pmKey = `${title}|${nation}|${match?.id || ''}`; const aiPm = S.pmAI?.[pmKey];
  const pts = ok ? ok.points : (aiPm?.key_points?.length ? aiPm.key_points.map((k) => k.text) : P.suggested); const sid0 = sid(`${title}-${nation}`);
  const cites = (l) => `<span class="note">— ${esc((l.sources || []).join(', '))}</span>`;
  const aiBlock = aiPm ? `<div class="obj"><header><div><span class="note">AI draft · each line cites the brief (K, T, W), the live log (LV-…) or counts (C…)</span><h3>AI pre-match draft</h3></div>${tag('c-Low', 'draft')}</header>
      ${['likely', 'threats', 'watch'].map((k) => (aiPm[k] || []).length ? `<div class="h3">${esc({ likely: 'Likely', threats: 'Threats', watch: 'Watch during the match' }[k])}</div><ul class="plain">${aiPm[k].map((l) => `<li>${esc(l.text)} ${cites(l)}</li>`).join('')}</ul>` : '').join('')}
      ${(aiPm.tbd || []).length ? `<p class="note">TBD: ${aiPm.tbd.map(esc).join(' · ')}</p>` : ''}${aiPm.dropped ? `<p class="note">${aiPm.dropped} line(s) left out: a number or source not in the records.</p>` : ''}
      <p class="note">The key points below come from this draft: edit them, then approve.</p>${feedbackBar('prematch', pmKey, title)}</div>` : '';
  // End of day: today's live log per opponent for this title; the AI may summarise; approved lines feed tomorrow's briefs.
  const dayLive = allLive().filter((e) => e.kind === 'live' && e.title === title && e.date === t0);
  const dayBy = {}; for (const e of dayLive) dayBy[e.nation] = (dayBy[e.nation] || 0) + 1;
  const sd = S.sdAI?.[`${title}|${t0}`];
  const dayPanel0 = Object.keys(dayBy).length ? `<div class="panel"><h2>End of day — scouting (${esc(title)})</h2>
    <p class="note">Today's live log: ${Object.entries(dayBy).map(([n, c]) => `${esc(n)} ${c}`).join(' · ')}. Approved summaries feed tomorrow's opponent briefs.</p>
    ${brainAiOn() ? `<div class="toolbar"><button class="btn" type="button" data-sd-draft="${esc(title)}">${sd ? 'Summarise again (AI)' : 'Summarise today (AI)'}</button><span class="msg" id="sdMsg" role="status"></span></div>` : ''}
    ${sd ? `${sd.opponents.map((o) => { const done = allLive().some((r) => r.kind === 'scout_day' && r.title === title && r.nation === o.nation && r.date === t0); return `<div class="obj"><h3>${esc(o.nation)}</h3><ul class="plain">${o.learned.map((l) => `<li>${esc(l.text)} ${cites(l)}</li>`).join('')}</ul>${o.next_time.length ? `<p class="note">Next time: ${o.next_time.map(esc).join(' · ')}</p>` : ''}
      <div class="toolbar">${done ? tag('c-Verified', 'approved') : `<button class="btn primary small" type="button" data-sd-ok="${esc(JSON.stringify({ title, nation: o.nation }))}">Approve for ${esc(o.nation)}</button>`}</div></div>`; }).join('')}
      ${sd.dropped ? `<p class="note">${sd.dropped} line(s) left out: a number or source not in the log.</p>` : ''}${feedbackBar('scout_day', `${title}|${t0}`, title)}` : ''}</div>` : '';
  return `<div class="panel"><div class="lead">Live <em>scouting</em></div>
    <p class="note">While you watch an opponent: one tap for what you saw, one line, save. It is kept on this phone first and synced when the connection allows, so it keeps working on weak venue internet once the page is open.</p>
    <div class="form pairs">
      <label class="field" for="scT">Title<select id="scT">${mine.map((x) => `<option ${x === title ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label class="field" for="scN">Opponent<select id="scN">${nationOpts(title, nation)}</select></label>
      <label class="field" for="scM">Match (optional)<select id="scM"><option value="">—</option>${matches.map((m) => `<option value="${esc(m.id)}" ${m.id === S.sc.matchId ? 'selected' : ''}>${esc(`${m.date} vs ${m.opponent}${m.stage ? ` · ${m.stage}` : ''}`)}</option>`).join('')}</select></label>
      <label class="field wide" for="scW">Watching now<input type="text" id="scW" value="${esc(S.sc.watch || '')}" placeholder="e.g. Malaysia vs Myanmar, game 2"></label></div>
    <div class="drseg" role="group" aria-label="What you saw">${kit.types.map((x) => `<button type="button" data-sc-type="${x}" aria-pressed="${x === type}">${esc(x)}</button>`).join('')}</div>
    <input type="hidden" id="scY" value="${esc(type)}">
    <div class="form pairs">
      <label class="field" for="scH">${kit.what}<input type="text" id="scH" list="scHeroes" autocomplete="off"></label>
      <label class="field" for="scP">Player<input type="text" id="scP" list="scPlayers" autocomplete="off"></label>
      <label class="field" for="scQ">Phase<select id="scQ"><option value="">—</option>${kit.phases.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
      <label class="field" for="scTm">Time<input type="text" id="scTm" placeholder="12:30" inputmode="numeric"></label></div>
    <datalist id="scHeroes">${heroes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist><datalist id="scPlayers">${oppNames.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <label class="field" for="scX">What you saw (one line)<textarea rows="2" id="scX" maxlength="200" placeholder="${kit.example}"></textarea></label>
    <div class="toolbar"><button class="btn primary" type="button" id="scSave">Save</button>${waiting ? `<span class="tag c-Low">${waiting} waiting to sync</span> <button class="btn small" type="button" id="scSync">Sync now</button>` : '<span class="note">All synced.</span>'}<span class="msg" id="scMsg" role="status"></span></div>
    ${S.liveErr && waiting ? `<p class="note">Last sync error: ${esc(S.liveErr)}</p>` : ''}</div>
  <div class="panel"><h2>Log — ${esc(nation)} <span class="note">(${today0.length} today, ${live.length} in total)</span></h2>
    ${live.length ? `<ul class="plain">${live.slice(0, 15).map((e) => `<li>${tag(e.type === 'pick' || e.type === 'ban' ? 'c-Medium' : e.type === 'player' ? 'c-Blocked' : 'k-observed', e.type)} ${e.hero ? `<b>${esc(e.hero)}</b> ` : ''}${e.player ? `<b>${esc(e.player)}</b> ` : ''}${esc(e.text)} <span class="note">— ${esc(e.date)}${e.t ? ` ${esc(e.t)}` : ''}${e.phase ? ` · ${esc(e.phase)}` : ''}${e.match ? ` · ${esc(e.match)}` : ''} · ${esc(e.by)}${liveQueue().some((q) => q.id === e.id) ? ' · not synced yet' : ''}</span></li>`).join('')}</ul>` : '<p class="note">Nothing logged for this opponent yet.</p>'}</div>
  <div class="panel"><h2>Opponent brief — ${esc(nation)}</h2>
    <p class="note">From the opponent card, public results, rosters, notes, VODs, stand-in scrims, the draft book and the live log. Each line says where it comes from.</p>
    <div class="h3">Known</div>${briefList(B.known, 'Nothing on record yet.')}
    <div class="h3">To confirm (TBD)</div>${briefList(B.tbd, 'Nothing open.')}
    <div class="h3">Watch for</div>${briefList(B.watch, 'Nothing flagged yet.')}
    <div class="toolbar"><button class="btn small" type="button" data-nation="${esc(nation)}">Nation profile</button></div></div>
  <div class="panel"><h2>Pre-match brief — Indonesia vs ${esc(nation)}${match ? ` · ${esc(match.date)}` : ''}</h2>
    <p class="note">One page for the players. Counts come from the live log (${P.totalN} entr${P.totalN === 1 ? 'y' : 'ies'}, ${P.todayN} today). The key points start as suggestions: edit them, then approve. Nothing is shared before a coach approves.</p>
    ${P.likely.length + P.tendencies.length + P.threats.length ? `<div class="cols">${picks || P.likely.length ? `<div><div class="h3">Likely picks / bans</div>${P.likely.length ? `<ul class="plain">${P.likely.map((x) => `<li>${esc(x.text)} <span class="note">(${x.n}×)</span></li>`).join('')}</ul>` : '<p class="note">None logged yet.</p>'}</div>` : ''}
      <div><div class="h3">Tendencies</div>${P.tendencies.length ? `<ul class="plain">${P.tendencies.map((x) => `<li>${esc(x.text)} <span class="note">(${x.n}×${x.today ? ', seen today' : ''})</span></li>`).join('')}</ul>` : '<p class="note">None logged yet.</p>'}</div>
      <div><div class="h3">Threats</div>${P.threats.length ? `<ul class="plain">${P.threats.map((x) => `<li>${esc(x.text)} <span class="note">(${x.n}×)</span></li>`).join('')}</ul>` : '<p class="note">None logged yet.</p>'}</div></div>` : ''}
    ${brainAiOn() && !ok ? `<div class="toolbar"><button class="btn" type="button" id="scAI">${aiPm ? 'Draft again (AI)' : 'Draft with AI'}</button><span class="msg" id="scAIMsg" role="status"></span></div>` : ''}${aiBlock}
    <div class="h3">3 key points for the players</div>
    ${[0, 1, 2].map((i) => `<label class="field" for="scK${i}">Point ${i + 1}<input type="text" id="scK${i}" maxlength="${POINT_MAX}" value="${esc(pts[i] || '')}"></label>`).join('')}
    <div class="toolbar"><button class="btn primary" type="button" id="scApprove">Approve brief</button>${ok ? `<span class="tag c-Verified">approved by ${esc(ok.approvedBy)}</span> <button class="btn" type="button" id="scShare">Copy for the players</button>` : '<span class="note">Not approved yet: sharing is off.</span>'}<span class="msg" id="scBMsg" role="status"></span></div>
    <input type="hidden" id="scBid" value="${esc(sid0)}"></div>${dayPanel0}`;
};
// ---------- V1.26 Focus 2: Meta tab per title ----------
const META_LABEL = { patch: 'patch', change: 'change', strong: 'strong', weak: 'weak', strategy: 'strategy' };
async function saveMeta(rec) { if (S.db) await S.db.collection('rivals').doc(rec.id).set(rec); else S.rivals = [...S.rivals.filter((x) => x.id !== rec.id), rec]; }
// V1.47 MLBB meta from the official hero rank page (no public API exists): what is strong in ranked play right now,
// what gets banned, and strong heroes none of our scrim games used (ideas to test). Ranked play is not pro play.
function mlbbMetaPanel(title) {
  if (!/^MLBB/.test(title)) return '';
  const ours = new Map(); for (const g of latestGames((S.games || []).filter((x) => x.title === title))) for (const pl of g.players || []) if (pl.team === 'ours' && pl.hero) ours.set(pl.hero, (ours.get(pl.hero) || 0) + 1);
  const R = MLBB_RANK; const banned = R.rows.filter((r) => r.ban >= HIGH_BAN).sort((a, b) => b.ban - a.ban); const ideas = mlbbIdeas(ours);
  const scope = L2(`${R.scope}, from ${R.source}, read ${R.read} (page updated ${R.pageUpdated}). Ranked play, not pro play: a starting point, not a verdict.`,
    `Ranked, semua rank, 1 hari terakhir, 20 teratas menurut win rate, dari ${R.source}, dibaca ${R.read} (halaman diperbarui ${R.pageUpdated}). Ranked, bukan pro: titik awal, bukan keputusan.`);
  const women = title === 'MLBB Women' ? ` ${L2("Same game data as the men's; the women's pro scene may differ.", 'Data game yang sama dengan putra; scene pro putri bisa berbeda.')}` : '';
  return `<div class="panel"><h2>Strong right now (official)</h2>
    <p class="note" data-no-tr>${esc(scope + women)}</p>
    ${banned.length ? `<p data-no-tr><b>${esc(L2('Banned most', 'Paling sering di-ban'))}:</b> ${banned.map((r) => esc(`${r.hero} ${r.ban}%`)).join(' · ')}</p>` : ''}
    <div class="tw"><table><thead><tr><th>Hero</th><th class="n">Win %</th><th class="n">Pick %</th><th class="n">Ban %</th><th>Our scrims</th></tr></thead><tbody>${R.rows.map((r) => `<tr><td data-no-tr>${esc(r.hero)}</td><td class="n">${r.win}</td><td class="n">${r.pick}</td><td class="n">${r.ban}</td><td class="note" data-no-tr>${ours.get(r.hero) ? esc(L2(`${ours.get(r.hero)} game(s)`, `${ours.get(r.hero)} game`)) : '—'}</td></tr>`).join('')}</tbody></table></div>
    ${ideas.length ? `<div class="h3">Ideas to test in scrims</div><p class="note">Strong in ranked play, not used in any of our confirmed scrim games yet. A question for the coach, not a recommendation.</p>
      <ul class="plain">${ideas.map((r) => `<li data-no-tr><b>${esc(r.hero)}</b> <span class="note">— ${esc(L2(`win ${r.win}%, ban ${r.ban}%${r.contested ? ': often banned, so test it as a first pick or plan a counter' : ''}`, `win ${r.win}%, ban ${r.ban}%${r.contested ? ': sering di-ban, uji sebagai first pick atau siapkan counter' : ''}`))}</span></li>`).join('')}</ul>` : ''}</div>`;
}
function metaPage(title) {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">The meta tracker uses operational records only.</p></div>`;
  const fid = sid(title); const entries = metaOf(S.rivals, title);
  const rulePatch = (S.rules || []).find((r) => r.title === title && /patch/.test(r.id))?.version || '';
  const patch = currentPatch(entries, rulePatch);
  const facts = ourFacts(title, { games: S.games || [], pools: S.dr_pools || [] });
  const fit = metaFit(entries, facts); const ai = S.metaFitAI?.[title]; const aiOk = S.metaFitOk?.[title];
  const X = S.metaX?.[title]; const od = title === 'Dota 2' ? S.metaOD : null;
  const row = (e) => `<tr><td>${tag(e.category === 'strong' ? 'c-Verified' : e.category === 'weak' ? 'c-Blocked' : 'k-observed', META_LABEL[e.category])}</td><td><b>${esc(e.item)}</b>${e.text ? `<br><span class="note">${esc(e.text)}</span>` : ''}${e.quote ? `<br><span class="note">“${esc(e.quote)}”</span>` : ''}</td>
    <td class="note">${esc(e.source)}${e.patch ? ` · ${esc(e.patch)}` : ''}<br>${esc(e.by)}, ${esc(e.date)}</td>
    <td>${e.check ? `${tag('c-Low', 'to confirm')} <button class="btn small" type="button" data-mt-confirm="${esc(e.id)}">Confirm</button>` : tag('c-Verified', `confirmed${e.confirmedBy ? ` · ${e.confirmedBy}` : ''}`)} <button class="linkbtn small" type="button" data-mt-retire="${esc(e.id)}">Retire</button></td></tr>`;
  return `<div class="panel"><div class="lead">Meta — <em>${esc(title)}</em></div>
    <p>${patch ? `Current patch: <b>${esc(patch.version)}</b> <span class="note">(${esc(patch.source)}${patch.check ? ', to confirm' : ''})</span>` : 'Current patch: <b>TBD</b> — add a "patch" entry.'}</p>
    <p class="note">What is strong, weak, changed or working in the current patch, each with its source. Everything starts "to confirm" until an analyst checks it. Nothing here is our own data: see "Good for us / bad for us" below.</p></div>
  <div class="panel"><h2>Tracker (${entries.length})</h2>
    ${entries.length ? `<div class="tw"><table class="text"><thead><tr><th>Kind</th><th>Item</th><th>Source</th><th>Status</th></tr></thead><tbody>${entries.map(row).join('')}</tbody></table></div>` : '<p class="empty">No entries yet.</p>'}
    <details><summary class="btn">Add an entry</summary><div class="form">
      <label class="field" for="mtC-${fid}">Kind<select id="mtC-${fid}">${META_CATEGORIES.map((c) => `<option value="${c}">${esc(META_LABEL[c])}</option>`).join('')}</select></label>
      <label class="field" for="mtI-${fid}">Hero / map / item / strategy<input type="text" id="mtI-${fid}" list="mtHeroes-${fid}"></label>
      <label class="field" for="mtV-${fid}">Patch / version<input type="text" id="mtV-${fid}" value="${esc(patch?.version || '')}"></label>
      <label class="field wide" for="mtS-${fid}">Source<input type="text" id="mtS-${fid}" placeholder="Link, statistics, own observation"></label></div>
      <datalist id="mtHeroes-${fid}">${(heroesFor(title)?.names || []).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <label class="field" for="mtT-${fid}">What it says<textarea rows="2" id="mtT-${fid}" maxlength="300"></textarea></label>
      <label class="check" for="mtK-${fid}"><input type="checkbox" id="mtK-${fid}"> I checked it (confirmed)</label>
      <div class="toolbar"><button class="btn primary" type="button" data-mt-add="${esc(title)}">Save entry</button></div></details>
    ${entries.length ? `<details class="more"><summary>Retire an entry</summary><div class="form"><label class="field" for="mtR-${fid}">Retire<select id="mtR-${fid}"><option value="">—</option>${entries.map((e) => `<option value="${esc(e.id)}">${esc(`${META_LABEL[e.category]} · ${e.item}`)}</option>`).join('')}</select></label>
      <label class="field wide" for="mtW-${fid}">Why<input type="text" id="mtW-${fid}" placeholder="Outdated, wrong or duplicate"></label></div>
    <div class="toolbar"><button class="btn" type="button" data-mt-retire-go="${esc(title)}">Retire selected</button></div></details>` : ''}<span class="msg" id="mtMsg-${fid}" role="status"></span></div>
  ${practiceAiOn() ? `<div class="panel"><h2>Add from text (AI)</h2>
    <p class="note">Paste patch notes, tournament stats, a tier list or your notes (up to 12,000 characters). The AI pulls out entries; each must quote the text, or the hub drops it. Everything comes in "to confirm"; you choose what to add.</p>
    <label class="field" for="mtP-${fid}">Text<textarea id="mtP-${fid}" rows="5"></textarea></label>
    <label class="field" for="mtPS-${fid}">Source<input type="text" id="mtPS-${fid}" placeholder="e.g. Patch notes 1.9.42, official site, read 20 Nov"></label>
    <div class="toolbar"><button class="btn" type="button" data-mt-extract="${esc(title)}">Extract entries</button><span class="msg" id="mtXMsg-${fid}" role="status"></span></div>
    ${X ? `${X.patch ? `<p>Patch in the text: <b>${esc(X.patch)}</b></p>` : ''}${X.dropped ? `<p class="note">${X.dropped} entr${X.dropped === 1 ? 'y' : 'ies'} left out: no exact quote from the text.</p>` : ''}
      ${X.entries.length ? `<ul class="plain">${X.entries.map((e, i) => `<li><label><input type="checkbox" id="mtX${i}-${fid}" checked> ${tag('k-observed', META_LABEL[e.category])} <b>${esc(e.item)}</b> ${esc(e.text)} <span class="note">“${esc(e.quote)}”</span></label></li>`).join('')}</ul>
      <div class="toolbar"><button class="btn primary" type="button" data-mt-add-x="${esc(title)}">Add selected (to confirm)</button></div>` : '<p class="note">Nothing to add.</p>'}${feedbackBar('meta_extract', `${title}|${X.patch || today()}`, title)}` : ''}</div>` : ''}
  ${mlbbMetaPanel(title)}
  ${title === 'Dota 2' ? `<div class="panel"><h2>Pro hero stats (OpenDota)</h2>
    <p class="note">Public professional matches over OpenDota's recent window: picks, bans and win rate per hero. Under ${OD_MIN} picks is a small sample. Pro play is not our scrims: use it as context.</p>
    <div class="toolbar"><button class="btn" type="button" data-mt-od="1">Load from OpenDota</button><span class="msg" id="mtODMsg" role="status"></span></div>
    ${od?.length ? `<div class="tw"><table><thead><tr><th>Hero</th><th class="n">Picks</th><th class="n">Bans</th><th class="n">Win %</th><th><span class="vh">Action</span></th></tr></thead><tbody>${od.slice(0, 20).map((r) => `<tr><td>${esc(r.hero)}${r.lowSample ? ` ${tag('c-Low', 'small sample')}` : ''}</td><td class="n">${r.picks}</td><td class="n">${r.bans}</td><td class="n">${r.winRate ?? '—'}</td>
      <td><button class="linkbtn small" type="button" data-mt-od-add="${esc(JSON.stringify({ hero: r.hero, text: `Pro: ${r.picks} picks, ${r.bans} bans, ${r.winRate ?? '—'}% won (OpenDota)` }))}">Add as strong</button></td></tr>`).join('')}</tbody></table></div>${S.metaODAt ? `<p class="note">Read ${esc(S.metaODAt)}.</p>` : ''}` : ''}</div>` : ''}
  <div class="panel"><h2>Good for us / bad for us</h2>
    <p class="note">The tracker against our own records: heroes our players used in confirmed scrim games (at least ${OURS_MIN} to count as "we play it") and the coaches' hero pools. Items we cannot judge from our data are TBD.</p>
    <div class="cols"><div><div class="h3">Aligned</div>${fit.aligned.length ? `<ul class="plain">${fit.aligned.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="note">Nothing yet.</p>'}</div>
      <div><div class="h3">Exposed</div>${fit.exposed.length ? `<ul class="plain">${fit.exposed.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="note">Nothing yet.</p>'}</div>
      <div><div class="h3">TBD</div>${fit.tbd.length ? `<ul class="plain">${fit.tbd.map((x) => `<li>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="note">Nothing open.</p>'}</div></div>
    ${practiceAiOn() ? `<div class="toolbar"><button class="btn" type="button" data-mt-fit="${esc(title)}">${ai ? 'Draft again (AI)' : 'Draft the meta brief (AI)'}</button><span class="msg" id="mtFMsg-${fid}" role="status"></span></div>` : ''}
    ${ai ? `<div class="obj"><header><div><span class="note">AI draft · each line cites tracker and our-record ids</span><h3>Meta brief — ${esc(title)}</h3></div>${tag(aiOk ? 'c-Verified' : 'c-Low', aiOk ? 'approved' : 'draft')}</header>
      <p>${esc(ai.brief || '')}</p>
      ${['aligned', 'exposed', 'practise'].map((k) => (ai[k] || []).length ? `<div class="h3">${esc({ aligned: 'Aligned', exposed: 'Exposed', practise: 'Practise' }[k])}</div><ul class="plain">${ai[k].map((x) => `<li>${esc(x.text)} <span class="note">— ${esc([...(x.meta_ids || []), ...(x.our_ids || [])].join(', '))}</span></li>`).join('')}</ul>` : '').join('')}
      ${(ai.tbd || []).length ? `<p class="note">TBD: ${ai.tbd.map(esc).join(' · ')}</p>` : ''}${ai.dropped ? `<p class="note">${ai.dropped} line(s) left out: a number or id not in the material.</p>` : ''}${feedbackBar('meta_fit', `${title}|${today()}`, title)}
      <div class="toolbar">${aiOk ? `<button class="btn" type="button" data-mt-fit-copy="${esc(title)}">Copy for the staff group</button>` : `<button class="btn primary" type="button" data-mt-fit-ok="${esc(title)}">Approve</button>`}</div></div>` : ''}</div>`;
}
// ---------- V1.27 Brainstorm per title ----------
function brainState(title) {
  S.brain ||= {};
  return (S.brain[title] ||= { purpose: 'plan', nation: '', msgs: [], shots: [] });
}
// V1.47 Ask AI: the coach never explains the context. Every question carries the workspace (squad, opponents,
// event, matches), this title's practice records and meta; a question that names an opponent also carries that
// opponent's brief (and the MLBB draft plan); screenshots the coach added are read first and come along as S1, S2…
function askMaterial(title, b) {
  const opponents = fieldOf(title, S.rivals).list;
  const ctx = workspaceContext({ title, squad: playersOf(title).map((x) => x.nick || x.name), coaches: coachesOf(title).filter((c) => c.role === 'coach').map((c) => c.name), opponents, event: nextEvent(today(), [title]),
    matches: S.wecMatches.filter((m) => m.title === title), asOf: today() });
  const meta = metaOf(S.rivals, title).slice(0, 30).map((e, i) => ({ id: `M${i + 1}`, text: `${e.category}: ${e.item}${e.text ? ` — ${e.text}` : ''} (${e.source}${e.check ? ', to confirm' : ''})` }));
  const rank = /^MLBB/.test(title) ? [{ id: 'R1', text: `Official ranked-play stats (${MLBB_RANK.source}, ${MLBB_RANK.scope}, read ${MLBB_RANK.read}): ${MLBB_RANK.rows.map((r) => `${r.hero} win ${r.win}% pick ${r.pick}% ban ${r.ban}%`).join('; ')}` }] : [];
  let m = { WORKSPACE: ctx, META: [...meta, ...rank], SHOTS: b.shots || [], MODEL: mdUi()?.material(title) || [], ...brainMaterial(title, b), PURPOSE: b.purpose === 'opponent' ? `answer the coach's question about ${b.nation}` : "answer the coach's question" };
  const dp = b.purpose === 'opponent' ? draftPlanOf(title, b.nation) : null;
  if (dp && dp.lines.length) m.DRAFT_PLAN = dp.lines.map((l, i) => { const t = lineText(l, 'en'); return { id: `D${i + 1}`, text: `${t.text}: ${t.evidence}${l.low ? ' (low sample)' : ''}` }; });
  // The AI function takes up to 50,000 characters of material: practice detail goes first when it is too much.
  for (const k of ['WEEKLY', 'PARTNERS', 'VODS', 'REPORTS']) if (JSON.stringify(m).length > 45000 && m[k]) delete m[k];
  return m;
}
function brainMaterial(title, b) {
  if (b.purpose === 'opponent') {
    const { standIn, book } = prepCardFor(title, b.nation);
    return { PURPOSE: `prepare for ${b.nation}`, TITLE: title, ...prematchMaterial({ brief: opponentBriefFor(title, b.nation), live: liveOf(allLive(), title, b.nation), standIn, book, rules: rulesMaterial(S.rules, title) }) };
  }
  return { ...planBrainMaterial(title, { reports: S.reports, wtags: S.wtags || [], vods: S.vods, partners: S.partners, tiers: S.tiers, scrims: S.scrims, asOf: today() }), RULES: rulesMaterial(S.rules, title) };
}
function brainPage(title) {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Ask AI uses operational records only.</p></div>`;
  const b = brainState(title); const fid = sid(title); const left = BRAIN_MAX - b.msgs.length;
  const opponents = fieldOf(title, S.rivals).list; const canShot = !!gameOf(title);
  const msg = (m, i) => m.role !== 'ai' ? `<div class="obj"><span class="note">${esc(m.by || 'Staff')}</span><p data-no-tr>${esc(m.text)}</p>${m.shots ? `<p class="note">with ${m.shots} screenshot(s)</p>` : ''}</div>`
    : `<div class="obj"><span class="note">AI${m.sources.length ? ` · from ${esc(m.sources.join(', '))}` : ' · no record cited'}</span><p style="white-space:pre-wrap" data-no-tr>${esc(m.text)}</p>
      ${m.unverified.length ? `<p class="note">${tag('c-Blocked', 'check')} Numbers not found in the records: ${m.unverified.map(esc).join(', ')}. Treat them as unverified.</p>` : ''}
      <div class="toolbar">${m.nation ? (m.saved ? tag('c-Verified', `saved to ${m.nation}`) : `<button class="btn small" type="button" data-ask-save="${esc(JSON.stringify({ title, i }))}">Save to ${esc(m.nation)}'s profile</button>`) : ''}
        ${m.suggestions.filter((x) => x.kind !== 'note').map((x, k) => `<button class="btn small" type="button" data-br-turn="${esc(JSON.stringify({ title, i, j: m.suggestions.indexOf(x) }))}">${esc({ session: 'Make it a practice session', proposal: 'Make it a training focus' }[x.kind] || x.kind)}</button>`).join('')}</div>
      ${m.follow_ups.length ? `<div class="chips">${m.follow_ups.map((q) => `<button class="chip" type="button" data-br-ask="${esc(JSON.stringify({ title, q }))}">${esc(q)}</button>`).join('')}</div>` : ''}
      ${feedbackBar('brainstorm', `${title}|${m.at}`, title)}</div>`;
  return `<div class="panel"><div class="lead">Ask AI — <em>${esc(title)}</em></div>
    <p class="note">Ask anything in your own words: an opponent, a draft, the meta, what keeps failing, a training plan. It already knows your squad, your ${opponents.length} opponents and the event, answers from the hub's records and names them. When the records do not hold the answer, it says so.</p></div>
  <div class="panel">${b.msgs.length ? b.msgs.map(msg).join('') : `<div class="chips"><span class="note">Try:</span>${starters(title, opponents, S.lang).map((q) => `<button class="chip" type="button" data-br-ask="${esc(JSON.stringify({ title, q }))}">${esc(q)}</button>`).join('')}</div>`}
    ${brainAiOn() ? `<label class="field" for="brQ-${fid}">Your question<textarea id="brQ-${fid}" rows="3" maxlength="1500"></textarea></label>
    ${canShot ? `<label class="field" for="brS-${fid}">Add a screenshot (result or draft screen, optional)<input type="file" id="brS-${fid}" accept="image/*" multiple data-ask-shot="${esc(title)}"></label>
      ${(b.shots || []).length ? `<p class="note">${b.shots.length} screenshot(s) read and attached to the next question. <button class="linkbtn small" type="button" data-ask-shots-clear="${esc(title)}">Remove</button></p>` : ''}` : ''}
    <div class="toolbar"><button class="btn primary" type="button" data-br-send="${esc(title)}" ${left > 0 ? '' : 'disabled'}>Ask</button>
      ${b.msgs.length ? `<button class="btn" type="button" data-br-copy="${esc(title)}">Copy the conversation</button><button class="linkbtn" type="button" data-br-new="${esc(title)}">New conversation</button>` : ''}
      <span class="msg" id="brMsg-${fid}" role="status"></span></div>` : '<p class="note">Ask AI switches on after the AI update.</p>'}</div>`;
}
for (const [view, title] of [['dota-brain', 'Dota 2'], ['pubgm-brain', 'PUBG Mobile']]) V[view] = () => brainPage(title);
for (const h of GAME_HUBS) V[`${h.team}-brain`] = () => brainPage(h.title);
for (const [view, title] of [['dota-meta', 'Dota 2'], ['pubgm-meta', 'PUBG Mobile']]) V[view] = () => metaPage(title);
for (const h of GAME_HUBS) V[`${h.team}-meta`] = () => metaPage(h.title);
V['tour-prep'] = () => coUi().prepPage();
V['tour-runbook'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">The match tracker uses operational records only.</p></div>`;
  const t = S.tourTitle, rb = runbookFor(t);
  const ms = S.wecMatches.filter((m) => m.title === t).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const card = (m) => {
    const todo = rb.filter((x) => x.t !== 0); const n = todo.filter((x) => m.done[x.id]).length;
  return `<div class="obj"><header><div><span class="note">${esc(m.date)}${m.time ? ` ${esc(m.time)}` : ''}${m.stage ? ` · ${esc(m.stage)}` : ''}${m.format ? ` · ${esc(m.format)}` : ''}</span><h3>vs ${esc(m.opponent)}</h3></div>${m.result ? tag(m.result.result === 'won' ? 'c-High' : m.result.result === 'lost' ? 'c-Blocked' : 'c-Medium', `${m.result.result}${m.result.score ? ` ${m.result.score}` : ''}`) : tag('c-Low', `${n}/${todo.length} ready`)}</header>
      <ul class="plain check">${rb.map((x) => `<li><button type="button" class="tick ${m.done[x.id] ? 'on' : ''}" data-tick="${esc(m.id)}|${esc(x.id)}" aria-pressed="${!!m.done[x.id]}" aria-labelledby="tk-${esc(m.id)}-${esc(x.id)}">${m.done[x.id] ? '✓' : ''}</button>${mtUi().when(m, x)}<span id="tk-${esc(m.id)}-${esc(x.id)}">${esc(x.item)}${x.owner && x.owner !== '—' ? ` <span class="note">${esc(x.owner)}${m.done[x.id] ? ` · ticked by ${esc(m.done[x.id].by)}` : ''}</span>` : ''}</span></li>`).join('')}</ul>
      ${mtUi().foot(m)}
      <div class="toolbar">${mtUi().change(m)}${isRival(m.opponent) ? `<button class="btn" type="button" data-card="${esc(m.title)}|${esc(m.opponent)}">Opponent card</button>` : ''}<button class="btn" type="button" data-series="${esc(m.id)}">Between-games sheet (${m.games.length})</button><span class="msg" id="wmMsg-${m.id}"></span></div></div>`;
  };
  // V1.63: the title's own events from the season calendar, the next one first; the last one stays, for late results.
  const tidy = ms.length && globalThis.matchMedia?.('(max-width:640px)').matches ? '' : ' open';   // on a phone the match comes first; its checklist is this runbook
  const evs = matchEvents(today(), t); const ev = evs.find((x) => x.id === S.tourEvent) || evs[0]; const over = ev && ev.end < today();
  return `<div class="panel"><div class="lead">Tournament <em>week</em></div>
    <p>One match-day runbook per title, then one card per match with the checklist ticked by whoever did it.</p>
    ${!ev ? banner('info', `<div data-no-tr>${esc(TL(`No event with confirmed dates for ${t} yet.`, `Belum ada event dengan tanggal pasti untuk ${t}.`))}</div>`) : over ? '' : banner('info', '<div><b>Bracket, match times and format not published.</b> Enter each match when the organiser announces it; nothing here is a schedule until then.</div>')}
    <div class="form"><label class="field" for="tourT">Title${titleSelect('tourT', t)}</label>${evs.length ? `<label class="field wide" for="wmE">Event<select id="wmE" data-no-tr>${evs.map((x) => `<option value="${esc(x.id)}" ${x === ev ? 'selected' : ''}>${esc(x.name)}, ${esc(sqUi().when(x))}</option>`).join('')}</select></label>` : ''}</div>${nUi().prep()}</div>
  ${duo(`<div class="panel"><h2>Matches — ${esc(t)}</h2>${ms.map(card).join('') || '<p class="empty">No match entered for this title yet.</p>'}</div>
  ${ev ? `<div class="panel"><details class="fold"${tidy}><summary><h2>Add a match</h2></summary><div class="form">
    <label class="field" for="wmD">Date<input type="date" id="wmD" min="${ev.start}" max="${ev.end}" value="${today() > ev.start && !over ? today() : ev.start}"></label><label class="field" for="wmTm">Time<input type="text" id="wmTm" placeholder="13:00 WIB"></label>
    <label class="field" for="wmSt">Stage<input type="text" id="wmSt" placeholder="Group B, round 1"></label>
    <label class="field" for="wmO">Opponent<select id="wmO">${GAME_SPEC[t]?.mode === 'points' ? `<option value="${LOBBY}">Lobby (all teams)</option>` : ''}<option value="TBD">Not known yet</option>${nationOpts(t)}</select></label>
    <label class="field" for="wmF">Format<select id="wmF"><option value=""></option>${formatsOf(t).map((k) => `<option>${k}</option>`).join('')}</select></label></div>
    <div class="toolbar"><button class="btn primary" type="button" id="wmAdd">Add match</button><span class="msg" id="wmAddMsg"></span></div></details></div>` : ''}
  ${ev?.id === 'wec-2026' ? reportedPanel(t) : ''}`, `<div class="panel"><details class="fold"${tidy}><summary><h2>Match-day runbook — ${esc(t)}</h2></summary>
    <p class="note">${S.runbooks[t] ? 'Edited by the staff.' : 'Starting template proposed by the hub, not yet agreed. Fayad and Donny to agree it; edit freely.'} Times are relative to match start.</p>
    <ul class="plain rows clock">${rb.map((x) => `<li><b class="r-n">${esc(tLabel(x.t))}</b><div class="r-m">${esc(x.item)}${x.owner && x.owner !== '—' ? ` <span class="note">${esc(x.owner)}</span>` : ''}</div>${x.t === 0 ? '' : `<button class="linkbtn quiet" type="button" data-rb-del="${esc(x.id)}" aria-label="Remove ${esc(x.item)}">Remove</button>`}</li>`).join('')}</ul>
    <details><summary class="btn">Add an item</summary><div class="form"><label class="field" for="rbT">Minutes before start<input type="number" id="rbT" min="0" max="2880" value="20"></label><label class="field" for="rbI">Item<input type="text" id="rbI"></label><label class="field" for="rbO">Owner<input type="text" id="rbO" value="${esc(meName())}"></label></div>
      <div class="toolbar"><button class="btn primary" type="button" id="rbAdd">Add</button><button class="btn" type="button" id="rbReset">Reset to template</button><span class="msg" id="rbMsg"></span></div></details></details></div>`)}`;
};
// V1.38: a press-reported schedule, shown apart from the match cards until a staff member adds each match.
function reportedPanel(t) {
  const rs = REPORTED_SCHEDULE[t]; if (!rs) return '';
  return `<div class="panel"><h2>Reported schedule — not official</h2><p class="note">${esc(rs.source)}</p>
    <div class="tw"><table class="text"><thead><tr><th>Date</th><th>Stage</th><th>Opponent</th><th>Format</th><th><span class="vh">Action</span></th></tr></thead><tbody>${rs.matches.map((r, i) => `<tr><td class="mono">${esc(r.date)}</td><td>${esc(r.stage)}<div class="note">${esc(r.when)}</div></td><td><b>${esc(r.opponent)}</b></td><td>${esc(r.format)}</td><td>${onTracker(S.wecMatches, t, r) ? '<span class="note">on the tracker</span>' : `<button class="btn small" type="button" data-wm-reported="${i}">Add to match tracker</button>`}</td></tr>`).join('')}</tbody></table></div>
    <span class="msg" id="wmRepMsg"></span></div>`;
}

V['tour-series'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>`;
  const all = [...S.wecMatches].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const m = all.find((x) => x.id === S.tourMatch) || all.find((x) => !x.result) || all[0];
  const head = `<div class="panel"><div class="lead">Between <em>games</em></div><p>One entry per game: what worked, what failed, the one adjustment for the next game, and at most one call per player. Short enough to fill in during a break.</p>${liveRuleBanner()}`;
  if (!m) return `${head}<p class="empty">No match yet. Add one in <a href="#tour-runbook">Match-day runbook</a>.</p></div>`;
  const roster = S.roster[m.title] || [];
  const applied = m.games.filter((g) => g.applied !== null);
  const sides = SIDES[m.title] || [];
  return `${head}<div class="form"><label class="field wide" for="tsM">Match<select id="tsM">${all.map((x) => `<option value="${esc(x.id)}" ${x.id === m.id ? 'selected' : ''}>${esc(x.date)} · ${esc(x.title)} vs ${esc(x.opponent)}${x.stage ? ` (${esc(x.stage)})` : ''}</option>`).join('')}</select></label></div>
    ${applied.length ? `<p class="note">Adjustments used in the next game: ${applied.filter((g) => g.applied).length} of ${applied.length} marked.</p>` : ''}</div>
  <div class="cols"><div class="panel"><h2>${esc(m.title)} vs ${esc(m.opponent)}</h2>${m.games.map((g) => `<div class="obj"><header><div><span class="note">Game ${g.game}${g.side ? ` · ${esc(g.side)}` : ''} · ${esc(g.by)}</span><h3>${esc(g.outcome || 'outcome not set')}</h3></div>${mtUi().fixing(m, g) ? '' : mtUi().fixButton(m, g)}${g.applied === null ? '' : tag(g.applied ? 'c-High' : 'c-Low', g.applied ? 'adjustment used' : 'not used')}</header>
      ${mtUi().fixing(m, g) ? mtUi().fixForm(m, g, sides) : `${g.worked ? `<p><b>Worked:</b> ${esc(g.worked)}</p>` : ''}${g.failed ? `<p><b>Failed:</b> ${esc(g.failed)}</p>` : ''}<p><b>Next game:</b> ${esc(g.adjust)}</p>
      ${Object.keys(g.calls).length ? `<ul class="plain">${Object.entries(g.calls).map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul>` : ''}`}
      ${g.applied === null && m.games.some((x) => x.game === g.game + 1) ? `<div class="toolbar"><span class="note">Was it used in game ${g.game + 1}?</span><button class="btn small" type="button" data-applied="${esc(m.id)}|${g.game}|1">Yes</button><button class="btn small" type="button" data-applied="${esc(m.id)}|${g.game}|0">No</button></div>` : ''}</div>`).join('') || '<p class="empty">No game noted yet.</p>'}</div>
  <div class="panel"><h2>Game ${nextGame(m)} — note</h2><div class="form rphead">
    <label class="field" for="gnSide">${m.title === 'PUBG Mobile' ? 'Map' : 'Side'}<select id="gnSide"><option value=""></option>${sides.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
    <label class="field" for="gnOut">Outcome<select id="gnOut"><option value=""></option><option>won</option><option>lost</option><option>draw</option>${m.title === 'PUBG Mobile' ? '<option>top 4</option><option>outside top 4</option>' : ''}</select></label></div>
    <label class="field" for="gnW">What worked<input type="text" id="gnW"></label><label class="field" for="gnF">What failed<input type="text" id="gnF"></label>
    <label class="field" for="gnA">The one adjustment for the next game (required)<input type="text" id="gnA" placeholder="${m.title === 'Dota 2' || m.title.startsWith('MLBB') ? 'e.g. ban X first phase; we pick Y last' : m.title.startsWith('CS2') ? 'e.g. stack B on their eco' : m.title === 'PUBG Mobile' ? 'e.g. rotate early on edge' : ''}"></label>
    <details class="more" id="gnMore"><summary>${roster.length ? 'One call per player (optional)' : 'Written by'}</summary>${roster.map((p, i) => `<label class="field" for="gnC-${i}">${esc(p)}<input type="text" id="gnC-${i}" data-player="${esc(p)}"></label>`).join('')}
      <label class="field" for="gnBy">By<input type="text" id="gnBy" value="${esc(meName())}"></label>${roster.length ? '' : `<p class="note">No roster entered for ${esc(m.title)}; add it under Players → Wellbeing check to get one line per player.</p>`}</details>
    <div class="toolbar"><button class="btn primary" type="button" id="gnSave">Save game ${nextGame(m)}</button><span class="msg" id="gnMsg"></span></div></div></div>`;
};

function vodPanel(title) {
  const fid = sid(title);
  const list = S.vods.filter((v) => v.title === title && v.kind !== 'own').sort((a, b) => a.nation.localeCompare(b.nation) || (b.date || '').localeCompare(a.date || ''));
  return `<div class="panel"><h2>Rival VOD library — ${esc(title)}</h2>
    <p class="note">Links to rival games, tagged so any coach can find them. A reviewed VOD can become a competitor note with the link as its source. The hub stores links only, not video.</p>
    ${list.length ? `<div class="tw"><table class="text"><thead><tr><th>Nation</th><th>Event</th><th>Tags</th><th>Notes</th><th>Review</th></tr></thead><tbody>${list.map((v) => `<tr><td><b>${esc(v.nation)}</b>${v.players ? `<br><span class="note">${esc(v.players)}</span>` : ''}</td>
      <td><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.event)}</a><br><span class="note">${esc(v.date)}${v.game ? ` · ${esc(v.game)}` : ''} · added by ${esc(v.by)}</span></td>
      <td>${v.tags.map((x) => tag('k-observed', x)).join(' ')}</td><td>${esc(v.notes)}${v.reviewNote ? `<br><b>Review:</b> ${esc(v.reviewNote)}` : ''}</td>
      <td>${v.reviewed ? `${tag('c-Verified', 'reviewed')}<br><span class="note">${esc(v.reviewedBy)}</span>${S.mode === 'demo' ? '' : `<br><button class="btn small" type="button" data-vod-note="${esc(v.id)}">Make competitor note</button>`}` : S.mode === 'demo' ? '' : `<input type="text" id="vrN-${esc(v.id)}" aria-label="Review note" placeholder="Key takeaway"><button class="btn small" type="button" data-vod-review="${esc(v.id)}">Mark reviewed</button>`}<span class="msg" id="vrMsg-${esc(v.id)}"></span></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No VOD added for this title yet.</p>'}
    ${S.mode === 'demo' ? '' : `<details><summary class="btn">Add a VOD</summary><div class="form">
      <label class="field" for="vdN-${fid}">Nation<select id="vdN-${fid}">${nationOpts(title)}</select></label>
      <label class="field" for="vdU-${fid}">Video link<input type="url" id="vdU-${fid}" placeholder="https://"></label>
      <label class="field" for="vdE-${fid}">Event<input type="text" id="vdE-${fid}" placeholder="Qualifier, league, scrim"></label>
      <label class="field" for="vdD-${fid}">Date played<input type="date" id="vdD-${fid}"></label>
      <label class="field" for="vdG-${fid}">Game / map<input type="text" id="vdG-${fid}" placeholder="Game 2, Erangel…"></label>
      <label class="field" for="vdP-${fid}">Players to watch<input type="text" id="vdP-${fid}"></label>
      <label class="field" for="vdB-${fid}">Added by<input type="text" id="vdB-${fid}" value="${esc(meName())}"></label></div>
      <fieldset class="objpick"><legend class="note">Tags</legend>${VOD_TAGS.map((x) => `<label><input type="checkbox" name="vdTag-${fid}" value="${esc(x)}"> ${esc(x)}</label>`).join('')}</fieldset>
      <label class="field" for="vdX-${fid}">Notes<input type="text" id="vdX-${fid}"></label>
      <div class="toolbar"><button class="btn primary" type="button" data-vod-add="${esc(title)}">Save VOD</button><span class="msg" id="vdMsg-${fid}"></span></div></details>`}</div>`;
}

function partnerPanel(title) {
  const fid = sid(title);
  const list = S.partners.filter((p) => p.title === title);
  return `<div class="panel"><h2>Sparring partner bank — ${esc(title)}</h2>
    <p class="note">Teams we can scrim, how strong they are, and which rival nation they play like. Record which staff member holds the contact; no phone numbers or personal details here. Partners appear as suggestions when planning a scrim.</p>
    ${list.length ? `<div class="tw"><table class="text"><thead><tr><th>Team</th><th>Level</th><th>Plays like</th><th>Availability</th><th>Contact held by</th><th class="n">Scrims done</th></tr></thead><tbody>${list.map((p) => { const st = partnerStats(p, S.scrims); return `<tr><td><b>${esc(p.name)}</b>${p.region ? `<br><span class="note">${esc(p.region)}</span>` : ''}</td><td>${esc(p.level)}</td><td>${p.resembles ? `${esc(p.resembles)}${p.why ? `<br><span class="note">${esc(p.why)}</span>` : ''}` : '—'}</td><td>${esc(p.availability || '—')}</td><td>${esc(p.contactOwner)}</td><td class="n">${st.scrims}${st.last ? `<br><span class="note">last ${esc(st.last)}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">No partner in the bank yet.</p>'}
    ${S.mode === 'demo' ? '' : `<details><summary class="btn">Add a partner</summary><div class="form">
      <label class="field" for="ptN-${fid}">Team<input type="text" id="ptN-${fid}"></label>
      <label class="field" for="ptL-${fid}">Level<select id="ptL-${fid}">${LEVELS.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
      <label class="field" for="ptR-${fid}">Region / server<input type="text" id="ptR-${fid}"></label>
      <label class="field" for="ptM-${fid}">Plays like (rival nation)<select id="ptM-${fid}">${nationOpts(title, '', '')}</select></label>
      <label class="field" for="ptW-${fid}">Why they resemble that rival<input type="text" id="ptW-${fid}"></label>
      <label class="field" for="ptA-${fid}">Availability<input type="text" id="ptA-${fid}" placeholder="Weeknights 19:00 WIB"></label>
      <label class="field" for="ptC-${fid}">Contact held by (staff)<input type="text" id="ptC-${fid}" value="${esc(meName())}"></label></div>
      <div class="toolbar"><button class="btn primary" type="button" data-partner-add="${esc(title)}">Save partner</button><span class="msg" id="ptMsg-${fid}"></span></div></details>`}</div>`;
}

const planKey = (t, p) => sid(`${t}_${p}`);
V.players = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">The athletes' pages use operational records only.</p></div>`;
  const q = viewParams(); const own = HUB_USER && !HUB_USER.seesAllTitles ? HUB_USER.titles[0] : null;
  if (titleVisible(q.get('t') || '') && S.roster[q.get('t')]) { S.planTitle = q.get('t'); S.planPlayer = q.get('p'); } else if (own && !titleVisible(S.planTitle)) S.planTitle = own;
  const ui = atUi(); return wsTeamNav(S.planTitle, 'players') + (ui ? ui.page() : `<div class="panel">${lazyNote(AT)}</div>`);
};

// Decisions still open (decision log, 3 Nov). Edit here when they are settled.
// `until`: a question about an event or a camp that is over drops off the list by itself.
const PENDING = [
  { until: '2026-12-20', en: 'Juara Umum (overall title) scoring rule: PB ESI intl. relations to obtain from IESF.', id: 'Aturan poin Juara Umum: hubungan internasional PB ESI meminta ke IESF.' },
  { until: '2026-12-20', en: 'WEC coaching-contact rules (between games, pauses): Fayad to confirm with IESF.', id: 'Aturan kontak pelatih di WEC (antar game, jeda): Fayad mengonfirmasi ke IESF.' },
  { until: '2026-12-12', en: 'Player availability for the pelatnas (16 Nov – 12 Dec): to be collected (Pelatnas → Availability).', id: 'Ketersediaan pemain untuk pelatnas (16 Nov – 12 Des): dikumpulkan (Pelatnas → Ketersediaan).' },
  { en: 'Wellbeing record access, editors or Donny only: Fayad and Donny to decide.', id: 'Akses catatan wellbeing, editor atau hanya Donny: Fayad dan Donny memutuskan.' },
  { en: 'Who logs PUBG Mobile scrims and session RPE: Fayad to assign.', id: 'Siapa yang mencatat scrim PUBG Mobile dan RPE sesi: Fayad menunjuk.' },
  { en: 'CS2 and CS2 Women focus owner on the staff: Fayad to assign.', id: 'Penanggung jawab fokus CS2 dan CS2 Women di staf: Fayad menunjuk.' },
];
const briefText = () => weeklyBrief({ asOf: S.briefDate, cycle: S.cycle, scrims: S.scrims, rivals: S.rivals, tiers: S.tiers, checkins: S.well.checkins, roster: S.roster, rules: S.rules, pending: PENDING.filter((x) => !x.until || S.briefDate <= x.until).map((x) => x[S.lang] || x.en), plans: Object.values(S.plans), reports: S.reports, lang: S.lang, word: (s) => trId(s) ?? s });
function mdHtml(md) {
  const out = []; let tbl = null, ul = false;
  // A column of short values (counts, records, dates) reads from the right, a column of words from the left.
  const flush = () => { if (tbl) { const num = tbl[0].map((c, i) => i > 0 && tbl.slice(1).every((r) => (r[i] || '').length <= 22 && /^([\d—]|no\b|none|belum)/.test(r[i] || '—'))); const n = (i) => (num[i] ? ' class="n"' : '');
    const words = tbl.slice(1).some((r) => r.some((c) => c.length > 28));   // a column of sentences: one block per row on phones
    out.push(`<div class="tw"><table${words ? ' class="text"' : ''}><thead><tr>${tbl[0].map((c, i) => `<th${n(i)}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${tbl.slice(1).map((r) => `<tr>${r.map((c, i) => `<td${n(i)}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); tbl = null; } if (ul) { out.push('</ul>'); ul = false; } };
  for (const l of md.split('\n')) {
    if (l.startsWith('|')) { if (/^\|[-| ]+\|$/.test(l)) continue; (tbl ||= []).push(l.slice(1, -1).split('|').map((x) => x.trim())); continue; }
    if (l.startsWith('- ')) { if (tbl) flush(); if (!ul) { out.push('<ul class="plain">'); ul = true; } out.push(`<li>${esc(l.slice(2))}</li>`); continue; }
    flush();
    if (l.startsWith('# ')) out.push(`<h2>${esc(l.slice(2))}</h2>`); else if (l.startsWith('## ')) out.push(`<div class="h3">${esc(l.slice(3))}</div>`); else if (l.trim()) out.push(`<p>${esc(l)}</p>`);
  }
  flush(); return out.join('');
}
V.brief = () => (S.mode === 'demo' ? `<div class="panel">${DEMO_BANNER}<p class="empty">The weekly summary uses operational records only.</p></div>` : wsUi().page());

// ---------- V1.5: Competitors (all titles) ----------
const TITLE_TAB = { 'Dota 2': 'dota-scout', 'PUBG Mobile': 'pubgm-rivals', ...Object.fromEntries(GAME_HUBS.map((h) => [h.title, `${h.team}-rivals`])) };
const REPORT_TAB = { 'Dota 2': 'dota-reports', 'PUBG Mobile': 'pubgm-reports', ...Object.fromEntries(GAME_HUBS.map((h) => [h.title, `${h.team}-reports`])) };
const TEAM_TAB = { 'Dota 2': 'dota-team', 'PUBG Mobile': 'pubgm-team', ...Object.fromEntries(GAME_HUBS.map((h) => [h.title, h.team])) };
const SHORT = { 'Dota 2': 'Dota', MLBB: 'MLBB', 'MLBB Women': 'MLBB W', 'PUBG Mobile': 'PUBGM', CS2: 'CS2', 'CS2 Women': 'CS2 W', eFootball: 'eFb', ...extraBy('short') };
const tierTag = (tier, label) => tag(tier === 'main threat' ? 'c-Blocked' : tier === 'contender' ? 'c-Low' : tier === 'watch' ? 'c-Medium' : 'k-observed', label ?? tier);
const compData = () => ({ rivals: S.rivals, tiers: S.tiers, vods: S.vods, partners: S.partners, scrims: S.scrims, matches: S.wecMatches });
// V1.64: who we can meet follows the season calendar, one list per event (src/core/competitors.js fieldsOf).
const nationLabel = (n) => (S.lang === 'id' ? NATIONS_ID[n] || n : n);
const inLang = (x) => (x && typeof x === 'object' ? x[S.lang === 'id' ? 'id' : 'en'] || x.en : x || '');
// Every opponent of a title for a menu, grouped by event (the next one first); the value is always the English name.
function nationOpts(title, cur = '', blank = null) {
  const G = fieldOf(title, S.rivals).groups; const one = (n) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`;
  return `${blank == null ? '' : `<option value="">${esc(blank)}</option>`}${G.length > 1 ? G.map((g) => `<optgroup label="${esc(g.name || L2('Added by the staff', 'Ditambahkan staf'))}">${g.nations.map(one).join('')}</optgroup>`).join('') : (G[0]?.nations || []).map(one).join('')}`;
}
// Whose opponents the page shows, when there is more than one list.
const evSwitch = (evs, cur, all = false) => (evs.length + all < 2 ? '' : `<div class="drseg" role="group" aria-label="${L2('Event', 'Event')}" data-no-tr>${evs.map((e) => `<button type="button" data-comp-event="${esc(e.id)}" aria-pressed="${e.id === cur}">${esc(e.name)} (${e.nations.length})</button>`).join('')}${all ? `<button type="button" data-comp-event="all" aria-pressed="${cur === 'all'}">${L2('All events', 'Semua event')}</button>` : ''}</div>`);
const evFrom = (ev) => (ev.over ? L2(`${ev.nations.length} nations entered ${ev.name}.`, `${ev.nations.length} negara ikut ${ev.name}.`) : L2(`${ev.nations.length} nations we may meet at ${ev.name}.`, `${ev.nations.length} negara yang mungkin kita hadapi di ${ev.name}.`)) + (ev.from ? ` ${L2('Source', 'Sumber')}: ${inLang(ev.from)}.` : '');
const compHead = (title, sub, more = '') => `<div class="panel"><div class="lead">${title}</div><p>${sub}</p><p class="note" data-no-tr>${L2('The nations follow the <a href="#tour-season">season calendar</a>, event by event. Threat tiers are staff judgements with a reason; nothing here is scored or predicted.', 'Daftar negara mengikuti <a href="#tour-season">kalender musim</a>, per event. Tier ancaman adalah penilaian staf dengan alasan; tidak ada skor atau prediksi di sini.')}</p>${more}</div>`;

V['comp-overview'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Competitor analysis uses operational records only.</p></div>`;
  const evs = rivalEvents(); const ev = S.compEvent === 'all' ? null : evs.find((e) => e.id === S.compEvent) || mainEvent(); const event = ev?.id || '';
  const full = crossTitle(compData(), { includeEfootballUnscouted: true, event }); const onlyEf = !!ev && ev.titles.every((t) => t === 'eFootball');
  const rows = S.compAllEf || onlyEf ? full : crossTitle(compData(), { event }); const hidden = full.length - (S.compAllEf ? full.filter((r) => !r.onlyEf || r.touched).length : rows.length);
  const threats = rows.flatMap((r) => r.per.filter((x) => x.tier === 'main threat').map((x) => ({ nation: r.nation, ...x })));
  // Entries per title are not published for every event: then each nation has the same titles, said once above the table.
  const same = rows.length > 1 && new Set(rows.map((r) => r.titles.join('|'))).size === 1 ? rows[0].titles : null;
  const titleCell = (r) => r.per.filter((x) => !same || x.tier !== 'not assessed').map((x) => tierTag(x.tier, `${SHORT[x.title]}${x.tier === 'not assessed' ? '' : ` · ${x.tier}`}`)).join(' ') || '—';
  return `${compHead('Competitor <em>analysis</em>', 'Every nation we have met or may meet, across all seven titles, in one place. Pick a nation to see everything the staff hold on it.', evSwitch(evs, ev?.id || 'all', true))}
  <div class="stats"><div class="stat"><span class="k">Nations</span><span class="v">${full.length}</span></div><div class="stat"><span class="k">Nations with notes</span><span class="v">${full.filter((r) => r.notes).length}</span></div><div class="stat"><span class="k">Main threats set</span><span class="v">${threats.length}</span></div><div class="stat"><span class="k">With a rival VOD</span><span class="v">${full.filter((r) => r.vods).length}</span></div></div>
  ${threats.length ? `<div class="panel"><h2>Main threats (staff)</h2><ul class="plain">${threats.map((x) => `<li>${tierTag('main threat', SHORT[x.title])} <b>${esc(x.nation)}</b> — ${esc(x.tierWhy)} <span class="note">(${esc(x.tierBy)})</span></li>`).join('')}</ul></div>` : ''}
  <div class="panel"><div class="ph"><h2 data-no-tr>${esc(ev ? ev.name : L2('All events', 'Semua event'))}</h2>${hidden || (S.compAllEf && !onlyEf) ? `<button class="btn small" type="button" id="compEf">${S.compAllEf ? 'Hide' : 'Show'} eFootball-only nations</button>` : ''}</div>
    <p class="note" data-no-tr>${ev ? `${esc(evFrom(ev))} ` : ''}${same ? `${L2(`Each of them may meet us in ${esc(same.join(', '))}.`, `Masing-masing bisa jadi lawan kita di ${esc(same.join(', '))}.`)} ` : ''}${L2('Sorted by main threats, then titles, then notes.', 'Urutan: ancaman utama, lalu title, lalu catatan.')}${hidden && !S.compAllEf ? ` ${L2(`${hidden} nations that enter only eFootball are hidden until someone scouts them.`, `${hidden} negara yang hanya ikut eFootball disembunyikan sampai ada yang men-scout.`)}` : ''}</p>
    <div class="tw"><table class="text"><thead><tr><th>Nation</th><th>${same ? 'Staff tier' : 'Titles (staff tier)'}</th><th class="n">Notes</th><th class="n">VODs</th><th class="n">Stand-in scrims</th><th>Last update</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><button class="linkbtn" type="button" data-nation="${esc(r.nation)}">${esc(r.nation)}</button></td><td>${titleCell(r)}</td><td class="n">${r.notes || '—'}</td><td class="n">${r.vods || '—'}</td><td class="n">${r.scrimsDone || '—'}</td><td class="note">${esc(r.updated || '—')}</td></tr>`).join('')}</tbody></table></div></div>`;
};

V['comp-nation'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>`;
  const ev = mainEvent(); const first = crossTitle(compData(), { includeEfootballUnscouted: true, event: ev?.id || '' }).map((r) => r.nation);
  const all = [...new Set([...crossTitle(compData(), { includeEfootballUnscouted: true }).map((r) => r.nation), ...S.rivals.filter((r) => r.kind === 'field' && r.action === 'add').map((r) => r.nation)])].sort((a, b) => nationLabel(a).localeCompare(nationLabel(b)));
  const n = all.includes(S.compNation) ? S.compNation : first[0] || all[0];
  const P = nationProfile(n, compData());
  const section = (x) => `<div class="obj"><header><div><span class="note">${x.updated ? `Last update ${esc(x.updated)}` : 'Not scouted yet'}</span><h3>${esc(x.title)}</h3></div>${tierTag(x.tier)}</header>
    ${x.tierWhy ? `<p class="note">Tier by ${esc(x.tierBy)}: ${esc(x.tierWhy)}</p>` : ''}
    ${(() => { const tm = rosterOf(x.title, P.nation); if (!tm) return ''; const st = checkStatus(tm, today()); return `<div class="h3">Roster</div><p data-no-tr>${tm.players.map((p) => `${esc(p.ign)}${p.captain ? ' (C)' : ''}${p.role ? ` <span class="note">${esc(p.role)}</span>` : ''}`).join(', ')}${tm.coach ? ` <span class="note">· ${L2('coach', 'pelatih')} ${esc(tm.coach)}</span>` : ''}</p><p class="note" data-no-tr>${fromWec(tm) ? L2('WEC 2026 roster, checked', 'Roster WEC 2026, dicek') : L2('Checked', 'Dicek')} ${esc(st.last.date)}${st.changed.length ? ` · <b>${L2('roster changed', 'roster berubah')}</b>` : ''}${st.due && rosterWatch(x.title).includes(P.nation) ? ` · ${L2('check due', 'perlu dicek lagi')}` : ''}</p>`; })()}
    <div class="h3">What we know</div>${x.notes.length ? x.notes.map(noteLine).join('') : '<p class="note">Nothing yet.</p>'}
    <div class="h3">Recent results</div>${(() => { const fm = formOf(x.title, P.nation, S.rivals); return fm.length ? firstOf(fm, 4, formLine) : '<p class="note">No public result found yet.</p>'; })()}
    <div class="h3">VODs</div>${x.vods.length ? `<ul class="plain">${x.vods.map((v) => `<li><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.event)}</a> ${v.tags.map((t) => tag('k-observed', t)).join(' ')} ${v.reviewed ? tag('c-Verified', 'reviewed') : tag('c-Low', 'not reviewed')}</li>`).join('')}</ul>` : '<p class="note">No VOD yet.</p>'}
    <div class="h3">Practice against their style</div><p>${x.standIns.length ? `Partners who play like them: ${x.standIns.map((p) => `<b>${esc(p.name)}</b> (${esc(p.level)})`).join(', ')}.` : 'No sparring partner in the bank plays like them yet.'} ${x.scrimsDone ? `${x.scrimsDone} stand-in scrim${x.scrimsDone > 1 ? 's' : ''} done, last ${esc(x.lastScrim)}.` : 'No stand-in scrim logged.'}${x.scrimsPlanned ? ` ${x.scrimsPlanned} planned.` : ''}</p>
    ${x.wecMatches.length ? `<div class="h3">Our matches</div><ul class="plain">${x.wecMatches.map((m) => `<li>${esc(m.date)}${m.stage ? ` · ${esc(m.stage)}` : ''} — ${m.result ? `${esc(m.result.result)} ${esc(m.result.score)}` : 'to play'}${m.games.length ? ` · ${m.games.length} game note(s)` : ''}</li>`).join('')}</ul>` : ''}
    <div class="toolbar"><a class="btn" href="#${TITLE_TAB[x.title]}">Add a note, tier or VOD in ${esc(x.title)}</a><button class="btn" type="button" data-card="${esc(x.title)}|${esc(P.nation)}">Opponent card</button></div></div>`;
  const opt = (x) => `<option value="${esc(x)}" ${x === n ? 'selected' : ''}>${esc(x)}</option>`;
  return `${compHead('Nation profile', 'Everything the staff hold on one nation, across every title we meet them in. Use it before a match, or to share scouting work between title coaches.')}
  <div class="panel"><div class="form"><label class="field" for="cnN">Nation<select id="cnN">${ev ? `<optgroup label="${esc(ev.name)}">${first.map(opt).join('')}</optgroup><optgroup label="${L2('Other nations', 'Negara lain')}">${all.filter((x) => !first.includes(x)).map(opt).join('')}</optgroup>` : all.map(opt).join('')}</select></label></div>
    <div data-no-tr><h2>${esc(nationLabel(n))}</h2>${P.events.length ? `<ul class="plain">${P.events.map((e) => `<li><b>${esc(e.name)}</b>: ${esc(e.titles.join(', '))}${e.over ? '' : ` <span class="note">${L2('possible opponent', 'mungkin jadi lawan')}</span>`}</li>`).join('')}</ul>` : `<p class="note">${L2('Added by the staff, on no event list.', 'Ditambahkan staf, tidak ada di daftar event mana pun.')}</p>`}</div></div>
  <div class="cols">${P.per.map(section).join('')}</div>`;
};

V['comp-coverage'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>`;
  const C = coverage(compData()); const nat = (x) => `<button class="linkbtn" type="button" data-nation="${esc(x)}">${esc(nationLabel(x))}</button>`;
  return `${compHead('Scouting coverage', 'How far the scouting for the next event is in each title, and who to scout next: nations with no notes first, then old notes; within each, the staff\'s threat tier first.')}
  <div class="panel" data-no-tr><div class="tw"><table class="text"><thead><tr><th>Title</th><th>${L2('Next event', 'Event berikutnya')}</th><th class="n">${L2('Nations', 'Negara')}</th><th class="n">${L2('With notes', 'Ada catatan')}</th><th class="n">${L2('Tier set', 'Tier terisi')}</th><th class="n">${L2('VOD reviewed', 'VOD ditinjau')}</th><th class="n">${L2('Old notes', 'Catatan lama')}</th><th>${L2('Scout next (suggestion)', 'Scout berikutnya (saran)')}</th></tr></thead><tbody>
  ${C.map((c) => `<tr><td><b>${esc(c.title)}</b><br><span class="note">${esc(owner(c.title).name)}</span></td>${c.event ? `<td>${esc(c.event.name)}<br><span class="note">${c.event.days > 0 ? L2(`in ${c.event.days} days`, `${c.event.days} hari lagi`) : L2('on now', 'sedang berlangsung')}</span></td><td class="n">${c.field}</td><td class="n">${c.noted} (${c.field ? Math.round((c.noted / c.field) * 100) : 0}%)</td><td class="n">${c.tiered}</td><td class="n">${c.vodRev}</td><td class="n">${c.stale.length || '—'}</td><td>${c.next.map(nat).join(', ') || L2('All covered', 'Semua sudah')}</td>` : `<td class="note">${L2('None with a list of nations yet', 'Belum ada yang punya daftar negara')}</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td>—</td>`}</tr>`).join('')}</tbody></table></div>
  <p class="note">${L2('A note counts as old after 90 days, after 45 days from four months before the event, and after 21 days in the last six weeks.', 'Catatan dihitung lama setelah 90 hari, setelah 45 hari mulai empat bulan sebelum event, dan setelah 21 hari di enam minggu terakhir.')}</p></div>`;
};

// ---------- Athlete readiness: Coach Donny's system, running inside the hub (V1.15) ----------
// His code (vendor/donny-monitoring, unchanged) runs in the page; its data lives in the hub database
// (readiness_store, readiness owner and admins only). The hub board ("Hub view") reads his scores through the
// same provider contract as before; the dummy preview is shown only when his system cannot be reached.
const DONNY_MOUNTS = {};
const donnyPerson = () => (HUB_USER ? { staffKey: HUB_USER.staffKey, name: HUB_USER.name, isAdmin: HUB_USER.isAdmin } : { staffKey: S.me, name: meName(), isAdmin: true });
function donnyMounted() {
  // One mount per mode, user and database connection (the page may draw before the database is connected).
  const key = `${S.mode}|${HUB_USER ? HUB_USER.id : S.me}|${S.db ? 'db' : 'local'}`;
  if (!DONNY_MOUNTS[key]) {
    for (const k of Object.keys(DONNY_MOUNTS)) if (k.startsWith(`${S.mode}|`)) { DONNY_MOUNTS[k].unmount(); delete DONNY_MOUNTS[k]; }
    DONNY_MOUNTS[key] = DN.now().mountDonny({ db: S.mode === 'demo' ? null : S.db, sid, person: donnyPerson(), demo: S.mode === 'demo',
      onError: (e) => { S.rd.donnyError = e?.message || String(e); if (viewOf() === 'readiness') render(); } });
    const st = DONNY_MOUNTS[key].store; const persist = st.persist;
    // His data changed: the hub board reloads next time it is drawn (and now, if it is on screen).
    st.persist = (...a) => { S.rd.ver = (S.rd.ver || 0) + 1; if (viewOf() === 'readiness' && S.rd.mode === 'hub') queueMicrotask(render); return persist(...a); };
  }
  return DONNY_MOUNTS[key];
}
function donnyProviderNow() {
  const m = donnyMounted(); const { localSource, staffActors, actorFor } = DN.now();
  return donnyProvider(localSource(m.store, () => {
    const staff = staffActors(m.store); return actorFor(donnyPerson(), staff) || staff.find((a) => a.peran === 'staf_pelatih' && a.admin) || null;
  }), { label: "Coach Donny's Athlete Readiness System" });
}
function ensureReadiness() {
  const key = `${S.rd.title}|${S.rd.date}|${S.mode}|${S.rd.ver || 0}`; if (S.rd.key === key) return;
  if (!READINESS_SLOT.apiUrl && FEAT.donny && !DN.now()) return;   // his scores come from his code: wait for it
  S.rd.key = key; S.rd.data = null; S.rd.error = '';
  const provider = READINESS_SLOT.apiUrl ? donnyProvider(httpSource(READINESS_SLOT.apiUrl)) : FEAT.donny ? donnyProviderNow() : mockProvider;
  loadReadiness(provider, { title: S.rd.title, date: S.rd.date }).then((d) => { if (S.rd.key === key) { S.rd.data = d; if (viewOf() === 'readiness') render(); } })
    .catch((e) => { S.rd.error = e.message; loadReadiness(mockProvider, { title: S.rd.title, date: S.rd.date }).then((d) => { S.rd.data = d; if (viewOf() === 'readiness') render(); }); });
}
const readinessRestricted = () => HUB_USER && S.wellAccess === 'denied';
function donnyPanel() {
  return `<div class="panel rd-donny"><h2>Coach Donny's Athlete Readiness System</h2>
    ${DN.now() ? `<p class="note">Coach Donny's own system, running inside the hub: team board, athletes, check-ins and session RPE, wellness and readiness (his formula ${esc(DN.now().DONNY_FORMULA)}; red below 35, amber below 45), notes and follow-ups, consent, score settings, audit log. Built by Coach Donny (<a href="${esc(DONNY_REPO)}" target="_blank" rel="noopener noreferrer">source</a>); the hub stores its data and signs you in. Staff only: check-ins are entered by staff.${S.mode === 'demo' ? ' <b>Demo sandbox: his sample data, not saved.</b>' : ''}</p>` : ''}
    ${S.rd.donnyError ? banner('warn', `<div><b>Not saved:</b> ${esc(S.rd.donnyError)}</div>`) : ''}
    ${DN.now() ? '<div id="donnyMount" class="donny-mount"></div>' : lazyNote()}</div>`;
}
V.readiness = () => {
  if (readinessRestricted()) return lockedPage('Athlete readiness', '<div><b>Restricted.</b> Athlete readiness is limited to the readiness owner (Coach Donny) and admins until the Head Coach decides who else may see it.</div>');
  if (!FEAT.donny) { ensureReadiness(); return `${banner('warn', "<div>Coach Donny's system switches on after the V1.15 database update. Until then this is the dummy preview.</div>")}${readinessView({ data: S.rd.data, titles: MOCK_TITLES, title: S.rd.title, date: S.rd.date })}`; }
  const mode = S.rd.mode || 'donny';
  const seg = `<div class="drseg" role="tablist"><button type="button" role="tab" aria-selected="${mode === 'donny'}" data-rd-mode="donny">Coach Donny's system</button><button type="button" role="tab" aria-selected="${mode === 'hub'}" data-rd-mode="hub">Hub view</button></div>`;
  if (mode === 'donny') return `<div class="panel">${seg}</div>${donnyPanel()}`;
  ensureReadiness(); if (!READINESS_SLOT.apiUrl && !DN.now()) return `<div class="panel">${seg}</div><div class="panel">${lazyNote()}</div>`;
  return `<div class="panel">${seg}</div>${S.rd.error ? banner('warn', `<div>Coach Donny's data could not be read (${esc(S.rd.error)}); showing the dummy preview.</div>`) : ''}${readinessView({ data: S.rd.data, titles: MOCK_TITLES, title: S.rd.title, date: S.rd.date })}`;
};
// After each hub redraw, put his (still running) screens back into the page.
function attachDonny() {
  const slot = document.getElementById('donnyMount'); if (!slot || !DN.now()) return;
  const m = donnyMounted(); if (m.node.parentNode !== slot) slot.appendChild(m.node);
}

// ---------- V1.6: rival rosters & player tracker, pre-match opponent card ----------
const rosterOf = (title, nation) => effective(S.rivalSeed, S.rosterEdits, rosterKey(title, nation));
// V1.20 preparation pack material for one opponent: the opponent card, scrims vs stand-ins, approved draft book, partner bank.
function prepCardFor(title, nation) {
  let auto = {};
  try {
    const per = nationProfile(nation, compData()).per.find((x) => x.title === title);
    auto = autoCard({ rivals: S.rivals, title, nation, per, team: rosterOf(title, nation), data: DATA, heroes: S.heroes, ours: title === 'Dota 2' ? dotaTeam().pools : [], asOf: today() });
  } catch { /* nation outside the published field (e.g. TBD): card stays empty */ }
  const games = latestGames((S.games || []).filter((g) => g.title === title));
  const standIn = gameOf(title) ? standInRecord(games, nation, { reports: S.reports, scrims: S.scrims, partners: S.partners }) : null;
  const book = (S.dr_books || []).find((b) => b.title === title && b.opponent === nation && b.status === 'approved') || null;
  return { card: { ...auto, habits: mdFacts(title, nation, 'en'), plan: S.oppCards[rosterKey(title, nation)] || null }, standIn, book, partners: S.partners.filter((p) => p.title === title) };
}
async function saveScrimList(list) {
  for (const sc of list) { if (S.db) await S.db.collection('scrims').doc(sc.id).set(sc); else S.scrims.push(sc); }
}
async function proposeWeakness(title, label, w) {
  const ev = staffObservation({ title, observation: `${label}: ${w.n} reports in 14 days`, source: 'Recurring weaknesses (scrim report labels)', kind: 'observed', n: w.n, context: 'national', by: meName() || S.me });
  const rec = recommendationRecord({ problem: label, drill: 'Choose a drill that targets it in the next sessions', success: `Fewer reports labelled "${w.tag}" over the next 14 days`, explanation: `Labelled in ${w.n} scrim reports in the last 14 days (${w.prev} in the 14 days before).`, priority: 2, confidence: ev.confidence, area: 'staff', findings: [ev.id] }, [ev]);
  await saveObj(propose(rec, { title, by: meName() || S.me, rulesSnapshot: snapshot(S.rules, title === 'PUBG Mobile' ? ['pubgm-scoring'] : title === 'Dota 2' ? ['dota-patch'] : []) }));
}
// V1.24: a recurring VOD theme becomes a coaching proposal (the title coach still reviews it).
async function proposeTheme(x) {
  const label = `${x.player === 'Team' ? 'Team' : x.player}: ${x.tag}`;
  const ev = staffObservation({ title: x.title, observation: `${label}: marked ${x.n} times in ${x.games} reviewed games (28 days)`, source: 'VOD review of our games', kind: 'observed', n: x.n, context: 'national', by: meName() || S.me });
  const rec = recommendationRecord({ problem: `Recurring in VOD review: ${label}`, drill: 'Pick a drill that targets this moment; replay the marked clips with the player first', success: `Fewer "${x.tag}" marks for ${x.player} in the next 14 days of VOD review`, explanation: `Marked ${x.n} times across ${x.games} games in the last 28 days.`, priority: 2, confidence: ev.confidence, area: 'staff', findings: [ev.id] }, [ev]);
  await saveObj(propose(rec, { title: x.title, by: meName() || S.me, rulesSnapshot: snapshot(S.rules, x.title === 'PUBG Mobile' ? ['pubgm-scoring'] : x.title === 'Dota 2' ? ['dota-patch'] : []) }));
}
async function savePubgmRows(rows) {
  const mr = tagOrigin(rows, 'operational');
  if (S.db) await S.db.collection('pubgm_logs').add({ kind: 'matches', origin: 'operational', source: 'screenshot', rows: mr, at: new Date().toISOString() });
  else S.pubgm.logged = { ...S.pubgm.logged, matches: [...S.pubgm.logged.matches, ...mr] };
}
async function saveRoster(team) {
  const key = rosterKey(team.title, team.nation); if (S.db) await S.db.collection('rival_rosters').doc(sid(key)).set({ ...team, key });
  S.rosterEdits = { ...S.rosterEdits, [key]: team };   // only after the database took it: a refused change never looks saved
}
const checkedNames = (id, tm) => { const el = document.getElementById(id); return mergeNames(cleanNames(el.dataset.base ?? el.defaultValue), cleanNames(el.value), tm.players.map((p) => p.ign)).join('\n'); };
const heroName = (id) => S.heroes[id]?.name || `#${id}`;
const titleOpts = (id, cur, list = WEC_TITLES.map((x) => x.id).filter((x) => x !== 'eFootball')) => `<select id="${id}">${list.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;

V['comp-rosters'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>`;
  // V1.64: the nations of one event. Those with a roster get a card; for the others there is one form to add it.
  const t = S.crTitle || soonTitle(); const evs = fieldsOf(t); const ev = evs.find((e) => e.id === S.compEvent) || evs[0];
  const field = [...(ev?.nations || []), ...(ev === evs[0] ? fieldOf(t, S.rivals).added : [])];
  const have = field.filter((n) => rosterOf(t, n)); const none = field.filter((n) => !rosterOf(t, n));
  const nations = have.includes(S.crNation) ? [S.crNation] : none.includes(S.crNation) ? [] : have;
  const today0 = today(); const watch = rosterWatch(t, today0);
  const teams = have.map((n) => rosterOf(t, n));
  const isDue = (n, tm) => watch.includes(n) && checkStatus(tm, today0).due;
  const due = have.filter((n) => isDue(n, rosterOf(t, n))).length;
  const changed = teams.filter((x) => checkStatus(x, today0).changed.length);
  const card = (n) => {
    const tm = rosterOf(t, n); const key = rosterKey(t, n); const fk = sid(key);
    const st = checkStatus(tm, today0);
    // Players the staff know something about get a row; the others stand in one line, so what is known is easy to find.
    const pools = Object.fromEntries(tm.players.map((p) => [p.ign, t === 'Dota 2' ? dotaPool(n, p.ign, DATA) : null]));
    const flags = (p) => p.flags.filter((f) => !/^Added at the /.test(f));   // who joined stands in the line above the table
    const known = (p) => p.role || p.club || p.account || p.accountNote || p.note || flags(p).length || pools[p.ign]; const bare = tm.players.filter((p) => !known(p));
    return `<div class="obj"><header><div><h3>${esc(n)}</h3><span class="note" data-no-tr>${tm.coach ? `${L2('Coach', 'Pelatih')} ${esc(tm.coach)}. ` : ''}${fromWec(tm) ? L2(`WEC 2026 roster, checked ${esc(st.last.date)}.`, `Roster WEC 2026, dicek ${esc(st.last.date)}.`) : L2(`Checked ${esc(st.last.date)} by ${esc(st.last.by)}.`, `Dicek ${esc(st.last.date)} oleh ${esc(st.last.by)}.`)}</span></div><div class="chips">${isDue(n, tm) ? tag('c-Low', 'check due') : st.due ? '' : tag('c-Verified', 'checked')}${st.changed.length ? tag('c-Blocked', 'roster changed') : ''}</div></header>
      ${tm.note ? `<p class="note">${esc(tm.note)}</p>` : ''}
      ${st.changed.map((c) => `<p class="flag-check">${esc(c.date)} (${esc(c.by)}): ${[c.added.length ? `added ${c.added.map(esc).join(', ')}` : '', c.removed.length ? `removed ${c.removed.map(esc).join(', ')}` : '', c.coachTo ? `coach ${esc(c.coachFrom || '—')} → ${esc(c.coachTo)}` : ''].filter(Boolean).join('; ')}</p>`).join('')}
      ${bare.length < tm.players.length ? `<div class="tw"><table class="text"><thead><tr><th>Player</th><th>Role</th><th>Club</th><th>${esc(ACCOUNT_KIND[t] || 'Account')}</th>${t === 'Dota 2' ? '<th>Most played since 7.41 (club tournament games)</th>' : ''}</tr></thead><tbody>
      ${tm.players.filter(known).map((p) => { const pool = pools[p.ign];
        return `<tr><td><b data-no-tr>${esc(p.ign)}</b>${p.captain ? ' <span class="note">(C)</span>' : ''}${flags(p).map((f) => `<div class="note">⚠ ${esc(f)}</div>`).join('')}${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}</td><td>${esc(p.role || '—')}</td><td data-no-tr>${esc(p.club || '—')}</td>
        <td${p.account || p.accountNote ? '' : ' class="nil"'}>${p.account ? (t === 'Dota 2' && /^\d+$/.test(p.account) ? `<a href="https://www.opendota.com/players/${esc(p.account)}" target="_blank" rel="noopener">${esc(p.account)}</a>` : esc(p.account)) : '<span class="note">not found yet</span>'}${p.accountNote ? `<div class="note">${esc(p.accountNote)}</div>` : ''}</td>
        ${t === 'Dota 2' ? `<td${pool ? '' : ' class="nil"'}>${pool ? (pool.n ? `${pool.heroes.slice(0, 4).map((h) => `${esc(heroName(h.hero))} <span class="note">${h.games}g ${h.wins}w</span>`).join(', ')}<div class="note">${pool.n} games, ${Math.round((pool.w / pool.n) * 100)}% won</div>` : '<span class="note">no tournament game since 7.41</span>') : '<span class="note">no data</span>'}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>` : ''}
      ${bare.length ? `<p data-no-tr>${bare.map((p) => `<b>${esc(p.ign)}</b>${p.captain ? ' <span class="note">(C)</span>' : ''}`).join(', ')}. <span class="note">${esc(L2('Role, club and account not filled in yet.', 'Peran, klub, dan akun belum diisi.'))}</span></p>` : ''}
      <div class="acts"><details><summary class="btn small">Edit players</summary>${tm.players.map((p) => `<div class="form"><label class="field" for="rr-${fk}-${encodeURIComponent(p.ign)}-role">${esc(p.ign)} role<input type="text" id="rr-${fk}-${encodeURIComponent(p.ign)}-role" value="${esc(p.role)}" placeholder="${esc(ROLE_HINT[t] || '')}"></label><label class="field" for="rr-${fk}-${encodeURIComponent(p.ign)}-club">Club<input type="text" id="rr-${fk}-${encodeURIComponent(p.ign)}-club" value="${esc(p.club)}"></label><label class="field" for="rr-${fk}-${encodeURIComponent(p.ign)}-account">${esc(ACCOUNT_KIND[t] || 'Account')}<input type="text" id="rr-${fk}-${encodeURIComponent(p.ign)}-account" value="${esc(p.account)}"></label><label class="field" for="rr-${fk}-${encodeURIComponent(p.ign)}-note">Note<input type="text" id="rr-${fk}-${encodeURIComponent(p.ign)}-note" value="${esc(p.note)}"></label></div>`).join('')}
        <div class="toolbar"><button class="btn primary" type="button" data-roster-save="${esc(key)}">Save players</button><span class="msg" id="rrMsg-${fk}"></span></div></details>
      <details><summary class="btn small">Record a roster check</summary><p class="note">${ev.id === 'wec-2026' && tm.code ? `Open <a href="https://wec.iesf.org/editions/wec-2026/teams/${esc(tm.code)}" target="_blank" rel="noopener">the ${esc(n)} page on wec.iesf.org</a> and enter the ${esc(t)} names as listed today, one per line.` : `<span data-no-tr>${esc(L2(`Look up the roster ${nationLabel(n)} has announced for ${ev.name} and enter the ${t} names as published today, one per line.`, `Cari roster yang diumumkan ${nationLabel(n)} untuk ${ev.name}, lalu isi nama ${t} seperti yang terbit hari ini, satu per baris.`))}</span>`}</p>
        <label class="field" for="rc-${fk}-names">Names as published today<textarea id="rc-${fk}-names" rows="5">${esc(tm.players.map((p) => p.ign).join('\n'))}</textarea></label>
        <div class="toolbar"><button class="btn primary" type="button" data-roster-check="${esc(key)}">Save check</button><span class="msg" id="rcMsg-${fk}"></span></div></details></div></div>`;
  };
  const add = !none.length ? '' : `<div class="panel" id="crAdd"><h2>Add a roster</h2>
    <p class="note" data-no-tr>${esc(L2(`No roster yet: ${none.map(nationLabel).join(', ')}.`, `Belum ada roster: ${none.map(nationLabel).join(', ')}.`))}</p>
    <div class="form"><label class="field" for="nrN">Nation<select id="nrN">${none.map((n) => `<option value="${esc(n)}" ${n === S.crNation ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label class="field" for="nrC">Coach (optional)<input type="text" id="nrC" maxlength="60"></label>
      <label class="field wide" for="nrS">Where it is published<input type="text" id="nrS" maxlength="200" placeholder="Link or publisher"></label></div>
    <label class="field" for="nrP">Players, one per line (put * before the captain)<textarea id="nrP" rows="5"></textarea></label>
    <div class="toolbar"><button class="btn primary" type="button" data-roster-new="${esc(t)}">Save roster</button><span class="msg" id="nrMsg" role="status"></span></div></div>`;
  return `${compHead('Rosters &amp; players', 'Rival players per nation, with role, club and game account added by the staff. Changes are flagged here and on the nation profile.', evSwitch(evs, ev?.id))}
  <div class="panel"><div class="form"><label class="field" for="crT">Title${titleOpts('crT', t, WEC_TITLES.map((x) => x.id))}</label><label class="field" for="crN">Nation<select id="crN"><option value="All">All</option>${field.map((n) => `<option value="${esc(n)}" ${n === S.crNation ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    <p class="note" data-no-tr>${ev ? esc(evFrom(ev)) : ''} ${esc(L2(`The hub asks for a weekly check from ${WATCH_DAYS} days before an event.`, `Hub meminta pemeriksaan mingguan mulai ${WATCH_DAYS} hari sebelum event.`))}</p>
    <details class="howto"><summary>Where the WEC 2026 rosters come from</summary><p class="note">Source: ${esc(DATA.rivalRosters.source)}, read ${esc((DATA.rivalRosters.reads || [DATA.rivalRosters.read]).join(', '))} (${esc(DATA.rivalRosters.method)}) Names marked ⚠ need checking on the site.${t === 'Dota 2' ? ` Dota accounts and pools: ${esc(DATA.rivalPools._source)}` : ''}</p></details>
    <div class="stats"><div class="stat"><span class="k">Nations with a roster</span><span class="v">${teams.length}/${field.length}</span></div>${watch.length ? `<div class="stat"><span class="k">Checks due (${CHECK_EVERY_DAYS}+ days)</span><span class="v">${due}</span></div>` : ''}<div class="stat"><span class="k">Rosters changed</span><span class="v">${changed.length}</span></div>${t === 'Dota 2' ? `<div class="stat"><span class="k">Players with an account</span><span class="v">${teams.reduce((a, x) => a + x.players.filter((p) => p.account).length, 0)}/${teams.reduce((a, x) => a + x.players.length, 0)}</span></div>` : ''}</div></div>
  ${nations.length ? `<div class="panel">${nations.map(card).join('')}</div>` : ''}${add}`;
};

const DRAFT_PLAN_TITLES = ['MLBB', 'MLBB Women'];
const draftPlanOf = (title, nation) => (DRAFT_PLAN_TITLES.includes(title) ? draftPlan({ nation, pro: (S.dr_pro || []).filter((g) => g.title === title), games: latestGames((S.games || []).filter((g) => g.title === title)) }) : null);
const L2 = (en, id) => (S.lang === 'id' ? id : en);
function depthHtml(a, dp) {
  const D = dataDepth(a, dp ? dp.rival.games : null); const c = D.counts;
  const parts = [L2(`${c.notes} staff note(s)`, `${c.notes} catatan staf`), L2(`${c.results} public result(s)`, `${c.results} hasil publik`), ...(c.drafts != null ? [L2(`${c.drafts} rival draft(s)`, `${c.drafts} draft lawan`)] : []), L2(`${c.vods} reviewed VOD(s)`, `${c.vods} VOD ditinjau`), L2(`${c.scrims} stand-in scrim(s)`, `${c.scrims} scrim lawan serupa`)];
  return `<p class="note">${D.thin ? `${tag('c-Low', 'Little public data')} ` : ''}<span data-no-tr>${esc(L2('Behind this page', 'Dasar halaman ini'))}: ${parts.map(esc).join(' · ')}.</span>${D.thin ? ' Read every line with its count; our own scrims and live scouting at the event will add more.' : ''}</p>`;
}
function draftPlanHtml(dp) {
  if (!dp) return '';
  const r = dp.rival;
  return `<div class="h3">Draft plan</div>
    <p class="note" data-no-tr>${esc(r.games ? L2(`From ${r.games} game(s) of ${dp.nation} on record${r.from ? ` (${r.from} to ${r.to})` : ''} and ${dp.ours.drafted} of our scrim games with a draft.`, `Dari ${r.games} game ${dp.nation} yang tercatat${r.from ? ` (${r.from} s/d ${r.to})` : ''} dan ${dp.ours.drafted} game scrim kita yang ada draft-nya.`)
      : L2(`No drafts of ${dp.nation} on record yet, so this shows our side only (${dp.ours.drafted} scrim game(s) with a draft). Their games can be added in Draft Room, Public games.`, `Belum ada draft ${dp.nation} yang tercatat, jadi ini hanya sisi kita (${dp.ours.drafted} game scrim yang ada draft-nya). Game mereka bisa ditambahkan di Draft Room, Game publik.`))}</p>
    ${dp.lines.length ? `<ul class="plain">${dp.lines.map((l) => { const t = lineText(l, S.lang); return `<li data-no-tr><b>${esc(t.text)}</b> <span class="note">— ${esc(t.evidence)}</span>${l.low ? ` ${tag('c-Low', LOW_SAMPLE[S.lang] || LOW_SAMPLE.en)}` : ''}</li>`; }).join('')}</ul>` : '<p class="empty">Not enough games yet for a draft line (a hero needs to come up at least twice).</p>'}`;
}
function oppCardHtml(a, plan, ours, dp = null) {
  const filled = (p) => p.role || p.club || p.pool?.n; const full = a.roster.filter(filled); const bare = a.roster.filter((p) => !filled(p));
  return `<article class="oppcard"><header><div><span class="note">${esc(a.title)} · opponent card · internal</span><h2>Indonesia vs ${esc(a.nation)}</h2>${depthHtml(a, dp)}</div>${plan ? tag(plan.status === 'approved' ? 'c-Verified' : 'c-Low', plan.status === 'approved' ? `approved · ${plan.approvedBy}` : `draft · ${plan.by}`) : tag('c-Low', 'no plan yet')}</header>
    ${plan ? `<div class="h3">Three things to know</div><ol>${plan.keys.map((k) => `<li>${esc(k)}</li>`).join('')}</ol>
      ${plan.theirPlan ? `<div class="h3">What they are likely to do</div><p>${esc(plan.theirPlan)}</p>` : ''}
      <div class="h3">Our answer</div><p><b>${esc(plan.ourAnswer)}</b></p>
      ${Object.keys(plan.focus).length ? `<div class="h3">One focus per player</div><ul class="plain">${Object.entries(plan.focus).map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul>` : ''}` : `<p class="empty">The title coach writes three key points and our answer (form on this page).</p>`}
    ${a.habits ? `<div data-no-tr><div class="h3">${L2(`What they do, from ${a.habits.n} matches`, `Kebiasaan mereka, dari ${a.habits.n} match`)}</div><ul class="plain">${a.habits.lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="noprint"><button type="button" class="linkbtn" data-md-pick="${esc(`${a.title}|${a.nation}`)}" data-md-open="1">${L2('Open the comparison with us', 'Buka perbandingannya dengan kita')}</button></p></div>` : ''}
    <div class="h3">Their roster${a.coach ? ` · coach ${esc(a.coach)}` : ''}</div>
    ${a.roster.length ? '' : `<p class="note" data-no-tr>${L2('None yet. Add it under <a href="#comp-rosters">Rosters & players</a>.', 'Belum ada. Tambahkan di <a href="#comp-rosters">Roster & pemain</a>.')}</p>`}${full.length ? `<div class="tw"><table><thead><tr><th>Player</th><th>Role / club</th>${a.title === 'Dota 2' ? '<th>Most played (club games since 7.41)</th>' : ''}</tr></thead><tbody>${full.map((p) => `<tr><td><b data-no-tr>${esc(p.ign)}</b>${p.captain ? ' (C)' : ''}${p.flags.length ? ' <span class="note">⚠</span>' : ''}</td><td>${esc([p.role, p.club].filter(Boolean).join(' · ') || '—')}${p.pool?.lane ? `<div class="note">${esc(p.pool.lane)}</div>` : ''}</td>${a.title === 'Dota 2' ? `<td>${p.pool?.n ? `${p.pool.top.map((h) => `${esc(h.name)} <span class="note">${h.games}</span>`).join(', ')}<div class="note">${p.pool.n} games${p.pool.probable ? ' · account probable' : ''}</div>` : '<span class="note">no data</span>'}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : ''}${bare.length ? `<p data-no-tr>${bare.map((p) => `<b>${esc(p.ign)}</b>${p.captain ? ' (C)' : ''}${p.flags.length ? ' <span class="note">⚠</span>' : ''}`).join(', ')}${full.length ? ` <span class="note">${L2('no data yet', 'belum ada data')}</span>` : ''}</p>` : ''}${a.fromWec ? `<p class="note" data-no-tr>${L2(`WEC 2026 roster, checked ${esc(a.checked)}.`, `Roster WEC 2026, dicek ${esc(a.checked)}.`)}</p>` : ''}
    ${(() => { const bk = FEAT.draftRoom && ['MLBB', 'MLBB Women'].includes(a.title) ? drRec().bookFor(a.title, a.nation) : null; return bk ? `<div class="h3">Draft book (Draft Room, v${bk.version}, ${bk.status === 'approved' ? `approved by ${esc(bk.approvedBy)}` : 'draft, not approved'})</div><ul class="plain"><li>Bans: ${esc(bk.bans.join(', ') || '—')}</li><li>Protect: ${esc(bk.protect.join(', ') || '—')}</li><li>Flex: ${esc(bk.flex.join(', ') || '—')}</li>${bk.blue ? `<li>Blue: ${esc(bk.blue)}</li>` : ''}${bk.red ? `<li>Red: ${esc(bk.red)}</li>` : ''}</ul>` : ''; })()}
    ${draftPlanHtml(dp)}
    ${a.contested.length ? `<div class="h3">Heroes both sides play (club data)</div><p class="note">A first-phase decision: ban it, or take it first. Not a verdict on who plays it better.</p>${bothPlay(a.contested)}` : ''}
    ${a.banCandidates.length ? `<div class="h3">Most-played heroes — ban candidates</div><ul class="plain">${a.banCandidates.map((b) => `<li><b data-no-tr>${esc(b.hero)}</b> — ${esc(b.player)}, ${b.games} of ${b.of} games${b.probable ? ' <span class="note">(account probable)</span>' : ''}</li>`).join('')}</ul><p class="note">Presence in club games, not proof they will draft it for the national team.</p>` : ''}
    <div class="h3">What we know · staff tier: ${esc(a.tier)}</div>${a.tierWhy ? `<p class="note">${esc(a.tierBy)}: ${esc(a.tierWhy)}</p>` : ''}
    ${a.observed.length || a.hypotheses.length || a.vods.length ? `<ul class="plain">${a.observed.map((n) => `<li>${tag('k-observed', 'observed')} <span data-no-tr>${esc(publicResult(n.note, S.lang))} <span class="note">— ${esc(publicSource(n.source, S.lang))}, ${esc(n.date)}</span></span>${n.stale ? ` ${tag('c-Low', `${n.ageDays} days old · re-check`)}` : ''}</li>`).join('')}${a.hypotheses.map((n) => `<li>${tag('k-hypothesis', 'unconfirmed')} <span data-no-tr>${esc(publicResult(n.note, S.lang))} <span class="note">— ${esc(publicSource(n.source, S.lang))}</span></span></li>`).join('')}${a.vods.map((v) => `<li>${tag('k-observed', 'VOD')} <a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.event)}</a>: ${esc(v.takeaway)}</li>`).join('')}</ul>` : '<p class="note">No notes or reviewed VODs yet.</p>'}
    ${a.results.length ? `<div class="h3">Recent results</div>${a.results.map(formLine).join('')}` : ''}
    ${a.standIns.length || a.scrimsDone ? `<p class="note">Practised against their style: ${a.scrimsDone} stand-in scrim(s)${a.standIns.length ? ` with ${a.standIns.map(esc).join(', ')}` : ''}.</p>` : ''}
    ${capUi().standInLine(a.title, a.nation)}
    ${a.gaps.length ? `<div class="noprint">${banner('warn', `<div><b>Gaps before this card is match-ready:</b> ${a.gaps.map(esc).join(' ')}</div>`)}</div>` : ''}
    <p class="note">Our players: ${ours.length ? ours.map(esc).join(', ') : 'roster not entered'}.</p></article>`;
}
// The title whose next event with a list of opponents is the closest; a title somebody picked stays.
function soonTitle() {
  const all = WEC_TITLES.map((x) => x.id).filter(titleVisible);
  return all.map((t) => ({ t, f: nextField(t, today()) })).filter((x) => x.f).sort((a, b) => a.f.start.localeCompare(b.f.start))[0]?.t || all[0] || WEC_TITLES[0].id;
}
const ocT = () => S.ocTitle || soonTitle();
// The opponent the card page shows: the one picked last, else the first of the next event.
const ocNow = (t = ocT()) => { const FL = fieldOf(t, S.rivals); return FL.all.includes(S.ocNation) ? S.ocNation : FL.list[0] || FL.all[0]; };
V['comp-card'] = () => {
  if (S.mode === 'demo') return `<div class="panel">${DEMO_BANNER}<p class="empty">Operational records only.</p></div>`;
  const t = ocT(); const FL = fieldOf(t, S.rivals); const n = ocNow(t); const evs = fieldsOf(t);
  // An opponent the staff took off their own list again has no profile: its notes only.
  const per = nationProfile(n, compData()).per.find((x) => x.title === t) || { title: t, tier: 'not assessed', notes: S.rivals.filter((x) => isNote(x) && x.title === t && x.nation === n), vods: [], standIns: [], scrimsDone: 0, wecMatches: [] };
  const a = autoCard({ rivals: S.rivals, title: t, nation: n, per, team: rosterOf(t, n), data: DATA, heroes: S.heroes, ours: t === 'Dota 2' ? dotaTeam().pools : [], asOf: today() });
  a.habits = mdFacts(t, n);
  const plan = S.oppCards[rosterKey(t, n)] || null; const ours = S.roster[t] || []; const dp = draftPlanOf(t, n);
  return `<div class="noprint">${compHead('Opponent card', 'One page per opponent for the opponent brief two hours before a match. The hub fills in what the staff already hold; the title coach writes three key points and our answer, and the focus owner approves it.')}
    <div class="panel"><div class="form">${restricted() && HUB_USER.titles.length === 1 ? '' : `<label class="field" for="ocT">Title${titleOpts('ocT', t, WEC_TITLES.map((x) => x.id).filter(titleVisible))}</label>`}<label class="field" for="ocN">Opponent<select id="ocN">${nationOpts(t, n)}</select></label></div>
      <div class="toolbar"><button class="btn" type="button" id="ocPrint">Print</button><button class="btn" type="button" id="ocDl">Download .md</button><span class="msg" id="ocMsg"></span></div>
      ${S.mode === 'demo' ? '' : `<details><summary class="note">Edit the opponent list (${FL.all.length})</summary>
        <p class="note" data-no-tr>${esc(evs.map((e) => `${e.name}: ${e.nations.length}`).join(', '))}. ${esc(L2('Hide a team you will not meet, or add one worth studying (a scrim partner, a club). Changes are dated and can be undone.', 'Sembunyikan tim yang tidak akan dihadapi, atau tambahkan yang layak dipelajari (lawan latih, klub). Setiap perubahan bertanggal dan bisa dibatalkan.'))}</p>
        <div class="toolbar"><button class="btn small" type="button" data-fe="${esc(JSON.stringify({ t, n, a: 'hide' }))}">Hide ${esc(n)}</button></div>
        <div class="form"><label class="field" for="feAdd">Add an opponent<input type="text" id="feAdd" maxlength="60" placeholder="Team or nation name"></label></div>
        <div class="toolbar"><button class="btn small" type="button" data-fe-add="${esc(t)}">Add</button><span class="msg" id="feMsg" role="status"></span></div>
        ${FL.hidden.length ? `<p class="note">Hidden: ${FL.hidden.map((x) => `<button class="linkbtn small" type="button" data-fe="${esc(JSON.stringify({ t, n: x, a: 'show' }))}">${esc(x)} (show again)</button>`).join(' ')}</p>` : ''}
        ${FL.added.length ? `<p class="note">Added by the staff: ${FL.added.map((x) => `${esc(x)} <button class="linkbtn small" type="button" data-fe="${esc(JSON.stringify({ t, n: x, a: 'hide' }))}">remove</button>`).join(' · ')}</p>` : ''}</details>`}</div></div>
  <div class="cols"><div class="panel">${oppCardHtml(a, plan, ours, dp)}</div>
  <div class="panel noprint"><h2>${plan ? 'Edit the plan' : 'Write the plan'}</h2>
    ${[0, 1, 2].map((i) => `<label class="field" for="ocK${i}">Key point ${i + 1}${i ? ' (optional)' : ''}<input type="text" id="ocK${i}" value="${esc(plan?.keys[i] || '')}"></label>`).join('')}
    <label class="field" for="ocTh">What they are likely to do<input type="text" id="ocTh" value="${esc(plan?.theirPlan || '')}" placeholder="${t === 'Dota 2' || t.startsWith('MLBB') ? 'early bans, comfort picks, side' : t === 'PUBG Mobile' ? 'drops per map, rotation style' : t.startsWith('CS2') ? 'map picks and bans, default setups' : 'formation, tempo'}"></label>
    <label class="field" for="ocA">Our answer (required)<input type="text" id="ocA" value="${esc(plan?.ourAnswer || '')}"></label>
    ${ours.length ? `<fieldset class="objpick"><legend class="note">One focus per player (optional)</legend>${ours.map((p, i) => `<label class="field" for="ocF${i}">${esc(p)}<input type="text" id="ocF${i}" data-player="${esc(p)}" value="${esc(plan?.focus[p] || '')}"></label>`).join('')}</fieldset>` : ''}
    <label class="field" for="ocBy">Written by<input type="text" id="ocBy" value="${esc(HUB_USER ? HUB_USER.name : meName())}"${HUB_USER ? ' readonly' : ''}></label>
    <div class="toolbar"><button class="btn primary" type="button" id="ocSave">Save draft</button><span class="msg" id="ocSaveMsg"></span></div>
    ${plan && plan.status !== 'approved' ? (HUB_USER
      ? (CAN_APPROVE ? `<div class="toolbar"><button class="btn" type="button" id="ocApprove">Approve card as ${esc(HUB_USER.name)}</button><span class="msg" id="ocApMsg"></span></div><p class="note">Approval: the Head Coach or an assistant coach, not the writer of this version.</p>` : '<p class="note">Waiting for approval by the Head Coach or an assistant coach.</p>')
      : `<div class="form"><label class="field" for="ocAp">Approve as (${esc(owner(t).name)} or the title coach)<input type="text" id="ocAp" value="${esc(meName())}"></label></div><div class="toolbar"><button class="btn" type="button" id="ocApprove">Approve card</button><span class="msg" id="ocApMsg"></span></div>`) : ''}
    <p class="note">Editing an approved card returns it to draft.</p>
    ${plan ? `<div class="h3">Send to players</div><p class="note">Only the lines you tick are copied.${plan.status === 'approved' ? '' : ' The card is not approved yet: the message says DRAFT.'}</p>
      <fieldset class="objpick">${plan.keys.map((k, i) => `<label class="check"><input type="checkbox" data-oc-wa="key${i}" checked> <span data-no-tr>${esc(k)}</span></label>`).join('')}
      ${plan.theirPlan ? '<label class="check"><input type="checkbox" data-oc-wa="their" checked> What they are likely to do</label>' : ''}
      <label class="check"><input type="checkbox" data-oc-wa="answer" checked> Our answer</label>
      ${Object.keys(plan.focus).length ? '<label class="check"><input type="checkbox" data-oc-wa="focus" checked> One focus per player</label>' : ''}
      ${dp && dp.lines.length ? '<label class="check"><input type="checkbox" data-oc-wa="draft"> Draft plan</label>' : ''}</fieldset>
      <div class="toolbar"><button class="btn" type="button" id="ocWa">Copy for WhatsApp</button><span class="msg" id="ocWaMsg"></span></div>` : ''}</div></div>`;
};

// ---------- render & events ----------
// Pressed buttons whose work still runs, the latest last. A page drawn meanwhile clears at most the form of the button
// that draws it; one drawn by the shared database (LIVE) or by a list or filter (CHANGING) clears none. While several run,
// nobody can tell whose page this is: all text stays, and each clears its own form when it has ended well.
const RUNNING = []; let LIVE = false; let WRITES = 0; let CHANGING = false; let DREW = null; let DROP = null; let LAST_VIEW = null;
const byDatabase = (f) => f && ((...a) => { const was = LIVE; LIVE = true; try { return f(...a); } finally { LIVE = was; } });
const watched = (o) => new Proxy(o, { get(x, k) {
  const v = x[k]; if (typeof v !== 'function') return v;
  if (k === 'onSnapshot') return (next, fail) => x.onSnapshot(byDatabase(next), byDatabase(fail));
  if (['collection', 'doc', 'where', 'orderBy', 'limit'].includes(k)) return (...a) => watched(v.apply(x, a));
  if (['set', 'add', 'update', 'delete', 'approve'].includes(k)) WRITES++;
  return v.bind(x);
} });
let PRESSED = null;   // the button being handled: a button that waits is switched off, and then the keyboard is nowhere
// V1.65: the folds a person opened stay open through a redraw. By place while the page has as many as before, else by
// their first words ("22 Dec", "Videos"): saving a correction or a video no longer closes the day it stands in. Folds the
// page itself opened (the map being typed) are left to the page.
const DRAWN_OPEN = new WeakSet();
function foldsOf(m) {
  const seen = {}; return [...m.querySelectorAll('details')].map((d) => {
    const t = ([...(d.querySelector(':scope>summary')?.childNodes || [])].find((n) => n.textContent.trim())?.textContent || '').replace(/\s+/g, ' ').trim(); const k = /^\W*(\d{1,2} \p{L}{3}|[^\d(·]+)/u.exec(t)?.[1].trim() || t;
    seen[k] = (seen[k] || 0) + 1; return { d, k: `${k}#${seen[k]}`, open: d.open, mine: d.open && !DRAWN_OPEN.has(d), kept: d.open !== DRAWN_OPEN.has(d) || (d.open && (d.contains(document.activeElement) || [...d.querySelectorAll('input[id],select[id],textarea[id]')].some((el) => el.type !== 'hidden' && el.type !== 'file' && touched(el)))) };
  });
}
function restoreFolds(m, before, exact) {
  const now = foldsOf(m); const mine = new Set(before.filter((x) => x.mine).map((x) => x.k)); const same = now.length === before.length;
  now.forEach((x, i) => { if (x.open) DRAWN_OPEN.add(x.d); if (same && exact) { if (before[i].kept) x.d.open = before[i].open; } else if (same ? before[i].mine : mine.has(x.k)) x.d.open = true; });
}
function captureForms(mine) {
  const m = $('#main'); if (!m) return null;
  const vals = {};
  const edit = m.querySelector('#daily-edit');
  const dirty = edit && [...edit.elements].some((el) => el.tagName === 'SELECT'
    ? [...el.options].some((o) => o.selected !== o.defaultSelected)
    : el.tagName === 'INPUT' && el.value !== el.defaultValue);
  for (const el of m.querySelectorAll('input,select,textarea')) {
    const k = keyOf(el); if (!k || el.type === 'file' || (el.form === edit && edit && !dirty) || DROP?.test(k)) continue;
    // V1.65: only what a person changed is carried over; an untouched field takes its new value, so a page that stood open
    // never puts back what a colleague has changed. A list outside the forms two people share keeps its choice: one that
    // jumped to another player by itself would save there. (A report's lists are kept in its draft.)
    if (el.type === 'hidden') { if (mine || /^sc[A-Z]/.test(k)) continue; }
    else if (!touched(el) && (el.tagName !== 'SELECT' || mine || (!/^rp-/.test(k) && /^(rv-|ws-|sn[A-Z]|we[A-Z]-|wr[RS]-|gf[A-Z]|rr-|pl(DStatus|Status)|cp(Level|Ph-)|dr[A-Z])/.test(k)))) continue;
    if (mine && own(mine, el)) continue;
    vals[k] = { ...(el.type === 'checkbox' || el.type === 'radio' ? { c: el.checked } : { v: el.value }), ...(mine ? { d: drawnAs(el), at: place(el) } : {}) };
    if (/^(rc(-|Names)|wR$)/.test(k)) vals[k].base = el.dataset.base ?? el.defaultValue;   // the list this person started from
  }
  if (mine) return { vals, focus: null };
  const a = document.activeElement;
  const focus = a && a.id && m.contains(a) ? { id: a.id, s: typeof a.selectionStart === 'number' ? a.selectionStart : null, e: typeof a.selectionEnd === 'number' ? a.selectionEnd : null } : null;
  return { vals, focus };
}
const another = (ids) => { DROP = ids; try { render(); } finally { DROP = null; } };
function restoreForms(st) {
  const m = $('#main');
  // After the check screen took in new data (second screenshot, draft), its boxes come from the state, not the old page.
  const fresh = S.capFresh; S.capFresh = false;
  const here = new Map([...m.querySelectorAll('input,select,textarea')].map((el) => [keyOf(el), el]));
  for (const [id, x] of Object.entries(st.vals)) {
    if (fresh && /^c[gdb]-/.test(id)) continue;   // cb-: Scrim Log bans (V1.38)
    const el = here.get(id); if (!el || ('at' in x && !sameField(el, x))) continue;
    if (x.base != null) el.dataset.base = x.base;
    if ('c' in x) el.checked = x.c;
    else if (el.value !== x.v && !(el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === x.v))) el.value = x.v;
  }
  for (const b of m.querySelectorAll('[data-rp-prog]')) { const h = document.getElementById(`rp-${b.dataset.rpProg}-progress`); if (h) b.setAttribute('aria-pressed', String(h.value === b.dataset.v)); }
  ldUi().sync(m); kmUi().sync(m); capUi().sync?.(m);
  if (st.focus) { const el = document.getElementById(st.focus.id); if (el) { el.focus({ preventScroll: true }); try { if (st.focus.s != null) el.setSelectionRange(st.focus.s, st.focus.e); } catch { /* not a text field */ } } }
}
// V1.59 daily login: the first render of each (Jakarta) day records that this person opened the hub, then loads the
// days for the streaks (own days; the Head Coach team reads everyone's). S.checkins: undefined while loading, null
// when the database does not record logins yet (the streaks then count reports only).
function checkinTick() {
  const t0 = localDay(); const api = PLATFORM?.checkins;
  if (!HUB_USER || !api) return;
  // V1.60 the days are read again every 10 minutes, so the Head Coach team sees logins made later in the day.
  // (A failed login record is tried again after a minute, not on every page.)
  if (Date.now() - (S.checkAt || 0) < (S.checkDay === t0 ? 600000 : 60000)) return;
  const first = S.checkDay !== t0; S.checkDay = t0; S.checkAt = Date.now();
  (async () => {
    if (first) { try { await api.mark(t0); } catch { S.checkDay = null; /* tried again on the next page */ } }
    const before = JSON.stringify(S.checkins);
    try { S.checkins = await api.list(shiftDay(t0, -120)); } catch { S.checkins = S.checkins || null; }
    if (JSON.stringify(S.checkins) !== before) render();
  })();
}
function render() {
  checkinTick();
  const view = viewOf(); const route = location.hash;
  const sameRoute = route === LAST_VIEW;
  const quiet = LIVE || CHANGING; const by = quiet ? null : RUNNING.find((x) => x.now) || (RUNNING.length === 1 ? RUNNING[0] : null); const all = !by || by.keep; if (quiet) for (const x of RUNNING) x.live = true;
  if (by) by.drew = true; else if (!quiet && RUNNING.length) { DREW = true; setTimeout(() => { DREW = null; }, 0); }
  const wrong = all ? [] : [...MSGS].filter(([id, x]) => { const el = document.getElementById(id); return /\berr\b/.test(x.cls) && el && place(el) !== by.at; });   // what another form was told stays
  const kept = sameRoute && (all || by.own) ? captureForms(all ? null : by.own) : null; const folds = sameRoute && $('#main') ? foldsOf($('#main')) : []; const mark = sameRoute ? focusMark(document) || PRESSED : null;
  renderNav(view); LAST = { recs: {} };
  document.documentElement.classList.toggle('demo', S.mode === 'demo'); document.documentElement.dataset.view = view;
  const head = S.mode === 'demo' ? null : viewTitle(view);
  try { $('#main').innerHTML = (head && titleVisible(head) ? sqUi().teamHead(head, localToday()) : '') + V[view](); } catch (e) { $('#main').innerHTML = `<div class="panel">${banner('block', `<div>Something failed while building this view: ${esc(e.message)}</div>`)}</div>`; console.error(e); }
  const failed = S.mode === 'live' ? Object.keys(S.loadErr || {}) : [];
  // Without internet some records are missing on purpose (health, support reports, screenshots): that is no failure.
  if (failed.length) $('#main').insertAdjacentHTML('afterbegin', S.net?.offline ? `<div class="panel" data-load-error>${banner('info', `<div><b>Not kept on this device:</b> ${esc(failed.join(', '))}. They come back with the connection.</div>`)}</div>`
    : `<div class="panel" data-load-error>${banner('block', `<div><b>Some records could not be loaded:</b> ${esc(failed.join(', '))}. This page may be incomplete. Check the connection, then reload.</div>`)}</div>`);
  // Notices about the reader's own access come before the translation, so they are translated too.
  // Leadership reads: My day keeps its facts and drops the buttons that lead to forms they cannot save.
  if (LEADERSHIP_ONLY && view === 'today') for (const el of document.querySelectorAll('#main .panel .btn')) if (el.id !== 'dayCopy') el.remove();
  if (LEADERSHIP_ONLY && view !== 'overview' && view !== 'brief') $('#main').insertAdjacentHTML('afterbegin', `<p class="note" data-readonly>Read-only view for leadership: forms here are for the coaching staff and will not save. <a href="#overview">Back to the Main dashboard</a></p>`);
  if (HUB_USER && !HUB_USER.seesAllTitles) {
    const vt = viewTitle(view);
    if (vt && !HUB_USER.titles.includes(vt)) $('#main').insertAdjacentHTML('afterbegin', `<div class="panel">${banner('synth', `<div><b>You are not assigned to ${esc(vt)}.</b> Its records are hidden and you cannot save here. Ask the admin if you need access.</div>`)}</div>`);
  }
  document.documentElement.lang = S.lang;
  if (S.lang === 'id') {
    if (/^(dota|pubgm|staff-cycle|t-(dota|pubgm)|today|overview)/.test(view)) ADVICE_ID.now();
    translateDom(document.querySelector('header.top'), 'id'); translateDom($('#main'), 'id');
    if (ORIGINAL_LANG_VIEWS.test(view)) { const at = $('#main .lead')?.parentElement.querySelector(':scope>p:last-of-type'); const note = '<p class="note lang-note">Catatan staf dan sumber data tampil dalam bahasa aslinya.</p>'; if (at) at.insertAdjacentHTML('afterend', note); else $('#main').insertAdjacentHTML('afterbegin', note); }
  }
  if (S.lang !== 'id') pluralDom($('#main'));
  // V1.63: every day on screen reads "23 Nov" (last, so the translations above still match the original text).
  dateDom($('#main'), S.lang, localDay());
  labelCells($('#main'));
  const pageTitle = outline($('#main')); document.title = tabTitle(document); sideways($('#main'));
  if (!sameRoute) centreTab();
  restoreFolds($('#main'), folds, all && !!kept);
  if (kept) restoreForms(kept); if (!(all && kept)) { MSGS.clear(); if (sameRoute) for (const [id, x] of wrong) MSGS.set(id, x); } restoreMsgs();
  if (sameRoute) focusBack(document, mark); else { if (LAST_VIEW !== null) arrive(window, pageTitle); visited(window); }
  if (!sameRoute) S.focusSessionHeading = view === 'daily-sessions' || viewParams().has('record');
  const heading = S.focusSessionHeading && $('#main [data-session-heading]');
  if (heading) {
    heading.focus({ preventScroll: true });
    document.scrollingElement?.scrollTo?.(0, 0);
    S.focusSessionHeading = false;
  }
  LAST_VIEW = route; nUi().line();
  if (document.getElementById('drClock')) drUi()?.startTicker();
  attachDonny();
  if (WR) WR.attach();
  if (CAP) CAP.attachLocalScanner();
}
// On phones a table of sentences (table.text) becomes one block per row, so each cell carries its column name, and an
// empty cell is left out. Done after the translation: the names are then in the reader's language.
function labelCells(root) {
  for (const t of root.querySelectorAll('table.text')) {
    const names = [...t.tHead.rows[0].cells].map((c) => c.textContent.trim());
    for (const tr of t.tBodies[0].rows) [...tr.cells].forEach((c, i) => {
      if (!i) return;
      c.dataset.l = names[i] || ''; if (/^[—-]?$/.test(c.textContent.trim()) && !c.querySelector('input,select,textarea,button,img,svg')) c.classList.add('nil');
      const v = document.createElement('div'); v.append(...c.childNodes); c.append(v);
    });
  }
}
// The tab bar scrolls sideways on narrow screens: bring the page you opened into sight.
function centreTab() {
  const bar = $('#tabs'); const on = bar?.querySelector('[aria-current="page"]'); if (!on) return;
  bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
}
// Views that show engine findings or data notes, which stay in English.
const ORIGINAL_LANG_VIEWS = /^(comp-nation|comp-card|comp-rosters|staff-sources|staff-rules)/;   // researched notes and sources: English as found
// A message in the reader's language, with its dates written like everywhere else (V1.64).
const msgText = (id, text) => niceDates(id === 'dailyMsg' ? dailyText(text, S.lang) : S.lang === 'id' ? (trId(text) ?? text) : plural(text), S.lang, localDay());
const setMsg = (id, text, cls = '') => { const el = document.getElementById(id); if (cls === 'err') { const own = RUNNING.filter((x) => el && x.at === place(el)); for (const x of own.length ? own : RUNNING) x.failed = true; } if (el) { el.textContent = (cls === 'ok' && nUi().saved()) || msgText(id, text); el.className = `msg ${cls}`; MSGS.set(id, { text: el.textContent, cls: el.className, at: Date.now() }); } };
// V1.64: a save comes back as new data a moment later and redraws the page. What was just said ("Saved.", or what is
// wrong with the form) stays readable then: eight seconds, a mistake one minute. A click or another page clears it.
const MSGS = new Map();
function restoreMsgs() {
  for (const [id, m] of MSGS) {
    const el = document.getElementById(id);
    if (Date.now() - m.at > (/\berr\b/.test(m.cls) ? 60000 : 8000)) MSGS.delete(id);
    else if (el && !el.textContent) { if (m.html) el.innerHTML = m.html; else el.textContent = m.text; el.className = m.cls; }
  }
}
const val = (id) => document.getElementById(id)?.value ?? '';
async function doImport(text, label) {
  const r = importMatch(text, { ourAccounts: accounts(), known: Object.keys(S.matches).map(Number) });
  S.importReport = r;
  if (r.ok) {
    const rec = { m: r.match, origin: 'operational', retrieved: today(), source: label };
    S.matches[r.match.id] = rec; S.selMatch = r.match.id;
    if (S.db) { try { await S.db.collection('dota_matches').doc(String(r.match.id)).set({ ...rec, at: new Date().toISOString() }); } catch (e) { r.warnings.push(`Saved in this tab only: the shared store refused the write (${e.code || e.message}).`); } }
  }
  render(); if (!r.ok && !label.includes('file') && document.getElementById('mPaste')) document.getElementById('mPaste').value = text;   // refused: the text stays, to correct or to try again
}
async function cycleAct(act, id) {
  const o = S.cycle.find((x) => x.id === id); if (!o) return;
  try {
    let n;
    if (act === 'review') n = review(o, { decision: val(`rv-d-${id}`), reviewer: val(`rv-n-${id}`), reason: val(`rv-r-${id}`), drill: val(`rv-dr-${id}`), success: val(`rv-s-${id}`) });
    if (act === 'session') n = logSession(o, { owner: val(`ss-o-${id}`), date: val(`ss-d-${id}`), execution: val(`ss-e-${id}`), result: val(`ss-r-${id}`), measure: val(`ss-m-${id}`), context: { opponent: val(`ss-op-${id}`), patch: val(`ss-p-${id}`) }, notes: val(`ss-n-${id}`) });
    if (act === 'decide') n = decide(o, { decision: val(`dc-d-${id}`), by: val(`dc-b-${id}`), reason: val(`dc-r-${id}`) });
    await saveObj(n); render();
  } catch (e) { setMsg(`msg-${id}`, e.message, 'err'); }
}
async function onClick(e) {
  const t = e.target.closest('button, [data-go], [data-sup-pain]'); if (!t) return;
  if (t.id === 'skipBtn') { toTitle($('#main [role="heading"][aria-level="1"], #main h2[aria-level="1"], #main h1')); return; }
  if (t.dataset.go) { location.hash = t.dataset.go; return; }
  if ('reload' in t.dataset) { location.reload(); return; }
  if (t.dataset.net) { await nUi().onClick(t); return; }
  // V1.13 capture / patterns buttons only, so every other click stays synchronous until its own first await.
  if (Object.keys(t.dataset).some((k) => /^(cap|pat)[A-Z]/.test(k)) && await capUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^sup[A-Z]/.test(k)) && await supUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^wr[A-Z]/.test(k)) && await wrUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^dr[A-Z]/.test(k)) && await drUi()?.onClick(t)) return;
  if (FEAT.coachAi && Object.keys(t.dataset).some((k) => /^co[A-Z]/.test(k)) && await coUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^pl[A-Z]/.test(k)) && await plUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^cp[A-Z]/.test(k)) && cpUi() && await cpUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^rv[A-Z]/.test(k)) && await rvUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^rc[A-Z]/.test(k)) && await rcUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^sn[A-Z]/.test(k)) && await snUi()?.onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^ds([A-Z]|$)/.test(k)) && await dsUi().onClick(t)) return;
  if ((t.dataset.wkOne || t.dataset.wkAll) && await wkUi().onClick(t)) return;
  if (Object.keys(t.dataset).some((k) => /^ws[A-Z]/.test(k)) && await wsUi().onClick(t)) return;
  if (t.dataset.guideJump) { document.getElementById(`guide-${t.dataset.guideJump}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); return; }
  if (t.dataset.rdMode) { S.rd.mode = t.dataset.rdMode; S.rd.key = null; render(); return; }
  const id = t.id;
  if (id === 'focusBtn' || id === 'focusMore') { S.showAll = !S.showAll; try { localStorage.setItem('hub-showall', S.showAll ? '1' : ''); } catch { /* per-device convenience */ } render(); return; }
  if (id === 'langBtn') { S.lang = S.lang === 'id' ? 'en' : 'id'; try { localStorage.setItem('hub-lang', S.lang); } catch { /* per-viewer convenience only */ } render(); return; }
  if (id === 'modeBtn' || id === 'modeBtn2') { S.mode = S.mode === 'demo' ? 'live' : 'demo'; S.pubgm.team = null; S.pubgm.sim = null; render(); return; }
  if (t.dataset.hero && viewOf() === 'dota-draft') { S.draft.steps.push(+t.dataset.hero); render(); return; }
  if (t.dataset.propose != null) {
    const rec = LAST.recs[t.dataset.title]?.[+t.dataset.propose]; if (!rec) return;
    const ids = t.dataset.title === 'PUBG Mobile' ? ['pubgm-scoring'] : ['dota-patch', 'dota-draft-order'];
    try { await saveObj(propose(rec, { title: t.dataset.title, by: 'Hub (engine proposal)', rulesSnapshot: snapshot(S.rules, ids) })); render(); } catch (err) { t.insertAdjacentHTML('afterend', `<span class="msg err">${esc(err.message)}</span>`); }
    return;
  }
  if (t.dataset.act) { await cycleAct(t.dataset.act, t.dataset.id); return; }
  if (t.dataset.card) { const [ti, na] = t.dataset.card.split('|'); S.ocTitle = ti; S.ocNation = na; location.hash = 'comp-card'; if (viewOf() === 'comp-card') render(); return; }
  if (t.dataset.compEvent) { S.compEvent = t.dataset.compEvent; S.crNation = 'All'; render(); return; }
  if (t.dataset.rosterNew) {
    try {
      const tm = newRoster({ title: t.dataset.rosterNew, nation: val('nrN'), names: val('nrP'), coach: val('nrC'), source: val('nrS'), by: meName() || S.me, date: today() });
      await saveRoster(tm); S.crNation = tm.nation; render(); setMsg(`rcMsg-${sid(rosterKey(tm.title, tm.nation))}`, 'Roster saved.', 'ok');
    } catch (err) { setMsg('nrMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.rosterSave || t.dataset.rosterCheck) {
    const key = t.dataset.rosterSave || t.dataset.rosterCheck; const [ti, na] = key.split('|'); const fk = sid(key); const tm = rosterOf(ti, na); if (!tm) return;
    try {
      let n;
      if (t.dataset.rosterSave) { const up = {}; tm.players.forEach((p) => { up[p.ign] = Object.fromEntries(['role', 'club', 'account', 'note'].map((k) => [k, val(`rr-${fk}-${encodeURIComponent(p.ign)}-${k}`)])); }); n = editPlayers(tm, up, meName() || S.me); }
      else n = recordCheck(tm, { date: today(), by: meName() || S.me, names: checkedNames(`rc-${fk}-names`, tm) });
      await saveRoster(n); render(); setMsg(`${t.dataset.rosterSave ? 'rrMsg' : 'rcMsg'}-${fk}`, 'Saved.', 'ok');
    } catch (err) { setMsg(`${t.dataset.rosterSave ? 'rrMsg' : 'rcMsg'}-${fk}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.fe || t.dataset.feAdd) {
    try {
      const x = t.dataset.fe ? JSON.parse(t.dataset.fe) : { t: t.dataset.feAdd, n: val('feAdd'), a: 'add' };
      const rec = fieldEdit({ title: x.t, nation: x.n, action: x.a, by: meName() || S.me });
      if (viewOf() === 'comp-card') S.ocNation = ocNow();   // the card being written stays open
      if (S.db) await S.db.collection('rivals').doc(rec.id).set(rec); else S.rivals = [...S.rivals, rec];
      const writing = [...document.querySelectorAll('#main :is(input:not([type=hidden]),textarea,select)[id^="oc"]')].some((el) => !/^oc[TN]$/.test(el.id) && touched(el));
      if (x.a === 'add' && !writing) S.ocNation = rec.nation;
      if ((x.a === 'hide' && rec.nation === S.ocNation) || (x.a === 'add' && !writing)) another(/^(oc|feAdd)/); else { render(); if ($('#feAdd')?.value === x.n) $('#feAdd').value = ''; }
      setMsg('feMsg', x.a === 'add' ? `Added ${rec.nation}.` : x.a === 'hide' ? `${rec.nation} hidden.` : `${rec.nation} is back on the list.`, 'ok');
    } catch (err) { setMsg('feMsg', err.message, 'err'); }
    return;
  }
  if (id === 'ocWa') {
    const ti = ocT(), na = ocNow(ti);
    try {
      const plan = S.oppCards[rosterKey(ti, na)]; const dp = draftPlanOf(ti, na);
      const on = (k) => !!document.querySelector(`[data-oc-wa="${k}"]`)?.checked;
      const text = cardWhatsApp({ title: ti, nation: na }, plan, { lang: S.lang, draftText: dp ? draftPlanText(dp, S.lang) : '',
        pick: { keys: (plan?.keys || []).map((_, i) => on(`key${i}`)), their: on('their'), answer: on('answer'), focus: on('focus'), draft: on('draft') } });
      await navigator.clipboard.writeText(text); setMsg('ocWaMsg', "Copied: paste it in the team's WhatsApp group.", 'ok');
    } catch (err) { setMsg('ocWaMsg', err.name === 'Error' ? err.message : 'Copy did not work on this device.', 'err'); }
    return;
  }
  if (id === 'ocSave' || id === 'ocApprove' || id === 'ocDl' || id === 'ocPrint') {
    const ti = ocT(), na = ocNow(ti); const key = rosterKey(ti, na);
    try {
      if (id === 'ocPrint') { window.print(); return; }
      if (id === 'ocDl') {
        const per = nationProfile(na, compData()).per.find((x) => x.title === ti);
        const md = cardMarkdown({ ...autoCard({ rivals: S.rivals, title: ti, nation: na, per, team: rosterOf(ti, na), data: DATA, heroes: S.heroes, ours: ti === 'Dota 2' ? dotaTeam().pools : [], asOf: today() }), habits: mdFacts(ti, na, 'en') }, S.oppCards[key] || null, (() => {
          const dp = draftPlanOf(ti, na); const bk = FEAT.draftRoom && ['MLBB', 'MLBB Women'].includes(ti) ? drRec().bookFor(ti, na) : null;
          return { draftText: dp ? draftPlanText(dp, 'en') : '', book: bk && { ...bk, lines: [['Bans', bk.bans.join(', ')], ['Protect', bk.protect.join(', ')], ['Flex', bk.flex.join(', ')], ['Blue', bk.blue], ['Red', bk.red]] } };
        })());
        const dl = await window.claude?.use?.('downloads'); if (!dl) throw new Error('Downloads are not available in this view; use Print.');
        await dl.save({ filename: `opponent-card-${sid(ti)}-${sid(na)}.md`, data: md }); setMsg('ocMsg', 'Saved.', 'ok'); return;
      }
      if (id === 'ocApprove' && HUB_USER && S.db?.approve) {
        // V1.16: the database records the signed-in approver and refuses the writer of the version.
        const doc = await S.db.approve('opp_cards', sid(key));
        S.oppCards = { ...S.oppCards, [key]: doc }; render(); return;
      }
      const plan = id === 'ocSave'
        ? cardPlan({ keys: [0, 1, 2].map((i) => val(`ocK${i}`)), theirPlan: val('ocTh'), ourAnswer: val('ocA'), by: val('ocBy'), focus: Object.fromEntries([...document.querySelectorAll('input[id^="ocF"]')].map((x) => [x.dataset.player, x.value])) })
        : approveCard(S.oppCards[key], { by: val('ocAp') });
      const doc = { ...plan, key, title: ti, nation: na };
      if (S.db) await S.db.collection('opp_cards').doc(sid(key)).set(doc); S.oppCards = { ...S.oppCards, [key]: doc };
      render();
    } catch (err) { setMsg(id === 'ocSave' ? 'ocSaveMsg' : id === 'ocApprove' ? 'ocApMsg' : 'ocMsg', err.code === 'declined' ? 'Download cancelled.' : err.message, 'err'); }
    return;
  }
  if (t.dataset.nation) { S.compNation = t.dataset.nation; location.hash = 'comp-nation'; if (viewOf() === 'comp-nation') render(); return; }
  if (id === 'compEf') { S.compAllEf = !S.compAllEf; render(); return; }
  // ---- V1.4 handlers ----
  if (id === 'rbAdd' || id === 'rbReset' || t.dataset.rbDel) {
    const ti = S.tourTitle;
    try {
      let rb = runbookFor(ti).map((x) => ({ ...x }));
      if (id === 'rbReset') rb = defaultRunbook(ti);
      else if (t.dataset.rbDel) rb = rb.filter((x) => x.id !== t.dataset.rbDel);
      else {
        const mins = +val('rbT'); const item = val('rbI').trim(); const ow = val('rbO').trim();
        if (!item || !ow || isNaN(mins) || mins < 0) throw new Error('Minutes, item and owner are required.');
        rb.push({ id: `R${Date.now().toString(36)}`, t: -mins, item, owner: ow }); rb.sort((a, b) => a.t - b.t);
      }
      const was = S.runbooks; S.runbooks = { ...S.runbooks, [ti]: rb }; try { await saveRunbooks(); } catch (err) { S.runbooks = was; throw err; } render();
    } catch (err) { setMsg('rbMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.wmReported !== undefined) {
    const r = REPORTED_SCHEDULE[S.tourTitle]?.matches[Number(t.dataset.wmReported)]; if (!r) return;
    try { await saveMatch(wecMatch({ title: S.tourTitle, date: r.date, time: '', stage: `${r.stage} (reported, confirm)`, opponent: r.opponent, format: r.format })); render(); }
    catch (err) { setMsg('wmRepMsg', err.message, 'err'); }
    return;
  }
  if (id === 'wmAdd') {
    try { await saveMatch(wecMatch({ title: S.tourTitle, event: val('wmE'), date: val('wmD'), time: val('wmTm').trim(), stage: val('wmSt').trim(), opponent: val('wmO'), format: val('wmF') })); render(); }
    catch (err) { setMsg('wmAddMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.tick) {
    const [mid, iid] = t.dataset.tick.split('|'); const m = S.wecMatches.find((x) => x.id === mid); if (!m) return;
    try { await saveMatch(tick(m, iid, meName() || S.me)); render(); } catch (err) { setMsg(`wmMsg-${mid}`, err.message, 'err'); }
    return;
  }
  if ((t.dataset.wmResult || Object.keys(t.dataset).some((k) => k.startsWith('mday'))) && await mtUi().onClick(t)) return;
  if (t.dataset.series) { S.tourMatch = t.dataset.series; location.hash = 'tour-series'; return; }
  if (id === 'gnSave') {
    const all = [...S.wecMatches].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    const m = all.find((x) => x.id === S.tourMatch) || all.find((x) => !x.result) || all[0]; if (!m) return;
    try {
      const calls = Object.fromEntries([...document.querySelectorAll('input[id^="gnC-"]')].map((x) => [x.dataset.player, x.value]));
      await saveMatch(gameNote(m, { side: val('gnSide'), outcome: val('gnOut'), worked: val('gnW'), failed: val('gnF'), adjust: val('gnA'), calls, by: val('gnBy') }));
      S.tourMatch = m.id; render();
    } catch (err) { setMsg('gnMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.applied) {
    const [mid, g, yes] = t.dataset.applied.split('|'); const m = S.wecMatches.find((x) => x.id === mid); if (!m) return;
    try { await saveMatch(markApplied(m, +g, yes === '1')); render(); } catch (err) { setMsg('gnMsg', err.message, 'err'); } return;
  }
  if (t.dataset.vodAdd) {
    const title = t.dataset.vodAdd, fid = sid(title);
    try {
      if (S.mode === 'demo') throw new Error('Not available in the demo sandbox.');
      const v = vod({ title, also: fieldOf(title, S.rivals).added, nation: val(`vdN-${fid}`), url: val(`vdU-${fid}`), event: val(`vdE-${fid}`), date: val(`vdD-${fid}`), game: val(`vdG-${fid}`), players: val(`vdP-${fid}`), notes: val(`vdX-${fid}`), by: val(`vdB-${fid}`), tags: [...document.querySelectorAll(`input[name="vdTag-${fid}"]:checked`)].map((x) => x.value) });
      v.id = `V${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      if (S.db) await S.db.collection('vods').doc(v.id).set(v); else S.vods.push(v);
      render();
    } catch (err) { setMsg(`vdMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.vodReview || t.dataset.vodNote) {
    const vid = t.dataset.vodReview || t.dataset.vodNote; const v = S.vods.find((x) => x.id === vid); if (!v) return;
    try {
      if (t.dataset.vodReview) {
        const r = reviewVod(v, { by: meName() || S.me, note: val(`vrN-${vid}`) });
        if (S.db) await S.db.collection('vods').doc(vid).set(r); else Object.assign(v, r);
      } else {
        const n = rivalNote({ title: v.title, also: fieldOf(v.title, S.rivals).added, nation: v.nation, note: v.reviewNote || v.notes || `VOD reviewed: ${v.event}`, source: v.url, kind: 'observed', by: meName() || S.me });
        if (S.db) await S.db.collection('rivals').add(n); else S.rivals.push(n);
      }
      render();
    } catch (err) { setMsg(`vrMsg-${vid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.partnerAdd) {
    const title = t.dataset.partnerAdd, fid = sid(title);
    try {
      if (/\d{6,}/.test(`${val(`ptA-${fid}`)} ${val(`ptW-${fid}`)} ${val(`ptC-${fid}`)}`)) throw new Error('Looks like a phone number: record who holds the contact instead.');
      const p = partnerRec({ title, also: fieldOf(title, S.rivals).added, name: val(`ptN-${fid}`), level: val(`ptL-${fid}`), region: val(`ptR-${fid}`), resembles: val(`ptM-${fid}`), why: val(`ptW-${fid}`), availability: val(`ptA-${fid}`), contactOwner: val(`ptC-${fid}`) });
      p.id = sid(`${title}_${p.name}`);
      if (S.db) await S.db.collection('partners').doc(p.id).set(p); else S.partners = [...S.partners.filter((x) => x.id !== p.id), p];
      render();
    } catch (err) { setMsg(`ptMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (id === 'gaAdd' || t.dataset.goalUpd) {
    const ti = S.planTitle, roster = S.roster[ti] || []; const p = roster.includes(S.planPlayer) ? S.planPlayer : roster[0]; if (!p) return;
    const key = planKey(ti, p); const pl = JSON.parse(JSON.stringify(S.plans[key] || newPlan(ti, p)));
    try {
      if (id === 'gaAdd') { const gr = goalRec({ area: val('gaA'), goal: val('gaG'), measure: val('gaM'), due: val('gaD'), owner: val('gaO') }); if (val('gaSK')) gr.stat = statGoal({ key: val('gaSK'), op: val('gaSO'), target: val('gaST') }, gameOf(ti)); pl.goals.push(gr); }
      else { const gid = t.dataset.goalUpd; pl.goals = pl.goals.map((g) => (g.id === gid ? updateGoal(g, { status: val(`guS-${gid}`), note: val(`guN-${gid}`), by: meName() || S.me }) : g)); }
      if (S.db) await S.db.collection('player_plans').doc(key).set(pl);
      S.plans = { ...S.plans, [key]: pl };
      render();
    } catch (err) { setMsg(id === 'gaAdd' ? 'gaMsg' : `guMsg-${t.dataset.goalUpd}`, err.message, 'err'); }
    return;
  }
  if (id === 'brCopy') { try { await navigator.clipboard.writeText(briefText()); setMsg('brMsg', 'Copied.', 'ok'); } catch { setMsg('brMsg', 'Copy is blocked here; use Download.', 'err'); } return; }
  if (id === 'brDl') {
    try {
      const dl = await window.claude?.use?.('downloads');
      if (!dl) throw new Error('Downloads are not available in this view; use Copy text.');
      await dl.save({ filename: `timnas-brief-${S.briefDate}.md`, data: briefText() }); setMsg('brMsg', 'Saved.', 'ok');
    } catch (err) { setMsg('brMsg', err.code === 'declined' ? 'Download cancelled.' : err.message, err.code === 'declined' ? '' : 'err'); }
    return;
  }
  if (id === 'dLock') { const h = heroByName()[val('dHero').trim().toLowerCase()]; if (!h) return setMsg('dMsg', 'Pick a hero name from the list.', 'err'); if (S.draft.steps.includes(h)) return setMsg('dMsg', 'Already picked or banned.', 'err'); S.draft.steps.push(h); render(); }
  if (id === 'dUndo') { S.draft.steps.pop(); render(); }
  if (id === 'dReset') { S.draft.steps = []; render(); }
  if (id === 'dSaveA' || id === 'dSaveB') { const st = draftState(); if (!st.ours.length) return setMsg('dMsg', 'Pick at least one hero first.', 'err'); S.draft.saved[id === 'dSaveA' ? 'A' : 'B'] = st; render(); setMsg('dMsg', 'Saved.', 'ok'); }
  if (id === 'mParse') await doImport(val('mPaste'), 'OpenDota JSON (pasted)');
  if (id === 'mFetch') {
    const mid = val('mId').trim(); if (!/^\d{6,12}$/.test(mid)) return setMsg('mMsg', 'Enter a numeric match ID.', 'err');
    setMsg('mMsg', 'Opening OpenDota in your browser pane…');
    try { await doImport(await browserFetchText(`https://api.opendota.com/api/matches/${mid}`), 'OpenDota (fetched in desktop app)'); } catch (err) { setMsg('mMsg', err.message, 'err'); }
  }
  if (id === 'refreshPools') {
    setMsg('poolMsg', 'Fetching each player through your browser pane…');
    try {
      const proj = ['hero_id', 'start_time', 'duration', 'player_slot', 'radiant_win', 'kills', 'deaths', 'assists', 'lane_role'].map((p) => `project=${p}`).join('&');
      for (const p of Object.values(S.players)) {
        const games = fromOpenDotaPlayerMatches(JSON.parse(await browserFetchText(`https://api.opendota.com/api/players/${p.account}/matches?lobby_type=1&date=230&${proj}`))).filter((g) => g.start >= 1774313459);
        if (games.length) { p.games = games; S.freshPools[p.ign] = new Date().toISOString(); if (S.db) await S.db.collection('dota_pools').doc(p.ign).set({ games, at: S.freshPools[p.ign] }); }
      }
      S.asOf = Math.floor(Date.now() / 1000); render();
    } catch (err) { setMsg('poolMsg', err.message, 'err'); }
  }
  if (t.dataset.trWeeks) { S.trWeeks = Number(t.dataset.trWeeks); render(); return; }
  if (t.dataset.copy) { const txt = t.dataset.copy === 'match' ? MATCH_TEMPLATE : FIGHT_TEMPLATE; try { await navigator.clipboard.writeText(txt); t.textContent = msgText('', 'Copied'); } catch { const ta = t.dataset.copy === 'match' ? $('#lMatches') : $('#lFights'); ta.value = txt; ta.select(); } }
  if (id === 'lSave') {
    const { rows, fights, errs } = checkPubgmImport(val('lMatches').trim(), val('lFights').trim());
    const box = document.getElementById('lMsg');
    if (errs.length) { box.className = 'msg err'; box.innerHTML = `<b>${esc(msgText('', `${errs.length} problem(s), nothing saved:`))}</b><ul class="plain">${errs.slice(0, 8).map((x) => `<li>${esc(msgText('', x))}</li>`).join('')}</ul>`; MSGS.set('lMsg', { html: box.innerHTML, cls: box.className, at: Date.now() }); return; }
    const again = alreadyLogged(rows, S.pubgm.logged.matches); const mr = tagOrigin(rows, 'operational'), fr = tagOrigin(fights, 'operational');
    if (S.db) {
      try { if (mr.length) await S.db.collection('pubgm_logs').add({ kind: 'matches', origin: 'operational', rows: mr, at: new Date().toISOString() }); if (fr.length) await S.db.collection('pubgm_logs').add({ kind: 'fights', origin: 'operational', rows: fr, at: new Date().toISOString() }); }
      catch (err) { setMsg('lMsg', `Could not save to the shared log (${err.code || err.message}). Check that you have edit access.`, 'err'); return; }
    } else S.pubgm.logged = { matches: cleanLog([...S.pubgm.logged.matches, ...mr]), fights: cleanFights([...S.pubgm.logged.fights, ...fr]) };
    render(); setMsg('lMsg', `Saved ${mr.length} match rows and ${fr.length} fight rows.${again ? ` ${again} of them were in the log already: they count once, with the new values.` : ''}`, 'ok');
  }
  if (id === 'sRun') {
    const c = S.pubgm.sim; c.matches = Math.max(1, Math.min(24, +val('sN') || 6)); c.ourPts = +val('sOur') || 0; c.rival = val('sRival'); c.rivalPts = +val('sRivalPts') || 0;
    for (const k of Object.keys(c.assumptions)) for (const f of ['elimMult', 'earlyExitAdd', 'placeShift']) { const v = val(`as-${k}-${f}`); if (v !== '' && !isNaN(+v)) c.assumptions[k][f] = +v; }
    render();
  }
  if (id === 'ruSave') {
    try {
      const rid = val('ruId'); const patch = { status: val('ruSt') };
      if (val('ruVer').trim()) patch.version = val('ruVer').trim();
      if (rid === 'pubgm-scoring') {
        const tbl = val('ruTable').split(',').map((x) => +x.trim());
        if (tbl.length !== 16 || tbl.some((x) => isNaN(x) || x < 0)) throw new Error('Placement table needs 16 non-negative numbers.');
        const pe = +val('ruElim'); if (isNaN(pe) || pe < 0) throw new Error('Points per elimination must be a number.');
        const cur = rule(rid);
        if (tbl.join() !== cur.table.join() || pe !== cur.perElim) { patch.table = tbl; patch.perElim = pe; if (!patch.version) patch.version = `custom ${tbl.slice(0, 3).join('-')}… +${pe}/elim (${today()})`; }
      }
      if (!patch.version && patch.status === rule(rid).status) throw new Error('Nothing changed: set a new version or status.');
      const { rules, affected } = updateRule(S.rules, rid, patch, { by: val('ruBy').trim(), reason: val('ruWhy').trim() });
      const was = S.rules; S.rules = rules; try { await saveRules(); } catch (err) { S.rules = was; throw err; }
      const objs = S.cycle.filter((o) => changedSince(o.rules, S.rules).length).length;
      S.lastFlag = { label: rule(rid).label, affected, objs }; render();
    } catch (err) { setMsg('ruMsg', err.message, 'err'); }
  }
  // V1.27 Brainstorm.
  if (t.dataset.brSend || t.dataset.brSum || t.dataset.brAsk) {
    const ask = t.dataset.brAsk ? JSON.parse(t.dataset.brAsk) : null;
    const title = t.dataset.brSend || t.dataset.brSum || ask.title; const fid = sid(title); const b = brainState(title);
    if (ask) { const q = document.getElementById(`brQ-${fid}`); if (q) { q.value = ask.q; q.focus(); } return; }
    const question = t.dataset.brSum ? 'Summarise this session for the staff: the decisions taken, the open questions (TBD), and the next steps with who does what.' : val(`brQ-${fid}`).trim();
    try {
      if (!question) throw new Error('Ask a question first.');
      if (b.msgs.length >= BRAIN_MAX) throw new Error(`This session reached ${BRAIN_MAX} messages: copy it and start a new one.`);
      const nation = t.dataset.brSum ? b.nation : nationIn(question, fieldOf(title, S.rivals).all);
      b.purpose = nation ? 'opponent' : 'plan'; b.nation = nation;
      await mdWait(title); const material = askMaterial(title, b); const nShots = (b.shots || []).length;
      const history = b.msgs.map((m) => ({ role: m.role, text: m.text }));
      b.msgs.push({ role: 'staff', text: question, by: meName() || S.me, at: new Date().toISOString(), shots: nShots }); b.shots = []; render();
      setMsg(`brMsg-${fid}`, 'Thinking… (5–20 s)');
      const out = await PLATFORM.ai.call({ action: 'brainstorm', title, purpose: b.purpose, material, history, question, prefs: [] });
      const c = checkReply(out.raw, material, [...history, { text: question }]);
      b.msgs.push({ role: 'ai', text: c.reply, sources: c.sources, follow_ups: c.follow_ups, suggestions: c.suggestions, unverified: c.unverified, nation, at: new Date().toISOString() });
      render();
    } catch (err) { if (b.msgs.at(-1)?.role === 'staff' && b.msgs.at(-1).text === question) b.msgs.pop(); render(); setMsg(`brMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.askSave) {
    const x = JSON.parse(t.dataset.askSave); const b = brainState(x.title); const m = b.msgs[x.i]; if (!m?.nation) return;
    try {
      const rec = { id: `AI-${sid(x.title)}-${Date.now().toString(36)}`, title: x.title, nation: m.nation, note: m.text.slice(0, 1200), kind: 'hypothesis',
        source: `Ask AI, ${today()}${m.sources.length ? ` (from ${m.sources.join(', ')})` : ''}; saved by ${meName() || S.me}`, by: meName() || S.me, date: today(), origin: 'operational' };
      if (S.db) await S.db.collection('rivals').doc(rec.id).set(rec); else S.rivals = [...S.rivals, rec];
      m.saved = true; render(); setMsg(`brMsg-${sid(x.title)}`, `Saved to ${m.nation}'s profile as an unconfirmed note.`, 'ok');
    } catch (err) { setMsg(`brMsg-${sid(x.title)}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.askShotsClear) { brainState(t.dataset.askShotsClear).shots = []; render(); return; }
  if (t.dataset.brTurn) {
    const x = JSON.parse(t.dataset.brTurn); const b = brainState(x.title); const s = b.msgs[x.i]?.suggestions?.[x.j]; if (!s) return;
    const fid = sid(x.title);
    try {
      if (s.kind === 'session') { S.planPrefill = { ...(S.planPrefill || {}), [x.title]: { focus: s.title.slice(0, 200), drill: s.detail.slice(0, 300) } }; location.hash = SCRIMS_TAB[x.title]; return; }
      if (s.kind === 'note') { S.notePrefill = { title: x.title, nation: b.purpose === 'opponent' ? b.nation : '', note: `${s.title}: ${s.detail}`.slice(0, 300), source: `Brainstorm ${today()} (${(s.sources || []).join(', ')})` }; location.hash = TITLE_TAB[x.title]; return; }
      const ev = staffObservation({ title: x.title, observation: `${s.title}: ${s.detail}`.slice(0, 400), source: `Brainstorm ${today()} (${(s.sources || []).join(', ')})`, kind: 'hypothesis', n: 1, context: 'national', by: meName() || S.me });
      const rec = recommendationRecord({ problem: s.title.slice(0, 160), drill: s.detail.slice(0, 300), success: 'Set by the coach when reviewing this proposal', explanation: `From a Brainstorm session on ${today()}, based on ${(s.sources || []).join(', ')}.`, priority: 3, confidence: ev.confidence, area: 'staff', findings: [ev.id] }, [ev]);
      await saveObj(propose(rec, { title: x.title, by: meName() || S.me, rulesSnapshot: snapshot(S.rules, x.title === 'PUBG Mobile' ? ['pubgm-scoring'] : x.title === 'Dota 2' ? ['dota-patch'] : []) }));
      render(); setMsg(`brMsg-${fid}`, 'Sent to the title coach\'s review queue as a proposal.', 'ok');
    } catch (err) { setMsg(`brMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.brCopy) { const b = brainState(t.dataset.brCopy); try { await navigator.clipboard.writeText(sessionText(t.dataset.brCopy, b.msgs, S.lang)); setMsg(`brMsg-${sid(t.dataset.brCopy)}`, 'Copied.', 'ok'); } catch { setMsg(`brMsg-${sid(t.dataset.brCopy)}`, 'Copy is blocked here.', 'err'); } return; }
  if (t.dataset.brNew) { brainState(t.dataset.brNew).msgs = []; render(); return; }
  // V1.27 feedback on AI output.
  if (t.dataset.fb) {
    const x = JSON.parse(t.dataset.fb); const fid = sid(`${x.feature}-${x.ref}`);
    try {
      const rec = aiFeedback({ title: x.title, feature: x.feature, ref: x.ref, rating: x.rating, reason: val(`fbR-${fid}`), by: meName() || S.me });
      if (S.db) await S.db.collection('rivals').doc(rec.id).set(rec); else S.rivals.push(rec);
      render();
    } catch (err) { setMsg(`fbM-${fid}`, err.message, 'err'); }
    return;
  }
  // V1.27 AI pre-match draft and end-of-day scouting summary.
  if (id === 'scAI') {
    try {
      const { title, nation } = S.sc; const match = (S.wecMatches || []).find((m) => m.id === S.sc.matchId) || null;
      const { standIn, book } = prepCardFor(title, nation);
      await mdWait(title); const material = prematchMaterial({ brief: opponentBriefFor(title, nation), live: liveOf(allLive(), title, nation), standIn, book, rules: rulesMaterial(S.rules, title) });
      setMsg('scAIMsg', 'Drafting… (10–20 s)');
      const out = await PLATFORM.ai.call({ action: 'prematch', title, material });
      const g = { allowed: numbersIn(material), ids: materialIds(material) }; const raw = out.raw || {}; let dropped = 0;
      const keep = (k, max) => { const r = grounded(raw[k], g); dropped += r.dropped; return r.kept.slice(0, max); };
      S.pmAI = { ...(S.pmAI || {}), [`${title}|${nation}|${match?.id || ''}`]: { likely: keep('likely', 5), threats: keep('threats', 3), key_points: keep('key_points', 3), watch: keep('watch', 3), tbd: (raw.tbd || []).slice(0, 4), dropped } };
      render();
    } catch (err) { setMsg('scAIMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.sdDraft) {
    const title = t.dataset.sdDraft;
    try {
      const material = scoutDayMaterial(allLive(), title, today());
      setMsg('sdMsg', 'Summarising… (10–20 s)');
      const out = await PLATFORM.ai.call({ action: 'scout_day', title, material });
      const g = { allowed: numbersIn(material), ids: materialIds(material) }; let dropped = 0;
      const opponents = ((out.raw || {}).opponents || []).filter((o) => material.LIVE[o.nation]).map((o) => { const r = grounded(o.learned, g); dropped += r.dropped; return { nation: o.nation, learned: r.kept, next_time: (o.next_time || []).filter((x) => numbersOk(x, g.allowed)).slice(0, 3) }; }).filter((o) => o.learned.length);
      S.sdAI = { ...(S.sdAI || {}), [`${title}|${today()}`]: { opponents, dropped } }; render();
    } catch (err) { setMsg('sdMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.sdOk) {
    const x = JSON.parse(t.dataset.sdOk); const sd = S.sdAI?.[`${x.title}|${today()}`]; const o = sd?.opponents.find((y) => y.nation === x.nation); if (!o) return;
    try {
      const rec = daySummaryRecord({ title: x.title, nation: x.nation, date: today(), lines: o.learned.map((l) => l.text), by: meName() || S.me });
      if (S.db) { setLiveQueue([...liveQueue().filter((q) => q.id !== rec.id), rec]); syncLive(); } else S.rivals = [...S.rivals.filter((r) => r.id !== rec.id), rec];
      render();
    } catch (err) { setMsg('sdMsg', err.message, 'err'); }
    return;
  }
  // V1.26 Meta tab.
  if (t.dataset.mtAdd || t.dataset.mtRetireGo || t.dataset.mtConfirm || t.dataset.mtAddX || t.dataset.mtOdAdd) {
    const e0 = t.dataset.mtConfirm ? S.rivals.find((x) => x.id === t.dataset.mtConfirm) : null;
    const title = t.dataset.mtAdd || t.dataset.mtRetireGo || t.dataset.mtAddX || e0?.title || (t.dataset.mtOdAdd ? 'Dota 2' : ''); const fid = sid(title);
    try {
      const by = meName() || S.me;
      if (t.dataset.mtAdd) await saveMeta(metaEntry({ title, category: val(`mtC-${fid}`), item: val(`mtI-${fid}`), patch: val(`mtV-${fid}`), source: val(`mtS-${fid}`), text: val(`mtT-${fid}`), confirmed: !!document.getElementById(`mtK-${fid}`)?.checked, by }));
      if (e0) await saveMeta(confirmMeta(e0, by));
      if (t.dataset.mtRetireGo) { const e = S.rivals.find((x) => x.id === val(`mtR-${fid}`)); if (!e) throw new Error('Pick the entry to retire.'); await saveMeta(retireMeta(e, { why: val(`mtW-${fid}`), by })); }
      if (t.dataset.mtAddX) { const X = S.metaX?.[title]; const pick = (X?.entries || []).filter((_, i) => document.getElementById(`mtX${i}-${fid}`)?.checked); for (const e of pick) await saveMeta({ ...e, by }); S.metaX[title] = null; }
      if (t.dataset.mtOdAdd) { const x = JSON.parse(t.dataset.mtOdAdd); await saveMeta(metaEntry({ title: 'Dota 2', category: 'strong', item: x.hero, text: x.text, source: `OpenDota pro hero stats, read ${S.metaODAt || today()}`, by })); }
      render(); setMsg(`mtMsg-${fid}`, 'Saved.', 'ok');
    } catch (err) { setMsg(`mtMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.mtRetire) { const e = S.rivals.find((x) => x.id === t.dataset.mtRetire); if (!e) return; const fid = sid(e.title); const s = document.getElementById(`mtR-${fid}`); if (s) s.value = e.id; document.getElementById(`mtW-${fid}`)?.focus(); return; }
  if (t.dataset.mtExtract) {
    const title = t.dataset.mtExtract; const fid = sid(title);
    try {
      const text = val(`mtP-${fid}`); const source = val(`mtPS-${fid}`).trim();
      if (!source) throw new Error('Source is required (link, publisher, tournament, or "own observation").');
      setMsg(`mtXMsg-${fid}`, 'Reading the text… (10–30 s)');
      const out = await PLATFORM.ai.call({ action: 'meta_extract', title, text, source });
      S.metaX = { ...(S.metaX || {}), [title]: extractedEntries(out.raw, text, { title, source, by: meName() || S.me }) }; render();
    } catch (err) { setMsg(`mtXMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.mtOd) {
    try {
      setMsg('mtODMsg', 'Loading…');
      const r = await fetch('https://api.opendota.com/api/heroStats'); if (!r.ok) throw new Error(`OpenDota answered ${r.status}. Try again later.`);
      S.metaOD = openDotaRows(await r.json()); S.metaODAt = today(); render();
    } catch (err) { setMsg('mtODMsg', /fetch/i.test(err.message) ? 'OpenDota could not be reached from here (network or blocked). Paste its numbers under "Add from text" instead.' : err.message, 'err'); }
    return;
  }
  if (t.dataset.mtFit) {
    const title = t.dataset.mtFit; const fid = sid(title);
    try {
      setMsg(`mtFMsg-${fid}`, 'Drafting… (10–20 s)');
      const material = metaFitMaterial(title, metaOf(S.rivals, title), ourFacts(title, { games: S.games || [], pools: S.dr_pools || [] }));
      const out = await PLATFORM.ai.call({ action: 'meta_fit', title, material });
      // The hub checks: every number must be in the material, every meta id must exist; other lines are left out.
      const json = JSON.stringify(material); const allowed = new Set(json.match(/\d+(\.\d+)?/g) || []); const ids = new Set(material.META.map((m) => m.id));
      const okLine = (x) => (String(x.text).match(/\d+(\.\d+)?/g) || []).every((n) => allowed.has(n)) && (x.meta_ids || []).length && (x.meta_ids || []).every((m) => ids.has(m));
      const raw = out.raw || {}; let dropped = 0;
      const keep = (xs) => (xs || []).filter((x) => { const ok = okLine(x); if (!ok) dropped++; return ok; });
      const okBrief = (String(raw.brief || '').match(/\d+(\.\d+)?/g) || []).every((n) => allowed.has(n));
      S.metaFitAI = { ...(S.metaFitAI || {}), [title]: { brief: okBrief ? raw.brief : '', aligned: keep(raw.aligned), exposed: keep(raw.exposed), practise: keep(raw.practise), tbd: raw.tbd || [], dropped: dropped + (okBrief ? 0 : 1) } };
      S.metaFitOk = { ...(S.metaFitOk || {}), [title]: false }; render();
    } catch (err) { setMsg(`mtFMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.mtFitOk) { S.metaFitOk = { ...(S.metaFitOk || {}), [t.dataset.mtFitOk]: true }; render(); return; }
  if (t.dataset.mtFitCopy) {
    const title = t.dataset.mtFitCopy; const a = S.metaFitAI?.[title]; if (!a) return;
    const txt = [`Meta ${title}`, a.brief, ...['aligned', 'exposed', 'practise'].flatMap((k) => (a[k].length ? ['', `${k}:`, ...a[k].map((x) => `- ${x.text}`)] : []))].filter((x) => x != null).join('\n');
    try { await navigator.clipboard.writeText(txt); setMsg(`mtFMsg-${sid(title)}`, 'Copied.', 'ok'); } catch { setMsg(`mtFMsg-${sid(title)}`, 'Copy is blocked here.', 'err'); }
    return;
  }
  // V1.25 Live scouting.
  if (t.dataset.scType) {
    S.sc.type = t.dataset.scType; const y = document.getElementById('scY'); if (y) y.value = S.sc.type;
    document.querySelectorAll('[data-sc-type]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scType === S.sc.type)));
    document.getElementById(S.sc.type === 'pick' || S.sc.type === 'ban' ? 'scH' : S.sc.type === 'player' ? 'scP' : 'scX')?.focus();
    return;
  }
  if (id === 'scSave') {
    try {
      S.sc.watch = val('scW');
      const rec = liveEntry({ title: S.sc.title, also: fieldOf(S.sc.title, S.rivals).added, nation: S.sc.nation, matchId: S.sc.matchId || '', match: S.sc.watch, type: S.sc.type, hero: val('scH'), player: val('scP'), phase: val('scQ'), t: val('scTm'), text: val('scX'), by: meName() || S.me });
      if (S.db) { setLiveQueue([...liveQueue(), rec]); } else S.rivals.push(rec);
      render(); setMsg('scMsg', S.db ? 'Saved on this phone; syncing…' : 'Saved.', 'ok');
      document.getElementById('scX')?.focus();
      syncLive().then(() => { if (viewOf() === 'tour-scout' && !liveQueue().length) setMsg('scMsg', 'Saved and synced.', 'ok'); });
    } catch (err) { setMsg('scMsg', err.message, 'err'); }
    return;
  }
  if (id === 'scSync') { await syncLive(); if (liveQueue().length) setMsg('scMsg', 'Still offline or refused: entries stay on this phone.', 'err'); return; }
  if (id === 'scApprove') {
    try {
      const { title, nation } = S.sc;
      const rec = approveBrief({ title, nation, matchId: S.sc.matchId || '', points: [0, 1, 2].map((i) => val(`scK${i}`)), by: meName() || S.me });
      // V1.27: when the AI drafted the key points and the coach changed them, keep the before / after.
      const pmKey = `${title}|${nation}|${S.sc.matchId || ''}`; const aiPts = S.pmAI?.[pmKey]?.key_points?.map((k) => k.text) || [];
      const edit = aiPts.length ? aiEdit({ title, feature: 'prematch', ref: pmKey, before: aiPts.join(' | '), after: rec.points.join(' | '), by: meName() || S.me }) : null;
      const recs = edit ? [rec, edit] : [rec];
      if (S.db) { setLiveQueue([...liveQueue().filter((x) => !recs.some((r) => r.id === x.id)), ...recs]); syncLive(); } else S.rivals = [...S.rivals.filter((x) => x.id !== rec.id), ...recs];
      render(); setMsg('scBMsg', 'Approved. You can now copy it for the players.', 'ok');
    } catch (err) { setMsg('scBMsg', err.message, 'err'); }
    return;
  }
  if (id === 'scShare') {
    const { title, nation } = S.sc; const match = (S.wecMatches || []).find((m) => m.id === S.sc.matchId) || null;
    const ok = approvedBrief(allLive(), title, nation, match?.id || '', today());
    if (!ok) { setMsg('scBMsg', 'Approve the brief first.', 'err'); return; }
    const P = preMatchBrief({ match, brief: opponentBriefFor(title, nation), liveToday: liveOf(allLive(), title, nation, today()) });
    try { await navigator.clipboard.writeText(briefShareText(P, ok, S.lang)); setMsg('scBMsg', 'Copied. Paste it where the players will read it.', 'ok'); } catch { setMsg('scBMsg', 'Copy is blocked here.', 'err'); }
    return;
  }
  // V1.24 analyst and coach helpers.
  if (t.dataset.bdNote) {
    const g = (S.games || []).find((x) => x.id === t.dataset.bdNote); const fid = sid(t.dataset.bdNote);
    try {
      const r = g && S.reports.find((x) => x.id === g.reportId); if (!r) throw new Error('No scrim report linked to this game.');
      const n = reportNote(r, { text: val(`bd-${fid}`), by: meName() || S.me });
      if (S.db) await S.db.collection('scrim_reports').doc(r.id).set(n); else Object.assign(r, n);
      render(); setMsg(`bdMsg-${fid}`, 'Added to the scrim report as a follow-up note.', 'ok');
    } catch (err) { setMsg(`bdMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.ovAdd || t.dataset.ovMark) {
    const title = t.dataset.ovAdd || t.dataset.ovMark; const fid = sid(title);
    try {
      if (S.mode === 'demo') throw new Error('Not available in the demo sandbox.');
      let v;
      if (t.dataset.ovAdd) v = ownVod({ title, url: val(`ovU-${fid}`), event: val(`ovE-${fid}`), date: val(`ovD-${fid}`), by: meName() || S.me });
      else {
        const cur = S.vods.find((x) => x.id === val(`ovV-${fid}`)); if (!cur) throw new Error('Pick the VOD first.');
        v = addMark(cur, { t: val(`ovT-${fid}`), player: val(`ovP-${fid}`), tag: val(`ovL-${fid}`), note: val(`ovN-${fid}`), by: meName() || S.me });
      }
      await saveVod(v);
      render(); setMsg(`ovMsg-${fid}`, t.dataset.ovAdd ? 'VOD added. Now mark the moments.' : 'Mark added.', 'ok');
      if (t.dataset.ovMark) { const sel = document.getElementById(`ovV-${fid}`); if (sel) sel.value = v.id; }
    } catch (err) { setMsg(`ovMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.ovTheme) {
    try { const x = JSON.parse(t.dataset.ovTheme); await proposeTheme(x); render(); setMsg(`ovMsg-${sid(x.title)}`, 'Proposal sent to the title coach for review.', 'ok'); }
    catch (err) { setMsg(`ovMsg-${sid(JSON.parse(t.dataset.ovTheme).title)}`, err.message, 'err'); }
    return;
  }
  if (id === 'dayCopy') {
    const me = STAFF.find((x) => x.id === S.me) || STAFF[0];
    const mine = me.id === 'aufa' || me.id === 'user' ? me.focus : WEC_TITLES.map((x) => x.id);
    const txt = dayText(daySummary(mine.filter((x) => GAME_SPEC[x]), today(), { reports: S.reports, scrims: S.scrims, wtags: S.wtags || [] }), today(), S.lang);
    try { await navigator.clipboard.writeText(txt); setMsg('dayMsg', 'Copied. Paste it in the staff group.', 'ok'); } catch { setMsg('dayMsg', 'Copy is blocked here.', 'err'); }
    return;
  }
  // V1.23: public results kept current by the staff.
  if (t.dataset.resultEdit || t.dataset.resultPick) {
    try {
      const x = JSON.parse(t.dataset.resultEdit || t.dataset.resultPick); const fid = sid(x.title);
      const det = document.getElementById(`rrD-${fid}`); if (!det) return; det.open = true;
      const put = (k, v) => { const el = document.getElementById(`${k}-${fid}`); if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? ''; };
      if (t.dataset.resultEdit) {
        put('rrN', x.nation); put('rrE', x.event); put('rrDt', x.date); put('rrR', x.result); put('rrS', x.source); put('rrC', x.club); put('rrK', x.check);
        setMsg(`rrMsg-${fid}`, 'Filled in from the result. Change what is wrong (keep event and date to replace it), then press Save result.', 'ok');
        document.getElementById(`rrR-${fid}`)?.focus();
      } else { put('rrX', x.key); setMsg(`rrMsg-${fid}`, 'Selected. Say why, then press Retire selected result.', 'ok'); document.getElementById(`rrW-${fid}`)?.focus(); }
    } catch { /* malformed button data */ }
    return;
  }
  if (t.dataset.resultSave || t.dataset.resultRetire) {
    const title = t.dataset.resultSave || t.dataset.resultRetire; const fid = sid(title);
    try {
      if (S.mode === 'demo') throw new Error('Not available in the demo sandbox.');
      const by = val(`rrB-${fid}`) || meName();
      let rec;
      if (t.dataset.resultSave) {
        const box = (k) => !!document.getElementById(`${k}-${fid}`)?.checked;
        rec = rivalResult({ title, also: fieldOf(title, S.rivals).added, nation: val(`rrN-${fid}`), event: val(`rrE-${fid}`), date: val(`rrDt-${fid}`), result: val(`rrR-${fid}`), source: val(`rrS-${fid}`), club: box('rrC'), check: box('rrK'), by, asOf: today() });
      } else {
        const key = val(`rrX-${fid}`);
        rec = retireResult({ title, nation: key.split('|')[1] || '', key, why: val(`rrW-${fid}`), by });
      }
      if (S.db) await S.db.collection('rivals').add(rec); else S.rivals.push(rec);
      render(); document.getElementById(`rrD-${fid}`)?.setAttribute('open', '');
      setMsg(`rrMsg-${fid}`, t.dataset.resultSave ? 'Result saved.' : 'Result retired.', 'ok');
    } catch (err) { setMsg(`rrMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.compSort) { S.compSort = t.dataset.compSort === 'recent' ? 'recent' : 'tier'; render(); return; }
  if (t.dataset.formNote) {
    // Pre-fill the note form from a public result; the coach reads it, adjusts and presses Save.
    try {
      const x = JSON.parse(t.dataset.formNote); const fid = sid(x.title);
      const det = document.getElementById(`rvD-${fid}`); if (!det) return;
      det.open = true;
      const put = (k, v) => { const el = document.getElementById(`${k}-${fid}`); if (el) el.value = v; };
      put('rvN', x.nation); put('rvK', x.kind); put('rvS', x.source); put('rvT', x.note);
      const by = document.getElementById(`rvB-${fid}`); if (by && !by.value) by.value = meName() || '';
      setMsg(`rvMsg-${fid}`, x.kind === 'hypothesis' ? 'Filled in as a hypothesis (the source still needs confirming). Check it, then press Save note.' : 'Filled in from the public result. Check it, then press Save note.', 'ok');
      document.getElementById(`rvT-${fid}`)?.focus();
    } catch { /* malformed button data */ }
    return;
  }
  if (t.dataset.rivalNote || t.dataset.rivalTier) {
    const title = t.dataset.rivalNote || t.dataset.rivalTier; const fid = sid(title);
    try {
      if (S.mode === 'demo') throw new Error('Not available in the demo sandbox.');
      const nation = val(`rvN-${fid}`);
      if (t.dataset.rivalNote) {
        const n = rivalNote({ title, also: fieldOf(title, S.rivals).added, nation, note: val(`rvT-${fid}`), source: val(`rvS-${fid}`), kind: val(`rvK-${fid}`), by: val(`rvB-${fid}`) });
        if (S.db) await S.db.collection('rivals').add(n); else S.rivals.push(n);
      } else {
        const tier = val(`tiT-${fid}`), why = val(`tiW-${fid}`).trim(), by = val(`rvB-${fid}`).trim();
        if (!why || !by) throw new Error('A tier needs a reason and a name.');
        const x = { title, nation, tier, why, by, at: new Date().toISOString(), origin: 'operational' };
        if (S.db) await S.db.collection('rival_tiers').doc(sid(`${title}|${nation}`)).set(x); else S.tiers[`${title}|${nation}`] = x;
      }
      render();
    } catch (err) { setMsg(`rvMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (id === 'signOutBtn') { if (!nUi().holdSignOut()) await PLATFORM?.signOut(); return; }
  if (id === 'adReload') { S.admin = { users: null, loading: false, error: '' }; render(); return; }
  if (id === 'stFind' || id === 'stPurge' || id === 'stCancel') {
    try {
      if (id === 'stCancel') { S.admin.old = null; render(); return; }
      if (id === 'stFind') { setMsg('stMsg', 'Looking…'); S.admin.old = await PLATFORM.admin.oldCaptures(CAPTURE_KEEP_DAYS); render(); if (!S.admin.old.length) setMsg('stMsg', `No screenshot is older than ${CAPTURE_KEEP_DAYS} days.`, 'ok'); return; }
      setMsg('stMsg', 'Deleting…');
      const n = await PLATFORM.admin.removeCaptures(S.admin.old || []);
      S.admin.old = null; S.admin.storage = await PLATFORM.admin.storageUsage(); render(); setMsg('stMsg', `Deleted ${n} screenshot${n === 1 ? '' : 's'}. The confirmed games and their numbers are kept.`, 'ok');
    } catch (err) { setMsg('stMsg', err.message, 'err'); }
    return;
  }
  if (id === 'adExport') {
    try { setMsg('adExportMsg', 'Exporting…'); const json = await PLATFORM.admin.exportAll(); await PLATFORM.download({ filename: `timnas-hub-export-${localDay()}.json`, data: json }); setMsg('adExportMsg', 'Saved. It may contain wellbeing data: store it securely.', 'ok'); }
    catch (err) { setMsg('adExportMsg', err.message, 'err'); }
    return;
  }
  if (t.dataset.adminSave) {
    const uid = t.dataset.adminSave; const u = (S.admin?.users || []).find((x) => x.id === uid); if (!u) return;
    const job = val(`ad-${uid}-job`) || null;
    const want = { display_name: val(`ad-${uid}-name`).trim(), staff_key: val(`ad-${uid}-staff`) || null, support_job: job,
      // V1.34: picking a support job gives the support role as well.
      roles: ROLES.map(([k]) => k).filter((k) => document.getElementById(`ad-${uid}-role-${k}`)?.checked || (k === 'support' && job)),
      titles: EVERY_TITLE.filter((x) => document.getElementById(`ad-${uid}-title-${sid(x)}`)?.checked) };
    try { await PLATFORM.admin.saveUser(uid, want, u); Object.assign(u, want); setMsg(`adMsg-${uid}`, 'Saved. The person sees the change after reloading the page.', 'ok'); }
    catch (err) { setMsg(`adMsg-${uid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.rpFill) { try { const { fid, v } = JSON.parse(t.dataset.rpFill); fillReport(fid, v); if (v.scrim && (blocksOfScrim(v.scrim).length || S.scrims.find((x) => x.id === v.scrim)?.objectives?.length)) render(); } catch { /* malformed chip */ } return; }   // V1.26: show that session's drills
  if (t.dataset.wkDraft) {
    const title = t.dataset.wkDraft; const fid = sid(title);
    try {
      setMsg(`wkMsg-${fid}`, 'Drafting… (5–15 s)');
      const material = { ...weeklyMaterial(weeklyTrend(title, { reports: S.reports, wtags: S.wtags || [], asOf: today() })), MODEL: (await mdWait(title))?.material(title) || [] };
      const out = await PLATFORM.ai.call({ action: 'weekly', title, material });
      // Lines with a number that is not in the trend are left out (the hub checks, not the AI).
      const allowed = new Set(JSON.stringify(material).match(/\d+(\.\d+)?/g) || []);
      const okNum = (s) => (String(s).match(/\d+(\.\d+)?/g) || []).every((n) => allowed.has(n));
      const raw = out.raw || {}; const lines = (raw.lines || []).filter((l) => okNum(l.text));
      S.weekly = { ...(S.weekly || {}), [title]: { headline: okNum(raw.headline) ? raw.headline : '', lines, practise_next: (raw.practise_next || []).filter(okNum), dropped: (raw.lines || []).length - lines.length } };
      S.weeklyOk = { ...(S.weeklyOk || {}), [title]: false }; render();
    } catch (err) { setMsg(`wkMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.wkOk) { S.weeklyOk = { ...(S.weeklyOk || {}), [t.dataset.wkOk]: true }; render(); return; }
  if (t.dataset.wkCopy) {
    const title = t.dataset.wkCopy; const d = S.weekly?.[title]; if (!d) return;
    const txt = [`${title}: ${d.headline}`, ...d.lines.map((l) => `- ${l.text}`), ...(d.practise_next.length ? ['', ...d.practise_next.map((p) => `• ${p}`)] : [])].join('\n');
    try { await navigator.clipboard.writeText(txt); setMsg(`wkMsg-${sid(title)}`, 'Copied.', 'ok'); } catch { setMsg(`wkMsg-${sid(title)}`, 'Copy is blocked here.', 'err'); }
    return;
  }
  if (t.dataset.rpProg) { fillReport(t.dataset.rpProg, { progress: t.dataset.v }); return; }
  if (ldUi().onClick(t)) return;
  if (t.dataset.km) { rowsInput(kmUi().onClick(t)); capUi().typed?.(t); return; }
  // A drill of the model goes into the first free row of the plan being written; nothing is drawn again, so typed text stays.
  if (t.dataset.mdFill) {
    const [title, k, i] = t.dataset.mdFill.split('|'); const fid = sid(title); const b = mdUi()?.block(title, k, Number(i)); if (!b) return; const rows = [0, 1, 2, 3]; const put = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    if (!rows.some((n) => val(`spBn${n}-${fid}`) === b.name)) {
      const n = rows.find((x) => !val(`spBn${x}-${fid}`).trim()); if (n == null) { setMsg(`spMsg-${fid}`, 'All four drill rows are full. Clear one first.', 'err'); return; }
      for (const [x, v] of [['n', b.name], ['m', b.minutes], ['o', b.objective], ['c', b.criterion], ['f', b.factor]]) put(`spB${x}${n}-${fid}`, v); if (!val(`spFo-${fid}`).trim()) put(`spFo-${fid}`, b.objective);
      const more = document.getElementById(`spBn${n}-${fid}`)?.closest('details'); if (more) more.open = true;
    }
    t.classList.add('on'); t.setAttribute('aria-pressed', 'true'); setMsg(`spMsg-${fid}`, 'The drill is in this plan. "Add to plan" saves it.', 'ok'); return;
  }
  if (t.dataset.mdGo || t.dataset.mdDrill || t.dataset.mdLater || t.dataset.mdPick || t.dataset.mrSave || t.dataset.mrOff || t.dataset.mdRoad || t.dataset.vdSave || t.dataset.vdCopy) { const ui = mdUi(); if (ui) await ui.onClick(t); return; }
  if (t.dataset.rpClear) { storeDraft(t.dataset.rpClear, {}); render(); return; }
  if (t.dataset.rpEdit) {
    const r = S.reports.find((x) => x.id === t.dataset.rpEdit); if (!r) return;
    if (S.cap?.[sid(r.title)]?.pending?.fix) { setMsg(`capMsg-${sid(r.title)}`, 'Save or discard the game you are fixing first, then press Edit again.', 'err'); document.getElementById(`capMsg-${sid(r.title)}`)?.scrollIntoView?.({ block: 'center' }); return; }
    // A report that was half typed is set aside while an old one is corrected, and comes back afterwards.
    const fid = sid(r.title); if (!S.rpEdit?.[fid]) (S.rpAside ||= {})[fid] = rpDraft(fid); (S.rpEdit ||= {})[fid] = { ...r, fixesTo: (S.games || []).filter((g) => g.reportId === r.id && g.supersedes).map((g) => String(g.createdAt)).sort().at(-1) || '', momentsIn: [...new Set([...(r.momentsIn || []), ...notesOf(r.id, S.rivals)])] }; storeDraft(fid, reportDraft(r));
    if (location.hash !== `#${REPORT_TAB[r.title]}`) location.hash = REPORT_TAB[r.title]; else render();
    setTimeout(() => document.getElementById(`rpForm-${fid}`)?.scrollIntoView?.({ block: 'start' }), 80); return;
  }
  if (t.dataset.rpEditx) { delete S.rpEdit?.[t.dataset.rpEditx]; draftBack(t.dataset.rpEditx); render(); return; }
  if (t.dataset.rpHist) { S.rpHistFor = t.dataset.rpHist; await loadRpHist(true); render(); return; }
  if (t.dataset.rpHistx) { S.rpHistFor = ''; render(); return; }
  if (t.dataset.compTitle) { S.compTitle = t.dataset.compTitle; render(); return; }
  if (t.dataset.mrOk || t.dataset.mrNo || t.dataset.mrDrop) { await mrClick(t); return; }
  if (t.dataset.rrAdd || t.dataset.rrDel) { rowsClick(t); return; }
  // V1.29: one-tap weakness word into "What failed"; the coach writes the rest of the line.
  if (t.dataset.rpAdd) {
    try { const { fid, k, w } = JSON.parse(t.dataset.rpAdd); const el = document.getElementById(`rp-${fid}-${k}`);
      if (el) { const cur = el.value.trim(); if (!cur.toLowerCase().includes(w.toLowerCase())) el.value = cur ? `${cur}\n${w}: ` : `${w}: `; draftField(el); el.focus(); } } catch { /* malformed chip */ }
    return;
  }
  // V1.29: "Log the result" on a planned session opens its report already set up (partner, format, focus, drills).
  if (t.dataset.rpFromScrim) {
    const x = S.scrims.find((s) => s.id === t.dataset.rpFromScrim); if (!x || !REPORT_TAB[x.title]) return;
    const fid = sid(x.title); if (S.rpEdit?.[fid]) { delete S.rpEdit[fid]; draftBack(fid); }   // an old report open for correction is another report
    const d = rpDraft(fid);
    const base = d.scrim === x.id ? d : (d.by ? { by: d.by } : {});
    storeDraft(fid, { ...base, ...scrimValues(x), date: x.date <= localToday() ? x.date : localToday(), at: new Date().toISOString() });
    location.hash = REPORT_TAB[x.title];
    setTimeout(() => document.getElementById(`rpForm-${fid}`)?.scrollIntoView?.({ block: 'start' }), 80);
    return;
  }
  if (t.dataset.reportSave) {
    const title = t.dataset.reportSave; const fid = sid(title); const g = (k) => val(`rp-${fid}-${k}`);
    // V1.21: a second tap while the first save is still on its way would file the same report twice.
    S.rpSaving ||= {}; if (S.rpSaving[fid]) return;
    S.rpSaving[fid] = true; t.disabled = true; setMsg(`rpMsg-${fid}`, 'Saving…');
    try {
    try {
      const ed = S.rpEdit?.[fid];
      if (ed) {
        const made = scrimReport({ title, date: g('date'), time: g('time'), by: ed.by, partner: g('partner'), partnerLevel: g('level'), format: g('format'), roster: g('roster'), scrimId: ed.scrimId,
          won: g('won'), lost: g('lost'), drawn: g('drawn'), played: g('played'), points: g('points'), avgPlacement: g('avg'), chicken: g('chicken'),
          focus: g('focus'), progress: g('progress'), worked: g('worked'), failed: g('failed'), detail: g('detail'), playerNotes: g('players'), adjust: g('adjust'), vod: g('vod'), minutes: g('min'), effort: g('eff'), prevAdjust: ed.prevAdjust, fixCheck: g('fix'), asOf: localToday(),
          drills: ed.drills || [], rows: rrRows(g('rows')), comp: g('comp') });
        const r = { ...made, id: ed.id, createdAt: ed.createdAt, notes: ed.notes || [], fixesTo: ed.fixesTo, ...(ed.momentsIn?.length ? { momentsIn: ed.momentsIn } : {}), editedAt: new Date().toISOString() };
        if (S.db) await S.db.collection('scrim_reports').doc(r.id).set({ ...r, _edit: true });
        else { (S.rpHist ||= []).push({ record_id: r.id, at: r.editedAt, editor_name: HUB_USER?.name || meName(), before: ed, after: r }); }
        const i = S.reports.findIndex((x) => x.id === r.id); if (i >= 0) S.reports[i] = r;
        settled();
        delete S.rpEdit[fid]; draftBack(fid); await loadRpHist(true);
        (S.rpDone ||= {})[fid] = { text: 'Changes saved. The old version is in the edit history.', at: Date.now() };
        render(); setMsg(`rpMsg-${fid}`, S.rpDone[fid].text, 'ok');
        return;
      }
      const fromGames = capUi().beforeSave(title, fid);
      if (logMode(title) && !fromGames) throw new Error('Add at least one game under Games (Scrim Log) before saving.');
      if (fromGames) fillReport(fid, { won: String(fromGames.won), lost: String(fromGames.lost) });
      // V1.16 one form: on the website the report is also the session's daily report. Without a planned
      // session, a new (completed) session is created and linked, so the report needs its id up front.
      const asDaily = !!HUB_USER && canWriteSession(HUB_USER, title);
      const newSession = asDaily && !g('scrim') ? `SC-${String(g('date')).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6)}` : '';
      const r = scrimReport({ title, date: g('date'), time: g('time'), by: g('by'), partner: g('partner'), partnerLevel: g('level'), format: g('format'), roster: g('roster'), scrimId: g('scrim') || newSession,
        won: g('won'), lost: g('lost'), drawn: g('drawn'), played: g('played'), points: g('points'), avgPlacement: g('avg'), chicken: g('chicken'),
        focus: g('focus'), progress: g('progress'), worked: g('worked'), failed: g('failed'), detail: g('detail'), playerNotes: g('players'), adjust: g('adjust'), vod: g('vod'), minutes: g('min'), effort: g('eff'), prevAdjust: g('prevadj'), fixCheck: g('fix'), asOf: localToday(),
        drills: drillResults(blocksOfScrim(g('scrim')), [0, 1, 2, 3].map((i) => g(`dr${i}`))), rows: rrRows(g('rows')), comp: g('comp') });
      const hadBadges = titleBadges(title);   // V1.59: what this report earns
      // Closing a planned session here avoids typing the same result twice.
      const sc = r.scrimId ? S.scrims.find((x) => x.id === r.scrimId && x.status === 'planned') : null;
      const per = {}; (sc?.objectives || []).slice(0, 4).forEach((oid, i) => { const v = g(`ob${i}`); if (OBJ_RESULTS.includes(v)) per[oid] = { result: v, measure: g(`obv${i}`) }; });
      const done = sc ? completeScrim(sc, { score: resultText(r.result), notes: r.worked || r.failed, by: r.by, matchIds: [], perObjective: per }) : null;
      const objSessions = Object.entries(per).map(([oid, x]) => { const o = S.cycle.find((y) => y.id === oid); return o ? logSession(o, { owner: r.by, date: r.date, execution: 'as-planned', result: x.result, measure: x.measure, context: { opponent: sc.partner, mirrors: sc.mirrors, scrimId: sc.id, reportId: r.id }, notes: r.adjust }) : null; }).filter(Boolean);
      const daily = asDaily && (done || newSession) ? sessionFromReport(r, resultText(r.result), HUB_USER, { session: done, id: newSession, today: localToday() }) : null;
      const session = daily || done;
      if (S.db) {
        await S.db.collection('scrim_reports').doc(r.id).set(r);
        if (session) {
          try { await S.db.collection('scrims').doc(session.id).set(session); }
          catch (err) { render(); return setMsg(`rpMsg-${fid}`, `Report saved, but its daily session was not (${err.message}). Log it under Daily sessions if needed.`, 'err'); }
        }
      } else { S.reports.push(r); if (done) Object.assign(sc, done); }
      let objErr = ''; for (const o of objSessions) { try { await saveObj(o); } catch (err) { objErr = err.message; } }   // said at the end: the games below still have to be saved
      const nGames = (S.cap?.[fid]?.ready || []).length + (readGameOf(title) ? mrState(fid).ready.length : 0);
      if (FEAT.coachAi) coUi().autoTag(r);   // V1.20: weakness labels in the background (one small AI call)
      try { await mrAfterSave(title, fid, r); } catch (err) { render(); return setMsg(`rpMsg-${fid}`, `Report saved, but its screenshot results were not (${err.message}).`, 'err'); }
      try { await capUi().afterSave(title, fid, r); } catch (err) { render(); return setMsg(`rpMsg-${fid}`, `Report saved, but its games were not (${err.message}). They are kept on this device: use "Retry saving games" under Games.`, 'err'); }
      const keep = Object.fromEntries(RP_KEEP_AFTER_SAVE.map((k) => [k, g(k)]).filter(([, v]) => v));
      storeDraft(fid, { ...keep, at: new Date().toISOString() });
      (S.rpLast ||= {})[fid] = r;   // V1.42: "Copy for WhatsApp" sends this one
      {   // V1.59 the streak line beside the saved message
        const n = streak(titleDaySet(title, r.date), localToday()).n; const got = newlyEarned(hadBadges, titleBadges(title, S.reports.some((x) => x.id === r.id) ? null : r.date));
        (S.rpStreak ||= {})[fid] = { at: Date.now(), text: [`🔥 ${TL(`${SHORT[title] || title}: day ${n} in a row`, `${SHORT[title] || title}: hari ke-${n} berturut-turut`)}`, ...got.map((b) => `${TL('New milestone', 'Lencana baru')}: ${b.label[S.lang === 'id' ? 'id' : 'en']} 🎉`)].join(' · ') };
      }
      render(); setMsg(`rpMsg-${fid}`, `Report saved (${resultText(r.result)} vs ${r.partner}${nGames ? `, ${nGames} game${nGames > 1 ? 's' : ''}${logMode(title) ? '' : ' with stats'}` : ''})${daily ? '; it is also the daily report, with your next action due tomorrow' : ''}. Next partner? The setup is kept.`, 'ok');
      if (objErr) setMsg(`rpMsg-${fid}`, `Report saved, but an objective result was not (${objErr}).`, 'err');
    } catch (err) { setMsg(`rpMsg-${fid}`, err.message, 'err'); markInvalid(fid, err.message); }
    } finally { S.rpSaving[fid] = false; t.disabled = false; }
    return;
  }
  if (t.dataset.rpWa) {
    const fid = t.dataset.rpWa; const last = S.rpLast?.[fid]; if (!last) return;
    const r = S.reports.find((x) => x.id === last.id) || last;   // as it stands now: a game may have been fixed or the report edited since
    try { await navigator.clipboard.writeText(reportWhatsApp(r, S.lang)); setMsg(`rpMsg-${fid}`, "Copied: paste it in the team's WhatsApp group.", 'ok'); }
    catch { setMsg(`rpMsg-${fid}`, 'Copy did not work on this device.', 'err'); }
    return;
  }
  if (t.dataset.reportNote) {
    const rid = t.dataset.reportNote; const r = S.reports.find((x) => x.id === rid); if (!r) return;
    try {
      const n = reportNote(r, { text: val(`rpN-${rid}`), by: meName() || S.me });
      if (S.db) await S.db.collection('scrim_reports').doc(rid).set(n); else Object.assign(r, n);
      render();
    } catch (err) { setMsg(`rpNMsg-${rid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.scrimlogCsv) {
    const ti = t.dataset.scrimlogCsv; const msgId = `rpCsvMsg-${sid(ti)}`;
    try {
      const games = latestGames((S.games || []).filter((g) => g.title === ti));
      if (!games.length) throw new Error('No confirmed games yet.');
      const dl = await window.claude?.use?.('downloads'); if (!dl) throw new Error('Downloads are not available in this view; copy the day cards instead.');
      await dl.save({ filename: `scrim-log-${sid(ti).toLowerCase()}-${localToday()}.csv`, data: scrimLogCsv(games, S.reports.filter((r) => r.title === ti), { bom: true }) });
      setMsg(msgId, `Saved (${games.length} game${games.length === 1 ? '' : 's'}).`, 'ok');
    } catch (err) { setMsg(msgId, err.code === 'declined' ? 'Download cancelled.' : err.message, err.code === 'declined' ? '' : 'err'); }
    return;
  }
  if (id === 'ovCsv') {
    try {
      const dl = await window.claude?.use?.('downloads'); if (!dl) throw new Error('Downloads are not available in this view.');
      await dl.save({ filename: `main-dashboard-${today()}.xlsx`, data: (await XL.wait()).makeXlsx([overviewSheet()]) }); setMsg('ovCsvMsg', 'Saved.', 'ok');
    } catch (err) { setMsg('ovCsvMsg', err.code === 'declined' ? 'Download cancelled.' : err.message, err.code === 'declined' ? '' : 'err'); }
    return;
  }
  if (t.dataset.reportXlsx) {
    const ti = t.dataset.reportXlsx; const msgId = ti === '*' ? 'rpCsvMsg-all' : `rpCsvMsg-${sid(ti)}`;
    try {
      const rows = S.reports.filter((r) => (ti === '*' ? titleVisible(r.title) : r.title === ti));
      if (!rows.length) throw new Error('No reports yet.');
      const dl = await window.claude?.use?.('downloads'); if (!dl) throw new Error('Downloads are not available in this view; copy the day cards instead.');
      const data = (await XL.wait()).makeXlsx(reportsSheets(rows, { titles: ti === '*' ? PQ_ORDER : [ti], asOf: localToday() }));
      await dl.save({ filename: `scrim-reports-${ti === '*' ? 'all-titles' : sid(ti).toLowerCase()}-${localToday()}.xlsx`, data }); setMsg(msgId, `Saved (${rows.length} report${rows.length === 1 ? '' : 's'}).`, 'ok');
    } catch (err) { setMsg(msgId, err.code === 'declined' ? 'Download cancelled.' : err.message, err.code === 'declined' ? '' : 'err'); }
    return;
  }
  if (t.dataset.reportCsv) {
    const ti = t.dataset.reportCsv; const msgId = ti === '*' ? 'rpCsvMsg-all' : `rpCsvMsg-${sid(ti)}`;
    try {
      const rows = S.reports.filter((r) => ti === '*' || r.title === ti);
      const dl = await window.claude?.use?.('downloads'); if (!dl) throw new Error('Downloads are not available in this view; copy the day cards instead.');
      await dl.save({ filename: `scrim-reports-${ti === '*' ? 'all-titles' : sid(ti).toLowerCase()}-${localToday()}.csv`, data: reportsCsv(rows, { bom: true }) }); setMsg(msgId, `Saved (${rows.length} report${rows.length === 1 ? '' : 's'}).`, 'ok');
    } catch (err) { setMsg(msgId, err.code === 'declined' ? 'Download cancelled.' : err.message, err.code === 'declined' ? '' : 'err'); }
    return;
  }
  if (t.dataset.planSuggest) {
    const title = t.dataset.planSuggest; const fid = sid(title);
    try {
      setMsg(`psMsg-${fid}`, 'Thinking… (10–20 s)');
      const reports = S.reports.filter((r) => r.title === title).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 10)
        .map((r) => ({ id: r.id, date: r.date, partner: r.partner, result: resultText(r.result), focus: r.focus, progress: r.progress, worked: r.worked, failed: r.failed, adjust: r.adjust, prevAdjust: r.prevAdjust || '', fixCheck: r.fixCheck || '' }));
      // V1.65: the gaps the title's model sees come first; the AI function takes eight findings.
      const gaps = (await mdWait(title))?.gaps(title) || [];
      const findings = [...gaps, ...(S.findings || []).filter((x) => x.title === title && x.status !== 'wrong').slice(gaps.length - 8).map((x) => ({ id: x.id, claim: x.claim, status: x.status }))];
      const objectives = S.cycle.filter((o) => o.title === title && ['accepted', 'modified'].includes(o.status)).map((o) => o.rec.problem);
      // V1.26: unfixed adjustments, recurring weaknesses and VOD themes, so the AI can propose timed drills.
      const material = planMaterial(title, { reports: S.reports, wtags: S.wtags || [], vods: S.vods, asOf: today() });
      const out = await PLATFORM.ai.call({ action: 'plan', title, reports, findings, objectives, material });
      S.planSug = { ...(S.planSug || {}), [title]: out.raw }; render();
    } catch (err) { setMsg(`psMsg-${fid}`, `${err.message}`, 'err'); }
    return;
  }
  if (t.dataset.planUse) {
    const title = t.dataset.planUse; const fid = sid(title); const sug = S.planSug?.[title]; if (!sug) return;
    // V1.26: the suggested timed drills go into the drill rows (editable) before the coach adds the session.
    if (Array.isArray(sug.blocks) && sug.blocks.length) { S.planBlocks = { ...(S.planBlocks || {}), [fid]: sug.blocks.slice(0, MAX_BLOCKS).map((b) => ({ name: b.name, minutes: b.minutes, objective: b.objective, criterion: b.criterion })) }; render(); }
    const put = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    put(`spFo-${fid}`, sug.focus); put(`spDr-${fid}`, sug.drill); put(`spMe-${fid}`, sug.measure);
    document.getElementById(`spFo-${fid}`)?.scrollIntoView?.({ block: 'center' }); setMsg(`spMsg-${fid}`, 'Suggestion copied into the plan: pick the date and partner, then "Add to plan".', 'ok');
    return;
  }
  if (t.dataset.scrimPlan) {
    const title = t.dataset.scrimPlan; const fid = sid(title);
    try {
      const objectives = [...document.querySelectorAll(`input[name="spObj-${fid}"]:checked`)].map((x) => x.value);
      const sc = planScrim({ title, date: val(`spD-${fid}`), time: val(`spTm-${fid}`), kind: val(`spK-${fid}`), format: val(`spF-${fid}`), partner: val(`spP-${fid}`), partnerLevel: val(`spL-${fid}`), mirrors: val(`spMi-${fid}`), owner: val(`spO-${fid}`), focus: val(`spFo-${fid}`), drill: val(`spDr-${fid}`), measure: val(`spMe-${fid}`), objectives, blocks: readBlocks(fid) });
      t.disabled = true; setMsg(`spMsg-${fid}`, 'Saving…');   // a second tap would plan it twice
      if (S.db) await S.db.collection('scrims').doc(sc.id).set(sc); else S.scrims.push(sc);
      // V1.27: the AI suggested drills and the coach changed them before adding the session: keep the before / after.
      const sugB = S.planSug?.[title]?.blocks || []; const show = (bs) => bs.map((b) => `${b.name} ${b.minutes}m (${b.criterion})`).join(' | ');
      const ed = S.planBlocks?.[fid] && sugB.length ? aiEdit({ title, feature: 'plan', ref: `${title}|${S.planSug[title].focus || ''}`.slice(0, 120), before: show(sugB), after: show(sc.blocks), by: meName() || S.me }) : null;
      if (ed) { if (S.db) await S.db.collection('rivals').doc(ed.id).set(ed); else S.rivals.push(ed); }
      if (S.planBlocks) delete S.planBlocks[fid];
      render();
    } catch (err) { t.disabled = false; setMsg(`spMsg-${fid}`, err.message, 'err'); }
    return;
  }
  if (t.dataset.scrimDone || t.dataset.scrimCancel) {
    const sid2 = t.dataset.scrimDone || t.dataset.scrimCancel; const sc = S.scrims.find((x) => x.id === sid2); if (!sc) return;
    try {
      const cancelled = !!t.dataset.scrimCancel;
      const per = {};
      for (const oid of sc.objectives) { const r = val(`scR-${sid2}-${oid}`); if (r) per[oid] = { result: r, measure: val(`scV-${sid2}-${oid}`) }; }
      const done = completeScrim(sc, { cancelled, cancelledWhy: cancelled ? (val(`scN-${sid2}`) || 'not given') : '', score: cancelled ? '' : val(`scS-${sid2}`), matchIds: val(`scM-${sid2}`).split(',').map((x) => x.trim()).filter(Boolean), notes: val(`scN-${sid2}`), by: val(`scB-${sid2}`) || HUB_USER?.name || meName(), perObjective: per });
      // Each objective result becomes a coaching-cycle session linked to this scrim.
      const updated = [];
      for (const [oid, r] of Object.entries(per)) {
        const o = S.cycle.find((x) => x.id === oid); if (!o) continue;
        updated.push(logSession(o, { owner: done.result.by, date: sc.date, execution: 'as-planned', result: r.result, measure: r.measure, context: { opponent: sc.partner, mirrors: sc.mirrors, scrimId: sc.id }, notes: done.result.notes }));
      }
      if (S.db) await S.db.collection('scrims').doc(sc.id).set(done); else Object.assign(sc, done);
      for (const o of updated) await saveObj(o);
      render();
    } catch (err) { setMsg(`scMsg-${sid2}`, err.message, 'err'); }
    return;
  }
  if (id === 'obSave') {
    try {
      const title = val('obT');
      const ev = staffObservation({ title, observation: val('obO'), source: val('obSrc'), kind: val('obK'), n: val('obN'), context: val('obC'), by: val('obBy') });
      if (!val('obD').trim() || !val('obS').trim()) throw new Error('Add a proposed drill and a measurable success criterion.');
      const rec = recommendationRecord({ problem: val('obO').trim(), drill: val('obD').trim(), success: val('obS').trim(), explanation: `Staff observation (${ev.kind}) from ${ev.source}.`, priority: 2, confidence: ev.confidence, area: 'staff', findings: [ev.id] }, [ev]);
      await saveObj(propose(rec, { title, by: val('obBy').trim(), rulesSnapshot: snapshot(S.rules, title === 'PUBG Mobile' ? ['pubgm-scoring'] : title === 'Dota 2' ? ['dota-patch'] : []) }));
      render(); setMsg('obMsg', `Sent to ${owner(title).name} for review.`, 'ok');
    } catch (err) { setMsg('obMsg', err.message, 'err'); }
  }
  if (id === 'wRSave') {
    const box = document.getElementById('wR'); let list;
    if (S.db) { try { const doc = S.db.doc('config/roster'); const now = doc.get ? (await doc.get()).data()?.roster?.[S.wellTitle] : null; list = mergeNames(cleanNames(box.dataset.base ?? box.defaultValue), cleanNames(box.value), now || S.roster[S.wellTitle] || []); await S.db.doc('config/roster').set({ roster: { [S.wellTitle]: list } }); } catch (err) { return setMsg('wRMsg', `Not saved (${err.code || err.message}).`, 'err'); } }
    S.roster = { ...S.roster, [S.wellTitle]: list || cleanNames(box.value) };
    render(); setMsg('wRMsg', 'Saved.', 'ok');
  }
  if (id === 'ciSave') {
    try {
      const c = checkin({ player: val('ciP'), title: S.wellTitle, date: val('ciD'), sleepH: val('ciH'), by: val('ciBy'), ...Object.fromEntries(ITEMS.map((k) => [k, val(`ci-${k}`)])) });
      if (S.db) await S.db.collection('wellbeing_checkins').doc(`${c.date}_${c.title}_${c.player}`.replace(/[^A-Za-z0-9_\-.]/g, '_')).set(c);
      else { S.well.checkins = S.well.checkins.filter((x) => !(x.player === c.player && x.date === c.date)); S.well.checkins.push(c); }
      const ps = S.roster[S.wellTitle] || []; const next = ps[ps.indexOf(c.player) + 1]; const day = val('ciD'); const same = val('ciP') === c.player; render(); if ($('#ciP') && same) $('#ciP').value = next || c.player; if ($('#ciD')) $('#ciD').value = day;
      setMsg('ciMsg', `Saved ${c.player}, wellness ${c.wellness}/25.`, 'ok');
    } catch (err) { setMsg('ciMsg', err.code === 'permission_denied' || /permission|not_granted/.test(err.code || '') ? 'Only editors can save wellbeing records.' : err.message, 'err'); }
  }
  if (id === 'slSave') {
    try {
      const x = loadSession({ player: val('slP'), title: S.wellTitle, date: val('slD'), kind: val('slK'), minutes: val('slM'), rpe: val('slR') });
      if (S.db) await S.db.collection('wellbeing_load').add(x); else S.well.loads.push(x);
      const ps = S.roster[S.wellTitle] || []; const next = ps[ps.indexOf(x.player) + 1]; const day = val('slD'); const kind = val('slK'); const same = val('slP') === x.player; render(); if ($('#slP') && same) $('#slP').value = next || x.player; if ($('#slD')) { $('#slD').value = day; $('#slK').value = kind; }
      setMsg('slMsg', `Saved ${x.load} AU for ${x.player}.`, 'ok');
    } catch (err) { setMsg('slMsg', err.message, 'err'); }
  }
  if (id === 'exportBtn') {
    const box = $('#exportBox'); const ops = assertOperational(S.cycle, 'export');
    box.value = JSON.stringify({ exported: new Date().toISOString(), origin: 'operational', rules: S.rules.map(({ id: i, version, status }) => ({ id: i, version, status })), objectives: ops }, null, 2); box.hidden = false; box.select();
  }
}
// A button action (save, add, tick) redraws its own form fresh and leaves other half-typed text alone. Any other redraw — a colleague's save
// arriving from the shared database, a filter, the language switch — keeps what is being typed.
const KEEPS = ['compSort', 'trWeeks', 'mtFitOk', 'wkOk', 'rpHist', 'rpHistx', 'rpFill', 'rpProg', 'rpAdd', 'capMic', 'mrOff', 'mdPick', 'mdDrill', 'mdRoad', 'ds', 'dsOpen', 'dsClose', 'dsSave', 'net', 'mdayEdit', 'mdayAgain', 'mdayNote', 'mdayShut', 'mdaySave', 'mdayOff', 'mdayNotesave', 'wmResult', 'plMark', 'plAllpresent', 'plSaveatt', 'plAddconf', 'plDelconf'];
document.addEventListener('change', () => { CHANGING = true; setTimeout(() => { CHANGING = false; }, 0); }, true); window.addEventListener('change', () => { CHANGING = false; });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); const who = { ciSave: ['ciP', 'ciD'], slSave: ['slP', 'slD', 'slK'] }[b?.id];   // the next player may be saved while the first is on its way
  const what = who ? [b.id, ...who.map(val)].join('|') : b ? b.id || JSON.stringify(b.dataset) : '';
  if (b && RUNNING.some((x) => (x.b === b && !who) || (!x.drew && what !== '{}' && x.what === what))) return;   // a second tap while the first is still being saved would save twice
  const run = { b, what, writes: WRITES, at: b ? place(b) : '', keep: !b || ['langBtn', 'modeBtn'].includes(b.id) || KEEPS.some((k) => k in b.dataset) }; if (!run.keep && $('#main')) run.own = ownForm(b, $('#main'));
  PRESSED = b ? focusMark(document) : null; RUNNING.push(run);
  try { run.now = true; let work; try { work = onClick(e); } finally { run.now = false; } await work; } finally {
    // Another button was pressed meanwhile, or only the shared database drew the page: the form that was saved is still full.
    const again = !run.keep && run.own && !run.failed && (DREW || (run.live && WRITES !== run.writes && !run.drew));
    RUNNING.splice(RUNNING.indexOf(run), 1);
    if (again) { const rest = RUNNING.splice(0); RUNNING.push(run); const said = [...MSGS]; try { render(); } finally { RUNNING.splice(0, RUNNING.length, ...rest); } for (const [id, x] of said) MSGS.set(id, x); restoreMsgs(); }
    if (!RUNNING.length) PRESSED = null;
  }
});
// A sparring partner filled in from the plan or the last report: a tap selects it, so typing replaces it.
document.addEventListener('focusin', (e) => { if (/^rp-.+-partner$/.test(e.target?.id || '') && e.target.value && e.target.value === e.target.defaultValue) e.target.select(); });
document.addEventListener('pointerover', (e) => showDay(e.target));   // mouse and touch: the caption of a chart follows the day
for (const ev of ['input', 'change']) document.addEventListener(ev, (e) => { mmssInput(e.target); capDupInput(e.target); draftField(e.target); rowsInput(kmUi().onInput(e.target) || e.target); supUi().onInput(e.target); rvUi().onInput(e.target); wsUi().onInput(e.target); if (/^gn[A-Z]/.test(e.target?.id || '') && val('tsM')) S.tourMatch = val('tsM'); if (e.target?.closest?.('.ld')) ldUi().sync(); if (ev === 'change') capUi().typed?.(e.target); });

// V1.47 Ask AI: screenshots are read by the hub's screenshot reader first (result screen, or draft screen), then go
// with the next question as S1, S2… The AI answers from what was read, not from the picture itself.
document.addEventListener('change', async (e) => {
  const title = e.target.dataset?.askShot; if (!title) return;
  const b = brainState(title); const fid = sid(title); const files = [...(e.target.files || [])].slice(0, 4);
  for (const [k, f] of files.entries()) {
    try {
      setMsg(`brMsg-${fid}`, `Reading screenshot ${k + 1} of ${files.length}… (10–20 s)`);
      const image = await capUiReal().prepImage(f);
      let out = await PLATFORM.ai.call({ action: 'scoreboard', title, day: today(), image }); let kind = 'result screen';
      if (out.raw?.screen_kind === 'draft_or_loading') { out = await PLATFORM.ai.call({ action: 'draft', title, day: today(), image }); kind = 'draft screen'; }
      b.shots = [...(b.shots || []), shotMaterial((b.shots || []).length + 1, kind, out.raw)];
    } catch (err) { setMsg(`brMsg-${fid}`, `Screenshot ${k + 1}: ${err.message}`, 'err'); render(); return; }
  }
  render(); setMsg(`brMsg-${fid}`, `${files.length} screenshot(s) read. Ask your question.`, 'ok');
});
document.addEventListener('change', (e) => {
  if (rvUi().onChange(e.target) || wsUi().onChange(e.target)) return;
  if (e.target.dataset?.mdOpp || e.target.dataset?.mdRoad) { mdUi()?.onChange(e.target); return; }
  // V1.27 Brainstorm purpose and opponent.
  if (e.target.dataset?.brPurpose || e.target.dataset?.brNation) {
    const b = brainState(e.target.dataset.brPurpose || e.target.dataset.brNation);
    if (e.target.dataset.brPurpose) b.purpose = e.target.value; else b.nation = e.target.value;
    render(); return;
  }
  // V1.26: picking the planned session in a report shows its drills.
  if (/^rp-.+-scrim$/.test(e.target.id || '')) { draftField(e.target); render(); return; }
  // V1.25 Live scouting selectors.
  if (['scT', 'scN', 'scM', 'scW'].includes(e.target.id)) {
    S.sc ||= {}; const v = e.target.value;
    if (e.target.id === 'scT') { S.sc.title = v; S.sc.matchId = ''; S.sc.nation = ''; }
    if (e.target.id === 'scN') { S.sc.nation = v; S.sc.matchId = ''; }
    if (e.target.id === 'scM') { S.sc.matchId = v; const m = (S.wecMatches || []).find((x) => x.id === v); if (m && fieldOf(S.sc.title, S.rivals).all.includes(m.opponent)) S.sc.nation = m.opponent; }
    if (e.target.id === 'scW') { S.sc.watch = v; return; }
    another(/^sc[NMKP]/); return;   // the lists follow what was chosen; a note being typed stays

  }
  if (e.target.dataset?.drBookopp || e.target.dataset?.drCsvfile) { drUi()?.onChange(e); return; }
  if (e.target.dataset?.plPickday) { plUi().onChange(e); return; }
  if (e.target.dataset?.coBrFile) { coUi().onChange(e); return; }
  if (e.target.dataset?.mrFile) { const title = e.target.dataset.mrFile; const files = [...(e.target.files || [])]; if (files.length) mrRead(title, files).catch((err) => { render(); setMsg(`mrMsg-${sid(title)}`, err.message, 'err'); }); return; }
  if (e.target.dataset?.capShot || e.target.dataset?.capDraft || e.target.dataset?.capReplay || e.target.dataset?.capMore || e.target.dataset?.patPeriod) { capUi().onChange(e); return; }
  const id = e.target.id;
  if (id === 'meSel') { S.me = e.target.value; try { localStorage.setItem('hub-me', S.me); } catch { /* per-viewer convenience only */ } render(); }
  if (id === 'wT') { S.wellTitle = e.target.value; another(/./); }
  if (id === 'rdT') { S.rd.title = e.target.value; another(/./); }
  if (id === 'rdD') { S.rd.date = e.target.value || today(); render(); }
  if (id === 'crT') { S.crTitle = e.target.value; S.crNation = 'All'; another(/^nr/); }
  if (id === 'crN') { S.crNation = e.target.value; render(); }
  // Another opponent is another record: what stood in the card's form belongs to the first one.
  if (id === 'ocT' || id === 'ocN') { if (id === 'ocT') S.ocTitle = e.target.value; else S.ocNation = e.target.value; another(/^oc/); }
  if (id === 'cnN') { S.compNation = e.target.value; render(); }
  if (id === 'tourT') { S.tourTitle = e.target.value; another(/^(rb|wm|wr[RS]-|g[nf])/); }
  if (id === 'wmE') { S.tourEvent = e.target.value; another(/^wm/); }
  if (id === 'tsM') { S.tourMatch = e.target.value; another(/^(tsM$|g[nf])/); }
  if (id === 'plT') { S.planTitle = e.target.value; S.planPlayer = null; location.hash = athleteLink(e.target.value, (S.roster[e.target.value] || [])[0] || ''); }
  if (id === 'pqDays') { S.pqDays = Number(e.target.value) || 7; render(); }
  if (id === 'wD') { S.wellDate = e.target.value; another(/^(?!wR)/); }
  if (id === 'dFirst') { S.draft.firstUs = e.target.value === 'us'; S.draft.steps = []; render(); }
  if (id === 'dOpp') { S.draft.opp = e.target.value; render(); }
  if (id === 'mSel') { S.selMatch = +e.target.value; S.importReport = null; render(); }
  if (id === 'nSel') { S.selNation = e.target.value; render(); }
  if (id === 'pTeam') { S.pubgm.team = e.target.value; render(); }
  if (id === 'mSplit') { S.splitDate = e.target.value; render(); }
  if (id === 'mFile') { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => doImport(String(r.result), `OpenDota JSON file ${f.name}`); r.readAsText(f); }
  if (id === 'lMatchFile' || id === 'lFightFile') { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { (id === 'lMatchFile' ? $('#lMatches') : $('#lFights')).value = r.result; }; r.readAsText(f); }
});
document.addEventListener('keydown', (e) => {
  // Something drawn that works as a button (the points of the pain map) answers to Enter and the space bar like one.
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"]:not(button)')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return; }
  if (capEnter(e)) return; if (e.key === 'Enter' && e.target.id === 'dHero') $('#dLock')?.click(); else if (/^drHero$|^drDrillHero$/.test(e.target.id)) drUi()?.onKey(e); });
window.addEventListener('hashchange', render); keepPlaces(window); dropBroken(document);
// Forms are read by the hub, never sent by the browser: Enter in a field must not load the page again and lose what is
// typed. (An onsubmit attribute would not do: the website's security rules block handlers written into the page.)
document.addEventListener('submit', (e) => e.preventDefault(), true);
if (HUB_USER) {
  DAILY = dailySessionsUi({ S, user: HUB_USER, owners: PLATFORM.actionOwners,
    titles: WEC_TITLES.map((t) => t.id), titleVisible, esc, params: viewParams, render, setMsg, reportTab: REPORT_TAB });
  document.addEventListener('submit', DAILY.submit);
}
if (restricted() && HUB_USER.titles[0]) { S.ocTitle = HUB_USER.titles[0]; S.tourTitle = HUB_USER.titles[0]; }
if (restricted() && HUB_USER.titles[0] && (!location.hash || location.hash === '#')) history.replaceState(null, '', `#${REPORT_TAB[HUB_USER.titles[0]]}`);
// V1.19: Leadership (Ketua BTN, Dewan Pengawas) land on the Main dashboard.
if (LEADERSHIP_ONLY && (!location.hash || location.hash === '#')) history.replaceState(null, '', '#overview');
if (SUPPORT_ONLY && (!location.hash || location.hash === '#' || location.hash === '#today' || location.hash === '#overview')) history.replaceState(null, '', '#support');
render();
initCaps();
// V1.64 when the page has been in use for a while: fetch quietly what this person opens later, so that it is there at once
// and also after an update of the hub. Not on a phone that is set to save data.
if (PLATFORM?.warm && !navigator.connection?.saveData) setTimeout(() => {
  if (FEAT.donny && HUB_USER?.canWellbeing) DN.warm();
  if (TITLE_COACH && HUB_USER?.titles.some(isScrimLog)) capUi().warm?.();
  if (!SUPPORT_ONLY) MD.warm(); GD.warm();
}, 20000);
