import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {reviewNonLuck,makePrivateReviewBundle} from '../public/js/services/lamina-parser-review.mjs';
import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
const base=parserFor('2.32'),next=parserFor('2.33');
const raw=(events)=>({formatid:'gen9natdexdraft',log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Slowbro','|poke|p1|Mew','|poke|p2|Pikachu','|start','|switch|p1a: Bro|Slowbro|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|turn|1','|move|p2a: Pikachu|Tackle|p1a: Bro','|-damage|p1a: Bro|60/100','|turn|2','|switch|p1a: Mew|Mew|100/100',...events,'|turn|3','|switch|p1a: Bro|Slowbro|93/100','|win|A'].join('\n')});
test('explicit bench recovery is captured exactly once, never inferred from gain alone',()=>{
 const known=compareReplay(raw(['|-heal|p1: Bro|93/100|[from] ability: Regenerator']),'test',base,next);
 assert.equal(known.changes.length,0);assert.equal(known.candidate.issues.length,0);
 const rows=known.evidence.hpFlow.rows.filter(x=>x.direction==='healing');assert.equal(rows.length,1);assert.equal(rows[0].effect,'Regenerator');assert.equal(rows[0].amount,33);assert.equal(rows[0].source,'Slowbro');
 const unknown=compareReplay(raw([]),'test',base,next);assert.equal(unknown.sections.length,0);
 const row=unknown.evidence.hpFlow.rows.find(x=>x.direction==='healing');assert.equal(row.source,null);assert.equal(row.amount,33);
});
test('unknown or wrong-side bench nickname cannot establish healing source',()=>{
 for(const event of ['|-heal|p1: Another|93/100|[from] ability: Regenerator','|-heal|p2: Bro|93/100|[from] ability: Regenerator','|-heal|p1: Bro|93/100|[from] ability: Regenerator|[of] p2a: Pikachu']){
  const r=compareReplay(raw([event]),'test',base,next);assert.equal(r.evidence.hpFlow.rows.find(x=>x.direction==='healing').source,null);
 }
});
const mk=(r=raw([]))=>({replayId:'gen9natdexdraft-123456',title:'gen9natdexdraft-123456',validated:true,readOnly:true,testOnly:true,logSha:createHash('sha256').update(r.log).digest('hex'),baselineSha:base.sha,candidateSha:next.sha,comparison:compareReplay(r,'test',base,next)});
test('non-luck acceptance reconciles coverage without treating unknown sources as missing amounts',()=>{
 const r=mk(),review=reviewNonLuck([r],{expectedCount:1});assert.equal(review.regressionPassed,true);assert.equal(review.counts.unknownRecoveryGroups,1);assert.equal(review.counts.unknownRecoveryEvents,1);assert.equal(review.cases.length,1);
 assert.equal(reviewNonLuck([r,r],{expectedCount:2}).regressionPassed,false);
 const bad=structuredClone(r);bad.comparison.evidence.hpFlow.rows[0].amount=-1;assert.equal(reviewNonLuck([bad],{expectedCount:1}).regressionPassed,false);
});
test('private export keeps only checksum-matched raw log and explicit replay metadata',async()=>{
 if(!globalThis.crypto)globalThis.crypto=webcrypto;
 const r=mk(),source=raw([]);const bundle=await makePrivateReviewBundle([r],async()=>({raw:{...source,password:'secret'},id:'private-token'}),{expectedCount:1});
 assert.equal(bundle.logs.length,1);assert.deepEqual(Object.keys(bundle.logs[0].raw).sort(),['format','formatid','log']);assert.equal(bundle.unavailable.length,0);
 const corrupt=await makePrivateReviewBundle([r],async()=>({raw:{...source,log:source.log+'\n|turn|9'}}));assert.equal(corrupt.logs.length,0);assert.equal(corrupt.unavailable.length,1);
});
