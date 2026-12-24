// Website entry point: sign-in first, then the existing hub on top of Supabase.
// The hub itself (src/hub/app.js) is unchanged in how it stores data: it asks window.claude.use('db')
// for a database, and here that database is Supabase (src/web/db.ts).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createHubDb } from './db';
import { T, lang, setLang } from './strings';
import { EXPORT_TABLES, NOT_EXPORTED } from '../core/export_tables.js';
import { idbStore, lastPerson, offlineDb, rememberPerson, wipe } from './offline.js';

declare const __HUB_CONFIG__: { url: string; key: string };
declare const __TEST_HOOKS__: boolean;

export type Role = 'admin' | 'head_coach' | 'assistant_coach' | 'readiness_owner' | 'title_coach' | 'analyst' | 'leadership' | 'support';
export interface HubUser { id: string; email: string; name: string; staffKey: string | null; roles: Role[]; titles: string[]; isAdmin: boolean; canWellbeing: boolean; seesAllTitles: boolean; supportJob: string | null; canSupport: boolean }

const W = window as unknown as Record<string, any>;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function shell(html: string) {
  $('#titles').innerHTML = `<button type="button" class="util lang" id="authLang"><b${lang() === 'en' ? ' class="on"' : ''}>EN</b><b${lang() === 'id' ? ' class="on"' : ''}>ID</b></button>`;
  $('#tabs').innerHTML = '';
  $('#main').innerHTML = `<div class="panel auth">${html}</div>`;
  document.documentElement.lang = lang(); $('#main h2')?.setAttribute('aria-level', '1');
  document.title = `${$('#main h2')?.textContent || ''} | Timnas Performance Hub`;
}
const msg = (text: string, cls = '') => { const el = document.getElementById('authMsg'); if (el) { el.textContent = text; el.className = `msg ${cls}`; } };

// V1.65 what went wrong, in words that say what to do. Only a refused password is called a wrong password: with a bad
// connection the form used to say so too.
export function authWords(e: { name?: string; message?: string; status?: number } | null | undefined, otherwise: string): string {
  const m = `${e?.name || ''} ${e?.message || ''}`; const st = e?.status || 0;
  if (st === 429 || /rate limit|only request this|too many/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
  if (st >= 500) return 'The server does not answer right now. Try again in a minute.';
  if (/Retryable|fetch|NetworkError|network connection|Load failed|offline|timed? ?out/i.test(m)) return 'No connection. Check it, then try again.';
  if (/should be different|same.?password/i.test(m)) return 'Choose a password you have not used here before.';
  if (/weak|easy to guess|pwned|should (be|contain) at least/i.test(m)) return 'This password is too easy to guess. Choose a longer one.';
  if (/session|expired|invalid.*token|JWT/i.test(m)) return 'This link has expired. Ask for a new one with "Forgot password?" on the sign-in page.';
  return otherwise;
}

function showLogin(client: SupabaseClient, note = '') {
  shell(`<h2>${T('Sign in')}</h2><p class="note">${T('Invite-only. Use the email your invitation was sent to.')}</p>
    <form id="loginForm" class="form1"><label class="field" for="authEmail">${T('Email')}<input type="email" id="authEmail" autocomplete="username" required></label>
    <label class="field" for="authPw">${T('Password')}<input type="password" id="authPw" autocomplete="current-password" required></label>
    <div class="toolbar"><button class="btn primary" type="submit">${T('Sign in')}</button><button class="linkbtn" type="button" id="forgotBtn">${T('Forgot password?')}</button></div>
    <p class="msg" id="authMsg" role="status">${esc(note)}</p></form>`);
  ($('#loginForm') as HTMLFormElement).onsubmit = async (e) => {
    e.preventDefault(); msg(T('Signing in…'));
    const email = ($('#authEmail') as HTMLInputElement).value.trim(); const password = ($('#authPw') as HTMLInputElement).value;
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.session) return msg(T(authWords(error, 'Email or password is not correct.')), 'err');
    await start(client, data.session.user.id);
  };
  $('#forgotBtn').onclick = async () => {
    const email = ($('#authEmail') as HTMLInputElement).value.trim();
    if (!email) return msg(T('Type your email first.'), 'err');
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    msg(error ? T(authWords(error, 'Could not send the email. Try again in a few minutes.')) : T('If that email has an account, a link to set a new password is on its way.'), error ? 'err' : 'ok');
  };
}

