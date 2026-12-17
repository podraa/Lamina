import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewLuckOpportunities as review} from '../worker/lamina-luck-review.mjs';
const replaySha='a'.repeat(64),candidateSha='b'.repeat(64),rulesetFingerprint='c'.repeat(64);
const actor={side:'p1',pokemon:'Mew'};
function scenario(profile){
 const champion=profile==='champions-gen9',p=champion?.875:.75;
 const rows=['acted','blocked'].map((outcome,i)=>({kind:'paralysis',actor,target:null,turn:i+1,move:null,outcome,probability:p,probabilityKind:champion?'champions-reference-only':'gen9-standard-assumption',context:outcome==='acted'?{checkEvidence:'ordinary-move-while-paralyzed',actionStatus:'par',actionMove:'Tackle'}:{checkEvidence:'explicit-paralysis-cant'}}));
 const ledger={version:4,referenceProfile:profile,enabled:true,rows,counts:{paralysis:2},limited:false};
 const group={kind:'paralysis',replaySha,candidateSha,rulesetFingerprint,formatProfile:profile,denominatorReviewed:true,missingEligibleChecks:0,decisions:rows.map((row,index)=>({index,row,disposition:'eligible',reason:'Independent protocol check review'}))};
 const reviewedEvents=rows.map((row,index)=>({index,row,replaySha,candidateSha,kind:row.kind,outcome:row.outcome,turn:row.turn,move:null,contextComplete:true,eligibilityReviewed:true,actualCheckReviewed:true,check:'paralysis-before-move'}));
 const options={replaySha,candidateSha,rulesetFingerprint,approvedRulesets:champion?[]:[rulesetFingerprint],approvedChampionsParalysis:champion?[rulesetFingerprint]:[],reviewedGroups:[group],reviewedEvents};
 return {ledger,group,options,p};
}
test('format-bound scoring requires complete category denominator and exact proof for every eligible event',()=>{
 for(const profile of ['standard-gen9','champions-gen9']){
 const {ledger,group,options,p}=scenario(profile);
 assert.equal(review(ledger,{...options,reviewedGroups:[]}).verifiedCandidates,0);
 assert.equal(review(ledger,{...options,reviewedEvents:options.reviewedEvents.slice(0,1)}).verifiedCandidates,0);
 assert.equal(review(ledger,{...options,reviewedGroups:[{...group,missingEligibleChecks:1}]}).verifiedCandidates,0);
 assert.equal(review(ledger,{...options,reviewedGroups:[{...group,decisions:group.decisions.slice(0,1)}]}).verifiedCandidates,0);
 const result=review(ledger,options);
 assert.equal(result.verifiedCandidates,2);assert.equal(result.score.teams.p1.net,1-2*p);assert.equal(result.rankable,false);
 }
});
test('format mismatch and cross-format ruleset approval cannot promote checks',()=>{
 const {ledger,options}=scenario('champions-gen9');
 assert.throws(()=>review(ledger,{...options,formatProfile:'standard-gen9'}));
 assert.equal(review(ledger,{...options,approvedRulesets:[rulesetFingerprint],approvedChampionsParalysis:[]}).verifiedCandidates,0);
});