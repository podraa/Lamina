import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {careerDirectory,projectCareerSeason,combineCareer,loadCareer,handleCareer} from '../worker/lamina-career.mjs';
const league='10000000-0000-0000-0000-000000000001',otherLeague='10000000-0000-0000-0000-000000000002';
const snapshot=(home,away,champion=null)=>JSON.stringify({settings:{fixture:{rounds:[1,2,3,4,5].map(week=>({week,matches:[{home,away}]}))}},...(champion?{laminaArchiveSummary:{version:1,champion,matchCount:5}}:{})});
const replay=(id,week=1,extra={})=>({replayId:id,replayData:JSON.stringify({week,players:{p1:'Test Coach',p2:'Rival'},winner:'Test Coach',teamRoster:{p1:['Pikachu','Bulbasaur'],p2:['Raichu','Squirtle']},mons:{pika:{side:'p1',species:'Pikachu',sentOut:2,leads:1,kills:1,deaths:0},bulb:{side:'p1',species:'Bulbasaur',sentOut:0},raichu:{side:'p2',species:'Raichu',sentOut:1,deaths:1},squirtle:{side:'p2',species:'Squirtle',sentOut:0,deaths:0}},misc:{longestBattle:50},...extra})});
const assignments=[{userId:'u',franchiseId:'a',status:'active',participation:'participating',assignedAt:'2025-01-01'},{userId:'v',franchiseId:'b',status:'active',participation:'participating',assignedAt:'2025-01-01'}],franchises=[{id:'a',name:'Old Team'},{id:'b',name:'Rivals'}],aliases=[{userId:'u',showdownUsername:'Test Coach'},{userId:'v',showdownUsername:'Rival'}];
const directory=()=>careerDirectory({assignments,franchises,aliases,seasonStart:'2025-02-01',seasonEnd:'2025-12-01'});
const season={seasonId:'s',name:'Season 1',status:'archived',participation:'participating',snapshot:snapshot('Old Team','Rivals','Old Team'),frozenAt:'2025-12-01'};
const picks=[{team:'Old Team',name:'Bulbasaur',pickNumber:1,createdAt:'2025-02-02'}, {team:'Old Team',name:'Pikachu',pickNumber:2,createdAt:'2025-02-02'}, {team:'Rivals',name:'Squirtle',pickNumber:3,createdAt:'2025-02-02'}, {team:'Old Team',name:'Mew',pickNumber:4,createdAt:'2025-02-02',revertedAt:'2025-02-03'}];
test('career collection distinguishes recorded draft picks, sent-in forms, and opponent faints',()=>{
 const p=projectCareerSeason({season,userId:'u',directory:directory(),replayRows:Array.from({length:5},(_,i)=>replay('r'+i,i+1)),picks});
 const x=combineCareer([p]);assert.equal(x.totals.games,5);assert.equal(x.totals.wins,5);assert.equal(x.totals.drafted,2);assert.equal(x.totals.used,1);assert.equal(x.totals.defeated,1);
 assert.equal(x.pokemon.find(m=>m.name==='Bulbasaur').used,0);assert.ok(!x.pokemon.some(m=>['Squirtle','Mew'].includes(m.name)));
 assert.equal(x.pokemon.find(m=>m.name==='Pikachu').kills,5);
 assert.equal(x.totals.championships,1);assert.ok(x.trophies.some(t=>t.kind==='championship'&&t.earned));
 assert.ok(x.quirks.some(q=>q.name==='Creature of habit'));assert.ok(x.quirks.some(q=>q.name==='Opening act'));assert.ok(x.quirks.some(q=>q.name==='Marathon enjoyer'));
 assert.ok(!JSON.stringify(x).includes('Test Coach'));assert.equal(x.partial,false);
});
test('ambiguous aliases, duplicate fixtures, reverted or ambiguously owned picks cannot award progress',()=>{
 const d=careerDirectory({assignments,franchises,aliases:[...aliases,{userId:'v',showdownUsername:'testcoach'}]});
 assert.equal(d.resolved.has('testcoach'),false);
 let p=projectCareerSeason({season,userId:'u',directory:directory(),replayRows:[replay('a'),replay('b')],picks:[...picks,{team:'Old Team',name:'Mew',pickNumber:1,createdAt:'2025-02-02'}]});
 let x=combineCareer([p]);assert.equal(x.totals.games,0);assert.equal(x.totals.drafted,1);assert.equal(x.partial,true);assert.deepEqual(x.quirks,[]);
 p=projectCareerSeason({season,userId:'u',directory:directory(),replayRows:[replay('r')],picks:[]});
 x=combineCareer([p,{...p,seasonId:'other'}]);assert.equal(x.totals.games,0);assert.equal(x.partial,true);
 const active=projectCareerSeason({season:{...season,status:'active',frozenAt:null},userId:'u',directory:directory(),replayRows:[],picks:[]});assert.equal(active.champion,null);
});
function dbFixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../d1/001_staging_schema.sql',import.meta.url),'utf8'));sql.exec('PRAGMA foreign_keys=OFF');
 const run=(q,...args)=>sql.prepare(q).run(...args);
 for(const [id,email] of [['u','u@example.test'],['v','v@example.test'],['x','x@example.test']])run('INSERT INTO legacy_auth_users(id,email) VALUES (?,?)',id,email);
 for(const l of [league,otherLeague])run('INSERT INTO leagues(id,name,created_by) VALUES (?,?,?)',l,l,'u');
 for(const [id,team] of [['a','New Team'],['b','Rivals']])run('INSERT INTO franchises(id,league_id,name) VALUES (?,?,?)',id,league,team);
 for(const [id,user,team] of [['mu','u','a'],['mv','v','b']]){
  run('INSERT INTO league_members(id,league_id,user_id,franchise_id,role,status) VALUES (?,?,?,?,?,?)',id,league,user,team,'player','active');
  run('INSERT INTO franchise_assignments(id,league_id,franchise_id,user_id,status,assigned_at) VALUES (?,?,?,?,?,?)','f'+id,league,team,user,'active','2026-01-01');
  run('INSERT INTO showdown_account_aliases(id,league_id,user_id,showdown_username,username_key,created_at) VALUES (?,?,?,?,?,?)','al'+id,league,user,user==='u'?'Test Coach':'Rival',user==='u'?'testcoach':'rival','2025-01-01');
 }
 for(const [id,start,state,snap] of [['s1','2025-02-01','archived',season.snapshot],['s2','2026-02-01','active',snapshot('New Team','Rivals')],['s0','2024-02-01','archived','{}']]){
  run('INSERT INTO league_seasons(id,league_id,season_key,name,status,data,created_at) VALUES (?,?,?,?,?,?,?)',id,league,id,id,state,snap,start);
  for(const user of ['u','v'])run('INSERT INTO league_season_memberships(league_id,season_id,user_id,status) VALUES (?,?,?,?)',league,id,user,'participating');
 }
 run('INSERT INTO sbl_season_frozen_snapshots(season_id,league_id,season_key,season_name,frozen_at,season_state,franchise_definitions,ownership_assignments) VALUES (?,?,?,?,?,?,?,?)','s1',league,'s1','s1','2025-12-01',season.snapshot,JSON.stringify(franchises),JSON.stringify(assignments));
 for(const [sid,id] of [['s1','old-replay'],['s2','new-replay']])run('INSERT INTO league_replays(league_id,season_id,replay_id,replay_data) VALUES (?,?,?,?)',league,sid,id,replay(id).replayData);
 run('INSERT INTO league_replays(league_id,season_id,replay_id,replay_data) VALUES (?,?,?,?)',otherLeague,'s2','other-league',replay('other-league').replayData);
 run('INSERT INTO draft_picks(league_id,season_id,pick_number,team,pool_id,mon_name,created_at,made_by) VALUES (?,?,?,?,?,?,?,?)',league,'s1',1,'Old Team','p1','Bulbasaur','2025-03-01','v');
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args)})}),batch:async statements=>Promise.all(statements.map(s=>s.all()))};
 return {db,sql};
}
test('real schema: frozen old franchise survives current rename; private and missing records are not inferred',async()=>{
 const {db,sql}=dbFixture();try{
  const r=await loadCareer(db,'u','u@example.test',league);assert.equal(r.status,200);const x=r.body;
  assert.equal(x.totals.games,2);assert.equal(x.totals.wins,2);assert.equal(x.totals.championships,1);assert.equal(x.totals.drafted,1);
  assert.deepEqual(x.history.find(s=>s.seasonId==='s1').teams,['Old Team']);assert.deepEqual(x.history.find(s=>s.seasonId==='s2').teams,['New Team']);assert.equal(x.history.find(s=>s.seasonId==='s0').partial,true);assert.equal(x.partial,true);
  assert.equal((await loadCareer(db,'u','u@example.test',otherLeague)).status,404);
  const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:db,AUTH_PILOT_EMAIL:'u@example.test'},url='https://example.test/api/pilot/career/'+league,session=async()=>({session:{id:'x'},user:{id:'u',email:'u@example.test'}});
  assert.equal((await handleCareer(new Request(url),env,null,async()=>null)).status,401);
  assert.equal((await handleCareer(new Request(url,{method:'POST'}),env,null,session)).status,405);
  const response=await handleCareer(new Request(url),env,null,session);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
  sql.exec("UPDATE league_members SET status='removed' WHERE user_id='u'");assert.equal((await handleCareer(new Request(url),env,null,session)).status,404);
 }finally{sql.close();}
});
