import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {formId,projectReplayFacts,handlePilotReplayFacts} from '../worker/lamina-replay-facts.mjs';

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
test('new Worker depends on processed replay data; not Supabase or a second upload parser',()=>{
 const js=readFileSync(new URL('../worker/lamina-replay-facts.mjs',import.meta.url),'utf8');
 const index=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 const ladder=readFileSync(new URL('../worker/lamina-ladder.mjs',import.meta.url),'utf8');
 assert.match(js,/SELECT replay_id AS replayId,replay_data AS replayData/);
 assert.match(js,/showdown_account_aliases/);
 assert.match(js,/franchise_assignments/);
 assert.match(index,/handlePilotReplayFacts/);
 assert.match(ladder,/readSeasonReplayInputs/);
 assert.doesNotMatch(js,/supabase|fetch\s*\(\s*'https:|eval\s*\(/i);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-replay-facts.mjs',import.meta.url).pathname]);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-ladder.mjs',import.meta.url).pathname]);
});
