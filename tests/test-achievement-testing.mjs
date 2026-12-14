import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateAchievementPreview,calculateAchievementBatch} from '../worker/lamina-achievement-testing.mjs';
const log='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|win|A';
test('combined preview distinguishes negative and unresolved evidence',()=>{
 const r=calculateAchievementPreview(log);
 assert.equal(r.readOnly,true);
 assert.equal(r.results.length,8);
 assert.deepEqual(r.counts,{matched:1,'not-matched':2,unresolved:5});
 assert.equal(r.results.find(x=>x.id==='S06').provisional,true);
});
test('batch aggregates results without awarding',()=>{
 const r=calculateAchievementBatch([{id:'one',log},{id:'two',log:''}]);
 assert.equal(r.replayCount,2);
 assert.deepEqual(r.counts,{matched:1,'not-matched':2,unresolved:13});
});
test('batch rejects duplicate IDs and excessive input',()=>{
 assert.throws(()=>calculateAchievementBatch([{id:'a',log},{id:'a',log}]));
 assert.throws(()=>calculateAchievementBatch(Array.from({length:21},(_,i)=>({id:String(i),log}))));
 assert.throws(()=>calculateAchievementBatch(Array.from({length:5},(_,i)=>({id:String(i),log:'x'.repeat(524288)}))));
});
