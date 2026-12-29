import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {projectFreeAgency,projectRosters,attachFranchiseDirectory,readSeasonSnapshot,loadReadSection,handlePilotRead,shouldServeReadView} from '../worker/lamina-read.mjs';
const MY='e2bbc96c-5297-49dd-b41e-691454bd37f0';
const SBL='4c8706ad-7046-4b6e-8261-b51101766e42';
const OTHER='f41a5d64-0e37-40d2-bca1-3160056f333e';
const EMAIL='pilot@example.org';
const SNAP={settings:{
  rosters:{'Nefarious Necrozmas':[{name:'Mew',points:12},'Magikarp'], 'Rivals':[{name:'Gengar',points:8}]},
  freeAgency:{mons:[{name:'Mew',points:12},{name:'Gengar',points:8},{name:'Pikachu',points:4},{name:'Mega Raichu X',points:18,isMega:true}]},
  fixture:{rounds:[{week:1,matches:[{home:'Nefarious Necrozmas',away:'Rivals',privateQueue:['SECRET']}] }]},
  draft:{queue:['SECRET']},internalSecret:'SECRET'
},adminNotes:'SECRET'};
function database({membership=true,owned=1,snapshot=SNAP,duplicateReplay=true}={}){
  const sql=new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE legacy_auth_users(id TEXT,email TEXT);
    CREATE TABLE leagues(id TEXT,name TEXT,status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT,role TEXT,member_type TEXT);
    CREATE TABLE franchise_assignments(id TEXT,league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);
    CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,conference TEXT,status TEXT);
    CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
    CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT,season_key TEXT);
    CREATE TABLE draft_picks(id INTEGER,league_id TEXT,season_id TEXT,reverted_at TEXT,pick_number INTEGER,team TEXT,mon_name TEXT,points INTEGER,made_by TEXT,pool_id TEXT);
    CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,created_at TEXT,replay_data TEXT DEFAULT '{}');
    CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,created_at TEXT,replay_data TEXT DEFAULT '{}');
  `);
  sql.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(MY,EMAIL);
  sql.prepare('INSERT INTO leagues(id,name) VALUES (?,?)').run(SBL,'SBL');
  if(membership)sql.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(MY,SBL,'active','commissioner','player');
  for(let i=0;i<owned;i++)sql.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?,?)').run('assignment'+i,SBL,'f1',MY,'active','2026-11-03');
  sql.prepare('INSERT INTO franchises VALUES (?,?,?,?,?)').run('f1',SBL,'Nefarious Necrozmas','East','active');
  sql.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(SBL,'s16',MY,'sitting_out');
  sql.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run('s16',SBL,'Season 16','active',JSON.stringify(snapshot),'2026-11-30','2026-11-30','s16');
  sql.prepare('INSERT INTO draft_picks(id,league_id,season_id,reverted_at) VALUES (?,?,?,?)').run(1,SBL,'s16',null);
  sql.prepare('INSERT INTO league_replays(league_id,season_id,replay_id,created_at) VALUES (?,?,?,?)').run(SBL,'s16','gen9ou-123456','2026-11-29');
  sql.prepare('INSERT INTO replays(league_id,season_id,replay_id,created_at) VALUES (?,?,?,?)').run(SBL,'s16','__dashboard_state__','2026-11-29');
  if(duplicateReplay)sql.prepare('INSERT INTO replays(league_id,season_id,replay_id,created_at) VALUES (?,?,?,?)').run(SBL,'s16','gen9ou-123456','2026-11-29');
  const calls=[];
  const wrapped={prepare(query){return {bind(...args){calls.push({query,args});const statement=sql.prepare(query);return {
    async first(){return statement.get(...args)||null;},async all(){return {results:statement.all(...args)};}
  };}};}};
  return {sql,db:wrapped,calls};
}
const env=db=>({AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:db});
const session={session:{id:'session1'},user:{id:MY,email:EMAIL}};
const request=(section='free-agency',id=SBL,method='GET')=>new Request(`https://battle-tower-staging.example.workers.dev/api/pilot/read/${section}/${id}`,{method});

test('Free Agency conservatively derives availability from published rosters',()=>{
  const rosters=projectRosters(SNAP),p=projectFreeAgency(SNAP,rosters);
  assert.equal(p.pokemon.length,5);assert.equal(p.available,2);assert.equal(p.taken,3);
  assert.equal(p.pokemon.find(m=>m.name==='Magikarp').availability,'taken');
  assert.equal(p.pokemon.find(m=>m.name==='Mew').owner,'Nefarious Necrozmas');
  assert.equal(p.pokemon.find(m=>m.name==='Pikachu').availability,'available');
  assert.equal(p.pokemon.find(m=>m.name==='Mega Raichu X').points,18);
  const missing=projectFreeAgency({...SNAP,settings:{...SNAP.settings,rosters:undefined}},projectRosters({...SNAP,settings:{...SNAP.settings,rosters:undefined}}));
  assert.equal(missing.status,'ownership_unverified');assert.equal(missing.available,0);assert.equal(missing.unknown,4);
});

