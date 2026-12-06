import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
test('audit reports concrete uncredited damage and faint events, not only changed sections',()=>{
 const raw={log:['|player|p1|A','|player|p2|B','|poke|p1|Pikachu','|poke|p2|Gengar','|start','|switch|p1a: Pikachu|Pikachu|100/100','|switch|p2a: Gengar|Gengar|100/100','|turn|1','|move|p1a: Pikachu|Double-Edge|p2a: Gengar','|-damage|p2a: Gengar|0 fnt','|faint|p2a: Gengar','|-damage|p1a: Pikachu|0 fnt|[from] Recoil','|faint|p1a: Pikachu','|win|A'].join('\n')};
 const result=compareReplay(raw,'test',parserFor('2.9'),parserFor('2.14'));
 assert.equal(result.candidate.issues.length,0);
 const e=result.evidence;assert.equal(e.damageTraceAvailable,true);assert.equal(e.uncreditedFaintCount,1);assert.equal(e.uncreditedFaints[0].pokemon,'p1|Pikachu');
 assert.ok(e.damageTrace.some(x=>x.kind==='uncredited'&&x.effect==='Recoil'&&x.amount===100));
 assert.ok(e.eventChanges.some(x=>x.field==='killLog'&&x.after.damage===100));
});
