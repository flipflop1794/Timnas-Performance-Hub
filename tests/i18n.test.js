import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { tr } from '../src/hub/i18n.js';

const html = readFileSync(new URL('../dist/hub.html', import.meta.url), 'utf8');

test('dictionary, prefixes and patterns; data and blank text untouched', () => {
  assert.equal(tr('Competitors'), 'Kompetitor');
  assert.equal(tr('Dota 2: no accepted objective.'), 'Dota 2: belum ada objektif diterima.');
  assert.equal(tr('Readiness 33 below the red threshold (35).'), 'Kesiapan 33 di bawah ambang merah (35).');
  assert.equal(tr('MLBB · Athlete 3, Dota 2 · Athlete 1'), 'MLBB · Atlet 3, Dota 2 · Atlet 1');
  assert.equal(tr('Game patch (Dota 2): provisional — 7.41'), 'Patch game (Dota 2): sementara — 7.41');
  assert.equal(tr('   '), null); assert.equal(tr('NARMAN'), null); assert.equal(tr('Winter Wyvern'), null);
});

test('V1.22 sweep: scrim report messages, Trends, Pelatnas and the leadership dashboard read in Bahasa Indonesia', () => {
  assert.equal(tr('Write the adjustment for the next session.'), 'Tulis penyesuaian untuk sesi berikutnya.');
  assert.equal(tr('Won must be a whole number from 0 to 999.'), 'Menang harus bilangan bulat dari 0 sampai 999.');
  assert.equal(tr('Player notes: remove phone or ID numbers; keep performance notes only.'), 'Catatan pemain: hapus nomor telepon atau nomor identitas; tulis catatan performa saja.');
  assert.equal(tr('Wins (4) cannot be more than matches played (3).'), 'Kemenangan (4) tidak boleh lebih dari jumlah match (3).');
  assert.equal(tr('Record at least one map played (won, lost or drawn).'), 'Catat minimal satu map yang dimainkan (menang, kalah atau seri).');
  assert.equal(tr('Is practice turning into improvement? Week by week from scrim reports. Nothing extra to type.'), 'Apakah latihan menghasilkan peningkatan? Minggu demi minggu dari laporan scrim. Tidak perlu mengetik apa-apa lagi.');
  assert.equal(tr('0 of 15 players have answered.'), '0 dari 15 pemain sudah menjawab.');
  assert.equal(tr("Nothing planned for 2026-11-13. Plan sessions in a title's Scrims & practice tab."), 'Belum ada rencana untuk 2026-11-13. Rencanakan sesi di tab Scrim & latihan tiap title.');
  assert.equal(tr('average of titles with records, 0–100'), 'rata-rata title yang punya catatan, 0–100');
});

test('page in Bahasa Indonesia: toggle, stable redraws, option values kept, logic still works', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { runScripts: 'dangerously', url: 'https://example.test/#readiness', beforeParse(w) { w.localStorage.setItem('hub-lang', 'en'); w.claude = { use: async () => null }; w.console.error = (...a) => { throw new Error(a.join(' ')); }; } });
  const wait = () => new Promise((r) => setTimeout(r, 30)); await wait();
  const d = dom.window.document; const main = () => d.getElementById('main').textContent;
  assert.match(main(), /Athlete readiness|Preview|Coach Donny/);
  d.querySelector('[data-rd-mode="hub"]').click(); await wait();
  d.getElementById('langBtn').click(); await wait();
  assert.equal(d.documentElement.lang, 'id');
  assert.match(main(), /Kesiapan atlet/); assert.match(main(), /Perlu tindak lanjut/); // V1.15: his data, so no preview label
  assert.match(d.getElementById('titles').textContent, /Kompetitor/); assert.match(d.getElementById('titles').textContent, /Performa/);
  const size = d.body.innerHTML.length;
  for (let i = 0; i < 5; i++) { d.getElementById('meSel').dispatchEvent(new dom.window.Event('change', { bubbles: true })); }
  assert.ok(Math.abs(d.body.innerHTML.length - size) < 200, 'redraws do not grow the page');
  // option labels translated, values unchanged, so filtering still works
  const opt = [...d.getElementById('rdT').options].find((o) => o.value === 'All titles');
  assert.equal(opt.textContent, 'Semua title');
  d.getElementById('rdT').value = 'CS2'; d.getElementById('rdT').dispatchEvent(new dom.window.Event('change', { bubbles: true })); await wait();
  await wait(); assert.match(main(), /Achmad Rismana Handachnie/); assert.doesNotMatch(main(), /Risalma/); // his CS2 list only
  dom.window.location.hash = 'tour-runbook'; dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange')); await wait();
  // V1.63: it opens on the title of the next event; the rest of this test is about Dota 2.
  const pick = d.getElementById('tourT'); pick.value = 'Dota 2'; pick.dispatchEvent(new dom.window.Event('change', { bubbles: true })); await wait();
  assert.match(main(), /Runbook hari pertandingan — Dota 2/); assert.match(main(), /Pekan turnamen/);
  d.getElementById('wmD').value = '2026-12-01'; d.getElementById('wmAdd').click(); await wait();
  assert.equal(d.getElementById('wmAddMsg').textContent.replace(/ 2026/g, ''), 'Tanggal harus dalam WEC (15–20 Des).'); // V1.64: messages are translated too
  d.getElementById('langBtn').click(); await wait();
  assert.equal(d.documentElement.lang, 'en'); assert.match(main(), /Match-day runbook — Dota 2/);
});

