import test from 'node:test';import assert from 'node:assert/strict';import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
const base=parserFor('2.30'),next=parserFor('2.31');
const make=(a,b,events)=>({log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|'+a,'|poke|p2|'+b,'|start','|switch|p1a: '+a+'|'+a+'|100/100','|switch|p2a: '+b+'|'+b+'|100/100','|turn|1',...events,'|win|A'].join('\n')});
test('explicit Mimikyu-Busted tag describes Disguise, not opposing damage',()=>{
 const raw=make('Mimikyu','Pikachu',['|move|p2a: Pikachu|Tackle|p1a: Mimikyu','|-activate|p1a: Mimikyu|ability: Disguise','|-damage|p1a: Mimikyu|88/100|[from] pokemon: Mimikyu-Busted']);
 const r=compareReplay(raw,'test',base,next);assert.equal(r.changes.length,0);assert.equal(r.candidate.issues.length,0);assert.deepEqual(r.sections.map(x=>x.section),['hpFlow']);
 const row=r.evidence.hpFlow.rows.find(x=>x.effect==='Disguise');assert.equal(row?.category,'Ability');assert.equal(row.source,row.target);assert.equal(row.sourceSide,'p1');assert.equal(row.amount,12);
});
test('own tagged Steel Beam expenditure is attributed to its user only in HP flow',()=>{
 const raw=make('Mew','Pikachu',['|move|p1a: Mew|Steel Beam|p2a: Pikachu','|-damage|p2a: Pikachu|40/100','|-damage|p1a: Mew|50/100|[from] steelbeam']);
 const r=compareReplay(raw,'test',base,next);assert.equal(r.changes.length,0);assert.equal(r.candidate.issues.length,0);
 const row=r.evidence.hpFlow.rows.find(x=>x.category==='HP expenditure');assert.equal(row?.effect,'Steel Beam');assert.equal(row.source,'Mew');assert.equal(row.amount,50);
});
test('unrelated tagged cost and disguise-like tag on non-Mimikyu remain unresolved',()=>{
 const raw=make('Mew','Pikachu',['|move|p1a: Mew|Tackle|p2a: Pikachu','|-damage|p2a: Pikachu|90/100','|-damage|p1a: Mew|88/100|[from] pokemon: Mimikyu-Busted','|-damage|p1a: Mew|38/100|[from] steelbeam']);
 const r=compareReplay(raw,'test',base,next);assert.equal(r.changes.length,0);assert.equal(r.sections.length,0);
});
