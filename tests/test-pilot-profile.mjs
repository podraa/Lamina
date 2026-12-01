import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handlePilotProfile } from '../worker/lamina-profile.mjs';

const src = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const url = 'https://example.workers.dev/api/pilot/me';
const makeReq = (method = 'GET', suffix = '') => new Request(url + suffix, { method });
const piloted = { AUTH_PILOT_ENABLED: 'true', AUTH_PILOT_EMAIL: 'pilot@example.com' };
const id = 'fixed-original-user-id';
const session = { user: { id, email: 'pilot@example.com' }, session: { id: 'server-session' } };
function fakeD1({match = true} = {}) {
  const seen = [];
  return {
    seen,
    prepare(sql) {
      return { bind(...params) {
        seen.push({ sql, params });
        return {
          async first() { return match ? { id } : null; },
          async all() {
            if (sql.includes('FROM league_members')) return { results: [{ leagueId: 'league-1', leagueName:'Test League', membershipStatus:'active' }] };
            return { results: [{ leagueId: 'league-1', franchiseName:'Test Franchise', assignmentStatus:'active' }] };
          }
        };
      }};
    }
  };
}
const readJSON = async response => ({ status: response.status, data: await response.json() });

test('signed-out requests do not query legacy data or reveal memberships', async () => {
  const db = fakeD1();
  const result = await readJSON(await handlePilotProfile(makeReq(), { ...piloted, AUTH_DB: db }, {}, async () => null));
  assert.equal(result.status, 401);
  assert.equal(db.seen.length, 0);
});

test('pilot is closed for other users and unsafe methods', async () => {
  const db = fakeD1();
  const env = { ...piloted, AUTH_DB: db };
  assert.equal((await handlePilotProfile(makeReq('POST'), env, {}, async () => session)).status, 405);
  assert.equal((await handlePilotProfile(makeReq(), { ...env, AUTH_PILOT_ENABLED: 'false' }, {}, async () => session)).status, 404);
  assert.equal((await handlePilotProfile(makeReq(), env, {}, async () => ({ ...session, user: { id:'other', email:'other@example.com' } }))).status, 403);
  assert.equal(db.seen.length, 0);
});

test('one authenticated user sees only their own joined records, not caller-supplied ids', async () => {
  const db = fakeD1();
  const response = await handlePilotProfile(makeReq('GET', '?user_id=someone-else&league_id=other'), { ...piloted, AUTH_DB: db }, {}, async () => session);
  const result = await readJSON(response);
  assert.equal(result.status, 200);
  assert.equal(result.data.accountId, id);
  assert.equal(result.data.identityMatchesLegacy, true);
  assert.equal(result.data.memberships.length, 1);
  assert.equal(result.data.franchiseAssignments.length, 1);
  assert.equal(db.seen.length, 3);
  assert.deepEqual(db.seen[0].params, [id, 'pilot@example.com']);
  assert.deepEqual(db.seen[1].params, [id]);
  assert.deepEqual(db.seen[2].params, [id]);
  for (const item of db.seen) {
    assert.doesNotMatch(JSON.stringify(item), /someone-else|other.*league/i);
  }
  assert.match(db.seen[1].sql, /m\.user_id = \?/);
  assert.match(db.seen[2].sql, /a\.user_id = \?/);
  assert.match(response.headers.get('cache-control'), /no-store/);
});

test('identity mismatch fails closed and does not read memberships', async () => {
  const db = fakeD1({match:false});
  const {status} = await readJSON(await handlePilotProfile(makeReq(), { ...piloted, AUTH_DB: db }, {}, async () => session));
  assert.equal(status, 409);
  assert.equal(db.seen.length, 1);
});

test('Worker uses server-verified Better Auth session and preserves pilot cutover guard', () => {
  const index = src('../worker/index.mjs');
  const auth = src('../worker/lamina-auth.mjs');
  assert.match(index, /\/api\/pilot\/me/);
  assert.match(index, /AUTH_PILOT_ENABLED !== 'true'/);
  assert.match(index, /backendCutoverComplete: false/);
  assert.match(auth, /createPilotAuth\(env, ctx\)\.api\.getSession\(\{ headers: request\.headers \}\)/);
  assert.doesNotMatch(src('../worker/lamina-profile.mjs'), /searchParams\.get|request\.json\(/);
});
