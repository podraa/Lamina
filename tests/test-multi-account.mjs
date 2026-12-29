import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {allowedLoginEmail,authorizedPilotAccount} from '../worker/lamina-account-access.mjs';
import {provisionSQL} from '../tools/provision-lamina-account.mjs';
import {handlePilotLeague} from '../worker/lamina-league.mjs';
const A='11111111-1111-4111-8111-111111111111',U='u',V='v',E='one@example.test',F='two@example.test';
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT,created_at TEXT);CREATE TABLE profiles(id TEXT,username TEXT);CREATE TABLE leagues(id TEXT,name TEXT,status TEXT NOT NULL DEFAULT 'active');CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,season_key TEXT,status TEXT,updated_at TEXT);CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);");
 d.exec(readFileSync(new URL('../d1/002_auth_pilot_schema.sql',import.meta.url),'utf8'));
 d.exec(readFileSync(new URL('../d1/004_account_access.sql',import.meta.url),'utf8'));
 for(const [id,email] of [[U,E],[V,F]])d.prepare('INSERT INTO legacy_auth_users(id,email,created_at) VALUES (?,?,?)').run(id,email,'2026-01-01');
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}}}}}}};
 return {d,db,env:{AUTH_DB:db,AUTH_PILOT_EMAIL:E,AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true'}};
}
test('multi-account grants are explicit and identity matched, default mode remains one-account',async()=>{
 const {d,env}=fixture();
 assert.equal(await allowedLoginEmail(env,E),false);
 d.exec(provisionSQL(E));d.exec(provisionSQL(F));
 assert.equal(await allowedLoginEmail(env,F),true);
 assert.equal(await authorizedPilotAccount(env,{id:V,email:F}),true);
 assert.equal(await authorizedPilotAccount(env,{id:U,email:F}),false);
 assert.equal(await authorizedPilotAccount({...env,LAMINA_MULTI_ACCOUNT_ENABLED:'false'},{id:V,email:F}),false);
 d.prepare("UPDATE lamina_account_access SET status='revoked' WHERE user_id=?").run(V);
 d.exec(provisionSQL(F));
 assert.equal(await allowedLoginEmail(env,F),false);
 assert.equal(await authorizedPilotAccount(env,{id:V,email:F}),false);
 assert.equal(await authorizedPilotAccount(env,{id:U,email:E}),true);
});
test('duplicate legacy email and missing credential fail closed; existing password preserved',async()=>{
 const {d,env}=fixture();
 d.exec(provisionSQL(E));
 d.prepare('UPDATE "account" SET password=? WHERE "userId"=?').run('existing-hash',U);
 d.exec(provisionSQL(E));
 assert.equal(d.prepare('SELECT password FROM "account" WHERE "userId"=?').get(U).password,'existing-hash');
 d.prepare('INSERT INTO legacy_auth_users(id,email) VALUES (?,?)').run('duplicate',F);
 d.exec(provisionSQL(F));assert.equal(await allowedLoginEmail(env,F),false);
 d.prepare('DELETE FROM "account" WHERE "userId"=?').run(U);
 assert.equal(await allowedLoginEmail(env,E),false);
});
test('missing migration never opens multi-account access',async()=>{
 const {d,env}=fixture();d.exec('DROP TABLE lamina_account_access');
 assert.equal(await allowedLoginEmail(env,E),false);
 assert.equal(await authorizedPilotAccount(env,{id:U,email:E}),false);
});
test('two approved accounts still cannot read a league without active membership',async()=>{
 const {d,env}=fixture();d.exec(provisionSQL(E));d.exec(provisionSQL(F));
 d.prepare('INSERT INTO leagues(id,name) VALUES (?,?)').run(A,'League A');
 d.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(A,U,'player','active','player');
 const req=new Request('https://example.test/api/pilot/leagues/'+A);
 const session=(id,email)=>async()=>({session:{id:'s'},user:{id,email}});
 assert.equal((await handlePilotLeague(req,env,{},session(U,E))).status,200);
 assert.equal((await handlePilotLeague(req,env,{},session(V,F))).status,404);
 d.prepare("UPDATE leagues SET status='archived' WHERE id=?").run(A);
 assert.equal((await handlePilotLeague(req,env,{},session(U,E))).status,404);
});
