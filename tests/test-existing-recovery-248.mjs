import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {prepareExistingRecovery} from '../worker/lamina-existing-recovery.mjs';
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);CREATE TABLE profiles(id TEXT PRIMARY KEY,email TEXT,username TEXT,status TEXT);CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT);CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT);");
 d.exec(readFileSync(new URL('../d1/002_auth_pilot_schema.sql',import.meta.url),'utf8'));
 d.exec(readFileSync(new URL('../d1/004_account_access.sql',import.meta.url),'utf8'));
 d.exec("INSERT INTO legacy_auth_users VALUES ('u','member@example.test');INSERT INTO profiles VALUES ('u','member@example.test','Coach','approved');INSERT INTO leagues VALUES ('l','active');INSERT INTO league_members VALUES ('u','l','active');");
 const db={prepare(q){return{bind(...a){return {async all(){return {results:d.prepare(q).all(...a)}},run(){return d.prepare(q).run(...a)}}}}},async batch(cmds){d.exec('BEGIN');try{const r=cmds.map(c=>c.run());d.exec('COMMIT');return r}catch(e){d.exec('ROLLBACK');throw e;}}};
 return {d,env:{AUTH_DB:db,LAMINA_MULTI_ACCOUNT_ENABLED:'true'}};
}
const email='member@example.test';
test('approved imported member can self-provision without changing membership or password',async()=>{
 const {d,env}=fixture();
 assert.equal(await prepareExistingRecovery(env,email),true);
 assert.equal(d.prepare('SELECT id,emailVerified FROM "user"').get().id,'u');
 assert.equal(d.prepare('SELECT emailVerified FROM "user"').get().emailVerified,0);
 assert.equal(d.prepare('SELECT password FROM "account"').get().password,null);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_members').get().n,1);
 d.exec("UPDATE \"account\" SET password='existing-hash'");
 assert.equal(await prepareExistingRecovery(env,email),true);
 assert.equal(d.prepare('SELECT password FROM "account"').get().password,'existing-hash');
});
test('revoked, duplicate, blocked, inactive and conflicting identities fail closed',async()=>{
 for(const sql of [
  "INSERT INTO lamina_account_access(user_id,status) VALUES ('u','revoked')",
  "INSERT INTO legacy_auth_users VALUES ('other','member@example.test')",
  "UPDATE profiles SET status='rejected'",
  "UPDATE profiles SET email='different@example.test'",
  "UPDATE league_members SET status='removed'",
  "UPDATE leagues SET status='inactive'",
  "INSERT INTO \"user\"(id,name,email,createdAt,updatedAt) VALUES ('other','Other','member@example.test','now','now')"
 ]){
  const {d,env}=fixture();d.exec(sql);assert.equal(await prepareExistingRecovery(env,email),false,sql);
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM lamina_account_access WHERE status='active'").get().n,0);
 }
});
test('imported pending profile with active membership recovers without changing the profile or league',async()=>{
 const {d,env}=fixture();d.exec("UPDATE profiles SET status='pending'");
 assert.equal(await prepareExistingRecovery(env,email),true);
 assert.equal(d.prepare("SELECT status FROM profiles WHERE id='u'").get().status,'pending');
 assert.equal(d.prepare("SELECT status FROM league_members WHERE user_id='u'").get().status,'active');
 assert.equal(d.prepare("SELECT status FROM lamina_account_access WHERE user_id='u'").get().status,'active');
 assert.equal(d.prepare('SELECT password FROM "account"').get().password,null);
});
test('pending profile without an active league does not gain access',async()=>{
 const {d,env}=fixture();d.exec("UPDATE profiles SET status='pending'; UPDATE league_members SET status='pending'");
 assert.equal(await prepareExistingRecovery(env,email),false);
});
test('disabled self-service and one-account mode do not provision',async()=>{
 const {env}=fixture();
 assert.equal(await prepareExistingRecovery({...env,LAMINA_EXISTING_MEMBER_RECOVERY_ENABLED:'false'},email),false);
 assert.equal(await prepareExistingRecovery({...env,LAMINA_MULTI_ACCOUNT_ENABLED:'false'},email),false);
});
