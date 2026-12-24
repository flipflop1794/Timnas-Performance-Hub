// V1.65 the games of a saved report, one block each: how it ended, our five, the key moments, and where it opens in the
// video. One look for every title; before, picks stood in a table that a phone squeezed to one word a line, maps and
// matches in one long sentence. Text in both languages here, names and numbers as they were saved.
import { rowKind, rowResult, placementPoints } from '../core/comp_rows.js';
import { heroPic, heroKey } from './hero_pic.js';

export const unitName = (title) => ({ cs: 'Map', br: 'Match', foot: 'Match' }[rowKind(title)] || 'Game');
// ctx: S, esc, moments() (src/hub/moments_ui.js), linkOf(report, no) (links into the video, null while there is none), heroes: names with a portrait
export function reportGamesUi({ S, esc, moments, noted = null, linkOf, heroes = [] }) {
  const T = (en, id) => (S.lang === 'id' ? id : en); const faces = new Set(heroes.map(heroKey));
  const TILE = { win: ['w', 'W', 'M', 'won', 'menang'], loss: ['l', 'L', 'K', 'lost', 'kalah'], draw: ['d', 'D', 'S', 'draw', 'seri'] };
  const tile = (x) => (x.place ? `<i class="p" role="img" aria-label="${T(`place ${x.place}`, `peringkat ${x.place}`)}">#${x.place}</i>` : TILE[x.result] ? `<i class="${TILE[x.result][0]}" role="img" aria-label="${T(TILE[x.result][3], TILE[x.result][4])}">${T(TILE[x.result][1], TILE[x.result][2])}</i>` : '');
  const pick = (title, p) => `<li>${/^MLBB/.test(title) ? heroPic(p.hero, faces) : ''}<b>${esc(p.hero || '–')}</b><span>${esc(p.player || '–')}</span><i>${esc(p.kda)}</i></li>`;
  // On a phone the facts take a line of their own; a score alone stays beside the name.
  const facts = (x) => { const t = x.facts.filter(Boolean).join(', '); return t ? `<span class="note${!x.fix && t.length < 9 ? ' in' : ''}">${esc(t)}</span>` : ''; };
  // list: [{ no, result or place, facts: [text], picks: [{ hero, player, kda }], ours: 'bans', theirs: 'bans', note, vod, m: key moments, fix: 'title|game id' }]
  function blocks(r, list) {
    if (!list.length) return ''; const U = unitName(r.title);
    return `<ul class="rg" data-no-tr>${list.map((x) => { const at = `${U} ${x.no}`; const link = linkOf?.(r, x.no) || null; const said = x.m && Object.keys(x.m).length ? moments().line(r.title, x.m, link?.at, at) : '';
      return `<li><div class="rg-h"><span class="last5">${tile(x)}</span><b>${at}</b>${facts(x)}${link?.start(at) || ''}${x.fix ? `<button type="button" class="linkbtn" data-cap-fix="${esc(x.fix)}">${T('Fix', 'Perbaiki')}<span class="vh"> ${at}</span></button>` : ''}</div>
        ${x.picks?.length ? `<ul class="rg-p">${x.picks.map((p) => pick(r.title, p)).join('')}</ul>` : ''}${said ? `<p class="rg-m">${said}</p>` : ''}
        ${x.ours || x.theirs ? `<p class="note">${T('Our bans', 'Ban kita')}: ${esc(x.ours || '–')}. ${T('Their bans', 'Ban lawan')}: ${esc(x.theirs || '–')}.</p>` : ''}${x.note || x.vod ? `<p class="note">${esc(x.note || '')}${x.vod && !link ? ` <a href="${esc(x.vod)}" target="_blank" rel="noopener noreferrer">VOD</a>` : ''}</p>` : ''}</li>`; }).join('')}</ul>`;
  }
  // The rows typed in the report itself: maps, matches of a lobby, football scores, or games without a screenshot.
  const SIDE = { blue: ['blue side', 'sisi biru'], red: ['red side', 'sisi merah'] };
  const FACTS = {
    cs: (x) => [x.map, `${x.us}-${x.them}${x.ot ? T(' after overtime', ' setelah overtime') : ''}`, x.ct != null ? T(`${x.ct} rounds won on CT`, `${x.ct} ronde menang di CT`) : ''],
    br: (x) => [x.map, T(`${x.kills} ${x.kills === 1 ? 'elimination' : 'eliminations'}`, `${x.kills} eliminasi`), T(`${x.pts ?? placementPoints(x.place) + x.kills} points`, `${x.pts ?? placementPoints(x.place) + x.kills} poin`)],
    foot: (x) => [`${x.us}-${x.them}${x.extra === 'et' ? T(' after extra time', ' setelah perpanjangan waktu') : ''}`, x.extra === 'pk' ? T(`${x.penUs}-${x.penThem} on penalties`, `${x.penUs}-${x.penThem} lewat adu penalti`) : ''],
    moba: (x) => [x.side ? T(...(SIDE[x.side] || [x.side, x.side])) : ''],
  };
  function rows(r) {
    const kind = rowKind(r.title); return FACTS[kind] ? blocks(r, (r.rows || []).map((x, i) => ({ no: i + 1, m: noted ? noted(r, i + 1) : x.m, facts: FACTS[kind](x), ...(kind === 'br' ? { place: x.place } : { result: rowResult(r.title, x) }) }))) : '';
  }
  return { blocks, rows };
}
