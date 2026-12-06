import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor,compareReplay,inspectParsed} from '../tools/audit-replay-corpus.mjs';
test('offline comparison reports changed entries and checks explicit expected outcomes',()=>{
 const raw={log:['|player|p1|A','|player|p2|B','|poke|p1|Pikachu','|poke|p1|Raichu','|poke|p2|Gengar','|start','|switch|p1a: Pikachu|Pikachu|100/100','|switch|p2a: Gengar|Gengar|100/100','|turn|1','|switch|p1a: Raichu|Raichu|100/100','|turn|2','|switch|p1a: Pikachu|Pikachu|100/100','|win|A'].join('\n')};
 const out=compareReplay(raw,'test',parserFor('2.9'),parserFor('2.10'),{winnerSide:'p1',pokemon:{'p1|Pikachu':{sentOut:2,appearances:1}}});
 assert.equal(out.candidate.issues.length,0);assert.ok(out.checks.every(x=>x.pass));assert.ok(out.changes.some(x=>x.metric==='sentOut'&&x.pokemon==='p1|Pikachu'&&x.after===2));
 assert.equal(out.reviewRequired,true);
});
