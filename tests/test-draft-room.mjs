import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readDraftRoom,mutateDraftRoom} from '../worker/lamina-draft-room.mjs';
import {mutateSetup,loadSetup} from '../worker/lamina-league-setup.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',S='33333333-3333-4333-8333-333333333333',T='44444444-4444-4444-8444-444444444444',U='owner',V='coach',W='spectator',M='admin';
const francs=[{id:'alpha',name:'Alpha'},{id:'beta',name:'Beta'}],franchiseKey=JSON.stringify(francs.map(f=>[f.id,f.name]));
const pool=[{name:'Mew',points:4},{name:'Slowbro',points:3},{name:'Corviknight',points:2},{name:'Eevee',points:1},{name:'Pikachu',points:7},{name:'Ditto',points:0}];
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec(`CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT,join_code TEXT);
 CREATE TABLE league_members(id TEXT,league_id TEXT,user_id TEXT,role TEXT,status TEXT,franchise_id TEXT,member_type TEXT,requested_franchise_id TEXT,updated_at TEXT);
 CREATE TABLE franchise_assignments(id TEXT,league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT,claim_state TEXT,conference TEXT,updated_at TEXT);
 CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,name TEXT,status TEXT,data TEXT,updated_at TEXT,season_key TEXT,created_at TEXT);
 CREATE TABLE league_trade_rules(league_id TEXT,season_id TEXT,salary_cap REAL,min_roster_size INTEGER,max_roster_size INTEGER,team_trade_limit INTEGER,free_agency_trade_limit INTEGER,team_salary_caps TEXT DEFAULT '{}',updated_by TEXT,updated_at TEXT,PRIMARY KEY(league_id,season_id));
 CREATE TABLE pokemon_catalog_meta(singleton INTEGER,active_version TEXT);
 CREATE TABLE pokemon_catalog(pokemon_id TEXT,name TEXT,source_version TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT,updated_by TEXT);
 CREATE TABLE sbl_season_frozen_snapshots(league_id TEXT,season_id TEXT);
 CREATE TABLE franchise_requests(league_id TEXT,franchise_id TEXT,status TEXT);
 CREATE TABLE draft_queues(league_id TEXT,season_id TEXT,user_id TEXT,pool_ids TEXT,updated_at TEXT,PRIMARY KEY(season_id,user_id));
 CREATE TABLE draft_picks(id INTEGER PRIMARY KEY,league_id TEXT,season_id TEXT,pick_number INTEGER,team TEXT,pool_id TEXT,mon_name TEXT,points INTEGER,made_by TEXT,reverted_at TEXT);
 CREATE UNIQUE INDEX draft_picks_active_number ON draft_picks(season_id,pick_number) WHERE reverted_at IS NULL;
 CREATE UNIQUE INDEX draft_picks_active_pool ON draft_picks(season_id,pool_id) WHERE reverted_at IS NULL;
 CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT DEFAULT '{}',league_id TEXT);`);
 d.exec("INSERT INTO pokemon_catalog_meta VALUES (1,'v1')");
 for(const m of pool)d.prepare('INSERT INTO pokemon_catalog VALUES (?,?,?)').run(m.name.toLowerCase(),m.name,'v1');
 for(const [l,season] of [[A,S],[B,T]]){
  d.prepare('INSERT INTO leagues(id,name,status) VALUES (?,?,?)').run(l,'Test','active');
  for(const [i,f] of francs.entries()){const uid=l===A?(i===0?U:V):'other'+i;d.prepare('INSERT INTO franchises(id,league_id,name,status,claim_state) VALUES (?,?,?,?,?)').run(f.id,l,f.name,'active','claimed');d.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(f.id,l,f.id,uid,'active');d.prepare('INSERT INTO league_members(id,league_id,user_id,role,status,franchise_id) VALUES (?,?,?,?,?,?)').run(f.id,l,uid,i===0?'owner':'player','active',f.id);}
  d.prepare('INSERT INTO league_seasons(id,league_id,name,status,data,updated_at) VALUES (?,?,?,?,?,?)').run(season,l,'Season','draft',JSON.stringify({setupRevision:'start',setupFixture:{franchiseKey,format:'league',cycles:1,rounds:[{week:'1',matches:[{home:'Alpha',away:'Beta'}]}]},setupBoard:{mons:pool,rosters:{Alpha:[],Beta:[]},franchiseKey,catalogueVersion:'v1',issues:['minimum']},other:'preserve'}),'');
  d.prepare('INSERT INTO league_trade_rules(league_id,season_id,salary_cap,min_roster_size,max_roster_size,team_trade_limit,free_agency_trade_limit,team_salary_caps) VALUES (?,?,?,?,?,?,?,?)').run(l,season,6,1,2,0,0,'{}');
 }
 for(const [user,role] of [[W,'player'],[M,'admin']])d.prepare('INSERT INTO league_members(id,league_id,user_id,role,status,franchise_id) VALUES (?,?,?,?,?,?)').run(user,A,user,role,'active',null);
 d.prepare('INSERT INTO league_members(id,league_id,user_id,role,status,franchise_id) VALUES (?,?,?,?,?,?)').run('pending',A,'pending','player','pending',null);
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}},async run(){if(/^\s*SELECT\b/i.test(q))return{results:d.prepare(q).all(...a),meta:{changes:0}};d.prepare(q).run(...a);return{results:[],meta:{changes:0}};}}}}}};
 db.batch=async statements=>{d.exec('BEGIN');try{const out=[];for(const st of statements)out.push(await st.run());d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 const read=async(user=U,league=A)=>readDraftRoom(db,league,user);
 const state=async()=>{const r=await read();assert.equal(r.status,200);return r.body;};
 const post=async(action,extra={},user=U,rev=undefined,league=A,season=S)=>{const revision=rev??(await state()).revision;return mutateDraftRoom(db,league,user,{action,seasonId:season,revision,...extra});};
 const accepted=async(action,extra={},user=U)=>{const r=await post(action,extra,user);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.body.saved,true);return r.body;};
 const config=async(format='snake')=>accepted('configure',{order:['alpha','beta'],format,rounds:2});
 const start=async(format='snake')=>{await config(format);await accepted('start',{confirm:true});};
 const snapshot=()=>JSON.parse(d.prepare('SELECT data FROM league_seasons WHERE id=?').get(S).data);
 return {db,d,read,state,post,accepted,config,start,snapshot};
}
test('full owner-controlled snake draft: order, pick, skip, undo, finish, exact final handover',async()=>{
 const f=fixture();assert.equal((await f.state()).status,'unconfigured');await f.start();assert.equal((await f.state()).current,'alpha');
 await f.accepted('pick',{team:'alpha',mon:'mew'});
 assert.equal((await f.state()).current,'beta');await f.accepted('pick',{team:'beta',mon:'slowbro'});
 assert.equal((await f.state()).current,'beta');await f.accepted('skip',{team:'beta'});
 assert.equal((await f.state()).current,'alpha');await f.accepted('undo');assert.equal((await f.state()).current,'beta');
 await f.accepted('finish-team',{team:'beta'});assert.equal((await f.state()).current,'alpha');
 await f.accepted('pick',{team:'alpha',mon:'corviknight'});assert.equal((await f.state()).current,null);assert.equal((await f.state()).canComplete,true);
 assert.equal(f.d.prepare('SELECT COUNT(*) n FROM draft_picks').get().n,0);
 await f.accepted('complete',{confirm:true});const saved=f.snapshot();assert.equal(saved.other,'preserve');assert.deepEqual(saved.setupBoard.rosters,{Alpha:[{name:'Mew',points:4},{name:'Corviknight',points:2}],Beta:[{name:'Slowbro',points:3}]});
 assert.equal(saved.setupDraftRoom.status,'completed');assert.equal(saved.setupBoard.issues.length,0);
 assert.deepEqual(f.d.prepare('SELECT pick_number,team,mon_name,points FROM draft_picks ORDER BY pick_number').all().map(x=>({...x})),[{pick_number:1,team:'Alpha',mon_name:'Mew',points:4},{pick_number:2,team:'Beta',mon_name:'Slowbro',points:3},{pick_number:4,team:'Alpha',mon_name:'Corviknight',points:2}]);
 const complete=await f.state();assert.equal(complete.picks.length,3);assert.equal(complete.teams[0].roster.length,2);
 assert.equal((await f.post('complete',{confirm:true})).status,409);assert.equal(f.d.prepare('SELECT COUNT(*) n FROM draft_picks').get().n,3);
 const setup=await loadSetup(f.db,A,U);assert.equal(setup.body.readiness.activationAvailable,true);
 assert.equal((await mutateSetup(f.db,A,U,{action:'save-board',seasonId:S,revision:saved.setupRevision,board:'Mew\t4'})).status,409);
 const activated=await mutateSetup(f.db,A,U,{action:'activate',seasonId:S,revision:saved.setupRevision,startDate:'2027-01-01',confirm:true});assert.equal(activated.status,200,JSON.stringify(activated));
 assert.deepEqual(f.snapshot().settings.rosters,saved.setupBoard.rosters);assert.equal(f.d.prepare('SELECT COUNT(*) n FROM draft_picks').get().n,3);assert.equal(f.d.prepare('SELECT COUNT(*) n FROM league_season_memberships').get().n,2);
 assert.equal((await f.state()).available,false);
});
test('stale turns, nonowner control, duplicate, incorrect team, budget and minimum constraints',async()=>{
 const f=fixture();assert.equal((await f.post('configure',{order:['alpha','alpha'],format:'snake',rounds:2})).status,400);await f.start('linear');
 assert.equal((await mutateSetup(f.db,A,U,{action:'activate',seasonId:S,revision:(await f.state()).revision,startDate:'2027-01-01',confirm:true})).status,409);
 const rev=(await f.state()).revision;
 assert.equal((await f.post('pick',{team:'alpha',mon:'mew'},V)).status,403);assert.equal((await f.post('pick',{team:'alpha',mon:'mew'},M)).status,403);
 assert.equal((await f.post('pick',{team:'beta',mon:'mew'})).status,409);assert.equal((await f.post('pick',{team:'alpha',mon:'pikachu'})).status,409);
 assert.equal((await f.post('finish-team',{team:'alpha'})).status,409);assert.equal((await f.post('complete',{confirm:true})).status,409);
 await f.accepted('pick',{team:'alpha',mon:'mew'});
 assert.equal((await f.post('pick',{team:'beta',mon:'slowbro'},U,rev)).status,409);
 assert.equal((await f.post('pick',{team:'beta',mon:'mew'})).status,409);await f.accepted('pick',{team:'beta',mon:'slowbro'});assert.equal((await f.state()).current,'alpha');
 assert.equal((await f.post('pick',{team:'alpha',mon:'pikachu'})).status,409);
});
test('personal queues are session-only, scoped, persistent and never used to auto-pick',async()=>{
 const f=fixture();
 await f.accepted('queue',{ids:['mew','ditto'],previous:[]},V);
 assert.deepEqual((await f.read(V)).body.queue,['mew','ditto']);assert.deepEqual((await f.read()).body.queue,[]);assert.deepEqual((await f.read(M)).body.queue,[]);assert.deepEqual((await f.read(W)).body.queue,[]);
 assert.equal((await f.read(V,B)).status,404);assert.equal((await f.read('pending')).status,404);
 assert.equal((await f.post('queue',{ids:['mew'],previous:[]},V)).status,409);
 assert.equal((await f.post('queue',{ids:['mew'],previous:[],userId:V},W)).status,403);
 await f.accepted('queue',{ids:['slowbro'],previous:[],userId:V},U);assert.deepEqual((await f.read(V)).body.queue,['mew','ditto']);
 await f.start();await f.accepted('pick',{team:'alpha',mon:'mew'});assert.equal((await f.read(V)).body.current,'beta');assert.deepEqual((await f.read(V)).body.queue,['mew','ditto']);
 assert.equal((await f.read(V)).body.picks.length,1);
 const unchanged=await readDraftRoom(f.db,A,V,(await f.state()).revision);assert.equal(unchanged.body.unchanged,true);assert.deepEqual(unchanged.body.queue,['mew','ditto']);assert.equal('pool' in unchanged.body,false);
});
test('finalization rollback, membership and catalogue changes fail closed',async()=>{
 const f=fixture();await f.start();await f.accepted('pick',{team:'alpha',mon:'mew'});await f.accepted('pick',{team:'beta',mon:'slowbro'});
 f.d.exec("CREATE TRIGGER blocked_pick BEFORE INSERT ON draft_picks BEGIN SELECT RAISE(ABORT,'failure');END");
 assert.equal((await f.post('complete',{confirm:true})).status,409);assert.equal(f.snapshot().setupDraftRoom.status,'live');assert.equal(f.d.prepare('SELECT COUNT(*) n FROM draft_picks').get().n,0);
 f.d.exec("DROP TRIGGER blocked_pick; UPDATE league_members SET status='removed' WHERE user_id='coach'");
 assert.equal((await f.post('complete',{confirm:true})).status,409);assert.equal((await f.read(V)).status,404);
 f.d.exec("UPDATE pokemon_catalog_meta SET active_version='v2'");assert.equal((await f.state()).available,false);
});
test('no draft returns scoped empty state and invalid assignments block start',async()=>{
 const f=fixture();await f.config();f.d.exec("UPDATE franchise_assignments SET status='removed' WHERE user_id='coach'");
 assert.equal((await f.post('start',{confirm:true})).status,409);
 await f.accepted('cancel-configuration');f.d.prepare("UPDATE league_seasons SET status='active' WHERE id=?").run(S);
 const r=await f.read();assert.equal(r.status,200);assert.equal(r.body.available,false);
});
test('setup rules, fixture and board writes verify stored revisions even with zero D1 change counts',async()=>{
 const f=fixture();
 const saved=await mutateSetup(f.db,A,U,{action:'save-draft',seasonId:S,revision:'start',name:'Season one',salaryCap:6,minRosterSize:1,maxRosterSize:2,teamTradeLimit:0,freeAgencyTradeLimit:0});
 assert.equal(saved.status,200,JSON.stringify(saved));
 const fixtures=await mutateSetup(f.db,A,U,{action:'generate-fixtures',seasonId:S,revision:saved.body.revision,cycles:1,format:'league'});assert.equal(fixtures.status,200,JSON.stringify(fixtures));
 const board=await mutateSetup(f.db,A,U,{action:'save-board',seasonId:S,revision:fixtures.body.revision,board:'Mew\t4\nSlowbro\t3\nCorviknight\t2'});assert.equal(board.status,200,JSON.stringify(board));
 assert.equal(f.snapshot().setupBoard.mons.length,3);
});

