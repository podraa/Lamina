import test from 'node:test';import assert from 'node:assert/strict';
import {CONFIRMED_BATCH_IDS,confirmBatch} from '../worker/lamina-achievement-confirmation.mjs';
import {BATCH_RULE_REVIEW,PROMOTED_BATCH_RULES,derivePromotedBatchAwards} from '../worker/lamina-achievement-promotion.mjs';
import {calculateAchievementPreview} from '../worker/lamina-achievement-testing.mjs';
import {BATTLE_ACHIEVEMENTS,deriveVerifiedDurationAwards} from '../worker/lamina-battle-achievements.mjs';
const base=['|gametype|singles','|player|p1|A','|player|p2|B','|teamsize|p1|1','|teamsize|p2|1','|poke|p1|Pikachu','|poke|p2|Raichu','|switch|p1a: A|Pikachu|100/100','|switch|p2a: B|Raichu|100/100','|turn|1'];
const finish=['|move|p1a: A|Tackle|p2a: B','|-damage|p2a: B|0 fnt','|faint|p2a: B','|win|A'];
const check=(id,side,lines,end=finish,pre=base)=>{const r=confirmBatch([...pre,...lines,...end].join('\n'));assert.equal(r.eligible,true,JSON.stringify(r));assert.equal(r.matches.find(x=>x.id===id&&x.side===side)?.id,id,JSON.stringify(r.matches));return r;};
test('Metronome and one-hit KO markers',()=>{check('A10','p1',[],['|move|p1a: A|Tackle|p2a: B|[from] move: Metronome',...finish.slice(1)]);check('C09','p1',[],['|move|p1a: A|Fissure|p2a: B','|-ohko|',...finish.slice(1)]);});
test('three consecutive Protect successes',()=>{const p='|move|p1a: A|Protect|p1a: A',ok='|-singleturn|p1a: A|Protect';check('B07','p1',[p,ok,'|turn|2',p,ok,'|turn|3',p,ok,'|turn|4']);const r=confirmBatch([...base,p,ok,'|turn|2',p,'|-fail|p1a: A','|turn|3',p,ok,'|turn|4',...finish].join('\n'));assert.ok(!r.matches.some(x=>x.id==='B07'));});
test('full HP recovery attempt and Struggle finish',()=>{check('E09','p1',['|move|p1a: A|Recover|p1a: A','|-fail|p1a: A']);check('E19','p1',[],['|move|p1a: A|Struggle|p2a: B',...finish.slice(1)]);});
test('all hazard layers established',()=>{const lines=[];for(const name of ['Stealth Rock','Spikes','Spikes','Spikes','Toxic Spikes','Toxic Spikes'])lines.push('|move|p1a: A|'+name+'|p2a: B','|-sidestart|p2: B|move: '+name);check('F03','p1',lines);});
test('three distinct statuses with cures',()=>{check('F11','p1',['|-status|p1a: A|brn','|-curestatus|p1a: A|brn','|-status|p1a: A|par','|-curestatus|p1a: A|par','|-status|p1a: A|psn']);});
test('same-turn miss then crit faint and Weakness Policy faint',()=>{check('S05','p2',['|move|p2a: B|Thunder|p1a: A','|-miss|p2a: B|p1a: A'],['|move|p1a: A|Tackle|p2a: B','|-crit|p2a: B',...finish.slice(1)]);check('S48','p2',['|-boost|p2a: B|atk|2|[from] item: Weakness Policy']);});
test('boots removal followed by hazard faint',()=>{check('S09','p2',['|move|p1a: A|Knock Off|p2a: B','|-damage|p2a: B|10/100','|-enditem|p2a: B|Heavy-Duty Boots|[from] move: Knock Off','|turn|2'],['|-damage|p2a: B|0 fnt|[from] Stealth Rock','|faint|p2a: B','|win|A']);});
test('six distinct attackers and five-down comeback',()=>{const p=['Pikachu','Bulbasaur','Charmander','Squirtle','Caterpie','Weedle'],q=['Raichu','Ivysaur','Charmeleon','Wartortle','Metapod','Kakuna'];const pre=base.slice(0,3).concat(['|teamsize|p1|6','|teamsize|p2|6'],p.map(x=>'|poke|p1|'+x),q.map(x=>'|poke|p2|'+x),['|switch|p1a: P0|'+p[0]+'|100/100','|switch|p2a: Q0|'+q[0]+'|100/100','|turn|1']);const lines=[];for(let i=0;i<6;i++){if(i){lines.push('|turn|'+(i+1),'|switch|p1a: P'+i+'|'+p[i]+'|100/100','|switch|p2a: Q'+i+'|'+q[i]+'|100/100');}lines.push('|move|p1a: P'+i+'|Tackle|p2a: Q'+i,'|-damage|p2a: Q'+i+'|0 fnt','|faint|p2a: Q'+i);}check('A12','p1',lines,['|win|A'],pre);const c=[];for(let i=0;i<5;i++){if(i)c.push('|turn|'+(i+1),'|switch|p1a: P'+i+'|'+p[i]+'|100/100');c.push('|move|p2a: Q0|Tackle|p1a: P'+i,'|-damage|p1a: P'+i+'|0 fnt','|faint|p1a: P'+i);}c.push('|turn|6','|switch|p1a: P5|'+p[5]+'|100/100');for(let i=0;i<6;i++){if(i)c.push('|turn|'+(6+i),'|switch|p2a: Q'+i+'|'+q[i]+'|100/100');c.push('|move|p1a: P5|Tackle|p2a: Q'+i,'|-damage|p2a: Q'+i+'|0 fnt','|faint|p2a: Q'+i);}check('G02','p1',c,['|win|A'],pre);});
test('1% retaliation and ambiguous logs',()=>{check('S03','p1',['|move|p2a: B|Thunder|p1a: A','|-damage|p1a: A|1/100']);assert.equal(confirmBatch([...base,'|-transform|p1a: A|p2a: B',...finish].join('\n')).eligible,false);assert.equal(confirmBatch([...base,'|win|A'].join('\n')).eligible,false);assert.equal(CONFIRMED_BATCH_IDS.length,58);});
test('all 85 reviewed, 71 promoted, 14 withheld; no duplicate public IDs',()=>{assert.equal(BATCH_RULE_REVIEW.length,85);assert.equal(PROMOTED_BATCH_RULES.length,71);assert.equal(BATCH_RULE_REVIEW.filter(r=>r.state==='preview-only').length,14);assert.equal(new Set(BATTLE_ACHIEVEMENTS.map(r=>r.id)).size,101);assert.equal(BATTLE_ACHIEVEMENTS.length,101);assert.equal(PROMOTED_BATCH_RULES.find(r=>r.id==='S03').name,'Perfectly Calculated');});
test('real coach binding and verified writer use same batch',()=>{const log=[...base,...finish].join('\n'),coaches={p1:'account:a',p2:'account:b'},parsed={players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p1:['Pikachu'],p2:['Raichu']},mons:{b:{side:'p2',species:'Raichu',deaths:1}}};const args={leagueId:'L',id:'gen9-test-123',replayId:'gen9-test-123',log,coaches,parsed};const batch=derivePromotedBatchAwards(args);assert.equal(batch.status,'evaluated');assert.equal(batch.awards.find(a=>a.achievementId==='A04').coachId,'account:a');assert.equal(batch.awards.find(a=>a.achievementId==='E01').coachId,'account:b');const r=deriveVerifiedDurationAwards(args);assert.equal(r.status,'evaluated');assert.ok(batch.awards.every(a=>r.awards.some(b=>b.key===a.key)));assert.equal(new Set(r.awards.map(a=>a.key)).size,r.awards.length);assert.equal(derivePromotedBatchAwards({...args,coaches:{p1:'a',p2:'a'}}).awards.length,0);assert.equal(deriveVerifiedDurationAwards({...args,parsed:{...parsed,winner:'B'}}).status,'unresolved');});

