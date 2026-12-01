import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addPreviewAssetRoute } from '../tools/enable-my-team-preview.mjs';
import { loadPilotMyTeam, handlePilotMyTeam, shouldShowMyTeamPreview, serveMyTeamPreview } from '../worker/lamina-my-team.mjs';

const self = 'e2bbc96c-5297-49dd-b41e-691454bd37f0';
const sbl = '4c8706ad-7046-4b6e-8261-b51101766e42';
const other = '3d80aec7-8f9f-42fd-8b62-7541328259a6';
const pilot = {AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'pilot@example.com',AUTH_BASE_URL:'https://battle-tower-staging.example.workers.dev'};
const session = {user:{id:self,email:'pilot@example.com'},session:{id:'session-id'}};
const url = id => `https://battle-tower-staging.example.workers.dev/api/pilot/my-team/${id}`;
const req = (id=sbl,method='GET') => new Request(url(id),{method});
const json = async res => ({status:res.status,body:await res.json()});

function fakeDb({identity=true, member=true, activeFranchises=1, season=true,
  participation='participating', data={settings:{rosters:{'Nefarious Necrozmas':[
    {name:'Kyogre',points:18},'Togekiss']},snipeQueues:['SECRET']},privateDraftQueue:['SECRET']} } = {}) {
  const calls=[];
  const franchise = { franchiseName:'Nefarious Necrozmas',franchiseId:'owner-f1' };
  return { calls, prepare(sql) {
    return { bind(...args) {
      calls.push({sql,args});
      return {
        async first() {
          if (sql.includes('FROM legacy_auth_users')) return identity?{id:self}:null;
          if (sql.includes('FROM league_members')) return member?{
            leagueId:sbl,leagueName:'SBL',role:'commissioner',
            membershipStatus:'active',memberType:'player'}:null;
          if (sql.includes('SELECT s.id AS seasonId')) return season ? {
            seasonId:'season-16',seasonName:'Season 16: Champions National Dex',
            seasonStatus:'active',seasonData:typeof data==='string'?data:JSON.stringify(data),
            myParticipationStatus:participation
          }:null;
          throw new Error('Unexpected first query');
        },
        async all() {
          if (sql.includes('FROM franchise_assignments')) return {
            results:Array.from({length:activeFranchises},()=>franchise)
          };
          if (sql.includes('FROM league_seasons')) return {results:[]};
          throw new Error('Unexpected all query');
        }
      };
    }};
  }};
}

test('projects ONLY the current caller roster, and never returns raw snapshot or private queues', async () => {
  const db=fakeDb();
  const {status,body}=await loadPilotMyTeam(db,self,'pilot@example.com',sbl);
  assert.equal(status,200);
  assert.equal(body.league.leagueId,sbl);
  assert.equal(body.activeFranchise.franchiseName,'Nefarious Necrozmas');
  assert.deepEqual(body.roster,[{name:'Kyogre',points:18},{name:'Togekiss',points:null}]);
  assert.equal(body.rosterStatus,'available');
  assert.equal(body.rosterPoints,18);
  assert.equal(body.season.myParticipationStatus,'participating');
  assert.equal(body.readOnly,true);
  assert.doesNotMatch(JSON.stringify(body),/SECRET|settings|seasonData|privateDraftQueue/);
  assert.equal(db.calls.length,5);
  assert.deepEqual(db.calls.map(x=>x.args),[
    [self,'pilot@example.com'],[self,sbl],[self,sbl],[self,sbl],[self,sbl]
  ]);
  assert.match(db.calls[4].sql,/sm\.user_id = \?/);
  assert.match(db.calls[4].sql,/s\.league_id = \? AND s\.status = 'active'/);
});

test('identity mismatch, no membership, and contradictory ownership never read season JSON', async () => {
  for (const [options, expected, count] of [
    [{identity:false},409,1], [{member:false},404,2], [{activeFranchises:2},409,3]
  ]) {
    const db=fakeDb(options);
    const result=await loadPilotMyTeam(db,self,'pilot@example.com',sbl);
    assert.equal(result.status,expected);
    assert.equal(db.calls.length,count);
  }
});

test('a sitting-out coach sees reservation but not an active roster', async () => {
  const db=fakeDb({participation:'sitting_out'});
  const {status,body}=await loadPilotMyTeam(db,self,'pilot@example.com',sbl);
  assert.equal(status,200);
  assert.equal(body.activeFranchise.franchiseName,'Nefarious Necrozmas');
  assert.equal(body.rosterStatus,'sitting_out');
  assert.deepEqual(body.roster,[]);
});

test('missing franchise, season and roster are explicit, never substituted from another team', async () => {
  const noFranchise=await loadPilotMyTeam(fakeDb({activeFranchises:0}),self,'pilot@example.com',sbl);
  assert.equal(noFranchise.body.rosterStatus,'no_active_franchise');
  const noSeason=await loadPilotMyTeam(fakeDb({season:false}),self,'pilot@example.com',sbl);
  assert.equal(noSeason.body.rosterStatus,'no_active_season');
  const noTeam=await loadPilotMyTeam(fakeDb({data:{settings:{rosters:{Other:[{name:'Mew'}]}}}}),self,'pilot@example.com',sbl);
  assert.equal(noTeam.body.rosterStatus,'not_found_for_franchise');
  assert.deepEqual(noTeam.body.roster,[]);
});