function showSetPassword(client: SupabaseClient, userId: string) {
  shell(`<h2>${T('Set your password')}</h2><p class="note">${T('At least 10 characters. You will use it to sign in from any device.')}</p>
    <form id="pwForm" class="form1"><label class="field" for="pw1">${T('New password')}<input type="password" id="pw1" autocomplete="new-password" minlength="10" required></label>
    <label class="field" for="pw2">${T('Repeat password')}<input type="password" id="pw2" autocomplete="new-password" minlength="10" required></label>
    <div class="toolbar"><button class="btn primary" type="submit">${T('Save password')}</button></div><p class="msg" id="authMsg" role="status"></p></form>`);
  ($('#pwForm') as HTMLFormElement).onsubmit = async (e) => {
    e.preventDefault();
    const a = ($('#pw1') as HTMLInputElement).value, b = ($('#pw2') as HTMLInputElement).value;
    if (a.length < 10) return msg(T('At least 10 characters.'), 'err');
    if (a !== b) return msg(T('The two passwords are different.'), 'err');
    const { error } = await client.auth.updateUser({ password: a });
    if (error) return msg(T(authWords(error, 'The password was not saved. Try again.')), 'err');
    history.replaceState(null, '', location.pathname);
    await start(client, userId);
  };
}

// V1.64 no connection: said as such, with a way on. The session stays.
function showRetry() {
  shell(`<h2>${T('No connection to the hub')}</h2><p>${T('Check your connection, then try again. You stay signed in.')}</p>
    <div class="toolbar"><button class="btn primary" type="button" id="retryBtn">${T('Try again')}</button></div>`);
  $('#retryBtn').onclick = () => location.reload();
}

// V1.64 the hub's own code is fetched while a person is still signing in (tools/build.mjs lists its files in the page).
let fetching = false; let started: false | 'password' | 'session' | 'hub' = false;
function fetchHub() {
  const files = document.querySelector<HTMLMetaElement>('meta[name="hub-files"]')?.content.split(' ').filter(Boolean) || [];
  if (fetching || !files.length) return; fetching = true;
  const early = document.createElement('link').relList?.supports?.('modulepreload');
  for (const href of files) {
    if (!early) { fetch(href).catch(() => {}); continue; }   // older Safari: at least into its cache
    const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = href; document.head.appendChild(l);
  }
}

export async function loadMe(client: SupabaseClient, id: string): Promise<HubUser> {
  const [p, r, t] = await Promise.all([
    client.from('profiles').select('*').eq('id', id).maybeSingle(),
    client.from('user_roles').select('role').eq('user_id', id),
    client.from('user_titles').select('title').eq('user_id', id),
  ]);
  if (r.error) throw new Error(r.error.message);   // no answer is not the same as no role
  const roles = ((r.data || []) as { role: Role }[]).map((x) => x.role);
  const prof = (p.data || {}) as Record<string, string>;
  return {
    id, email: prof.email || '', name: prof.display_name || prof.email || '', staffKey: prof.staff_key || null, roles,
    titles: ((t.data || []) as { title: string }[]).map((x) => x.title),
    isAdmin: roles.includes('admin'), canWellbeing: roles.includes('admin') || roles.includes('readiness_owner'),
    // V1.19: Leadership (Ketua BTN, Dewan Pengawas) reads every title; the database refuses its writes.
    seesAllTitles: roles.some((x) => ['admin', 'head_coach', 'assistant_coach', 'leadership'].includes(x)),
    // V1.34 support staff: their job decides the report form; the five, Coach Donny, the Head Coach and admins file and read.
    supportJob: prof.support_job || null, canSupport: roles.some((x) => ['support', 'admin', 'head_coach', 'readiness_owner'].includes(x)),
  };
}

