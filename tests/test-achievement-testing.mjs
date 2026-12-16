import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateAchievementPreview,calculateAchievementBatch} from '../worker/lamina-achievement-testing.mjs';
const log='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|win|A';
test('combined preview distinguishes negative and unresolved evidence',()=>{
 const r=calculateAchievementPreview(log);
 assert.equal(r.readOnly,true);
 assert.equal(r.results.length,103);
 assert.deepEqual(r.counts,{matched:1,'not-matched':2,unresolved:100});
 assert.equal(r.results.find(x=>x.id==='S06').provisional,true);
});
test('batch aggregates results without awarding',()=>{
 const r=calculateAchievementBatch([{id:'one',log},{id:'two',log:''}]);
 assert.equal(r.replayCount,2);
 assert.deepEqual(r.counts,{matched:1,'not-matched':2,unresolved:203});
});
test('batch rejects duplicate IDs and excessive input',()=>{
 assert.throws(()=>calculateAchievementBatch([{id:'a',log},{id:'a',log}]));
 assert.throws(()=>calculateAchievementBatch(Array.from({length:21},(_,i)=>({id:String(i),log}))));
 assert.throws(()=>calculateAchievementBatch(Array.from({length:5},(_,i)=>({id:String(i),log:'x'.repeat(524288)}))));
});

test('direct protocol batch remains provisional and has no account identity',()=>{const l=log.replace('|turn|1','|switch|p1a: A|Pikachu|100/100\n|switch|p2a: B|Raichu|100/100\n|turn|1\n|move|p1a: A|Splash|p1a: A\n|faint|p2a: B');const r=calculateAchievementPreview(l);const x=r.results.find(x=>x.id==='E16');assert.equal(x.status,'matched');assert.equal(x.provisional,true);assert.equal(x.evidence[0].side,'p1');assert.equal(Object.hasOwn(x.evidence[0],'coachId'),false);});
