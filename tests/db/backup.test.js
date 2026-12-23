// V1.64 the backup tool on a real Postgres: the file holds everything, opens only with the passphrase, comes back row for
// row into an empty database, and the result is written down where admins see it. Also the ways it must refuse.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { dump, prove, restore } from '../../tools/backup.mjs';

const URL0 = process.env.DATABASE_URL || 'postgres://postgres:localtest@localhost:5432/postgres';
const root = new URL('../../', import.meta.url); const sql = (p) => readFileSync(new URL(p, root), 'utf8');
const liveName = `hub_bk_live_${Date.now()}`; const nextName = `hub_bk_next_${Date.now()}`; const urlOf = (n) => URL0.replace(/\/[^/]*$/, `/${n}`);
const PASS = 'a long passphrase only for this test'; const dir = mkdtempSync(join(tmpdir(), 'hub-bk-test-'));
let admin0, live, available = true, file;
const boss = randomUUID(), coach = randomUUID();
const asUser = async (id, q, p) => { await live.query('begin'); await live.query('set local role authenticated'); await live.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]); try { return (await live.query(q, p)).rows; } finally { await live.query('commit').catch(() => {}); } };

before(async () => {
  admin0 = new pg.Client({ connectionString: URL0 });
  try { await admin0.connect(); } catch (e) { available = false; if (process.env.REQUIRE_DB === '1') throw e; return; }
  await admin0.query(`create database ${liveName}`); await admin0.query(`create database ${nextName}`);
  live = new pg.Client({ connectionString: urlOf(liveName) }); await live.connect();
  await live.query(sql('tests/db/supabase_stub.sql'));
  // The accounts tables as Supabase has them, with columns the database computes itself.
  await live.query(`alter table auth.users add column encrypted_password varchar(255), add column email_confirmed_at timestamptz, add column confirmed_at timestamptz generated always as (email_confirmed_at) stored, add column is_sso_user boolean not null default false`);
  await live.query(`create table auth.identities (provider_id text not null, user_id uuid not null references auth.users (id), identity_data jsonb not null, provider text not null, email text generated always as (lower(identity_data ->> 'email')) stored, id uuid primary key default gen_random_uuid())`);
  for (const f of readdirSync(new URL('supabase/migrations/', root)).sort()) await live.query(sql(`supabase/migrations/${f}`));
  for (const [id, email] of [[boss, 'boss@example.test'], [coach, 'coach@example.test']]) {
    await live.query('insert into auth.users (id, email, encrypted_password, email_confirmed_at) values ($1, $2, $3, now())', [id, email, 'hash-of-a-password']);
    await live.query('insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $4, $2, $3)', [String(id), { email }, 'email', id]);
  }
  await live.query("insert into public.user_roles (user_id, role) values ($1, 'admin'), ($2, 'title_coach')", [boss, coach]); await live.query("insert into public.user_titles (user_id, title) values ($1, 'MLBB')", [coach]);
  // A changed first roster, a report with every awkward character, an edit (audit log and history), a number that counts on.
  await live.query("update public.roster_players set ign = 'Pemain Contoh' where ign = (select min(ign) from public.roster_players where title = 'MLBB')");
  const text = 'Baris satu\nbaris dua\tdengan tab, "kutip", \'petik\', \\ garis miring, é, 🎮, \\N, $1';
  for (let i = 0; i < 40; i++) await asUser(coach, 'insert into public.scrim_reports (id, data, created_by) values ($1, $2, $3)', [`RP-${i}`, { title: 'MLBB', origin: 'operational', adjust: text, n: i }, coach]);
  await asUser(coach, "update public.scrim_reports set data = data || '{\"adjust\":\"diubah\"}' where id = 'RP-3'");
  Object.assign(process.env, { DB: urlOf(liveName), PROOF_DB: URL0, BACKUP_PASSPHRASE: PASS });
});
after(async () => {
  rmSync(dir, { recursive: true, force: true }); if (!available) return;
  await live.end(); for (const n of [liveName, nextName]) await admin0.query(`drop database if exists ${n} with (force)`); await admin0.end();
});
const t = (name, fn) => test(name, async (ctx) => { if (!available) return ctx.skip('no Postgres server'); await fn(); });
const count = async (q) => Number((await live.query(q)).rows[0].count);

