import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {decideClaim,handlePilotClaimDecision} from '../worker/lamina-claims-write.mjs';
const ADMIN='e2bbc96c-5297-49dd-b41e-691454bd37f0';
const USER='b01bc965-5a97-49dd-b41e-691454bd37f0';
const LEAGUE='4c8706ad-7046-4b6e-8261-b51101766e42';
const OTHER='93a8bd45-4d5d-4145-9878-cc7a1a68c8d5';
const CLAIM='0e7be5c9-2c29-40a0-baf2-182e2731cfe6';
const EMAIL='pilot@example.test';
const req=(body,method='POST')=>new Request('https://staging.example.test/api/pilot/admin/claim-decision/'+LEAGUE,{
 method,headers:{'content-type':'application/json'},body:method==='POST'?JSON.stringify(body):undefined
});
function fixture({existingOwner=false}={}){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);
 CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE league_members(id TEXT PRIMARY KEY,league_id TEXT,user_id TEXT,role TEXT,status TEXT,
   franchise_id TEXT,requested_franchise_id TEXT,approved_at TEXT,updated_at TEXT);
 CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,name TEXT,status TEXT,created_at TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT,
   PRIMARY KEY(league_id,season_id,user_id));
 CREATE TABLE franchise_requests(id TEXT PRIMARY KEY,league_id TEXT,user_id TEXT,franchise_id TEXT,
   status TEXT,rejection_reason TEXT,resolved_by TEXT,resolved_at TEXT,updated_at TEXT);
 CREATE TABLE franchises(id TEXT PRIMARY KEY,league_id TEXT,name TEXT,status TEXT,claim_state TEXT,updated_at TEXT);
 CREATE TABLE franchise_assignments(id TEXT PRIMARY KEY,league_id TEXT,franchise_id TEXT,user_id TEXT,
   status TEXT,assigned_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE franchise_claim_history(id TEXT PRIMARY KEY,league_id TEXT,user_id TEXT,franchise_id TEXT,
   from_status TEXT,to_status TEXT,changed_by TEXT,request_id TEXT,event_type TEXT,reason TEXT,metadata TEXT);
 CREATE TABLE admin_roster_transactions(league_id TEXT,season_id TEXT);
 CREATE TABLE sbl_mvp_matches(league_id TEXT,season_id TEXT,voting_open INTEGER);
 `);
 sqlite.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(ADMIN,EMAIL);
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(LEAGUE,'SBL','active');
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(OTHER,'Other','active');
 sqlite.prepare('INSERT INTO league_members(id,league_id,user_id,role,status) VALUES (?,?,?,?,?)')
   .run('admin-member',LEAGUE,ADMIN,'commissioner','active');
 sqlite.prepare('INSERT INTO league_members(id,league_id,user_id,role,status,requested_franchise_id) VALUES (?,?,?,?,?,?)')
   .run('applicant',LEAGUE,USER,'player','pending','f1');
 sqlite.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?)').run('season16',LEAGUE,'Season 16','active','2026-11-30');
 sqlite.prepare('INSERT INTO franchises(id,league_id,name,status,claim_state) VALUES (?,?,?,?,?)').run('f1',LEAGUE,'Blue Team','active','available');
 sqlite.prepare('INSERT INTO franchise_requests(id,league_id,user_id,franchise_id,status) VALUES (?,?,?,?,?)').run(CLAIM,LEAGUE,USER,'f1','pending');
 if(existingOwner){
   sqlite.prepare('INSERT INTO franchise_assignments(id,league_id,franchise_id,user_id,status) VALUES (?,?,?,?,?)')
     .run('older-assignment',LEAGUE,'f1','somebody','active');
 }
 const db={
   prepare(sql){return{bind(...args){return{
     sql,args,
     async first(){return sqlite.prepare(sql).get(...args)||null;},
     async all(){return {results:sqlite.prepare(sql).all(...args)};},
     async run(){return sqlite.prepare(sql).run(...args)}
   };}};},
   async batch(commands){
     sqlite.exec('BEGIN IMMEDIATE');
     const values=[];
     try{
       for(const command of commands){
         const result=sqlite.prepare(command.sql).run(...command.args);
         values.push({meta:{changes:Number(result.changes)}});
       }
       sqlite.exec('COMMIT');
     }catch(e){sqlite.exec('ROLLBACK');throw e;}
     return values;
   }
 };
 return {db,sqlite};
}
const sampleDecision=(decision,reason='')=>({requestId:CLAIM,decision,reason});
test('approval updates claim, activates membership, assigns franchise and creates audit atomically',async()=>{
 const {db,sqlite}=fixture();
 const result=await decideClaim(db,ADMIN,LEAGUE,sampleDecision('approve'));
 assert.equal(result.status,200);
 assert.equal(result.body.committed,true);
 assert.equal(sqlite.prepare('SELECT status FROM franchise_requests WHERE id=?').get(CLAIM).status,'approved');
 assert.equal(sqlite.prepare('SELECT status FROM league_members WHERE user_id=?').get(USER).status,'active');
 assert.equal(sqlite.prepare(`SELECT COUNT(*) AS c FROM franchise_assignments WHERE status='active'`).get().c,1);
 assert.equal(sqlite.prepare(`SELECT claim_state FROM franchises WHERE id='f1'`).get().claim_state,'claimed');
 assert.equal(sqlite.prepare('SELECT status FROM league_season_memberships WHERE user_id=?').get(USER).status,'participating');
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM franchise_claim_history').get().c,1);
 const retry=await decideClaim(db,ADMIN,LEAGUE,sampleDecision('approve'));
 assert.equal(retry.status,409);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM franchise_assignments').get().c,1);
});
test('rejection records auditable decision without adding assignment',async()=>{
 const {db,sqlite}=fixture();
 const result=await decideClaim(db,ADMIN,LEAGUE,sampleDecision('reject','Already claimed'));
 assert.equal(result.status,200);
 assert.equal(sqlite.prepare('SELECT rejection_reason FROM franchise_requests WHERE id=?').get(CLAIM).rejection_reason,'Already claimed');
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM franchise_assignments').get().c,0);
 assert.equal(sqlite.prepare('SELECT to_status FROM franchise_claim_history').get().to_status,'rejected');
});
test('already-owned franchise blocks approval with no partial membership or audit mutation',async()=>{
 const {db,sqlite}=fixture({existingOwner:true});
 const result=await decideClaim(db,ADMIN,LEAGUE,sampleDecision('approve'));
 assert.equal(result.status,409);
 assert.equal(sqlite.prepare('SELECT status FROM franchise_requests WHERE id=?').get(CLAIM).status,'pending');
 assert.equal(sqlite.prepare('SELECT status FROM league_members WHERE user_id=?').get(USER).status,'pending');
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM franchise_claim_history').get().c,0);
});
test('wrong league, invalid request, oversize rejection are rejected',async()=>{
 const {db}=fixture();
 assert.equal((await decideClaim(db,ADMIN,OTHER,sampleDecision('approve'))).status,404);
 assert.equal((await decideClaim(db,ADMIN,LEAGUE,{...sampleDecision('approve'),requestId:'not-uuid'})).status,400);
 assert.equal((await decideClaim(db,ADMIN,LEAGUE,sampleDecision('reject','x'.repeat(251)))).status,400);
});
test('API refuses disabled write flag before auth and prevents signed-out writes when enabled',async()=>{
 const db={prepare(){throw Error('No database access before auth');},batch(){throw Error('No batch before auth');}};
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL};
 assert.equal((await handlePilotClaimDecision(req(sampleDecision('approve')),env,{},async()=>null)).status,423);
 const enabled={...env,LAMINA_WRITE_PILOT_ENABLED:'true'};
 assert.equal((await handlePilotClaimDecision(req(sampleDecision('approve')),enabled,{},async()=>null)).status,401);
 assert.equal((await handlePilotClaimDecision(req(sampleDecision('approve'),'GET'),enabled,{},async()=>null)).status,405);
 assert.equal((await handlePilotClaimDecision(req(sampleDecision('approve')),enabled,{},async()=>({
   session:{id:'s'},user:{id:ADMIN,email:'other@example.test'}
 }))).status,403);
});
test('no automatic write flag is baked into normal config',async()=>{
 const {readFileSync}=await import('node:fs');
 const config=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
 assert.doesNotMatch(config,/LAMINA_WRITE_PILOT_ENABLED/);
});
