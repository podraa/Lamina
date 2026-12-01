import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectPublishedFixtures,loadPilotFixtures,handlePilotFixtures} from '../worker/lamina-fixtures.mjs';

const self='e2bbc96c-5297-49dd-b41e-691454bd37f0';
const sbl='4c8706ad-7046-4b6e-8261-b51101766e42';
const pilot='pilot@example.com';
const fixtureData={settings:{fixture:{rounds:[
  {week:'1',matches:[{home:'Nefarious Necrozmas',away:'Rivals',unpublishedInternalNotes:'HIDDEN'}],secret:'HIDDEN'},
  {week:2,matches:[{home:'Rivals',away:'Third Franchise',privateQueue:['HIDDEN']}]}
]},draft:{queues:['HIDDEN']},rosters:{SomeTeam:['HIDDEN']}},privateFlag:'HIDDEN'};
const envBase={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:pilot};
const session={user:{id:self,email:pilot},session:{id:'session-valid'}};
const req=(id=sbl,method='GET')=>new Request('https://battle-tower-staging.example.workers.dev/api/pilot/fixtures/'+id,{method});

function fakeDb({ identity=true, membership=true, owned=1, season=true, data=fixtureData }={}) {
  const calls=[];
  return {calls,prepare(sql){return {bind(...args){calls.push({sql,args});return {
    async first(){
      if(sql.includes('FROM legacy_auth_users'))return identity?{id:self}:null;
      if(sql.includes('FROM league_members'))return membership?{leagueId:sbl,leagueName:'SBL',role:'player',membershipStatus:'active',memberType:'player'}:null;
      if(sql.includes('FROM league_seasons AS s'))return season?{seasonId:'season-16',seasonName:'Season 16',seasonStatus:'active',seasonData:typeof data==='string'?data:JSON.stringify(data)}:null;
      throw new Error('Unexpected first query');
    },
    async all(){
      if(sql.includes('FROM franchise_assignments'))return {results:Array.from({length:owned},()=>({franchiseId:'f1',franchiseName:'Nefarious Necrozmas'}))};
      if(sql.includes('FROM league_seasons'))return {results:[]};
      throw new Error('Unexpected all query');
    }
  };}};}};
}

test('published fixture projection whitelists ONLY week, home and away, never raw settings',()=>{
  const projected=projectPublishedFixtures(fixtureData);
  assert.equal(projected.fixtureStatus,'published');
  assert.deepEqual(projected.rounds,[
    {week:'1',matches:[{home:'Nefarious Necrozmas',away:'Rivals'}]},
    {week:'2',matches:[{home:'Rivals',away:'Third Franchise'}]}
  ]);
  assert.equal(projected.matchCount,2);
  assert.doesNotMatch(JSON.stringify(projected),/HIDDEN|rosters|queues|secret|draft/);
});

test('missing published rounds and missing season are explicit, no arbitrary raw data fallback',async()=>{
  const empty=projectPublishedFixtures({settings:{fixture:{draft:{rounds:[{week:1,matches:[]}]}}}});
  assert.equal(empty.fixtureStatus,'not_published');
  const result=await loadPilotFixtures(fakeDb({season:false}),self,pilot,sbl);
  assert.equal(result.status,200);
  assert.equal(result.body.fixtureStatus,'no_active_season');
  assert.deepEqual(result.body.rounds,[]);
});

test('reads active league and season only after checked identity and active membership',async()=>{
  const db=fakeDb();
  const result=await loadPilotFixtures(db,self,pilot,sbl);
  assert.equal(result.status,200);
  assert.equal(result.body.league.leagueId,sbl);
  assert.equal(result.body.readOnly,true);
  assert.equal(db.calls.length,5);
  assert.deepEqual(db.calls.map(x=>x.args),[[self,pilot],[self,sbl],[self,sbl],[self,sbl],[sbl]]);
  assert.match(db.calls[4].sql,/s\.league_id = \? AND s\.status = 'active'/);
  for(const options of [{identity:false},{membership:false},{owned:2}]) {
    const denied=fakeDb(options);
    const r=await loadPilotFixtures(denied,self,pilot,sbl);
    assert.notEqual(r.status,200);
    assert.ok(denied.calls.length<=3);
    assert.equal(denied.calls.some(x=>x.sql.includes('s.data AS seasonData')),false);
  }
});

test('rejects malformed fixture structures instead of leaking unvalidated data',()=>{
  for (const bad of ['{', {settings:{fixture:{rounds:{a:1}}}},
    {settings:{fixture:{rounds:[{week:'1',matches:[{home:'ok',away:''}]}]}}},
    {settings:{fixture:{rounds:Array.from({length:81},()=>({week:1,matches:[]}))}}}]) {
    assert.throws(()=>projectPublishedFixtures(bad));
  }
});

test('signed-out and off-pilot requests fail before reading any data',async()=>{
  const db=fakeDb();
  const env={...envBase,AUTH_DB:db};
  const signedOut=await handlePilotFixtures(req(),env,{},async()=>null);
  assert.equal(signedOut.status,401);
  assert.equal(db.calls.length,0);
  const notPilot=await handlePilotFixtures(req(),env,{},async()=>({user:{id:self,email:'outsider@example.com'},session:{id:'valid'}}));
  assert.equal(notPilot.status,403);
  assert.equal(db.calls.length,0);
  assert.equal((await handlePilotFixtures(req(sbl,'POST'),env,{},async()=>session)).status,405);
  assert.equal((await handlePilotFixtures(req('not-a-uuid'),env,{},async()=>session)).status,400);
  assert.equal((await handlePilotFixtures(req(),{...env,AUTH_PILOT_ENABLED:'false'}, {},async()=>session)).status,404);
  assert.equal(db.calls.length,0);
});

test('unknown league cannot read season data, and valid signed-in request returns safe JSON',async()=>{
  const db=fakeDb({membership:false});
  const denied=await handlePilotFixtures(req(),{...envBase,AUTH_DB:db},{},async()=>session);
  assert.equal(denied.status,404);
  assert.equal(db.calls.some(x=>x.sql.includes('s.data AS seasonData')),false);
  const res=await handlePilotFixtures(req(),{...envBase,AUTH_DB:fakeDb()},{},async()=>session);
  const body=await res.json();
  assert.equal(res.status,200);
  assert.equal(body.fixtureStatus,'published');
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  assert.doesNotMatch(JSON.stringify(body),/HIDDEN|queues|settings/);
});

test('staging fixture page and Worker route never use Supabase or unsafe HTML insertion',()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
  const index=read('../worker/index.mjs');
  const html=read('../public/lamina-fixtures.html');
  const js=read('../public/js/pages/lamina-fixtures-preview.js');
  const myTeam=read('../public/lamina-my-team-preview.html');
  assert.match(index,/release: 'CP4.200'/);
  assert.match(index,/backendCutoverComplete: false/);
  assert.match(index,/\/api\/pilot\/fixtures/);
  assert.match(html,/lamina-fixtures-preview.js/);
  assert.match(myTeam,/Fixtures \(D1 preview\)/);
  assert.match(js,/\.textContent/);
  assert.doesNotMatch(html+js,/supabase\.js|sbl-supabase|innerHTML|outerHTML|eval\(/);
});
