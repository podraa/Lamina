import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {planParticipationRepair,loadParticipationRepair,applyParticipationRepair,handleParticipationRepair} from '../worker/lamina-participation-repair.mjs';
const A='11111111-1111-4111-8111-111111111111',U='u',E='pilot@example.test';
const snap={settings:{rosters:{Alpha:['Mew'],Beta:['Gengar']},fixture:{rounds:[{week:'Week 1',matches:[{home:'Alpha',away:'Beta'}]}]}}};
const row=(id,name,status=null)=>({userId:id,franchiseId:id,franchiseName:name,participation:status,recordedUser:status===null?null:id});
const directory=[row(U,'Alpha'),row('v','Beta'),row('w','Gamma')];
test('only agreed roster and fixture franchises are restored, no inferred sit-outs',()=>{
 const plan=planParticipationRepair(snap,directory);
 assert.equal(plan.status,'ready');assert.deepEqual(plan.candidates.map(x=>x.franchiseName),['Alpha','Beta']);assert.deepEqual(plan.outsideFixture,['Gamma']);
 assert.equal(planParticipationRepair(snap,[row(U,'Alpha','sitting_out'),...directory.slice(1)]).status,'blocked');
 assert.equal(planParticipationRepair(snap,directory.slice(0,1)).status,'blocked');
 assert.equal(planParticipationRepair(snap,[...directory,row(U,'Other')]).status,'blocked');
 assert.equal(planParticipationRepair(snap,[row(U,'Alpha','participating'),row('v','Beta','participating'),directory[2]]).status,'complete');
});
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec("CREATE TABLE legacy_auth_users(id TEXT,email TEXT);CREATE TABLE leagues(id TEXT,name TEXT,status TEXT);CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,season_key TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT,updated_by TEXT,PRIMARY KEY(league_id,season_id,user_id));CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT);");
 d.prepare('INSERT INTO leagues VALUES (?,?,?)').run(A,'League','active');
 for(const r of directory){
   d.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(r.userId,E);
   d.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(A,r.userId,r.userId===U?'commissioner':'player','active','player');
   d.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(r.franchiseId,A,r.franchiseName,'active');
   d.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(A,r.franchiseId,r.userId,'active','2026-01-01');
 }
 d.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run('s',A,'Season','s','active',JSON.stringify(snap),'2026-01-01','2026-01-01');
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}},run(){return d.prepare(q).run(...a)}}}}},async batch(commands){d.exec('BEGIN');try{const r=commands.map(x=>x.run());d.exec('COMMIT');return r;}catch(e){d.exec('ROLLBACK');throw e;}}};
 return {d,db};
}
test('repair preview and apply use live scoped evidence, audit, and never alter other franchises',async()=>{
 const {d,db}=fixture();
 assert.equal((await loadParticipationRepair(db,'v',E,A)).status,404);
 const p=(await loadParticipationRepair(db,U,E,A)).body;
 assert.equal(p.status,'ready');assert.equal(p.candidates.length,2);
 assert.ok(!('userId' in p));
 const payload={seasonId:'s',revision:p.revision,confirm:true};
 assert.equal((await applyParticipationRepair(db,U,E,A,{...payload,confirm:false})).status,400);
 assert.equal((await applyParticipationRepair(db,U,E,A,payload)).status,200);
 assert.deepEqual(d.prepare('SELECT user_id FROM league_season_memberships ORDER BY user_id').all().map(x=>x.user_id),['u','v']);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,1);
 assert.equal((await applyParticipationRepair(db,U,E,A,payload)).status,409);
 assert.equal((await loadParticipationRepair(db,U,E,A)).body.status,'complete');
 assert.equal(d.prepare('SELECT data FROM league_seasons').get().data,JSON.stringify(snap));
});
test('stale preview and failed audit cannot modify the season',async()=>{
 const {d,db}=fixture();
 const p=(await loadParticipationRepair(db,U,E,A)).body;
 const payload={seasonId:'s',revision:p.revision,confirm:true};
 d.prepare("UPDATE league_seasons SET data=?").run(JSON.stringify({...snap,other:true}));
 assert.equal((await applyParticipationRepair(db,U,E,A,payload)).status,409);
 const next=(await loadParticipationRepair(db,U,E,A)).body;
 d.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON admin_logs BEGIN SELECT RAISE(ABORT,'audit failed'); END;");
 await assert.rejects(applyParticipationRepair(db,U,E,A,{...payload,revision:next.revision}));
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_season_memberships').get().n,0);
});
test('repair is restricted to the single-account staging origin',async()=>{
 const req=new Request('https://example.test/api/pilot/admin/participation-repair/'+A);
 assert.equal((await handleParticipationRepair(req,{AUTH_PILOT_ENABLED:'true',AUTH_BASE_URL:'https://example.test'},null,async()=>null)).status,404);
});
