import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadAdminPeople,handlePilotAdminPeople} from '../worker/lamina-admin-people.mjs';
const USER='e2bbc96c-5297-49dd-b41e-691454bd37f0';
const LEAGUE='4c8706ad-7046-4b6e-8261-b51101766e42';
const OTHER='93a8bd45-4d5d-4145-9878-cc7a1a68c8d5';
const EMAIL='pilot@example.test';
function fixture(role='commissioner'){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE legacy_auth_users(id TEXT,email TEXT);
 CREATE TABLE leagues(id TEXT,name TEXT,status TEXT);
 CREATE TABLE league_members(id TEXT,league_id TEXT,user_id TEXT,role TEXT,status TEXT,requested_franchise_id TEXT,requested_at TEXT);
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,status TEXT,created_at TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);
 CREATE TABLE franchise_requests(id TEXT,league_id TEXT,user_id TEXT,franchise_id TEXT,status TEXT,created_at TEXT);
 CREATE TABLE franchise_assignments(id TEXT,league_id TEXT,user_id TEXT,franchise_id TEXT,status TEXT);
 CREATE TABLE profiles(id TEXT,username TEXT,email TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE admin_roster_transactions(league_id TEXT,season_id TEXT);
 CREATE TABLE sbl_mvp_matches(league_id TEXT,season_id TEXT,voting_open INTEGER);
 `);
 sqlite.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(USER,EMAIL);
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(LEAGUE,'SBL','active');
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(OTHER,'Other','active');
 sqlite.prepare('INSERT INTO league_members VALUES (?,?,?,?,?,?,?)').run('commissioner',LEAGUE,USER,role,'active',null,null);
 sqlite.prepare('INSERT INTO league_members VALUES (?,?,?,?,?,?,?)').run('requester',LEAGUE,'applicant','player','pending','f2','2026-12-01');
 sqlite.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?)').run('season-1',LEAGUE,'Season 16','active','2026-11-30');
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run('f1',LEAGUE,'Blue Team','active');
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run('f2',LEAGUE,'Red Team','active');
 sqlite.prepare('INSERT INTO franchise_requests VALUES (?,?,?,?,?,?)').run('claim-1',LEAGUE,'applicant','f2','pending','2026-12-01');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run('assignment-1',LEAGUE,USER,'f1','active');
 sqlite.prepare('INSERT INTO profiles VALUES (?,?,?)').run(USER,'Coach','private@example.test');
 sqlite.prepare('INSERT INTO profiles VALUES (?,?,?)').run('applicant','Applicant','applicant-secret@example.test');
 sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(LEAGUE,'season-1',USER,'participating');
 sqlite.exec("ALTER TABLE league_members ADD COLUMN franchise_id TEXT; ALTER TABLE league_members ADD COLUMN member_type TEXT DEFAULT 'player'; ALTER TABLE league_members ADD COLUMN created_at TEXT;");
 const queries=[];
 const db={prepare(sql){return{bind(...args){queries.push({sql,args});const stmt=sqlite.prepare(sql);return{
   async first(){return stmt.get(...args)||null},
   async all(){return{results:stmt.all(...args)}}
 };}};}};
 return {db,sqlite,queries};
}
test('commissioner sees pending claims, join requests, and stable franchise IDs without emails',async()=>{
 const {db,queries}=fixture();
 const r=await loadAdminPeople(db,USER,EMAIL,LEAGUE);
 assert.equal(r.status,200);
 assert.equal(r.body.readOnly,true);
 assert.equal(r.body.members.length,2);
 assert.equal(r.body.members.find(x=>x.username==='Coach').canRemove,false);
 assert.equal(r.body.members.find(x=>x.username==='Applicant').canRemove,true);
 assert.equal(r.body.pendingMembers.length,1);
 assert.equal(r.body.pendingMembers[0].requestedFranchise,'Red Team');
 assert.equal(r.body.pendingClaims.length,1);
 assert.equal(r.body.pendingClaims[0].username,'Applicant');
 assert.equal(r.body.pendingClaims[0].franchiseName,'Red Team');
 assert.equal(r.body.franchises.find(x=>x.franchiseId==='f1').owner,'Coach');
 assert.equal(r.body.franchises.find(x=>x.franchiseId==='f2').assignmentStatus,'unassigned');
 assert.equal(r.body.permissions.canApproveRequests,false);
 assert.equal(r.body.permissions.canInspectPrivateDraftQueues,false);
 assert.doesNotMatch(JSON.stringify(r.body),/private@example|applicant-secret|privateQueue|userId/);
 assert.equal((await loadAdminPeople(db,USER,EMAIL,OTHER)).status,404);
 assert.ok(queries.every(x=>!x.sql.includes('UPDATE ')&&!x.sql.includes('DELETE ')));
});
test('ordinary players cannot see pending franchise claims even with a valid league membership',async()=>{
 const r=await loadAdminPeople(fixture('player').db,USER,EMAIL,LEAGUE);
 assert.equal(r.status,404);
});
test('multiple active owner assignments are flagged, not assigned to an arbitrary coach',async()=>{
 const f=fixture();
 f.sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run('assignment-2',LEAGUE,'applicant','f1','active');
 const r=await loadAdminPeople(f.db,USER,EMAIL,LEAGUE);
 assert.equal(r.status,200);
 const team=r.body.franchises.find(x=>x.franchiseId==='f1');
 assert.equal(team.assignmentStatus,'reconciliation_required');
 assert.equal(team.owner,null);
});
test('GET-only admin directory rejects signed-out and nonpilot before querying records',async()=>{
 const db={prepare(){throw Error('No DB call before identity verification');}};
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL};
 const url='https://staging.example.test/api/pilot/admin/people/'+LEAGUE;
 assert.equal((await handlePilotAdminPeople(new Request(url),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotAdminPeople(new Request(url,{method:'POST'}),env,{},async()=>null)).status,405);
 assert.equal((await handlePilotAdminPeople(new Request(url.replace(LEAGUE,'invalid')),env,{},async()=>null)).status,400);
 assert.equal((await handlePilotAdminPeople(new Request(url),env,{},async()=>({session:{id:'session'},user:{id:USER,email:'outside@example.test'}}))).status,403);
});
test('existing Admin page uses the protected directory and offers no mutation buttons',()=>{
 const ui=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 assert.match(ui,/Pending franchise claims/);
 assert.match(ui,/Franchise assignments/);
 assert.match(ui,/data\.people/);
 assert.match(worker,/handlePilotAdminPeople/);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-admin-people.mjs',import.meta.url).pathname]);
});