test('sitting-out and unassigned franchise rosters are hidden from roster directory',()=>{
  const projected=projectRosters(SNAP);
  const participants=[{franchiseId:'f1',franchiseName:'Nefarious Necrozmas',participation:'sitting_out'}];
  const filtered=attachFranchiseDirectory(projected,participants);
  assert.equal(filtered.teams.length,0);assert.equal(filtered.excludedCount,2);
  participants.push({franchiseId:'f2',franchiseName:'Rivals',participation:'participating'});
  const second=attachFranchiseDirectory(projected,participants);
  assert.deepEqual(second.teams.map(t=>t.franchiseName),['Rivals']);
});

test('Mega and gender variants do not collapse into the base species',()=>{
  const rosters=projectRosters({settings:{rosters:{Team:[{name:'Mega Charizard X'},'Nidoran♀']}}});
  const pool={settings:{freeAgency:{mons:['Charizard','Charizard-Mega-X','Nidoran♂','Nidoran♀']}}};
  const p=projectFreeAgency(pool,rosters);
  assert.deepEqual(p.pokemon.map(m=>m.availability),['available','taken','available','taken']);
});

test('invalid data and contradictory ownership fail closed, never claim free availability',()=>{
  assert.throws(()=>readSeasonSnapshot('{broken'));
  assert.throws(()=>projectRosters({settings:{rosters:{A:[{name:''}]}}}));
  assert.throws(()=>projectFreeAgency({settings:{freeAgency:{mons:[{name:'Mew'},{name:'Mew'}]}}},projectRosters({settings:{rosters:{}}})));
  const p=projectFreeAgency({settings:{freeAgency:{mons:[{name:'Mew',points:8}]}}},projectRosters({settings:{rosters:{A:[{name:'Mew'}],B:[{name:'Mew'}]}}}));
  assert.equal(p.pokemon[0].availability,'taken');assert.equal(p.pokemon[0].owner,'Multiple published rosters');
});

test('all five reads are scoped to a verified active membership and season',async()=>{
  for (const section of ['rosters','free-agency','season','stats','replays']) {
    const {db,calls}=database();
    const response=await loadReadSection(db,MY,EMAIL,SBL,section);
    assert.equal(response.status,200,section);assert.equal(response.body.section,section);assert.equal(response.body.readOnly,true);
    assert.doesNotMatch(JSON.stringify(response.body),/SECRET|adminNotes|internalSecret|privateQueue|settings/);
    assert.equal(calls[0].args[0],MY);assert.equal(calls[1].args[0],MY);
    const other=await loadReadSection(db,MY,EMAIL,OTHER,section);
    assert.equal(other.status,404,`unauthorised league: ${section}`);
  }
});

test('replays are scoped and deduplicated, special records excluded',async()=>{
  const result=await loadReadSection(database().db,MY,EMAIL,SBL,'replays');
  assert.equal(result.status,200);assert.equal(result.body.reportedCount,1);
  assert.deepEqual(result.body.replays.map(r=>r.replayId),['gen9ou-123456']);
  assert.equal(result.body.replays[0].source,'league_replays');
});

test('season and stats use published fixtures and read-only metrics only',async()=>{
  const db=database().db;
  const season=await loadReadSection(db,MY,EMAIL,SBL,'season');
  assert.deepEqual(season.body.rounds,[{week:'1',matches:[{home:'Nefarious Necrozmas',away:'Rivals'}]}]);
  const stats=await loadReadSection(db,MY,EMAIL,SBL,'stats');
  assert.equal(stats.body.metrics.rosteredPokemon,0); // Both published franchises are not verified participating
  assert.equal(stats.body.metrics.draftPicks,1);
  assert.equal(stats.body.metrics.availablePokemon,0); // Missing/renamed franchise must not create falsely available picks
  assert.equal(stats.body.reconciliationStatus,'reconciliation_required');
  assert.equal(stats.body.status,'overview_only');
});

test('signed-out, cross-league, off-pilot and non-GET access denied before data reads',async()=>{
  for(const [req,auth,expected] of [
    [request(),async()=>null,401],
    [request(),async()=>({session:{id:'ok'},user:{id:MY,email:'other@example.org'}}),403],
    [request('rosters',OTHER),async()=>session,404],
    [request('stats',SBL,'POST'),async()=>session,405],
    [request('made-up',SBL),async()=>session,400],
    [request('stats','undefined'),async()=>session,400]
  ]) {const {db,calls}=database();const response=await handlePilotRead(req,env(db),{},auth);assert.equal(response.status,expected);if(expected!==404)assert.equal(calls.length,0);}
  const {db}=database();assert.equal((await handlePilotRead(request(),{...env(db),AUTH_PILOT_ENABLED:'false'}, {},async()=>session)).status,404);
});

