import test from 'node:test';
import assert from 'node:assert/strict';
import {previewExplicitMoveOutcomes} from '../worker/lamina-achievement-explicit-moves.mjs';
const prefix='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n';
const run=(body)=>Object.fromEntries(previewExplicitMoveOutcomes(prefix+body+'\n|win|A').map(r=>[r.id,r]));
test('both explicit misses produce provisional evidence with actors and turn',()=>{
  const r=run('|move|p1a: A|Thunder|p2a: B\n|-miss|p1a: A|p2a: B\n|move|p2a: B|Thunder|p1a: A\n|-miss|p2a: B|p1a: A');
  for(const id of ['S06','S07']){assert.equal(r[id].status,'matched');assert.equal(r[id].evidence[0].turn,1);assert.deepEqual(r[id].evidence[0].actors,['p1a: A','p2a: B']);}
});
test('protect success is not inferred from a failed move',()=>{
  const r=run('|move|p1a: A|Protect|p1a: A\n|-fail|p1a: A\n|move|p2a: B|Protect|p2a: B\n|-singleturn|p2a: B|move: Protect');
  assert.equal(r.S39.status,'unresolved');
});
test('two Protect successes have evidence',()=>{
  const r=run('|move|p1a: A|Protect|p1a: A\n|-singleturn|p1a: A|move: Protect\n|move|p2a: B|Protect|p2a: B\n|-singleturn|p2a: B|move: Protect');
  assert.equal(r.S39.status,'matched');
});
test('two failed moves have evidence',()=>{
  const r=run('|move|p1a: A|Splash|p1a: A\n|-fail|p1a: A\n|move|p2a: B|Splash|p2a: B\n|-fail|p2a: B');
  assert.equal(r.S40.status,'matched');
});
test('same directly damaging move is a candidate',()=>{
  const r=run('|move|p1a: A|Tackle|p2a: B\n|-damage|p2a: B|90/100\n|move|p2a: B|Tackle|p1a: A\n|-damage|p1a: A|90/100');
  assert.equal(r.S22.status,'matched');
});
test('missing move outcomes, called moves and separate turns must not match',()=>{
  for(const body of [
    '|move|p1a: A|Thunder|p2a: B\n|move|p2a: B|Thunder|p1a: A',
    '|move|p1a: A|Thunder|p2a: B\n|-miss|p1a: A|p2a: B\n|move|p2a: B|Thunder|p1a: A|[from] move: Sleep Talk\n|-miss|p2a: B|p1a: A',
    '|move|p1a: A|Thunder|p2a: B\n|-miss|p1a: A|p2a: B\n|turn|2\n|move|p2a: B|Thunder|p1a: A\n|-miss|p2a: B|p1a: A'
  ]) assert.equal(run(body).S06.status,'unresolved');
});
test('invalid replays produce unresolved result, not evidence',()=>{
  for(const log of ['',prefix+'|move|p1a: A|Thunder|p2a: B',prefix+'|win|B\n|turn|2',prefix.replace('|player|p2|B','|player|p2|A')+'|win|A']) {
    const r=previewExplicitMoveOutcomes(log);
    assert.ok(r.every(x=>x.status==='unresolved' && x.evidence.length===0));
  }
});
test('bounded input',()=>assert.throws(()=>previewExplicitMoveOutcomes('x'.repeat(524289))));

test('repeat and blank player announcements preserve evidence, conflicting announcements block it',()=>{
 const l=prefix+'|move|p1a: A|Protect|p1a: A\n|-singleturn|p1a: A|move: Protect\n|move|p2a: B|Protect|p2a: B\n|-singleturn|p2a: B|move: Protect\n|win|A\n|player|p1|\n|player|p2|B\n|player|p2|';
 assert.equal(previewExplicitMoveOutcomes(l).find(x=>x.id==='S39').status,'matched');
 assert.equal(previewExplicitMoveOutcomes(l+'\n|player|p1|Other').find(x=>x.id==='S39').status,'unresolved');
});
