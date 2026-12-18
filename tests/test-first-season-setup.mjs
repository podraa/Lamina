import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createLeague} from '../worker/lamina-onboarding.mjs';
import {loadSetup,mutateSetup,handleLeagueSetup,generateSetupFixtures,generateConferenceFixtures} from '../worker/lamina-league-setup.mjs';
import {loadPilotLeagueRules} from '../worker/lamina-rules.mjs';
const id=()=>crypto.randomUUID();
async function fixture(){
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const p of ['001_staging_schema.sql','002_auth_pilot_schema.sql','004_account_access.sql','008_league_permissions.sql'])d.exec(readFileSync(new URL('../d1/'+p,import.meta.url),'utf8'));
 const owner=id(),other=id(),league=id(),foreign=id(),email='owner@example.test';
 for(const [u,e] of [[owner,email],[other,'other@example.test']])d.prepare('INSERT INTO legacy_auth_users(id,email) VALUES (?,?)').run(u,e);
 const db={prepare(sql){const bind=(...args)=>({sql,args,async first(){return d.prepare(sql).get(...args)||null},async all(){return{results:d.prepare(sql).all(...args)}}});return{bind,...bind()};},async batch(stmts){d.exec('BEGIN IMMEDIATE');try{const out=stmts.map(s=>(/^\s*SELECT\b/i.test(s.sql)?{results:d.prepare(s.sql).all(...s.args),meta:{changes:0}}:{meta:{changes:Number(d.prepare(s.sql).run(...s.args).changes)}}));d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}}};
 assert.equal((await createLeague(db,owner,{requestId:league,name:'First league'})).status,201);
 assert.equal((await createLeague(db,other,{requestId:foreign,name:'Other league'})).status,201);
 return {d,db,owner,other,league,foreign,email};
}
const draft=()=>({action:'save-draft',seasonId:id(),revision:null,name:'Season 1',salaryCap:120,minRosterSize:8,maxRosterSize:12,teamTradeLimit:2,freeAgencyTradeLimit:4});
test('owner can add franchises, retain invitation and edit a draft without activating a season',async()=>{
 const f=await fixture();try{
 const {db,d,league,owner,other,foreign,email}=f;
 assert.equal((await loadSetup(db,league,other)).status,404);
 assert.equal((await loadSetup(db,foreign,owner)).status,404);
 const franchise={action:'add-franchise',requestId:id(),name:'Team A',conference:'North'};
 assert.equal((await mutateSetup(db,league,other,franchise)).status,404);
 assert.equal((await mutateSetup(db,league,owner,franchise)).status,201);
 assert.equal((await mutateSetup(db,league,owner,franchise)).status,200);
 assert.equal((await mutateSetup(db,league,owner,{...franchise,requestId:id(),name:'team a'})).status,409);
 const p=draft(),saved=await mutateSetup(db,league,owner,p);assert.equal(saved.status,200);
 assert.equal((await mutateSetup(db,league,owner,draft())).status,409);
 assert.equal((await mutateSetup(db,league,owner,{...p,salaryCap:150})).status,409);
 const update=await mutateSetup(db,league,owner,{...p,revision:saved.body.revision,salaryCap:130});assert.equal(update.status,200);
 const setup=(await loadSetup(db,league,owner)).body;
 assert.equal(setup.franchises.length,1);assert.equal(setup.draft.rules.salaryCap,130);assert.match(setup.joinCode,/^[a-f0-9]{32}$/);
 assert.equal(d.prepare("SELECT count(*) n FROM league_seasons WHERE status='active'").get().n,0);
 assert.equal((await loadPilotLeagueRules(db,owner,email,league)).body.status,'no_active_season');
 assert.equal(d.prepare('SELECT count(*) n FROM franchise_assignments').get().n,0);
 assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.d.close();}
});
test('validation rejects invalid rules and prevents first-season writes to started leagues',async()=>{
 const f=await fixture();try{
 const {db,d,league,owner}=f,p=draft();
 assert.equal((await mutateSetup(db,league,owner,{...p,minRosterSize:13})).status,400);
 assert.equal((await mutateSetup(db,league,owner,{...p,salaryCap:'120'})).status,400);
 assert.equal((await mutateSetup(db,league,owner,p)).status,200);
 d.prepare("UPDATE league_seasons SET status='active' WHERE league_id=?").run(league);
 assert.equal((await loadSetup(db,league,owner)).body.editable,false);
 assert.equal((await mutateSetup(db,league,owner,{action:'add-franchise',requestId:id(),name:'Blocked team'})).status,409);
 assert.equal((await mutateSetup(db,league,owner,draft())).status,409);
 const req=new Request('https://example.test/api/pilot/admin/setup/'+league,{method:'GET'});
 assert.equal((await handleLeagueSetup(req,{AUTH_PILOT_ENABLED:'true',AUTH_DB:db},{},async()=>null)).status,401);
 }finally{f.d.close();}
});

