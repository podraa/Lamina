import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {careerDirectory,projectCareerSeason,combineCareer,loadCareer,handleCareer} from '../worker/lamina-career.mjs';
import {loadSeasonHistory} from '../worker/lamina-season-history.mjs';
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
 assert.deepEqual(x.pokemon.find(m=>m.name==='Pikachu').bySeason,[{seasonId:'s',name:'Season 1',drafted:1,rostered:0,used:5,defeated:0,kills:5,deaths:0,opponentFaints:0}]);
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

import {careerHistoryAdmin,handleCareerHistoryAdmin,validateHistoryRows} from '../worker/lamina-career-history.mjs';
import vm from 'node:vm';
test('history CSV accepts quoted names, TSV, BOM and rejects malformed data',()=>{
 const sandbox={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-career-history.js',import.meta.url),'utf8'),sandbox);
 const csv=sandbox.LaminaCareerHistory.parseCSV;
 assert.equal(csv('\uFEFFtype,coach,team,pokemon\r\ndraft,Test Coach,"Team, Inc.",Pikachu')[0].team,'Team, Inc.');
 assert.equal(csv('type\tcoach\tteam\tpokemon\nmvp\tTest Coach\tOld Team\tPikachu')[0].type,'mvp');
 assert.throws(()=>csv('type,coach,team,pokemon\ndraft,a,"broken,pika'),/Unclosed/);
 assert.throws(()=>csv('type,coach,team,pokemon\ndraft,a,b'),/four columns/);
});
test('admin historical import: validation, preview, atomic replacement, scope and career projection',async()=>{
 const {sql}=dbFixture();
 // Baseline schema is the pre-role migration; commissioner remains supported
 // by the existing league permission guard.
 sql.exec("UPDATE league_members SET role='commissioner' WHERE user_id='u'");
 sql.exec(readFileSync(new URL('../d1/015_lamina_career_history.sql',import.meta.url),'utf8'));
 const run=(q,...args)=>sql.prepare(q).run(...args);
 run('INSERT INTO pokemon_catalog(pokemon_id,source_version,name) VALUES (?,?,?)','pikachu','test','Pikachu');
 run('INSERT INTO pokemon_catalog(pokemon_id,source_version,name) VALUES (?,?,?)','charizardmegay','test','Charizard-Mega-Y');
 run('INSERT INTO pokemon_catalog(pokemon_id,source_version,name) VALUES (?,?,?)','bulbasaur','test','Bulbasaur');
 run('INSERT INTO pokemon_catalog(pokemon_id,source_version,name) VALUES (?,?,?)','magikarp','test','Magikarp');
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})})}),batch:async statements=>Promise.all(statements.map(s=>s.all()))};
 try{
  const list=await careerHistoryAdmin(db,league,'u');assert.equal(list.status,200);assert.ok(list.body.seasons.some(s=>s.ref==='season:s1'));assert.ok(!list.body.seasons.some(s=>s.ref==='season:s2'));
  assert.equal((await careerHistoryAdmin(db,otherLeague,'u')).status,404);assert.equal((await careerHistoryAdmin(db,league,'v')).status,404);
  const records=[{type:'draft',coach:'Test Coach',team:'Historical franchise',pokemon:'Mega Charizard Y'},{type:'champion',coach:'u',team:'Historical franchise',pokemon:''},{type:'mvp',coach:'u',team:'Historical franchise',pokemon:'Pikachu'},{type:'draft',coach:'Rival',team:'Old Rival',pokemon:'Pikachu'},{type:'roster',coach:'u',team:'Historical franchise',pokemon:'Magikarp'}];
  const request={ref:'new',name:'Season Zero',rows:records};
  const p=await careerHistoryAdmin(db,league,'u',{action:'preview',...request});assert.equal(p.body.valid,true,JSON.stringify(p.body));assert.equal(p.body.records[0].pokemon.name,'Charizard-Mega-Y');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM lamina_career_history_imports').get().n,0);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'save',...request,token:'forged',revision:0,confirm:true})).status,409);
  const saved=await careerHistoryAdmin(db,league,'u',{action:'save',...request,token:p.body.token,revision:0,confirm:true});assert.equal(saved.body.saved,true,JSON.stringify(saved.body));
  const x=(await loadCareer(db,'u','u@example.test',league)).body;
  assert.equal(x.totals.games,2);assert.equal(x.totals.championships,2);assert.equal(x.totals.mvpAwards,1);assert.equal(x.pokemon.find(m=>m.name==='Charizard-Mega-Y').drafted,1);assert.ok(x.trophies.some(t=>t.kind==='mvp'&&t.imported));const roster=x.pokemon.find(m=>m.name==='Magikarp');assert.equal(roster.rostered,1);assert.equal(roster.drafted,0);assert.equal(roster.used,0);assert.equal(roster.defeated,0);assert.equal(x.totals.rostered,1);assert.equal(x.history.find(s=>s.name==='Season Zero').rosterEntries,1);assert.equal(x.history.find(s=>s.name==='Season Zero').importedHistory,true);
  const history=(await loadSeasonHistory(db,'v','v@example.test',league)).body,archive=history.imported.find(s=>s.name==='Season Zero').history;
  assert.equal(archive.champion,'Historical franchise');assert.deepEqual(archive.mvps,[{team:'Historical franchise',pokemon:'Pikachu'}]);
  assert.ok(archive.teams.find(t=>t.name==='Historical franchise').pokemon.some(m=>m.name==='Magikarp'&&m.rostered&&!m.drafted));
  assert.ok(!JSON.stringify(archive).includes('userId'));assert.equal((await loadSeasonHistory(db,'v','v@example.test',otherLeague)).status,404);
  const rival=(await loadCareer(db,'v','v@example.test',league)).body;assert.equal(rival.totals.mvpAwards,0);assert.ok(!rival.pokemon.some(m=>['Charizard-Mega-Y','Magikarp'].includes(m.name)));
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'preview',ref:'season:s2',rows:records})).status,400);
  const conflict=await careerHistoryAdmin(db,league,'u',{action:'preview',ref:'season:s1',rows:records});assert.equal(conflict.body.valid,false);assert.ok(conflict.body.errors.some(e=>e.includes('Official draft')));assert.ok(conflict.body.errors.some(e=>e.includes('official frozen champion')));
  const edit={ref:saved.body.ref,rows:[records[0]]},p2=await careerHistoryAdmin(db,league,'u',{action:'preview',...edit});
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'save',...edit,token:p2.body.token,revision:p2.body.season.revision,confirm:true})).body.saved,true);
  assert.equal((await loadCareer(db,'u','u@example.test',league)).body.totals.mvpAwards,0);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'save',...edit,token:p2.body.token,revision:p2.body.season.revision,confirm:true})).status,409);
  const invalid=await careerHistoryAdmin(db,league,'u',{action:'preview',ref:'new',name:'Other season',rows:[{...records[0],coach:'unknown'},{...records[0],pokemon:'Imaginarymon'}]});assert.equal(invalid.body.valid,false);assert.equal(invalid.body.errors.length,2);
  const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:db,AUTH_PILOT_EMAIL:'u@example.test'},url='https://example.test/api/pilot/admin/career-history/'+league,session=async()=>({session:{id:'x'},user:{id:'u',email:'u@example.test'}});
  assert.equal((await handleCareerHistoryAdmin(new Request(url),env,null,async()=>null)).status,401);
  assert.equal((await handleCareerHistoryAdmin(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'}),env,null,session)).status,403);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'clear',ref:saved.body.ref,revision:1,confirm:true})).status,409);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'clear',ref:saved.body.ref,revision:2,confirm:true})).body.saved,true);
  assert.ok(!(await loadCareer(db,'u','u@example.test',league)).body.pokemon.some(m=>m.name==='Charizard-Mega-Y'));
  sql.exec("UPDATE league_members SET status='removed' WHERE user_id='v'");
  const partial={ref:'new',name:'Partial season',partial:true,rows:[records[0],{...records[0],coach:'unmatched',team:'Old renamed team',pokemon:'Bulbasaur'},{...records[0],pokemon:'Unknown form'},records[3]]};
  const preview=await careerHistoryAdmin(db,league,'u',{action:'preview',...partial});
  assert.equal(preview.body.valid,true,JSON.stringify(preview.body));assert.equal(preview.body.records.length,1);assert.equal(preview.body.pending.length,2);assert.equal(preview.body.skipped.length,1);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'save',...partial,token:preview.body.token,revision:0,confirm:true})).body.saved,true);
  const loaded=await careerHistoryAdmin(db,league,'u',{action:'load',ref:'manual:partialseason'});
  assert.equal(loaded.body.records.filter(x=>x.type==='pending').length,2);assert.ok(loaded.body.records.filter(x=>x.type==='pending').every(x=>!x.userId));
  assert.equal((await careerHistoryAdmin(db,league,'u')).body.seasons.find(s=>s.ref==='manual:partialseason').saved.recordCount,1);
  assert.equal((await loadCareer(db,'u','u@example.test',league)).body.pokemon.find(m=>m.name==='Charizard-Mega-Y').drafted,1);
  // Resolve pending by stable account identity, not the historical franchise.
  const receiptBefore=(await careerHistoryAdmin(db,league,'u')).body.receipt.seasons.find(s=>s.ref==='manual:partialseason');
  assert.deepEqual([receiptBefore.saved,receiptBefore.career,receiptBefore.pending],[1,1,2]);
  run('INSERT INTO admin_logs(action_type,message,metadata,league_id) VALUES (?,?,?,?)','showdown_alias_remove','Previous name',JSON.stringify({username:'unmatched',userId:'u'}),league);
  const pending=(await careerHistoryAdmin(db,league,'u',{action:'pending-list'})).body;
  assert.equal(pending.coaches[0].from,'unmatched');assert.deepEqual(pending.coaches[0].suggested,['u']);assert.equal(pending.forms[0].from,'Unknown form');
  const resolution={ref:'manual:partialseason',revision:loaded.body.revision,coaches:[{from:'unmatched',to:'u'}],forms:[{from:'Unknown form',to:'Pikachu'}]};
  const rp=await careerHistoryAdmin(db,league,'u',{action:'resolve-preview',...resolution});
  assert.equal(rp.status,200);assert.equal(rp.body.added.length,2);assert.equal(rp.body.remaining,0);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'resolve-save',...resolution,confirm:true,token:'forged'})).status,409);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'resolve-save',...resolution,confirm:true,token:rp.body.token})).body.saved,true);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'resolve-save',...resolution,confirm:true,token:rp.body.token})).status,409);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'remember-coaches',coaches:resolution.coaches,confirm:true})).body.added,1);
  const receiptAfter=(await careerHistoryAdmin(db,league,'u')).body.receipt.seasons.find(s=>s.ref==='manual:partialseason');
  assert.deepEqual([receiptAfter.saved,receiptAfter.career,receiptAfter.pending],[3,3,0]);
  const resolvedCareer=(await loadCareer(db,'u','u@example.test',league)).body;
  assert.equal(resolvedCareer.history.find(s=>s.name==='Partial season').draftPicks,3);
  assert.ok(resolvedCareer.pokemon.some(m=>m.name==='Charizard-Mega-Y'&&m.drafted));
  const aliasPreview=await careerHistoryAdmin(db,league,'u',{action:'preview',ref:'new',name:'Another season',partial:true,rows:[{...records[0],coach:'Un-Matched',team:'Totally different team'}]});
  assert.equal(aliasPreview.body.records[0].userId,'u');assert.equal(aliasPreview.body.pending.length,0);
  const officialPartial=await careerHistoryAdmin(db,league,'u',{action:'preview',ref:'season:s1',partial:true,rows:records.filter(x=>x.coach!=='Rival')});
  assert.equal(officialPartial.body.valid,true);assert.ok(officialPartial.body.records.every(x=>!['draft','champion'].includes(x.type)));
  const hall={ref:'manual:partialseason',honorsOnly:true,rows:[{type:'champion',coach:'u',team:'Unrecorded franchise (Test Coach)',pokemon:''},{type:'mvp',coach:'u',team:'Unrecorded franchise (Test Coach)',pokemon:'Pikachu'}]};
  const hp=await careerHistoryAdmin(db,league,'u',{action:'preview',...hall});assert.equal(hp.body.valid,true,JSON.stringify(hp.body));assert.equal(hp.body.records.length,2);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'save',...hall,token:hp.body.token,revision:hp.body.season.revision,confirm:true})).body.saved,true);
  const newHistory=(await careerHistoryAdmin(db,league,'u',{action:'load',ref:hall.ref})).body.records;assert.equal(newHistory.filter(r=>r.type==='draft').length,3);assert.equal(newHistory.filter(r=>r.type==='champion').length,1);assert.equal(newHistory.filter(r=>r.type==='mvp').length,1);
  const again=await careerHistoryAdmin(db,league,'u',{action:'preview',...hall});assert.equal(again.body.valid,true);assert.equal(again.body.records.length,0);assert.equal(again.body.skipped.length,2);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'save',...hall,token:again.body.token,revision:again.body.season.revision,confirm:true})).body.unchanged,true);
  assert.equal((await careerHistoryAdmin(db,league,'u',{action:'preview',...hall,rows:[records[0]]})).status,400);
  sql.exec("UPDATE league_members SET status='removed' WHERE user_id='u'");
  assert.equal((await careerHistoryAdmin(db,league,'u')).status,404);
 }finally{sql.close();}
});
test('history import rejects ambiguous coach and duplicate rows without guessing forms',()=>{
 const members=[{id:'a',name:'Same',aliases:[]},{id:'b',name:'Same',aliases:[]}],catalog=[{id:'p',name:'Pikachu'}];
 const row={type:'draft',coach:'Same',team:'Team',pokemon:'Pikachu'};
 assert.equal(validateHistoryRows([row],members,catalog).errors.length,1);
 assert.equal(validateHistoryRows([{...row,coach:'a'},{...row,coach:'a'}],members,catalog).errors.length,1);
});

