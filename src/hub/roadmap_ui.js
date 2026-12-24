// V1.63 Staff → Roadmap: the 20 checks of src/core/milestones.js with what each one stands at today, and the features
// that would pass them. For the people who run the hub (admins, Head Coach, assistant coaches). Text in both languages here.
import { GROUPS, FEATURES, STAGES, SIZES, CHECKED_ON, roadmap } from '../core/milestones.js';
import { niceDay } from '../core/dates.js';

export function roadmapUi({ S, esc, tag, banner }) {
  const lang = () => (S.lang === 'id' ? 'id' : 'en');
  const T = (en, id) => (S.lang === 'id' ? id : en); const t = (x) => esc(x[lang()]);
  const STATE = { done: ['c-High', 'Passed', 'Lulus'], part: ['c-Low', 'Under way', 'Berjalan'], none: ['', 'Not started', 'Belum mulai'] };
  const word = (s) => T(STATE[s][1], STATE[s][2]);

  // The five groups as one strip, four checks each: what passed, what is moving, what has not begun.
  const strip = (R) => `<ol class="rm-strip">${GROUPS.map((g) => { const xs = R.items.filter((m) => m.g === g.id); const n = xs.filter((m) => m.status === 'done').length;
    return `<li><b>${t(g.name)}</b><span class="rm-cells" role="img" aria-label="${esc(T(`${n} of ${xs.length} passed`, `${n} dari ${xs.length} lulus`))}">${xs.map((m) => `<i class="${m.status}" title="${esc(`${m.n}. ${m.name[lang()]}: ${word(m.status)}`)}">${m.n}</i>`).join('')}</span></li>`; }).join('')}</ol>`;
  const row = (m) => `<li><span class="rm-i">${m.n}</span><div><b>${t(m.name)}</b><span class="note">${t(m.test)}</span></div>
      <div class="rm-now">${t(m.now)}${m.live ? `<span class="note">${T('Counted from today\'s records', 'Dihitung dari data hari ini')}</span>` : ''}</div>${tag(STATE[m.status][0], word(m.status))}</li>`;
  const feature = (f) => `<tr${f.built ? ' class="built"' : ''}><td><b>${t(f.name)}</b>${f.built ? ` ${tag('c-High', T(`Built, ${f.built}`, `Selesai, ${f.built}`))}` : ''}</td><td>${t(f.what)}</td><td class="nw">${t(SIZES[f.size])}</td><td class="nw">${f.checks.join(', ')}</td><td>${esc(f.from || '')}</td></tr>`;

  const table = (xs) => `<div class="tw"><table class="text rm-build"><thead><tr><th>${T('Feature', 'Fitur')}</th><th>${T('What it does', 'Fungsinya')}</th><th>${T('Size', 'Ukuran')}</th><th>${T('Checks', 'Pemeriksaan')}</th><th>${T('Pattern from', 'Pola dari')}</th></tr></thead><tbody>${xs.map(feature).join('')}</tbody></table></div>`; const done = FEATURES.filter((f) => f.built);

  function page(asOf, state, { broken = false } = {}) {
    const R = roadmap(state, asOf);
    return `<div class="panel" data-no-tr><div class="lead">${T('Roadmap', 'Peta jalan')}</div>
      <p>${T('Twenty checks that say whether the hub does its job. A check passes on evidence, not because a page exists.', 'Dua puluh pemeriksaan yang menunjukkan apakah hub menjalankan tugasnya. Sebuah pemeriksaan lulus karena bukti, bukan karena halamannya ada.')}</p>
      ${broken ? banner('block', `<div>${T('Sessions or reports could not be loaded, so the checks counted from them are incomplete.', 'Sesi atau laporan gagal dimuat, jadi pemeriksaan yang dihitung darinya belum lengkap.')}</div>`) : ''}
      <div class="rm-top"><div class="rm-sum"><b>${R.done}</b><span>${T(`of ${R.total} passed`, `dari ${R.total} lulus`)}</span><span class="note">${T(`${R.part} under way, ${R.none} not started`, `${R.part} berjalan, ${R.none} belum mulai`)}</span></div>${strip(R)}</div>
      <details class="howto"><summary>${T('What the words mean', 'Arti istilahnya')}</summary><p class="note">${T(`Passed: the test is met. Under way: the tool is there, the test is not met yet. Not started: there is nothing to use yet, or a decision is missing. ${R.items.filter((m) => m.live).length} checks are counted from the records each time this page opens. A person looks at the others, last on ${niceDay(CHECKED_ON, 'en')}.`,
    `Lulus: ujinya terpenuhi. Berjalan: alatnya ada, ujinya belum terpenuhi. Belum mulai: belum ada yang bisa dipakai, atau keputusannya belum ada. ${R.items.filter((m) => m.live).length} pemeriksaan dihitung dari data setiap halaman ini dibuka. Sisanya dicek oleh orang, terakhir ${niceDay(CHECKED_ON, 'id')}.`)}</p></details></div>
    ${GROUPS.map((g) => `<div class="panel" data-no-tr><h2>${t(g.name)}</h2><p class="note">${t(g.ask)}</p><ol class="rm">${R.items.filter((m) => m.g === g.id).map(row).join('')}</ol></div>`).join('')}
    <div class="panel" data-no-tr><h2>${T('What to build', 'Yang perlu dibangun')}</h2><p class="note">${T('In this order. Every feature is here because it would pass one or more of the checks. Small: one page or button. Medium: a page and a database change. Large: several pages, new accounts or outside approval.',
    'Sesuai urutan. Setiap fitur ada karena bisa meluluskan satu pemeriksaan atau lebih. Kecil: satu halaman atau tombol. Sedang: satu halaman dan perubahan database. Besar: beberapa halaman, akun baru, atau persetujuan dari luar.')}</p>
      ${Object.entries(STAGES).map(([k, name]) => { const xs = FEATURES.filter((f) => f.when === k && !f.built); return xs.length ? `<h3 class="h3">${t(name)}</h3>${table(xs)}` : ''; }).join('')}
      <details class="more"><summary>${T(`Already built (${done.length})`, `Sudah selesai (${done.length})`)}</summary>${table(done)}</details></div>`;
  }
  return { page };
}
