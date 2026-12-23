// V1.64 event reviews, roster checks, backup checks and the season setting: Row Level Security tests on a real Postgres, using the production migrations plus a small Supabase stand-in.
// Needs a Postgres server: DATABASE_URL (default postgres://postgres:localtest@localhost:5432/postgres).
// Skipped when no server is reachable, unless REQUIRE_DB=1 (CI), where a missing server fails the run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { EVERY_TITLE } from '../../src/core/titles.js';

const URL0 = process.env.DATABASE_URL || 'postgres://postgres:localtest@localhost:5432/postgres';
const root = new URL('../../', import.meta.url);
const sql = (p) => readFileSync(new URL(p, root), 'utf8');
const dbName = `hub_rev_${Date.now()}`;
let admin0, db, available = true;

const U = Object.fromEntries(['aufa', 'fayad', 'donny', 'indra', 'christie', 'balap', 'nobody'].map((k) => [k, randomUUID()]));

before(async () => {
  admin0 = new pg.Client({ connectionString: URL0 });
  try { await admin0.connect(); } catch (e) { available = false; if (process.env.REQUIRE_DB === '1') throw e; return; }
  await admin0.query(`create database ${dbName}`);
  db = new pg.Client({ connectionString: URL0.replace(/\/[^/]*$/, `/${dbName}`) });
  await db.connect();
  await db.query(sql('tests/db/supabase_stub.sql'));
  for (const f of readdirSync(new URL('supabase/migrations/', root)).sort()) await db.query(sql(`supabase/migrations/${f}`));
  for (const [k, id] of Object.entries(U)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${k}@example.test`]);
  const role = (k, r) => db.query('insert into public.user_roles (user_id, role) values ($1, $2)', [U[k], r]);
  const title = (k, t) => db.query('insert into public.user_titles (user_id, title) values ($1, $2)', [U[k], t]);
  await role('aufa', 'admin'); await role('aufa', 'assistant_coach'); await title('aufa', 'Dota 2'); await title('aufa', 'MLBB');
  await role('fayad', 'head_coach');
  await role('donny', 'assistant_coach'); await role('donny', 'readiness_owner');
  await role('indra', 'title_coach'); await title('indra', 'MLBB');
  await role('christie', 'title_coach'); await title('christie', 'PUBG Mobile');
  await role('balap', 'title_coach'); await title('balap', 'Gran Turismo 7');
});
after(async () => {
  if (!available) return;
  await db.end(); await admin0.query(`drop database ${dbName}`); await admin0.end();
});

// Run fn as a signed-in user (or anon) inside one transaction, like a PostgREST request.
async function as(who, fn) {
  await db.query('begin');
  try {
    if (who === 'anon') await db.query('set local role anon');
    else { await db.query('set local role authenticated'); await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: U[who], role: 'authenticated' })]); }
    const out = await fn((q, p) => db.query(q, p));
    await db.query('commit'); return out;
  } catch (e) { await db.query('rollback'); throw e; }
}
const rows = async (who, q, p) => (await as(who, (x) => x(q, p))).rows;
const t = (name, fn) => test(name, async (ctx) => { if (!available) return ctx.skip('no Postgres server'); await fn(); });
const ins = (who, table, id, data) => as(who, (x) => x(`insert into public.${table} (id, data, created_by) values ($1, $2, $3)`, [id, data, U[who]]));

for (const tb of ['event_reviews', 'roster_checks']) {
  t(`${tb}: written by the title's staff, read by the coaches above them, invisible to other titles`, async () => {
    await ins('indra', tb, `${tb}-1`, { title: 'MLBB', origin: 'operational', by: 'Coach' });
    const [r] = await rows('aufa', `select title, created_by from public.${tb} where id = $1`, [`${tb}-1`]);
    assert.deepEqual([r.title, r.created_by], ['MLBB', U.indra]);
    assert.equal((await rows('fayad', `select id from public.${tb}`)).length, 1, 'Head Coach reads');
    assert.equal((await rows('donny', `select id from public.${tb}`)).length, 1, 'assistant coach reads');
    assert.equal((await rows('christie', `select id from public.${tb}`)).length, 0, 'another title sees nothing');
    assert.equal((await rows('nobody', `select id from public.${tb}`)).length, 0, 'an account without a role sees nothing');
    assert.equal((await rows('anon', `select id from public.${tb}`).catch(() => [])).length, 0, 'signed out: nothing');
    // Another title cannot write, change or move it.
    await assert.rejects(ins('christie', tb, `${tb}-2`, { title: 'MLBB', origin: 'operational' }), /row-level security/);
    assert.equal((await as('christie', (x) => x(`update public.${tb} set data = data || '{"next":"x"}' where id = $1`, [`${tb}-1`]))).rowCount, 0);
    await assert.rejects(as('indra', (x) => x(`update public.${tb} set data = data || '{"title":"PUBG Mobile"}' where id = $1`, [`${tb}-1`])), /row-level security/);
    await assert.rejects(ins('indra', tb, `${tb}-demo`, { title: 'MLBB', origin: 'demo' }), /Only operational records/);
    // Its own staff and the Head Coach can change it, and the author stays the first writer.
    assert.equal((await as('fayad', (x) => x(`update public.${tb} set data = data || '{"next":"y"}' where id = $1`, [`${tb}-1`]))).rowCount, 1);
    const [u] = await rows('indra', `select created_by, updated_by from public.${tb} where id = $1`, [`${tb}-1`]);
    assert.deepEqual([u.created_by, u.updated_by], [U.indra, U.fayad]);
    // Removing one is for an admin, and every change is in the audit log.
    assert.equal((await as('indra', (x) => x(`delete from public.${tb}`))).rowCount, 0);
    assert.equal((await as('aufa', (x) => x(`delete from public.${tb}`))).rowCount, 1);
    const [a] = await rows('aufa', `select count(*)::int as n from public.audit_log where table_name = $1`, [tb]);
    assert.ok(a.n >= 3, 'insert, change and removal are audited');
  });
}

