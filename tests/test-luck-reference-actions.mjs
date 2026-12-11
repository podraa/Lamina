import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceActionDiagnostic} from '../worker/lamina-luck-reference-actions.mjs';
const raw=(champion)=>({formatid:champion?'gen9championsnatdexdraft':'gen9natdexdraft',log:['|gen|9','|gametype|singles','|tier|'+(champion?'[Gen 9 Champions] NatDex Draft':'[Gen 9] NatDex Draft'),'|switch|p1a: Mew|Mew|100/100','|turn|1','|-status|p1a: Mew|par','|cant|p1a: Mew|par','|turn|2','|move|p1a: Mew|Tackle|p2a: Pikachu','|win|A'].join('\n')});
const ledger=champion=>({referenceProfile:champion?'champions-gen9':'standard-gen9',version:4,enabled:true,limited:false,rows:['blocked','acted'].map((outcome,i)=>({kind:'paralysis',actor:{side:'p1',pokemon:'Mew'},target:null,turn:i+1,outcome,probability:champion?.875:.75,probabilityKind:champion?'champions-reference-only':'gen9-standard-assumption',context:i?{checkEvidence:'ordinary-move-while-paralyzed',actionStatus:'par',actionMove:'Tackle'}:{checkEvidence:'explicit-paralysis-cant'}}))});
test('conditional observed-check diagnostics remain separate from verified rankings',()=>{
 for(const champion of [false,true]){
  const r=referenceActionDiagnostic(raw(champion),ledger(champion));assert.equal(r.available,true);assert.equal(r.verified,false);assert.equal(r.rankable,false);
  const c=r.categories.paralysis;assert.equal(c.checks,2);assert.equal(c.teams.p1.net,champion?-.75:-.5);assert.equal(c.teams.p1.net+c.teams.p2.net,0);
 }
});
test('missing or duplicated action evidence and incompatible rules are not scored',()=>{
 const l=ledger(false);assert.equal(referenceActionDiagnostic(raw(true),l).available,false);
 assert.equal(referenceActionDiagnostic(raw(false),{...l,limited:true}).available,false);
 assert.equal(referenceActionDiagnostic(raw(false),{...l,rows:l.rows.slice(0,1)}).categories.paralysis.available,false);
 assert.equal(referenceActionDiagnostic(raw(false),{...l,rows:[...l.rows,l.rows[0]]}).categories.paralysis.available,false);
 assert.equal(referenceActionDiagnostic(raw(false),{...l,rows:[{...l.rows[0],context:{}},l.rows[1]]}).categories.paralysis.available,false);
});
