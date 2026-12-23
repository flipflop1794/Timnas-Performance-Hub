// V1.64 the connection string for the backup, as people paste it; and a file made by a newer pg_dump than the database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl, fitHeader } from '../tools/backup.mjs';

const HOST = 'aws-0-example.pooler.supabase.com'; const good = `postgresql://postgres.abc:pw@${HOST}:5432/postgres?sslmode=require`;
test('spaces, quotes, line breaks, the old prefix, the other pooler port and a missing database name are repaired', () => {
  for (const s of [`postgresql://postgres.abc:pw@${HOST}:5432/postgres`, ` "postgres://postgres.abc:pw@${HOST}:5432/postgres"\n`, `postgresql://postgres.abc:pw@${HOST}:6543/postgres`, `postgresql://postgres.abc:pw@${HOST}:5432`, `postgresql://postgres.abc:[pw]@${HOST}:5432/postgres`]) assert.equal(cleanUrl(s), good, s);
});
test('special characters in the password are encoded once; one that is already encoded stays as it is', () => {
  assert.equal(new URL(cleanUrl(`postgresql://postgres.abc:p@ss/w#rd?1@${HOST}:5432/postgres`)).password, encodeURIComponent('p@ss/w#rd?1'));
  assert.match(cleanUrl(`postgresql://postgres.abc:p%40ss@${HOST}:5432/postgres`), /:p%40ss@/);
});
test('the connection is encrypted, except to this machine; a chosen mode is kept', () => {
  assert.doesNotMatch(cleanUrl('postgres://postgres:x@localhost:5432/postgres'), /sslmode/); assert.match(cleanUrl(`postgres://a:x@${HOST}:5432/postgres?sslmode=verify-full`), /\?sslmode=verify-full$/);
});
test('what cannot be repaired is said in one sentence that shows neither the password nor the address', () => {
  const said = (s, re) => assert.throws(() => cleanUrl(s), (e) => { assert.match(e.message, re); assert.doesNotMatch(e.message, /geheim|abcdefg/); return true; });
  said(`postgresql://postgres.abc:[YOUR-PASSWORD]@${HOST}:5432/postgres`, /still contains \[YOUR-PASSWORD\]/); said('https://geheim.supabase.co', /must look like postgresql/); said('', /must look like/);
  said('postgresql://postgres:geheim@db.abcdefg.supabase.co:5432/postgres', /Use the Session pooler string/); said(`postgresql://postgres.abc:@${HOST}:5432/postgres`, /no password/);
});
test('settings an older database does not know are left out of the file\'s opening lines, never out of the rows', () => {
  const file = "-- PostgreSQL database dump\nSET lock_timeout = 0;\nSET transaction_timeout = 0;\nSELECT pg_catalog.set_config('search_path', '', false);\n\nCOPY public.t (a) FROM stdin;\nSET transaction_timeout = 0;\n\\.\n";
  const old = fitHeader(Buffer.from(file), new Set(['lock_timeout'])).toString(); assert.equal(old, file.replace('SET transaction_timeout = 0;\n', '')); assert.match(old, /COPY public\.t \(a\) FROM stdin;\nSET transaction_timeout = 0;/);
  assert.equal(fitHeader(Buffer.from(file), new Set(['lock_timeout', 'transaction_timeout'])).toString(), file); assert.equal(fitHeader(Buffer.from('SET x_new = 1;\n'), new Set()).toString(), '');
});
