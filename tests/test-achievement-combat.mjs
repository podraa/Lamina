import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveCombatAwards,COMBAT_RULES} from '../worker/lamina-achievement-combat.mjs';
const base={leagueId:'l',replayId:'r',coaches:{p1:'account:a',p2:'account:b'}};
const trace=Array.from({length:6},(_,i)=>({turn:i+1,targetSide:'p2',credited:true,lastDamageLethal:true,lastDamageSource:'Pikachu',lastDamageTurn:i+1,lastDamageCause:i<3?'Spikes':i===3?'brn':'tox',hpUnknown:false}));
const log='|gametype|singles\n'+trace.map(z=>'|turn|'+z.turn+'\n|faint|p2a: X').join('\n')+'\n|win|A';
const parsed={teamRoster:{p1:['Pikachu'],p2:['A','B','C','D','E','F']},auditEvidence:{faintTrace:trace,faintTraceCount:6},hpFlow:{unit:'max-hp-percent',unknownEvents:0,rows:[{direction:'damage',source:'Pikachu',sourceSide:'p1',targetSide:'p2',effect:'Spikes',amount:200},{direction:'damage',source:'Pikachu',sourceSide:'p1',targetSide:'p2',effect:'Tackle',amount:200}]}};
const run=(p=parsed,l=log)=>deriveCombatAwards({...base,parsed:p,log:l});
test('combat thresholds and recipient attribution',()=>{
 const x=run();assert.equal(x.status,'evaluated');
 assert.deepEqual(new Set(x.awards.map(a=>a.achievementId)),new Set(['A01','A02','A03','A09','F01','F02','F07']));
 assert.ok(x.awards.every(a=>a.coachId==='account:a'));
 assert.equal(new Set(x.awards.map(a=>a.key)).size,x.awards.length);
 assert.equal(COMBAT_RULES.length,8);
});
test('three poison KOs, and exact damage boundaries',()=>{
 const t=trace.map((z,i)=>({...z,lastDamageCause:i<3?'tox':'Tackle'}));
 const x=run({...parsed,auditEvidence:{faintTrace:t,faintTraceCount:6},hpFlow:{...parsed.hpFlow,rows:[{...parsed.hpFlow.rows[0],amount:199.99},{...parsed.hpFlow.rows[1],amount:199.99}]}});
 assert.ok(x.awards.some(a=>a.achievementId==='F06'));
 assert.ok(x.awards.every(a=>!['F01','A03','F02'].includes(a.achievementId)));
});
test('incomplete or ambiguous evidence does not grant combat awards',()=>{
 for(const p of [{...parsed,auditEvidence:{...parsed.auditEvidence,faintTraceCount:7}},{...parsed,hpFlow:{...parsed.hpFlow,unknownEvents:1}},{...parsed,auditEvidence:{faintTrace:trace.map((z,i)=>i?z:{...z,lastDamageLethal:false}),faintTraceCount:6}},{...parsed,teamRoster:{p1:['Pikachu','Pikachu'],p2:['A']}}]){
  assert.equal(run(p).status,'unresolved');assert.equal(run(p).awards.length,0);
 }
 assert.equal(run(parsed,log+'\n|-transform|p1a: X|p2a: Y').awards.length,0);
});
test('different Pokémon cannot combine damage or KOs to qualify for single Pokémon thresholds',()=>{
 const t=trace.map((z,i)=>({...z,lastDamageSource:i%2?'Raichu':'Pikachu'}));
 const p={...parsed,teamRoster:{...parsed.teamRoster,p1:['Pikachu','Raichu']},auditEvidence:{faintTrace:t,faintTraceCount:6},hpFlow:{...parsed.hpFlow,rows:[parsed.hpFlow.rows[0],{...parsed.hpFlow.rows[1],source:'Raichu'}]}};
 assert.ok(run(p).awards.every(a=>!['A01','A02','A03'].includes(a.achievementId)));
});
