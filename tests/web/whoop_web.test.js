// V1.51 Whoop on the website (fake server function): Coach Donny sets up the Whoop app once, copies a link for an
// athlete, sees recovery rings, sleep, strain, HRV and the IKB; the MLBB Women coach sees recovery and sleep only;
// without the server function nothing shows (no noise).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { backend } from './fake-supabase.js';
import { localDay, shiftDay } from '../../src/core/dates.js';

let html;
before(async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--web-test'], { cwd: new URL('../..', import.meta.url) });
  for (let i = 0; i < 100; i++) {
    try { html = readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'); if (/<\/html>\s*$/.test(html)) break; } catch { /* being rewritten */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const people = {
  donny: { id: 'u-donny', email: 'donny@example.test', password: 'pw', name: 'Coach Donny', staffKey: 'donny', roles: ['readiness_owner'], titles: [] },
  ilyas: { id: 'u-ilyas', email: 'ilyas@example.test', password: 'pw', name: 'Coach Ilyas', roles: ['title_coach'], titles: ['MLBB Women'] },
};
const t0 = localDay();
// the server's answer, shaped like supabase/functions/_shared/whoop_handler.js read()
const days = (athlete, recs) => recs.map((rec, i) => ({ title: 'MLBB Women', athlete, day: shiftDay(t0, i - recs.length + 1),
  data: { recovery: rec, hrv: 40 + i * 2, rhr: 64 - (i % 3), sleepMin: 380 + i * 5, inBedMin: 450, sleepPerf: 80, strain: 9.5, mid: 900 + (i % 2) * 20, spo2: 95.5, calibrating: false } }));
// V1.62 three weeks of Whoop records as Whoop sends them (+07:00), shaped as the server's "records" answer
function whoopRecords(n = 21) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = shiftDay(t0, i - n + 1); const prev = shiftDay(d, -1); const sid = `s-${d}`;
    out.push({ type: 'sleep', id: sid, cycle_id: 1000 + i, nap: false, score_state: 'SCORED', timezone_offset: '+07:00', start: `${prev}T16:${String(10 + (i % 40)).padStart(2, '0')}:00.000Z`, end: `${prev}T23:30:00.000Z`,
      score: { sleep_performance_percentage: 80, respiratory_rate: 15, stage_summary: { total_in_bed_time_milli: 27000000, total_awake_time_milli: 1800000, total_light_sleep_time_milli: 12600000 + (i % 6) * 600000, total_slow_wave_sleep_time_milli: 5400000, total_rem_sleep_time_milli: 7200000 } } });
    out.push({ type: 'recovery', id: sid, sleep_id: sid, cycle_id: 1000 + i, created_at: `${prev}T23:35:00.000Z`, score_state: 'SCORED',
      score: { recovery_score: 60 + (i % 5) * 5, hrv_rmssd_milli: 45 + (i % 4) * 3, resting_heart_rate: 62 + (i % 3), spo2_percentage: 96, user_calibrating: false } });
    out.push({ type: 'cycle', id: 1000 + i, start: `${prev}T16:00:00.000Z`, timezone_offset: '+07:00', score_state: 'SCORED', score: { strain: 8 + (i % 3), kilojoule: 8000 } });
  }
  out.push({ type: 'workout', id: 'w-1', sport_name: 'esports', score_state: 'SCORED', timezone_offset: '+07:00', start: `${shiftDay(t0, -1)}T07:00:00.000Z`, end: `${shiftDay(t0, -1)}T09:00:00.000Z`,
    score: { average_heart_rate: 84, max_heart_rate: 118, strain: 5.2, kilojoule: 900 } });
  return out;
}
function world({ configured = true } = {}) {
  const B = backend(); Object.values(people).forEach((p) => B.addUser(p));
  ['Vivi', 'Viorelle', 'Fumy'].forEach((ign, i) => B.tables.roster_players.push({ title: 'MLBB Women', ign, sort_order: i }));
  const state = { configured, calls: [] };
  B.whoop = async (body, uid) => {
    state.calls.push({ ...body, uid });
    if (body.action === 'config') { state.configured = true; return { data: { ok: true } }; }
    if (body.action === 'invite') return { data: { url: 'https://proj.supabase.co/functions/v1/whoop?go=abc123', expiresInDays: 7 } };
    if (body.action === 'sync') return { data: { synced: 1, failed: 0, reconnect: 0 } };
    if (body.action === 'records') return uid === 'u-donny' ? { data: { title: body.title, athlete: body.athlete, history_done: true, records: whoopRecords() } } : { status: 403, error: 'Not allowed' };
    if (body.action !== 'read') return { status: 400, error: 'Unknown action' };
    const links = [{ title: 'MLBB Women', athlete: 'Vivy Indrawaty', last_sync: new Date().toISOString(), needs_reconnect: false }];
    const all = days('Vivy Indrawaty', [70, 60, 72, 66, 75, 80, 85]);
    if (uid === 'u-donny') return { data: { configured: state.configured, manage: true, redirectUri: 'https://proj.supabase.co/functions/v1/whoop', links, days: all } };
    if (!(body.titles || []).includes('MLBB Women')) return { status: 403, error: 'Not allowed' };
    return { data: { configured: true, manage: false, links: links.map(({ title, athlete, last_sync, needs_reconnect }) => ({ title, athlete, last_sync, needs_reconnect })), days: all.map((d) => ({ ...d, data: { recovery: d.data.recovery, sleepMin: d.data.sleepMin } })) } };
  };
  return { B, state };
}
async function open(B, who, hash) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/#${hash}`,
    beforeParse(w) { w.localStorage.setItem('hub-lang', 'en'); w.__HUB_TEST_CLIENT__ = B.client(people[who].id);
      Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => { w.__copied = t; } } }); } });
  const d = dom.window.document;
  for (let i = 0; i < 120 && /Loading/.test(d.getElementById('main')?.textContent || 'Loading'); i++) await sleep(25);
  await sleep(200);
  return { d, w: dom.window, text: () => d.getElementById('main').textContent, wait: async (fn) => { for (let i = 0; i < 80 && !fn(); i++) await sleep(50); } };
}