function download({ filename, data }: { filename: string; data: BlobPart }) {
  const url = URL.createObjectURL(new Blob([data]));
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return Promise.resolve({ status: 'saved' as const });
}

// The database has not had the update that brings this table.
const isAbsent = (error: { code?: string; message?: string }) => /PGRST205|42P01|does not exist|Could not find the table/i.test(`${error.code || ''} ${error.message || ''}`);

// Admin: read and change roles and title assignments (the database allows this to admins only).
function adminApi(client: SupabaseClient) {
  return {
    async listUsers() {
      const [p, r, t] = await Promise.all([
        client.from('profiles').select('*').order('created_at'),
        client.from('user_roles').select('user_id, role'), client.from('user_titles').select('user_id, title'),
      ]);
      const err = p.error || r.error || t.error; if (err) throw new Error(err.message);
      return ((p.data || []) as Record<string, string>[]).map((u) => ({ ...u,
        roles: ((r.data || []) as Record<string, string>[]).filter((x) => x.user_id === u.id).map((x) => x.role),
        titles: ((t.data || []) as Record<string, string>[]).filter((x) => x.user_id === u.id).map((x) => x.title) }));
    },
    async saveUser(id: string, want: { display_name: string; staff_key: string | null; support_job?: string | null; roles: string[]; titles: string[] }, have: { roles: string[]; titles: string[] }) {
      const ops: PromiseLike<{ error: { message: string } | null }>[] = [];
      const add = (tb: string, col: string, vals: string[]) => vals.length && ops.push(client.from(tb).insert(vals.map((v) => ({ user_id: id, [col]: v }))));
      const del = (tb: string, col: string, vals: string[]) => vals.forEach((v) => ops.push(client.from(tb).delete().eq('user_id', id).eq(col, v)));
      add('user_roles', 'role', want.roles.filter((x) => !have.roles.includes(x)));
      add('user_titles', 'title', want.titles.filter((x) => !have.titles.includes(x)));
      ops.push(client.from('profiles').update({ display_name: want.display_name, staff_key: want.staff_key || null, ...(want.support_job !== undefined ? { support_job: want.support_job || null } : {}) }).eq('id', id));
      const first = await Promise.all(ops); ops.length = 0;
      // Removals last, so an admin is never left without a role in between.
      del('user_titles', 'title', have.titles.filter((x) => !want.titles.includes(x)));
      del('user_roles', 'role', have.roles.filter((x) => !want.roles.includes(x)));
      const errs = [...first, ...(await Promise.all(ops))].map((x) => x.error).filter(Boolean);
      if (errs.length) throw new Error(errs[0]!.message);
    },
    // AI calls since a date (admins read every row), for the cost panel.
    async aiUsage(since: string) {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await client.from('ai_usage').select('at, title, action, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, attempts, ok').gte('at', since).order('at').range(from, from + 999);
        if (error) throw new Error(error.message);
        rows.push(...(data || [])); if (!data || data.length < 1000) break;
      }
      return rows;
    },
    // V1.16: screenshot storage (Supabase Free has 1 GB) and the 90-day retention.
    async storageUsage() {
      const { data, error } = await client.rpc('capture_storage');
      if (error) throw new Error(error.message);
      const r = (Array.isArray(data) ? data[0] : data) as { files: number; bytes: number; oldest: string | null } | undefined;
      return { files: Number(r?.files || 0), bytes: Number(r?.bytes || 0), oldest: r?.oldest || null };
    },
    async oldCaptures(days = 90) {
      const { data, error } = await client.rpc('old_capture_files', { days });
      if (error) throw new Error(error.message);
      return ((data || []) as unknown[]).map((x) => (typeof x === 'string' ? x : String((x as Record<string, unknown>).old_capture_files ?? '')));
    },
    async removeCaptures(names: string[]) {
      let removed = 0;
      for (let i = 0; i < names.length; i += 100) {
        const { data, error } = await client.storage.from('scrim-captures').remove(names.slice(i, i + 100));
        if (error) throw new Error(`Deleted ${removed} of ${names.length}; then: ${error.message}`);
        removed += (data || []).length;
      }
      return removed;
    },
    // V1.64: the last proven backups, newest first (written by the nightly job; admins only).
    async backups() {
      const { data, error } = await client.from('backup_checks').select('at, tables, restore_seconds').order('at', { ascending: false }).limit(60);
      if (error) throw new Error(error.message);
      return data || [];
    },
    // Everything this account can read, as one JSON file (admins can read every table).
    async exportAll() {
      const out: Record<string, unknown> = { exported_at: new Date().toISOString(), note: 'Timnas Performance Hub export. Contains wellbeing data if exported by an admin: store securely.' };
      const absent: string[] = [];   // tables of an update this database has not had yet
      for (const [tb, by] of Object.entries(EXPORT_TABLES)) {
        const rows: unknown[] = [];
        for (let from = 0; ; from += 1000) {
          let q = client.from(tb).select('*'); for (const col of by.split(',')) q = q.order(col);
          const { data, error } = await q.range(from, from + 999);
          if (error && isAbsent(error)) { absent.push(tb); break; }
          if (error) throw new Error(`${tb}: ${error.message}`);
          rows.push(...(data || [])); if (!data || data.length < 1000) break;
        }
        if (!absent.includes(tb)) out[tb] = rows;
      }
      out.not_in_this_file = { closed_to_every_account: NOT_EXPORTED, not_in_this_database_yet: absent };
      return JSON.stringify(out, null, 1);
    },
  };
}

