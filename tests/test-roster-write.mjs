import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {planRosterTransaction,applyRosterTransaction,handleRosterWrite,rosterWritesEnabled} from '../worker/lamina-roster-write.mjs';
const snapshot={settings:{rosters:{Alpha:[{name:'Mew',points:10,custom:'keep'}],Beta:[{name:'Gengar',points:8}]},freeAgency:{mons:[{name:'Mew',points:10},{name:'Gengar',points:8},{name:'Pikachu',points:5}]},privateDraft:{secret:true}}};
const directory=['Alpha','Beta'].map((franchiseName,i)=>({franchiseName,franchiseId:String(i),participation:'participating'}));
const rules={salaryCap:20,teamSalaryCaps:{},minRosterSize:1,maxRosterSize:3};
const trade={kind:'manual_trade',reason:'Confirmed outside Lamina',operations:[{franchise:'Alpha',remove:['Mew'],add:['Gengar']},{franchise:'Beta',remove:['Gengar'],add:['Mew']}]};
test('manual trade preserves Pokémon metadata, unrelated settings and ownership',()=>{
 const p=planRosterTransaction(snapshot,directory,rules,trade);
 assert.equal(p.data.settings.rosters.Beta[0].custom,'keep');
 assert.equal(p.data.settings.rosters.Alpha[0].name,'Gengar');
 assert.deepEqual(p.data.settings.privateDraft,snapshot.settings.privateDraft);
 assert.equal(snapshot.settings.rosters.Alpha[0].name,'Mew');
});
test('Free Agency uses published cost and rejects owned or unpriced acquisitions',()=>{
 const payload={kind:'free_agency',reason:'Acquisition',operations:[{franchise:'Alpha',remove:[],add:['Pikachu']}]};
 const p=planRosterTransaction(snapshot,directory,rules,payload);
 assert.deepEqual(p.data.settings.rosters.Alpha[1],{name:'Pikachu',points:5});
 assert.throws(()=>planRosterTransaction(snapshot,directory,rules,{...payload,operations:[{franchise:'Alpha',remove:[],add:['Gengar']}]}),/already owned/);
 assert.throws(()=>planRosterTransaction(snapshot,directory,{...rules,salaryCap:12},payload),/salary cap/);
 assert.throws(()=>planRosterTransaction(snapshot,directory,null,payload),/reconciled/);
});
test('incomplete ownership and invalid trades fail closed',()=>{
 assert.throws(()=>planRosterTransaction(snapshot,directory.slice(0,1),rules,trade),/reconciled/);
 assert.throws(()=>planRosterTransaction(snapshot,directory,rules,{...trade,operations:[trade.operations[0],{franchise:'Beta',remove:['Gengar'],add:['Pikachu']}]}),/transfer every/);
});
test('default-off roster writes never access D1',async()=>{
 const r=await handleRosterWrite(new Request('https://example.test/api/pilot/roster-editor/11111111-1111-4111-8111-111111111111',{method:'POST'}),{AUTH_PILOT_ENABLED:'true'},null,async()=>null);
 assert.equal(r.status,423);
});

test('atomic roster update and audit commit together; failed audit rolls back',async()=>{
 const d=new DatabaseSync(':memory:');
 d.exec("CREATE TABLE legacy_auth_users(id TEXT,email TEXT);CREATE TABLE leagues(id TEXT,name TEXT);CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,season_key TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);CREATE TABLE league_trade_rules(league_id TEXT,season_id TEXT,salary_cap REAL,team_salary_caps TEXT,min_roster_size INTEGER,max_roster_size INTEGER,team_trade_limit INTEGER,free_agency_trade_limit INTEGER,updated_at TEXT);CREATE TABLE admin_roster_transactions(id TEXT PRIMARY KEY,league_id TEXT,season_id TEXT,actor_id TEXT,league_name TEXT,season_name TEXT,reason TEXT,transaction_type TEXT,operations TEXT,metadata TEXT);");
 const league='l',user='u',email='one@example.test';
 d.prepare('INSERT INTO leagues VALUES (?,?)').run(league,'League');
 for(const [id,name,role] of [[user,'Alpha','commissioner'],['v','Beta','player']]){
   d.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(id,email);
   d.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(league,id,role,'active','player');
   d.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(id,league,name,'active');
   d.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(league,id,id,'active','2026-01-01');
   d.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(league,'s',id,'participating');
 }
 d.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run('s',league,'Season','s','active',JSON.stringify(snapshot),'2026-01-01','2026-01-01');
 d.prepare('INSERT INTO league_trade_rules VALUES (?,?,?,?,?,?,?,?,?)').run(league,'s',20,'{}',1,3,8,8,'2026-01-01');
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}},run(){return d.prepare(q).run(...a)}}}}},async batch(commands){d.exec('BEGIN');try{const r=commands.map(x=>x.run());d.exec('COMMIT');return r;}catch(e){d.exec('ROLLBACK');throw e;}}};
 assert.equal((await applyRosterTransaction(db,'v',email,league,{...trade,seasonId:'s'})).status,404);
 assert.equal((await applyRosterTransaction(db,user,email,league,{...trade,seasonId:'old'})).status,409);
 assert.equal((await applyRosterTransaction(db,user,email,league,{...trade,seasonId:'s'})).status,200);
 assert.equal(d.prepare('SELECT transaction_type FROM admin_roster_transactions').get().transaction_type,'manual_trade');
 const saved=d.prepare('SELECT data FROM league_seasons').get().data;
 assert.equal(JSON.parse(saved).settings.rosters.Beta[0].name,'Mew');
 d.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON admin_roster_transactions BEGIN SELECT RAISE(ABORT,'audit failed'); END;");
 await assert.rejects(applyRosterTransaction(db,user,email,league,{seasonId:'s',kind:'free_agency',reason:'Acquire',operations:[{franchise:'Alpha',remove:[],add:['Pikachu']}]}));
 assert.equal(d.prepare('SELECT data FROM league_seasons').get().data,saved);
});

test('roster activation is independent and rejects incomplete ownership',()=>{assert.equal(rosterWritesEnabled({}),false);assert.equal(rosterWritesEnabled({LAMINA_ROSTER_WRITE_ENABLED:'true'}),true);assert.equal(rosterWritesEnabled({LAMINA_ROSTER_WRITE_ENABLED:'false',LAMINA_WRITE_PILOT_ENABLED:'true'}),false);assert.throws(()=>planRosterTransaction(snapshot,[...directory,{franchiseId:'c',franchiseName:'Gamma',participation:'participating'}],rules,trade),/reconciled/);});
