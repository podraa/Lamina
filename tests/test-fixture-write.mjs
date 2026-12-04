import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {planFixture,publishFixture,handleFixtureWrite,fixtureWritesEnabled} from '../worker/lamina-fixture-write.mjs';
const rounds=[{week:'Week 1',matches:[{home:'Alpha',away:'Beta'}]}];
const snap={settings:{rosters:{Alpha:['Mew']},fixture:{rounds},privateDraft:{secret:true}}};
test('manual fixture plan preserves other season settings and existing match identities',()=>{
 const next=[...rounds,{week:'Week 2',matches:[{home:'Beta',away:'Alpha'}]}];
 const p=planFixture(snap,next,['Alpha','Beta']);
 assert.equal(p.matchCount,2);assert.equal(p.previousCount,1);
 assert.deepEqual(p.data.settings.rosters,snap.settings.rosters);
 assert.deepEqual(p.data.settings.privateDraft,snap.settings.privateDraft);
 assert.throws(()=>planFixture(snap,[next[1]],['Alpha','Beta']),/cannot be removed/);
 assert.throws(()=>planFixture(snap,next,['Alpha']),/participating/);
 assert.throws(()=>planFixture(snap,[{week:'Week 1',matches:[...rounds[0].matches,{home:'Alpha',away:'Gamma'}]}],['Alpha','Beta','Gamma']),/twice/);
});
test('write flag defaults off before database access',async()=>{
 const r=await handleFixtureWrite(new Request('https://example.test/api/pilot/fixture-editor/11111111-1111-4111-8111-111111111111',{method:'POST'}),{AUTH_PILOT_ENABLED:'true'},null,async()=>null);
 assert.equal(r.status,423);
});

test('fixture write and audit commit together; stale season or wrong role cannot write',async()=>{
 const d=new DatabaseSync(':memory:');
 d.exec("CREATE TABLE legacy_auth_users(id TEXT,email TEXT);CREATE TABLE leagues(id TEXT,name TEXT);CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,season_key TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT);");
 const league='l',user='u',email='one@example.test';
 d.prepare('INSERT INTO leagues VALUES (?,?)').run(league,'League');
 for(const [id,name,role] of [[user,'Alpha','commissioner'],['v','Beta','player']]){
   d.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(id,email);
   d.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(league,id,role,'active','player');
   d.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(id,league,name,'active');
   d.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(league,id,id,'active','2026-01-01');
   d.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(league,'s',id,'participating');
 }
 d.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run('s',league,'Season','s','active',JSON.stringify(snap),'2026-01-01','2026-01-01');
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}},run(){return d.prepare(q).run(...a)}}}}},async batch(commands){d.exec('BEGIN');try{const r=commands.map(x=>x.run());d.exec('COMMIT');return r;}catch(e){d.exec('ROLLBACK');throw e;}}};
 const payload={seasonId:'s',rounds:[...rounds,{week:'Week 2',matches:[{home:'Beta',away:'Alpha'}]}]};
 assert.equal((await publishFixture(db,'v',email,league,payload)).status,404);
 assert.equal((await publishFixture(db,user,email,league,{...payload,seasonId:'old'})).status,409);
 assert.equal((await publishFixture(db,user,email,league,payload)).status,200);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,1);
 assert.equal(JSON.parse(d.prepare('SELECT data FROM league_seasons').get().data).settings.fixture.rounds.length,2);
 d.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON admin_logs BEGIN SELECT RAISE(ABORT,'audit failed'); END;");
 await assert.rejects(publishFixture(db,user,email,league,{...payload,rounds:[...payload.rounds,{week:'Week 3',matches:[{home:'Alpha',away:'Beta'}]}]}));
 assert.equal(JSON.parse(d.prepare('SELECT data FROM league_seasons').get().data).settings.fixture.rounds.length,2);
});

test('fixture write gate is independent and defaults off',()=>{assert.equal(fixtureWritesEnabled({}),false);assert.equal(fixtureWritesEnabled({LAMINA_FIXTURE_WRITE_ENABLED:'true'}),true);assert.equal(fixtureWritesEnabled({LAMINA_FIXTURE_WRITE_ENABLED:'false',LAMINA_WRITE_PILOT_ENABLED:'true'}),false);});

test('explicit corrections preserve unaffected match metadata and require review',()=>{
 const old={settings:{fixture:{rounds:[{week:'Week 1',matches:[{home:'Alpha',away:'Beta',note:'retained'},{home:'Gamma',away:'Delta'}]}]}}};
 const next=[{week:'Week 1',matches:[{home:'Alpha',away:'Beta'},{home:'Gamma',away:'Epsilon'}]}];
 const p=planFixture(old,next,['Alpha','Beta','Gamma','Delta','Epsilon'],{allowCorrections:true});
 assert.deepEqual(p.removed,[{week:'Week 1',home:'Gamma',away:'Delta'}]);
 assert.equal(p.data.settings.fixture.rounds[0].matches[0].note,'retained');
});