// V1.13: the scrim-ai server function (screenshots, debrief, patterns). Errors come back as plain sentences.
function aiApi(client: SupabaseClient) {
  return {
    async call(body: Record<string, unknown>) {
      const draftReading = body.action === 'draft';
      const deadline = draftReading ? AbortSignal.timeout(30000) : undefined;
      const { data, error } = await client.functions.invoke('scrim-ai', { body, signal: deadline });
      if (error) {
        if (deadline?.aborted) throw new Error('Online draft reading timed out. In MLBB reports, try Scan draft screenshot locally, or enter the heroes by hand.');
        const ctx = (error as unknown as { context?: Response }).context;
        let msg = error.message;
        try { const j = await ctx?.json?.(); if (j?.error) msg = j.error; } catch { /* not JSON */ }
        if (ctx?.status === 404) msg = 'AI capture is not set up on the server yet. Enter the values by hand.';
        else if (/Failed to send|Failed to fetch|NetworkError/i.test(msg)) msg = 'Could not reach the AI service. Check your connection, or enter the values by hand.';
        throw new Error(msg);
      }
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      return data;
    },
  };
}

// V1.51: the whoop server function (Whoop links and numbers). A missing function reads as "not set up yet".
function whoopApi(client: SupabaseClient) {
  return {
    async call(body: Record<string, unknown>) {
      const { data, error } = await client.functions.invoke('whoop', { body });
      if (error) {
        const ctx = (error as unknown as { context?: Response }).context;
        let msg = error.message;
        try { const j = await ctx?.json?.(); if (j?.error) msg = j.error; } catch { /* not JSON */ }
        if (ctx?.status === 404) msg = 'Whoop is not set up on the server yet.';
        else if (/Failed to send|Failed to fetch|NetworkError/i.test(msg)) msg = 'Could not reach the server. Check your connection.';
        throw Object.assign(new Error(msg), { status: ctx?.status || 0 });
      }
      return data;
    },
  };
}

// V1.59 daily check-in (the "daily login" of the streaks): the first time each Jakarta day a person opens the hub.
// Only the day is sent; the database sets who and when. Until the database has the table, nothing is recorded and
// list() returns null, so the streaks count reports only.
function checkinApi(client: SupabaseClient) {
  const missing = (e: { code?: string; message?: string } | null) => /PGRST205|42P01|does not exist|Could not find the table/i.test(`${e?.code || ''} ${e?.message || ''}`);
  return {
    async mark(day: string) {
      const { error } = await client.from('hub_checkins').insert({ day });
      if (error && error.code !== '23505' && !missing(error)) throw error;
      return !error || error.code === '23505';
    },
    async list(since: string): Promise<{ user_id: string; day: string }[] | null> {
      const { data, error } = await client.from('hub_checkins').select('user_id, day').gte('day', since);
      if (error) { if (missing(error)) return null; throw error; }
      return (data || []) as { user_id: string; day: string }[];
    },
  };
}

