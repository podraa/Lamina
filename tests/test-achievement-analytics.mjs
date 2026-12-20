import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readAchievementAnalytics,handleAchievementAnalytics} from '../worker/lamina-achievement-analytics.mjs';
const league='10000000-0000-0000-0000-000000000001',other='10000000-0000-0000-0000-000000000002';
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE "user"(id TEXT PRIMARY KEY,name TEXT,email TEXT);
 CREATE TABLE profiles(id TEXT PRIMARY KEY,username TEXT);
 CREATE TABLE legacy_auth_users(id TEXT,email TEXT);
 CREATE TABLE "account"("userId" TEXT,"providerId" TEXT,"accountId" TEXT);
 CREATE TABLE lamina_account_access(user_id TEXT,status TEXT);
 CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT);
 CREATE TABLE leagues(id TEXT PRIMARY KEY);
 CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,data TEXT);
 CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE battle_achievement_evaluations(league_id TEXT,replay_id TEXT,season_id TEXT,source_id TEXT,source_data TEXT,fixture_week TEXT,fixture_home TEXT,fixture_away TEXT,awards TEXT);
 CREATE TABLE historical_battle_achievement_evaluations(league_id TEXT,awards TEXT);
 CREATE TABLE lamina_discovery_claims(user_id TEXT,discovery_id TEXT,claimed_at INTEGER);`);
 const run=(q,...args)=>sqlite.prepare(q).run(...args);
 for(const id of ['a','b','c','revoked','removed']){
  run('INSERT INTO "user" VALUES (?,?,?)',id,id.toUpperCase(),id+'@example.test');
  run('INSERT INTO profiles VALUES (?,?)',id,id.toUpperCase());
  run('INSERT INTO legacy_auth_users VALUES (?,?)',id,id+'@example.test');
  run('INSERT INTO "account" VALUES (?,?,?)',id,'credential',id);
  run('INSERT INTO lamina_account_access VALUES (?,?)',id,id==='revoked'?'revoked':'active');
  run('INSERT INTO league_members VALUES (?,?,?)',id,id==='c'?other:league,id==='removed'?'removed':'active');
 }
 run('INSERT INTO league_members VALUES (?,?,?)','a',other,'active');
 run('INSERT INTO site_admins VALUES (?,?,?)','a','super_admin','active');
 const snap=JSON.stringify({settings:{fixture:{rounds:[{week:1,matches:[{home:'A',away:'B'}]}]}}});
 for(const [id,season] of [[league,'s1'],[other,'s2']]){run('INSERT INTO leagues VALUES (?)',id);run('INSERT INTO league_seasons VALUES (?,?,?)',season,id,snap);}
 const award=(id,achievementId='G04')=>({coachId:'account:'+id,achievementId});
 function replay(l,s,id,awards,stale=false){
  run('INSERT INTO league_replays VALUES (?,?,?,?)',l,s,id,stale?'changed':'original');
  run('INSERT INTO battle_achievement_evaluations VALUES (?,?,?,?,?,?,?,?,?)',l,id,s,id,'original','1','A','B',JSON.stringify(awards));
 }
 replay(league,'s1','r1',[award('a'),award('a'),award('revoked'),award('removed')]);
 replay(other,'s2','r2',[award('a'),award('c','G05')]);
 replay(league,'s1','r3',[award('b')],true);
 run('INSERT INTO historical_battle_achievement_evaluations VALUES (?,?)',league,JSON.stringify([award('b','G06')]));
 for(const id of ['layer','lost-page','anomaly','visitor'])run('INSERT INTO lamina_discovery_claims VALUES (?,?,?)','a',id,1800000000000);
 run('INSERT INTO lamina_discovery_claims VALUES (?,?,?)','c','layer',1800000000000);
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sqlite.prepare(q).all(...args)}),first:async()=>sqlite.prepare(q).get(...args)})}),batch:async stmts=>Promise.all(stmts.map(s=>s.all()))};
 const env={AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true',AUTH_DB:db};
 return {sqlite,db,env,run};
}
test('platform and league rates count unique eligible accounts, include zero unlocks, omit stale and private archive results',async()=>{
 const {sqlite,db,env,run}=fixture();try{
  let x=await readAchievementAnalytics(db,env);
  const a=id=>x.achievements.find(d=>d.id===id);
  assert.equal(x.eligibleUsers,3);assert.equal(x.usersWithUnlocks,2);assert.equal(x.uniqueUnlocks,8);
  assert.equal(a('G04').unlockedUsers,1);assert.ok(Math.abs(a('G04').unlockRate-100/3)<1e-9);
  assert.equal(a('G06').unlockRate,0);assert.equal(a('X01').unlockedUsers,2);assert.equal(a('X05').unlockedUsers,1);
  assert.deepEqual(x.members.find(m=>m.name==='B').achievementIds,[]);
  x=await readAchievementAnalytics(db,env,league);
  assert.equal(x.eligibleUsers,2);assert.equal(x.usersWithUnlocks,1);assert.equal(a('G04').unlockRate,50);assert.equal(a('G05').unlockRate,0);assert.equal(a('X01').unlockRate,50);
  run('UPDATE league_seasons SET data=?',JSON.stringify({settings:{fixture:{rounds:[]}}}));
  x=await readAchievementAnalytics(db,env,league);assert.equal(a('G04').unlockedUsers,0);assert.equal(a('X05').unlockedUsers,1);
  x=await readAchievementAnalytics(db,env,'no-members');assert.equal(x.eligibleUsers,0);assert.equal(a('X05').unlockRate,null);
 }finally{sqlite.close();}
});
test('read-only site administrator endpoint rejects non-admins and unauthorized sessions',async()=>{
 const {sqlite,env}=fixture();try{
  const req=new Request('https://example.test/api/pilot/admin/achievement-analytics');
  const session=id=>async()=>({session:{id:'s'},user:{id,email:id+'@example.test'}});
  assert.equal((await handleAchievementAnalytics(req,env,null,async()=>null)).status,401);
  assert.equal((await handleAchievementAnalytics(req,env,null,session('b'))).status,403);
  assert.equal((await handleAchievementAnalytics(req,env,null,session('revoked'))).status,403);
  const ok=await handleAchievementAnalytics(req,env,null,session('a'));assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'private, no-store');assert.equal((await ok.json()).eligibleUsers,3);
  assert.equal((await handleAchievementAnalytics(new Request(req.url,{method:'POST'}),env,null,session('a'))).status,405);
  sqlite.exec('DROP TABLE lamina_discovery_claims');
  assert.equal((await handleAchievementAnalytics(req,env,null,session('a'))).status,503);
 }finally{sqlite.close();}
});
test('pilot-only mode counts only the permitted sign-in account',async()=>{
 const {sqlite,db,env}=fixture();try{
  const x=await readAchievementAnalytics(db,{...env,LAMINA_MULTI_ACCOUNT_ENABLED:'false',AUTH_PILOT_EMAIL:'B@example.test'});
  assert.equal(x.eligibleUsers,1);assert.equal(x.usersWithUnlocks,0);
 }finally{sqlite.close();}
});
