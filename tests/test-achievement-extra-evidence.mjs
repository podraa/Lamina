import test from 'node:test';
import assert from 'node:assert/strict';
import {EVIDENCE_EXTRA_RULES,previewExtraEvidence} from '../worker/lamina-achievement-extra-evidence.mjs';
import {calculateAchievementPreview} from '../worker/lamina-achievement-testing.mjs';
const start='|gametype|singles\n|player|p1|A\n|player|p2|B\n|switch|p1a: Pika|Pikachu|100/100\n|switch|p2a: Rai|Raichu|100/100\n|turn|1\n';
const parsed={players:{p1:'A',p2:'B'},winner:'A'};
const finish='\n|faint|p2a: Rai\n|win|A';
test('1% retaliation uses exact direct opponent and turn',()=>{
 const log=start+'|move|p2a: Rai|Thunder|p1a: Pika\n|-damage|p1a: Pika|1/100\n|move|p1a: Pika|Tackle|p2a: Rai\n|-damage|p2a: Rai|0 fnt'+finish;
 assert.equal(previewExtraEvidence(log,parsed).find(x=>x.id==='S03')?.side,'p1');
 assert.ok(!previewExtraEvidence(log.replace('|move|p1a: Pika','|turn|2\n|move|p1a: Pika'),parsed).some(x=>x.id==='S03'));
});
test('explicit weather owner and residual ending are scoped to actual side',()=>{
 const log=start+'|-weather|Sandstorm|[from] ability: Sand Stream|[of] p2a: Rai\n|move|p1a: Pika|Thunder|p2a: Rai\n|-miss|p1a: Pika|p2a: Rai\n|-damage|p2a: Rai|0 fnt|[from] Sandstorm'+finish;
 const r=previewExtraEvidence(log,parsed);
 assert.equal(r.find(x=>x.id==='E12')?.side,'p2');
 assert.equal(r.find(x=>x.id==='S01')?.side,'p1');
});
test('parser-dependent rules do not infer awards from missing or incomplete evidence',()=>{
 const log=start+'|move|p1a: Pika|Tackle|p2a: Rai\n|-damage|p2a: Rai|0 fnt'+finish;
 const r=calculateAchievementPreview(log);
 assert.equal(r.results.length,103);
 assert.equal(new Set(r.results.map(x=>x.id)).size,103);
 for(const id of ['A08','B10','F08','G10','S14','S17','A01'])assert.equal(r.results.find(x=>x.id===id)?.status,'unresolved',id);
 assert.equal(EVIDENCE_EXTRA_RULES.length,14);
});
test('outhealing requires complete trace and no unattributed damage',()=>{
 const log=start+'|move|p1a: Pika|Tackle|p2a: Rai\n|-damage|p2a: Rai|0 fnt'+finish;
 const audit={auditEvidence:{faintTrace:[{targetSide:'p2'}],faintTraceCount:1},hpFlow:{unit:'max-hp-percent',unknownEvents:0,rows:[{direction:'damage',sourceSide:'p2',targetSide:'p1',target:'Pikachu',amount:40},{direction:'recovery',targetSide:'p1',target:'Pikachu',amount:50}]},attribution:{unattributedDamage:0}};
 assert.equal(previewExtraEvidence(log,parsed,audit).find(x=>x.id==='B10')?.side,'p1');
 assert.ok(!previewExtraEvidence(log,parsed,{...audit,attribution:{unattributedDamage:1}}).some(x=>x.id==='B10'));
});
