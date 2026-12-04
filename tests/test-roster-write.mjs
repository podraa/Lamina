import test from 'node:test';
import assert from 'node:assert/strict';
import {planRosterTransaction,handleRosterWrite} from '../worker/lamina-roster-write.mjs';
const snapshot={settings:{rosters:{Alpha:[{name:'Mew',points:10,custom:'keep'}],Beta:[{name:'Gengar',points:8}]},freeAgency:{mons:[{name:'Mew',points:10},{name:'Gengar',points:8},{name:'Pikachu',points:5}]},privateDraft:{secret:true}}};
const directory=['Alpha','Beta'].map((franchiseName,i)=>({franchiseName,franchiseId:String(i),participation:'participating'}));
const rules={salaryCap:20,teamSalaryCaps:{},minRosterSize:1,maxRosterSize:3};
const trade={kind:'manual_trade',reason:'Confirmed outside Lamina',operations:[{franchise:'Alpha',remove:['Mew'],add:['Gengar']},{franchise:'Beta',remove:['Gengar'],add:['Mew']}]};
test('manual trade preserves Pokémon metadata, unrelated settings and ownership',()=>{
 const p=planRosterTransaction(snapshot,directory,rules,trade);
 assert.equal(p.data.settings.rosters.Beta[0].custom,'keep');
 assert.equal(p.data.settings.rosters.Alpha[0].name,'Gengar');
 assert.deepEqual(p.data.settings.privateDraft,snapshot.settings.privateDraft);
 assert.equal(snapshot.settings.rosters.Alpha[0].name,'Mew');
});
test('Free Agency uses published cost and rejects owned or unpriced acquisitions',()=>{
 const payload={kind:'free_agency',reason:'Acquisition',operations:[{franchise:'Alpha',remove:[],add:['Pikachu']}]};
 const p=planRosterTransaction(snapshot,directory,rules,payload);
 assert.deepEqual(p.data.settings.rosters.Alpha[1],{name:'Pikachu',points:5});
 assert.throws(()=>planRosterTransaction(snapshot,directory,rules,{...payload,operations:[{franchise:'Alpha',remove:[],add:['Gengar']}]}),/already owned/);
 assert.throws(()=>planRosterTransaction(snapshot,directory,{...rules,salaryCap:12},payload),/salary cap/);
 assert.throws(()=>planRosterTransaction(snapshot,directory,null,payload),/reconciled/);
});
test('incomplete ownership and invalid trades fail closed',()=>{
 assert.throws(()=>planRosterTransaction(snapshot,directory.slice(0,1),rules,trade),/reconciled/);
 assert.throws(()=>planRosterTransaction(snapshot,directory,rules,{...trade,operations:[trade.operations[0],{franchise:'Beta',remove:['Gengar'],add:['Pikachu']}]}),/transfer every/);
});
test('default-off roster writes never access D1',async()=>{
 const r=await handleRosterWrite(new Request('https://example.test/api/pilot/roster-editor/11111111-1111-4111-8111-111111111111',{method:'POST'}),{AUTH_PILOT_ENABLED:'true'},null,async()=>null);
 assert.equal(r.status,423);
});
