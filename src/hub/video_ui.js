// V1.65 videos on the pages: the form under a saved report (one paste per game), the link of a key moment, and the clips
// behind a finding. Loads together with the model page (src/hub/model_ui.js). Rules in src/core/video.js and clips.js; text
// in both languages here.
import { clock, videoAt, readStarts, readTimes, gameVideo, ownVideos } from '../core/video.js';
import { videosOf, videoOf, clipOf, clipsFor, clipsOf, knownAt } from '../core/clips.js';
import { momentsOf, momentBy, optionLabel } from '../core/moments.js';
import { rowKind } from '../core/comp_rows.js';
import * as X from '../core/model_text.js';
import { niceDay } from '../core/dates.js';

export function videoUi(ctx) {
  const { S, esc, setMsg, render, meName } = ctx; const T = (en, id) => (S.lang === 'id' ? id : en); const lang = () => (S.lang === 'id' ? 'id' : 'en');
  const sid = (t) => String(t).replace(/\W+/g, '_'); const val = (id) => document.getElementById(id)?.value ?? '';
  const unit = (title) => ({ cs: 'Map', br: 'Match', foot: 'Match' }[rowKind(title)] || 'Game');

  // The videos of a title, looked up again only when a record changed (every save puts a new list in place).
  const memo = new Map();
  function videos(title) {
    const now = [S.vods, S.games, S.reports, S.rivals]; const m = memo.get(title); if (m && m.now.every((x, i) => x === now[i])) return m.V;
    const V = videosOf(title, { vods: S.vods, games: S.games || [], reports: S.reports, notes: S.rivals || [] }); memo.set(title, { now, V }); return V;
  }

  // ---------------------------------------------------------------- one link
  // What stands on it is always the time in the video: exactly there, or "from" where to watch on.
  const label = (c) => (c.how === 'whole' ? T('video of the session', 'video sesi') : c.how === 'typed' || c.how === 'clock' ? clock(c.t) : c.t ? T(`from ${clock(c.t)}`, `mulai ${clock(c.t)}`) : T('from the start', 'dari awal'));
  const anchor = (c, about = '') => (c ? `<a class="clip" href="${esc(c.href)}" target="_blank" rel="noopener noreferrer"${about ? ` aria-label="${esc(`${T('Watch', 'Tonton')} ${about}, ${label(c)}`)}"` : ''}>${esc(label(c))}</a>` : '');
  // For the games of a saved report: the link to the start of one game, and to those of its moments whose minute is known.
  function linkOf(r, no) {
    const o = { id: `${r.id}#${no}`, reportId: r.id, no }; const v = videoOf(videos(r.title), o); if (!v || v.whole) return null;
    return { start: (about) => `<a class="clip" href="${esc(videoAt(v.url, v.start))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`${T('Watch', 'Tonton')} ${about}`)}">Video</a>`, at: (k, about) => { const c = clipOf(r.title, o, v, k); return c.t === v.start ? '' : anchor(c, about); } };   // at the very start: the game's own link is enough
  }

  // ---------------------------------------------------------------- clips behind a finding
  // In words: when, against whom, what happened to this point, how the game ended.
  function about(model, c) {
    const l = lang(); const { o } = c; const d = c.k ? momentBy(model.title, c.k) : null; const v = d && d.kind !== 'count' ? o.m?.[c.k] : null;
    const what = v == null ? '' : d.kind === 'who' && v === 'us' ? T('ours', 'kita dapat') : d.kind === 'who' && v === 'them' ? T('theirs', 'lawan dapat') : X.low(optionLabel(model.title, c.k, v, l));
    const res = model.engine === 'points' || (o.us != null && o.them != null) ? X.resultWord(model, o, l) : o.y === 1 ? T('we won', 'kita menang') : o.y === 0 ? T('we lost', 'kita kalah') : o.y == null ? '' : T('a draw', 'seri');
    return `${X.gameLabel(model, o, l)}${what || res ? ': ' : ''}${[what, res].filter(Boolean).join(', ')}`;
  }
  const row = (model, c, cls = '') => `<li${cls ? ` class="${cls}"` : ''}>${anchor(c, X.gameLabel(model, c.o, lang()))}<span>${esc(about(model, c))}</span></li>`;
  // Behind one point of the model. Without a video there is nothing, unless `ask` is set: then one line says how to get it.
  function behind(model, f, { ask = false, max = 3 } = {}) {
    const V = videos(model.title); const c = clipsFor(model.title, f, model.ours, V, { bad: max });
    if (!c.bad.length && !c.good.length) return ask && !c.games && ctx.canWrite(model.title) && model.own.games ? `<p class="note">${T('Paste the video link of a game under its report, and the moments to watch appear here.', 'Tempel tautan video sebuah game di bawah laporannya, dan momen yang perlu ditonton muncul di sini.')} <a href="#${esc(ctx.reportTab(model.title))}">${T('Open the reports', 'Buka laporan')}</a></p>` : '';
    return `<div class="watch"><div class="h3">${T('Watch it together', 'Tonton bersama')}</div>${c.bad.length ? `<ul class="mclip">${c.bad.map((x) => row(model, x)).join('')}</ul>` : ''}${c.good.length ? `<p class="note mclip-h">${T('And how it looks when it works', 'Dan begini kalau berhasil')}</p><ul class="mclip good">${c.good.map((x) => row(model, x)).join('')}</ul>` : ''}
      <div class="toolbar"><button type="button" class="btn small" data-vd-copy="${esc(`${model.title}|${f.k}`)}">${T('Copy the links for the players', 'Salin tautan untuk pemain')}</button><span class="msg" id="vdC-${sid(model.title)}-${f.k}" role="status"></span></div></div>`;
  }
  const pattern = (model, p) => { const xs = clipsOf(model.title, p.ids, model.ours, videos(model.title), { good: p.good }); return xs.length ? `<ul class="mclip">${xs.map((x) => row(model, x)).join('')}</ul>` : ''; };
  // The newest games behind an AI finding, lost ones first.
  function gameList(title, ids) { const V = videos(title); if (S.mode === 'demo' || !V.size) return ''; const model = ctx.modelOf(title); const xs = clipsOf(title, ids, model.ours, V); return xs.length ? `<div class="h3" data-no-tr>${T('Watch these games', 'Tonton game ini')}</div><ul class="mclip" data-no-tr>${xs.map((x) => row(model, x)).join('')}</ul>` : ''; }
  // The same list as a message for the team's group.
  function message(model, f) {
    const l = lang(); const c = clipsFor(model.title, f, model.ours, videos(model.title)); const line = (x, i) => `${i + 1}. ${about(model, x)} (${label(x)})\n${x.href}`;
    return [`${model.title}: ${X.low(X.nameOf(f, l))}`, ...(c.bad.length ? [T('Watch before practice:', 'Tonton sebelum latihan:'), ...c.bad.map(line)] : []), ...(c.good.length ? [T('How it looks when it works:', 'Begini kalau berhasil:'), ...c.good.map(line)] : [])].join('\n');
  }
  // What an opponent does, in their matches: the clips of one habit.
  function habit(title, f, obs, strong) { const V = videos(title); if (!V.size) return ''; const c = clipsFor(title, f, obs, V, { bad: strong ? 0 : 2, good: strong ? 2 : 0 }); return [...c.good, ...c.bad].map((x) => anchor(x, `${niceDay(x.o.date, lang())}${x.o.partner ? ` vs ${x.o.partner}` : ''}`)).join(' '); }

  // ---------------------------------------------------------------- the form under a saved report
  const count = (r, games) => Math.min(9, Math.max(games.length, (r.rows || []).length, r.result?.mode === 'points' ? r.result.played || 0 : (r.result?.won || 0) + (r.result?.lost || 0) + (r.result?.drawn || 0)));
  const asked = (title) => momentsOf(title).filter((d) => d.kind !== 'count' && !knownAt(title, d.k));   // the minute of the others follows from the start of the game
  const gamesOf = (r) => (S.games || []).filter((g) => g.reportId === r.id); const momentsIn = (r, no, games) => ({ ...((r.rows || [])[no - 1]?.m || {}), ...(games.filter((g) => g.gameNo === no).at(-1)?.moments || {}), ...((S.rivals || []).filter((n) => n.kind === 'moments' && (n.ref === `${r.id}#${no}` || games.some((g) => g.gameNo === no && g.id === n.ref))).reduce((a, n) => ({ ...a, ...n.moments }), {})) });
  function onReport(r) {
    if (S.mode === 'demo') return ''; const games = gamesOf(r); const n = count(r, games); if (!n) return ''; const V = videos(r.title); const have = Array.from({ length: n }, (_, i) => { const v = V.get(`${r.id}#${i + 1}`); return v || null; }); const known = have.filter(Boolean).length; const can = ctx.canWrite(r.title); if (!known && !can) return '';
    const id = `vd-${sid(r.id)}`; const U = unit(r.title); const one = U.toLowerCase(); let last = '';
    // A game in the same video as the one before shows only its time, the way it is typed.
    const shown = have.map((v) => { if (!v) return ''; const same = v.url === last; last = v.url; return same ? clock(v.start) : videoAt(v.url, v.start); });
    const times = have.map((v, i) => { const m = momentsIn(r, i + 1, games); const ds = v?.id ? asked(r.title).filter((d) => m[d.k] != null) : []; return ds.length ? `<fieldset class="vd-t"><legend>${U} ${i + 1}</legend>${ds.map((d) => `<label for="${id}-${i + 1}-${d.k}"><span>${esc(d.name[lang()])}: ${esc(X.low(optionLabel(r.title, d.k, m[d.k], lang())))}</span><input type="text" inputmode="numeric" autocomplete="off" id="${id}-${i + 1}-${d.k}" value="${v.times[d.k] != null ? clock(v.times[d.k]) : ''}" placeholder="${clock(v.start + 580)}"></label>`).join('')}</fieldset>` : ''; }).join('');
    return `<details class="km vd" data-no-tr><summary>${T('Videos', 'Video')} <span class="note">${known ? T(`${known} of ${n}`, `${known} dari ${n}`) : T('none yet', 'belum ada')}</span></summary>
      ${can ? `<div class="vd-g">${shown.map((x, i) => `<div class="vd-r"><label for="${id}-${i + 1}">${U} ${i + 1}</label><input type="text" id="${id}-${i + 1}" value="${esc(x)}" autocomplete="off" placeholder="${i ? T('link, or the time in the same video', 'tautan, atau waktu di video yang sama') : 'https://'}">${have[i] ? anchor({ href: videoAt(have[i].url, have[i].start), how: 'whole' }, `${one} ${i + 1}`).replace(/>[^<]*<\/a>/, `>${T('Open', 'Buka')}</a>`) : ''}</div>`).join('')}</div>
      <p class="note">${T(`Copy the link at the moment the ${one} starts: in YouTube "Share" with "Start at", in Google Drive "Copy link to this time". When the next ${one} is in the same video, its time is enough, for example 1:02:30.`, `Salin tautan tepat saat ${one} dimulai: di YouTube "Bagikan" lalu "Mulai dari", di Google Drive "Salin link ke waktu ini". Kalau ${one} berikutnya ada di video yang sama, cukup waktunya, misalnya 1:02:30.`)}</p>
      ${times ? `<details class="howto"><summary>${T('Minutes of the key moments (optional)', 'Menit momen kunci (opsional)')}</summary><p class="note">${T('The time the video shows at that moment. Without it, the link opens where the moment can first happen.', 'Waktu yang ditunjukkan video pada momen itu. Tanpa ini, tautan terbuka di waktu paling awal momen itu bisa terjadi.')}</p>${times}</details>` : ''}
      <div class="toolbar"><button type="button" class="btn" data-vd-save="${esc(r.id)}">${T('Save videos', 'Simpan video')}</button><span class="msg" id="${id}-msg" role="status"></span></div>`
    : `<p>${have.map((v, i) => (v ? `<a class="clip" href="${esc(videoAt(v.url, v.start))}" target="_blank" rel="noopener noreferrer">${U} ${i + 1}</a>` : '')).filter(Boolean).join(' ')}</p>`}</details>`;
  }

  // ---------------------------------------------------------------- taps
  async function onClick(b) {
    const d = b.dataset;
    if (d.vdCopy) {
      const [title, k] = d.vdCopy.split('|'); const model = ctx.modelOf(title); const f = model.factors.find((x) => x.k === k); const id = `vdC-${sid(title)}-${k}`;
      try { await navigator.clipboard.writeText(message(model, f)); setMsg(id, T("Copied: paste it in the team's group.", 'Tersalin: tempel di grup tim.'), 'ok'); } catch { setMsg(id, T('Copy did not work on this device.', 'Tidak bisa menyalin di perangkat ini.'), 'err'); } return true;
    }
    if (d.vdSave) {
      const r = S.reports.find((x) => x.id === d.vdSave); if (!r) return true; const games = gamesOf(r); const id = `vd-${sid(r.id)}`; const n = count(r, games); const U = unit(r.title); const old = new Map(ownVideos(S.vods, r.title).filter((v) => v.reportId === r.id && v.ref).map((v) => [v.no, v]));
      try {
        const starts = readStarts(Array.from({ length: n }, (_, i) => ({ no: i + 1, text: val(`${id}-${i + 1}`) })), U); const save = [];
        for (const s of starts) {
          const was = old.get(s.no); const raw = Object.fromEntries(momentsOf(r.title).map((m) => [m.k, val(`${id}-${s.no}-${m.k}`)])); const moved = was && (was.url !== s.url); const times = moved ? {} : readTimes(r.title, raw, { start: s.start, moments: momentsIn(r, s.no, games), at: `${U} ${s.no}: ` });
          if (was && was.url === s.url && was.start === s.start && JSON.stringify(was.times || {}) === JSON.stringify(times)) continue; save.push(gameVideo({ title: r.title, report: r, no: s.no, url: s.url, start: s.start, times, by: meName(), word: U.toLowerCase() }, was));
        }
        for (const [no, v] of old) if (!starts.some((s) => s.no === no)) { if (v.marks?.length) throw new Error(T(`${U} ${no}: the analyst has marked moments in this video. Change the link instead of clearing it.`, `${U} ${no}: analis sudah menandai momen di video ini. Ganti tautannya, jangan dikosongkan.`)); save.push({ ...v, retired: true, at: new Date().toISOString() }); }
        if (!save.length) throw new Error(starts.length ? T('Nothing has changed.', 'Tidak ada yang berubah.') : T('Paste at least one video link.', 'Tempel minimal satu tautan video.'));
        b.disabled = true; for (const v of save) await ctx.saveVod(v); render();
        setMsg(`${id}-msg`, starts.length ? T('Saved. The key moments of this report now open in the video.', 'Tersimpan. Momen kunci di laporan ini sekarang terbuka di video.') : T('Saved: the links are gone.', 'Tersimpan: tautannya sudah dihapus.'), 'ok');
      } catch (e) { b.disabled = false; setMsg(`${id}-msg`, e.message, 'err'); } return true;
    }
    return false;
  }
  return { videos, behind, pattern, habit, onReport, linkOf, gameList, asked, anchor, onClick };
}
