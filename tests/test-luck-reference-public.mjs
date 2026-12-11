import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {projectReferenceStatus} from '../worker/lamina-luck-public.mjs';
const window={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),{window});
const {referenceStatusRows}=window.LaminaStatsUI;
const teams={p1:'Alpha',p2:'Beta'},identity=(side,species)=>species==='Mew'?{species,formId:'mew'}:null;
function ledger(champions=false){const rows=['blocked','acted'].map((outcome,i)=>({kind:'paralysis',actor:{side:'p1',pokemon:'Mew'},target:null,turn:i+1,outcome,probability:champions?.875:.75,probabilityKind:champions?'champions-reference-only':'gen9-standard-assumption',context:i?{checkEvidence:'ordinary-move-while-paralyzed',actionStatus:'par',actionMove:'Tackle',secret:'PRIVATE'}:{checkEvidence:'explicit-paralysis-cant'}}));return {version:4,enabled:true,limited:false,referenceProfile:champions?'champions-gen9':'standard-gen9',counts:{paralysis:2,confusion:0},rows};}
test('public reference status uses only explicit actions, correct format and actor attribution',()=>{
 for(const champions of [false,true]){
  const r=projectReferenceStatus(ledger(champions),teams,identity,'2.36');
  assert.equal(r.verified,false);assert.equal(r.rankable,false);
  const c=r.categories.paralysis;assert.equal(c.checks,2);assert.equal(c.teams[0].stopped,1);assert.equal(c.teams[0].expectedStopped,champions?.25:.5);assert.equal(c.teams[1].checks,0);assert.equal(c.pokemon[0].formId,'mew');assert.equal(c.unallocated,0);
  assert.ok(!JSON.stringify(r).includes('PRIVATE'));
 }
});
test('unknown, capped, inconsistent and duplicate categories cannot become reference statistics',()=>{
 const l=ledger();
 assert.equal(projectReferenceStatus(l,teams,identity,'2.35'),null);
 assert.equal(projectReferenceStatus({...l,limited:true},teams,identity,'2.36'),null);
 assert.equal(projectReferenceStatus({...l,referenceProfile:'unknown'},teams,identity,'2.36'),null);
 assert.equal(projectReferenceStatus({...l,counts:{paralysis:3}},teams,identity,'2.36').categories.paralysis,undefined);
 assert.equal(projectReferenceStatus({...l,rows:[l.rows[0],l.rows[0]]},teams,identity,'2.36').categories.paralysis,undefined);
 assert.equal(projectReferenceStatus({...l,rows:[l.rows[0],{...l.rows[1],context:{}}]},teams,identity,'2.36').categories.paralysis,undefined);
 const r=projectReferenceStatus(l,teams,()=>null,'2.36');assert.equal(r.categories.paralysis.unallocated,2);assert.equal(r.categories.paralysis.pokemon.length,0);assert.equal(r.categories.paralysis.teams[0].checks,2);
});
test('season and Pokemon reference views never pool formats or rank by residuals',()=>{
 const a={luckReference:projectReferenceStatus(ledger(),teams,identity,'2.36')},b={luckReference:projectReferenceStatus(ledger(true),teams,identity,'2.36')};
 const result=referenceStatusRows([a,b,a,{}]);assert.equal(result.length,2);assert.equal(result.find(x=>x.profile==='standard-gen9').checks,4);assert.equal(result.find(x=>x.profile==='champions-gen9').expectedStopped,.25);
 assert.equal(referenceStatusRows([a,b],'pokemon',{formId:'mew',teams:['Alpha']}).length,2);
 assert.equal(referenceStatusRows([a,b],'pokemon',{formId:'mew',teams:['Beta']}).length,0);
 assert.equal(referenceStatusRows([{luckReference:{...a.luckReference,rankable:true}}]).length,0);
});