test('round robin covers every pair once per cycle, with no duplicate teams per week and balanced reverse fixtures',()=>{
 for(const n of [2,3,4,5,12,13,32])for(const cycles of [1,2]){
  const teams=Array.from({length:n},(_,i)=>({name:'Team '+(i+1)}));
  const rounds=generateSetupFixtures(teams,cycles),seen=new Map();
  assert.equal(rounds.length,(n%2?n:n-1)*cycles);
  for(const round of rounds){
   const names=round.matches.flatMap(m=>[m.home,m.away]);
   assert.equal(new Set(names).size,names.length);
   assert.equal(round.matches.length,Math.floor(n/2));
   for(const {home,away} of round.matches){assert.notEqual(home,away);const key=[home,away].sort().join('|');seen.set(key,[...(seen.get(key)||[]),home]);}
  }
  assert.equal(seen.size,n*(n-1)/2);
  for(const homes of seen.values()){assert.equal(homes.length,cycles);if(cycles===2)assert.notEqual(homes[0],homes[1]);}
 }
 assert.throws(()=>generateSetupFixtures([{name:'Team A'},{name:'team a'}]));
 assert.throws(()=>generateSetupFixtures(Array.from({length:64},(_,i)=>({name:'Team '+i})),2));
});
test('fixture draft remains unpublished, checks revision and becomes stale when teams change',async()=>{
 const f=await fixture();try{
  const {db,d,league,owner,other}=f,p=draft();
  const saved=await mutateSetup(db,league,owner,p);assert.equal(saved.status,200);
  const add=async name=>mutateSetup(db,league,owner,{action:'add-franchise',requestId:id(),name});
  const gen={action:'generate-fixtures',seasonId:p.seasonId,revision:saved.body.revision,cycles:1};
  assert.equal((await mutateSetup(db,league,owner,gen)).status,400);
  await add('Team A');await add('Team B');await add('Team C');
  assert.equal((await mutateSetup(db,league,other,gen)).status,404);
  const g=await mutateSetup(db,league,owner,gen);assert.equal(g.status,200);
  const ready=(await loadSetup(db,league,owner)).body.draft;
  assert.equal(ready.fixture.status,'ready');assert.equal(ready.fixture.rounds.length,3);
  assert.equal((await mutateSetup(db,league,owner,gen)).status,409);
  assert.equal(d.prepare("SELECT count(*) n FROM league_seasons WHERE status='active'").get().n,0);
  await add('Team D');
  const stale=(await loadSetup(db,league,owner)).body.draft;
  assert.equal(stale.fixture.status,'stale');assert.equal(stale.fixture.rounds.length,0);
  assert.equal((await mutateSetup(db,league,owner,{...gen,revision:stale.revision,cycles:2})).status,200);
  assert.equal((await loadSetup(db,league,owner)).body.draft.fixture.rounds.length,6);
 }finally{f.d.close();}
});

