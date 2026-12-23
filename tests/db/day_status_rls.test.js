// V1.65 who can train today, on a real Postgres with the production migrations: who may read and write it, and that the
// database itself refuses anything that is not one of the three words.
// Needs a Postgres server: DATABASE_URL (default postgres://postgres:localtest@localhost:5432/postgres). Skipped without
// one, unless REQUIRE_DB=1 (CI), where a missing server fails the run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { dayRecord } from '../../src/core/day_status.js';

const URL0 = process.env.DATABASE_URL || 'postgres://postgres:localtest@localhost:5432/postgres';
const root = new URL('../../', import.meta.url); const sql = (p) => readFileSync(new URL(p, root), 'utf8'); const dbName = `hub_day_${Date.now()}`;
let admin0, db, available = true;
const U = Object.fromEntries(['admin', 'head', 'assistant', 'donny', 'mlbb', 'pubgm', 'physio', 'board', 'analyst', 'nobody'].map((k) => [k, randomUUID()]));
before(async () => {
  admin0 = new pg.Client({ connectionString: URL0 });
  try { await admin0.connect(); } catch (e) { available = false; if (process.env.REQUIRE_DB === '1') throw e; return; }
  await admin0.query(`create database ${dbName}`); db = new pg.Client({ connectionString: URL0.replace(/\/[^/]*$/, `/${dbName}`) }); await db.connect();
  await db.query(sql('tests/db/supabase_stub.sql')); for (const f of readdirSync(new URL('supabase/migrations/', root)).sort()) await db.query(sql(`supabase/migrations/${f}`));
  for (const [k, id] of Object.entries(U)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${k}@example.test`]);
  const role = (k, r) => db.query('insert into public.user_roles (user_id, role) values ($1, $2)', [U[k], r]); const title = (k, t) => db.query('insert into public.user_titles (user_id, title) values ($1, $2)', [U[k], t]);
  await role('admin', 'admin'); await role('head', 'head_coach'); await role('assistant', 'assistant_coach'); await role('donny', 'assistant_coach'); await role('donny', 'readiness_owner');
  await role('mlbb', 'title_coach'); await title('mlbb', 'MLBB'); await role('pubgm', 'title_coach'); await title('pubgm', 'PUBG Mobile'); await role('physio', 'support'); await role('board', 'leadership'); await role('analyst', 'analyst'); await title('analyst', 'MLBB');
});
after(async () => { if (!available) return; await db.end(); await admin0.query(`drop database ${dbName}`); await admin0.end(); });
async function as(who, q, p) {
  await db.query('begin');
  try { await db.query(`set local role ${who === 'anon' ? 'anon' : 'authenticated'}`); if (who !== 'anon') await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: U[who], role: 'authenticated' })]); const out = await db.query(q, p); await db.query('commit'); return out; } catch (e) { await db.query('rollback'); throw e; }
}
const t = (name, fn) => test(name, async (ctx) => { if (!available) return ctx.skip('no Postgres server'); await fn(); });
const rec = (title, marks, extra = {}) => ({ ...dayRecord(null, { title, day: '2026-12-24', marks, squad: Object.keys(marks), by: 'Coach' }), ...extra });
const ins = (who, id, data) => as(who, 'insert into public.daily_status (id, title, data, created_by) values ($1, $2, $3, $4)', [id, data.title, data, U[who]]);
const seen = async (who) => (await as(who, 'select id from public.daily_status order by id')).rows.map((r) => r.id);

t('written by the team\'s staff and by the support staff; read by the coaches and the support staff, never by leadership', async () => {
  await ins('mlbb', 'a-mlbb', rec('MLBB', { A: 'can', B: 'limited' })); await ins('physio', 'b-pubgm', rec('PUBG Mobile', { C: 'out' }));
  for (const who of ['admin', 'head', 'assistant', 'donny', 'physio']) assert.deepEqual(await seen(who), ['a-mlbb', 'b-pubgm'], who);
  assert.deepEqual(await seen('mlbb'), ['a-mlbb']); assert.deepEqual(await seen('analyst'), ['a-mlbb'], 'staff of the team'); assert.deepEqual(await seen('pubgm'), ['b-pubgm']);
  for (const who of ['board', 'nobody']) assert.deepEqual(await seen(who), [], who); await assert.rejects(seen('anon'), /permission denied/);
  await assert.rejects(ins('pubgm', 'x1', rec('MLBB', { A: 'can' })), /row-level security/); await assert.rejects(ins('board', 'x2', rec('MLBB', { A: 'can' })), /row-level security/); await assert.rejects(ins('nobody', 'x3', rec('MLBB', { A: 'can' })), /row-level security/);
  assert.equal((await as('physio', "update public.daily_status set data = jsonb_set(data, '{marks,A}', '\"out\"') where id = 'a-mlbb'")).rowCount, 1, 'the physio corrects what the coach entered');
  assert.equal((await as('pubgm', "update public.daily_status set data = data where id = 'a-mlbb'")).rowCount, 0); assert.equal((await as('mlbb', "delete from public.daily_status where id = 'a-mlbb'")).rowCount, 0, 'corrected, not deleted');
  await as('physio', "update public.daily_status set title = 'CS2' where id = 'a-mlbb'"); assert.equal((await as('head', "select title from public.daily_status where id = 'a-mlbb'")).rows[0].title, 'MLBB', 'the title always follows the record');
});

t('no medical detail can be stored: the database accepts three words and no further field', async () => {
  const ok = rec('MLBB', { A: 'can' }); let n = 0; const refused = async (data, why) => { await assert.rejects(ins('head', `r${n += 1}`, data), /check constraint/, why); };
  await refused({ ...ok, reason: 'knee' }, 'a reason'); await refused({ ...ok, note: 'flu' }, 'a note'); await refused({ ...ok, marks: { A: 'injured knee' } }, 'another word'); await refused({ ...ok, marks: { A: { state: 'out', why: 'flu' } } }, 'an object');
  await refused({ ...ok, marks: {} }, 'nobody marked'); await refused({ ...ok, marks: { [`A ${'sakit '.repeat(20)}`]: 'out' } }, 'a sentence in place of a name'); await refused({ ...ok, by: 'x'.repeat(200) }, 'a sentence in place of who entered it'); await refused({ ...ok, date: 'today' }, 'no date');
  await ins('head', 'fine', ok); assert.equal((await as('head', "select data->'marks' as m from public.daily_status where id = 'fine'")).rows[0].m.A, 'can');
});

t('every change is in the audit log', async () => {
  const n = (await as('admin', "select count(*)::int as n from public.audit_log where table_name = 'daily_status'")).rows[0].n; assert.ok(n >= 4, String(n));
});
