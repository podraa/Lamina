import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveBattleAwards} from '../worker/lamina-achievement-awards.mjs';
const fixture={leagueId:'league',replayId:'battle',coaches:{p1:'former-coach',p2:'current-coach'},log:'|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|win|A'};
test('historical winner gets speedrun award with stable identity',()=>{
 const result=deriveBattleAwards(fixture);
 assert.equal(result.status,'evaluated');
 assert.equal(result.awards.length,1);
 assert.equal(result.awards[0].achievementId,'G04');
 assert.equal(result.awards[0].coachId,'former-coach');
 assert.deepEqual(result,deriveBattleAwards(fixture));
});
test('corrected winner changes attribution',()=>{
 const result=deriveBattleAwards({...fixture,log:fixture.log.replace('|win|A','|win|B')});
 assert.equal(result.awards[0].coachId,'current-coach');
 assert.notEqual(result.awards[0].key,deriveBattleAwards(fixture).awards[0].key);
});
test('invalid replay and ambiguous identity cannot award',()=>{
 assert.deepEqual(deriveBattleAwards({...fixture,log:'|turn|1'}),{status:'unresolved',awards:[]});
 assert.throws(()=>deriveBattleAwards({...fixture,coaches:{p1:'same',p2:'same'}}));
});
