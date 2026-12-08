import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {projectPickem,PICKEM_SCHEMA,ROUND_LOCK_SCHEMA,ROUND_LOCK_TRIGGERS,ROUND_LOCK_BACKFILL,MANUAL_LOCK_SCHEMA,MANUAL_LOCK_TRIGGER,MANUAL_LOCK_SQL,RESULT_LOCK_SCHEMA,RESULT_LOCK_TRIGGERS,RESULT_LOCK_BACKFILL,MANUAL_UNLOCK_SQL,MANUAL_UNLOCK_TRIGGER,PERSONAL_LOCK_SCHEMA,PERSONAL_LOCK_SQL,PERSONAL_UNLOCK_SQL,PERSONAL_PICK_GUARD} from '../worker/lamina-pickem.mjs';

function dbFixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE leagues(id TEXT PRIMARY KEY); CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,status TEXT,data TEXT); CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY); CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT,role TEXT); CREATE TABLE site_admins(user_id TEXT,status TEXT,role TEXT); CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT); CREATE TABLE franchise_assignments(league_id TEXT,user_id TEXT,franchise_id TEXT,status TEXT); CREATE TABLE franchises(id TEXT,league_id TEXT,status TEXT);
 CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_data TEXT,created_at TEXT); CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_data TEXT,created_at TEXT);
 INSERT INTO leagues VALUES('league'),('other'); INSERT INTO league_seasons VALUES('season','league','active','snapshot'),('other-season','other','active','snapshot'); INSERT INTO legacy_auth_users VALUES('admin'),('coach'); INSERT INTO league_members VALUES('league','admin','active','commissioner'),('league','coach','active','member'),('other','coach','active','commissioner');`);
 db.exec([PICKEM_SCHEMA,ROUND_LOCK_SCHEMA,...ROUND_LOCK_TRIGGERS,MANUAL_LOCK_SCHEMA,MANUAL_LOCK_TRIGGER,RESULT_LOCK_SCHEMA,...RESULT_LOCK_TRIGGERS,MANUAL_UNLOCK_TRIGGER,PERSONAL_LOCK_SCHEMA].join(';')+';');
 return db;
}
const future=Date.now()+86400000;
const lock=(db,week=1)=>Number(db.prepare(MANUAL_LOCK_SQL).run(week,'admin','league','season','snapshot',future,week,'admin').changes);
const unlock=(db,week=1,actor='admin',deadline=future,snapshot='snapshot')=>Number(db.prepare(MANUAL_UNLOCK_SQL).run('league','season',week,deadline,snapshot,actor).changes);
const count=(db,table,week=1)=>db.prepare('SELECT count(*) n FROM '+table+' WHERE league_id=? AND season_id=? AND week=?').get('league','season',week).n;
function result(db,week,table='league_replays'){db.prepare('INSERT INTO '+table+' VALUES(?,?,?,?)').run('league','season',JSON.stringify({week,winner:'p1',players:{p1:'p1',p2:'p2'},uploadtime:Math.floor(Date.now()/1000)+3600}),new Date().toISOString());}
test('manual unlock is scoped, preserves submitted predictions, and permits relocking',()=>{
 const db=dbFixture();try{
 db.prepare('INSERT INTO lamina_pickem VALUES(?,?,?,?,?,?,?,?,?)').run('league','season','coach',1,'A','B','A',future,Date.now()-1000);
 assert.equal(lock(db),1);assert.equal(count(db,'lamina_pickem_round_locks'),1);
 assert.equal(unlock(db,1,'coach'),0);assert.equal(unlock(db,1,'admin',Date.now()-10000),0);assert.equal(unlock(db,1,'admin',future,'stale'),0);
 assert.equal(unlock(db),1);assert.equal(count(db,'lamina_pickem_manual_locks'),0);assert.equal(count(db,'lamina_pickem_round_locks'),0);assert.equal(count(db,'lamina_pickem'),1);assert.equal(db.prepare('SELECT winner FROM lamina_pickem').get().winner,'A');
 assert.equal(unlock(db),0);assert.equal(lock(db),1);
 }finally{db.close();}
});
test('replay-derived lock survives manual lock, subsequent replay deletion, and attempted reopen',()=>{
 for(const table of ['league_replays','replays']){
 const db=dbFixture();try{assert.equal(lock(db),1);result(db,1,table);assert.equal(count(db,'lamina_pickem_result_locks'),1);db.exec('DELETE FROM '+table);assert.equal(unlock(db),0);assert.equal(count(db,'lamina_pickem_round_locks'),1);assert.equal(count(db,'lamina_pickem_manual_locks'),1);
 result(db,2,table);assert.equal(lock(db,2),0);assert.equal(unlock(db,2),0);
 }finally{db.close();}
 }
});
test('existing manual lock and existing replay are reconciled on schema backfill',()=>{
 const db=dbFixture();try{assert.equal(lock(db),1);db.exec(RESULT_LOCK_TRIGGERS.map((_,i)=>'DROP TRIGGER lamina_pickem_result_lock_'+['league_replays_0','league_replays_1','replays_0','replays_1'][i]).join(';'));result(db,1);assert.equal(count(db,'lamina_pickem_result_locks'),0);for(const sql of [...ROUND_LOCK_BACKFILL,...RESULT_LOCK_BACKFILL])db.prepare(sql).run('league','season');assert.equal(count(db,'lamina_pickem_result_locks'),1);assert.equal(unlock(db),0);}finally{db.close();}
});
test('projection exposes reopen only for a verified, unexpired manual-only round',()=>{
 const start='2026-12-07',now=Date.parse(start+'T12:00:00Z'),snapshot={settings:{seasonStartDate:start}},fixture={rounds:[{week:1,matches:[{home:'A',away:'B'}]}]},ladder={status:'verified_fixture_based',matchResults:[]},coaches=[{userId:'coach',franchise:'A'}],locks=[{week:1,locksAt:now-100,reason:'manual'}],rows=[{userId:'coach',week:1,home:'A',away:'B',winner:'A',locksAt:now+86400000,updatedAt:now-1000}];
 const project=(at=now,l=ladder,locksArg=locks)=>projectPickem(snapshot,fixture,l,rows,coaches,'coach',at,locksArg).matches[0];
 const m=project();assert.equal(m.open,false);assert.equal(m.canUnlock,true);assert.equal(m.pick,'A');assert.equal(m.naturalDeadline,now+86400000);
 const reopened=project(now,ladder,[]);assert.equal(reopened.open,true);assert.equal(reopened.pick,'A');assert.equal(reopened.canUnlock,false);
 assert.equal(project(now+8*86400000).canUnlock,false);assert.equal(project(now,{...ladder,status:'unverified'}).canUnlock,false);assert.equal(project(now,ladder,[{...locks[0],reason:'first-result'}]).canUnlock,false);assert.equal(project(now,{...ladder,matchResults:[{week:1,home:'A',away:'B',winner:'A'}]}).canUnlock,false);
});

test('personal locks isolate accounts, survive manual round reopening, and respect the round cutoff',()=>{const db=dbFixture();try{
 db.exec("INSERT INTO league_season_memberships VALUES('league','season','coach','participating'); INSERT INTO franchise_assignments VALUES('league','coach','A','active'); INSERT INTO franchises VALUES('A','league','active');");
 for(const u of ['coach','admin'])db.prepare('INSERT INTO lamina_pickem VALUES(?,?,?,?,?,?,?,?,?)').run('league','season',u,1,'A','B','A',future,Date.now()-1000);
 const mine=()=>Number(db.prepare(PERSONAL_LOCK_SQL).run('coach',1,'league','season','snapshot',future,1,'coach','coach',1).changes);
 const reopen=u=>Number(db.prepare(PERSONAL_UNLOCK_SQL).run('league','season',u,1,future,'snapshot').changes);
 assert.equal(mine(),1);assert.equal(mine(),0);assert.equal(count(db,'lamina_pickem_round_locks'),0);
 const allowed=db.prepare("SELECT 1 AS allowed FROM league_seasons s WHERE s.id='season' "+PERSONAL_PICK_GUARD);
 assert.equal(allowed.get('coach',1),undefined);assert.equal(allowed.get('admin',1).allowed,1);assert.equal(reopen('admin'),0);
 assert.equal(lock(db),1);assert.equal(reopen('coach'),0);assert.equal(unlock(db),1);assert.equal(allowed.get('coach',1),undefined);
 assert.equal(reopen('coach'),1);assert.equal(allowed.get('coach',1).allowed,1);assert.equal(mine(),1);result(db,1);assert.equal(reopen('coach'),0);assert.equal(count(db,'lamina_pickem'),2);
 }finally{db.close();}});
test('personal projection is independent of shared round state',()=>{const snapshot={settings:{seasonStartDate:'2026-12-07'}},fixture={rounds:[{week:1,matches:[{home:'A',away:'B'}]}]},ladder={status:'verified_fixture_based',matchResults:[]},coaches=[{userId:'coach',franchise:'A'},{userId:'admin',franchise:'B'}],now=Date.parse('2026-12-08');
 const p=(u,l)=>projectPickem(snapshot,fixture,ladder,[],coaches,u,now,[],{personalLocks:l}).matches[0];
 assert.equal(p('coach',[{week:1}]).open,false);assert.equal(p('coach',[{week:1}]).roundOpen,true);assert.equal(p('admin',[]).open,true);});
