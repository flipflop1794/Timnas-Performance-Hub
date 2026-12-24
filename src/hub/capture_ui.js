// V1.13 screens: game capture from screenshots (with the confirm screen), the debrief dump, the
// Patterns tab (hub-computed facts + AI findings) and the player stat trail. The AI is reached only
// through the website's platform hook (PLATFORM.ai), so the Claude-artifact build and the tests run
// without it: every AI step has a by-hand path.
import { gameMoments } from '../core/moments.js';
import { dayAt } from '../core/dates.js';
import { DATA } from './data.gen.js';
import { heroIndex, gameOf, proposeGame, proposeDraft, confirmGame, blankGame, gameToProposal, mergeGames, heroesFromDraft, heroChoices, heroMemory, playerHeroes, findDuplicate, STAT_DEFS, SIDE_LABEL, MAP_SIDES, durationText, parseDuration, formatDurationInput, latestGames, gamesResult, extractionAccuracy, learnAliases } from '../core/capture.js';
import { checkDebriefInput, checkDebriefSplit } from '../core/debrief.js';
import { checkRecap } from '../core/recap.js';
import { tr, translateDom, translateLive, addTexts, pluralDom } from './i18n.js';
// The boxes of the report form, as the coach reads them (a warning names the box it is about).
const FLAG_LABEL = { focus: 'Focus', worked: 'What worked', failed: 'What failed', adjust: 'Change for next time', players: 'Player notes', notes: 'Player notes', detail: 'Detail' };
// V1.52: what a recap looks like, per title (the placeholder of the paste box).
const RECAP_EXAMPLE = {
  'Dota 2': 'e.g. Scrim vs Team X, menang 2-1. Game 1 radiant menang, game 2 dire kalah, game 3 radiant menang. Draft game 2 kurang lane dominator. Next: latihan smoke timing sebelum Roshan.',
  MLBB: 'e.g. Scrim vs Team X jam 2. Draft bagus, rotasi early ke turtle cepat. Lord fight masih telat. Next: set up vision sebelum lord.',
  'MLBB Women': 'e.g. Scrim vs Team X jam 2. Draft bagus, rotasi early ke turtle cepat. Lord fight masih telat. Next: set up vision sebelum lord.',
  'PUBG Mobile': 'e.g. Scrim lobby Team X. Match 1 Erangel #3 8 kill, match 2 Miramar #11 2 kill, match 3 Erangel #1 12 kill. Drop Pochinki contested, rotasi telat di zona 4. Next: fallback drop.',
  eFootball: 'e.g. Sparring vs Team X: 2-1, 0-1, 1-1 menang penalti 4-3. Formasi 4-2-3-1. Kebobolan dari set piece. Next: latihan bertahan corner.',
  CS2: 'e.g. Scrim vs Team X. Mirage 13-9 (CT 8), Inferno 10-13. Utility B site telat, retake bagus. Next: default T side Inferno.',
  'CS2 Women': 'e.g. Scrim vs Team X. Mirage 13-9 (CT 8), Inferno 10-13. Utility B site telat, retake bagus. Next: default T side Inferno.',
};
import { facts, checkFindings, findingRecord, markFinding, statTrail, digestPayload, MIN_SAMPLE, standInRecord, statGoalProgress } from '../core/patterns.js';
import { GAME_SIDES, LIMITS } from '../../supabase/functions/_shared/scrim_spec.js';
import { isScrimLog, PICK_ORDER, PICK_ORDER_LABEL, MLBB_MAPS, MAX_BANS, NOTES_MAX } from '../core/scrim_log.js';
import { scannerGame, applyLocalScan, sameReviewedResult } from '../core/scrim_log_ocr.js';
import { referenceSet } from '../core/hero_icons.js';
import { lazyPart } from './lazy.js';
import { heroKey } from './hero_pic.js';
import { choice, quickHtml, tapChoice, tapHero, syncQuick } from './quick_pick.js';

const HEROES = {
  mlbb: heroIndex(DATA.mlbbHeroes),
  dota: heroIndex(DATA.heroesCsv.trim().split(/\r?\n/).slice(1).map((l) => ({ name: l.split(',')[1] }))),
};
const inLang = (text) => (document.documentElement.lang === 'id' ? tr(text) ?? text : text);   // for text written while someone types
export const heroesFor = (title) => HEROES[gameOf(title)] || null;
// V1.39: on the Scrim Log game screen, a hero used twice (bans and picks of both teams) or a player on two
// rows is marked at once; confirming still refuses it.
export function capDupInput(el) {
  const box = el?.closest?.('.capedit'); if (!box || !/^c[gb]-/.test(el.id || '')) return;
  const mark = (inputs, normalize) => {
    const seen = new Map(); let n = 0;
    for (const i of inputs) { const k = normalize(i.value); if (k) seen.set(k, (seen.get(k) || 0) + 1); }
    for (const i of inputs) {
      const k = normalize(i.value); const dup = !!k && seen.get(k) > 1;
      i.setCustomValidity(dup ? inLang('This selection is already used in this game.') : '');
      i.classList.toggle('dup', dup); if (dup) { i.setAttribute('aria-invalid', 'true'); n++; } else if (!i.classList.contains('flag')) i.removeAttribute('aria-invalid');
    }
    return n;
  };
  const normalize = (text) => text.trim().toLowerCase();
  const heroes = mark([...box.querySelectorAll('input[list^="capHeroes-"]')], (text) => normalize(HEROES.mlbb.find(text) || text));
  const players = mark([...box.querySelectorAll('input[list^="capPlayers-"]')], normalize);
  const msg = box.querySelector('[data-cap-dup]');
  if (msg) msg.textContent = [heroes ? 'The same hero is entered twice (bans and picks of both teams).' : '', players ? 'The same player is on two rows.' : ''].filter(Boolean).map(inLang).join(' ');
}

// Enter accepts a catalogue match and advances through the game in form order.
export function capEnter(event) {
  const el = event.target; const box = el?.closest?.('.capedit');
  if (event.key !== 'Enter' || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || !box?.querySelector('input[list^="capPlayers-"]') || !el.matches('input:not([type="hidden"]), select')) return false;
  event.preventDefault();
  const list = el.list;
  if (list && el.value.trim()) {
    const key = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
    const query = key(el.value);
    if (!query) { el.setCustomValidity(inLang('Choose a name from the list.')); el.reportValidity(); return true; }
    const options = [...list.options].map((o) => o.value);
    const exact = options.find((name) => key(name) === query);
    const prefix = options.filter((name) => key(name).startsWith(query)).sort((a, b) => a.length - b.length || a.localeCompare(b));
    const contains = options.filter((name) => key(name).includes(query)).sort((a, b) => a.length - b.length || a.localeCompare(b));
    const distance = (a, b) => {
      let row = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        row = next;
      }
      return row[b.length];
    };
    const close = query.length < 3 ? [] : options.map((name) => ({ name, score: distance(query, key(name)) }))
      .filter(({ score }) => score <= (query.length > 5 ? 2 : 1)).sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
    const match = exact || (list.id.startsWith('capHeroes-') && HEROES.mlbb.find(el.value)) || prefix[0] || contains[0] || close[0]?.name;
    if (!match) { el.setCustomValidity(inLang('Choose a name from the list.')); el.reportValidity(); return true; }
    el.value = match;
  }
  el.setCustomValidity('');
  capDupInput(el);
  if (!el.checkValidity()) { el.reportValidity(); return true; }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  const fields = [...box.querySelectorAll('input:not([type="hidden"]), select, textarea, button[data-cap-confirm]')]
    .filter((field) => !field.disabled && !field.hidden && !field.closest('details:not([open])') && !field.closest('.hub-local-scanner'));
  const next = fields[fields.indexOf(el) + 1];
  next?.focus(); if (next?.matches('input')) next.select();
  return true;
}
// V1.39: duration boxes take digits only and put the colon in themselves ("2040" → "20:40").
export function mmssInput(el) {
  if (!el?.matches?.('input[data-mmss]')) return;
  const v = formatDurationInput(el.value); if (v !== el.value) el.value = v;
}

