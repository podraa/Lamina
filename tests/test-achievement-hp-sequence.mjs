import test from 'node:test';
import assert from 'node:assert/strict';
import {previewHpSequence,HP_SEQUENCE_RULES} from '../worker/lamina-achievement-hp-sequence.mjs';
import {AWARD_PROTOCOL_IDS} from '../worker/lamina-achievement-protocol.mjs';
import {deriveVerifiedDurationAwards,BATTLE_ACHIEVEMENTS} from '../worker/lamina-battle-achievements.mjs';
const prefix='|gametype|singles\n|player|p1|A\n|player|p2|B\n|switch|p1a: Pika|Pikachu|100/100\n|switch|p2a: Rai|Raichu|100/100\n|turn|1\n';
const end='\n|move|p1a: Pika|Tackle|p2a: Rai\n|-damage|p2a: Rai|0 fnt\n|faint|p2a: Rai\n|win|A';
const parsed={players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p1:['Pikachu'],p2:['Raichu']},mons:{x:{side:'p2',species:'Raichu',deaths:1}}};
const run=body=>previewHpSequence(prefix+body+end,parsed);
test('HP candidates use displayed percent, direct attack and correct recipient',()=>{
 const r=run('|move|p2a: Rai|Thunderbolt|p1a: Pika\n|-crit|p1a: Pika\n|-supereffective|p1a: Pika\n|-damage|p1a: Pika|1/100\n|-heal|p1a: Pika|100/100');
 for(const id of ['B01','B02','B03','B08','S28','A04'])assert.equal(r.find(x=>x.id===id)?.side,'p1',id);
 assert.equal(HP_SEQUENCE_RULES.length,24);
});
test('raw HP and ambiguous forms withhold candidates',()=>{
 assert.equal(run('|-damage|p1a: Pika|37/200').length,0);
 assert.equal(run('|-transform|p1a: Pika|p2a: Rai').length,0);
});
test('explicit protocol award rules are persisted through normal completion guard only',()=>{
 const log=prefix+'|move|p1a: Pika|Splash|p1a: Pika\n|-fail|p1a: Pika'+end;
 const args={leagueId:'L',id:'gen9-test-123',parsed,coaches:{p1:'a',p2:'b'},log};
 const result=deriveVerifiedDurationAwards(args);
 assert.equal(result.status,'evaluated');
 assert.equal(result.awards.find(a=>a.achievementId==='E16').coachId,'a');
 assert.ok(result.awards.every(a=>!HP_SEQUENCE_RULES.some(d=>d.id===a.achievementId)));
 assert.equal(deriveVerifiedDurationAwards({...args,log:log.replace('|win|A','|message|B forfeited\n|win|A')}).status,'unresolved');
 assert.ok(AWARD_PROTOCOL_IDS.every(id=>BATTLE_ACHIEVEMENTS.some(d=>d.id===id)));
 assert.equal(AWARD_PROTOCOL_IDS.length,16);
});
