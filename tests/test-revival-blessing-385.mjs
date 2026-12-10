import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor} from '../tools/audit-replay-corpus.mjs';
const base=parserFor('2.34'),next=parserFor('2.35');
const prefix=['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Pawmot','|poke|p1|Pikachu','|poke|p2|Gengar','|start','|switch|p1a: Spark|Pikachu|100/100','|switch|p2a: Ghost|Gengar|100/100','|turn|1','|move|p2a: Ghost|Shadow Ball|p1a: Spark','|-damage|p1a: Spark|0 fnt','|faint|p1a: Spark','|switch|p1a: Reviver|Pawmot|100/100','|turn|2','|move|p1a: Reviver|Revival Blessing|p1a: Reviver'];
const heal='|-heal|p1: Spark|50/100|[from] move: Revival Blessing';
const suffix=['|turn|3','|switch|p1a: Spark|Pikachu|50/100','|move|p1a: Spark|Thunderbolt|p2a: Ghost','|-damage|p2a: Ghost|0 fnt','|faint|p2a: Ghost','|win|A'];
function run(events,ending=suffix){
 const raw={formatid:'gen9natdexdraft',log:[...prefix,...events,...ending].join('\n')};
 const old=base.parse(raw,'test'),out=next.parse(raw,'test');
 for(const key of ['luck','luckPokemon','luckOpportunities','missImpact'])assert.equal(JSON.stringify(out[key]),JSON.stringify(old[key]),key);
 assert.equal(out.attribution.invalidHpEvents,0);
 return {spark:out.mons['p1|pikachu'],reviver:out.mons['p1|pawmot'],rows:out.hpFlow.rows.filter(x=>x.effect==='Revival Blessing'),ghost:out.mons['p2|gengar']};
}
test('explicit bench revival adds HP once and credits observed reviver support',()=>{
 for(const events of [[heal],[heal,heal],['|-activate|p2a: Ghost|item: Leftovers',heal+'|[of] p1a: Reviver']]){
  const r=run(events);assert.equal(r.spark.totalHpAvailable,150);assert.equal(r.spark.kills,1);assert.equal(r.spark.deaths,1);assert.equal(r.reviver.assists,1);assert.equal(r.rows.length,1);assert.equal(r.rows[0].amount,50);assert.equal(r.rows[0].events,1);assert.equal(r.rows[0].source,'Pawmot');
 }
});
test('explicit healing survives missing or wrong-side source without fabricating an assist',()=>{
 for(const events of [['|-activate|p2a: Ghost|item: Leftovers',heal],[heal+'|[of] p2a: Ghost'],[heal+'|[of] p1a: Wrong nickname']]){
  const r=run(events);assert.equal(r.spark.totalHpAvailable,150);assert.equal(r.reviver.assists,0);assert.equal(r.rows.length,1);assert.equal(r.rows[0].source,null);
 }
});
test('unmatched bench nickname and untagged healing cannot create revival credit',()=>{
 for(const events of [[heal.replace('Spark','Unknown')],[heal.replace('move: Revival Blessing','move: Recover')]]){
  const r=run(events);assert.equal(r.spark.totalHpAvailable,100);assert.equal(r.reviver.assists,0);assert.equal(r.rows.length,0);
 }
});
test('a revived Pokemon can faint again without duplicate revival HP',()=>{
 const r=run([heal],['|turn|3','|switch|p1a: Spark|Pikachu|50/100','|move|p2a: Ghost|Shadow Ball|p1a: Spark','|-damage|p1a: Spark|0 fnt','|faint|p1a: Spark','|faint|p1a: Spark','|win|B']);
 assert.equal(r.spark.deaths,2);assert.equal(r.ghost.kills,2);assert.equal(r.spark.totalHpAvailable,150);assert.equal(r.rows.length,1);
});