// V1.15: which newer parts the live database and server already have. The website can be updated before the
// database: anything not switched on yet stays hidden instead of failing (Staff → Users & access lists them).
// coachAi: the V1.20 tables exist; coachAiFn: the deployed scrim-ai function has the V1.20 actions.
// readAi (V1.30): the deployed scrim-ai function reads eFootball and CS2 screenshots (match_result).
// practiceAi (V1.26): the deployed scrim-ai function has the weekly / meta_extract / meta_fit actions.
export type Features = { capture: boolean; draftRoom: boolean; donny: boolean; pelatnas: boolean; ai: boolean; aiPlan: boolean; coachAi: boolean; coachAiFn: boolean; practiceAi: boolean; brainAi: boolean; readAi: boolean; support: boolean; supportAi: boolean; recapAi: boolean; reviews: boolean; daily: boolean };   // recapAi (V1.52): the deployed function has recap / after
// V1.64 what the deployed scrim-ai function can do. A function that has been asleep answers after a second or more, so the
// last answer is kept on this device: the hub starts with it and asks again meanwhile, for the next start. Without a kept
// answer (first visit, or the last question failed) it waits.
type AiAnswer = { ai: boolean; actions: string[] };
const AI_KEY = 'hub-ai-answer', AI_KEPT_MS = 7 * 864e5;
async function aiAnswer(client: SupabaseClient): Promise<AiAnswer> {
  const keep = (a: AiAnswer | null) => { try { if (a) localStorage.setItem(AI_KEY, JSON.stringify({ at: Date.now(), ...a })); else localStorage.removeItem(AI_KEY); } catch { /* per device only */ } };
  const ask = async (): Promise<AiAnswer> => {
    try {
      const { data, error } = await client.functions.invoke('scrim-ai', { body: { action: 'ping' } });
      if (error) throw error;
      const d = (data || {}) as Partial<AiAnswer>; const a = { ai: !!d.ai, actions: d.actions || [] }; keep(a); return a;
    } catch { keep(null); return { ai: false, actions: [] }; }
  };
  let kept: (AiAnswer & { at: number }) | null = null;
  try { kept = JSON.parse(localStorage.getItem(AI_KEY) || 'null'); } catch { /* nothing kept */ }
  const asked = ask();
  return kept && Array.isArray(kept.actions) && Date.now() - kept.at < AI_KEPT_MS ? kept : asked;
}
export async function probeFeatures(client: SupabaseClient): Promise<Features> {
  const has = async (table: string) => {
    try {
      const { error, status } = await client.from(table).select('id').limit(1);
      return !error || !(status === 404 || isAbsent(error));
    } catch { return false; }
  };
  const [capture, draftRoom, donny, pelatnas, coachAi, support, reviews, daily, able] = await Promise.all([has('scrim_games'), has('draft_books'), has('readiness_store'), has('pelatnas_availability'), has('prep_packs'), has('support_reports'), has('event_reviews'), has('daily_status'), aiAnswer(client)]);
  const can = (action: string) => able.ai && able.actions.includes(action);
  return { capture, draftRoom, donny, pelatnas, ai: able.ai, aiPlan: can('plan'), coachAi, coachAiFn: can('prep'), practiceAi: can('meta_fit'), brainAi: can('brainstorm'), readAi: can('match_result'), support, supportAi: can('support_parse'), recapAi: can('after'), reviews, daily };
}

