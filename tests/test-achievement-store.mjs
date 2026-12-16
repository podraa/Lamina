import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileBattleAwards,readCoachAchievements} from '../worker/lamina-achievement-store.mjs';
const fixture={leagueId:'l',replayId:'r',coaches:{p1:'a',p2:'b'},log:'|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|win|A'};
function mock(){const batches=[],queries=[];return {batches,queries,prepare(sql){return {bind(...args){const statement={sql,args,all:async()=>({results:[]})};queries.push(statement);return statement;}}},async batch(statements){batches.push(statements);}}}
test('reconciliation replaces only scoped replay in one batch',async()=>{const db=mock();await reconcileBattleAwards(db,fixture);assert.equal(db.batches.length,1);assert.equal(db.batches[0].length,2);assert.deepEqual(db.batches[0][0].args,['l','r']);assert.deepEqual(db.batches[0][1].args.slice(0,4),['l','r','a','G04']);});
test('unresolved replay leaves existing records untouched',async()=>{const db=mock();await reconcileBattleAwards(db,{...fixture,log:'|turn|1'});assert.equal(db.batches.length,0);});
test('collection is scoped to league and coach',async()=>{const db=mock();await readCoachAchievements(db,'l','a');assert.deepEqual(db.queries[0].args,['l','a']);await assert.rejects(readCoachAchievements(db,'','a'));});
