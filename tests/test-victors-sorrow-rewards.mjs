import test from 'node:test';
import assert from 'node:assert/strict';
import {PATHS,REWARDS,normalizeLedger,recordPreviewClear,masteryEarned,newJourney,visitStage,appendTrial,verifyVictorClear} from '../public/private-preview/victors-sorrow-rewards.js';
test('Each path owns a genuinely separate reward set; replays add clears but do not duplicate rewards',()=>{
 let ledger=normalizeLedger({truth:-2,ideals:'9',corruption:Infinity,mastery:100});
 assert.deepEqual(ledger,{truth:0,ideals:0,corruption:0});
 ledger=recordPreviewClear(ledger,'truth');ledger=recordPreviewClear(ledger,'truth');
 assert.equal(ledger.truth,2);assert.equal(masteryEarned(ledger),false);
 ledger=recordPreviewClear(ledger,'ideals');ledger=recordPreviewClear(ledger,'corruption');
 assert.equal(masteryEarned(ledger),true);assert.equal(REWARDS.mastery.title,'Victor Unbound');
 for(const key of ['crest','banner','theme','title','relic'])assert.equal(new Set(PATHS.map(r=>REWARDS[r][key])).size,3);
 assert.deepEqual(recordPreviewClear(ledger,'mastery'),ledger);
});
test('Admin stage selection cannot earn a path set; a journey must clear all four stages in order',()=>{
 const practice=newJourney('truth');visitStage(practice,4,1);assert.equal(practice.eligible,false);assert.equal(appendTrial(practice,{stage:4}),false);assert.equal(verifyVictorClear(practice).ok,false);
 const run=newJourney('ideals');visitStage(run,1,1);assert.equal(run.eligible,true);assert.equal(appendTrial(run,{stage:1}),true);assert.equal(appendTrial(run,{stage:3}),false);assert.equal(run.eligible,false);
});
test('A claimed finished state, incomplete trace or fabricated action cannot verify a full quest',()=>{
 const trace=stage=>({stage,party:[1,2,4],actions:[{type:'move',dx:1,dy:0}],finished:true});
 const p={route:'truth',eligible:true,trials:[1,2,3,4].map(trace)};
 assert.equal(verifyVictorClear(p).ok,false);
 assert.equal(verifyVictorClear({...p,trials:p.trials.slice(0,3)}).ok,false);
 p.trials[0].actions=[{type:'finish'}];assert.equal(verifyVictorClear(p).ok,false);
 assert.equal(verifyVictorClear({...p,eligible:false}).ok,false);
});
