import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor} from '../tools/audit-replay-corpus.mjs';
const old=parserFor('2.34'),next=parserFor('2.35');
// Minimal synthetic protocol fixtures: exercise attribution, not competitive set legality.
const prefix=['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Gengar','|poke|p1|Pikachu','|poke|p2|Slowbro','|poke|p2|Umbreon','|start','|switch|p1a: A|Gengar|100/100','|switch|p2a: B|Slowbro|100/100','|turn|1'];
function run(events){
 const raw={formatid:'gen9natdexdraft',log:[...prefix,...events,'|win|A'].join('\n')};
 const p=next.parse(raw,'test'),b=old.parse(raw,'test');
 for(const k of ['luck','luckPokemon','luckOpportunities','missImpact'])assert.equal(JSON.stringify(p[k]),JSON.stringify(b[k]),k);
 assert.equal(p.attribution.invalidHpEvents,0);
 const mon=(side,species)=>p.mons[side+'|'+species.toLowerCase()];
 return {a:mon('p1','Gengar'),c:mon('p1','Pikachu'),b:mon('p2','Slowbro'),d:mon('p2','Umbreon'),flow:p.hpFlow.rows};
}
const switchD='|switch|p2a: D|Umbreon|100/100';
const perish=['|move|p1a: A|Perish Song|p1a: A','|-start|p1a: A|perish3|[silent]','|-start|p2a: B|perish3|[silent]'];
test('Perish Song: opponent credit, no self kill or fabricated HP damage',()=>{
 const r=run([...perish,'|turn|2','|-start|p1a: A|perish2','|-start|p2a: B|perish2','|turn|3','|-start|p1a: A|perish1','|-start|p2a: B|perish1','|turn|4','|-start|p1a: A|perish0','|faint|p1a: A','|-start|p2a: B|perish0','|faint|p2a: B']);
 assert.equal(r.a.kills,1);assert.equal(r.a.deaths,1);assert.equal(r.b.deaths,1);assert.equal(r.b.kills,0);assert.equal(r.a.damageDealt,0);
});
test('Baton Pass transfers Perish Song source, ordinary or failed switch does not',()=>{
 const end=['|turn|3','|-start|p2a: D|perish1','|turn|4','|-start|p2a: D|perish0','|faint|p2a: D'];
 for(const pass of [['|move|p2a: B|Baton Pass|p2a: B',switchD],['|move|p2a: B|Baton Pass|p2a: B',switchD+'|[from] move: Baton Pass']]){
  const r=run([...perish,'|turn|2',...pass,...end]);assert.equal(r.a.kills,1);assert.equal(r.d.deaths,1);assert.equal(r.a.damageDealt,0);
 }
 for(const noPass of [[switchD],['|move|p2a: B|Baton Pass|p2a: B','|-fail|p2a: B',switchD]]){
  const r=run([...perish,'|turn|2',...noPass,...end]);assert.equal(r.a.kills,0);
 }
});
test('Baton Pass preserves Curse and Leech Seed origin, not ordinary switch',()=>{
 for(const [move,effect,tick,hp,amount] of [['Curse','Curse','Curse',75,25],['Leech Seed','move: Leech Seed','Leech Seed',87,13]]){
  for(const passed of [true,false]){
   const r=run(['|move|p1a: A|'+move+'|p2a: B','|-start|p2a: B|'+effect+'|[of] p1a: A','|turn|2',...(passed?['|move|p2a: B|Baton Pass|p2a: B']:[]),switchD,'|-damage|p2a: D|'+hp+'/100|[from] '+tick]);
   assert.equal(r.a.indirectDamage,passed?amount:0);
  }
 }
});
test('Baton Pass does not transfer stale direct damage or major status',()=>{
 const r=run(['|move|p1a: A|Shadow Ball|p2a: B','|-damage|p2a: B|50/100','|turn|2','|move|p2a: B|Baton Pass|p2a: B',switchD,'|faint|p2a: D']);
 assert.equal(r.a.kills,0);assert.equal(r.a.damageDealt,50);assert.equal(r.d.deaths,1);
});
test('Future Sight and Doom Desire use original caster after both slots change',()=>{
 for(const move of ['Future Sight','Doom Desire']){
  const r=run(['|move|p2a: B|'+move+'|p1a: A','|-start|p2a: B|move: '+move,'|turn|2',switchD,'|switch|p1a: C|Pikachu|100/100','|turn|3','|-end|p1a: C|move: '+move,'|-damage|p1a: C|0 fnt','|faint|p1a: C']);
  assert.equal(r.b.kills,1);assert.equal(r.d.kills,0);assert.equal(r.b.directDamage,100);assert.equal(r.c.deaths,1);
 }
});
test('Destiny Bond awards two distinct kills, with no fabricated damage',()=>{
 const r=run(['|move|p1a: A|Destiny Bond|p1a: A','|-singlemove|p1a: A|Destiny Bond','|move|p2a: B|Psychic|p1a: A','|-damage|p1a: A|0 fnt','|faint|p1a: A','|-activate|p1a: A|move: Destiny Bond','|faint|p2a: B']);
 assert.equal(r.a.kills,1);assert.equal(r.b.kills,1);assert.equal(r.a.damageDealt,0);assert.equal(r.b.damageDealt,100);
});
test('Pain Split records redistribution independently from attack damage',()=>{
 const r=run(['|move|p2a: B|Psychic|p1a: A','|-damage|p1a: A|20/100','|turn|2','|move|p1a: A|Pain Split|p2a: B','|-sethp|p1a: A|60/100|p2a: B|60/100|[from] move: Pain Split']);
 assert.equal(r.a.damageDealt,0);assert.equal(r.a.totalHpAvailable,140);assert.equal(r.b.damageDealt,80);
 assert.equal(r.flow.find(x=>x.effect==='Pain Split'&&x.direction==='healing').amount,40);assert.equal(r.flow.find(x=>x.effect==='Pain Split'&&x.direction==='damage').amount,40);
});
test('Wish recovery goes to original wisher after switching',()=>{
 const r=run(['|move|p2a: B|Wish|p2a: B','|turn|2','|switch|p2a: D|Umbreon|40/100','|-heal|p2a: D|90/100|[from] move: Wish|[wisher] B']);
 const row=r.flow.find(x=>x.effect==='Wish');assert.equal(row.source,'Slowbro');assert.equal(row.target,'Umbreon');assert.equal(row.amount,50);
});
test('Healing Wish and Lunar Dance retain original source and recipient',()=>{
 for(const move of ['Healing Wish','Lunar Dance']){
  const r=run(['|move|p2a: B|'+move+'|p2a: B','|faint|p2a: B','|switch|p2a: D|Umbreon|40/100','|-heal|p2a: D|100/100|[from] move: '+move,'|turn|2','|move|p2a: D|Foul Play|p1a: A','|-damage|p1a: A|0 fnt','|faint|p1a: A']);
  const row=r.flow.find(x=>x.effect===move);assert.equal(row.source,'Slowbro');assert.equal(row.target,'Umbreon');assert.equal(row.amount,60);assert.equal(r.b.deaths,1);assert.equal(r.a.kills,0);assert.equal(r.d.kills,1);
  // Existing league assist rule explicitly specifies Healing Wish, not Lunar Dance.
  if(move==='Healing Wish')assert.equal(r.b.assists,1);
 }
});
test('Explosion self-sacrifice does not inherit earlier nonlethal attacker',()=>{
 const r=run(['|move|p1a: A|Shadow Ball|p2a: B','|-damage|p2a: B|50/100','|move|p2a: B|Explosion|p1a: A','|-damage|p1a: A|0 fnt','|faint|p1a: A','|faint|p2a: B']);
 assert.equal(r.a.kills,0);assert.equal(r.b.kills,1);assert.equal(r.b.deaths,1);
});
