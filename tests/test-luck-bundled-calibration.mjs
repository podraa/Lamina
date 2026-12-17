import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreVerifiedRolls} from '../worker/lamina-luck-score.mjs';
const actor={side:'p1',pokemon:'A'},target={side:'p2',pokemon:'B'};
const roll=(id,p,success,kind='accuracy')=>({id:String(id),kind,actor,target,eligibility:'verified',probabilityKind:'effective-verified',probability:p,success});
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
function rng(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
test('exact-frequency rolls have zero net luck for every category and probability',()=>{
 for(const [kind,p,n] of [['critical',1/24,240],['accuracy',.7,100],['secondary',.3,100],['paralysis',.75,100],['confusion',.67,100],['freeze',.2,100],['protect',1/9,90]]){
 const rows=Array.from({length:n},(_,i)=>roll(i,p,i<Math.round(n*p),kind));
 const r=scoreVerifiedRolls(rows);
 close(r.teams.p1.net,0);close(r.teams.p2.net,0);close(r.teams.p1.variance,n*p*(1-p));close(r.teams.p1.positive-r.teams.p1.negative,0);
 }
});
test('seeded Monte Carlo: standardized residuals center on zero with unit variance',()=>{
 const random=rng(20261210),probs=[1/24,.1,.3,.5,.67,.75,.95,1/9],samples=1200,n=160;
 let sum=0,sq=0;
 for(let k=0;k<samples;k++){
 const rows=Array.from({length:n},(_,i)=>{const p=probs[(i+k)%probs.length];return roll(i,p,random()<p);});
 const z=scoreVerifiedRolls(rows).teams.p1.adjusted;assert.ok(Number.isFinite(z));sum+=z;sq+=z*z;
 }
 const mean=sum/samples,variance=sq/samples-mean*mean;
 assert.ok(Math.abs(mean)<.12,`mean ${mean}`);assert.ok(variance>.8&&variance<1.2,`variance ${variance}`);
});
test('actor-only checks reconcile at team level without crediting arbitrary opposing Pokemon',()=>{
 const rows=[{...roll(0,.75,false,'paralysis'),target:null,counterpart:'team-only'},{...roll(1,.67,true,'confusion'),target:null,counterpart:'team-only'}];
 const r=scoreVerifiedRolls(rows);close(r.teams.p1.net,-.42);close(r.teams.p2.net,.42);close(r.unallocated.p2.net,.42);assert.equal(r.pokemon['p2|B'],undefined);
});
test('unverified or deterministic rolls cannot inflate random opportunity counts',()=>{
 const r=scoreVerifiedRolls([roll(0,1,true),roll(1,0,false),{...roll(2,.3,true),eligibility:'conditional'},{...roll(3,.3,false),probabilityKind:'base-reference-only'}]);
 assert.equal(r.accepted,0);assert.equal(r.excluded,2);assert.equal(r.deterministic,2);assert.equal(r.teams.p1.net,0);assert.equal(r.teams.p1.adjusted,null);
});
