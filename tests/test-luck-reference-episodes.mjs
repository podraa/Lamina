import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceMoveOverride,referenceFreezeCheck,referenceSleepDistribution,referenceHitDistribution,scanStatusEpisodes} from '../worker/lamina-luck-reference.mjs';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
test('Champions overrides are base references only, never standard effective scoring',()=>{
 for(const [move,p] of [['Crabhammer',.95],['Gear Grind',.9],['Make It Rain',.95],['Syrup Bomb',.9]]){
  assert.equal(referenceMoveOverride({kind:'accuracy',move},'champions-gen9').baseProbability,p);
  assert.equal(referenceMoveOverride({kind:'accuracy',move},'standard-gen9'),null);
 }
 for(const [move,p] of [['Iron Head',.2],['Moonblast',.1],['Dire Claw',.3],['Freeze-Dry',0]])assert.equal(referenceMoveOverride({kind:'secondary',move},'champions-gen9').baseProbability,p);
 const actor={side:'p1',pokemon:'Mew'},target={side:'p2',pokemon:'Pikachu'},rows=[{kind:'secondary',actor,target,turn:1,move:'Iron Head',outcome:'proc-observed',probability:.3}];
 const r=reviewLuckOpportunities({version:4,enabled:true,referenceProfile:'champions-gen9',rows,counts:{secondary:1}});
 assert.equal(r.rows[0].probability,null);assert.equal(r.rows[0].referenceOverride.baseProbability,.2);assert.equal(r.verifiedCandidates,0);
});
test('sleep, freeze and variable hit references differ by profile as appropriate',()=>{
 assert.deepEqual(referenceSleepDistribution('standard-gen9'),[[1,1/3],[2,1/3],[3,1/3]]);
 assert.deepEqual(referenceSleepDistribution('champions-gen9'),[[1,1/3],[2,2/3]]);
 assert.deepEqual([0,1,2,3].map(n=>referenceFreezeCheck('champions-gen9',n)),[.25,.25,1,null]);
 assert.equal(referenceFreezeCheck('standard-gen9',10),.2);assert.equal(referenceFreezeCheck('unknown',0),null);
 assert.deepEqual(referenceHitDistribution('champions-gen9','ordinary'),[[2,.35],[3,.35],[4,.15],[5,.15]]);
 assert.deepEqual(referenceHitDistribution('champions-gen9','loaded-dice'),[[4,.5],[5,.5]]);
});
const scan=(lines,p='standard-gen9')=>scanStatusEpisodes(['|turn|1',...lines,'|win|A'].join('\n'),p);
test('status episodes preserve censoring, never infer unknown duration from turn count',()=>{
 const e=scan(['|-status|p1a: Mew|slp|[from] move: Spore','|cant|p1a: Mew|slp','|turn|2','|switch|p1a: Pikachu|Pikachu|100/100'])[0];
 assert.equal(e.checks,1);assert.equal(e.termination,'switch-censored');assert.equal(e.verified,false);
 assert.equal(scan(['|cant|p1a: Mew|slp']).length,0);
 const rest=scan(['|-status|p1a: Mew|slp|[from] move: Rest','|cant|p1a: Mew|slp'])[0];
 assert.equal(rest.distribution,null);
 const usable=scan(['|-status|p1a: Mew|slp','|cant|p1a: Mew|slp','|move|p1a: Mew|Sleep Talk|p1a: Mew'])[0];
 assert.equal(usable.sleepUsable,true);assert.equal(usable.distribution,null);
});
test('possible natural thaw vs external cure never silently become verified checks',()=>{
 const a=scan(['|-status|p1a: Mew|frz','|cant|p1a: Mew|frz','|turn|2','|cant|p1a: Mew|frz','|turn|3','|-curestatus|p1a: Mew|frz|[msg]','|move|p1a: Mew|Tackle|p2a: Pikachu'],'champions-gen9')[0];
 assert.equal(a.termination,'possible-natural-wake');assert.deepEqual(a.checkReferences,[{success:false,p:.25},{success:false,p:.25},{success:true,p:1}]);assert.equal(a.verified,false);
 const b=scan(['|-status|p1a: Mew|frz','|-curestatus|p1a: Mew|frz|[from] move: Scald'])[0];
 assert.equal(b.termination,'external-cure');assert.equal(b.checkReferences.length,0);
});
