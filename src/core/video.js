// V1.65 a video link with its minute. The coach or analyst pastes one link per game, copied at the moment the game starts
// (YouTube, Twitch and Google Drive all offer that). From then on every key moment of the game opens in the video, and a
// finding of the model comes with the moments behind it. Kept in the video library (kind "own"), one record per game, so
// the analyst's marks hang on the same record; an opponent's match carries its link itself. No database update is needed.
import { momentsOf } from './moments.js';
import { localDay } from './dates.js';

const need = (c, m) => { if (!c) throw new Error(m); };

// ---------------------------------------------------------------- times
// "1:02:30", "62:30", "1h2m30s", "750" or "750s" → seconds; '' → null; anything else → NaN.
export function seconds(text) {
  const t = String(text ?? '').trim().toLowerCase(); if (!t) return null;
  let m = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]?\d)$/.exec(t.replace(/\./g, ':')); if (m) return (Number(m[1] || 0) * 60 + Number(m[2])) * 60 + Number(m[3]);
  m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t); return m && (m[1] || m[2] || m[3]) ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : NaN;
}
export const clock = (s) => { const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = String(Math.floor(s % 60)).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const hms = (s) => { const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return `${h ? `${h}h` : ''}${h || m ? `${m}m` : ''}${Math.floor(s % 60)}s`; };

// ---------------------------------------------------------------- links
// Only these players open at a time given in the link. Every other link still opens; the minute then stands next to it.
const SITES = [
  { name: 'YouTube', host: /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/, put: (u, s) => u.searchParams.set('t', String(s)),
    tidy: (u) => { const id = u.hostname.endsWith('youtu.be') ? u.pathname.slice(1) : /^\/(live|shorts|embed|v)\/([\w-]+)/.exec(u.pathname)?.[2] || u.searchParams.get('v'); return id ? new URL(`https://www.youtube.com/watch?v=${encodeURIComponent(id.replace(/\/.*$/, ''))}`) : u; } },
  { name: 'Twitch', host: /(^|\.)twitch\.tv$/, path: /\/videos?\//, put: (u, s) => u.searchParams.set('t', hms(s)) },
  { name: 'Google Drive', host: /^drive\.google\.com$/, put: (u, s) => u.searchParams.set('t', hms(s)) },
  { name: 'Vimeo', host: /(^|\.)vimeo\.com$/, put: (u, s) => { u.hash = `t=${s}s`; } },
  { name: '', path: /\.(mp4|webm|mov|m4v)$/i, put: (u, s) => { u.hash = `t=${s}`; } },
];
const siteOf = (u) => SITES.find((x) => (!x.host || x.host.test(u.hostname)) && (!x.path || x.path.test(u.pathname))) || null;
const NOISE = ['t', 'start', 'time_continue', 'si', 'feature', 'pp', 'ab_channel', 'usp', 'list', 'index', 'fbclid', 'gclid', 'utm_source', 'utm_medium', 'utm_campaign'];
// A pasted link → { url without its time, start in seconds or null, jumps: does the player open at a time }.
export function readVideo(text) {
  let raw = String(text || '').trim(); if (/^(www\.|m\.)?(youtube\.com|youtu\.be|twitch\.tv|drive\.google\.com|vimeo\.com)\//i.test(raw)) raw = `https://${raw}`;
  let u = null; try { u = new URL(raw); } catch { /* not a link */ }
  need(u && /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !/\s/.test(raw), 'A full video link (https://…) is required.'); u.protocol = 'https:';
  const at = ['t', 'start', 'time_continue'].map((k) => u.searchParams.get(k)).find(Boolean) || /(?:^|[#&])t=([\dhms:.]+)/.exec(u.hash)?.[1] || ''; const start = at ? seconds(at.replace(/\.\d+$/, '')) : null;
  const site = siteOf(u); for (const k of NOISE) u.searchParams.delete(k); if (/^#?(t=.*)?$/.test(u.hash)) u.hash = ''; if (site?.tidy) u = site.tidy(u);
  need(u.href.length <= 600, 'This link is too long. Copy it from the share button of the video.');
  return { url: u.href.replace(/#$/, ''), start: Number.isFinite(start) ? start : null, jumps: !!site };
}
export const tryVideo = (text) => { try { return readVideo(text); } catch { return null; } };
export const canJump = (url) => { try { return !!siteOf(new URL(url)); } catch { return false; } };
// The link that opens the video at this second (or the plain link, where the player cannot).
export function videoAt(url, s) { let u; try { u = new URL(url); } catch { return url; } const site = siteOf(u); if (!site || !(s > 0)) return url; site.put(u, Math.floor(s)); return u.href; }

// ---------------------------------------------------------------- one record per game
export const gameRef = (o) => `${o.reportId}#${o.no}`;
// The boxes of one report, game by game: a link, or only a time when the game is in the same video as the one before.
// → [{ no, url, start }], or an error that names the game. word: "Game", "Map" or "Match".
export function readStarts(boxes, word = 'Game') {
  const out = []; let last = null;
  for (const { no, text } of boxes) {
    const t = String(text || '').trim(); if (!t) continue; const at = `${word} ${no}: `; let v; const s = seconds(t);
    if (Number.isFinite(s)) { need(last, `${at}paste the video link first; a time alone works from the second game on.`); v = { url: last.url, start: s }; }
    else { try { const x = readVideo(t); v = { url: x.url, start: x.start ?? 0 }; } catch (e) { throw new Error(at + e.message.charAt(0).toLowerCase() + e.message.slice(1)); } }
    const same = out.find((x) => x.url === v.url && x.start === v.start); need(!same, `${at}this is the same moment as ${word.toLowerCase()} ${same?.no}. Copy the link where ${word.toLowerCase()} ${no} starts.`);
    out.push({ no, ...v }); last = v;
  }
  return out;
}
// Minutes of the moments, as the video shows them: { lord1: '1:12:10' } → seconds. A link copied at the moment works too.
export function readTimes(title, raw, { start = 0, moments = {}, at = '' } = {}) {
  const out = {};
  for (const d of momentsOf(title)) {
    const t = String(raw?.[d.k] ?? '').trim(); if (!t || moments[d.k] == null) continue; let s = seconds(t); if (!Number.isFinite(s)) s = tryVideo(t)?.start ?? NaN;
    need(Number.isFinite(s), `${at}time must look like 12:30 (or 1:02:30).`); need(s >= start && s <= start + 3 * 3600, `${at}this time lies outside the game. Take it from the video, not from the game clock.`); out[d.k] = s;
  }
  return out;
}
export function gameVideo({ title, report, no, url, start = 0, times = {}, by, word = 'game' }, old = null, now = new Date()) {
  need(report?.id && no > 0, 'Which game is this about?'); need(by && by.trim(), 'Who added it is required.'); const ref = `${report.id}#${no}`;
  return { ...(old || {}), id: old?.id || `OV-${report.id}-${no}`.replace(/[^\w-]/g, '').slice(0, 120), kind: 'own', title, nation: '', ref, reportId: report.id, no, url, start, times, event: `Scrim vs ${report.partner}, ${word} ${no}`, date: report.date, marks: old?.marks || [],
    by: old?.by || by.trim(), reviewed: old?.reviewed || false, origin: 'operational', added: old?.added || localDay(now), at: now.toISOString(), retired: false };
}
export const ownVideos = (vods, title) => (vods || []).filter((v) => v.kind === 'own' && v.title === title && !v.retired);