test('owner can claim one available franchise without bypassing another coach or starting the season',async()=>{
 const f=await fixture();try{
  const {db,d,league,foreign,owner,other}=f;
  const a=id(),b=id(),c=id();
  for(const [requestId,name] of [[a,'Team A'],[b,'Team B']])assert.equal((await mutateSetup(db,league,owner,{action:'add-franchise',requestId,name})).status,201);
  assert.equal((await mutateSetup(db,foreign,other,{action:'add-franchise',requestId:c,name:'Foreign team'})).status,201);
  const claim=franchiseId=>({action:'claim-own-franchise',franchiseId,confirm:true});
  assert.equal((await mutateSetup(db,league,other,claim(a))).status,404);
  assert.equal((await mutateSetup(db,league,owner,claim(c))).status,409);
  const invite=(await loadSetup(db,league,owner)).body.joinCode;
  // A pending coach request is not an available owner self-claim.
  const {submitJoin}=await import('../worker/lamina-onboarding.mjs');
  assert.equal((await submitJoin(db,other,invite,a)).status,200);
  assert.equal((await mutateSetup(db,league,owner,claim(a))).status,409);
  assert.equal((await mutateSetup(db,league,owner,claim(b))).status,200);
  assert.equal((await mutateSetup(db,league,owner,claim(b))).status,200);
  assert.equal((await mutateSetup(db,league,owner,claim(a))).status,409);
  const state=(await loadSetup(db,league,owner)).body;
  assert.equal(state.readiness.assigned,1);assert.equal(state.readiness.ownerAssigned,true);
  assert.equal(state.readiness.activationAvailable,false);
  assert.equal(state.franchises.find(x=>x.id===b).yours,1);
  const m=d.prepare("SELECT role,member_type,franchise_id FROM league_members WHERE league_id=? AND user_id=?").get(league,owner);
  assert.equal(m.role,'owner');assert.equal(m.member_type,'player');assert.equal(m.franchise_id,b);
  assert.equal(d.prepare("SELECT count(*) n FROM league_season_memberships").get().n,0);
  assert.equal(d.prepare("SELECT count(*) n FROM admin_logs WHERE action_type='owner_franchise_claim'").get().n,1);
  assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.d.close();}
});

