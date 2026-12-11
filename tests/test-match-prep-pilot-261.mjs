import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
const window={},context=vm.createContext({window});
for(const p of ['js/services/matchups.js','js/services/matchup-intelligence.js','js/services/lamina-prep-pilot.js','js/pages/lamina-prep.js'])vm.runInContext(read(p),context);
const {laminaPrepPilot:P,laminaPrep,matchupIntelligence:I,matchups:M}=window.SBL;
const plain=x=>JSON.parse(JSON.stringify(x));
test('pilot is seven tools, legacy widgets are excluded, and user layout order/width remains configurable',()=>{
 assert.deepEqual(plain(P.ids),['overview','threats','typechart','coverage','switch','speed','notebook']);
 assert.equal(laminaPrep.cleanPilotLayout(null).length,7);
 assert.deepEqual(plain(laminaPrep.cleanPilotLayout([{id:'speed',page:'overview',width:'half'},{id:'planner',page:'analysis'},{id:'speed'},{id:'gameplan'}])),[{id:'speed',page:'overview',width:'half'}]);
 assert.deepEqual(plain(laminaPrep.cleanPilotLayout([])),[]);
});
test('coverage separates meaningful damage from typing, excludes Solar Beam and leaves unknowns unknown',()=>{
 const stats={hp:100,atk:100,def:100,spa:100,spd:100,spe:100};
 const attacker={name:'Attacker',species:'Attacker',types:['Fire'],stats,candidateMoves:[{name:'Flamethrower',type:'Fire',category:'Special',power:90},{name:'Solar Beam',type:'Grass',category:'Special',power:120},{name:'Water Gun',type:'Water',category:'Special',power:40}],observedMoves:[]};
 const enemies=[{name:'Grass',species:'Grass',types:['Grass'],stats},{name:'Rock',species:'Rock',types:['Rock'],stats},{name:'Unknown',species:'Unknown',types:[],stats:{}}];
 const c=P.coverage(attacker,enemies,I,M.types);
 const fire=c.rows.find(r=>r.type==='Fire'),water=c.rows.find(r=>r.type==='Water'),grass=c.rows.find(r=>r.type==='Grass');
 assert.deepEqual(plain(fire.hits),['Grass']);assert.equal(water.advantage,1);assert.equal(water.hits.length,0);assert.equal(grass.moves.length,0);assert.equal(c.count,1);assert.equal(c.pairs[2].estimatedPercent,null);
});
test('speed solver handles tie, maximum and trick room explicitly',()=>{
 assert.deepEqual(plain(P.minimumSpeedEV(ev=>100+ev/4,100)),{ev:4,speed:101});
 assert.equal(P.minimumSpeedEV(ev=>100+ev/4,163),null);
 assert.deepEqual(plain(P.minimumSpeedEV(ev=>100+ev/4,101,true)),{ev:0,speed:100});
 assert.equal(P.minimumSpeedEV(()=>null,100),null);assert.equal(P.minimumSpeedEV(()=>100,null),null);
});
test('worksheet UI uses factual comparisons and retains central mechanics',()=>{
 const js=read('js/pages/lamina-prep.js'),html=read('lamina-workspace.html'),css=read('css/pages/lamina-prep-pilot.css');
 for(const pattern of [/lp-selection-strip/,/W\.typeSummary/,/W\.utilityRows/,/W\.speedBenchmarks/,/Pilot\.minimumSpeedEV/,/C\.calculateDamage/,/lp-damage-track/,/lp-speed-ladder/,/Advanced battle conditions/,/renderGeneration/])assert.match(js,pattern);
 assert.doesNotMatch(js,/I\.evaluate\(|I\.assessOptions\(|Pilot\.coverage\(|Assess all threats|Matchup pressure|persist\(\{prepLayout:payload\}|getSupabase|innerHTML\s*=/);
 assert.ok(html.indexOf('lamina-prep-pilot.js')<html.indexOf('lamina-prep.js'));
 assert.match(css,/prefers-reduced-motion/);assert.match(css,/@media\(max-width:700px\)/);
});
