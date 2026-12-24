// One device for the website tests: its storage stays while pages come and go; its connection can be off, or slow for one table.
import { readFileSync } from 'node:fs'; import { JSDOM } from 'jsdom'; import { backend } from '../web/fake-supabase.js'; import { memoryStore } from '../../src/web/offline.js';
export { backend, memoryStore };
let html; const page = () => (html ||= readFileSync(new URL('../../dist-web-test/index.html', import.meta.url), 'utf8'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const coach = { id: 'u-c', email: 'c@example.test', password: 'pw', name: 'Coach Contoh', roles: ['title_coach'], titles: ['MLBB'] };
export const mate = { ...coach, id: 'u-d', email: 'd@example.test', name: 'Coach Dua' };
const FAILED = { data: null, error: { name: 'AuthRetryableFetchError', message: 'TypeError: Failed to fetch' } };
export function device(B, user, { slow = {} } = {}) {
  const store = memoryStore(); const net = { on: true, slow };
  return { store, net, async open(hash = '', local = {}, now = 0) {
    const c = B.client(user.id); const from = c.from.bind(c);
    const dead = () => { const q = new Proxy(function f() {}, { get: (_, k) => (k === 'then' ? (ok) => ok(FAILED) : () => q) }); return q; };
    c.from = (t) => { if (!net.on) return dead(); const q = from(t); if (net.slow[t]) { const s = q.select, th = q.then; let write = false; for (const k of ['insert', 'upsert', 'update']) { const o = q[k]; q[k] = (...a) => { write = true; return o(...a); }; } q.then = (a, b) => (write ? (net.slowWrite ? sleep(net.slowWrite).then(() => new Promise((x, y) => th(x, y))).then(a, b) : th(a, b)) : sleep(net.slow[t]).then(() => new Promise((x, y) => th(x, y))).then(a, b)); } return q; };
    const rpc = c.rpc; c.rpc = async (...a) => (net.on ? rpc(...a) : FAILED);
    const errs = [];
    const dom = new JSDOM(page(), { runScripts: 'dangerously', pretendToBeVisual: true, url: `https://hub.example.test/${hash}`, beforeParse(w) { if (now) { const D = w.Date; const off = Date.parse(now) - Date.now(); w.Date = class extends D { constructor(...x) { super(...(x.length ? x : [D.now() + off])); } static now() { return D.now() + off; } }; } for (const [k, v] of Object.entries({ 'hub-lang': 'en', ...local })) w.localStorage.setItem(k, v); w.__HUB_TEST_CLIENT__ = c; w.__HUB_OFFLINE_STORE__ = store; Object.defineProperty(w.navigator, 'onLine', { get: () => net.on }); w.scrollTo = () => {}; w.matchMedia ||= () => ({ matches: false, addEventListener() {} }); } });
    const w = dom.window, d = w.document; const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(25); } return false; };
    await until(() => d.getElementById('main') && !/Loading/.test(d.getElementById('main').textContent)); await sleep(60);
    return { dom, d, w, until, net: () => d.getElementById('net').textContent, text: () => d.getElementById('main').textContent,
      click: async (s) => { const e = typeof s === 'string' ? d.querySelector(s) : s; if (!e) throw new Error('missing ' + s); e.click(); await sleep(60); },
      set: (id, v) => { const e = d.getElementById(id); if (!e) throw new Error('no ' + id); e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new w.Event(t, { bubbles: true })); },
      line: (on) => { net.on = on; w.dispatchEvent(new w.Event(on ? 'online' : 'offline')); }, close: () => w.close() };
  } };
}
export const put = (B, table, data, by = 'u-d') => { const now = new Date(Date.now() - 5000).toISOString(); B.tables[table].push({ id: data.id, title: data.title, data, created_by: by, created_at: now, updated_by: by, updated_at: now }); };
