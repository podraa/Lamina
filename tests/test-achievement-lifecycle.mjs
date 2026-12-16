import test from 'node:test';
import assert from 'node:assert/strict';
import {changedReplayIds,refreshReplayAchievements,afterReplayMutation} from '../worker/lamina-achievement-lifecycle.mjs';
const saved={status:201,body:{saved:true,replayId:'r'}};
const edit={status:200,body:{saved:true}};
test('only committed official imports and edits are candidates',()=>{
 assert.deepEqual(changedReplayIds({replay:'r'},saved),['r']);
 assert.deepEqual(changedReplayIds({action:'set-replay-week',replayId:'r'},edit),['r']);
 assert.deepEqual(changedReplayIds({action:'reprocess-replay',replayId:'r'},edit),['r']);
 for(const [p,r] of [[{replay:'r'},{status:409,body:{saved:true,replayId:'r'}}],[{action:'delete-replay',replayId:'r'},{status:200,body:{saved:true,deleted:true}}],[{action:'set-season-start'},edit],[{action:'validate-replay'},edit]])assert.deepEqual(changedReplayIds(p,r),[]);
});
test('batch only refreshes successful requested writes',()=>{
 const p={action:'reprocess-batch',items:[{replayId:'a'},{replayId:'b'},{replayId:'c'}]};
 const result={status:200,body:{batch:true,results:[{replayId:'a',status:200,saved:true},{replayId:'b',status:409,saved:false},{replayId:'c',status:409,skipped:true},{replayId:'other',status:200,saved:true}]}};
 assert.deepEqual(changedReplayIds(p,result),['a']);
});
test('storage not installed skips recording; isolated errors do not stop other records',async()=>{
 const db={prepare:()=>({bind:()=>({first:async()=>null})})};
 const missing={prepare:()=>({bind:()=>({first:async()=>{throw Error('no such table: battle_achievement_evaluations');}})})};
 const logger={warn:()=>{}};
 let calls=[];
 const record=async(d,l,id)=>{assert.equal(l,'league');calls.push(id);if(id==='bad')throw Error('unavailable');return {status:200,body:{saved:true,awardCount:2}};};
 assert.deepEqual(await refreshReplayAchievements(missing,'league',['a'],{record,logger}),[{status:'storage-not-ready'}]);
 assert.deepEqual(calls,[]);
 assert.deepEqual(await refreshReplayAchievements(db,'league',['bad','a'],{record,logger}),[{status:'unresolved',code:503},{status:'recorded',awardCount:2}]);
 assert.deepEqual(calls,['bad','a']);
});
test('worker schedules refresh after successful mutation without changing replay result',async()=>{
 let job,calls=0;
 const refresh=async(d,l,ids)=>{calls++;assert.deepEqual(ids,['r']);return [{status:'recorded',awardCount:1}];};
 const result=await afterReplayMutation({},'league',{replay:'r'},saved,{waitUntil:p=>{job=p;}},{refresh});
 assert.equal(result.status,201);assert.equal(result.body.saved,true);assert.equal(result.body.achievementRefresh.status,'scheduled');
 await job;assert.equal(calls,1);
 const rejected={status:409,body:{error:'conflict'}};
 assert.equal(await afterReplayMutation({},'league',{replay:'r'},rejected,null,{refresh}),rejected);
 assert.equal(calls,1);
});
test('non-Worker context returns explicit outcome while preserving saved replay',async()=>{
 const result=await afterReplayMutation({},'league',{replay:'r'},saved,null,{refresh:async()=>[{status:'unresolved',code:422}]});
 assert.equal(result.status,201);assert.equal(result.body.saved,true);assert.equal(result.body.achievementRefresh.status,'unresolved');
});
