import test from 'node:test';
import assert from 'node:assert/strict';
import {INTERACTION_SEQUENCE_RULES,previewInteractionSequences} from '../worker/lamina-achievement-interaction-sequence.mjs';
import {calculateAchievementPreview} from '../worker/lamina-achievement-testing.mjs';
import {BATTLE_ACHIEVEMENTS} from '../worker/lamina-battle-achievements.mjs';
import {BATCH_RULE_REVIEW} from '../worker/lamina-achievement-promotion.mjs';
const start='|gametype|singles\n|player|p1|A\n|player|p2|B\n|switch|p1a: A|Pikachu|100/100\n|switch|p2a: B|Raichu|100/100\n|turn|1\n';
const end='\n|move|p1a: A|Tackle|p2a: B\n|-damage|p2a: B|0 fnt\n|faint|p2a: B\n|win|A';
const parsed={players:{p1:'A',p2:'B'},winner:'A'};
const run=body=>previewInteractionSequences(start+body+end,parsed);
test('explicit full HP recovery and low HP Wish pass credit the recipient',()=>{
 const a=run('|move|p1a: A|Recover|p1a: A\n|-fail|p1a: A\n|-damage|p1a: A|5/100\n|-heal|p1a: A|55/100|[from] move: Wish|[wisher] Friend');
 for(const id of ['E09','E17','S16'])assert.equal(a.find(x=>x.id===id)?.side,'p1',id);
});
test('Focus Sash retaliation requires direct lethal evidence and confirmed faint',()=>{
 const body='|move|p2a: B|Thunderbolt|p1a: A\n|-enditem|p1a: A|Focus Sash\n|-damage|p1a: A|1/100';
 const a=run(body);
 for(const id of ['B09','S02'])assert.equal(a.find(x=>x.id===id)?.side,'p1');
 assert.ok(!run(body+'\n|turn|2').some(x=>x.id==='S02'));
});
test('repeated misses count only explicit attempts of one move',()=>{
 const body=[1,2,3].map(t=>(t===1?'':'|turn|'+t+'\n')+'|move|p2a: B|Thunder|p1a: A\n|-miss|p2a: B|p1a: A').join('\n');
 assert.equal(run(body).find(x=>x.id==='C10')?.side,'p2');
 assert.ok(!run(body+'\n|turn|4\n|move|p2a: B|Thunder|p1a: A\n|-damage|p1a: A|80/100').some(x=>x.id==='C10'));
});
test('same move KO recoil requires direct knockout and own faint',()=>{
 const l=start+'|move|p1a: A|Double-Edge|p2a: B\n|-damage|p2a: B|0 fnt\n|faint|p2a: B\n|-damage|p1a: A|0 fnt|[from] Recoil\n|faint|p1a: A\n|win|A';
 assert.equal(previewInteractionSequences(l,parsed).find(x=>x.id==='S08')?.side,'p1');
});
test('batch screening remains read-only and ambiguous identity is withheld',()=>{
 assert.equal(INTERACTION_SEQUENCE_RULES.length,31);
 assert.ok(INTERACTION_SEQUENCE_RULES.every(x=>BATTLE_ACHIEVEMENTS.some(a=>a.id===x.id)===(BATCH_RULE_REVIEW.find(r=>r.id===x.id)?.state==='award-enabled')));
 assert.equal(run('|-transform|p1a: A|p2a: B').length,0);
 const r=calculateAchievementPreview(start+'|move|p1a: A|Recover|p1a: A'+end);
 assert.equal(r.results.length,115);
 const candidate=r.results.find(x=>x.id==='E09');
 assert.equal(candidate.provisional,true);assert.equal(candidate.status,'matched');
 assert.equal(candidate.awardState,'award-enabled');assert.equal(candidate.confirmationStatus,'unresolved');
 assert.equal(new Set(r.results.map(x=>x.id)).size,r.results.length);
});
