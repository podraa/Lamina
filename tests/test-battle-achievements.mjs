import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveVerifiedDurationAwards,publicReplayId} from '../worker/lamina-battle-achievements.mjs';
const parsed={players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p2:['Pikachu']},mons:{x:{side:'p2',species:'Pikachu',deaths:1}}};
const log='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|faint|p2a: Pikachu\n|win|A';
const input={leagueId:'league',id:'gen9-test-123',parsed,log,coaches:{p1:'account:old',p2:'account:new'}};
test('normal completed official result gives the historical winner one award',()=>{
 const r=deriveVerifiedDurationAwards(input);
 assert.equal(r.status,'evaluated');
 assert.equal(r.awards.length,1);
 assert.equal(r.awards[0].coachId,'account:old');
 assert.equal(r.awards[0].achievementId,'G04');
});
test('forfeit, unfinished roster, and conflicting stored winner are not awards',()=>{
 for(const x of [
 {...input,log:log.replace('|win|A','|message|B forfeited.\n|win|A')},
 {...input,log:log.replace('|faint|p2a: Pikachu\n','')},
 {...input,parsed:{...parsed,winner:'B'}},
 {...input,parsed:{...parsed,teamRoster:{p2:['Pikachu','Raichu']}}}
 ])assert.equal(deriveVerifiedDurationAwards(x).status,'unresolved');
});
test('private replay token is never part of an award identity',()=>{
 const privateId=input.id+'-'+'a'.repeat(31)+'pw';
 assert.equal(publicReplayId(privateId),input.id);
 assert.equal(deriveVerifiedDurationAwards({...input,id:privateId}).awards[0].replayId,input.id);
});