// V1.65 a match day without internet (src/web/offline.js): what the start needs to know about the person is kept on this
// device, and the hub opens from it when no answer comes. Without a signed-in session on this device it never does.
type Row = Record<string, any>;
interface Person { me: HubUser; people: Row[]; roles: Row[]; titles: Row[]; features: Features | null; uid?: string; at?: number }
const store = __TEST_HOOKS__ ? W.__HUB_OFFLINE_STORE__ || null : idbStore();
const kept = async (id?: string): Promise<Person | null> => { try { const p = store && await lastPerson(store); return p && (!id || p.uid === id) ? p as Person : null; } catch { return null; } };
const remember = (p: Person) => { if (store) rememberPerson(store, p.me.id, p).catch(() => {}); };
const late = (ms: number) => new Promise<null>((ok) => setTimeout(() => ok(null), ms));
const patience = () => (navigator.onLine === false ? 300 : 5000);
const signedIn = async (client: SupabaseClient) => !!(await client.auth.getSession()).data.session;
const sessionHere = (client: SupabaseClient) => { try { const k = (client.auth as unknown as { storageKey?: string }).storageKey; return !k || !!localStorage.getItem(k); } catch { return false; } };
// Half-typed reports, games and drafts stand in this browser under the team's name. They go when somebody signs out, and
// before another person starts on the same device.
let closeCopies = () => {}; const OWNER = 'hub-drafts-of';
function dropDrafts() { try { for (const k of Object.keys(localStorage)) if (/^hub-((cap|rp-draft|mock|support-draft)[-:]|(review|week):|ai-answer|live-queue$)/.test(k)) localStorage.removeItem(k); localStorage.removeItem(OWNER); } catch { /* storage is blocked: nothing was kept */ } }
function ownDrafts(uid: string) { try { const was = localStorage.getItem(OWNER); if (was && was !== uid) dropDrafts(); localStorage.setItem(OWNER, uid); } catch { /* as above */ } }
let leaving = false;   // "Sign out" was tapped: the device is emptied, also of what was not sent yet
async function signOut(client: SupabaseClient) { leaving = true; const { error } = await client.auth.signOut(); if (error) await client.auth.signOut({ scope: 'local' }); }   // without a connection, this device still signs out

// Everything the start needs, asked at once: on a phone network every further round trip is felt. null: no answer.
async function ask(client: SupabaseClient, userId: string): Promise<Person | null> {
  const people3 = Promise.all([
    client.from('profiles').select('id, display_name, support_job'),
    client.from('user_roles').select('user_id, role'),
    client.from('user_titles').select('user_id, title'),
  ]);
  const probe = probeFeatures(client);
  let me: HubUser; try { me = await loadMe(client, userId); } catch { return null; }
  if (!me.roles.length) return (await signedIn(client)) ? { me, people: [], roles: [], titles: [], features: null } : null;
  const [{ data: people }, { data: roles }, { data: titles }] = await people3;
  return { me, people: people || [], roles: roles || [], titles: titles || [], features: await probe };
}

async function start(client: SupabaseClient, userId: string) {
  shell(`<p>${T('Loading the hub…')}</p>`); fetchHub();
  const old = await kept(userId); const asked = ask(client, userId);
  const now = old ? await Promise.race([asked, late(patience())]) : await asked;
  if (!now && !old) return showRetry();
  if (now && !now.me.roles.length) {
    if (store) wipe(store).catch(() => {});
    shell(`<h2>${T('No access yet')}</h2><p>${T('Signed in as')} <b>${esc(now.me.email)}</b>. ${T('Your account has no role yet. Ask the admin to grant access, then reload this page.')}</p>
      <div class="toolbar"><button class="btn" type="button" id="noAccessOut">${T('Sign out')}</button></div>`);
    $('#noAccessOut').onclick = () => signOut(client);
    return;
  }
  if (now) remember(now); else asked.then(newer);
  await open(client, (now || old)!);
}
// The hub was opened from the copy, and the answer came later: kept for the next start. An account without a role loses its copy.
async function newer(p: Person | null) {
  if (!p) return; if (p.me.roles.length) { remember(p); return; }
  try { if (store) await wipe(store); } finally { location.reload(); }
}