test('testing hub reports screening and independent confirmation separately',()=>{const r=calculateAchievementPreview([...base,...finish].join('\n'));const a=r.results.find(x=>x.id==='A04');assert.equal(a.status,'matched');assert.equal(a.confirmationStatus,'matched');assert.equal(a.awardState,'award-enabled');assert.equal(a.confirmationEvidence[0].side,'p1');const withheld=r.results.find(x=>x.id==='B01');assert.equal(withheld.awardState,'preview-only');assert.ok(withheld.reviewReason);assert.ok(!Object.hasOwn(withheld,'confirmationStatus'));});

test('Double Trouble is shared; Karma belongs only to the second miss',()=>{
 const misses=['|move|p1a: A|Thunder|p2a: B','|-miss|p1a: A|p2a: B','|move|p2a: B|Thunder|p1a: A','|-miss|p2a: B|p1a: A'];
 const r=check('S06','p1',[...misses,'|turn|2']);
 assert.deepEqual(r.matches.filter(x=>x.id==='S06').map(x=>x.side).sort(),['p1','p2']);
 assert.deepEqual(r.matches.filter(x=>x.id==='S07').map(x=>x.side),['p2']);
 const x=confirmBatch([...base,...misses.slice(0,2),'|turn|2',...misses.slice(2),'|turn|3',...finish].join('\n'));
 assert.ok(!x.matches.some(x=>['S06','S07'].includes(x.id)));
});
test('displayed recovery thresholds and same-turn critical recovery',()=>{
 const hit=['|move|p2a: B|Thunder|p1a: A','|-crit|p1a: A','|-damage|p1a: A|5/100','|-heal|p1a: A|100/100'];
 const r=check('B03','p1',hit);assert.ok(r.matches.some(x=>x.id==='S28'&&x.side==='p1'));
 check('B06','p1',[...hit,'|turn|2',...hit,'|turn|3',...hit]);
 const x=confirmBatch([...base,...hit.slice(0,3),'|turn|2',hit[3],...finish].join('\n'));
 assert.ok(!x.matches.some(x=>x.id==='S28'));
});
test('five ordinary switch turns, three mutual turns, and leaving before acting',()=>{
 const lines=[];
 for(let t=1;t<=5;t++){if(t>1)lines.push('|turn|'+t);lines.push(t%2?'|switch|p1a: X|Bulbasaur|100/100':'|switch|p1a: A|Pikachu|100/100');if(t<=3)lines.push(t%2?'|switch|p2a: Y|Charmander|100/100':'|switch|p2a: B|Raichu|100/100');}
 const end=['|move|p1a: X|Tackle|p2a: Y','|-damage|p2a: Y|0 fnt','|faint|p2a: Y','|win|A'];
 const r=check('D02','p1',lines,end);assert.equal(r.matches.filter(x=>x.id==='S41').length,2);assert.ok(r.matches.some(x=>x.id==='D08'));
});
test('five distinct hazard removals with explicit owner',()=>{
 const lines=[];for(let i=1;i<=5;i++){if(i>1)lines.push('|turn|'+i);lines.push('|move|p2a: B|Spikes|p1a: A','|-sidestart|p1: A|move: Spikes','|move|p1a: A|Rapid Spin|p2a: B','|-sideend|p1: A|move: Spikes');}check('F04','p1',lines);
});
test('final miss and residual finish, not an earlier miss',()=>{
 const miss=['|move|p1a: A|Thunder|p2a: B','|-miss|p1a: A|p2a: B'],end=['|-damage|p2a: B|0 fnt|[from] psn','|faint|p2a: B','|win|A'];
 const r=check('S01','p1',miss,end);assert.ok(r.matches.some(x=>x.id==='S44'));
 const x=confirmBatch([...base,...miss,'|turn|2',...finish].join('\n'));assert.ok(!x.matches.some(x=>['S01','S44'].includes(x.id)));
});
test('explicit clear and copy followed by direct knockout',()=>{
 check('S34','p1',['|-boost|p2a: B|atk|2','|move|p1a: A|Clear Smog|p2a: B','|-clearboost|p2a: B','|turn|2']);
 check('S36','p1',['|-boost|p2a: B|atk|2','|move|p1a: A|Psych Up|p2a: B','|-copyboost|p1a: A|p2a: B']);
});
test('item removed, same attacker status then knockout',()=>{
 check('S32','p1',['|move|p1a: A|Knock Off|p2a: B','|-enditem|p2a: B|Leftovers|[from] move: Knock Off','|turn|2','|move|p1a: A|Toxic|p2a: B','|-status|p2a: B|tox','|turn|3']);
});
test('three explicit failures then confirmed damaging success',()=>{
 const lines=[];for(let i=1;i<=3;i++){if(i>1)lines.push('|turn|'+i);lines.push('|move|p1a: A|Tackle|p2a: B','|-fail|p1a: A');}lines.push('|turn|4');check('S45','p1',lines);
});
