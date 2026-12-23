// V1.65 the hub's own files on this device, so that it opens without a connection. Records are not handled here
// (src/web/offline.js keeps them), and a request to any other address passes through untouched.
// tools/build.mjs writes the lists: `shell` is everything the hub needs to run, stored in one go; `later` are the hero
// pictures, stored when they are first shown, or all at once with "Prepare this device" on the match-day page.
// To switch this off for everybody: publish a sw.js that deletes its caches and calls self.registration.unregister().
const BUILD = /*__BUILD__*/{ version: 'dev', shell: ['/'], later: [] };
const SHELL = `hub-${BUILD.version}`;
const PAGE_WAIT = 4000;   // connected, but the page does not come: after this the stored one opens

// All or nothing: a page without its scripts would be worse than no page. Files named after their contents are taken
// over from the version before.
async function install() {
  const c = await caches.open(SHELL);
  await Promise.all(BUILD.shell.map(async (f) => { const had = f.startsWith('/assets/') && await caches.match(f); const r = had || await fetch(f, f.startsWith('/assets/') ? {} : { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); await c.put(f, r); }));
  await self.skipWaiting();
}
// The version before stays too: a page that has been open since then may still ask for its parts.
async function activate() {
  const ours = (await caches.keys()).filter((k) => k.startsWith('hub-') && k !== SHELL); const c = await caches.open(SHELL);
  for (const k of ours) for (const q of await (await caches.open(k)).keys()) { const p = new URL(q.url).pathname; if (BUILD.later.includes(p) && !(await c.match(p))) await c.put(p, await caches.match(q)); }   // pictures move along
  await Promise.all(ours.slice(0, -1).map((k) => caches.delete(k))); await self.clients.claim();
}
// The page: always the newest when there is a connection.
async function page(req) {
  const c = await caches.open(SHELL); const kept = () => c.match('/'); if (!(await kept())) return fetch(req);
  const net = fetch(req).then((r) => (r.status >= 500 ? kept() : r), kept);
  return Promise.race([net, new Promise((ok) => setTimeout(ok, PAGE_WAIT)).then(kept)]);
}
async function file(req, path) {
  const c = await caches.open(SHELL); const had = await c.match(path) || (path.startsWith('/assets/') && await caches.match(path)); if (had) return had;
  const r = await fetch(req); if (r.ok) c.put(path, r.clone()).catch(() => {}); return r;   // no room left: shown all the same
}
async function have() { const c = await caches.open(SHELL); const all = new Set((await c.keys()).map((q) => new URL(q.url).pathname)); return { version: BUILD.version, have: BUILD.later.filter((p) => all.has(p)).length, of: BUILD.later.length }; }
async function fill() {
  const c = await caches.open(SHELL); const todo = []; for (const p of BUILD.later) if (!(await c.match(p))) todo.push(p);
  await Promise.all(Array.from({ length: 6 }, async () => { for (let p; (p = todo.shift());) { try { const r = await fetch(p); if (r.ok) await c.put(p, r); } catch { return; } } })); return have();
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil(activate()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') { if (['/', '/index.html'].includes(u.pathname)) e.respondWith(page(e.request)); return; }
  if (BUILD.shell.includes(u.pathname) || BUILD.later.includes(u.pathname) || u.pathname.startsWith('/assets/')) e.respondWith(file(e.request, u.pathname));
});
self.addEventListener('message', (e) => { const port = e.ports[0]; if (port) e.waitUntil((e.data === 'fill' ? fill() : have()).then((x) => port.postMessage(x))); });