test('invalid season JSON or malformed roster fails closed', async () => {
  for (const data of ['{', {settings:{rosters:{'Nefarious Necrozmas':{name:'Mew'}}}}]) {
    const result=await json(await handlePilotMyTeam(req(),{
      ...pilot,AUTH_DB:fakeDb({data})
    },{},async()=>session));
    assert.equal(result.status,503);
    assert.equal(result.body.error,'Season roster projection unavailable');
  }
});

test('non-pilot, signed-out, invalid league and non-GET fail before D1 queries', async () => {
  const db=fakeDb();
  const env={...pilot,AUTH_DB:db};
  assert.equal((await json(await handlePilotMyTeam(req(),env,{},async()=>null))).status,401);
  assert.equal((await json(await handlePilotMyTeam(req(sbl,'POST'),env,{},async()=>session))).status,405);
  assert.equal((await json(await handlePilotMyTeam(req('invalid'),env,{},async()=>session))).status,400);
  assert.equal((await json(await handlePilotMyTeam(req(),{...env,AUTH_PILOT_ENABLED:'false'},{},async()=>session))).status,404);
  assert.equal((await json(await handlePilotMyTeam(req(),env,{},async()=>({user:{id:self,email:'other@example.com'},session:{id:'abc'}})))).status,403);
  assert.equal(db.calls.length,0);
  const good=await handlePilotMyTeam(req(),env,{},async()=>session);
  assert.equal(good.status,200);
  assert.match(good.headers.get('cache-control'),/no-store/);
  assert.equal(good.headers.get('vary'),'Cookie');
});

test('staging-only URL preview switch is fail-closed', async () => {
  const base='https://battle-tower-staging.example.workers.dev/league.html?league='+sbl;
  assert.equal(shouldShowMyTeamPreview(new URL(base+'&lamina_d1_preview=1'),pilot),true);
  assert.equal(shouldShowMyTeamPreview(new URL(base),pilot),false);
  assert.equal(shouldShowMyTeamPreview(new URL(base+'&lamina_d1_preview=0'),pilot),false);
  assert.equal(shouldShowMyTeamPreview(new URL(base+'&lamina_d1_preview=1'),{...pilot,AUTH_PILOT_ENABLED:'false'}),false);
  assert.equal(shouldShowMyTeamPreview(new URL(base+'&lamina_d1_preview=1'),{...pilot,AUTH_BASE_URL:'http://battle-tower-staging.example.workers.dev'}),false);
  assert.equal(shouldShowMyTeamPreview(new URL('https://live.example.com/league.html?lamina_d1_preview=1'),{...pilot,AUTH_BASE_URL:'https://live.example.com'}),false);
  assert.equal(shouldShowMyTeamPreview(new URL('https://battle-tower-staging.attacker.workers.dev/league.html?lamina_d1_preview=1'),pilot),false);
  const viewed=[];
  const env={ASSETS:{fetch:async r=>{
    viewed.push(new URL(r.url).pathname);
    return new Response('<p>preview</p>',{headers:{'content-type':'text/html'}});
  }}};
  const res=await serveMyTeamPreview(new Request(base),env);
  assert.deepEqual(viewed,['/lamina-my-team-preview.html']);
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');
});

test('Wrangler preview route change preserves existing assets and is idempotent',()=>{
  const config='{"assets":{"run_worker_first": ["/api", "/api/*"]}, "d1_databases":[{"binding":"AUTH_DB"}]}';
  const once=addPreviewAssetRoute(config);
  assert.equal(once.changed,true);
  assert.match(once.source,/"\/league\.html"/);
  assert.match(once.source,/"binding":"AUTH_DB"/);
  assert.equal(addPreviewAssetRoute(once.source).changed,false);
  assert.throws(()=>addPreviewAssetRoute('{}'),/Cannot find/);
});

test('normal My Team assets and Supabase remain intact, preview uses textContent only',()=>{
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  const main=read('../public/league.html');
  const preview=read('../public/lamina-my-team-preview.html');
  const client=read('../public/js/pages/lamina-my-team-preview.js');
  const index=read('../worker/index.mjs');
  assert.match(main,/js\/pages\/league\.js/);
  assert.match(main,/sbl-supabase\.js/);
  assert.doesNotMatch(preview,/supabase-js@|sbl-supabase|js\/pages\/league\.js/);
  assert.match(client,/\.textContent/);
  assert.doesNotMatch(client,/innerHTML|outerHTML|eval\(/);
  assert.match(index,/release: 'CP4.200'/);
  assert.match(index,/backendCutoverComplete: false/);
  assert.match(index,/return env\.ASSETS\.fetch\(request\)/);
  assert.match(index,/\/api\/pilot\/my-team/);
  assert.match(index,/lamina_d1_preview/);
});
