// V1.64 "Export all data (JSON)" of an admin leaves no table out: the list in the code against the database after every
// update, each table readable by an admin in the order the export asks for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { EXPORT_TABLES, NOT_EXPORTED } from '../../src/core/export_tables.js';

const URL0 = process.env.DATABASE_URL || 'postgres://postgres:localtest@localhost:5432/postgres';
const root = new URL('../../', import.meta.url); const sql = (p) => readFileSync(new URL(p, root), 'utf8'); const dbName = `hub_exp_${Date.now()}`;
let admin0, db, available = true; const boss = randomUUID();
before(async () => {
  admin0 = new pg.Client({ connectionString: URL0 });
  try { await admin0.connect(); } catch (e) { available = false; if (process.env.REQUIRE_DB === '1') throw e; return; }
  await admin0.query(`create database ${dbName}`); db = new pg.Client({ connectionString: URL0.replace(/\/[^/]*$/, `/${dbName}`) }); await db.connect();
  await db.query(sql('tests/db/supabase_stub.sql')); for (const f of readdirSync(new URL('supabase/migrations/', root)).sort()) await db.query(sql(`supabase/migrations/${f}`));
  await db.query("insert into auth.users (id, email) values ($1, 'boss@example.test')", [boss]); await db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [boss]);
});
after(async () => { if (!available) return; await db.end(); await admin0.query(`drop database ${dbName}`); await admin0.end(); });
const t = (name, fn) => test(name, async (ctx) => { if (!available) return ctx.skip('no Postgres server'); await fn(); });

t('every table is either exported or named as closed', async () => {
  const all = (await db.query("select tablename from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.tablename);
  assert.deepEqual([...Object.keys(EXPORT_TABLES), ...NOT_EXPORTED].sort(), all);
});
t('an admin may read each exported table in a fixed order, and none of the closed ones', async () => {
  const asBoss = async (q) => { await db.query('begin'); try { await db.query('set local role authenticated'); await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: boss, role: 'authenticated' })]); return (await db.query(q)).rows; } finally { await db.query('rollback'); } };
  for (const [tb, by] of Object.entries(EXPORT_TABLES)) {
    await asBoss(`select * from public.${tb} order by ${by} limit 1`);
    const key = (await db.query('select string_agg(a.attname, $2 order by k.n) as cols from pg_index i cross join unnest(i.indkey) with ordinality k(att, n) join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.att where i.indisprimary and i.indrelid = $1::regclass', [`public.${tb}`, ','])).rows[0].cols;
    assert.equal(by, key, `${tb}: pages need the primary key as their order`);
  }
  for (const tb of NOT_EXPORTED) assert.equal((await asBoss(`select * from public.${tb}`).catch(() => [])).length, 0, tb);
});