test('Coach Donny: one-time setup, rings and numbers, the link for an athlete, pull now', async () => {
  const { B, state } = world({ configured: false });
  const x = await open(B, 'donny', 'support');
  await x.wait(() => /Morning readiness · Whoop/.test(x.text()) && x.d.getElementById('wrCid'));
  assert.match(x.text(), /One-time setup: the Whoop app/); assert.match(x.text(), /functions\/v1\/whoop/);
  x.d.getElementById('wrCid').value = 'cid-1'; x.d.getElementById('wrSec').value = 'sec-xyz';
  x.d.querySelector('[data-wr-save]').click();
  await x.wait(() => state.calls.some((c) => c.action === 'config'));
  assert.deepEqual(state.calls.find((c) => c.action === 'config'), { action: 'config', clientId: 'cid-1', clientSecret: 'sec-xyz', uid: 'u-donny' });
  await x.wait(() => !x.d.getElementById('wrCid'));
  // Vivy: ring 85 (green), sleep, strain, HRV, IKB tag; the order on the page: to check, then Whoop, then today
  const ring = x.d.querySelector('.wr-ring'); assert.ok(ring.classList.contains('green')); assert.equal(ring.textContent, '85');
  assert.match(x.text(), /Vivy Indrawaty/); assert.match(x.text(), /Sleep 6h 50m · Strain 9.5 · HRV 52/); assert.match(x.text(), /IKB \d+ · (normal|watch|low)/);
  assert.ok(x.text().indexOf('To check') < x.text().indexOf('Morning readiness'), 'Whoop sits under "To check"');
  x.d.querySelector('[data-wr-open]').click();
  await x.wait(() => x.d.querySelector('.wr-more'));
  assert.equal(x.d.querySelectorAll('.wr-dots i').length, 14); assert.equal(x.d.querySelectorAll('.wr-dots i.green').length, 5);
  assert.match(x.text(), /7-day average 73%/);
  // the rest of the MLBB Women list (BTN names + the hub roster) is not connected yet: copy a link for WhatsApp
  assert.match(x.text(), /Not connected yet \(5\)/); assert.doesNotMatch(x.d.querySelector('.wr-wait').textContent, /Vivy/, 'connected athletes are not in the list');
  x.d.querySelector('[data-wr-copy="MLBB Women|Viorelle Valencia Chen"]').click();
  await x.wait(() => x.w.__copied);
  assert.match(x.w.__copied, /^Hi Viorelle Valencia Chen,/); assert.match(x.w.__copied, /whoop\?go=abc123/);
  assert.deepEqual(state.calls.find((c) => c.action === 'invite'), { action: 'invite', title: 'MLBB Women', athlete: 'Viorelle Valencia Chen', uid: 'u-donny' });
  x.d.querySelector('[data-wr-sync]').click();
  await x.wait(() => /Updated 1 athlete/.test(x.text()));
});

