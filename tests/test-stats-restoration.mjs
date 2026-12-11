import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {projectReplayFacts,formId} from '../worker/lamina-replay-facts.mjs';
import {buildStatsDetail,luckScore,projectAuditEvent,publicStatsDetail} from '../worker/lamina-stats-detail.mjs';
const source=readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8');
const sandbox={window:{}};vm.runInNewContext(source,sandbox);
const {aggregate,aggregateLuck,rankMisc,definitions}=sandbox.window.LaminaStatsUI;
const aliases=[{showdownUsername:'Alpha V',franchiseId:'a',franchiseName:'Azure'},{showdownUsername:'Beta V',franchiseId:'b',franchiseName:'Crimson'}];
const resolve=rows=>new Map(rows.map(x=>[x.showdownUsername.toLowerCase().replace(/[^a-z0-9]/g,''),x]));
const replay=(id,week='1')=>({replayId:id,replayData:JSON.stringify({
 parserVersion:9,players:{p1:'Alpha V',p2:'Beta V'},winner:'Alpha V',week,format:'gen9ou',uploadtime:123,
 teamRoster:{p1:['Charizard','Mew'],p2:['Gengar']},
 mons:{a:{side:'p1',species:'Charizard-Mega-X',kills:2,deaths:0,damageDealt:100,directDamage:70,indirectDamage:30,damageTaken:40,assistLog:[{turn:4,victim:'Gengar',damageAtRemoval:8,private:'SECRET'}]},b:{side:'p2',species:'Gengar',kills:0,deaths:1,directDamage:40,indirectDamage:0,damageDealt:40}},
 luck:{p1:{critLuck:3,secondaryLuck:-1,crits:1},p2:{moveDodgeLuck:2}},
 luckPokemon:{'p1|charizard':{species:'Charizard-Mega-X',critLuck:3,flinches:1}},
 misc:{moveUses:{tackle:4},misses:{tackle:1},firstBloodWon:{pokemon:'Charizard-Mega-X',won:true},longestBattle:10,pokemon:{'p1|a':{species:'Charizard-Mega-X',downs:2,fallen:0}},closers:[{pokemon:'Charizard-Mega-X'}]},
 secret:'SECRET'
})});
const plain=x=>JSON.parse(JSON.stringify(x));
test('damage semantics match legacy and modern parser versions; missing split stays unknown',()=>{
 const r=replay('gen9-test-1'),modern=projectReplayFacts([r],aliases).pokemon.find(x=>x.formId==='charizard-mega-x');
 assert.equal(modern.damageDealt,100);assert.equal(modern.directDamage,70);assert.equal(modern.indirectDamage,30);assert.equal(modern.games,1);assert.equal(modern.assists,1);
 const raw=JSON.parse(r.replayData);raw.parserVersion=2;r.replayData=JSON.stringify(raw);
 const old=projectReplayFacts([r],aliases).pokemon.find(x=>x.formId==='charizard-mega-x');
 assert.equal(old.directDamage,100);assert.equal(old.indirectDamage,0);
 raw.parserVersion=9;delete raw.mons.a.indirectDamage;r.replayData=JSON.stringify(raw);
 const partial=projectReplayFacts([r],aliases).pokemon.find(x=>x.formId==='charizard-mega-x');
 assert.equal(partial.damageDealt,100);assert.equal(partial.damageSplitKnown,false);
});
test('detail includes only whitelisted attributed facts and deduplicated replay ids',()=>{
 const a=replay('gen9-test-1'),b=replay('gen9-test-2','2'),bad=replay('gen9-test-3');
 const raw=JSON.parse(bad.replayData);raw.players.p1='Unresolved';bad.replayData=JSON.stringify(raw);
 const p=buildStatsDetail([a,b,a,bad],aliases,projectReplayFacts,resolve,formId);
 assert.equal(p.games.length,2);assert.equal(p.excluded,1);assert.equal(p.games[0].winner,'Azure');
 assert.ok(!JSON.stringify(p).includes('SECRET'));assert.ok(!JSON.stringify(p).includes('Alpha V'));
 assert.equal(p.games[0].events[0].damage,8);assert.equal(p.games[0].pokemon.find(x=>x.species==='Mew').games,1);
 const total=aggregate(p.games).find(x=>x.formId==='charizard-mega-x');
 assert.equal(total.games,2);assert.equal(total.kills,4);assert.equal(total.diff,4);assert.equal(total.damageDealt,200);
 const week=aggregate(p.games.filter(x=>x.week==='2')).find(x=>x.formId==='charizard-mega-x');
 assert.equal(week.games,1);assert.equal(week.kills,2);
});
test('original weighted luck and miscellaneous records are computed from parser facts',()=>{
 const p=buildStatsDetail([replay('gen9-test-1'),replay('gen9-test-2')],aliases,projectReplayFacts,resolve,formId);
 assert.equal(luckScore({critLuck:3,secondaryLuck:-1,crits:500}),2);
 const teams=aggregateLuck(p.games,'team');assert.equal(teams.find(x=>x.label==='Azure').score,4);
 assert.equal(aggregateLuck(p.games,'game')[0].score,4);
 const metric=name=>rankMisc(p.games,definitions.find(d=>d[1]===name));
 assert.equal(metric('Most Used Move')[0].value,8);
 assert.equal(metric('First Blood → Win')[0].display,'2/2 (100.0%)');
 assert.equal(metric('Kill Streak')[0].value,4);
 assert.equal(metric('Most Closers')[0].value,2);
 assert.equal(definitions.length,21);
});
test('stats detail has an explicit bounded coverage limit',()=>{
 const rows=Array.from({length:301},(_,i)=>replay('gen9-test-'+i));
 const p=buildStatsDetail(rows,aliases,projectReplayFacts,resolve,formId);
 assert.equal(p.games.length,300);assert.equal(p.limited,true);
});
test('all original Stats destinations are present without raw Supabase access',()=>{
 for(const label of ['League Overview','Pokémon Search','Damage Leaderboard','Assist Leaderboard','Golden Fist','Luckiest','Misc','Franchise Stats','Battle history'])assert.ok(source.includes(label));
 assert.doesNotMatch(source,/innerHTML|supabase/i);
});

