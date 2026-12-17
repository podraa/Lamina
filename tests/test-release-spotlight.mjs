import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {spotlightState,changeSpotlight,acknowledgeSpotlight,handleReleaseSpotlight,achievementReleasePublished} from '../worker/lamina-release-spotlight.mjs';
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY); INSERT INTO legacy_auth_users VALUES('a'),('b'); CREATE TABLE battle_achievement_evaluations(awards TEXT); CREATE TABLE historical_battle_achievement_evaluations(awards TEXT); INSERT INTO battle_achievement_evaluations VALUES('[{}]');");
 sqlite.exec(readFileSync(new URL('../d1/010_release_spotlight.sql',import.meta.url),'utf8'));
 const db={prepare:q=>({bind:(...args)=>({first:async()=>sqlite.prepare(q).get(...args),run:async()=>({meta:{changes:Number(sqlite.prepare(q).run(...args).changes)}})})})};
 return {db,sqlite};
}
test('site-wide launch is off by default, acknowledges once per account, and relaunch resets everyone',async()=>{
 const {db,sqlite}=fixture();
 try{
  assert.equal((await spotlightState(db,'a')).pending,false);
  assert.equal(await achievementReleasePublished(db),false);
  assert.equal((await changeSpotlight(db,'publish',0)).status,200);
  assert.equal(await achievementReleasePublished(db),true);
  assert.equal((await spotlightState(db,'a')).pending,true);
  assert.equal((await spotlightState(db,'b')).pending,true);
  assert.equal((await acknowledgeSpotlight(db,'a',1)).status,200);
  assert.equal((await acknowledgeSpotlight(db,'a',1)).status,200);
  assert.equal((await spotlightState(db,'a')).pending,false);
  assert.equal((await spotlightState(db,'b')).pending,true);
  assert.equal((await spotlightState(db,'a',{admin:true})).acknowledged,1);
  assert.equal((await spotlightState(db,'b')).acknowledged,undefined);
  assert.equal((await changeSpotlight(db,'publish',0)).status,409);
  assert.equal((await changeSpotlight(db,'publish',1)).status,200);
  assert.equal((await spotlightState(db,'a')).pending,true);
  assert.equal((await acknowledgeSpotlight(db,'b',1)).status,409);
  assert.equal((await changeSpotlight(db,'stop',2)).status,200);
  assert.equal(await achievementReleasePublished(db),true);
  assert.equal((await spotlightState(db,'b')).pending,false);
 }finally{sqlite.close();}
});
test('cannot activate before the achievement storage migration',async()=>{
 const {db,sqlite}=fixture();try{sqlite.exec('DROP TABLE battle_achievement_evaluations');assert.equal((await changeSpotlight(db,'publish',0)).status,503);assert.equal((await spotlightState(db,'a')).active,false);}finally{sqlite.close();}
});
test('unauthenticated and cross-origin writes rejected',async()=>{
 const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{}};
 const url='https://laminaapp.org/api/pilot/release-spotlight';
 assert.equal((await handleReleaseSpotlight(new Request(url),env,null,async()=>null)).status,401);
 const req=new Request(url,{method:'POST',headers:{origin:'https://example.com','content-type':'application/json'},body:'{}'});
 assert.equal((await handleReleaseSpotlight(req,env,null,async()=>null)).status,403);
});
test('workspace waits for spotlight before first view and links to achievements',()=>{
 const ui=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 assert.match(ui,/await applyReleaseSpotlight\(\);\s*renderShell\(\);refreshView\(\)/);
 assert.match(ui,/s\.view='my-team';s\.subview='achievements'/);
 assert.match(ui,/d\.addEventListener\('cancel',e=>\{e\.preventDefault\(\)/);
 assert.match(ui,/if\(!canSiteAdmin\(\)\)return;\s*const p=card\('Release spotlight'/);
});

test('archive diagnostics never enable public launch or contribute to live award counts',async()=>{const {db,sqlite}=fixture();try{sqlite.exec("DELETE FROM battle_achievement_evaluations; INSERT INTO historical_battle_achievement_evaluations VALUES('[{},{}]')");const r=(await spotlightState(db,'a',{admin:true})).launchReadiness;assert.equal(r.canLaunch,false);assert.equal(r.evaluated,0);assert.equal(r.awards,0);assert.equal(r.historicalEvaluated,1);assert.equal(r.historicalAwards,2);assert.equal((await changeSpotlight(db,'publish',0)).status,409);assert.equal(await achievementReleasePublished(db),false);sqlite.exec("INSERT INTO battle_achievement_evaluations VALUES('[{}]')");assert.equal((await changeSpotlight(db,'publish',0)).status,200);assert.equal((await spotlightState(db,'a',{admin:true})).launchReadiness.awards,1);}finally{sqlite.close();}});
test('a missing optional archive test table cannot prevent live-earned launch',async()=>{const {db,sqlite}=fixture();try{sqlite.exec('DROP TABLE historical_battle_achievement_evaluations');const r=(await spotlightState(db,'a',{admin:true})).launchReadiness;assert.equal(r.storageReady,true);assert.equal(r.historicalStorageReady,false);assert.equal(r.canLaunch,true);assert.equal((await changeSpotlight(db,'publish',0)).status,200);}finally{sqlite.close();}});

test('launch preview uses curated collection examples without publishing or revealing secret rules',()=>{const ui=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');assert.match(ui,/LaminaAchievementGallery\.spotlightContent\(data\.spotlight,\{preview\}\)/);assert.match(ui,/if\(preview\)\{finish\(false\);return;\}/);});