export function captureUi(ctx) {
  const { S, esc, tag, banner, setMsg, val, render, meName, sid, fillReport, localToday, PLATFORM } = ctx;
  const ai = () => PLATFORM?.ai || null;
  const localOcr = (title) => isScrimLog(title) && !!PLATFORM;
  const replayInput = (title, label) => `<label class="btn filebtn">${label}<input type="file" accept="image/png,image/jpeg,image/webp" data-cap-replay="${esc(title)}" hidden></label>`;
  // V1.64 the scanner on the device loads when it is opened.
  const SC = lazyPart(() => import('./scanner_part.js'));
  const heroIconsOf = ({ normalizeScannerHeroKey: key }) => Object.fromEntries(DATA.mlbbHeroes.map(({ name }) => [key(name), `/mlbb-icons/${key(name)}.png`]));
  const replayDraftReviews = new WeakMap();
  const replayIconKey = (title) => `hub-replay-icons:${S.me}:${title}`;
  function learnedReplayIcons(title) {
    try {
      const stored = JSON.parse(localStorage.getItem(replayIconKey(title)) || '[]');
      return Array.isArray(stored) ? stored.filter(({ hero, f } = {}) => heroesFor(title).names.includes(hero) && typeof f === 'string') : [];
    } catch { return []; }
  }
  let replayDraftScan;
  function replayDraftReview(title, fid, review) {
    if (!review) return '';
    return `<section class="cap-replay-draft" data-cap-replay-review aria-label="Review replay draft">
      <p class="note">${review.slots.filter(({ hero }) => hero).length} of 20 hero slots preselected. Check the crops and correct uncertain values before applying.</p>
      ${review.centerHero ? `<p class="note">Hero name read in the center: <strong>${esc(review.centerHero)}</strong></p>` : ''}
      ${review.missingReferences ? `<p class="note">Missing hero references: ${review.missingReferences}. Use the hero list to enter any missing match.</p>` : ''}
      <label class="field">Our team in the screenshot<select id="cr-${fid}-side"><option value="">Select side</option><option value="left"${review.ourSide === 'left' ? ' selected' : ''}>Left</option><option value="right"${review.ourSide === 'right' ? ' selected' : ''}>Right</option></select></label>
      <label><input type="checkbox" id="cr-${fid}-picks"> The pick rows shown here correspond to P1–P5. Apply selected picks.</label>
      <label><input type="checkbox" id="cr-${fid}-bans"> The ban slots shown here correspond to B1–B5. Apply selected bans.</label>
      <div class="cap-log-grid">${['left', 'right'].map((side) => `<section><h4>${side === 'left' ? 'Left' : 'Right'}</h4><div class="cap-replay-slots">
        ${review.slots.filter((slot) => slot.side === side).map(({ kind, index, candidates, crop, hero, player }) => `<label class="field"><span>${kind === 'pick' ? 'Pick' : 'Ban'} slot ${index + 1}${player ? ` · ${esc(player)}` : ''}</span>
          <img width="64" height="64" src="${esc(crop)}" alt=""><select id="cr-${fid}-${side}-${kind}-${index}"><option value="">Skip</option>
          <optgroup label="Suggestions">${candidates.map((candidate) => `<option${candidate === hero ? ' selected' : ''}>${esc(candidate)}</option>`).join('')}</optgroup>
          <optgroup label="Other heroes">${heroesFor(title).names.filter((hero) => !candidates.includes(hero)).map((hero) => `<option>${esc(hero)}</option>`).join('')}</optgroup></select></label>`).join('')}</div></section>`).join('')}</div>
      <button type="button" class="btn" data-cap-apply-replay="${esc(title)}">Apply reviewed draft</button>
    </section>`;
  }
  let localScanner = null;
  function closeLocalScanner() {
    const previous = localScanner; localScanner = null;
    if (previous?.root) { previous.stop?.(); queueMicrotask(() => previous.root.unmount()); }
    render();
  }
  function attachLocalScanner() {
    if (!localScanner) return;
    const slot = document.getElementById(`${localScanner.mode === 'batch' ? 'capLocalBatch' : 'capLocalPending'}-${localScanner.fid}`);
    if (slot && localScanner.node.parentNode !== slot) slot.appendChild(localScanner.node);
    if (S.lang === 'id' && !localScanner.stop) localScanner.stop = translateLive(localScanner.node, 'id');   // it draws itself, so it is translated as it changes
  }
  async function openLocalScanner(title, mode) {
    const fid = sid(title); let part;
    try { if (!SC.ready()) setMsg(`capMsg-${fid}`, 'Loading the scanner…'); part = await SC.wait(); setMsg(`capMsg-${fid}`, ''); } catch (e) { setMsg(`capMsg-${fid}`, e.message, 'err'); return; }
    const { LocalResultScanner, BatchLocalResultScanner, createRoot, createElement, scannerCss } = part; const heroIcons = heroIconsOf(part); const s = st(fid);
    if (mode === 'single') syncPending(title, fid);
    const games = mode === 'batch' ? s.ready.map((g) => scannerGame(gameToProposal(g), g.id)) : [];
    const game = mode === 'single' && s.pending ? scannerGame(s.pending.base, `pending-${fid}`) : null;
    if (mode === 'single' && !game || mode === 'batch' && !games.length) return;
    if (localScanner?.root) { localScanner.stop?.(); localScanner.root.unmount(); }
    if (!document.getElementById('hubLocalScannerCss')) {
      const style = document.createElement('style'); style.id = 'hubLocalScannerCss'; style.textContent = scannerCss; document.head.appendChild(style);
    }
    const node = document.createElement('div'); node.className = 'hub-local-scanner';
    addTexts(part.SCANNER, part.scannerRules);
    localScanner = { mode, fid, node, root: createRoot(node), stop: null };
    const apply = (index, payload) => {
      try {
        if (mode === 'single') {
          syncPending(title, fid);
          const pending = st(fid).pending;
          pending.base = applyLocalScan(pending.base, payload);
          pending.localScan = true; pending.fromScreenshot = true;
        } else {
          const old = st(fid).ready[index];
          const edited = applyLocalScan(gameToProposal(old), payload);
          const updated = confirmGame(edited, { date: old.date, partner: old.partner, gameNo: old.gameNo, by: old.by,
            heroes: heroesFor(title), roster: rosterOf(title) });
          st(fid).ready[index] = { ...updated, id: old.id, createdAt: old.createdAt, reportId: old.reportId, source: 'local-ocr',
            scanReview: edited.scanReview, teamKills: edited.teamKills, opponentTeamKills: edited.opponentTeamKills };
          const result = gamesResult(st(fid).ready); fillReport(fid, { won: String(result.won), lost: String(result.lost) });
        }
        keep(fid);
        if (mode === 'batch') render();
        return true;
      } catch (error) { setMsg(`capMsg-${fid}`, error.message, 'err'); return false; }
    };
    localScanner.root.render(mode === 'batch'
      ? createElement(BatchLocalResultScanner, { games, heroIcons, onApply: apply, onClose: closeLocalScanner })
      : createElement(LocalResultScanner, { game, gameIndex: s.ready.length, heroIcons, onApply: (payload) => apply(0, payload), onClose: closeLocalScanner }));
    attachLocalScanner();
  }
  S.games ||= []; S.captures ||= {}; S.findings ||= []; S.aliases ||= {}; S.cap ||= {}; S.patPeriod ||= {}; S.patDropped ||= {};

  // ---------------------------------------------------------------- per-form capture state (this device)
  const capKey = (fid) => `hub-cap-${fid}`;
  function st(fid) {
    if (!S.cap[fid]) { let x = null; try { x = JSON.parse(localStorage.getItem(capKey(fid)) || 'null'); } catch { x = null; } S.cap[fid] = x && Array.isArray(x.ready) ? x : { pending: null, ready: [] }; }
    return S.cap[fid];
  }
  function keep(fid) { try { const x = S.cap[fid]; if (x && (x.pending || x.ready.length)) localStorage.setItem(capKey(fid), JSON.stringify(x)); else localStorage.removeItem(capKey(fid)); } catch { /* per-device convenience only */ } }
  // Save a record and show it on this device at once (the shared copy arrives by live update, which can
  // lag or drop on a sleeping phone; the next load replaces the local copy with the stored one).
  async function put(coll, rec) {
    if (S.db) await S.db.collection(coll).doc(rec.id).set(rec);
    const list = coll === 'scrim_games' ? S.games : S.findings; const i = list.findIndex((x) => x.id === rec.id);
    if (i >= 0) list[i] = rec; else list.push(rec);
  }
  const rosterOf = (title) => (S.roster[title] || []).filter(Boolean);
  const aliasesOf = (title) => S.aliases[title]?.aliases || {};
  const gamesOf = (title) => latestGames(S.games.filter((g) => g.title === title));

  // Shrink a screenshot to WebP before upload: long edge at most 1568 px, the size above which the AI
  // scales images down anyway (so no detail is lost, and upload and reading are faster). Quality 0.92
  // keeps small digits sharp. Falls back to the original file.
  async function prepImage(file) {
    if (!/^image\//.test(file.type || '')) throw new Error('Pick an image (a screenshot).');
    let blob = file;
    try {
      const bmp = await createImageBitmap(file); const scale = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const webp = await new Promise((res) => c.toBlob(res, 'image/webp', 0.92));
      if (webp && webp.type === 'image/webp') blob = webp;
    } catch { /* browser without canvas or bitmap support: send the original */ }
    if (blob.size > LIMITS.imageBytes) throw new Error('The screenshot is over 2.5 MB. Take it again, or crop it to the scoreboard.');
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('The screenshot could not be read on this device.')); r.readAsDataURL(blob); });
    return { data: url.slice(url.indexOf(',') + 1), mediaType: blob.type || file.type };
  }

  // ---------------------------------------------------------------- games section in the report form
  function gamesSection(title, fid) {
    if (!gameOf(title)) return '';
    const s = st(fid); const on = !!ai();
    const list = s.ready.map((g, i) => `<li><b>Game ${i + 1}</b> · ${g.result === 'win' ? tag('c-Verified', T('win', 'menang')) : tag('c-Blocked', T('loss', 'kalah'))}${g.pickOrder ? ` · <b>${esc(g.pickOrder)}</b>` : ''}${g.mapVariant && g.mapVariant !== 'Default Map' ? ` · ${esc(g.mapVariant)}` : ''}${g.durationS ? ` · ${esc(durationText(g.durationS))}` : ''}${g.mapSide ? ` · ${esc(SIDE_LABEL[g.mapSide])} side` : ''} · <span class="note">${g.players.filter((p) => p.team === 'ours').map((p) => esc(`${p.player === 'stand-in' ? 'stand-in' : p.player} (${p.hero})`)).join(', ')}${g.draft.length ? ` · draft ${g.draft.length} actions` : ''}${g.source === 'local-ocr' ? ' · local OCR reviewed' : g.source === 'screenshot' ? ` · from screenshot${g.corrections.length ? `, ${g.corrections.length} value${g.corrections.length > 1 ? 's' : ''} corrected` : ''}` : ' · typed'}</span>
      <button type="button" class="linkbtn" data-cap-remove="${esc(`${fid}|${i}`)}">Remove</button></li>`).join('');
    if (s.savedFor) return `<div class="h3">Games</div>${banner('block', `<div><b>${s.ready.length} game(s) of the report vs ${esc(s.savedFor.partner)} (${esc(s.savedFor.date)}) are not saved yet.</b> The report itself is saved.</div>`)}<div class="toolbar"><button class="btn primary" type="button" data-cap-retry="${esc(title)}">Retry saving games</button><span class="msg" id="capMsg-${fid}" role="status"></span></div>`;
    // V1.38: MLBB and MLBB Women are entered the Scrim Log way: one entry per game, the result counted from them.
    if (isScrimLog(title)) {
      return `<div class="h3">Games (Scrim Log)</div>
      <p class="note">One entry per game, in the order played: side FP / SP, map, bans and picks (P1–P5 with the player), the other team's bans and picks, result, duration, VOD link and a note. The report's result is counted from these games.${on ? ' A screenshot of the result or the draft can fill the heroes and stats for you; you check every value.' : ''}</p>
      ${S.rpEdit?.[fid] ? '<p class="note">Editing the report: its games stay as saved. To change a game, use Fix in the saved report\'s game table.</p>' : list ? `<ul class="plain capgames">${list}</ul>` : '<p class="empty">No game added yet. A report needs at least one.</p>'}
      ${localOcr(title) && s.ready.length && !S.rpEdit?.[fid] ? `<div class="toolbar"><button class="btn" type="button" data-cap-local-batch="${esc(title)}">Batch scan session (local OCR)</button><span class="note">Two result screenshots per game, in any order; review each before applying.</span></div><div id="capLocalBatch-${fid}" class="hub-local-scanner"></div>` : ''}
      ${S.rpEdit?.[fid] ? '' : s.pending ? editorHtml(title, fid, s.pending) : `<div class="toolbar"><button class="btn primary" type="button" data-cap-manual="${esc(title)}">+ Add game ${s.ready.length + 1}</button>${localOcr(title) ? replayInput(title, 'Add game from draft screenshot') : ''}${on ? `<label class="btn filebtn">From a screenshot<input type="file" accept="image/*" multiple data-cap-shot="${esc(title)}" hidden></label>` : ''}<span class="msg" id="capMsg-${fid}" role="status"></span></div>`}`;
    }
    return `<div class="h3">Games</div>
      <p class="note">${on ? 'Upload the screenshots of one game: pick the end-of-game screen first, and you can select the second screen (Data or Scoreboard tab) and the draft or loading screen together with it. The AI sorts them, and a draft fills the heroes. You check every value before it counts.' : 'AI screenshot reading works on the website. Here you can type each game by hand.'} Confirmed games fill the result above and feed the Patterns tab and player trails.</p>
      ${list ? `<ul class="plain capgames">${list}</ul>` : ''}
      ${s.pending ? editorHtml(title, fid, s.pending) : `<div class="toolbar">${on ? `<label class="btn primary filebtn">Add game from screenshot<input type="file" accept="image/*" multiple data-cap-shot="${esc(title)}" hidden></label>` : ''}<button class="btn" type="button" data-cap-manual="${esc(title)}">Add game by hand</button><span class="msg" id="capMsg-${fid}" role="status"></span></div>`}`;
  }
  const flagOf = (p, field) => (p.flags || []).find((f) => f.field === field);
  const cell = (p, field) => { const f = flagOf(p, field); return f ? ` class="flag" title="${esc(f.reason)}" aria-invalid="true"` : ''; };
  // V1.20: each player's Draft Room pool (main / can play) first, then the heroes they used in confirmed games.
  const poolsOf = (title) => {
    const out = {};
    for (const p of (S.dr_pools || []).filter((x) => x.title === title)) out[p.player] = Object.entries(p.heroes || {}).filter(([, v]) => ['main', 'can'].includes(v.tier)).sort((a, b) => (a[1].tier === 'main' ? -1 : 1) - (b[1].tier === 'main' ? -1 : 1)).map(([h]) => h);
    return out;
  };
  const heroHelp = (title) => {
    const gs = gamesOf(title); const used = playerHeroes(gs); const pools = poolsOf(title);
    const merged = Object.fromEntries([...new Set([...Object.keys(used), ...Object.keys(pools)])].map((p) => [p, [...new Set([...(pools[p] || []), ...(used[p] || [])])].slice(0, 6)]));
    return { memory: heroMemory(gs), playerHeroes: merged };
  };
  // Pools for filling an unsure hero: the Draft Room pool, else (Dota, no Draft Room) heroes used 2+ times in scrims.
  const fillPools = (title) => { const p = poolsOf(title); if (Object.keys(p).length) return p; return playerHeroes(gamesOf(title)); };
  // V1.38 Scrim Log bans: B1–B5 for each team, in ban order. A draft screenshot pre-fills them.
  function banRows(fid, g, dr, onlyTeam = '') {
    const fromDraft = (team) => (dr?.actions || []).filter((a) => a.action === 'ban' && a.hero && (team === 'ours' ? a.side === g.ourSide : a.side && a.side !== g.ourSide)).map((a) => a.hero);
    const typed = (team) => (g.bans?.[team] || []).filter(Boolean);
    const bans = { ours: typed('ours').length ? typed('ours') : fromDraft('ours'), partner: typed('partner').length ? typed('partner') : fromDraft('partner') };
    const row = (team, label) => `<div class="form banrow">${label ? `<span class="note"><b>${label}</b></span>` : ''}${Array.from({ length: MAX_BANS }, (_, k) => `<label class="field" for="cb-${fid}-${team}-${k}">B${k + 1}<input type="text" id="cb-${fid}-${team}-${k}" list="capHeroes-${fid}" size="8" value="${esc(bans[team][k] || '')}"></label>`).join('')}</div>`;
    return onlyTeam ? row(onlyTeam, '')
      : `<div class="h3">Bans</div>${row('ours', 'Our bans')}${row('partner', 'Their bans')}${dr ? '<p class="note">Bans pre-filled from the draft screenshot: check them.</p>' : ''}`;
  }
  const T = (en, id) => (S.lang === 'id' ? id : en);
  // On a phone the optional parts of a game start folded, unless something is in them already.
  const phone = () => !!globalThis.matchMedia?.('(max-width:640px)').matches;
  function editorHtml(title, fid, pend) {
    const roomy = !phone() || !!pend.fix;
    const g = pend.base; const game = gameOf(title); const sides = GAME_SIDES[game]; const defs = STAT_DEFS[game]; const roster = rosterOf(title);
    const block = g.issues.some((i) => i.level === 'block');
    const iss = g.issues.length ? banner(block ? 'block' : 'synth', `<div><b>${block ? 'Cannot use this screenshot.' : 'Check before confirming:'}</b><ul class="plain">${g.issues.map((i) => `<li>${esc(i.text)}</li>`).join('')}</ul></div>`) : (pend.fromScreenshot && !g.players.some((p) => p.flags.length) ? banner('real', '<div>Read cleanly. Still check each value against the screenshot.</div>') : '');
    const dl = `<datalist id="capHeroes-${fid}">${heroesFor(title).names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`
      + (isScrimLog(title) ? `<datalist id="capPlayers-${fid}">${roster.filter((n) => !/^stand[ -]?in$/i.test(n)).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>` : '');
    // Short words in the boxes (phone width); full words in messages.
    const SHORT = { left: 'Left', right: 'Right', blue: 'Blue', red: 'Red', radiant: 'Radiant', dire: 'Dire' };
    const sideSel = (id, cur, extra = '', list = sides, words = SIDE_LABEL) => `<select id="${id}"${extra}><option value=""></option>${list.map((x) => `<option value="${x}" ${x === cur ? 'selected' : ''}>${words[x]}</option>`).join('')}</select>`;
    const help = heroHelp(title);
    const chips = (p, i) => { if (!pend.fromScreenshot && p.side === g.ourSide) return ''; const c = heroChoices(p, help); return c.length ? `<div class="herochips">${c.map((h) => `<button type="button" class="hchip" data-cap-hero="${esc(`${fid}|${i}|${h}`)}">${esc(h)}</button>`).join('')}</div>` : ''; };
    const heroBlank = g.players.filter((p) => !p.hero).length;
    const log = isScrimLog(title);
    const mine = g.players.map((p, i) => ({ p, i })).filter(({ p }) => p.side === g.ourSide);
    const marked = pend.fromScreenshot || g.players.some((p) => p.flags?.length);
    // V1.65 a game typed by hand starts with taps: each player with the heroes they usually play.
    const quick = pend.fromScreenshot ? '' : quickHtml({ esc, lang: S.lang, fid, players: roster.filter((n) => n && !/^stand[ -]?in$/i.test(n)), heroes: help.playerHeroes, rows: mine.map(({ i }) => i), faces: log && PLATFORM ? new Set(heroesFor(title).names.map(heroKey)) : null, order: log });
    // V1.39: the pick number is the row's place in its team (top row = P1); it is shown, not chosen.
    const pickSel = (p, i) => { const k = p.side ? g.players.slice(0, i + 1).filter((x) => x.side === p.side).length : 0; return `<td class="n">${k ? `P${k}` : '—'}</td>`; };
    // Phone first: hero, player and K/D/A come before the wider columns.
    // Every box says its column and its row to a screen reader (the table heads are not read with a box).
    const says = (what, i) => ` aria-label="${esc(`${what}, ${T('row', 'baris')} ${i + 1}`)}"`;
    const playerSel = (p, i) => `<select id="cg-${fid}-${i}-player"${says(T('Player', 'Pemain'), i)}><option value="">${p.side && p.side !== g.ourSide ? '(partner)' : ''}</option>${roster.map((r) => `<option ${r === p.player ? 'selected' : ''}>${esc(r)}</option>`).join('')}<option value="stand-in" ${p.player === 'stand-in' ? 'selected' : ''}>stand-in</option></select>`;
    const rows = g.players.map((p, i) => `<tr>${log ? pickSel(p, i) : ''}<td>${sideSel(`cg-${fid}-${i}-side`, p.side, cell(p, 'side') + says(T('Team', 'Tim'), i), sides, SHORT)}</td>
      <td><input type="text" id="cg-${fid}-${i}-hero" list="capHeroes-${fid}" value="${esc(p.hero)}"${cell(p, 'hero')}${says('Hero', i)} size="10" placeholder="${p.hero ? '' : 'pick'}">${p.hero ? '' : chips(p, i)}</td>
      <td>${log ? `<input type="text" id="cg-${fid}-${i}-player" list="capPlayers-${fid}" value="${esc(p.player || '')}"${says(T('Player', 'Pemain'), i)} size="9" autocomplete="off" placeholder="${p.side && p.side !== g.ourSide ? '(partner)' : 'player'}">` : playerSel(p, i)}</td>
      ${defs.map((d) => `<td><input type="number" inputmode="${d.decimal ? 'decimal' : 'numeric'}" step="${d.decimal ? '0.1' : '1'}" min="0" id="cg-${fid}-${i}-${d.key}" value="${p.stats[d.key] ?? ''}"${cell(p, d.key)}${says(d.label, i)}></td>`).join('')}
      <td><input type="text" id="cg-${fid}-${i}-name" value="${esc(p.nameSeen)}"${cell(p, 'name')}${says(T('Name on screen', 'Nama di layar'), i)} size="10"></td></tr>`).join('');
    const dr = pend.draft;
    // A Dota 2 game typed by hand has the same short form: our five first, the rest folded on phones.
    const short = !log && !pend.fromScreenshot && !pend.fix;
    const logDraftTable = (team) => {
      const ours = team === 'ours';
      const picks = g.players.map((p, i) => ({ p, i })).filter(({ p }) => (p.side === g.ourSide) === ours);
      return `<div class="tw"><table class="capgrid"><thead><tr>${log ? '<th>Pick</th>' : ''}${ours && short ? '<th>Our player</th>' : ''}<th>Hero</th>${ours && log ? '<th>Our player</th>' : ''}</tr></thead><tbody>${picks.map(({ p, i }, k) => `<tr>${log ? pickSel(p, i) : ''}${ours && short ? `<td>${playerSel(p, i)}</td>` : ''}
        <td><input type="text" id="cg-${fid}-${i}-hero" list="capHeroes-${fid}" value="${esc(p.hero)}"${cell(p, 'hero')}${says(ours ? T('Our hero', 'Hero kita') : T('Opponent hero', 'Hero lawan'), k)} size="12" placeholder="Hero">${p.hero ? '' : chips(p, i)}
          <input type="hidden" id="cg-${fid}-${i}-side" value="${esc(p.side)}"><input type="hidden" id="cg-${fid}-${i}-name" value="${esc(p.nameSeen)}">${ours ? '' : `<input type="hidden" id="cg-${fid}-${i}-player" value="${esc(p.player || '')}">${defs.map((d) => `<input type="hidden" id="cg-${fid}-${i}-${d.key}" value="${esc(p.stats[d.key] ?? '')}">`).join('')}`}</td>
        ${ours && log ? `<td><input type="text" id="cg-${fid}-${i}-player" list="capPlayers-${fid}" value="${esc(p.player || '')}"${says(T('Player', 'Pemain'), k)} size="10" autocomplete="off" placeholder="Player"></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
    };
    const logPlayerResults = () => `<details class="cap-log-results"${roomy || mine.some(({ p }) => Object.values(p.stats).some((v) => v != null && v !== '')) ? ' open' : ''}><summary><strong>Player results</strong> <span class="note"${log ? '' : ' data-no-tr'}>${log ? 'IRR and optional stats for our five players' : T('optional: K/D/A for all five, or none', 'opsional: K/D/A untuk kelimanya, atau kosongkan')}</span></summary>
      <div class="tw"><table class="capgrid cap-results"><thead><tr>${log ? '<th>Pick</th>' : ''}<th>Player</th>${defs.map((d) => `<th class="n">${esc(d.label)}</th>`).join('')}</tr></thead><tbody>${g.players.map((p, i) => ({ p, i })).filter(({ p }) => p.side === g.ourSide).map(({ p, i }) => `<tr>${log ? pickSel(p, i) : ''}<td data-qp-name="${fid}-${i}">${esc(p.player || p.hero || `Pick ${i + 1}`)}</td>${defs.map((d) => `<td><input type="number" inputmode="${d.decimal ? 'decimal' : 'numeric'}" step="${d.decimal ? '0.1' : '1'}" min="0" id="cg-${fid}-${i}-${d.key}" value="${esc(p.stats[d.key] ?? '')}"${cell(p, d.key)} aria-label="${esc(`${d.label} for pick ${i + 1}`)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    const draftHtml = log ? '' : dr ? `<div class="h3">Draft</div>${dr.issues.length ? banner('synth', `<div><ul class="plain">${dr.issues.map((i) => `<li>${esc(i.text)}</li>`).join('')}</ul></div>`) : ''}
      <label class="field" for="cd-${fid}-first">First pick${sideSel(`cd-${fid}-first`, dr.firstPick)}</label>
      <div class="tw"><table class="capdraft"><thead><tr><th class="n">#</th><th>Team</th><th>Action</th><th>Hero</th></tr></thead><tbody>${dr.actions.map((a, i) => `<tr><td class="n">${a.order}</td><td>${sideSel(`cd-${fid}-${i}-side`, a.side, '', sides, SHORT)}</td><td><select id="cd-${fid}-${i}-action"><option ${a.action === 'pick' ? 'selected' : ''}>pick</option><option ${a.action === 'ban' ? 'selected' : ''}>ban</option></select></td><td><input type="text" id="cd-${fid}-${i}-hero" list="capHeroes-${fid}" value="${esc(a.hero)}" placeholder="${a.hero ? '' : esc(a.candidates.slice(0, 2).join(' / ') || 'pick')}"${a.flags.length ? ` class="flag" title="${esc(a.flags.map((f) => f.reason).join('; '))}" aria-invalid="true"` : ''}></td></tr>`).join('')}</tbody></table></div>
      <p class="note">Clear a hero to drop a row you cannot read.</p>` : '';
    const momentsHtml = ctx.moments ? ctx.moments().field(title, `cg-${fid}-m`, g.moments) : '';
    const hasBans = (team) => !!(g.bans?.[team] || []).filter(Boolean).length || !!dr?.actions?.some((a) => a.action === 'ban' && a.hero);
    const banFold = (team) => `<details class="cap-bans"${roomy || hasBans(team) ? ' open' : ''}><summary><h4>${team === 'ours' ? 'Our bans' : 'Opponent bans'}</h4> <span class="note" data-no-tr>${T('optional', 'opsional')}</span></summary>${banRows(fid, g, dr, team)}</details>`;
    const names = Object.entries(g.teamNames || {}).filter(([, v]) => v);
    return `<div class="capedit${pend.fix ? ' fixing' : ''}" data-title="${esc(title)}" role="group" aria-label="Check the game">
      ${pend.fix ? banner('synth', `<div><b>Fixing game ${pend.fix.gameNo} of the report vs ${esc(pend.fix.partner)} (${esc(pend.fix.date)}).</b> The old version is kept in the history; the report gets a correction note.</div>`) : ''}
      ${iss}${dl}
      ${names.length ? `<p class="note">Teams on screen: ${names.map(([k, v]) => `${esc(SIDE_LABEL[k])}: ${esc(v)}`).join(' · ')}</p>` : ''}
      <div class="form capmain">
        ${log ? `<input type="hidden" id="cg-${fid}-our" value="${esc(g.ourSide)}">` : choice({ esc, id: `cg-${fid}-our`, label: 'Our team', value: g.ourSide, options: sides.map((x) => [x, SHORT[x]]), keep: true })}
        ${choice({ esc, id: `cg-${fid}-result`, label: 'Result', value: g.result, options: [['win', 'Win'], ['loss', 'Loss']] })}
        ${log ? choice({ esc, id: `cg-${fid}-po`, label: 'Side', value: g.pickOrder, options: PICK_ORDER.map((o) => [o, PICK_ORDER_LABEL[o]]) }) : ''}
        <label class="field" for="cg-${fid}-dur">Duration (mm:ss)<input type="text" inputmode="numeric" id="cg-${fid}-dur" data-mmss maxlength="5" value="${g.durationS == null ? '' : esc(durationText(g.durationS))}" placeholder="18:42"></label>
        ${!log && game === 'mlbb' ? `<label class="field" for="cg-${fid}-map">Our map side (optional)${sideSel(`cg-${fid}-map`, g.mapSide, '', MAP_SIDES.mlbb)}</label>` : ''}
        ${game === 'dota' ? `<label class="field" for="cg-${fid}-mid">Match ID (optional)<input type="text" inputmode="numeric" id="cg-${fid}-mid" value="${esc(pend.matchId || '')}"></label>` : ''}
      </div>
      ${quick}
      ${heroBlank && marked ? `<p class="note"><b>${heroBlank} hero${heroBlank > 1 ? 'es' : ''} to pick.</b> Hero portraits are often skins, so the AI fills only heroes it is sure of. Tap a suggestion under the box (the AI's guesses, earlier corrections and the player's usual heroes) or type the name.${ai() && !dr ? ' A draft screenshot fills them too.' : ''}</p>` : ''}
      ${log ? `<div class="cap-log-grid"><section class="cap-log-team"><h4>Our picks</h4>${logDraftTable('ours')}${banFold('ours')}</section>
        <details class="cap-log-team opponent"${roomy || g.players.some((p) => p.side !== g.ourSide && p.hero) || hasBans('partner') ? ' open' : ''}><summary><h4>Opponent picks</h4> <span class="note" data-no-tr>${T('optional', 'opsional')}</span></summary>${logDraftTable('partner')}${banFold('partner')}</details></div>
        ${dr ? '<p class="note">Draft screenshot values are pre-filled; check the bans and picks.</p>' : ''}
        ${momentsHtml}${logPlayerResults()}
        <details class="cap-log-results"${roomy || (g.mapVariant && g.mapVariant !== 'Default Map') || g.teamKills != null || g.opponentTeamKills != null || g.players.some((p) => p.mvp) ? ' open' : ''}><summary><strong data-no-tr>${T('Map, MVP and kills', 'Map, MVP, dan kill')}</strong> <span class="note" data-no-tr>${T('optional', 'opsional')}</span></summary><div class="form">
          <label class="field" for="cg-${fid}-jmap">Map<select id="cg-${fid}-jmap"><option value=""></option>${[...MLBB_MAPS, ...(g.mapVariant && !MLBB_MAPS.includes(g.mapVariant) ? [g.mapVariant] : [])].map((m) => `<option ${g.mapVariant === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
          <label class="field" for="cg-${fid}-mvp">MVP<select id="cg-${fid}-mvp"><option value="">Not selected</option>${mine.map(({ p, i }) => `<option value="${i}" ${p.mvp ? 'selected' : ''}>${esc(p.player || p.hero || `Pick ${i + 1}`)}</option>`).join('')}</select></label>
          <label class="field" for="cg-${fid}-team-kills">Team kills<input type="number" inputmode="numeric" min="0" max="99" id="cg-${fid}-team-kills" value="${g.teamKills ?? ''}"></label>
          <label class="field" for="cg-${fid}-opponent-kills">Opponent kills<input type="number" inputmode="numeric" min="0" max="99" id="cg-${fid}-opponent-kills" value="${g.opponentTeamKills ?? ''}"></label></div></details>`
        : short ? `<div class="cap-log-grid"><section class="cap-log-team"><h4>Our picks</h4>${logDraftTable('ours')}</section>
        <details class="cap-log-team opponent"${roomy || g.players.some((p) => p.side !== g.ourSide && p.hero) ? ' open' : ''}><summary><h4>Opponent picks</h4> <span class="note" data-no-tr>${T('optional', 'opsional')}</span></summary>${logDraftTable('partner')}</details></div>${momentsHtml}${logPlayerResults()}`
        : `<div class="tw"><table class="capgrid"><thead><tr><th>Team</th><th>Hero</th><th>Our player</th>${defs.map((d) => `<th class="n">${esc(d.label)}</th>`).join('')}<th>Name on screen</th></tr></thead><tbody>${rows}</tbody></table></div>`}
      ${log ? '<p class="warn-line" role="status" data-cap-dup></p>' : ''}
      ${marked ? '<p class="note">Highlighted cells are ones the AI was unsure of or that failed a check: hover or tap for the reason. Empty = not shown on the screen. On a phone, swipe the table sideways for the numbers.</p>' : ''}
      ${draftHtml}
      ${log || short ? '' : momentsHtml}
      ${log ? `<div class="form"><label class="field wide" for="cg-${fid}-gnotes">Game notes (optional)<textarea rows="2" id="cg-${fid}-gnotes" maxlength="${NOTES_MAX}" placeholder="${S.lang === 'id' ? 'mis. telat ke lord fight, vision kurang di sisi kiri' : 'e.g. late to the lord fight, too little vision on the left'}">${esc(g.notes || '')}</textarea></label>
        <label class="field wide" for="cg-${fid}-vod">VOD link (optional)<input type="url" id="cg-${fid}-vod" value="${esc(g.vod || '')}" placeholder="https://"></label></div>` : ''}
      <div class="toolbar">${block ? '' : `<button class="btn primary" type="button" data-cap-confirm="${esc(title)}">${pend.fix ? 'Save the fix' : 'Confirm game'}</button>`}
        ${log && localOcr(title) ? `<button class="btn" type="button" data-cap-local="${esc(title)}">Scan results (local OCR)</button>` : ''}
        ${ai() && !block && !pend.fix ? `<label class="btn filebtn">Add another screenshot of this game<input type="file" accept="image/*" multiple data-cap-more="${esc(title)}" hidden></label>` : ''}
        ${log && localOcr(title) && !block ? replayInput(title, 'Scan draft screenshot locally') : ''}
        ${ai() && !dr && !block ? `<label class="btn filebtn">${log && localOcr(title) ? 'Scan draft with online AI' : 'Add draft screenshot'}<input type="file" accept="image/*" data-cap-draft="${esc(title)}" hidden></label>` : ''}
        <button class="btn" type="button" data-cap-discard="${esc(title)}">${pend.fix ? 'Cancel' : 'Discard'}</button><span class="msg" id="capMsg-${fid}" role="status"></span></div>
      ${log ? replayDraftReview(title, fid, replayDraftReviews.get(pend)) : ''}
      ${log && localOcr(title) ? `<div id="capLocalPending-${fid}" class="hub-local-scanner"></div><p class="note">Local OCR uses the K/D/A + Gold and Damage result screens. Screenshots stay on this device; confirm the reviewed values before saving the game.</p>` : ''}
      ${ai() && !block && !pend.fix ? `<p class="note">${game === 'dota' ? 'Dota spreads a game over two screens: add the Scoreboard tab to the Overview (or the other way round) with "Add another screenshot".' : 'The Data tab adds hero damage, damage taken and turret damage: "Add another screenshot".'}</p>` : ''}</div>`;
  }
  function readEditor(title, fid, pend) {
    const game = gameOf(title); const defs = STAT_DEFS[game];
    const edited = JSON.parse(JSON.stringify(pend.base));
    edited.ourSide = val(`cg-${fid}-our`); edited.result = val(`cg-${fid}-result`); edited.durationS = parseDuration(val(`cg-${fid}-dur`));
    edited.mapSide = game === 'mlbb' ? val(`cg-${fid}-map`) : edited.ourSide;
    edited.players = edited.players.map((p, i) => ({ ...p, side: val(`cg-${fid}-${i}-side`), nameSeen: val(`cg-${fid}-${i}-name`).trim(), player: val(`cg-${fid}-${i}-player`), hero: val(`cg-${fid}-${i}-hero`).trim(),
      stats: Object.fromEntries(defs.map((d) => [d.key, val(`cg-${fid}-${i}-${d.key}`)])) }));
    if (ctx.moments) edited.moments = ctx.moments().read(`cg-${fid}-m`);   // V1.65 the key moments
    if (isScrimLog(title)) {
      // Match typed player names to the roster's spelling ("aran" → "Aran").
      const names = rosterOf(title);
      edited.players = edited.players.map((p) => { const t = String(p.player || '').trim(); return { ...p, player: names.find((n) => n.toLowerCase() === t.toLowerCase()) || t }; });
      edited.pickOrder = val(`cg-${fid}-po`); edited.mapVariant = val(`cg-${fid}-jmap`); edited.notes = val(`cg-${fid}-gnotes`); edited.vod = val(`cg-${fid}-vod`).trim();
      edited.players.forEach((p, i) => { p.mvp = String(i) === val(`cg-${fid}-mvp`); });
      edited.teamKills = val(`cg-${fid}-team-kills`); edited.opponentTeamKills = val(`cg-${fid}-opponent-kills`);
      if (edited.scanReview && !sameReviewedResult(edited, pend.base)) edited.scanReview = { ...edited.scanReview, checkedAgainstScreenshot: false };
      edited.bans = Object.fromEntries(['ours', 'partner'].map((team) => [team, Array.from({ length: MAX_BANS }, (_, k) => val(`cb-${fid}-${team}-${k}`).trim())]));
      return { edited, draft: null, matchId: '' };   // the draft is built from the bans and picks (core/scrim_log.js)
    }
    let draft = null;
    if (pend.draft) draft = { firstPick: val(`cd-${fid}-first`), actions: pend.draft.actions.map((a, i) => ({ order: a.order, side: val(`cd-${fid}-${i}-side`), action: val(`cd-${fid}-${i}-action`), hero: val(`cd-${fid}-${i}-hero`).trim() })).filter((a) => a.hero) };
    return { edited, draft, matchId: game === 'dota' ? val(`cg-${fid}-mid`) : '' };
  }
  // Keep what was typed on the check screen when it is redrawn with new data (second screenshot, draft).
  function syncPending(title, fid) {
    const s = st(fid); if (!s.pending || !document.getElementById(`cg-${fid}-our`)) return;
    let r; try { r = readEditor(title, fid, s.pending); } catch { r = null; }   // a half-typed duration: keep the earlier values
    if (!r) return;
    const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));   // empty box = "not shown", not a value
    r.edited.players.forEach((p, i) => { p.stats = Object.fromEntries(Object.entries(p.stats).map(([k, v]) => [k, num(v)])); p.flags = s.pending.base.players[i]?.flags || []; });
    s.pending.base = { ...s.pending.base, ...r.edited, issues: s.pending.base.issues }; s.pending.matchId = r.matchId;
  }

  // One line for the report's correction note: what changed between two versions of a game.
  function describeFix(a, b) {
    const out = [];
    if (a.result !== b.result) out.push(`result ${a.result} → ${b.result}`);
    if (a.durationS !== b.durationS) out.push(`duration ${durationText(a.durationS)} → ${durationText(b.durationS)}`);
    if ((a.mapSide || '') !== (b.mapSide || '')) out.push(`map side ${a.mapSide || '—'} → ${b.mapSide || '—'}`);
    if ((a.pickOrder || '') !== (b.pickOrder || '')) out.push(`side ${a.pickOrder || '—'} → ${b.pickOrder || '—'}`);
    if ((a.mapVariant || '') !== (b.mapVariant || '')) out.push(`map ${a.mapVariant || '—'} → ${b.mapVariant || '—'}`);
    const bansTxt = (g) => (g.draft || []).filter((x) => x.action === 'ban').map((x) => x.hero).join(',');
    if (bansTxt(a) !== bansTxt(b)) out.push('bans changed');
    if ((a.notes || '') !== (b.notes || '')) out.push('game notes changed');
    if (JSON.stringify(a.moments || {}) !== JSON.stringify(b.moments || {})) out.push('key moments changed');
    b.players.forEach((p, i) => { const q = a.players[i]; if (!q) return; const who = p.player || p.nameSeen || `row ${i + 1}`;
      if (q.hero !== p.hero) out.push(`${who} hero ${q.hero || '—'} → ${p.hero || '—'}`);
      if (q.player !== p.player) out.push(`row ${i + 1} player ${q.player || '—'} → ${p.player || '—'}`);
      for (const [k, v] of Object.entries(p.stats)) if (q.stats[k] !== v) out.push(`${who} ${k} ${q.stats[k] ?? '—'} → ${v ?? '—'}`); });
    return out.length ? out.slice(0, 8).join('; ') + (out.length > 8 ? `; +${out.length - 8} more` : '') : 'no value changed';
  }
  // A corrected Dota game keeps the draft that was read earlier, with the heroes and the side as they are now.
  function keptDraft(old, rec) {
    const turned = old.ourSide !== rec.ourSide; const other = (x) => (rec.players.find((p) => p.side !== x)?.side || x); const now = new Map(old.players.map((p, i) => [p.hero, rec.players[i]?.hero]).filter(([a, b]) => a && a !== b));
    rec.draft = (old.draft || []).map((a) => ({ ...a, ...(turned ? { side: other(a.side) } : {}), ...(a.action === 'pick' && now.has(a.hero) ? { hero: now.get(a.hero) } : {}) })).filter((a) => a.hero);
    rec.firstPick = old.firstPick && turned ? other(old.firstPick) : old.firstPick || '';
  }
  // Also the key moments that were added later on the model's page.
  const momentsNow = (g) => gameMoments(g, Object.fromEntries((S.games || []).map((x) => [x.id, x])), S.rivals);
  // Under a saved report: its games from the screenshots or the Scrim Log form, each with a Fix button (src/hub/report_games.js).
  function reportGames(r) {
    if (!gameOf(r.title)) return '';
    const gs = gamesOf(r.title).filter((g) => g.reportId === r.id).sort((a, b) => a.gameNo - b.gameNo); if (!gs.length) return '';
    const T = (en, id) => (S.lang === 'id' ? id : en); const SIDE = { blue: ['blue side', 'sisi biru'], red: ['red side', 'sisi merah'] };
    const ourPicks = (g) => { const d = (g.draft || []).filter((a) => a.team === 'ours' && a.action === 'pick'); const rows = g.players.filter((p) => p.team === 'ours'); return d.length ? d.map((a) => rows.find((p) => p.hero === a.hero)).filter(Boolean) : rows; };
    const bans = (g, team) => (g.draft || []).filter((a) => a.team === team && a.action === 'ban').map((a) => a.hero).join(', ');
    const list = gs.map((g) => ({ no: g.gameNo, result: g.result, m: momentsNow(g), note: g.notes || '', vod: g.vod || '', ours: bans(g, 'ours'), theirs: bans(g, 'partner'), fix: S.mode === 'demo' ? '' : `${g.title}|${g.id}`,
      facts: [g.durationS ? durationText(g.durationS) : '', g.pickOrder || '', g.mapSide ? T(...(SIDE[g.mapSide] || [g.mapSide, g.mapSide])) : '', g.mapVariant && g.mapVariant !== 'Default Map' ? g.mapVariant : ''],
      picks: ourPicks(g).map((p) => ({ hero: p.hero, player: p.player, kda: p.stats?.kills == null ? '' : `${p.stats.kills}/${p.stats.deaths ?? '–'}/${p.stats.assists ?? '–'}` })) }));
    const fixed = S.games.filter((g) => g.reportId === r.id && g.supersedes).length;
    return `${ctx.gameBlocks(r, list)}${fixed ? `<p class="note">${fixed} game version(s) corrected; earlier versions are kept in the history.</p>` : ''}`;
  }

  // ---------------------------------------------------------------- debrief dump
  // V1.17 microphone for "Say it once": the browser's speech recognition, appended to the note.
  const SR = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null);
  const micOk = () => !!SR();
  const MIC = { rec: null, fid: null, lang: null };
  function paintMic() {
    for (const b of document.querySelectorAll('[data-cap-mic]')) {
      const [title, lang] = b.dataset.capMic.split('|'); const on = MIC.fid === sid(title) && MIC.lang === lang;
      b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '■ Stop' : lang === 'id-ID' ? '🎙 Bicara (ID)' : '🎙 Speak (EN)';
    }
  }
  function stopMic() { try { MIC.rec?.stop(); } catch { /* already stopped */ } MIC.rec = null; MIC.fid = null; MIC.lang = null; paintMic(); }
  function startMic(fid, lang) {
    stopMic();
    const rec = new (SR())(); rec.lang = lang; rec.continuous = true; rec.interimResults = false;
    rec.onresult = (ev) => {
      const el = document.getElementById(`rp-${fid}-dump`); if (!el) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) el.value = `${el.value}${el.value && !/\s$/.test(el.value) ? ' ' : ''}${ev.results[i][0].transcript.trim()}.`;
    };
    rec.onerror = (ev) => { setMsg(`capDbMsg-${fid}`, ev.error === 'not-allowed' ? 'Microphone blocked: allow it for this site in the browser, or type the note.' : `Speech stopped (${ev.error}). Type the rest, or press the microphone again.`, 'err'); stopMic(); };
    rec.onend = () => { if (MIC.rec === rec) { MIC.rec = null; MIC.fid = null; MIC.lang = null; paintMic(); } };
    MIC.rec = rec; MIC.fid = fid; MIC.lang = lang; rec.start(); paintMic();
  }
  // V1.52: with the recap reader deployed, the same box takes the WhatsApp recap the coach already sends and fills
  // the whole report (date, partner, result rows, text fields). It sits at the top of the form.
  const recapOn = () => !!ai() && !!ctx.recapOn?.();
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function debriefSection(title, fid) {
    const on = !!ai();
    if (recapOn()) {
      const log = isScrimLog(title);
      return `<details class="capdump" open><summary>Paste your WhatsApp recap: the AI fills the report</summary>
        <p class="note">${log ? 'Fills the text boxes with your own words; the games still come from the screenshots below.' : 'Fills the form with your own words and the scores you wrote.'} Check, then save.</p>
        <label class="field" for="rp-${fid}-dump">Your recap<textarea rows="5" id="rp-${fid}-dump" maxlength="${LIMITS.recapChars}" placeholder="${esc(RECAP_EXAMPLE[title] || '')}"></textarea></label>
        <div class="toolbar">${micOk() ? `<button class="btn" type="button" data-cap-mic="${esc(`${title}|id-ID`)}" aria-pressed="${MIC.fid === fid && MIC.lang === 'id-ID'}">${MIC.fid === fid && MIC.lang === 'id-ID' ? '■ Stop' : '🎙 Bicara (ID)'}</button>` : ''}<button class="btn primary" type="button" data-cap-debrief="${esc(title)}">Fill the report</button><span class="msg" id="capDbMsg-${fid}" role="status"></span></div>
        <div id="capDbOut-${fid}"></div></details>`;
    }
    // V1.16: first thing on the form, and open when AI is on: one dictated note replaces typing four boxes.
    return `<details class="capdump"${on ? ' open' : ''}><summary>Say it once: one note, AI fills the fields${on ? '' : ' (website only)'}</summary>
      <p class="note">Dictate with your phone keyboard's microphone or type freely (Indonesian, English or mixed). The AI only moves your own words into the fields below; check them before saving. Performance only: health or personal details are left out.</p>
      <label class="field" for="rp-${fid}-dump">Your note<textarea rows="4" id="rp-${fid}-dump" maxlength="${LIMITS.debriefChars}" placeholder="${S.lang === 'id' ? 'mis. Fokus rotasi awal ke turtle. Draft bagus, midlaner cepat rotasi. Lord fight masih telat. Berikutnya: pasang vision sebelum lord.' : 'e.g. We practised the early rotation to turtle. Good draft, fast mid. Still late to the lord fight. Next: vision before lord.'}"></textarea></label>
      <div class="toolbar">${on && micOk() ? `<button class="btn" type="button" data-cap-mic="${esc(`${title}|id-ID`)}" aria-pressed="${MIC.fid === fid && MIC.lang === 'id-ID'}">${MIC.fid === fid && MIC.lang === 'id-ID' ? '■ Stop' : '🎙 Bicara (ID)'}</button><button class="btn" type="button" data-cap-mic="${esc(`${title}|en-US`)}" aria-pressed="${MIC.fid === fid && MIC.lang === 'en-US'}">${MIC.fid === fid && MIC.lang === 'en-US' ? '■ Stop' : '🎙 Speak (EN)'}</button>` : ''}${on ? `<button class="btn" type="button" data-cap-debrief="${esc(title)}">Fill the fields</button>` : ''}<span class="msg" id="capDbMsg-${fid}" role="status"></span></div>
      ${on && micOk() ? '<p class="note">The microphone buttons turn speech into text in your browser (Chrome uses Google\'s speech service). Speak, press Stop, read the text, then "Fill the fields".</p>' : ''}<div id="capDbOut-${fid}"></div></details>`;
  }

  // ---------------------------------------------------------------- report save hooks
  function beforeSave(title, fid) {
    if (!gameOf(title)) return null;
    const s = st(fid);
    if (s.savedFor) throw new Error('Save the games of the previous report first ("Retry saving games" under Games).');
    if (s.pending) throw new Error('Confirm or discard the game you are checking first (under Games).');
    return s.ready.length ? gamesResult(s.ready) : null;
  }
  async function afterSave(title, fid, report) {
    if (!gameOf(title)) return;
    const s = st(fid); if (!s.ready.length) return;
    // Remember which report the games belong to, so a failed save can be retried without a new report.
    s.savedFor = { id: report.id, date: report.date, partner: report.partner, by: report.by, partnerLabel: report.partner }; s.savedIds ||= []; keep(fid);
    const saved = s.ready.map((g, i) => ({ ...g, reportId: report.id, date: report.date, partner: report.partner, gameNo: i + 1, by: report.by }));
    for (const g of saved) {
      // A screenshot counts as confirmed once a saved game lists it (captureIds): no second write that
      // could fail on a stale copy.
      if (!s.savedIds.includes(g.id)) { await put('scrim_games', g); s.savedIds.push(g.id); keep(fid); }
    }
    let al = aliasesOf(title); for (const g of saved) al = learnAliases(al, g);
    if (JSON.stringify(al) !== JSON.stringify(aliasesOf(title))) {
      const doc = { title, aliases: al, origin: 'operational' }; S.aliases = { ...S.aliases, [title]: doc };
      if (S.db) { try { await S.db.collection('player_aliases').doc(sid(title)).set(doc); } catch { /* names are a convenience */ } }
    }
    S.cap[fid] = { pending: null, ready: [] }; keep(fid);
  }
  async function retrySave(title, fid) {
    const s = st(fid); if (!s.savedFor) return;
    await afterSave(title, fid, s.savedFor);
  }

  // ---------------------------------------------------------------- Patterns tab
  const inPeriod = (gs, p) => (p === 'all' ? gs : gs.filter((g) => g.date >= ctx.shiftDay(localToday(), -(Number(p) - 1))));
  const wlRow = (f) => `<tr><td>${esc(f.label)}</td><td class="n">${f.n}</td><td class="n">${f.won}-${f.lost}</td><td class="n">${f.winRate}%</td><td>${f.lowSample ? tag('k-hypothesis', `under ${MIN_SAMPLE} games`) : ''}</td></tr>`;
  function patternsPage(title) {
    const fid = sid(title); const per = S.patPeriod[title] || '14';
    const all = gamesOf(title); const gs = inPeriod(all, per);
    const F = facts(gs, { reports: S.reports, scrims: S.scrims, partners: S.partners });
    const acc = extractionAccuracy(gs);
    const groups = (names) => F.filter((f) => names.includes(f.group) && f.won != null);
    const heroesT = F.filter((f) => f.group === 'hero').sort((a, b) => b.n - a.n).slice(0, 12);
    const bans = F.filter((f) => f.group === 'bans');
    const players = F.filter((f) => f.group === 'player');
    const finds = S.findings.filter((x) => x.title === title).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const dropped = S.patDropped[title];
    const head = `<div class="panel"><div class="lead">Patterns — <em>${esc(title)}</em></div>
      <p>Computed by the hub from coach-confirmed scrim games only. Numbers are counts, not predictions. The AI can write findings from these numbers; you decide what is useful.</p>
      <div class="form"><label class="field" for="pat-${fid}-period">Period<select id="pat-${fid}-period" data-pat-period="${esc(title)}">${[['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days'], ['all', 'All games']].map(([v, l]) => `<option value="${v}" ${v === per ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="stats"><div class="stat"><span class="k">Confirmed games</span><span class="v">${gs.length}</span></div>
      <div class="stat"><span class="k">From screenshots</span><span class="v">${acc.games}</span></div>
      <div class="stat"><span class="k">AI values corrected</span><span class="v">${acc.rate == null ? '—' : `${acc.rate}%`}</span></div>
      <div class="stat"><span class="k">With a draft</span><span class="v">${gs.filter((g) => g.draft?.length).length}</span></div></div>
      ${!gs.length ? `<p class="empty">No confirmed games in this period. Add games in the <b>Scrim reports</b> tab (screenshot or by hand).</p>` : ''}
      ${gs.length && gs.length < MIN_SAMPLE ? banner('synth', `<div>Only ${gs.length} game(s): every split below is an early sign, not a pattern.</div>`) : ''}</div>`;
    if (!gs.length) return head + findingsPanel(title, fid, finds, dropped, F);
    return `${head}
      <div class="cols"><div class="panel"><h2>Results by split</h2><div class="tw"><table><thead><tr><th>Split</th><th class="n">Games</th><th class="n nw">W-L</th><th class="n nw">Win %</th><th><span class="vh">Note</span></th></tr></thead><tbody>${groups(['overall', 'side', 'length', 'draft']).map(wlRow).join('')}</tbody></table></div></div>
      <div class="panel"><h2>Partners and rival stand-ins</h2>${groups(['partner', 'rival']).length ? `<div class="tw"><table><thead><tr><th>Split</th><th class="n">Games</th><th class="n nw">W-L</th><th class="n nw">Win %</th><th><span class="vh">Note</span></th></tr></thead><tbody>${groups(['partner', 'rival']).map(wlRow).join('')}</tbody></table></div>` : '<p class="note">Set the partner level in reports, or plan scrims with "stand-in for" a rival nation, to see these splits.</p>'}</div></div>
      <div class="cols"><div class="panel"><h2>Our heroes (2+ games)</h2>${heroesT.length ? `<div class="tw"><table><thead><tr><th>Hero</th><th class="n">Games</th><th class="n nw">W-L</th><th class="n nw">Win %</th><th><span class="vh">Note</span></th></tr></thead><tbody>${heroesT.map((f) => wlRow({ ...f, label: f.label.replace('Our games with ', '') })).join('')}</tbody></table></div>` : '<p class="note">No hero played twice yet.</p>'}</div>
      <div class="panel"><h2>Banned against us</h2>${bans.length ? `<div class="tw"><table><thead><tr><th>Hero</th><th class="n">Banned</th><th class="n">Of drafts</th><th class="n">Share</th></tr></thead><tbody>${bans.map((f) => `<tr><td>${esc(f.label.replace(' banned against us', ''))}</td><td class="n">${f.count}</td><td class="n">${f.n}</td><td class="n">${f.share}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">Add draft screenshots to see what partners ban against us.</p>'}</div></div>
      <div class="panel"><h2>Players</h2><div class="tw"><table><thead><tr><th>Player</th><th class="n">Games</th><th class="n">K</th><th class="n">D</th><th class="n">A</th><th class="n">Deaths in wins</th><th class="n">Deaths in losses</th><th><span class="vh">Action</span></th></tr></thead><tbody>${players.map((f) => `<tr><td><b>${esc(f.player)}</b></td><td class="n">${f.n}</td><td class="n">${f.kills ?? '—'}</td><td class="n">${f.deaths ?? '—'}</td><td class="n">${f.assists ?? '—'}</td><td class="n">${f.deathsInWins ?? '—'}</td><td class="n">${f.deathsInLosses ?? '—'}</td><td><button type="button" class="linkbtn" data-pat-player="${esc(`${title}|${f.player}`)}">Their page</button></td></tr>`).join('')}</tbody></table></div>
      <p class="note">Averages per game. Scrim numbers depend on the partner: compare a player with their own earlier games (on their page), not with teammates in other roles.</p></div>
      ${findingsPanel(title, fid, finds, dropped, F)}`;
  }
  function findingsPanel(title, fid, finds, dropped, F) {
    const on = !!ai();
    const card = (x) => `<div class="obj"><header><div><span class="note">${esc(x.period)} · ${esc(dayAt(x.createdAt))} · ${esc(x.kind)}${x.lowSample ? ' · early sign' : ''} · sample ${x.sampleN} game${x.sampleN === 1 ? '' : 's'}</span><h3>${esc(x.claim)}</h3></div>${tag(x.status === 'useful' || x.status === 'promoted' ? 'c-Verified' : x.status === 'wrong' ? 'c-Blocked' : x.status === 'known' ? 'k-observed' : 'c-Low', x.status === 'new' ? 'to review' : x.status)}</header>
      ${x.why ? `<p><b>Why it matters:</b> ${esc(x.why)}</p>` : ''}
      <details><summary class="note">The numbers behind it</summary><ul class="plain">${x.facts.map((f) => `<li>${esc(f.label)}: ${f.won != null ? `${f.won}-${f.lost} (${f.winRate}%) in ${f.n} games` : f.count != null ? `${f.count} of ${f.n} drafts (${f.share}%)` : `${f.n} games; K ${f.kills ?? '—'} / D ${f.deaths ?? '—'} / A ${f.assists ?? '—'}${f.deathsInLosses != null ? `; deaths ${f.deathsInWins ?? '—'} in wins vs ${f.deathsInLosses} in losses` : ''}`}${f.lowSample ? ' — low sample' : ''}</li>`).join('')}</ul>${ctx.gameList?.(title, x.games || []) || ''}</details>
      ${x.status !== 'new' ? `<p class="note">Marked ${esc(x.status)} by ${esc(x.statusBy)}, ${esc(dayAt(x.statusAt))}${x.promotedTo ? ` · proposal ${esc(x.promotedTo)}` : ''}</p>` : ''}
      ${x.status === 'promoted' ? '' : `<div class="toolbar">${['useful', 'known', 'wrong'].filter((s) => s !== x.status).map((s) => `<button class="btn small" type="button" data-pat-mark="${esc(`${x.id}|${s}`)}">${s === 'useful' ? 'Useful' : s === 'known' ? 'Already known' : 'Wrong'}</button>`).join('')}<span class="msg" id="patMsg-${x.id}"></span></div>
      <details><summary class="note">Turn into a coaching proposal</summary><div class="form"><label class="field" for="patD-${x.id}">Drill<input type="text" id="patD-${x.id}" value="${esc(x.why)}"></label><label class="field" for="patS-${x.id}">Success criterion (measurable)<input type="text" id="patS-${x.id}" placeholder="e.g. Win 3 of the next 5 games over 20 min"></label></div>
        <div class="toolbar"><button class="btn small" type="button" data-pat-promote="${esc(x.id)}">Send for review</button></div></details>`}</div>`;
    return `<div class="panel"><h2>Findings</h2>
      <p class="note">The AI reads the numbers above plus recent report notes and writes up to ${LIMITS.findings} findings. The hub drops any finding that cites no computed number, uses a number that is not in the facts, or calls something a problem on fewer than ${MIN_SAMPLE} games.</p>
      <div class="toolbar">${on ? `<button class="btn primary" type="button" data-pat-run="${esc(title)}" ${F.length ? '' : 'disabled'}>Look for patterns (AI)</button>` : '<span class="note">AI findings work on the website.</span>'}<span class="msg" id="patRunMsg-${fid}" role="status"></span></div>
      ${dropped?.length ? `<details><summary class="note">${dropped.length} finding(s) from the last run were dropped by the checks</summary><ul class="plain">${dropped.map((d) => `<li>${esc(d.claim || '(no text)')} — <i>${esc(d.why)}</i></li>`).join('')}</ul></details>` : ''}
      ${finds.length ? finds.slice(0, 20).map(card).join('') : '<p class="empty">No findings yet.</p>'}</div>`;
  }

  // Opponent card: our record against partners standing in for this rival.
  function standInLine(title, nation) {
    if (!gameOf(title)) return '';
    const r = standInRecord(gamesOf(title), nation, { reports: S.reports, scrims: S.scrims, partners: S.partners });
    if (!r) return '';
    return `<p class="note"><b>Our scrim record vs stand-ins for ${esc(nation)}:</b> ${r.won}-${r.lost} in ${r.n} confirmed game${r.n === 1 ? '' : 's'} (${r.partners.map(esc).join(', ')})${r.lowSample ? ' — low sample' : ''}.${r.bansAgainst.length ? ` Banned against us: ${r.bansAgainst.map(([h, n]) => `${esc(h)} ×${n}`).join(', ')}.` : ''}</p>`;
  }
  // Today / reports overview: screenshots read but not yet confirmed (older than an hour).
  function waitingCount(title) {
    const hour = Date.now() - 3600_000;
    const used = new Set(S.games.flatMap((g) => g.captureIds || []));
    const open = new Set(Object.values(S.cap).flatMap((x) => [...(x.pending?.captureIds || []), ...x.ready.flatMap((g) => g.captureIds || [])]));
    return Object.entries(S.captures).filter(([id, c]) => c.title === title && !used.has(id) && !open.has(id) && Date.parse(c.createdAt) < hour).length;
  }

  // ---------------------------------------------------------------- events
  async function onChange(e) {
    const t = e.target;
    if (t.dataset?.patPeriod) { S.patPeriod[t.dataset.patPeriod] = t.value; render(); return true; }
    const shot = t.dataset?.capShot; const drft = t.dataset?.capDraft; const more = t.dataset?.capMore;
    const replay = t.dataset?.capReplay;
    if (!shot && !drft && !more && !replay) return false;
    const title = shot || drft || more || replay; const fid = sid(title); const files = [...(t.files || [])].slice(0, 4); if (!files.length) return true;
    const heroes = heroesFor(title);
    if (replay) {
      if (!localOcr(title)) return true;
      const state = st(fid);
      const pending = state.pending;
      const stillCurrent = () => st(fid) === state && state.pending === pending && (pending || !S.rpEdit?.[fid]);
      t.value = '';
      replayDraftScan?.abort();
      const controller = new AbortController();
      replayDraftScan = controller;
      const deadline = setTimeout(() => {
        if (replayDraftScan !== controller) return;
        controller.abort();
        if (stillCurrent()) setMsg(`capMsg-${fid}`, 'Draft scan timed out. Retry the local scan or enter the heroes by hand.', 'err');
      }, 30000);
      setMsg(`capMsg-${fid}`, 'Matching hero portraits locally…');
      try {
        const part = await SC.wait();
        const review = await part.scanReplayDraft({
          file: files[0], heroes: heroes.names, heroIcons: heroIconsOf(part),
          iconReferences: referenceSet(DATA.mlbbHeroIcons, learnedReplayIcons(title)),
          roster: rosterOf(title), signal: controller.signal,
        });
        if (!controller.signal.aborted && stillCurrent()) {
          if (pending) {
            replayDraftReviews.set(pending, review);
            // Replace only the review. The coach may be editing the game while the scan runs.
            const editor = document.getElementById(`cg-${fid}-our`)?.closest('.capedit');
            editor?.querySelector('[data-cap-replay-review]')?.remove();
            editor?.querySelector('.toolbar')?.insertAdjacentHTML('afterend', replayDraftReview(title, fid, review));
          } else {
            const base = blankGame(title, rosterOf(title), state.ready.at(-1)?.ourSide);
            state.pending = { base, captureIds: [], draft: null, fromScreenshot: false };
            replayDraftReviews.set(state.pending, review);
            keep(fid);
            render();
          }
          setMsg(`capMsg-${fid}`, 'Draft scan ready to review.', 'ok');
        }
      } catch (err) {
        if (!controller.signal.aborted && stillCurrent()) setMsg(`capMsg-${fid}`, err.message, 'err');
      } finally {
        clearTimeout(deadline);
        if (replayDraftScan === controller) replayDraftScan = null;
      }
      return true;
    }
    const day = () => val(`rp-${fid}-date`) || localToday();
    // One screenshot, read as a draft, a second screen of the game, or a new game.
    async function readOne(file, kind, n) {
      const s = st(fid);
      setMsg(`capMsg-${fid}`, `${n ? `Screenshot ${n}: r` : 'R'}eading the ${kind === 'draft' ? 'draft' : 'screenshot'}… (10–20 s)`);
      const image = await prepImage(file);
      const out = await ai().call({ action: kind === 'draft' ? 'draft' : 'scoreboard', title, day: day(), image });
      if (kind !== 'draft' && n > 1 && out.raw?.screen_kind === 'draft_or_loading') return readOne(file, 'draft', n);   // a draft picked together with the result screen
      if (kind === 'draft') {
        if (!s.pending) throw new Error('Add the end-of-game screenshot first, then the draft.');
        const d = proposeDraft({ title, raw: out.raw, heroes });
        if (d.issues.some((i) => i.level === 'block')) throw new Error(d.issues[0].text);
        s.pending.draft = d; s.pending.captureIds = [...(s.pending.captureIds || []), out.captureId];
        s.pending.base = heroesFromDraft(s.pending.base, d, heroes);
        if (s.pending.ai) s.pending.ai = heroesFromDraft(s.pending.ai, d, heroes);
        return 'draft';
      }
      if (kind === 'more') {
        if (!s.pending) throw new Error('Add the end-of-game screenshot first.');
        const b = proposeGame({ title, raw: out.raw, roster: rosterOf(title), aliases: aliasesOf(title), heroes, pools: fillPools(title) });
        if (b.issues.some((i) => i.level === 'block')) throw new Error(b.issues[0].text);
        const m = mergeGames(s.pending.base, b);
        s.pending.base = { ...m.game, issues: m.game.issues };
        if (s.pending.ai) s.pending.ai = mergeGames(s.pending.ai, b).game;
        s.pending.captureIds = [...(s.pending.captureIds || []), out.captureId];
        return 'more';
      }
      const p = proposeGame({ title, raw: out.raw, roster: rosterOf(title), aliases: aliasesOf(title), heroes, pools: fillPools(title) });
      if (p.issues.some((i) => i.level === 'block')) { s.pending = { base: p, ai: JSON.parse(JSON.stringify(p)), captureIds: [out.captureId], draft: null, fromScreenshot: true }; return 'blocked'; }
      const dup = findDuplicate(p, [...s.ready, ...gamesOf(title).filter((g) => g.date === day())]);
      if (dup) p.issues.unshift({ level: 'check', text: `This looks like a game already added (${dup}): same kill score and duration. Discard it if it is the same game.` });
      s.pending = { base: p, ai: JSON.parse(JSON.stringify(p)), captureIds: [out.captureId], draft: null, fromScreenshot: true };
      return 'game';
    }
    try {
      syncPending(title, fid);
      const done = [];
      for (let i = 0; i < files.length; i++) {
        const kind = drft ? 'draft' : more || i > 0 ? 'more' : 'game';
        const r = await readOne(files[i], kind, files.length > 1 ? i + 1 : 0);
        done.push(r); keep(fid); S.capFresh = true; render();
        if (r === 'blocked') break;
      }
      const drafts = done.filter((x) => x === 'draft').length; const extra = done.filter((x) => x === 'more').length;
      if (done.at(-1) !== 'blocked' && (drafts || extra)) {
        setMsg(`capMsg-${fid}`, !extra ? 'Draft read: heroes filled from it.' : `${extra} more screen${extra > 1 ? 's' : ''} merged (empty values filled, disagreements highlighted).${drafts ? ' Draft read: heroes filled from it.' : ''}`, 'ok');
      }
    } catch (err) { keep(fid); render(); setMsg(`capMsg-${fid}`, err.message, 'err'); }
    finally { if (t) t.value = ''; }
    return true;
  }
  // The form of a game is long: when it opens or closes, the page stays with the games instead of landing further down.
  const show = (sel, block) => document.querySelector(sel)?.scrollIntoView?.({ block });
  // A hand-typed Dota game starts as Radiant; choosing Dire turns all ten rows round.
  function turnSides(id, was, now) {
    const fid = /^cg-(.+)-our$/.exec(id)?.[1]; const pend = fid && st(fid).pending; if (!pend || pend.fromScreenshot || !now || now === was) return;
    for (const [i] of pend.base.players.entries()) { const el = document.getElementById(`cg-${fid}-${i}-side`); if (el?.value) el.value = el.value === now ? was : now; }
  }
  // What is typed or tapped in a game is kept on this device at once, so a closed browser loses nothing.
  function typed(el) {
    const box = el?.closest?.('.capedit'); if (!box) return; syncQuick(box);
    const title = box.dataset.title; const fid = sid(title); if (!st(fid).pending) return; syncPending(title, fid); keep(fid);
  }
  async function onClick(t) {
    const d = t.dataset || {};
    if (d.capSeg) { const was = val(d.capSeg); const now = tapChoice(t); turnSides(d.capSeg, was, now); typed(t); return true; }
    if (d.capQuick) { tapHero(t, S.lang); typed(t); return true; }
    if (d.capApplyReplay) {
      const title = d.capApplyReplay; const fid = sid(title);
      const pending = st(fid).pending;
      const review = pending && replayDraftReviews.get(pending);
      if (!review) return true;
      const { normalizeScannerHeroKey } = await SC.wait();
      const ourSide = val(`cr-${fid}-side`);
      const editor = t.closest('.capedit');
      const checked = (kind) => document.getElementById(`cr-${fid}-${kind}s`)?.checked;
      if (!ourSide || (!checked('pick') && !checked('ban'))) {
        setMsg(`capMsg-${fid}`, 'Select our side and confirm the slot order for picks or bans.', 'err');
        return true;
      }
      const picks = { ours: [], partner: [] };
      pending.base.players.forEach((player, i) => picks[player.side === pending.base.ourSide ? 'ours' : 'partner'].push(i));
      const used = new Set([...editor.querySelectorAll('input[id^="cb-"], input[id$="-hero"]')].map((input) => normalizeScannerHeroKey(input.value)).filter(Boolean));
      let applied = 0;
      let skipped = 0;
      const corrections = [];
      const usedPlayers = new Set([...editor.querySelectorAll('input[id$="-player"]')].map((input) => normalizeScannerHeroKey(input.value)).filter(Boolean));
      for (const { side, kind, index, player, hero: detected, feature } of review.slots) {
        const hero = val(`cr-${fid}-${side}-${kind}-${index}`);
        if (!hero || !checked(kind)) continue;
        const team = side === ourSide ? 'ours' : 'partner';
        const id = kind === 'pick' ? `cg-${fid}-${picks[team][index]}-hero` : `cb-${fid}-${team}-${index}`;
        const input = document.getElementById(id);
        const playerInput = kind === 'pick' && team === 'ours' && document.getElementById(`cg-${fid}-${picks.ours[index]}-player`);
        const playerKey = normalizeScannerHeroKey(player);
        const key = normalizeScannerHeroKey(hero);
        if (!input || input.value.trim() || used.has(key) || (playerKey && playerInput?.value && normalizeScannerHeroKey(playerInput.value) !== playerKey)) { skipped++; continue; }
        input.value = hero;
        if (hero !== detected && feature) corrections.push({ hero, f: feature });
        if (playerInput && !playerInput.value && playerKey && !usedPlayers.has(playerKey)) {
          playerInput.value = player;
          usedPlayers.add(playerKey);
        }
        input.closest('td')?.querySelector('.herochips')?.remove();
        used.add(key);
        applied++;
      }
      if (applied) {
        if (corrections.length) {
          const refs = [...learnedReplayIcons(title), ...corrections];
          const distinct = new Map(refs.map((ref) => [`${ref.hero}:${ref.f}`, ref]));
          try { localStorage.setItem(replayIconKey(title), JSON.stringify([...distinct.values()].slice(-180))); } catch { /* device storage optional */ }
        }
        syncPending(title, fid);
        keep(fid);
        replayDraftReviews.delete(pending);
        t.closest('[data-cap-replay-review]')?.remove();
        capDupInput(editor.querySelector('input[id$="-hero"]'));
      }
      setMsg(`capMsg-${fid}`, applied ? `Filled ${applied} draft slots. ${skipped ? `Skipped ${skipped} filled or duplicate slots. ` : ''}Check the game before confirming.` : 'No empty slots filled. Check your selections and existing heroes.', applied ? 'ok' : 'err');
      return true;
    }
    if (d.capLocal) { openLocalScanner(d.capLocal, 'single'); return true; }
    if (d.capLocalBatch) { openLocalScanner(d.capLocalBatch, 'batch'); return true; }
    if (d.capMic) {
      const [title, lang] = d.capMic.split('|'); const fid = sid(title);
      if (MIC.fid === fid && MIC.lang === lang) { stopMic(); return true; }
      try { startMic(fid, lang); setMsg(`capDbMsg-${fid}`, lang === 'id-ID' ? 'Mendengarkan… bicara sekarang, tekan Stop jika selesai.' : 'Listening… speak now, press Stop when done.', 'ok'); }
      catch (err) { setMsg(`capDbMsg-${fid}`, `The microphone could not start (${err.message}). Type the note instead.`, 'err'); }
      return true;
    }
    if (d.capRetry) { const fid = sid(d.capRetry); try { await retrySave(d.capRetry, fid); render(); setMsg(`capMsg-${fid}`, 'Games saved.', 'ok'); } catch (err) { setMsg(`capMsg-${fid}`, err.message, 'err'); } return true; }
    if (d.capManual) { const title = d.capManual; const fid = sid(title); const s = st(fid); s.pending = { base: blankGame(title, rosterOf(title), s.ready.at(-1)?.ourSide), captureIds: [], draft: null, fromScreenshot: false }; keep(fid); render(); show('.capedit', 'start'); return true; }
    if (d.capDiscard) { const fid = sid(d.capDiscard); st(fid).pending = null; keep(fid); render(); show(`[data-cap-manual="${d.capDiscard}"]`, 'center'); return true; }
    if (d.capRemove) { const [fid, i] = d.capRemove.split('|'); const s = st(fid); s.ready.splice(Number(i), 1); keep(fid); const r = gamesResult(s.ready); fillReport(fid, s.ready.length ? { won: String(r.won), lost: String(r.lost) } : { won: '', lost: '' }); render(); return true; }
    if (d.capHero) {
      const [fid, i, hero] = d.capHero.split('|'); const el = document.getElementById(`cg-${fid}-${i}-hero`);
      if (el) { el.value = hero; el.classList.remove('flag'); el.removeAttribute('aria-invalid'); el.closest('td')?.querySelector('.herochips')?.remove(); }
      return true;
    }
    if (d.capFix) {
      const g = gamesOf(d.capFix.split('|')[0]).find((x) => x.id === d.capFix.split('|')[1]); if (!g) return true;
      const fid = sid(g.title); const s = st(fid);
      if (s.pending) { setMsg(`capMsg-${fid}`, 'Finish or discard the game you are checking first, then press Fix again.', 'err'); document.getElementById(`capMsg-${fid}`)?.scrollIntoView?.({ block: 'center' }); return true; }
      if (S.rpEdit?.[fid]) { setMsg(`rpMsg-${fid}`, 'Save or cancel the report you are editing first, then press Fix again.', 'err'); document.getElementById(`rpMsg-${fid}`)?.scrollIntoView?.({ block: 'center' }); return true; }
      const known = momentsNow(g);
      s.pending = { base: gameToProposal({ ...g, ...(Object.keys(known).length ? { moments: known } : {}) }), captureIds: [], draft: null, fromScreenshot: false, fix: { gameId: g.id, reportId: g.reportId, date: g.date, partner: g.partner, gameNo: g.gameNo, by: g.by } };
      keep(fid); render();
      document.getElementById(`cg-${fid}-our`)?.closest('.capedit')?.scrollIntoView?.({ block: 'start' });
      return true;
    }
    if (d.capConfirm) {
      const title = d.capConfirm; const fid = sid(title); const s = st(fid); if (!s.pending) return true;
      try {
        const { edited, draft, matchId } = readEditor(title, fid, s.pending);
        const fx = s.pending.fix;
        const rec = confirmGame({ ...edited, fixed: !!fx }, { date: fx ? fx.date : (val(`rp-${fid}-date`) || localToday()), partner: fx ? fx.partner : val(`rp-${fid}-partner`), gameNo: fx ? fx.gameNo : s.ready.length + 1, by: fx ? fx.by : (val(`rp-${fid}-by`) || meName()),
          base: s.pending.fromScreenshot ? (s.pending.ai || s.pending.base) : null, captureIds: s.pending.captureIds || [], heroes: heroesFor(title), draft, externalMatchId: matchId, roster: rosterOf(title) });
        if (s.pending.localScan) rec.source = 'local-ocr';
        if (fx) {
          const old = gamesOf(title).find((x) => x.id === fx.gameId);
          rec.reportId = fx.reportId; rec.supersedes = fx.gameId; rec.fixedBy = meName() || S.me; rec.source = old?.source || rec.source; rec.captureIds = old?.captureIds || []; rec.corrections = old?.corrections || [];
          if (old && !draft && !isScrimLog(title)) keptDraft(old, rec);   // the Scrim Log builds its draft from the bans and picks on the form
          if (old && !rec.externalMatchId) rec.externalMatchId = old.externalMatchId || '';
          await put('scrim_games', rec);
          const rep = S.reports.find((r) => r.id === fx.reportId);
          const changed = old ? describeFix(old, rec) : 'values updated';
          let noteErr = false; if (rep) try { const n = ctx.reportNote(rep, { text: `Game ${fx.gameNo} corrected: ${changed}`, by: meName() || S.me }); if (S.db) await S.db.collection('scrim_reports').doc(rep.id).set(n); else Object.assign(rep, n); } catch { noteErr = true; }   // the game itself is saved: a second try would store it again
          ctx.settled?.(); s.pending = null; keep(fid); render(); setMsg(`capMsg-${fid}`, noteErr ? `Game ${fx.gameNo} fixed (${changed}). The note about it on the report could not be saved.` : `Game ${fx.gameNo} fixed (${changed}). A correction note was added to the report.`, noteErr ? 'err' : 'ok');
          return true;
        }
        s.ready.push(rec); s.pending = null; keep(fid);
        const r = gamesResult(s.ready); render(); fillReport(fid, { won: String(r.won), lost: String(r.lost) });
        setMsg(`capMsg-${fid}`, isScrimLog(title) ? `Game ${s.ready.length} confirmed (${rec.result}). Session so far: ${r.won}-${r.lost}.` : `Game ${s.ready.length} confirmed (${rec.result}). Result above updated to ${r.won}-${r.lost}.`, 'ok'); show(`[data-cap-manual="${title}"]`, 'center');
      } catch (err) { setMsg(`capMsg-${fid}`, err.message, 'err'); }
      return true;
    }
    if (d.capDebrief) {
      const title = d.capDebrief; const fid = sid(title); const out = document.getElementById(`capDbOut-${fid}`);
      if (recapOn()) {
        try {
          const text = String(val(`rp-${fid}-dump`) || '').trim();
          if (!text) throw new Error('Paste the recap first.');
          if (text.length > LIMITS.recapChars) throw new Error(`Paste at most ${LIMITS.recapChars} characters at a time.`);
          setMsg(`capDbMsg-${fid}`, 'Reading your recap… (5–15 s)');
          const res = await ai().call({ action: 'recap', title, text, roster: rosterOf(title) });
          const { fields, rows, flags, notPlaced } = checkRecap(title, text, res.raw, { roster: rosterOf(title), today: localToday() });
          if (rows.length && !isScrimLog(title)) ctx.applyRows(fid, title, rows);
          fillReport(fid, fields);
          if (fields.detail || fields.players) { const det = document.getElementById(`rp-${fid}-detail`)?.closest('details'); if (det) det.open = true; }
          const el = document.getElementById(`rp-${fid}-dump`); if (el) el.value = text;
          const n = Object.keys(fields).length + (isScrimLog(title) ? 0 : rows.length);
          setMsg(`capDbMsg-${fid}`, n ? `Filled ${plural(Object.keys(fields).length, 'box', 'boxes')}${rows.length && !isScrimLog(title) ? ` and ${plural(rows.length, 'result line', 'result lines')}` : ''}. Check them, then save.` : 'Nothing could be filled from this text. Type the report below.', n ? 'ok' : 'err');
          const o2 = document.getElementById(`capDbOut-${fid}`);
          if (o2) o2.innerHTML = flags.length || notPlaced ? banner('synth', `<div><ul class="plain">${flags.map((f) => `<li>${f.field === 'rows' || f.field === 'partner' ? '' : `<b>${esc(FLAG_LABEL[f.field] || f.field)}:</b> `}${esc(f.text)}</li>`).join('')}${notPlaced ? `<li>Not placed in any field: ${notPlaced.startsWith('(a part about') ? esc(notPlaced) : `<span data-no-tr>${esc(notPlaced)}</span>`}</li>` : ''}</ul></div>`) : '';
          if (o2 && S.lang === 'id') translateDom(o2, 'id'); else pluralDom(o2);   // written after the page was translated
          for (const f of flags) document.getElementById(`rp-${fid}-${f.field}`)?.setAttribute('aria-invalid', 'true');
        } catch (err) { setMsg(`capDbMsg-${fid}`, err.message, 'err'); }
        return true;
      }
      try {
        const text = checkDebriefInput(val(`rp-${fid}-dump`));
        setMsg(`capDbMsg-${fid}`, 'Sorting your note into the fields…');
        // V1.26: the planned session's drills, so the note is also read per drill (met / not met / not tried).
        const blocks = (S.scrims || []).find((x) => x.id === val(`rp-${fid}-scrim`))?.blocks || [];
        const res = await ai().call({ action: 'debrief', title, text, roster: rosterOf(title), blocks: blocks.map((b) => ({ name: b.name, criterion: b.criterion })) });
        const { fields, flags, notPlaced } = checkDebriefSplit(text, res.raw, rosterOf(title));
        for (const dr of res.raw?.drills || []) if (Number.isInteger(dr.index) && dr.index >= 0 && dr.index < blocks.length && ['yes', 'no', 'not tried'].includes(dr.met)) fields[`dr${dr.index}`] = dr.met;
        fillReport(fid, fields);
        if (fields.detail || fields.players) { const det = document.getElementById(`rp-${fid}-detail`)?.closest('details'); if (det) det.open = true; }
        setMsg(`capDbMsg-${fid}`, `Filled ${Object.keys(fields).length} field(s). Check them, then save.`, 'ok');
        if (out) out.innerHTML = flags.length || notPlaced ? banner('synth', `<div><ul class="plain">${flags.map((f) => `<li><b>${esc(FLAG_LABEL[f.field] || f.field)}:</b> ${esc(f.text)}</li>`).join('')}${notPlaced ? `<li>Not placed in any field: ${notPlaced.startsWith('(a part about') ? esc(notPlaced) : `<span data-no-tr>${esc(notPlaced)}</span>`}</li>` : ''}</ul></div>`) : '';
        if (out && S.lang === 'id') translateDom(out, 'id'); else pluralDom(out);
        for (const f of flags) document.getElementById(`rp-${fid}-${f.field}`)?.setAttribute('aria-invalid', 'true');
      } catch (err) { setMsg(`capDbMsg-${fid}`, err.message, 'err'); }
      return true;
    }
    if (d.patRun) {
      const title = d.patRun; const fid = sid(title); const per = S.patPeriod[title] || '14';
      const gs = inPeriod(gamesOf(title), per); const F = facts(gs, { reports: S.reports, scrims: S.scrims, partners: S.partners });
      const repIds = new Set(gs.map((g) => g.reportId));
      try {
        setMsg(`patRunMsg-${fid}`, 'Looking for patterns… (20–40 s)');
        const earlier = S.findings.filter((f) => f.title === title);
        const pay = digestPayload(F, S.reports.filter((r) => repIds.has(r.id)), { earlier });
        const res = await ai().call({ action: 'digest', title, ...pay });
        const { kept, dropped } = checkFindings(res.raw, F, { reportIds: [...repIds], earlier });
        const period = per === 'all' ? 'all games' : `last ${per} days`;
        const recs = kept.map((f) => findingRecord({ title, period, f, factList: F, model: res.model, by: meName() }));
        for (const r of recs) await put('pattern_findings', r);
        S.patDropped[title] = dropped; render();
        setMsg(`patRunMsg-${fid}`, kept.length ? `${kept.length} finding(s) added${dropped.length ? `, ${dropped.length} dropped by the checks` : ''}. Mark each one.` : `No finding passed the checks${dropped.length ? ` (${dropped.length} dropped)` : ''}. Nothing new to act on.`, kept.length ? 'ok' : '');
      } catch (err) { setMsg(`patRunMsg-${fid}`, err.message, 'err'); }
      return true;
    }
    if (d.patMark) {
      const [fidId, status] = d.patMark.split('|'); const x = S.findings.find((f) => f.id === fidId); if (!x) return true;
      try { await put('pattern_findings', markFinding(x, { status, by: meName() || S.me })); render(); }
      catch (err) { setMsg(`patMsg-${fidId}`, err.message, 'err'); }
      return true;
    }
    if (d.patPromote) {
      const x = S.findings.find((f) => f.id === d.patPromote); if (!x) return true;
      try {
        const drill = val(`patD-${x.id}`).trim(); const success = val(`patS-${x.id}`).trim();
        if (!drill || !success) throw new Error('Add a drill and a measurable success criterion.');
        const ev = ctx.staffObservation({ title: x.title, observation: x.claim, source: `Pattern finding ${x.id} (${x.period})`, kind: x.lowSample ? 'hypothesis' : 'observed', n: x.sampleN, context: 'national', by: meName() || S.me });
        const rec = ctx.recommendationRecord({ problem: x.claim, drill, success, explanation: `From the Patterns tab: ${x.facts.map((f) => f.label).join('; ')}.`, priority: 2, confidence: ev.confidence, area: 'staff', findings: [ev.id] }, [ev]);
        const obj = ctx.propose(rec, { title: x.title, by: meName() || S.me, rulesSnapshot: ctx.rulesFor(x.title) });
        await ctx.saveObj(obj);
        const n = markFinding(x, { status: 'promoted', by: meName() || S.me, promotedTo: obj.id });
        await put('pattern_findings', n);
        render(); setMsg(`patMsg-${x.id}`, `Sent to ${ctx.owner(x.title).name} for review.`, 'ok');
      } catch (err) { setMsg(`patMsg-${x.id}`, err.message, 'err'); }
      return true;
    }
    if (d.patPlayer) { const [title, player] = d.patPlayer.split('|'); location.hash = `players?t=${encodeURIComponent(title)}&p=${encodeURIComponent(player)}`; return true; }
    return false;
  }

  // Subscriptions (website build: the shared database; artifact build: this tab only).
  function subscribe(db) {
    db.collection('scrim_games').onSnapshot((snap) => { S.games = snap.docs.map((x) => x.data()).filter((x) => x?.origin === 'operational'); ctx.settled?.(); render(); }, () => {});
    db.collection('scrim_captures').onSnapshot((snap) => { S.captures = Object.fromEntries(snap.docs.map((x) => [x.id, x.data()]).filter(([, x]) => x?.origin === 'operational')); render(); }, () => {});
    db.collection('pattern_findings').onSnapshot((snap) => { S.findings = snap.docs.map((x) => x.data()).filter((x) => x?.origin === 'operational'); render(); }, () => {});
    db.collection('player_aliases').onSnapshot((snap) => { S.aliases = Object.fromEntries(snap.docs.map((x) => x.data()).filter((x) => x?.origin === 'operational' && x.title).map((x) => [x.title, x])); }, () => {});
  }

  return { gamesSection, reportGames, debriefSection, beforeSave, afterSave, patternsPage, standInLine, waitingCount, onChange, onClick, subscribe, prepImage, attachLocalScanner, typed, sync: syncQuick, warm: () => SC.warm() };
}
