#!/usr/bin/env node
// V1.64 The backup of the database, and the proof that it comes back.
//   node tools/backup.mjs dump <folder>    reads DB, writes <folder>/hub-backup-<UTC>.tgz.gpg
//   node tools/backup.mjs prove <file>     restores the file into an empty database next to PROOF_DB, compares every row,
//                                          and (when DB is set) writes the result into public.backup_checks
//   node tools/backup.mjs restore <file>   restores the file into TARGET_DB, a new project without accounts
// BACKUP_PASSPHRASE locks and opens the file. PG_IMAGE=postgres:17 takes psql and pg_dump from that Docker image.
// Nothing to install: psql, pg_dump, tar and gpg only, because this job holds the database password.
// The log of a public repository can be read by anyone: it names no person and gives no number of records.
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const MIN_PASSPHRASE = 20;
const STEADY = "set timezone = 'UTC'; set datestyle = 'ISO, YMD'; set intervalstyle = 'postgres'; set extra_float_digits = 1; set bytea_output = 'hex'";
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

// The connection string as people paste it: spaces, quotes, the square brackets of the example left around the
// password, special characters not encoded, the port of the other pooler. What cannot be repaired is said in one line.
export function cleanUrl(raw) {
  const s = String(raw || '').replace(/[\r\n]/g, '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
  const m = /^postgres(?:ql)?:\/\/([^:/@]+):(.*)@([^@/?]+)(\/[^?]*)?(\?.*)?$/.exec(s);
  if (!m) throw new Error('The connection string must look like postgresql://user:password@host:5432/postgres (Supabase → Connect → Session pooler).');
  let [, user, pw, host, db = '/postgres', query = ''] = m;
  if (/YOUR-PASSWORD/i.test(pw)) throw new Error('The connection string still contains [YOUR-PASSWORD]: put the database password in its place.');
  if (/^\[.*\]$/.test(pw)) pw = pw.slice(1, -1);
  if (!pw) throw new Error('The connection string has no password.');
  if (!/^(?:[\w.~!$&'()*+,;=-]|%[0-9a-f]{2})*$/i.test(pw)) pw = encodeURIComponent(pw);
  if (/^db\.[a-z0-9]+\.supabase\.co(:|$)/.test(host)) throw new Error('This is the direct connection, which GitHub cannot reach. Use the Session pooler string (Supabase → Connect → Session pooler).');
  if (/\.pooler\.supabase\.com:6543$/.test(host)) host = host.replace(/6543$/, '5432');   // the transaction pooler cannot make a backup
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host);
  if (!local && !/sslmode=/.test(query)) query += `${query ? '&' : '?'}sslmode=require`;   // never in plain text
  return `postgresql://${user}:${pw}@${host}${db === '/' ? '/postgres' : db}${query}`;
}
const withDb = (url, name) => url.replace(/^(postgresql:\/\/[^/]+)\/[^?]*/, `$1/${name}`);

// ---------- programs ----------
const env = (more) => ({ ...process.env, DB: '', BACKUP_PASSPHRASE: '', ...more });   // children only get what they need
function pg(tool, url, args) {
  const IMG = process.env.PG_IMAGE; const sh = ['-c', `exec ${tool} -d "$PGURL" "$@"`, tool, ...args];
  return IMG ? { cmd: 'docker', args: ['run', '--rm', '-i', '--network', 'host', '-e', 'PGURL', IMG, 'sh', ...sh], env: env({ PGURL: url }) } : { cmd: 'sh', args: sh, env: env({ PGURL: url }) };
}
// Errors keep the first lines the program wrote, without anything that looks like a connection string or a row.
const reason = (cmd, err) => `${cmd}: ${(err.split('\n').filter((l) => l.trim() && !/^(NOTICE|DETAIL|CONTEXT|psql:<stdin>:\d+: NOTICE)/.test(l)).slice(0, 4).join(' / ') || 'stopped').replace(/postgres(ql)?:\/\/\S+/g, '…')}`;
function run(p, { input, to } = {}) {
  return new Promise((ok, no) => {
    const fd = to ? openSync(to, 'w') : null; let out = '', err = '';
    const c = spawn(p.cmd, p.args, { env: p.env || env(), cwd: p.cwd, stdio: ['pipe', fd ?? 'pipe', 'pipe'] });
    c.stdout?.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; });
    c.stdin.on('error', () => {});   // the program stopped reading: its exit code says why
    c.on('error', no); c.on('close', (code) => { if (fd != null) closeSync(fd); if (code) no(new Error(reason(p.name || p.cmd, err))); else ok(out); });
    for (const x of [].concat(input ?? [])) c.stdin.write(x);
    c.stdin.end();
  });
}
const PSQL = ['-X', '-q', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1'];
const sql = (url, text) => run({ ...pg('psql', url, PSQL), name: 'psql' }, { input: text }).then((o) => o.split('\n').filter(Boolean).map((l) => l.split('\t')));
// One psql kept open, so that the counts and both dumps see the same moment.
function session(url) {
  const END = '--answer-ends-here--'; const p = pg('psql', url, PSQL); const c = spawn(p.cmd, p.args, { env: p.env, stdio: 'pipe' });
  let out = '', err = '', wait = null;
  c.stderr.on('data', (d) => { err += d; }); c.stdin.on('error', () => {});
  c.stdout.on('data', (d) => { out += d; const i = out.indexOf(`${END}\n`); if (wait && i >= 0) { const w = wait; wait = null; const text = out.slice(0, i); out = out.slice(i + END.length + 1); w.ok(text.split('\n').filter(Boolean).map((l) => l.split('\t'))); } });
  const closed = new Promise((r) => c.on('close', () => { wait?.no(new Error(reason('psql', err))); r(); }));
  return { q: (text) => new Promise((ok, no) => { wait = { ok, no }; c.stdin.write(`${text};\n\\echo ${END}\n`); }), end: () => { c.stdin.end(); return closed; } };
}
function passphrase() {
  const p = process.env.BACKUP_PASSPHRASE || '';
  if (p.length < MIN_PASSPHRASE) throw new Error(`BACKUP_PASSPHRASE must have at least ${MIN_PASSPHRASE} characters: the file holds health data.`);
  return p;
}
const gpg = (args, pass) => run({ cmd: 'gpg', args: ['--batch', '--yes', '--quiet', '--pinentry-mode', 'loopback', '--passphrase-fd', '0', ...args] }, { input: `${pass}\n` });

// ---------- what is in a database ----------
const TABLES = `select n.nspname, c.relname, string_agg(quote_ident(a.attname), ',' order by a.attname)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
  where c.relkind = 'r' and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'identities')))
    and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e') group by 1, 2 order by 1, 2`;
const AUTH_COLUMNS = `select c.relname, a.attname, format_type(a.atttypid, a.atttypmod) from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'auth' and c.relname in ('users', 'identities') and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' order by c.relname, a.attnum`;
// Rows and a fingerprint of their contents, for every table: the same on both sides means the same rows.
const FINGERPRINT = (tables) => tables.map((t) => `select ${lit(t.name)}, count(*), coalesce(sum(('x' || substr(md5(row(${t.cols})::text), 1, 15))::bit(60)::bigint::numeric), 0) from ${t.name}`).join(' union all ');
const asTables = (rows) => rows.map(([schema, name, cols]) => ({ name: `${schema}.${name}`, cols }));

// ---------- dump ----------
export async function dump(dir) {
  const url = cleanUrl(process.env.DB); const pass = passphrase(); mkdirSync(dir, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'hub-backup-')); const live = session(url);
  try {
    await live.q(STEADY); await live.q('begin isolation level repeatable read read only');
    const [[snap]] = await live.q('select pg_export_snapshot()');
    const tables = asTables(await live.q(TABLES)); const auth = await live.q(AUTH_COLUMNS);
    if (!tables.some((t) => t.name === 'auth.users') || !tables.some((t) => t.name === 'public.profiles')) throw new Error('This is not a database of the hub.');
    const marks = Object.fromEntries((await live.q(FINGERPRINT(tables))).map(([n, count, sum]) => [n, { count: Number(count), sum }]));
    const part = (args, to) => run({ ...pg('pg_dump', url, ['--data-only', '--no-owner', '--no-privileges', `--snapshot=${snap}`, ...args]), name: 'pg_dump' }, { to: join(work, to) });
    await part(['--schema=public'], 'public.sql'); await part(['--table=auth.users', '--table=auth.identities'], 'auth.sql');
    await live.q('commit');
    writeFileSync(join(work, 'manifest.json'), JSON.stringify({ at: new Date().toISOString(), tables: tables.map((t) => ({ ...t, ...marks[t.name] })), auth }, null, 1));
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13); const file = join(resolve(dir), `hub-backup-${stamp}Z.tgz.gpg`);
    await run({ cmd: 'tar', args: ['czf', 'b.tgz', 'manifest.json', 'auth.sql', 'public.sql'], cwd: work });
    await gpg(['--symmetric', '--cipher-algo', 'AES256', '--s2k-mode', '3', '--s2k-digest-algo', 'SHA512', '--s2k-count', '65011712', '-o', file, join(work, 'b.tgz')], pass);
    return { file, tables: tables.length };
  } finally { await live.end(); rmSync(work, { recursive: true, force: true }); }
}