import {historicalFacts,historicalBattleAction,mergeHistoricalCareer} from '../worker/lamina-historical-career.mjs';
test('archived completed logs populate career-only battle evidence without changing official records',async()=>{
 const {sql}=dbFixture();
 const run=(q,...args)=>sql.prepare(q).run(...args);
 for(const file of ['016_lamina_historical_testing_corpus.sql','017_lamina_historical_career_battles.sql'])sql.exec(readFileSync(new URL('../d1/'+file,import.meta.url),'utf8'));
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})})}),batch:async statements=>Promise.all(statements.map(s=>s.all()))};
 try{
  const archive=(sid,id)=>run('INSERT INTO lamina_historical_test_replays(league_id,season_label,replay_id,replay_url) VALUES (?,?,?,?)',league,sid,id,'https://replay.pokemonshowdown.com/'+id);
  archive('Season 10','gen9draft-12345');archive('Season 10','gen9draft-12346');archive('Season 10','gen9draft-12347');
  const log={log:'|player|p1|Test Coach|1|\n|player|p2|Rival|1|\n|win|Test Coach|'},parsed=JSON.parse(replay('old-test').replayData);
  assert.ok(historicalFacts(log,parsed,'gen9draft-12345'));assert.equal(historicalFacts({...log,log:log.log.replace('|win|Test Coach','|win|Nobody')},parsed,'gen9draft-12345'),null);
  const old={...parsed,players:{p1:'Old Alias',p2:'Rival'},winner:'Old Alias'},oldLog={log:log.log.replaceAll('Test Coach','Old Alias')};
  const fetchRaw=async(url,id)=>{if(id==='gen9draft-12346')throw Object.assign(Error('missing'),{code:'HTTP_ERROR'});return id==='gen9draft-12347'?oldLog:log;};
  const loadParser=async()=>({status:'ready',version:'test',parse:raw=>raw===oldLog?old:parsed});
  const opts={fetchRaw,loadParser};
  const p=await historicalBattleAction(db,{action:'career-archive-process',league},opts);
  assert.equal(p.status,200);assert.deepEqual([p.body.total,p.body.ready,p.body.failed,p.body.remaining],[3,2,1,0]);
  const status=await historicalBattleAction(db,{action:'career-archive-status',league},opts);
  assert.equal(status.body.unmatched[0].name,'Old Alias');
  // Native fixtures remain 2; historical log adds one for the verified account.
  const career=(await loadCareer(db,'u','u@example.test',league)).body;
  assert.equal(career.totals.games,3);assert.equal(career.history.find(s=>s.name==='Season 10').archivedBattleCount,1);
  assert.ok(career.pokemon.find(m=>m.name==='Pikachu').used>=3);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM league_replays WHERE league_id=?').get(league).n,2);
  // A remembered old name credits the previous pending archived replay without reparsing.
  run('INSERT INTO admin_logs(action_type,message,metadata,league_id) VALUES (?,?,?,?)','career_history_coach_aliases','confirmed',JSON.stringify({aliases:[{username:'Old Alias',userId:'u'}]}),league);
  assert.equal((await loadCareer(db,'u','u@example.test',league)).body.totals.games,4);
  assert.equal((await historicalBattleAction(db,{action:'career-archive-process',league},opts)).body.processed,0);
  assert.equal((await historicalBattleAction(db,{action:'career-archive-retry',league,confirm:true},opts)).body.remaining,1);
  assert.equal((await historicalBattleAction(db,{action:'career-archive-status',league:otherLeague},opts)).body.total,0);
  // A native season supersedes imported archive labels even if subsequently registered.
  run('INSERT INTO league_seasons(id,league_id,season_key,name,status,data,created_at) VALUES (?,?,?,?,?,?,?)','s10',league,'season10','Season 10: officially registered','archived','{}','2020-01-01');
  assert.equal((await loadCareer(db,'u','u@example.test',league)).body.totals.games,2);
 }finally{sql.close();}
});

