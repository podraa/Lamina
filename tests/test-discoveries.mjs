import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {discoveryState,discoveryAction,changeDiscoveryEvent} from '../worker/lamina-discovery-state.mjs';
const migration=readFileSync(new URL('../d1/013_lamina_discovery_progression.sql',import.meta.url),'utf8');
const now=1800000000000,HOUR=3600000;
function fixture(install=true){
 const raw=new DatabaseSync(':memory:');
 raw.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY); INSERT INTO legacy_auth_users VALUES('a'),('b');");
 if(install)raw.exec(migration);
 const db={prepare(sql){return {bind(...args){const st=raw.prepare(sql);return {first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({meta:{changes:st.run(...args).changes}})};}};}};
 return {db,raw};
}
const inspect=(db,u,place)=>discoveryAction(db,u,{action:'inspect',place},now);
const solve=(db,u,id,answer,t=now)=>discoveryAction(db,u,{action:'solve',id,answer},t);
const state=(db,u,t=now)=>discoveryState(db,u,{now:t});
const admin=(db,action,generation,t=now)=>changeDiscoveryEvent(db,{action,generation,confirm:true},t);

test('migration is idempotent; unearned names and answers never leak in collection responses',async()=>{
 const {db,raw}=fixture();raw.exec(migration);
 const s=await state(db,'a');assert.deepEqual(s,{ready:true,collection:[],trail:null,event:null});
 assert.doesNotMatch(JSON.stringify(s),/strata|echo|Hidden Layer|Anomaly imprint/i);
});
test('two ordered inspections and a server-verified answer are required; account ownership persists independently',async()=>{
 const {db}=fixture();
 assert.equal((await inspect(db,'a','stats')).body.message,'Nothing unusual here.');
 assert.equal((await solve(db,'a','layer','strata')).status,409);
 await inspect(db,'a','home');assert.equal((await state(db,'a')).trail.stage,1);
 await inspect(db,'a','stats');assert.equal((await state(db,'a')).trail.stage,2);
 assert.equal((await solve(db,'a','layer','wrong')).status,422);
 assert.equal((await solve(db,'a','layer','  STRATA  ')).status,200);
 const own=await state(db,'a');assert.equal(own.collection.length,1);assert.equal(own.trail,null);
 assert.equal(own.collection[0].name,'The Hidden Layer');assert.equal(own.collection[0].claimedAt,now);
 assert.equal((await solve(db,'a','layer','strata',now+HOUR)).body.alreadyOwned,true);
 assert.equal((await state(db,'a',now+HOUR)).collection[0].claimedAt,now);
 assert.deepEqual((await state(db,'b')).collection,[]);
 assert.equal((await solve(db,'b','layer','strata')).status,409);
});
test('event launch requires explicit confirmation and current generation; repeat/stop/expiry preserve earned ownership',async()=>{
 const {db}=fixture();
 assert.equal((await solve(db,'a','anomaly','echo')).status,409);
 assert.equal((await changeDiscoveryEvent(db,{action:'launch',generation:0},now)).status,400);
 assert.equal((await admin(db,'launch',0)).status,200);
 assert.equal((await admin(db,'launch',0)).status,409);
 assert.equal((await admin(db,'launch',1)).status,409);
 const a=await state(db,'a');assert.equal(a.event.endsAt,now+72*HOUR);assert.doesNotMatch(JSON.stringify(a),/Anomaly imprint|echo/i);
 assert.equal((await solve(db,'a','anomaly','echo')).status,200);
 assert.equal((await state(db,'a')).event,null);
 assert.equal((await solve(db,'b','anomaly','echo',now+72*HOUR)).status,409);
 assert.equal((await admin(db,'stop',1,now+1)).status,200);
 assert.equal((await state(db,'b',now+2)).event,null);
 assert.equal((await state(db,'a',now+2)).collection[0].name,'Anomaly imprint');
 assert.equal((await admin(db,'launch',1,now+2)).status,200);
 assert.equal((await solve(db,'a','anomaly','echo',now+3)).body.alreadyOwned,true);
});
test('incorrect guesses are bounded and retry counters reset next hour',async()=>{
 const {db}=fixture();await inspect(db,'a','home');await inspect(db,'a','stats');
 for(let i=0;i<5;i++)assert.equal((await solve(db,'a','layer','wrong')).status,422);
 assert.equal((await solve(db,'a','layer','strata')).status,429);
 assert.equal((await solve(db,'a','layer','strata',now+HOUR)).status,200);
 assert.equal((await solve(db,'a','__proto__','anything')).status,400);
});
test('missing migration makes the feature unavailable, not a workspace outage',async()=>{
 const {db}=fixture(false);
 assert.equal((await state(db,'a')).ready,false);
 assert.equal((await inspect(db,'a','home')).status,503);
 assert.equal((await admin(db,'launch',0)).status,503);
});

test('API uses authenticated identity, denies anonymous and ordinary members admin actions, rejects cross-origin writes',async()=>{
 const {handleDiscoveries}=await import('../worker/lamina-discoveries.mjs');
 const {db,raw}=fixture();
 raw.exec(`ALTER TABLE legacy_auth_users ADD COLUMN email TEXT;
 UPDATE legacy_auth_users SET email=id||'@lamina.test';
 CREATE TABLE "user"(id TEXT,email TEXT);
 INSERT INTO "user" SELECT id,email FROM legacy_auth_users;
 CREATE TABLE "account"("userId" TEXT,"providerId" TEXT,"accountId" TEXT);
 INSERT INTO "account" SELECT id,'credential',id FROM legacy_auth_users;
 CREATE TABLE lamina_account_access(user_id TEXT,status TEXT);
 INSERT INTO lamina_account_access VALUES ('a','active'),('b','active');
 CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_admins VALUES ('a','super_admin','active');`);
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true'};
 const call=(id,admin=false,body=null,origin='https://lamina.test')=>{
  const path=admin?'/api/pilot/admin/discoveries':'/api/pilot/discoveries';
  const req=new Request('https://lamina.test'+path,body?{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}:{});
  return handleDiscoveries(req,env,null,async()=>id?{session:{id:'session'},user:{id,email:id+'@lamina.test'}}:null);
 };
 assert.equal((await call(null)).status,401);
 assert.equal((await call('b',true)).status,403);
 assert.equal((await call('b',true,{action:'launch',generation:0,confirm:true})).status,403);
 assert.equal((await call('a',true,{action:'launch',generation:0,confirm:true},'https://other.test')).status,403);
 assert.equal((await call('a',true,{action:'launch',generation:0,confirm:true})).status,200);
 assert.equal((await call('b',false,{action:'solve',id:'anomaly',answer:'echo',userId:'a'})).status,200);
 assert.equal((await (await call('b')).json()).collection.length,1);
 assert.equal((await (await call('a')).json()).collection.length,0);
});
