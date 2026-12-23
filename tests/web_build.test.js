// V1.64 the website is built in parts: the sign-in page is small, the hub follows, Coach Donny's screens and the scanner
// on the device wait until they are opened. Also what the live site's security rules do not allow.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root = new URL('../', import.meta.url); const rd = (p) => readFileSync(new URL(p, root), 'utf8');
let page; const size = (p) => gzipSync(rd(`dist-web${p}`)).length / 1024;
before(() => { execFileSync(process.execPath, ['tools/build.mjs', '--web'], { cwd: root, env: { ...process.env, HUB_LOCAL_STACK: '', SUPABASE_URL: 'https://ci-placeholder.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_ci_placeholder' } }); page = rd('dist-web/index.html'); });
const imports = (p) => [...rd(`dist-web${p}`).matchAll(/(?:from|import)\s*\(?"\.\/([\w-]+\.js)"/g)].map((m) => `/assets/${m[1]}`);

test('the sign-in page needs a small script; the hub is named in the page and fetched after it', () => {
  const start = /<script type="module" src="(\/assets\/start-[A-Z0-9]+\.js)"><\/script>/.exec(page)[1]; const more = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  const first = [start, ...more].reduce((n, p) => n + size(p), 0); assert.ok(first < 90, `sign-in script ${first.toFixed(0)} KB, at most 90`);
  const hub = /<meta name="hub-files" content="([^"]+)">/.exec(page)[1].split(' '); assert.ok(hub.length >= 3); assert.ok(hub.reduce((n, p) => n + size(p), 0) < 520, 'the hub itself stays under 520 KB');
  for (const p of [start, ...more, ...hub]) assert.ok(existsSync(new URL(`dist-web${p}`, root)), p);
  // What the hub needs at once is in that list; everything else it names exists and comes later.
  const later = [...new Set([start, ...more, ...hub].flatMap(imports))].filter((p) => ![start, ...more, ...hub].includes(p)); assert.ok(later.length >= 2);
  for (const p of later) assert.ok(existsSync(new URL(`dist-web${p}`, root)), p);
  const early = [start, ...more, ...hub].map((p) => rd(`dist-web${p}`)).join(''); const all = readdirSync(new URL('dist-web/assets/', root)).filter((f) => f.endsWith('.js')).map((f) => rd(`dist-web/assets/${f}`)).join('');
  for (const mark of ['Papan Tim', 'local-worker.js', 'Minified React error']) { assert.ok(all.includes(mark), `${mark} is in the build`); assert.ok(!early.includes(mark), `${mark}: his screens, the scanner and React come later`); }
  assert.equal(readdirSync(new URL('dist-web/assets/', root)).filter((f) => /^(data|words)-/.test(f)).length, 0, 'no files that nothing uses');
});

test('the fonts come from the hub itself, with their licences; the security rules name no font host', () => {
  assert.doesNotMatch(page, /googleapis|gstatic/); const fonts = [...page.matchAll(/url\((\/assets\/[\w-]+\.woff2)\)/g)].map((m) => m[1]); assert.equal(new Set(fonts).size, 6);
  for (const f of fonts) assert.equal(readFileSync(new URL(`dist-web${f}`, root)).subarray(0, 4).toString(), 'wOF2');
  assert.ok(existsSync(new URL('dist-web/assets/OFL-Chakra-Petch.txt', root)) && existsSync(new URL('dist-web/assets/OFL-Plus-Jakarta-Sans.txt', root)));
  const csp = JSON.parse(rd('vercel.json')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value; assert.match(csp, /font-src 'self';/); assert.match(csp, /script-src 'self' 'wasm-unsafe-eval';/); assert.doesNotMatch(csp, /googleapis|gstatic/);
});

test('no page writes a handler into its HTML: the live site blocks those, so the button would do nothing', () => {
  const files = (d) => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}${f.name}/`) : [`${d}${f.name}`]));
  for (const f of files('src/').filter((x) => /\.(js|ts|tsx|jsx|html)$/.test(x) && !/data\.gen/.test(x))) for (const m of rd(f).matchAll(/<[a-z][^<>]*\son[a-z]+\s*=\s*\\?["']/gi)) assert.fail(`${f}: ${m[0].slice(0, 120)}`);
});

test('V1.65 what a device keeps for a start without a connection: complete, and without the parts that need one', () => {
  const built = JSON.parse(/const BUILD = (\{.*?\});/.exec(rd('dist-web/sw.js'))[1]); const at = (p) => new URL(`dist-web${p === '/' ? '/index.html' : p}`, root);
  for (const p of [...built.shell, ...built.later]) assert.ok(existsSync(at(p)), p); assert.ok(built.later.length > 120, 'the hero pictures, on request'); assert.equal(built.shell.filter((p) => p.endsWith('.woff2')).length, 6);
  const js = built.shell.filter((p) => p.endsWith('.js')); for (const p of js) for (const m of rd(`dist-web${p}`).matchAll(/(?:from|import)\s*"\.\/([\w-]+\.js)"/g)) assert.ok(js.includes(`/assets/${m[1]}`), `${p} needs ${m[1]}`);
  const text = js.map((p) => rd(`dist-web${p}`)).join(''); for (const mark of ['Papan Tim', 'local-worker.js', 'Minified React error']) assert.ok(!text.includes(mark), mark); for (const part of ['model_ui', 'athlete_ui', 'guide', 'roadmap_ui']) assert.ok(js.some((p) => p.includes(part)), part);
  assert.match(built.version, /^[0-9a-f]{12}$/); assert.ok(built.shell.reduce((n, p) => n + readFileSync(at(p)).length, 0) < 2.6e6, 'at most 2.6 MB by itself');
  const cache = JSON.parse(rd('vercel.json')).headers.find((h) => h.source === '/sw.js').headers[0]; assert.deepEqual(cache, { key: 'Cache-Control', value: 'no-cache' }, 'an update of the file keeper is seen at once');
});