test('staging route opt-in never overrides production or non-preview pages',()=>{
  const e={AUTH_BASE_URL:'https://battle-tower-staging.example.workers.dev',AUTH_PILOT_ENABLED:'true'};
  const url=u=>new URL(u);
  assert.equal(shouldServeReadView(url('https://battle-tower-staging.example.workers.dev/rosters.html?lamina_d1_preview=1'),e),true);
  for(const u of ['https://battle-tower-staging.example.workers.dev/rosters.html','https://other.example.com/rosters.html?lamina_d1_preview=1','https://battle-tower-staging.example.workers.dev/admin.html?lamina_d1_preview=1','https://battle-tower-staging.example.workers.dev/rosters.html?lamina_d1_preview=false'])
    assert.equal(shouldServeReadView(url(u),e),false);
});

test('unified view avoids Supabase and unsafe HTML rendering; protects old pages',()=>{
  const frontend=readFileSync(new URL('../public/js/pages/lamina-read.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../public/lamina-read.html',import.meta.url),'utf8');
  const index=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
  assert.match(index,/release: 'CP4.200'/);assert.match(index,/backendCutoverComplete: false/);
  assert.match(index,/\/api\/pilot\/read\//);
  assert.match(frontend,/\.textContent/);
  assert.doesNotMatch(frontend+html,/innerHTML|outerHTML|eval\(|supabase\.js|sbl-supabase/);
  for(const page of ['rosters.html','free-agency.html','season.html','stats.html'])
    assert.match(readFileSync(new URL('../public/'+page,import.meta.url),'utf8'),/sbl-supabase\.js/);
});

test('read endpoint reports missing snapshot instead of false verified empty pool',async()=>{
 const result=await loadReadSection(database({snapshot:{settings:{}}}).db,MY,EMAIL,SBL,'free-agency');
 assert.equal(result.body.status,'not_published');
 assert.equal(result.body.dataStatus,'missing_snapshot_data');
});
test('workspace includes functional sprite service and tolerates removed decorative header',()=>{
 const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/id="heroSide"|class="hero-art"/);
 assert.match(html,/js\/services\/pokemon\.js/);
 assert.match(js,/spriteUrlCandidates/);
 assert.doesNotMatch(js,/heroSide/);
});

test('replay index remains available when unrelated season snapshot is malformed',async()=>{
 const {db,sql}=database();
 sql.prepare('UPDATE league_seasons SET data=?').run('{broken');
 const replay=await loadReadSection(db,MY,EMAIL,SBL,'replays');
 assert.equal(replay.body.reportedCount,1);
 await assert.rejects(loadReadSection(db,MY,EMAIL,SBL,'rosters'));
});

test('malformed pool does not hide valid rosters; malformed rosters do not hide valid catalogue',async()=>{
 const {db,sql}=database();
 const invalidPool=structuredClone(SNAP);invalidPool.settings.freeAgency.mons.push({name:'Mew'});
 sql.prepare('UPDATE league_seasons SET data=?').run(JSON.stringify(invalidPool));
 const rosters=await loadReadSection(db,MY,EMAIL,SBL,'rosters');
 assert.equal(rosters.status,200);assert.equal(rosters.body.status,'published');
 const stats=await loadReadSection(db,MY,EMAIL,SBL,'stats');
 assert.equal(stats.body.metrics.freeAgencyPool,null);assert.ok(stats.body.projectionWarnings.includes('pool_projection_failed'));
 const invalidRoster=structuredClone(SNAP);invalidRoster.settings.rosters.Rivals=[{name:''}];
 sql.prepare('UPDATE league_seasons SET data=?').run(JSON.stringify(invalidRoster));
 const pool=await loadReadSection(db,MY,EMAIL,SBL,'free-agency');
 assert.equal(pool.body.pokemon.length,4);assert.equal(pool.body.available,0);assert.equal(pool.body.unknown,4);
});

test('draft history is the original active pick ledger, not current roster or private queues',async()=>{
 const {sql,db}=database({snapshot:'not relevant'});
 sql.exec("DELETE FROM draft_picks");
 const insert=sql.prepare('INSERT INTO draft_picks VALUES (?,?,?,?,?,?,?,?,?,?)');
 insert.run(1,SBL,'s16',null,2,'Nefarious Necrozmas','Glimmora-Mega',15,'SECRET','SECRET');
 insert.run(2,SBL,'s16',null,1,'Rivals','Mew',10,'SECRET','SECRET');
 insert.run(3,SBL,'s16','2026-12-01',3,'Rivals','Ditto',2,'SECRET','SECRET');
 insert.run(4,OTHER,'s16',null,3,'Other','Pikachu',3,'SECRET','SECRET');
 insert.run(5,SBL,'old',null,3,'Old','Scizor',4,'SECRET','SECRET');
 const r=await loadReadSection(db,MY,EMAIL,SBL,'draft');assert.equal(r.status,200);assert.deepEqual(r.body.picks,[{pickNumber:1,franchise:'Rivals',name:'Mew',points:10},{pickNumber:2,franchise:'Nefarious Necrozmas',name:'Glimmora-Mega',points:15}]);assert.doesNotMatch(JSON.stringify(r.body),/SECRET/);
 assert.equal((await loadReadSection(db,MY,EMAIL,OTHER,'draft')).status,404);
});