test('manual draft import and activation publish a reconciled first season atomically',async()=>{
 const f=await fixture();try{
  const {db,d,league,owner,other,email}=f;
  const a=id(),b=id();
  for(const [requestId,name] of [[a,'Team A'],[b,'Team B']])assert.equal((await mutateSetup(db,league,owner,{action:'add-franchise',requestId,name})).status,201);
  assert.equal((await mutateSetup(db,league,owner,{action:'claim-own-franchise',franchiseId:a,confirm:true})).status,200);
  const invite=(await loadSetup(db,league,owner)).body.joinCode;
  const {submitJoin}=await import('../worker/lamina-onboarding.mjs');
  const {decideClaim}=await import('../worker/lamina-claims-write.mjs');
  assert.equal((await submitJoin(db,other,invite,b)).status,200);
  const claim=d.prepare("SELECT id FROM franchise_requests WHERE league_id=? AND user_id=?").get(league,other);
  assert.equal((await decideClaim(db,owner,league,{requestId:claim.id,decision:'approve'},{onboarding:true})).status,200);
  d.prepare("INSERT INTO pokemon_catalog_meta(singleton,active_version) VALUES (1,'test') ON CONFLICT(singleton) DO UPDATE SET active_version='test'").run();
  for(const [key,name] of [['pikachu','Pikachu'],['eevee','Eevee'],['mew','Mew']])d.prepare("INSERT INTO pokemon_catalog(pokemon_id,source_version,name) VALUES (?,'test',?)").run(key,name);
  const p={...draft(),minRosterSize:1,maxRosterSize:2,salaryCap:10};
  const saved=await mutateSetup(db,league,owner,p);assert.equal(saved.status,200);
  const g=await mutateSetup(db,league,owner,{action:'generate-fixtures',seasonId:p.seasonId,revision:saved.body.revision,cycles:1});assert.equal(g.status,200);
  const send=(action,revision,extra={})=>mutateSetup(db,league,owner,{action,seasonId:p.seasonId,revision,...extra});
  assert.equal((await send('activate',g.body.revision,{confirm:true,startDate:'2027-01-10'})).status,400);
  assert.equal((await send('save-board',g.body.revision,{board:'Pikachu\t5\tTeam A\nPikachu\t5\tTeam B'})).status,400);
  assert.equal((await send('save-board',g.body.revision,{board:'InventedMon\t5\tTeam A'})).status,400);
  const incomplete=await send('save-board',g.body.revision,{board:'Pikachu\t5\tTeam A\nEevee\t6\t'});assert.equal(incomplete.status,200);
  assert.equal((await loadSetup(db,league,owner)).body.readiness.activationAvailable,false);
  assert.equal((await send('activate',incomplete.body.revision,{confirm:true,startDate:'2027-01-10'})).status,409);
  const complete=await send('save-board',incomplete.body.revision,{board:'Pokemon\tPoints\tFranchise\nPikachu\t5\tTeam A\nEevee\t6\tTeam B\nMew\t8\t'});
  assert.equal(complete.status,200);assert.equal((await loadSetup(db,league,owner)).body.readiness.activationAvailable,true);
  assert.equal((await send('activate',complete.body.revision,{confirm:true,startDate:'2027-02-30'})).status,400);
  assert.equal((await mutateSetup(db,league,other,{action:'activate',seasonId:p.seasonId,revision:complete.body.revision,confirm:true,startDate:'2027-01-10'})).status,404);
  const published=await send('activate',complete.body.revision,{confirm:true,startDate:'2027-01-10'});assert.equal(published.status,200,JSON.stringify(published.body));
  const row=d.prepare("SELECT status,data FROM league_seasons WHERE id=?").get(p.seasonId),data=JSON.parse(row.data);
  assert.equal(row.status,'active');assert.equal(data.settings.seasonStartDate,'2027-01-10');assert.equal(data.settings.fixture.rounds.length,1);
  assert.equal(data.settings.rosters['Team A'][0].name,'Pikachu');assert.equal(data.settings.freeAgency.mons.length,3);
  assert.equal(d.prepare("SELECT count(*) n FROM league_season_memberships WHERE league_id=? AND status='participating'").get(league).n,2);
  assert.equal((await loadPilotLeagueRules(db,owner,email,league)).body.status,'configured');
  assert.equal((await send('activate',complete.body.revision,{confirm:true,startDate:'2027-01-10'})).status,409);
  assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.d.close();}
});

test('conference scheduling covers intra- and inter-conference pairs with no double-booked teams',()=>{
 for(const size of [2,3,4,6])for(const cycles of [1,2]){
  const teams=Array.from({length:size*2},(_,i)=>({name:'Team '+i,conference:i<size?'North':'South'}));
  const rounds=generateConferenceFixtures(teams,cycles),pairs=new Map(),group=new Map(teams.map(t=>[t.name,t.conference]));
  assert.equal(rounds.length,(size%2?size:size-1)*cycles+size);
  for(const round of rounds){
   const seen=new Set();
   for(const {home,away} of round.matches){assert.ok(!seen.has(home)&&!seen.has(away)&&home!==away);seen.add(home);seen.add(away);const key=[home,away].sort().join('|');pairs.set(key,(pairs.get(key)||0)+1);}
  }
  for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){const a=teams[i].name,b=teams[j].name;assert.equal(pairs.get([a,b].sort().join('|')),group.get(a)===group.get(b)?cycles:1);}
 }
 assert.throws(()=>generateConferenceFixtures([{name:'A1',conference:'North'},{name:'A2',conference:'North'},{name:'A3',conference:'North'},{name:'B1',conference:'South'}]),/equal/);
});
test('conference draft becomes stale if a conference changes',async()=>{
 const f=await fixture();try{
  const {db,d,league,owner}=f,p=draft();
  const saved=await mutateSetup(db,league,owner,p);assert.equal(saved.status,200);
  const ids=[];
  for(let i=0;i<4;i++){const requestId=id();ids.push(requestId);assert.equal((await mutateSetup(db,league,owner,{action:'add-franchise',requestId,name:'Team '+i,conference:i<2?'North':'South'})).status,201);}
  const result=await mutateSetup(db,league,owner,{action:'generate-fixtures',seasonId:p.seasonId,revision:saved.body.revision,cycles:2,format:'conference'});
  assert.equal(result.status,200,JSON.stringify(result.body));
  const ready=(await loadSetup(db,league,owner)).body.draft;assert.equal(ready.fixture.format,'conference');assert.equal(ready.fixture.rounds.length,4);
  d.prepare('UPDATE franchises SET conference=? WHERE id=? AND league_id=?').run('South',ids[0],league);
  assert.equal((await loadSetup(db,league,owner)).body.draft.fixture.status,'stale');
 }finally{f.d.close();}
});

