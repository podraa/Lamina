import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {projectReplayFacts} from '../worker/lamina-replay-facts.mjs';
const ctx={window:{}};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-scouting.js',import.meta.url),'utf8'),ctx);
const {summarize,battleSets}=ctx.window.SBL.laminaScouting;
const aliases=[{showdownUsername:'Alpha',franchiseId:'a',franchiseName:'Azure'},{showdownUsername:'Beta',franchiseId:'b',franchiseName:'Crimson'}];
const six=['Mew','Pikachu','Ditto','Gengar','Alakazam','Machamp'];
function replay(id,{preview=true,items=true,ability=true}={}){
 const a={side:'p1',species:'Mew',sentOut:1,moves:{'Knock Off':2},...(items?{confirmedItems:{Leftovers:1}}:{})};
 const b={side:'p2',species:'Mew',sentOut:1,moves:{Psychic:1},confirmedItems:{'Choice Scarf':1}};
 return {replayId:id,replayData:JSON.stringify({parserVersion:9,players:{p1:'Alpha',p2:'Beta'},winner:'Alpha',week:'1',teamRoster:preview?{p1:six,p2:six}:{},mons:{a,b},...(ability?{abilityEvidence:{limited:false,events:[{side:'p1',pokemon:'Mew',kind:'revealed',ability:'Synchronize'},{side:'p2',pokemon:'Mew',kind:'revealed',ability:'Synchronize'}]}}:{}),private:'SECRET'})};
}
test('same form on opposite sides stays distinct with battle-level evidence',()=>{
 const p=projectReplayFacts([replay('gen9-test-1'),replay('gen9-test-2',{preview:false,items:false,ability:false})],aliases,{scouting:true});
 assert.equal(p.scoutingGames.length,2);assert.ok(!JSON.stringify(p.scoutingGames).includes('SECRET'));
 const a=summarize(p,'a','mew'),b=summarize(p,'b','mew');
 assert.equal(a.brought,1);assert.equal(a.previewCovered,1);assert.equal(a.entered,2);
 assert.equal(a.moveCovered,2);assert.equal(a.moves[0].name,'Knock Off');assert.equal(a.moves[0].games,2);assert.equal(a.moves[0].uses,4);
 assert.equal(a.itemCovered,1);assert.equal(a.items[0].name,'Leftovers');assert.equal(a.abilityCovered,1);
 assert.equal(b.items[0].name,'Choice Scarf');assert.equal(b.moves[0].name,'Psychic');
 assert.equal(summarize(p,'a','pikachu').entered,0);
 assert.equal(summarize(null,'a','mew').available,false);
 assert.equal(projectReplayFacts([replay('gen9-test-1')],aliases).scoutingGames,undefined);
});
test('bounded scouting projection explicitly flags truncated evidence',()=>{
 const p=projectReplayFacts(Array.from({length:301},(_,i)=>replay('gen9-test-'+i)),aliases,{scouting:true});
 assert.equal(p.scoutingGames.length,300);assert.equal(p.scoutingLimited,true);assert.equal(summarize(p,'a','mew').partial,true);
});

test('battle sets retain each battle and do not substitute opposing items or absent evidence',()=>{const p=projectReplayFacts([replay('gen9-test-1'),replay('gen9-test-2',{items:false,ability:false})],aliases,{scouting:true});const a=battleSets(p,'a','mew');assert.equal(a.length,2);assert.equal(a.find(x=>x.id==='gen9-test-1').items[0],'Leftovers');assert.equal(a.find(x=>x.id==='gen9-test-2').items,null);assert.equal(battleSets(p,'b','mew')[0].items[0],'Choice Scarf');});