async function open(client: SupabaseClient, p: Person) {
  const { me, people, roles, titles } = p; if (started === 'hub') return; started = 'hub';
  const directory = people.map((x) => ({
    id: x.id as string, name: (x.display_name || x.id) as string, supportJob: (x.support_job || null) as string | null,   // V1.46: who has not reported today
    roles: roles.filter((r) => r.user_id === x.id).map((r) => r.role as Role),
    titles: titles.filter((t) => t.user_id === x.id).map((t) => t.title as string),
  })).filter((person) => person.roles.length);
  const actionOwners = [me, ...directory.filter((person) => person.id !== me.id)];
  const names = Object.fromEntries(people.map((x) => [x.id, x.display_name]));
  const raw = createHubDb(client, { canWellbeing: me.canWellbeing, names, signedIn: () => signedIn(client) });
  const db = store ? offlineDb(raw, { store, uid: me.id }) : raw; if (store) closeCopies = () => (db as { offline?: { close(): void } }).offline?.close();
  ownDrafts(me.id);
  W.claude = { use: async (n: string) => (n === 'db' ? db : n === 'downloads' ? { save: download } : null) };
  W.__HUB_USER__ = me;
  W.__HUB_PLATFORM__ = { signOut: () => signOut(client), admin: me.isAdmin ? adminApi(client) : null, download, ai: aiApi(client), whoop: whoopApi(client), checkins: checkinApi(client), features: p.features, actionOwners, warm: !__TEST_HOOKS__, files };
  // @ts-ignore -- the hub is plain JavaScript; importing it starts it.
  try { await import('../hub/app.js'); } catch (e) { console.error(e); if (!document.getElementById('tabs')?.children.length) showRetry(); return; }
  if (!__TEST_HOOKS__) setTimeout(() => files.keep(), 3000);
}

// V1.65 the hub's own files on this device (src/web/sw.js). ask: how many are there; fill: fetch the pictures too.
const files = {
  can: () => 'serviceWorker' in navigator,
  keep: () => { if (files.can()) navigator.serviceWorker.register('/sw.js').catch(() => {}); },
  async ask(type: 'ask' | 'fill'): Promise<{ have: number; of: number } | null> {
    if (!files.can()) return null; const reg = await Promise.race([navigator.serviceWorker.ready, late(15000)]); const worker = reg?.active; if (!worker) return null;
    if (type === 'fill') await navigator.storage?.persist?.().catch(() => false);   // asked for on a tap: the browser then keeps it longer
    return new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data); setTimeout(() => ok(null), type === 'fill' ? 120000 : 5000); worker.postMessage(type, [c.port2]); });
  },
};

export async function boot() {
  const client: SupabaseClient = __TEST_HOOKS__ && W.__HUB_TEST_CLIENT__ ? W.__HUB_TEST_CLIENT__
    : createClient(__HUB_CONFIG__.url, __HUB_CONFIG__.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('#authLang')) { setLang(lang() === 'id' ? 'en' : 'id'); location.reload(); } });
  const linkType = /type=(recovery|invite)/.exec(location.hash)?.[1];
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') { closeCopies(); if (leaving) dropDrafts(); }
    if (event === 'SIGNED_OUT') (store ? wipe(store, { unsentToo: leaving }).catch(() => {}) : Promise.resolve()).then(() => { location.hash = ''; location.reload(); });
    if (event === 'PASSWORD_RECOVERY' && session && !started) { started = 'password'; showSetPassword(client, session.user.id); }
  });
  const asked = client.auth.getSession(); const old = sessionHere(client) && !linkType ? await kept() : null;
  const got = old ? await Promise.race([asked, late(patience())]) : await asked;
  if (started) return;
  // Signed in, but the session could not be renewed without a connection: open from the copy, and look again when it is back.
  if (!got || (!got.data.session && got.error && /Retryable|fetch/i.test(`${got.error.name} ${got.error.message}`))) {
    if (!old) return showRetry();
    shell(`<p>${T('Loading the hub…')}</p>`); if (!got) asked.then(({ data }) => (data.session ? ask(client, data.session.user.id).then(newer) : null)).catch(() => {});
    return open(client, old);
  }
  const { data } = got;
  if (!data.session) { showLogin(client); setTimeout(fetchHub, 200); return; }
  started = 'session';
  if (linkType) return showSetPassword(client, data.session.user.id);   // invite or reset link: set a password first
  await start(client, data.session.user.id);
}

boot();