test('season history retains frozen and legacy metadata without private data or cross-league access',async()=>{
 const f=await fixture();try{
  const {db,d,league,owner,other,email,foreign}=f;
  const old=id(),draftId=id(),legacy=id(),foreignId=id();
  for(const [sid,l,key,name,status] of [[old,league,'1','First season','archived'],[draftId,league,'2','Future season','draft'],[foreignId,foreign,'1','Private league history','archived']])d.prepare('INSERT INTO league_seasons(id,league_id,season_key,name,status,data) VALUES (?,?,?,?,?,?)').run(sid,l,key,name,status,JSON.stringify({secret:'private'}));
  d.prepare('INSERT INTO sbl_season_frozen_snapshots(season_id,league_id,season_key,season_name,season_state) VALUES (?,?,?,?,?)').run(old,league,'1','First season',JSON.stringify({secret:'frozen private'}));
  d.prepare('INSERT INTO sbl_legacy_seasons(id,league_id,name,season_label,franchise_snapshot) VALUES (?,?,?,?,?)').run(legacy,league,'Legacy season','0',JSON.stringify([{secret:'legacy private'}]));
  const {loadSeasonHistory}=await import('../worker/lamina-season-history.mjs');
  const history=await loadSeasonHistory(db,owner,email,league);
  assert.equal(history.status,200);assert.equal(history.body.seasons.length,1);assert.equal(history.body.seasons[0].id,old);assert.equal(history.body.seasons[0].snapshotAvailable,true);
  assert.equal(history.body.legacy.length,1);assert.equal(history.body.legacy[0].id,legacy);
  assert.doesNotMatch(JSON.stringify(history.body),/private|Future season|Private league history/);
  assert.equal((await loadSeasonHistory(db,other,'other@example.test',league)).status,404);
 }finally{f.d.close();}
});

