// V1.62 Coach Donny's latest code in the hub: the built page carries his athlete panel and the hub's own device page,
// and none of his athletes' data or the addresses of the servers on his own computer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { dailyFromWhoop } from '../supabase/functions/_shared/whoop_map.js';
import { ikbSeries } from '../src/core/wearable.js';

const root = new URL('../', import.meta.url);
const hub = readFileSync(new URL('dist/hub.html', root), 'utf8');   // built by `npm test` (pretest)

test('his athlete panel and list of terms are in the hub; his device page is the hub one', () => {
  assert.match(hub, /Indeks Beban Mental Sesi \(IBMS\)/, 'his PanelAtlet');
  assert.match(hub, /Kamus istilah WHOOP \+ Garmin/, 'the list of terms');
  assert.match(hub, /Durasi Tidur Total/, 'his dictionary (harmonizer.mjs)');
  assert.match(hub, /Di Timnas Hub, perangkat atlet dihubungkan dari hub sendiri/, 'src/readiness/donny/integrasi_hub.tsx');
});

test('none of his athletes\' data, nor clients for his local servers, reach the bundle', () => {
  for (const s of ['localhost:3201', 'whoop-snapshot', '/api/garmin', '/api/athletes/', 'simulasiSinkronGarmin', 'garmin-connect']) assert.ok(!hub.includes(s), s);
  assert.ok(!existsSync(new URL('vendor/donny-monitoring/web/src/data', root)), 'his web/src/data folder is never copied');
  assert.ok(!existsSync(new URL('vendor/donny-monitoring/data', root)), 'nor his data folder');
});

// His panel code is TypeScript (it imports parameterApp.js, a .ts file): bundled for Node with esbuild, as the hub build does.
async function hisPanel() {
  const out = await build({ stdin: { contents: "export { susunAtlet } from './vendor/donny-monitoring/web/src/dataAtlet.ts';", resolveDir: fileURLToPath(root), loader: 'js' },
    bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
  const file = join(tmpdir(), `hub-donny-panel-${process.pid}.mjs`); writeFileSync(file, out.outputFiles[0].text);
  try { return await import(pathToFileURL(file).href); } finally { rmSync(file, { force: true }); }
}
// Made-up Whoop records as Whoop sends them: nights without Whoop, naps, nights not scored, odd bedtimes. Four months
// per time zone keep the test quick (his panel's work grows faster than the number of days).
function whoopDays(seed, tz, days = 120) {
  let s = seed; const R = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const off = (tz[0] === '-' ? -1 : 1) * Number(tz.slice(1, 3)) * 60; const iso = (ms) => new Date(ms).toISOString(); const out = [];
  for (let i = days; i >= 1; i--) {
    if (R() < 0.08) continue;
    const bed = Date.parse('2026-12-08T00:00:00Z') - i * 86400000 - off * 60000 - (60 + R() * 150) * 60000;   // 21:30–01:30 local
    const inBed = (6 + R() * 3) * 3600000; const awake = (10 + R() * 40) * 60000; const sl = inBed - awake; const id = `s${i}`; const scored = R() > 0.04;
    out.push({ type: 'sleep', id, cycle_id: i, nap: false, score_state: scored ? 'SCORED' : 'PENDING_SCORE', timezone_offset: tz, start: iso(bed), end: iso(bed + inBed),
      score: { sleep_performance_percentage: 80, respiratory_rate: 15, stage_summary: { total_in_bed_time_milli: Math.round(inBed), total_awake_time_milli: Math.round(awake),
        total_light_sleep_time_milli: Math.round(sl * (0.45 + R() * 0.1)), total_slow_wave_sleep_time_milli: Math.round(sl * 0.2), total_rem_sleep_time_milli: Math.round(sl * 0.3) } } });
    if (R() < 0.15) out.push({ type: 'sleep', id: `n${i}`, cycle_id: i, nap: true, score_state: 'SCORED', timezone_offset: tz, start: iso(bed + inBed + 8 * 3600000), end: iso(bed + inBed + 8.7 * 3600000),
      score: { stage_summary: { total_in_bed_time_milli: 2500000, total_light_sleep_time_milli: 1500000, total_slow_wave_sleep_time_milli: 300000, total_rem_sleep_time_milli: 300000 } } });
    if (scored) out.push({ type: 'recovery', id, sleep_id: id, cycle_id: i, created_at: iso(bed + inBed), score_state: 'SCORED',
      score: { recovery_score: Math.round(20 + R() * 78), hrv_rmssd_milli: 25 + R() * 60, resting_heart_rate: Math.round(52 + R() * 20), spo2_percentage: 96, user_calibrating: false } });
    out.push({ type: 'cycle', id: i, start: iso(bed - 3600000), timezone_offset: tz, score_state: 'SCORED', score: { strain: 4 + R() * 14, kilojoule: 8000 } });
  }
  return out;
}

test("the IKB on the Whoop row is his panel's IKB for the same records (his formula; the hub's port in src/core/wearable.js)", async () => {
  const { susunAtlet } = await hisPanel();
  let n = 0; let close = 0; let worst = 0;
  for (const [seed, tz] of [[11, '+07:00'], [12, '+08:00'], [13, '-05:00']]) {
    const rec = whoopDays(seed, tz);
    const days = dailyFromWhoop({ sleeps: rec.filter((r) => r.type === 'sleep'), recoveries: rec.filter((r) => r.type === 'recovery'), cycles: rec.filter((r) => r.type === 'cycle') });
    const hub = new Map(ikbSeries(days).filter((x) => x.value != null).map((x) => [x.day, x.value]));
    const his = new Map(susunAtlet({ athleteId: 'a', whoop: rec, garmin: [] }).hari.filter((h) => h.ikb?.nilai != null).map((h) => [h.tanggal, h.ikb.nilai]));
    assert.deepEqual([...hub.keys()].sort(), [...his.keys()].sort(), 'an IKB on the same days');
    for (const [d, v] of hub) { const g = Math.abs(v - his.get(d)); n++; if (g <= 0.1) close++; worst = Math.max(worst, g); }
  }
  // The hub keeps Whoop's HRV to 0.1 ms and sleep to the minute, his panel the raw numbers: within half a point, and
  // nearly always within 0.1 (days whose baseline is only 2–3 nights move most). A change to his formula moves most
  // days by more: then update src/core/wearable.js so the row and his panel agree again.
  assert.ok(n > 250, `${n} days compared`); assert.ok(worst <= 0.5, `largest gap ${worst}`); assert.ok(close / n >= 0.95, `${close} of ${n} days within 0.1`);
});

test('UPSTREAM.md names the version taken and what was left out', () => {
  const up = readFileSync(new URL('vendor/donny-monitoring/UPSTREAM.md', root), 'utf8');
  assert.match(up, /`main` @ `795102e`/); assert.match(up, /Left out on purpose/); assert.match(up, /web\/src\/data/);
});
