import test from 'node:test';
import assert from 'node:assert/strict';
import {PROTOCOL_RULES,deriveProtocolAwards} from '../worker/lamina-achievement-protocol.mjs';
const prefix='|gametype|singles\n|player|p1|A\n|player|p2|B\n|switch|p1a: Pika|Pikachu|100/100\n|switch|p2a: Rai|Raichu|100/100\n';
const base={leagueId:'L',replayId:'r',coaches:{p1:'a',p2:'b'},parsed:{players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p1:['a','b','c','d','e','f'],p2:['a','b','c','d','e','f']}}};
const run=body=>deriveProtocolAwards({...base,log:prefix+body+'\n|win|A'});
test('protocol candidates use explicit actor and three distinct consecutive turns',()=>{
 const x=run([1,2,3].map(t=>'|turn|'+t+'\n|cant|p2a: Rai|par').join('\n'));
 assert.equal(x.find(a=>a.achievementId==='C05').coachId,'b');
 assert.ok(!run('|turn|1\n|cant|p2a: Rai|par\n|cant|p2a: Rai|par\n|cant|p2a: Rai|par').some(a=>a.achievementId==='C05'));
 assert.ok(!run('|turn|1\n|cant|p2a: Rai|par\n|turn|2\n|turn|3\n|cant|p2a: Rai|par\n|turn|4\n|cant|p2a: Rai|par').some(a=>a.achievementId==='C05'));
});
test('explicit recoil faint belongs to the affected coach, not the opponent',()=>{
 const x=run('|turn|1\n|-damage|p2a: Rai|0 fnt|[from] item: Life Orb\n|faint|p2a: Rai');
 assert.equal(x.find(a=>a.achievementId==='E03').coachId,'b');
 assert.ok(!x.some(a=>a.achievementId==='E02'));
});
test('exact turn secret candidates are deduplicated by coach',()=>{
 const x=run(Array.from({length:42},(_,i)=>'|turn|'+(i+1)).join('\n'));
 assert.deepEqual(x.filter(a=>a.achievementId==='S20').map(a=>a.coachId),['a','b']);
 assert.equal(PROTOCOL_RULES.length,18);
});
test('ambiguous transformations are withheld and no crit candidate is winner scoped',()=>{
 assert.equal(run('|turn|1\n|-transform|p1a: Pika|p2a: Rai').length,0);
 const x=run('|turn|1\n|-crit|p1a: Pika\n|-sidestart|p2: B|move: Spikes');
 assert.ok(!x.some(a=>['G07','G09'].includes(a.achievementId)));
});
