import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {MVP_SETUP_SQL,handleMvpSetup} from '../worker/lamina-mvp-setup.mjs';
const origin='https://battle-tower-staging.poorvanshshukla9.workers.dev',user={id:'site-admin',email:'pilot@example.test'};
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE legacy_auth_users(id TEXT,email TEXT);CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT);CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT PRIMARY KEY);CREATE TABLE sbl_mvp_matches(league_id TEXT,season_id TEXT,week TEXT,home_team TEXT,away_team TEXT,voting_open INTEGER,updated_by TEXT,PRIMARY KEY(league_id,season_id,week,home_team,away_team));CREATE TABLE sbl_mvp_ballots(league_id TEXT,season_id TEXT,week TEXT,home_team TEXT,away_team TEXT,voter_id TEXT,voter_role TEXT,first_pick TEXT);");
 sql.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(user.id,user.email);sql.prepare('INSERT INTO site_admins VALUES (?,?,?)').run(user.id,'admin','active');
 const db={prepare(s){return{sql:s,bind(...args){return{first:async()=>sql.prepare(s).get(...args),all:async()=>({results:sql.prepare(s).all(...args)})}}}},async batch(stmts){sql.exec('BEGIN');try{for(const s of stmts)sql.exec(s.sql);sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}return [];}};
 return {sql,db,env:{AUTH_DB:db,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:user.email,LAMINA_MVP_SETUP_ENABLED:'true',LAMINA_MVP_WRITE_ENABLED:'true'}};
}
const session=async()=>({session:{id:'s'},user});
const req=(method='GET',base=origin,from=origin,confirm='install-mvp-schema')=>new Request(base+'/api/pilot/admin/mvp-setup',{method,...(method==='POST'?{headers:{origin:from,'content-type':'application/json','x-lamina-confirm':confirm},body:'{}'}:{})});
test('setup is exactly the reviewed SQL, applies idempotently, leaves votes intact',async()=>{
 const expected=['003_mvp_audit.sql','005_mvp_publication.sql'].flatMap(p=>readFileSync(new URL('../d1/'+p,import.meta.url),'utf8').split('\n').filter(l=>!l.trim().startsWith('--')).join('\n').trim().match(/CREATE TRIGGER[\s\S]*?\bEND;|CREATE (?:TABLE|INDEX)[\s\S]*?;/gi));
 assert.deepEqual(MVP_SETUP_SQL,expected);
 const {sql,env}=fixture();sql.exec("INSERT INTO sbl_mvp_ballots VALUES ('l','s','1','A','B','u','coach','Pikachu')");
 const get=await handleMvpSetup(req(),env,{},session);assert.equal((await get.json()).ready,false);
 for(let i=0;i<2;i++){const r=await handleMvpSetup(req('POST'),env,{},session);assert.equal(r.status,200);assert.equal((await r.json()).ready,true);}
 assert.equal(sql.prepare('SELECT first_pick FROM sbl_mvp_ballots').get().first_pick,'Pikachu');
});
test('setup denies non-admins, missing confirmation, foreign origin and non-staging host',async()=>{
 const {sql,env}=fixture();
 assert.equal((await handleMvpSetup(req('POST','https://example.test'),env,{},session)).status,404);
 assert.equal((await handleMvpSetup(req('POST',origin,'https://evil.test'),env,{},session)).status,403);
 assert.equal((await handleMvpSetup(req('POST',origin,origin,''),env,{},session)).status,400);
 assert.equal((await handleMvpSetup(req('POST'),env,{},async()=>null)).status,401);
 sql.exec("UPDATE site_admins SET status='inactive'");
 assert.equal((await handleMvpSetup(req('POST'),env,{},session)).status,403);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='lamina_mvp_publications'").get().n,0);
});
