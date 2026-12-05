import test from 'node:test';
import assert from 'node:assert/strict';
import {projectLadder,replayMvpCandidates} from '../worker/lamina-ladder.mjs';
import {verifyMatchPicks} from '../worker/lamina-mvp.mjs';
const snapshot={settings:{franchises:{Home:'a',Away:'b'},rosters:{Home:['Gholdengo'],Away:['Pikachu']}}};
const fixture={rounds:[{week:'1',matches:[{home:'Home',away:'Away'}]}]};
const people=['Home','Away'].map(franchiseName=>({franchiseName,participation:'participating'}));
const aliases=[{showdownUsername:'Battlebane1100',franchiseName:'Home'},{showdownUsername:'Opponent',franchiseName:'Away'}];
const replay={week:'1',players:{p1:'Battlebane1100',p2:'Opponent'},winner:'Battlebane1100',teamRoster:{p1:['Metagross','Garchomp','Corviknight'],p2:['Pikachu','Rotom-Wash','Togekiss']},mons:{pikachu:{side:'p2',species:'Pikachu',deaths:1},rotom:{side:'p2',species:'Rotom-Wash',deaths:1},togekiss:{side:'p2',species:'Togekiss',deaths:1}}};
const rows=[{replayId:'game1',replayData:JSON.stringify(replay)}];
const project=(r=rows,a=aliases)=>projectLadder(snapshot,fixture,people,r,a,{includeMvpCandidates:true});
test('historical match candidates include traded-away Metagross, exclude new acquisitions and permit both sides',()=>{
 const m=project().matchResults[0];
 assert.ok(m.mvpCandidates.includes('Metagross'));
 assert.ok(!m.mvpCandidates.includes('Gholdengo'));
 assert.deepEqual(verifyMatchPicks(m.mvpCandidates,['metagross','Pikachu','Rotom-Wash']),['Metagross','Pikachu','Rotom-Wash']);
 assert.equal(verifyMatchPicks(m.mvpCandidates,['Gholdengo','Pikachu','Metagross']),null);
 assert.equal(verifyMatchPicks(m.mvpCandidates,['Metagross','metagross','Pikachu']),null);
 assert.equal(projectLadder(snapshot,fixture,people,rows,aliases).matchResults[0].mvpCandidates,undefined);
});
test('missing, duplicate, wrong-week or unmapped replay does not create candidate list',()=>{
 assert.equal(project([]).matchResults.length,0);
 assert.equal(project([...rows,{...rows[0],replayId:'game2'}]).matchResults.length,0);
 assert.equal(project([{replayId:'game1',replayData:JSON.stringify({...replay,week:'2'})}]).matchResults.length,0);
 assert.equal(project(rows,[]).matchResults.length,0);
 assert.deepEqual(replayMvpCandidates({...replay,teamRoster:{p1:['Metagross']}}),[]);
});
test('permanent Mega form follows its historical slot and other observed species are not added',()=>{
 const r={...replay,teamRoster:{...replay.teamRoster,p1:['Metagross','Garchomp','Corviknight']},mons:{...replay.mons,mega:{side:'p1',species:'Metagross-Mega'},transformed:{side:'p1',species:'Mewtwo'}}};
 const c=replayMvpCandidates(r);
 assert.ok(c.includes('Metagross-Mega'));assert.ok(!c.includes('Metagross'));assert.ok(!c.includes('Mewtwo'));
});
