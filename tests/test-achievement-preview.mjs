import test from 'node:test';
import assert from 'node:assert/strict';
import {previewAchievements} from '../worker/lamina-achievement-preview.mjs';
const log=n=>['|gametype|singles','|player|p1|A','|player|p2|B',...Array.from({length:n},(_,i)=>'|turn|'+(i+1)),'|win|A'].join('\n');
test('duration boundaries',()=>{for(const n of [9,10,50,51,100,101]) assert.deepEqual(previewAchievements(log(n)).map(r=>r.status==='matched'),[n<10,n>50,n>100]);});
test('incomplete and ambiguous logs unresolved',()=>{for(const s of ['',log(9).replace('|win|A',''),log(9).replace('|player|p2|B','|player|p2|A'),log(9).replace('|turn|2\n',''),log(9).replace('singles','doubles')]) assert.ok(previewAchievements(s).every(r=>r.status==='unresolved'));});
test('bounded input',()=>assert.throws(()=>previewAchievements('x'.repeat(524289))));

test('contradictory identity and premature winner unresolved',()=>{for(const s of [log(9).replace('|turn|1','|player|p1|C\n|turn|1'),log(9).replace('|turn|9\n|win|A','|win|A\n|turn|9'),log(9).replace('|player|p2|B','|player|p2|')]) assert.ok(previewAchievements(s).every(r=>r.status==='unresolved'&&r.side===null&&r.turn===null));});