test('season closure blocks unfinished competition and preserves the old season before creating the next',async()=>{
 const f=await fixture();try{
  const {db,d,league,owner,other,email}=f;
  const {closeSeason}=await import('../worker/lamina-season-rollover.mjs');
  const {loadSeasonHistory}=await import('../worker/lamina-season-history.mjs');
  const a=id(),b=id();
  for(const [requestId,name] of [[a,'Team A'],[b,'Team B']])assert.equal((await mutateSetup(db,league,owner,{action:'add-franchise',requestId,name})).status,201);
  const p=draft(),saved=await mutateSetup(db,league,owner,p);assert.equal(saved.status,200);
  const snapshot={settings:{fixture:{rounds:[{week:'1',matches:[{home:'Team A',away:'Team B'}]}]},laminaMvpClosedAt:'2026-12-18',rosters:{'Team A':[],'Team B':[]}}};
  d.prepare("UPDATE league_seasons SET status='active',data=? WHERE id=? AND league_id=?").run(JSON.stringify(snapshot),p.seasonId,league);
  const ladderLoader=async()=>({status:200,body:{season:{id:p.seasonId},partialReplayIndex:false,playedMatches:1,unverifiedMatches:0,groups:[{name:'League',standings:[{team:'Team A',rank:1,games:1,wins:1,losses:0,differential:2},{team:'Team B',rank:2,games:1,wins:0,losses:1,differential:-2}]}]}});
  const payload={action:'close-season',seasonId:p.seasonId,confirm:true};
  assert.equal((await closeSeason(db,league,other,payload,{ladderLoader})).status,404);
  assert.equal((await mutateSetup(db,league,owner,draft())).status,409);
  const incomplete=async()=>({status:200,body:{season:{id:p.seasonId},partialReplayIndex:false,playedMatches:0,unverifiedMatches:1}});
  assert.equal((await closeSeason(db,league,owner,payload,{ladderLoader:incomplete})).status,409);
  assert.equal(d.prepare('SELECT count(*) n FROM sbl_season_frozen_snapshots').get().n,0);
  const old=d.prepare('SELECT data FROM league_seasons WHERE id=?').get(p.seasonId).data;
  const closed=await closeSeason(db,league,owner,payload,{ladderLoader});assert.equal(closed.status,200,JSON.stringify(closed.body));
  assert.equal(d.prepare('SELECT status FROM league_seasons WHERE id=?').get(p.seasonId).status,'archived');
  assert.equal(d.prepare('SELECT data FROM league_seasons WHERE id=?').get(p.seasonId).data,old);
  const frozen=d.prepare('SELECT * FROM sbl_season_frozen_snapshots WHERE season_id=?').get(p.seasonId);assert.ok(frozen);assert.equal(JSON.parse(frozen.franchise_definitions).length,2);assert.equal(JSON.parse(frozen.effective_trade_rules).salary_cap,120);
  assert.equal((await closeSeason(db,league,owner,payload,{ladderLoader})).status,409);
  const history=await loadSeasonHistory(db,owner,email,league);assert.equal(history.body.seasons[0].summary.groups[0].teams[0].team,'Team A');assert.equal(history.body.seasons[0].summary.champion,null);
  assert.equal((await loadSetup(db,league,owner)).body.suggestedName,'Season 2');
  const next={...draft(),name:'Season 2'};assert.equal((await mutateSetup(db,league,owner,next)).status,200);
  const second=d.prepare('SELECT season_key,status FROM league_seasons WHERE id=?').get(next.seasonId);
  assert.equal(second.season_key,'2');assert.equal(second.status,'draft');
  assert.equal(d.prepare('SELECT data FROM league_seasons WHERE id=?').get(p.seasonId).data,old);
  assert.equal(d.prepare('SELECT count(*) n FROM sbl_season_frozen_snapshots').get().n,1);
  assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.d.close();}
});
test('archive validation blocks queued movements, incomplete finals and partial replay evidence',async()=>{
 const {validateSeasonClosure}=await import('../worker/lamina-season-rollover.mjs');
 const base={settings:{fixture:{rounds:[{week:'1',matches:[{home:'A',away:'B'}]}]}}};
 const verified={partialReplayIndex:false,playedMatches:1,unverifiedMatches:0};
 assert.equal(validateSeasonClosure(base,verified).matchCount,1);
 assert.throws(()=>validateSeasonClosure(base,{...verified,partialReplayIndex:true}),/verified results/);
 const pending=structuredClone(base);pending.settings.laminaPendingMovements=[{id:'x',effectiveAt:'2027-01-01',kind:'manual_trade',operations:[]}];assert.throws(()=>validateSeasonClosure(pending,verified),/scheduled trades/);
 const finals=structuredClone(base);finals.settings.laminaFinalsConfig={mainDraw:2};assert.throws(()=>validateSeasonClosure(finals,verified),/finals/);
});