test('V1.9 report pages and title hubs are translated; data and option values stay as written', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { runScripts: 'dangerously', url: 'https://example.test/#reports-all', beforeParse(w) { w.claude = { use: async () => null }; } }); // V1.21: no stored choice → Bahasa Indonesia by default
  const wait = () => new Promise((r) => setTimeout(r, 30)); await wait();
  const d = dom.window.document; const go = async (h) => { dom.window.location.hash = h; dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange')); await wait(); };
  const main = () => d.getElementById('main').textContent;
  assert.equal(d.documentElement.lang, 'id', 'Bahasa Indonesia is the default');
  assert.match(main(), /Laporan scrim/); assert.match(main(), /7 hari terakhir\s*Sesi/);
  await go('dota-reports'); assert.match(main(), /Isi laporan scrim — Dota 2/); assert.match(main(), /Simpan laporan/); assert.match(main(), /Game menang/); assert.match(main(), /Satu perubahan konkret|Satu perubahan untuk sesi berikutnya/);
  assert.equal(d.getElementById('rp-Dota_2-roster').options[0].value, 'Full national roster', 'option values stay English');
  assert.match(d.querySelector('[data-rp-prog="Dota_2"][data-v="1"]').textContent, /1 Jauh/); assert.equal(d.querySelector('[data-rp-prog="Dota_2"][data-v="1"]').title, 'Jauh dari rencana');
  assert.match(main(), /Detail lainnya \(opsional\)/); assert.match(main(), /Skor cepat/);
  // V1.38: MLBB files games the Scrim Log way, in Bahasa Indonesia; time slot values stay as written.
  await go('mlbb-reports'); assert.match(main(), /Game \(Scrim Log\)/); assert.match(main(), /Sesi dan game/); assert.match(main(), /Slot waktu/); assert.match(main(), /Belum ada game/);
  assert.doesNotMatch(main(), /Skor cepat/); assert.equal(d.getElementById('rp-MLBB-time').options[2].value, 'Jam 1');
  await go('pubgm-reports'); assert.match(main(), /Total poin/);
  await go('t-efootball'); assert.match(main(), /Skuad/); assert.match(main(), /Laporan scrim, 7 hari terakhir/);
  await go('t-mlbbw'); assert.doesNotMatch(main(), /Draft Lab/);
  assert.doesNotMatch(main(), /Catatan: temuan analisis otomatis/, 'no engine-data note on report pages');
  const t = d.getElementById('titles').textContent; for (const x of ['MLBB Women', 'eFootball', 'CS2 Women']) assert.match(t, new RegExp(x));
});

test('V1.29 scrim report: steps and the live "still needed" line read in Bahasa Indonesia', () => {
  assert.equal(tr('2 of 6 done — still needed: result, what worked or failed, adjustment, plan rating.'), '2 dari 6 selesai — masih perlu: hasil, yang berhasil atau gagal, penyesuaian, nilai rencana.');
  assert.equal(tr('Everything needed is filled in. Ready to save.'), 'Semua yang wajib sudah diisi. Siap disimpan.');
  assert.equal(tr("Filled from today's plan: vs Team Q. Change anything that is different."), 'Diisi dari rencana hari ini: vs Team Q. Ubah yang berbeda.');
  assert.equal(tr('Log the result (scrim report)'), 'Catat hasil (laporan scrim)');
});
