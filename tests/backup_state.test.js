// V1.64 what the hub says about its backups, from one line per proven night.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIGHTS, backupState } from '../src/core/backup_state.js';

const at = (iso, s = 9) => ({ at: iso, tables: 55, restore_seconds: s });
const night = (d) => at(new Date(Date.UTC(2026, 11, d - 1, 19, 25)).toISOString());   // 02:25 WIB on day d
test('never proven, proven last night, and late after 36 hours', () => {
  assert.deepEqual([backupState([], new Date('2026-12-23T03:00:00Z')).state, backupState(null).streak], ['none', 0]);
  const ok = backupState([night(22), night(23)], new Date('2026-12-23T03:00:00Z')); assert.deepEqual([ok.state, ok.day, ok.streak, ok.seconds], ['ok', '2026-12-23', 2, 9]);
  assert.equal(backupState([night(22)], new Date('2026-12-23T03:00:00Z')).state, 'ok', 'tonight may still be waiting at GitHub'); assert.equal(backupState([night(22)], new Date('2026-12-23T08:00:00Z')).state, 'late');
});
test('nights in a row: today counts once it is there, a missed night starts the count again, twice in one night is one', () => {
  const now = new Date('2026-12-23T03:00:00Z'); assert.equal(backupState([22, 21, 20].map(night), now).streak, 3); assert.equal(backupState([23, 22, 20, 19].map(night), now).streak, 2);
  assert.equal(backupState([night(23), at('2026-12-23T01:00:00Z')], now).streak, 1); assert.equal(backupState([20, 19].map(night), now).streak, 0);
  const n = backupState([23, 21].map(night), now).nights; assert.equal(n.length, NIGHTS); assert.deepEqual([n.at(-1).ok, n.at(-2).ok, n.at(-3).ok, n.at(-1).day], [true, false, true, '2026-12-23']);
});