test('current Prep episode never combines an earlier acquisition or unresolved evidence',()=>{
 const ownership={status:'derived',episodeId:'new',basis:'dated_acquisition',startWeek:3},record=(id,name)=>({formId:'mew',species:'Mew',brought:true,entered:true,moves:[{name,uses:2}],items:[],abilities:[],ownership:id?{status:'derived',episodeId:id}:{status:'unknown',episodeId:null}});
 const g=(id,week,records)=>({id,week:String(week),lineups:[{franchiseId:'a',previewComplete:true,records}]});
 const p={status:'projected',prepOwnership:{current:[{franchiseId:'a',formId:'mew',ownership}],partial:false},scoutingGames:[g('old',1,[record('old','Psychic')]),g('new',3,[record('new','Shadow Ball')]),g('unclear',4,[record(null,'Knock Off')]),g('absent',5,[])]};
 const result=ctx.window.SBL.laminaScouting.currentEpisode(p,'a','mew');
 assert.equal(result.status,'derived');assert.equal(result.summary.brought,1);assert.equal(result.summary.replays,2);assert.equal(result.summary.moves[0].name,'Shadow Ball');assert.equal(result.summary.moves.length,1);assert.equal(result.earlier,1);assert.equal(result.unknown,1);assert.equal(result.summary.partial,true);assert.equal(result.battles.length,1);assert.equal(result.history.length,2);
 assert.equal(summarize(p,'a','mew').brought,3);
 assert.equal(ctx.window.SBL.laminaScouting.currentEpisode({...p,prepOwnership:undefined},'a','mew').summary,null);
});
test('ownership metadata is opt-in and only the scouting projection receives it',()=>{
 const row=replay('gen9-identity');
 const ordinary=projectReplayFacts([row],aliases,{scouting:true});
 const enriched=projectReplayFacts([row],aliases,{scouting:true,episodeFor:(f,id,w)=>({status:'derived',episodeId:f.franchiseId+'|'+id+'|'+w})});
 assert.equal(ordinary.scoutingGames[0].lineups[0].records[0].ownership,undefined);
 assert.deepEqual(enriched.pokemon,ordinary.pokemon);
 assert.ok(enriched.scoutingGames[0].lineups[0].records.every(r=>r.ownership?.episodeId.startsWith('a|')));
});

test('ownership without a scouting payload cannot become zero battles',()=>{const current=[{franchiseId:'a',formId:'mew',ownership:{status:'derived',episodeId:'initial',startWeek:1}}];const result=ctx.window.SBL.laminaScouting.currentEpisode({prepOwnership:{current}},'a','mew');assert.equal(result.summary.available,false);});

test('Prep lead evidence uses explicit first send-outs and never preview order or switch counts',()=>{
 const row=(id,lead,other=0)=>{const v=replay(id),d=JSON.parse(v.replayData);if(lead!==undefined)d.mons.a.leads=lead;d.mons.b.leads=other;d.mons.c={side:'p1',species:'Pikachu',sentOut:1,leads:0,moves:{}};return {...v,replayData:JSON.stringify(d)};};
 const rows=[row('gen9-lead-1',1,1),row('gen9-lead-2',undefined,1),row('gen9-lead-3',0,1)];
 const plain=projectReplayFacts(rows,aliases,{scouting:true}),prep=projectReplayFacts(rows,aliases,{scouting:true,episodeFor:(f,id)=>({status:'derived',episodeId:f.franchiseId+'|'+id})});
 assert.deepEqual(prep.pokemon,plain.pokemon);
 assert.equal(plain.scoutingGames[0].lineups[0].leads,undefined);
 assert.deepEqual(prep.scoutingGames[0].lineups[0].leads,[{formId:'mew',species:'Mew'}]);
 assert.equal(prep.scoutingGames[1].lineups[0].leads,null);
 assert.equal(prep.scoutingGames[2].lineups[0].leads,null);
 const tally=ctx.window.SBL.laminaScouting.recordedLeads(prep,'a');
 assert.equal(tally.battles,3);assert.equal(tally.known,1);assert.equal(tally.unknown,2);
 assert.equal(tally.rows[0].species,'Mew');assert.equal(tally.rows[0].count,1);
 assert.equal(ctx.window.SBL.laminaScouting.recordedLeads(prep,'b').known,3);
 assert.equal(ctx.window.SBL.laminaScouting.recordedLeads(null,'a').available,false);
 const duplicate={...prep,scoutingGames:[...prep.scoutingGames,prep.scoutingGames[0]]};
 assert.equal(ctx.window.SBL.laminaScouting.recordedLeads(duplicate,'a').battles,3);
});
test('Prep lead evidence retains multiple explicitly recorded opening Pokémon',()=>{
 const v=replay('gen9-lead-double'),d=JSON.parse(v.replayData);d.mons.a.leads=1;d.mons.c={side:'p1',species:'Pikachu',sentOut:1,leads:1,moves:{}};
 const p=projectReplayFacts([{...v,replayData:JSON.stringify(d)}],aliases,{scouting:true,episodeFor:(f,id)=>({status:'derived',episodeId:f.franchiseId+'|'+id})});
 const tally=ctx.window.SBL.laminaScouting.recordedLeads(p,'a');assert.equal(tally.known,1);assert.equal(tally.rows.length,2);assert.ok(tally.rows.every(r=>r.count===1));
});
