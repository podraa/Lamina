import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor} from '../tools/audit-replay-corpus.mjs';
import {explicitCheck} from '../worker/lamina-luck-explicit.mjs';
const base=parserFor('2.40').parse,next=parserFor('2.41').parse;
const raw=(tier,formatid,events)=>({formatid,log:['|gen|9','|gametype|singles','|tier|'+tier,'|player|p1|A','|player|p2|B','|poke|p1|Slowbro','|poke|p1|Mew','|poke|p2|Pikachu','|poke|p2|Raichu','|start','|switch|p1a: Bro|Slowbro|100/100','|switch|p2a: Pika|Pikachu|100/100',...events,'|win|B'].join('\n')});
test('v2.41 retains core v2.40 recovery and protected stat outputs',()=>{
 const log=raw('[Gen 9] NatDex Draft','gen9natdexdraft',['|turn|1','|move|p2a: Pika|Tackle|p1a: Bro','|-damage|p1a: Bro|60/100','|turn|2','|switch|p1a: Mew|Mew|100/100','|-heal|p1: Bro|93/100|[from] ability: Regenerator','|turn|3','|switch|p1a: Bro|Slowbro|93/100']);
 const a=base(log,'test',{auditEvidence:true}),b=next(log,'test',{auditEvidence:true});
 for(const k of ['mons','misc','winner','players','teamRoster','hpFlow','attribution','luck'])assert.equal(JSON.stringify(b[k]),JSON.stringify(a[k]),k);
 assert.equal(Object.values(b.mons).find(m=>m.species==='Slowbro').totalHpAvailable,133);
 assert.equal(b.parserRelease,'2.41');
});
test('standard paralysis proof cannot be repurposed for Champions',()=>{
 const row={kind:'paralysis',turn:1,target:null,outcome:'blocked',probabilityKind:'gen9-standard-assumption',probability:.75,context:{checkEvidence:'explicit-paralysis-cant'}};
 assert.equal(explicitCheck(row,'standard-gen9').probability,.75);
 assert.equal(explicitCheck(row,'champions-gen9'),null);
 assert.equal(explicitCheck({...row,probability:.875,probabilityKind:'champions-reference-only'},'standard-gen9'),null);
});