test('audit attributes implicit actors, distinguishes missing damage from actual zero and shows parser provenance',()=>{
 const mon={species:'Latios'},k=projectAuditEvent('kill',mon,{turn:28,victim:'Metagross',cause:'Shadow Ball'},'Azure',formId);
 assert.equal(k.killer,'Latios');assert.equal(k.victim,'Metagross');assert.equal(k.damage,null);assert.equal(k.sourceLog,'killLog');assert.equal(k.turn,28);
 const d=projectAuditEvent('death',mon,{turn:39,killer:'Heliolisk',cause:'Dark Pulse'},'Azure',formId);assert.equal(d.victim,'Latios');assert.equal(d.killer,'Heliolisk');assert.equal(d.damage,null);
 const a=projectAuditEvent('assist',mon,{turn:40,killer:'Rillaboom',victim:'Alomomola',damage:0,percent:0,cause:'item removal'},'Azure',formId);assert.equal(a.species,'Latios');assert.equal(a.damage,0);assert.equal(a.percent,0);assert.equal(a.damageMeaning,'assist_contribution');assert.equal(a.damageField,'damage');
 const missing=projectAuditEvent('assist',mon,{victim:'Mew',damage:null,percent:''},'Azure',formId);assert.equal(missing.damage,null);assert.equal(missing.percent,null);assert.equal(missing.turn,null);
 const r=replay('gen9-test-7'),raw=JSON.parse(r.replayData);raw.parserRelease='2.7';raw.mons.a.killLog=[{turn:2,victim:'Gengar',cause:'Flamethrower'}];r.replayData=JSON.stringify(raw);const game=buildStatsDetail([r],aliases,projectReplayFacts,resolve,formId).games[0];assert.equal(game.parserRelease,'2.7');assert.equal(game.events.find(e=>e.kind==='kill').damage,null);assert.equal(game.pokemon.find(p=>p.formId==='charizard-mega-x').damageDealt,100);
});

test('normal event projection excludes technical provenance while preserving real event facts',()=>{
 const raw=JSON.parse(replay('gen9-test-8').replayData);raw.parserRelease='2.7';raw.mons.a.killLog=[{turn:2,victim:'Gengar',cause:'Flamethrower'}];const full=buildStatsDetail([{replayId:'gen9-test-8',replayData:JSON.stringify(raw)}],aliases,projectReplayFacts,resolve,formId);const view=publicStatsDetail(full);assert.equal(view.games[0].events[0].killer,'Charizard-Mega-X');assert.equal(view.games[0].events[0].damage,null);for(const k of ['parserRelease','parserVersion','sourceLog','damageField','damageMeaning'])assert.ok(!JSON.stringify(view).includes('"'+k+'"'));assert.equal(publicStatsDetail(full,true).games[0].events[0].sourceLog,'killLog');
});


test('season leaderboards no longer expose redundant Scope selectors; overview and replay browser retain Week filters',()=>{
 assert.doesNotMatch(source,/\['week','Scope',/);
 assert.equal((source.match(/scoped\(controls\.week\.value\)/g)||[]).length,2);
 assert.match(source,/\['week','Show',weekOptions\]/);
 assert.match(source,/\['week','Week',weekOptions\]/);
 assert.match(source,/const selection=games,all=aggregate\(selection\)/);
 assert.match(source,/const model=healthOverview\(games\)/);
 assert.match(source,/const covered=games\.filter\(g=>g\.hpFlow\)/);
});