import {syncArchivedElo} from '../worker/lamina-elo-archive-sync.mjs';
test('historical Elo sync reuses verified archive outcomes, matches old coach aliases, and preserves existing results',async()=>{
 const {sql}=dbFixture();
 for(const file of ['016_lamina_historical_testing_corpus.sql','017_lamina_historical_career_battles.sql'])sql.exec(readFileSync(new URL('../d1/'+file,import.meta.url),'utf8'));
 sql.exec("CREATE TABLE historical_coach_elo(league_id TEXT NOT NULL,replay_id TEXT NOT NULL,played_at INTEGER NOT NULL,p1_coach TEXT NOT NULL,p2_coach TEXT NOT NULL,winner_side TEXT,p1_name TEXT,p2_name TEXT,imported_by TEXT,PRIMARY KEY(league_id,replay_id)); CREATE TABLE historical_coach_aliases(league_id TEXT,username_key TEXT,coach_id TEXT,actor_id TEXT,PRIMARY KEY(league_id,username_key));");
 const run=(q,...args)=>sql.prepare(q).run(...args);
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}}),query:q})}),batch:async statements=>Promise.all(statements.map(s=>/^\s*SELECT/i.test(s.query)?s.all():s.run()))};
 try{
  run('INSERT INTO admin_logs(action_type,message,metadata,league_id) VALUES (?,?,?,?)','career_history_coach_aliases','confirmed',JSON.stringify({aliases:[{username:'Former Coach',userId:'u'}]}),league);
  const before=2000000000;
  const add=(id,p1='Former Coach',date=1700000000)=>{
   const facts={players:{p1,p2:'Rival'},sides:{p1:{won:true},p2:{won:false}},...(date===null?{}:{eloPlayedAt:date})};
   run('INSERT INTO lamina_historical_test_replays(league_id,season_label,replay_id,replay_url) VALUES (?,?,?,?)',league,'Season 10',id,'https://replay.pokemonshowdown.com/'+id);
   run('INSERT INTO lamina_historical_career_battles(league_id,season_label,replay_id,status,p1_key,p2_key,facts) VALUES (?,?,?,?,?,?,?)',league,'Season 10',id,'ready',p1.toLowerCase().replace(/[^a-z0-9]/g,''),'rival',JSON.stringify(facts));
  };
  add('gen9draft-10001');add('gen9draft-10002','Former Coach',null);add('gen9draft-10003','Unknown Coach');add('gen9draft-10004','Former Coach',before+1);add('gen9draft-10005');add('gen9draft-10006');
  run('INSERT INTO historical_coach_elo VALUES (?,?,?,?,?,?,?,?,?)',league,'gen9draft-10005',1700000000,'account:u','account:v','p2','Former Coach','Rival','u');
  run('INSERT INTO league_replays(league_id,season_id,replay_id,replay_data) VALUES (?,?,?,?)',league,'s2','gen9draft-10006','{}');
  let fetched=0;const opts={league,seasonId:'s2',before,actor:'u',coaches:[{id:'account:u'},{id:'account:v'}],fetchOutcome:async(url,id)=>{fetched++;assert.equal(id,'gen9draft-10002');return {replayId:id,p1:'Former Coach',p2:'Rival',winnerSide:'p1',playedAt:1700000001};}};
  const x=await syncArchivedElo(db,opts);assert.equal(x.status,200);assert.deepEqual([x.body.scanned,x.body.added,x.body.unmapped,x.body.ineligible,x.body.done],[4,2,1,1,true]);assert.equal(fetched,1);
  const stored=sql.prepare('SELECT replay_id AS id,winner_side AS winner FROM historical_coach_elo ORDER BY replay_id').all();assert.deepEqual(stored.map(x=>[x.id,x.winner]),[['gen9draft-10001','p1'],['gen9draft-10002','p1'],['gen9draft-10005','p2']]);
  assert.equal((await syncArchivedElo(db,opts)).body.added,0);assert.equal(fetched,1);
  // Explicitly approved guest remains distinct; unresolved names are not auto-guessed.
  run('INSERT INTO historical_coach_aliases VALUES (?,?,?,?)',league,'unknowncoach','guest:unknowncoach','u');
  assert.equal((await syncArchivedElo(db,opts)).body.added,1);
  assert.equal(sql.prepare("SELECT p1_coach FROM historical_coach_elo WHERE replay_id='gen9draft-10003'").get().p1_coach,'guest:unknowncoach');
  assert.equal((await syncArchivedElo(db,{...opts,before:null})).status,409);
 }finally{sql.close();}
});
