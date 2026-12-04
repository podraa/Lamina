import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {formId,projectReplayFacts,readSeasonReplayInputs,handlePilotReplayFacts} from '../worker/lamina-replay-facts.mjs';
import {reconcileReplayRows,fixtureReplayRows} from '../worker/lamina-replay-index.mjs';

const aliases=[
 {showdownUsername:'Alpha V',franchiseId:'teamA',franchiseName:'Azure'},
 {showdownUsername:'Beta V',franchiseId:'teamB',franchiseName:'Crimson'}
];
const replay=id=>({replayId:id,replayData:JSON.stringify({
 players:{p1:'Alpha V',p2:'Beta V'},winner:'Alpha V',
 teamRoster:{p1:['Charizard','Gengar'],p2:['Greninja','Clodsire']},
 mons:{
  base:{side:'p1',species:'Charizard',kills:1,deaths:0,damageDealt:17},
  mega:{side:'p1',species:'Charizard-Mega-X',kills:2,deaths:0,damageDealt:77},
  gengar:{side:'p1',species:'Gengar',kills:0,deaths:1,appearances:1,damageDealt:0},
  gren:{side:'p2',species:'Greninja',kills:1,deaths:1,damageDealt:28},
  clod:{side:'p2',species:'Clodsire',kills:0,deaths:1,damageDealt:9}
 }
})});
test('canonical form IDs distinguish exact Mega and normal species',()=>{
 assert.equal(formId('Mega Charizard X'),'charizard-mega-x');
 assert.equal(formId('Charizard-Mega-X'),'charizard-mega-x');
 assert.equal(formId('Charizard'),'charizard');
 assert.equal(formId('Mega Absol Z'),'absol-mega-z');
 assert.equal(formId('Kyogre-Primal'),'kyogre-primal');
 assert.equal(formId('Primal Kyogre'),'kyogre-primal');
 assert.equal(formId('Nidoran♀'),'nidoran-f');
 assert.equal(formId('Nidoran♂'),'nidoran-m');
});
test('Mega becomes one credited form, brought Pokémon receive one game, K/D zero denominator is null',()=>{
 const p=projectReplayFacts([replay('gen9-001')],aliases);
 assert.equal(p.replaysAttributed,1);
 const a=p.pokemon.filter(x=>x.franchiseId==='teamA');
 assert.equal(a.length,2);
 const m=a.find(x=>x.formId==='charizard-mega-x');
 assert.equal(m.games,1);assert.equal(m.kills,3);assert.equal(m.damageDealt,94);assert.equal(m.deaths,0);
 assert.equal(m.kdRatio,null);
 assert.ok(!a.some(x=>x.formId==='charizard'));
 assert.equal(a.find(x=>x.formId==='gengar').games,1);
 assert.ok(!JSON.stringify(p).includes('Alpha V'));
});
test('duplicate replay IDs do not double count and missing identity does not use franchise-name guesses',()=>{
 const p=projectReplayFacts([replay('gen9-001'),replay('gen9-001')],aliases);
 assert.equal(p.replaysInspected,1);
 assert.equal(p.pokemon.find(x=>x.formId==='charizard-mega-x').kills,3);
 const missing=projectReplayFacts([replay('gen9-002')],[]);
 assert.equal(missing.replaysAttributed,0);
 assert.equal(missing.unattributedReplays,1);
 assert.deepEqual(missing.pokemon,[]);
});
test('two replay records aggregate games and stats, not raw participant identity',()=>{
 const p=projectReplayFacts([replay('gen9-001'),replay('gen9-002')],aliases);
 const mon=p.pokemon.find(x=>x.formId==='charizard-mega-x');
 assert.equal(mon.games,2);assert.equal(mon.kills,6);assert.equal(mon.deaths,0);
 assert.equal(p.replaysAttributed,2);
 assert.ok(p.pokemon.every(x=>typeof x.franchiseId==='string'&&!('userId' in x)));
});
test('missing teamRoster or unreadable parser output has explicit partial provenance',()=>{
 const partial=replay('gen9-003'),p=JSON.parse(partial.replayData);
 delete p.teamRoster;
 partial.replayData=JSON.stringify(p);
 const report=projectReplayFacts([partial],aliases);
 assert.equal(report.status,'partial');
 assert.equal(report.partialSideRosters,2);
 const g=report.pokemon.find(x=>x.formId==='gengar');
 assert.equal(g.games,1); // Parser reported one observed appearance.
});
test('signed-out, off-pilot, invalid-league, unsupported method are denied before any D1 queries',async()=>{
 const db={prepare(){throw Error('DB access before authentication!');}};
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'pilot@example.test'};
 const url='https://staging.example.test/api/pilot/replay-facts/4c8706ad-7046-4b6e-8261-b51101766e42';
 assert.equal((await handlePilotReplayFacts(new Request(url),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotReplayFacts(new Request(url,{method:'POST'}),env,{},async()=>null)).status,405);
 assert.equal((await handlePilotReplayFacts(new Request(url.replace(/4c8706ad-7046-4b6e-8261-b51101766e42/,'wrong')),env,{},async()=>null)).status,400);
 assert.equal((await handlePilotReplayFacts(new Request(url),env,{},async()=>({session:{id:'ok'},user:{id:'any',email:'outsider@example.test'}}))).status,403);
});
test('database read inputs are season-scoped, deduplicated and resolve only active league aliases',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE showdown_account_aliases(league_id TEXT,user_id TEXT,showdown_username TEXT);
 CREATE TABLE franchise_assignments(league_id TEXT,user_id TEXT,franchise_id TEXT,status TEXT);
 CREATE TABLE franchises(league_id TEXT,id TEXT,name TEXT,status TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,user_id TEXT,season_id TEXT,status TEXT);`);
 const league='league-1',season='season-1';
 sqlite.prepare('INSERT INTO league_replays VALUES (?,?,?,?)').run(league,season,'replay-1','{}');
 sqlite.prepare('INSERT INTO replays VALUES (?,?,?,?)').run(league,season,'replay-1',replay('replay-1').replayData);
 sqlite.prepare('INSERT INTO replays VALUES (?,?,?,?)').run('other-league',season,'other-replay',replay('other-replay').replayData);
 sqlite.prepare('INSERT INTO showdown_account_aliases VALUES (?,?,?)').run(league,'user-1','Alpha V');
 sqlite.prepare('INSERT INTO showdown_account_aliases VALUES (?,?,?)').run('other-league','user-2','Alpha V');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?)').run(league,'user-1','teamA','active');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?)').run('other-league','user-2','otherTeam','active');
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(league,'teamA','Azure','active');
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run('other-league','otherTeam','Impostor','active');
 sqlite.prepare('INSERT INTO league_members VALUES (?,?,?)').run(league,'user-1','active');
 sqlite.prepare('INSERT INTO league_members VALUES (?,?,?)').run('other-league','user-2','active');
 sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(league,'user-1',season,'participating');
 sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run('other-league','user-2',season,'participating');
 const db={prepare(sql){return{bind(...args){const stmt=sqlite.prepare(sql);return{async all(){return{results:stmt.all(...args)}}};}};}};
 const result=await readSeasonReplayInputs(db,league,season);
 assert.equal(result.rows.length,1);
 assert.ok(JSON.parse(result.rows[0].replayData).players);
 assert.deepEqual(result.aliases.map(a=>[a.franchiseId,a.franchiseName]),[['teamA','Azure']]);
});
test('new Worker depends on processed replay data; not Supabase or a second upload parser',()=>{
 const js=readFileSync(new URL('../worker/lamina-replay-facts.mjs',import.meta.url),'utf8');
 const index=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 const ladder=readFileSync(new URL('../worker/lamina-ladder.mjs',import.meta.url),'utf8');
 const replayIndex=readFileSync(new URL('../worker/lamina-replay-index.mjs',import.meta.url),'utf8');
 assert.match(js,/readReplayIndex/);
 assert.match(replayIndex,/SELECT replay_id AS replayId,replay_data AS replayData/);
 assert.match(js,/showdown_account_aliases/);
 assert.match(js,/franchise_assignments/);
 assert.match(index,/handlePilotReplayFacts/);
 assert.match(ladder,/readSeasonReplayInputs/);
 const browser=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 assert.match(browser,/replayPerformance/);
 assert.match(browser,/Your season performance/);
 assert.match(browser,/LaminaStatsUI\.render/);
 assert.doesNotMatch(js,/supabase|fetch\s*\(\s*'https:|eval\s*\(/i);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-replay-facts.mjs',import.meta.url).pathname]);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-ladder.mjs',import.meta.url).pathname]);
});

test('scouting uses per-replay observed moves and canonical Mega identity without raw participant names',()=>{const a=replay('gen9-001'),b=JSON.parse(a.replayData);b.mons.base.moves={Flamethrower:2};b.mons.mega.moves={Flamethrower:1,'Dragon Claw':2};a.replayData=JSON.stringify(b);const s=projectReplayFacts([a,a],aliases,{scouting:true});const m=s.pokemon.find(x=>x.formId==='charizard-mega-x');assert.deepEqual(m.observedMoves.find(x=>x.name==='Flamethrower'),{name:'Flamethrower',uses:3,games:1});assert.equal(s.history.length,1);assert.equal(s.history[0].winner,'Azure');assert.ok(!JSON.stringify(s).includes('Alpha V'));});

test('shared replay index prefers processed records, deduplicates and surfaces conflicting facts',()=>{
 const first=replay('same'),v=JSON.parse(first.replayData);
 const fallback=reconcileReplayRows([{replayId:'same',replayData:'{}'}],[first]);
 assert.equal(fallback.entries.length,1);assert.equal(fallback.entries[0].source,'replays');assert.equal(fallback.conflictIds.length,0);
 const copy=reconcileReplayRows([first],[{replayId:'same',replayData:JSON.stringify({...v,players:{p2:v.players.p2,p1:v.players.p1}})}]);
 assert.equal(copy.entries.length,1);assert.equal(copy.conflictIds.length,0);
 const conflict=reconcileReplayRows([first],[{replayId:'same',replayData:JSON.stringify({...v,winner:'Beta V'})}]);
 assert.deepEqual(conflict.conflictIds,['same']);assert.equal(conflict.entries[0].conflict,true);
 assert.equal(fixtureReplayRows(fallback)[0].p1,'Alpha V');
 assert.deepEqual(reconcileReplayRows([first,first],[]).conflictIds,['same']);
});