t('the file is made, is not readable without the passphrase, and leaves nothing open behind', async () => {
  const r = await dump(dir); file = r.file; assert.match(file, /hub-backup-\d{8}T\d{4}Z\.tgz\.gpg$/); assert.ok(r.tables > 50);
  assert.doesNotMatch(readFileSync(file).toString('latin1'), /Pemain Contoh|example\.test/); assert.deepEqual(readdirSync(dir), [file.split('/').at(-1)]);
});

t('it comes back row for row into an empty database, and the proof is written down for the admins', async () => {
  const r = await prove(file); assert.ok(r.rows > 100 && r.seconds >= 0 && !r.unwritten);
  const [c] = await asUser(boss, 'select tables, rows::int as rows, bytes::int as bytes, restore_seconds from public.backup_checks'); assert.deepEqual([c.tables, c.rows, c.bytes, c.restore_seconds], [r.tables, r.rows, r.bytes, r.seconds]);
  assert.equal(Number((await admin0.query("select count(*) from pg_database where datname like 'hub_proof_%'")).rows[0].count), 0, 'the test database is gone again');
});

t('a real restore: accounts, roles, texts and the counters are what they were; a database with accounts is refused', async () => {
  const next = new pg.Client({ connectionString: urlOf(nextName) }); await next.connect();
  await next.query(sql('tests/db/supabase_stub.sql')); await next.query('alter table auth.users add column encrypted_password varchar(255), add column email_confirmed_at timestamptz, add column confirmed_at timestamptz generated always as (email_confirmed_at) stored, add column is_sso_user boolean');
  await next.query("create table auth.identities (provider_id text, user_id uuid, identity_data jsonb, provider text, email text generated always as (lower(identity_data ->> 'email')) stored, id uuid)");
  await restore(file, urlOf(nextName));
  const one = async (q) => (await next.query(q)).rows[0];
  assert.equal((await one("select data ->> 'adjust' as a from public.scrim_reports where id = 'RP-7'")).a, (await live.query("select data ->> 'adjust' as a from public.scrim_reports where id = 'RP-7'")).rows[0].a);
  assert.equal((await one(`select encrypted_password as p from auth.users where id = '${coach}'`)).p, 'hash-of-a-password'); assert.equal((await one('select count(*)::int as n from public.profiles')).n, 2);
  assert.equal((await one("select count(*)::int as n from public.roster_players where ign = 'Pemain Contoh'")).n, 1);
  // The next edit gets a new number in the log instead of colliding with an old one.
  await next.query("update public.scrim_reports set data = data || '{\"n\":99}' where id = 'RP-1'"); assert.equal((await one('select count(*)::int = count(distinct id)::int as ok from public.audit_log')).ok, true);
  await next.end(); await assert.rejects(restore(file, urlOf(nextName)), /already has accounts/);
});

t('a wrong passphrase, a damaged file and a changed row are all found', async () => {
  const before = await count('select count(*) from public.backup_checks');
  process.env.BACKUP_PASSPHRASE = 'another passphrase of enough length'; await assert.rejects(prove(file), /does not open/);
  process.env.BACKUP_PASSPHRASE = 'short'; await assert.rejects(dump(dir), /at least 20 characters/); process.env.BACKUP_PASSPHRASE = PASS;
  const half = join(dir, 'half.gpg'); writeFileSync(half, readFileSync(file).subarray(0, 3000)); await assert.rejects(prove(half), /does not open/);
  const work = mkdtempSync(join(tmpdir(), 'hub-bk-bad-')); const gpg = (...a) => execFileSync('gpg', ['--batch', '--yes', '--quiet', '--pinentry-mode', 'loopback', '--passphrase', PASS, ...a], { cwd: work });
  try {
    gpg('-o', 'b.tgz', '--decrypt', file); execFileSync('tar', ['xzf', 'b.tgz'], { cwd: work });
    const p = join(work, 'public.sql'); const s = readFileSync(p, 'utf8'); assert.ok(s.includes('MLBB\tPemain Contoh\t')); writeFileSync(p, s.replace('MLBB\tPemain Contoh\t', 'MLBB\tPemain Lain\t'));
    execFileSync('tar', ['czf', 'c.tgz', 'manifest.json', 'auth.sql', 'public.sql'], { cwd: work }); gpg('--symmetric', '-o', 'changed.gpg', 'c.tgz');
    await assert.rejects(prove(join(work, 'changed.gpg')), (e) => { assert.equal(e.message, 'Not the same after the restore: public.roster_players.'); return true; });
  } finally { rmSync(work, { recursive: true, force: true }); }
  assert.equal(await count('select count(*) from public.backup_checks'), before, 'nothing is written down when the proof fails');
});