t('backup checks: written by the database owner only, read by admins only', async () => {
  await db.query('insert into public.backup_checks (tables, rows, bytes, restore_seconds) values (30, 1200, 90000, 14)');
  assert.equal((await rows('aufa', 'select tables, rows::int as rows from public.backup_checks'))[0].rows, 1200);
  for (const who of ['fayad', 'donny', 'indra', 'nobody']) assert.equal((await rows(who, 'select id from public.backup_checks')).length, 0, `${who} sees nothing`);
  await assert.rejects(rows('anon', 'select id from public.backup_checks'), /permission denied/);
  await assert.rejects(as('aufa', (x) => x('insert into public.backup_checks (tables, rows, bytes, restore_seconds) values (1, 1, 1, 1)')), /permission denied/);
  await assert.rejects(as('aufa', (x) => x('update public.backup_checks set at = now()')), /permission denied/);
  await assert.rejects(db.query('insert into public.backup_checks (tables, rows, bytes, restore_seconds) values (30, 0, 10, 1)'), /check constraint/, 'an empty backup is never recorded as proven');
});

t('season calendar: kept by the Head Coach and admins, read by all staff; no other new setting', async () => {
  await as('fayad', (x) => x(`insert into public.app_config (key, data) values ('season', '{"events":[]}')`));
  assert.equal((await rows('indra', `select key from public.app_config where key = 'season'`)).length, 1);
  assert.equal((await as('indra', (x) => x(`update public.app_config set data = '{"events":[1]}' where key = 'season'`))).rowCount, 0);
  assert.equal((await as('donny', (x) => x(`update public.app_config set data = '{"events":[1]}' where key = 'season'`))).rowCount, 0, 'assistant coaches keep runbooks only');
  await assert.rejects(as('aufa', (x) => x(`insert into public.app_config (key, data) values ('backup', '{}')`)), /check constraint/);
});

t('the seven SEA Games titles: known to the database, each with its own staff, like the seven teams', async () => {
  const { rows: ds } = await db.query('select id from public.disciplines order by sort_order'); assert.deepEqual(ds.map((r) => r.id).sort(), [...EVERY_TITLE].sort(), 'the list of the database is the list of the hub');
  assert.equal((await db.query('select count(distinct sort_order) as n from public.disciplines')).rows[0].n, '14');
  const report = (title) => ({ title, date: '2026-12-22', origin: 'operational', by: 'Coach' });
  await ins('balap', 'scrim_reports', 'gt-1', report('Gran Turismo 7')); await ins('fayad', 'scrim_reports', 'hok-1', report('Honor of Kings'));
  await assert.rejects(ins('balap', 'scrim_reports', 'gt-2', report('Honor of Kings')), /row-level security/, 'another new title is as closed as any other');
  await assert.rejects(ins('fayad', 'scrim_reports', 'x-1', report('Chess')), /foreign key|violates/, 'a title nobody knows is refused');
  assert.deepEqual((await rows('balap', 'select id from public.scrim_reports order by id')).map((r) => r.id), ['gt-1']); assert.equal((await rows('indra', 'select id from public.scrim_reports')).length, 0);
  // Running the update twice changes nothing (the owner may paste it again).
  await db.query(sql('supabase/migrations/20261223120000_event_reviews.sql').match(/insert into public\.disciplines[\s\S]*?do nothing;/)[0]); assert.equal((await db.query('select count(*) as n from public.disciplines')).rows[0].n, '14');
});
