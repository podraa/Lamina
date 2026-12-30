import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handlePilotLeague, loadPilotLeague } from '../worker/lamina-league.mjs';

const self = 'e2bbc96c-5297-49dd-b41e-691454bd37f0';
const target = '4c8706ad-7046-4b6e-8261-b51101766e42';
const other = '3d80aec7-8f9f-42fd-8b62-7541328259a6';
const pilot = { AUTH_PILOT_ENABLED: 'true', AUTH_PILOT_EMAIL: 'pilot@example.com' };
const session = { user: { id: self, email:'pilot@example.com' }, session: { id:'signed-session' } };
const request = (leagueId=target, method='GET') => new Request(`https://pilot.workers.dev/api/pilot/leagues/${leagueId}`, { method });
const body = async r => ({ status: r.status, data: await r.json() });

function dbFixture({identity=true, member=true, active=1} = {}) {
  const calls = [];
  return { calls, prepare(sql) {
    return { bind(...values) {
      calls.push({ sql, values });
      return {
        async first() {
          if (sql.includes('FROM legacy_auth_users')) return identity ? {id:self} : null;
          if (sql.includes('FROM league_members')) return member ? {
            leagueId:target, leagueName:'SBL', role:'commissioner',
            membershipStatus:'active', memberType:'player'
          } : null;
          throw new Error('Unknown first query');
        },
        async all() {
          if (sql.includes('FROM franchise_assignments')) return {results:Array.from({length:active}, () => ({franchiseName:'Nefarious Necrozmas', franchiseId:'franchise-1'}))};
          if (sql.includes('FROM league_seasons')) return {results:[{seasonName:'Season 15', seasonStatus:'archived', myParticipationStatus:'participating'}]};
          throw new Error('Unknown list query');
        }
      };
    }};
  }};
}

test('signed-out, disabled, method and bad-id requests never query D1', async () => {
  const db = dbFixture();
  const env = { ...pilot, AUTH_DB:db };
  assert.equal((await body(await handlePilotLeague(request(),env,{},async()=>null))).status,401);
  assert.equal((await body(await handlePilotLeague(request(target,'POST'),env,{},async()=>session))).status,405);
  assert.equal((await body(await handlePilotLeague(request(),{...env,AUTH_PILOT_ENABLED:'false'},{},async()=>session))).status,404);
  assert.equal((await body(await handlePilotLeague(request('not-valid'),env,{},async()=>session))).status,400);
  assert.equal((await body(await handlePilotLeague(request(),env,{},async()=>({user:{id:self,email:'other@example.com'},session:{id:'id'}})))).status,403);
  assert.equal(db.calls.length,0);
});

test('request is restricted by verified user and requested league at each query', async () => {
  const db = dbFixture();
  const res = await handlePilotLeague(request(target+'?user_id=other&league_id='+other),{...pilot,AUTH_DB:db},{},async()=>session);
  const result = await body(res);
  assert.equal(result.status,200);
  assert.equal(result.data.league.leagueName,'SBL');
  assert.equal(result.data.activeFranchise.franchiseName,'Nefarious Necrozmas');
  assert.equal(result.data.seasons.length,1);
  assert.equal(result.data.readOnly,true);
  assert.equal(db.calls.length,4);
  assert.deepEqual(db.calls.map(c=>c.values),[[self,'pilot@example.com'],[self,target],[self,target],[self,target]]);
  for (const call of db.calls) {
    assert.doesNotMatch(JSON.stringify(call.values),/other/);
  }
  assert.match(db.calls[1].sql,/m\.user_id = \? AND m\.league_id = \? AND m\.status = 'active'/);
  assert.match(db.calls[2].sql,/a\.user_id = \? AND a\.league_id = \? AND a\.status = 'active'/);
  assert.match(db.calls[3].sql,/sm\.user_id = \?/);
  assert.match(db.calls[3].sql,/WHERE s\.league_id = \?/);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.equal(res.headers.get('vary'),'Cookie');
});

test('non-member, legacy mismatch and contradictory active ownership fail closed', async () => {
  for(const [options,expected,count] of [
    [{identity:false},409,1],
    [{member:false},404,2],
    [{active:2},409,3]
  ]) {
    const db = dbFixture(options);
    const result = await loadPilotLeague(db,self,'pilot@example.com',target);
    assert.equal(result.status,expected);
    assert.equal(db.calls.length,count);
  }
});

test('no active franchise is handled without exposing historical ownership', async () => {
  const db = dbFixture({active:0});
  const result = await loadPilotLeague(db,self,'pilot@example.com',target);
  assert.equal(result.status,200);
  assert.equal(result.body.activeFranchise,null);
});

test('Worker routing is isolated and old website remains on Supabase', () => {
  const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
  const index = read('../worker/index.mjs');
  assert.match(index,/release: 'CP4.200'/);
  assert.match(index,/\/api\/pilot\/me/);
  assert.match(index,/\/api\/pilot\/leagues/);
  assert.match(index,/backendCutoverComplete: false/);
  assert.match(index,/Endpoint not yet migrated/);
  const preview = read('../public/js/pages/lamina-leagues.js');
  assert.match(preview,/\/api\/pilot\/me/);
  assert.match(preview,/lamina-workspace\.html\?league=/);
  assert.match(preview,/\/api\/pilot\/admin\/access/);
  assert.doesNotMatch(preview,/innerHTML|outerHTML|sbl-supabase/);
  assert.match(preview,/lamina:account:/);
  assert.match(preview,/x-lamina-expected-account/);
  const html = read('../public/lamina-leagues.html');
  assert.doesNotMatch(html,/supabase-js@|sbl-supabase\.js|\<script[^>]+js\/auth\.js/);
});
