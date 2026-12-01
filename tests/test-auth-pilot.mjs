import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seedSQL } from '../tools/make-auth-pilot-seed.mjs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
test('pilot seed rejects malformed email and escapes SQL literals', () => {
  assert.throws(() => seedSQL('not-an-email'));
  const sql = seedSQL("a'o@example.org");
  assert.match(sql, /a''o@example.org/);
  assert.match(sql, /'credential'/);
  assert.match(sql, /NULL/);
});
test('no passwords or bulk recipient lists in seed', () => {
  const sql=seedSQL('pilot@example.com');
  assert.doesNotMatch(sql,/INSERT.*hash/i);
  assert.doesNotMatch(sql,/DELETE FROM|DROP TABLE/i);
  assert.match(sql,/WHERE lower\(a\."email"\)='pilot@example.com'/);
});
test('authentication remains separate from Supabase until cutover', () => {
  assert.match(read('../worker/index.mjs'),/AUTH_PILOT_ENABLED !== 'true'/);
  assert.match(read('../worker/index.mjs'),/backendCutoverComplete: false/);
  assert.doesNotMatch(read('../public/auth-pilot.html'),/supabase/);
});
test('auth route denies open signup and prevents wrong email reset', () => {
  const auth=read('../worker/lamina-auth.mjs');
  assert.match(auth,/disableSignUp: true/);
  assert.match(auth,/AUTH_PILOT_EMAIL/);
  assert.match(auth,/storage: 'database'/);
  assert.doesNotMatch(auth,/console\.log\(.+url/);
});
