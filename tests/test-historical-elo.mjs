import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSeasonElo,publicEloProjection} from '../worker/lamina-elo.mjs';
import {historicalOutcome,canonicalReplayId,historicalMapping,ensureHistoricalEloSchema,HISTORICAL_ELO_SCHEMA} from '../worker/lamina-elo-history.mjs';
const fixture={rounds:[{week:'1',matches:[{home:'A',away:'B'}]}]};
const ladder={status:'verified_fixture_based',groups:[{standings:[{team:'A'},{team:'B'}]}],matchResults:[]};
const h={replayId:'gen9natdexdraft-12345',playedAt:100,p1:'A',p2:'B',winnerSide:'p1'};
test('historical results seed current odds without changing official ladder',()=>{const copy=structuredClone(ladder),r=buildSeasonElo(ladder,fixture,[h]);assert.deepEqual(ladder,copy);assert.equal(r.admin.historicalMatches,1);assert.equal(r.admin.currentMatches,0);assert.equal(r.admin.ratings[0].rating,1516);assert.equal(r.fixtures[0].homePercent,55);assert.equal('elo' in publicEloProjection(r),false);});
test('history is chronological, retired teams influence active opponents, duplicate ids rejected',()=>{const second={...h,replayId:'second',playedAt:200,p1:'A',p2:'Retired'};const a=buildSeasonElo(ladder,fixture,[h,second]);assert.deepEqual(a,buildSeasonElo(ladder,fixture,[second,h]));assert.equal(a.admin.ratings.length,2);assert.equal(a.admin.matches,2);assert.equal(buildSeasonElo(ladder,fixture,[h,h]),null);});
test('winner verified against replay protocol and date; private tokens removed',()=>{const id='gen9natdexdraft-12345-'+'a'.repeat(31)+'pw',raw={uploadtime:100,log:'|gametype|singles\n|player|p1|One\n|player|p2|Two\n|win|Two'};assert.equal(canonicalReplayId(id),h.replayId);assert.equal(historicalOutcome(raw,id,200).winnerSide,'p2');assert.throws(()=>historicalOutcome(raw,id,100));assert.throws(()=>historicalOutcome({...raw,log:raw.log+'\n|win|One'},id,200));});

test('historical mapping uses approved unambiguous archival franchise identities',()=>{
 const rows=[{username:'Old Coach',franchiseId:'a'},{username:'oldcoach',franchiseId:'a'},{username:'Other',franchiseId:'b'}];
 assert.equal(historicalMapping(rows,'OLD COACH'),'a');
 assert.equal(historicalMapping(rows,'Missing'),null);
 assert.equal(historicalMapping([...rows,{username:'oldcoach',franchiseId:'b'}],'oldcoach'),null);
 assert.equal(historicalMapping([...rows,{username:'oldcoach',franchiseId:null}],'oldcoach'),null);
});

test('missing historical Elo schema is installed idempotently',async()=>{
 let n=0,batches=0;
 const db={prepare(sql){return {sql,first:async()=>({n})};},async batch(stmts){assert.deepEqual(stmts.map(x=>x.sql),HISTORICAL_ELO_SCHEMA);assert.equal(stmts.length,2);n=2;batches++;}};
 await ensureHistoricalEloSchema(db);await ensureHistoricalEloSchema(db);assert.equal(batches,1);
});