// ---------- restore ----------
// A newer pg_dump opens its file with settings that an older server does not have (17 brought transaction_timeout), and
// the restore would stop at the first of them. Those lines are left out; the rows below them are never touched.
export function fitHeader(buf, known) {
  const i = buf.indexOf('\nCOPY '); const at = i < 0 ? buf.length : i + 1;
  const head = buf.subarray(0, at).toString('utf8').replace(/^SET (\w+) = .*;\n/gm, (line, name) => (known.has(name) ? line : ''));
  return Buffer.concat([Buffer.from(head), buf.subarray(at)]);
}
export async function restore(file, url) {
  const pass = passphrase(); const work = mkdtempSync(join(tmpdir(), 'hub-restore-'));
  try {
    await gpg(['-o', join(work, 'b.tgz'), '--decrypt', resolve(file)], pass).catch(() => { throw new Error('The file does not open: wrong passphrase, or the file is damaged.'); });
    await run({ cmd: 'tar', args: ['xzf', 'b.tgz'], cwd: work });
    const man = JSON.parse(readFileSync(join(work, 'manifest.json'), 'utf8')); const text = (n) => readFileSync(join(work, n));
    if (Number((await sql(url, 'select count(*) from auth.users;'))[0][0])) throw new Error('This database already has accounts. Restore only into a new project.');
    if (!(await sql(url, "select to_regclass('public.profiles');")).length) {
      const dir = join(ROOT, 'supabase/migrations');
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await sql(url, readFileSync(join(dir, f))).catch((e) => { throw new Error(`${f}: ${e.message}`); });
    }
    // The database updates bring some rows of their own (games, first rosters), and a new account makes its own profile.
    // Those would stand in the way of the saved rows: the saved tables are emptied first, and triggers stay quiet.
    const pub = man.tables.filter((t) => t.name.startsWith('public.')).map((t) => t.name);
    const known = new Set((await sql(url, 'select name from pg_settings;')).map(([n]) => n)); const part = (n) => fitHeader(text(n), known);
    await run({ ...pg('psql', url, PSQL), name: 'psql' }, { input: ['begin;\nset session_replication_role = replica;\n', `truncate table ${pub.join(', ')} cascade;\n`, part('auth.sql'), '\n', part('public.sql'), '\ncommit;\n'] });
    const now = Object.fromEntries((await sql(url, `${STEADY};\n${FINGERPRINT(man.tables)};`)).map(([n, count, sum]) => [n, { count: Number(count), sum }]));
    const wrong = man.tables.filter((t) => now[t.name]?.count !== t.count || now[t.name]?.sum !== t.sum).map((t) => t.name);
    if (wrong.length) throw new Error(`Not the same after the restore: ${wrong.join(', ')}.`);
    const rows = man.tables.reduce((a, t) => a + t.count, 0); if (!rows) throw new Error('The backup holds no rows.');
    return { tables: man.tables.length, rows, bytes: statSync(file).size, at: man.at };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

// ---------- prove ----------
export async function prove(file) {
  const server = cleanUrl(process.env.PROOF_DB); const name = `hub_proof_${process.pid}`; const url = withDb(server, name);
  await sql(server, `create database ${name};`);
  try {
    const t0 = Date.now(); await sql(url, readFileSync(join(ROOT, 'tests/db/supabase_stub.sql')));
    // A plain Postgres has no Supabase accounts tables: they get the columns the saved ones had.
    const work = mkdtempSync(join(tmpdir(), 'hub-proof-'));
    try {
      await gpg(['-o', join(work, 'b.tgz'), '--decrypt', resolve(file)], passphrase()).catch(() => { throw new Error('The file does not open: wrong passphrase, or the file is damaged.'); });
      await run({ cmd: 'tar', args: ['xzf', 'b.tgz', 'manifest.json'], cwd: work });
      const { auth } = JSON.parse(readFileSync(join(work, 'manifest.json'), 'utf8')); const q = (s) => `"${s.replace(/"/g, '""')}"`;
      await sql(url, `create table if not exists auth.identities ();\n${auth.map(([t, col, type]) => `alter table auth.${q(t)} add column if not exists ${q(col)} ${type};`).join('\n')}`);
    } finally { rmSync(work, { recursive: true, force: true }); }
    const r = await restore(file, url); const seconds = Math.round((Date.now() - t0) / 1000);
    if (process.env.DB) {
      const live = cleanUrl(process.env.DB);
      if ((await sql(live, "select to_regclass('public.backup_checks');")).length) await sql(live, `insert into public.backup_checks (tables, rows, bytes, restore_seconds) values (${r.tables}, ${r.rows}, ${r.bytes}, ${seconds});`);
      else r.unwritten = true;
    }
    return { ...r, seconds };
  } finally { await sql(server, `drop database if exists ${name} with (force);`).catch(() => {}); }
}

// ---------- from the command line ----------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , what, arg] = process.argv; const bad = (m) => { console.error(process.env.GITHUB_ACTIONS ? `::error::${m}` : m); process.exit(1); };
  try {
    if (what === 'check') { const xs = [() => cleanUrl(process.env.DB), passphrase].map((f) => { try { f(); return null; } catch (e) { return e.message; } }).filter(Boolean); if (xs.length) bad(xs.join(' ')); console.log('Both secrets look right.'); }
    else if (what === 'dump' && arg) { const r = await dump(arg); console.log(`Backup made: ${r.tables} tables, ${r.file}`); }
    else if (what === 'prove' && arg) { const r = await prove(arg); console.log(`Proven: all ${r.tables} tables came back with the same rows, in ${r.seconds} s.${r.unwritten ? ' Not written down: the database has no backup_checks table yet.' : ''}`); }
    else if (what === 'restore' && arg) { const r = await restore(arg, cleanUrl(process.env.TARGET_DB)); console.log(`Restored: ${r.tables} tables, as they were on ${r.at}.`); }
    else bad('Use: node tools/backup.mjs check | dump <folder> | prove <file> | restore <file>');
  } catch (e) { bad(e.message); }
}