test('legacy draft pool IDs and private queues survive canonical form alias changes',async()=>{
 const f=fixture(),s=f.snapshot();
 s.setupBoard.mons.push({name:'Squawkabilly-B',points:1},{name:'Flabébé',points:1});
 f.d.prepare('UPDATE league_seasons SET data=? WHERE id=?').run(JSON.stringify(s),S);
 await f.accepted('queue',{ids:['squawkabillyb','flabb'],previous:[]},V);
 await f.start();
 await f.accepted('pick',{team:'alpha',mon:'squawkabillyb'});
 await f.accepted('pick',{team:'beta',mon:'flabb'});
 assert.deepEqual((await f.read(V)).body.queue,['squawkabillyb','flabb']);
 assert.deepEqual((await f.state()).picks.map(x=>x.poolId),['squawkabillyb','flabb']);
 const stored=f.snapshot();assert.equal(stored.setupDraftRoom.events[0].mon,'squawkabillyb');
 // A second row spelling the very same exact form would create duplicate
 // inventory. Reject instead of giving the commissioner a second pick.
 stored.setupBoard.mons.push({name:'Squawkabilly-Blue',points:1});
 f.d.prepare('UPDATE league_seasons SET data=? WHERE id=?').run(JSON.stringify(stored),S);
 assert.equal((await f.state()).available,false);
});
