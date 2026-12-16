import test from 'node:test';
import assert from 'node:assert/strict';
import {EXTENDED_EVENT_RULES,previewExtendedEvents} from '../worker/lamina-achievement-extended-events.mjs';
import {calculateAchievementPreview} from '../worker/lamina-achievement-testing.mjs';
const start='|gametype|singles\n|player|p1|A\n|player|p2|B\n|switch|p1a: Pika|Pikachu|100/100\n|switch|p2a: Rai|Raichu|100/100\n|turn|1\n';
const end='\n|faint|p2a: Rai\n|win|A';
const parsed={players:{p1:'A',p2:'B'},winner:'A'};
const run=body=>previewExtendedEvents(start+body+end,parsed);
test('same Pokémon three misses and next-attempt critical are separate candidates',()=>{
 const miss='|move|p1a: Pika|Thunder|p2a: Rai\n|-miss|p1a: Pika|p2a: Rai';
 const l=[miss,'|turn|2',miss,'|turn|3',miss,'|turn|4','|move|p1a: Pika|Thunder|p2a: Rai','|-crit|p2a: Rai','|-damage|p2a: Rai|0 fnt'].join('\n');
 const r=run(l);assert.equal(r.find(x=>x.id==='C01')?.side,'p1');assert.equal(r.find(x=>x.id==='S26')?.side,'p1');
 assert.ok(!run(l.replace('|turn|4','|turn|4\n|move|p1a: Pika|Growl|p2a: Rai')).some(x=>x.id==='S26'));
});
test('three opposing immunities count only explicit attempted moves',()=>{
 const m='|move|p1a: Pika|Thunder|p2a: Rai\n|-immune|p2a: Rai';
 const r=run([m,'|turn|2',m,'|turn|3',m].join('\n'));
 assert.equal(r.find(x=>x.id==='E10')?.side,'p1');
 assert.ok(!run(m+'\n|-immune|p2a: Rai\n|-immune|p2a: Rai').some(x=>x.id==='E10'));
});
test('mutual switch streak requires three genuine consecutive turns',()=>{
 const lines=[];
 for(let t=1;t<=5;t++){if(t>1)lines.push('|turn|'+t);lines.push(t%2?'|switch|p1a: X|Bulbasaur|100/100':'|switch|p1a: Pika|Pikachu|100/100');if(t<=3)lines.push(t%2?'|switch|p2a: Y|Charmander|100/100':'|switch|p2a: Rai|Raichu|100/100');}
 const r=run(lines.join('\n'));assert.equal(r.find(x=>x.id==='D02')?.side,'p1');assert.equal(r.filter(x=>x.id==='S41').length,2);
});
test('ambiguous identity withheld; integrated previews have unique IDs',()=>{
 assert.equal(run('|-transform|p1a: Pika|p2a: Rai').length,0);
 assert.equal(EXTENDED_EVENT_RULES.length,12);
 const r=calculateAchievementPreview(start+'|move|p1a: Pika|Tackle|p2a: Rai'+end);
 assert.equal(r.results.length,115);assert.equal(new Set(r.results.map(x=>x.id)).size,115);
});