test('MLBB Women coach: recovery and sleep in My team, nothing else; no server function → no panel', async () => {
  const { B } = world();
  const c = await open(B, 'ilyas', 't-mlbbw-reports');
  await c.wait(() => /Morning readiness · Whoop/.test(c.text()));
  assert.match(c.text(), /Vivy Indrawaty/); assert.match(c.text(), /Sleep 6h 50m/); assert.equal(c.d.querySelector('.wr-ring').textContent, '85');
  assert.doesNotMatch(c.text(), /HRV|Strain|IKB|Copy Whoop link|Disconnect/);
  const B2 = world().B; delete B2.whoop;
  const n = await open(B2, 'donny', 'support');
  await n.wait(() => /To check/.test(n.text())); await sleep(300);
  assert.doesNotMatch(n.text(), /Whoop/, 'nothing until the function is live');
});

test('V1.62 Coach Donny: "Athlete panel" opens his own panel (IKB, IBMS, list of terms) from the Whoop records; coaches never get it', async () => {
  const { B, state } = world();
  const x = await open(B, 'donny', 'support');
  await x.wait(() => x.d.querySelector('[data-wr-open]'));
  x.d.querySelector('[data-wr-open]').click();
  const btn = '[data-wr-panel="MLBB Women|Vivy Indrawaty"]';
  await x.wait(() => x.d.querySelector(btn));
  x.d.querySelector(btn).click();
  const shadow = () => x.d.querySelector('#wrPanelMount .wr-panel-host')?.shadowRoot;
  await x.wait(() => /Kesiapan Bermain/.test(shadow()?.textContent || ''));
  assert.deepEqual(state.calls.find((c) => c.action === 'records'), { action: 'records', title: 'MLBB Women', athlete: 'Vivy Indrawaty', uid: 'u-donny' });
  assert.match(x.text(), /Athlete panel · Vivy Indrawaty/);
  const t = shadow().textContent;
  assert.match(t, /Indeks Kesiapan Bermain \(IKB\)/); assert.match(t, /Indeks Beban Mental Sesi \(IBMS\)/);
  assert.match(t, /Belum ada log sesi/, 'no session log in the hub yet: his own message');
  assert.match(t, /Kamus istilah WHOOP \+ Garmin \(v0\.2\.0\)/); assert.match(t, /Durasi Tidur Total/);
  assert.match(t, /esports/i, 'the Whoop workout is listed as an activity');
  // the hub redraws (row folded): his panel is the same node, still in place; Close removes it
  const node = x.d.querySelector('.wr-panel-host');
  x.d.querySelector('[data-wr-open]').click(); await sleep(150);
  assert.equal(x.d.querySelector('#wrPanelMount .wr-panel-host'), node, 'same panel after a redraw');
  x.d.querySelector('[data-wr-panel=""]').click();
  await x.wait(() => !x.d.getElementById('wrPanelMount'));
  assert.equal(x.d.getElementById('wrPanelMount'), null);
  // a title's coach never gets the button (and the server refuses records to them anyway)
  const c = await open(B, 'ilyas', 't-mlbbw-reports');
  await c.wait(() => /Morning readiness · Whoop/.test(c.text()));
  assert.equal(c.d.querySelector('[data-wr-panel]'), null);
});
