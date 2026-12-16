import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveBattleAwards,VERIFIED_INTERACTION_RULES} from '../worker/lamina-achievement-awards.mjs';
import {deriveVerifiedDurationAwards,BATTLE_ACHIEVEMENTS} from '../worker/lamina-battle-achievements.mjs';
const prefix='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n';
const suffix='\n|turn|2\n|faint|p2a: Pikachu\n|win|A';
const coaches={p1:'account:a',p2:'account:b'};
const base={leagueId:'league',replayId:'gen9-test-123',coaches};
const cases=[
 ['S22','|move|p1a: A|Tackle|p2a: B\n|-damage|p2a: B|90/100\n|move|p2a: B|Tackle|p1a: A\n|-damage|p1a: A|90/100'],
 ['S39','|move|p1a: A|Protect|p1a: A\n|-singleturn|p1a: A|move: Protect\n|move|p2a: B|Protect|p2a: B\n|-singleturn|p2a: B|move: Protect'],
 ['S40','|move|p1a: A|Splash|p1a: A\n|-fail|p1a: A\n|move|p2a: B|Splash|p2a: B\n|-fail|p2a: B']
];
for(const [id,body] of cases)test(id+' grants one secret award per coach in a verified battle',()=>{
 const log=prefix+body+suffix;
 const parsed={players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p2:['Pikachu']},mons:{x:{side:'p2',species:'Pikachu',deaths:1}}};
 const result=deriveVerifiedDurationAwards({...base,id:base.replayId,parsed,log});
 assert.equal(result.status,'evaluated');
 const matches=result.awards.filter(a=>a.achievementId===id);
 assert.equal(matches.length,2);assert.deepEqual(matches.map(a=>a.coachId),Object.values(coaches));
 assert.ok(matches.every(a=>a.evidence.turn===1&&a.evidence.kind==='same-turn-interaction'));
 assert.equal(new Set(result.awards.map(a=>a.key)).size,result.awards.length);
 assert.equal(deriveVerifiedDurationAwards({...base,id:base.replayId,parsed,log:log.replace('|win|A','|message|B forfeited.\n|win|A')}).status,'unresolved');
});
test('multiple matches award only once per coach; mutual misses stay provisional',()=>{
 const body=cases[0][1];
 const log=prefix+body+'\n|turn|2\n'+body+'\n|turn|3\n|win|A';
 assert.equal(deriveBattleAwards({...base,log}).awards.filter(a=>a.achievementId==='S22').length,2);
 const miss=prefix+'|move|p1a: A|Thunder|p2a: B\n|-miss|p1a: A|p2a: B\n|move|p2a: B|Thunder|p1a: A\n|-miss|p2a: B|p1a: A'+suffix;
 assert.ok(deriveBattleAwards({...base,log:miss}).awards.every(a=>!['S06','S07'].includes(a.achievementId)));
 assert.ok(VERIFIED_INTERACTION_RULES.every(r=>r.secret&&BATTLE_ACHIEVEMENTS.some(d=>d.id===r.id)));
});
test('same move with no explicit hit and failed protect are not granted',()=>{
 const log=prefix+'|move|p1a: A|Tackle|p2a: B\n|-damage|p2a: B|90/100\n|move|p2a: B|Tackle|p1a: A'+suffix;
 assert.ok(deriveBattleAwards({...base,log}).awards.every(a=>a.achievementId!=='S22'));
 const p=prefix+'|move|p1a: A|Protect|p1a: A\n|-fail|p1a: A\n|move|p2a: B|Protect|p2a: B\n|-singleturn|p2a: B|move: Protect'+suffix;
 assert.ok(deriveBattleAwards({...base,log:p}).awards.every(a=>a.achievementId!=='S39'));
});
