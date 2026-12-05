import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {inspectRecovery,handleRecoveryInspection} from '../worker/lamina-recovery-inspection.mjs';
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);CREATE TABLE profiles(id TEXT PRIMARY KEY,email TEXT,username TEXT,status TEXT);CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT);CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT);");
 d.exec(readFileSync(new URL('../d1/002_auth_pilot_schema.sql',import.meta.url),'utf8'));
 d.exec(readFileSync(new URL('../d1/004_account_access.sql',import.meta.url),'utf8'));
 d.exec("INSERT INTO legacy_auth_users VALUES ('u','member@example.test');INSERT INTO profiles VALUES ('u','member@example.test','Coach','approved');INSERT INTO leagues VALUES ('l','active');INSERT INTO league_members VALUES ('u','l','active');");
 const db={prepare(q){return{bind(...a){return {async all(){return {results:d.prepare(q).all(...a)}}}}}}};
 return {d,env:{AUTH_DB:db,AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true'}};
}
test('diagnostic distinguishes missing provisioning, inactive membership and revocation without returning identity',async()=>{
 const {d,env}=fixture();const email='member@example.test';
 d.exec("UPDATE profiles SET status='pending'");
 let r=await inspectRecovery(env,email);assert.equal(r.reason,'ELIGIBLE_FOR_SELF_SERVICE');assert.equal(r.grantStatus,'missing');assert.equal(r.profileStatus,'pending');assert.equal(r.eligibleForProvision,true);assert.ok(!JSON.stringify(r).includes(email));
 d.exec("UPDATE league_members SET status='removed'");assert.equal((await inspectRecovery(env,email)).reason,'NO_ACTIVE_LEAGUE_MEMBERSHIP');
 d.exec("INSERT INTO lamina_account_access(user_id,status) VALUES ('u','revoked')");assert.equal((await inspectRecovery(env,email)).reason,'ACCESS_REVOKED');
 assert.equal((await inspectRecovery(env,'unknown@example.test')).reason,'NO_IMPORTED_IDENTITY');
});
test('inspection rejects public or cross-origin access before reading records',async()=>{
 const {env}=fixture(),url='https://laminaapp.org/api/pilot/admin/recovery-inspection';
 const req=(origin)=>new Request(url,{method:'POST',headers:{origin},body:'{}'});
 assert.equal((await handleRecoveryInspection(req('https://other.test'),env,{},async()=>null)).status,403);
 assert.equal((await handleRecoveryInspection(req('https://laminaapp.org'),env,{},async()=>null)).status,401);
});
