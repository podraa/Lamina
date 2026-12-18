import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {captureUtility,projectUtility,projectPrepUtility} from '../worker/lamina-utility-projection.mjs';
const raw=lines=>({log:['|gen|9','|gametype|singles','|poke|p1|Mew','|poke|p1|Slowbro','|poke|p2|Mew','|switch|p1a: A|Mew|100/100','|switch|p2a: B|Mew|100/100',...lines].join('\n')});
const evidence=()=>captureUtility(raw(['|turn|1','|move|p1a: A|Stealth Rock|p2a: B','|-sidestart|p2: B|Stealth Rock','|turn|2','|move|p1a: A|U-turn|p2a: B','|switch|p1a: C|Slowbro|100/100|[from] U-turn']));
const teams={p1:'A',p2:'B'};
const setup=()=>{const pokemon=[{species:'Mew',formId:'mew',franchiseName:'A',sentInGames:1,games:1},{species:'Slowbro',formId:'slowbro',franchiseName:'A',sentInGames:1,games:1},{species:'Mew',formId:'mew',franchiseName:'B',sentInGames:1,games:1}];return {pokemon,identity:(s,n)=>pokemon.find(m=>m.franchiseName===teams[s]&&m.species===n)||null};};
const health=(direction,category,effect,sourceTeam,sourceFormId,targetTeam,targetFormId,amount)=>({direction,category,effect,sourceTeam,sourceFormId,targetTeam,targetFormId,amount});
test('confirmed placement and completed pivot belong to departing actor, never same-species opponent',()=>{
 const {pokemon,identity}=setup(),utility=evidence();assert.equal(utility.version,2);
 const projected=projectUtility({utilityEvidence:utility},pokemon,teams,identity,null);
 assert.equal(pokemon[0].utility.hazardsSet.value,1);assert.ok(pokemon[0].utility.hazardsSet.known);
 assert.equal(pokemon[0].utility.completedPivots.moves['U-turn'],1);
 assert.deepEqual(pokemon[2].utility.completedPivots,{value:0,known:true,moves:{}});
 assert.equal(projected.teams[0].metrics.hazardsSet.value,1);
});
test('ambiguous hazard placement, historic missing log and unresolved identity cannot rank as zero',()=>{
 const {pokemon,identity}=setup(),utility=captureUtility(raw(['|-sidestart|p2: B|Spikes']));
 const v=projectUtility({utilityEvidence:utility},pokemon,teams,identity,null);
 assert.equal(v.teams[0].metrics.hazardsSet.unallocated,1);
 assert.equal(pokemon[0].utility.hazardsSet.known,false);
 projectUtility({},pokemon,teams,identity,null);
 assert.equal(pokemon[0].utility.completedPivots.known,false);
 projectUtility({utilityEvidence:evidence()},pokemon,teams,()=>null,null);
 assert.equal(pokemon[0].utility.completedPivots.known,false);
});
test('legacy HP ledger separates ally healing, self recovery, hazard and status sources from unknown amounts',()=>{
 const {pokemon,identity}=setup();
 const rows=[health('healing','Team support','Wish','A','mew','A','slowbro',42),health('healing','Recovery move','Roost','A','mew','A','mew',18),health('damage','Entry hazard','Stealth Rock','A','mew','B','mew',25),health('damage','Status','Burn','A','mew','B','mew',6),health('damage','Residual move','Leech Seed','A','mew','B','mew',10),health('damage','HP expenditure','Substitute','A','mew','A','mew',25)];
 const record={hpFlow:{unknownEvents:0,rows:rows.map(r=>({...r,targetSide:r.targetTeam==='A'?'p1':'p2'}))}};
 projectUtility(record,pokemon,teams,identity,{rows});
 for(const [key,value] of Object.entries({allyHealing:42,selfHealing:18,hazardDamage:25,statusDamage:6,otherDamage:10})){assert.equal(pokemon[0].utility[key].value,value);assert.equal(pokemon[0].utility[key].known,true);}
 assert.equal(pokemon[0].utility.hazardsSet.known,false);
 rows.push(health('healing','Team support','Wish',null,null,'A','slowbro',12));
 const result=projectUtility(record,pokemon,teams,identity,{rows});
 assert.equal(result.teams[0].metrics.allyHealing.unallocated,12);assert.equal(pokemon[0].utility.allyHealing.known,false);
});
test('Prep gets only three observed measures; does not expose sources or raw logs',()=>{
 const {pokemon,identity}=setup();const v=projectPrepUtility({utilityEvidence:evidence()},pokemon,teams,identity);
 assert.deepEqual(Object.keys(pokemon[0].utility),['completedPivots','hazardsSet','allyHealing']);
 assert.equal(v[0].metrics.completedPivots.value,1);assert.equal(pokemon[0].utility.completedPivots.value,1);
});
test('front end ranks only complete entered samples and preserves partial positive values',()=>{
 const window={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),{window});
 const {pokemon,identity}=setup();projectUtility({utilityEvidence:evidence()},pokemon,teams,identity,null);
 const g={id:'one',teams:['A','B'],pokemon},q={formId:'mew',teams:['A']},ui=window.LaminaStatsUI;
 assert.equal(ui.utilityRanks([g],'completedPivots',1).length,1);
 assert.equal(ui.utilityRanks([g],'completedPivots',3).length,0);
 const historic={...g,id:'two',pokemon:pokemon.map(({utility,...m})=>m)};
 assert.equal(ui.utilityRanks([g,historic],'completedPivots',1).length,0);
 assert.equal(ui.utilitySummary([g,historic],q,'completedPivots').value,1);
});
