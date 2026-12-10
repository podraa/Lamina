import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
const base=parserFor('2.32'),next=parserFor('2.33');
function run(events){
 const raw={log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Glimmora','|poke|p1|Ceruledge','|poke|p2|Cinderace','|start','|switch|p1a: Glimmora|Glimmora|100/100','|switch|p2a: Cinderace|Cinderace|100/100','|turn|1','|move|p1a: Glimmora|Toxic Spikes|p2a: Cinderace','|-sidestart|p2: B|move: Toxic Spikes','|move|p2a: Cinderace|Court Change|p2a: Cinderace','|-swapsideconditions','|turn|2','|switch|p1a: Ceruledge|Ceruledge|100/100','|-status|p1a: Ceruledge|psn',...events,'|win|B'].join('\n')};
 const r=compareReplay(raw,'test',base,next);assert.equal(r.changes.length,0);assert.equal(r.candidate.issues.length,0);assert.ok(r.sections.every(x=>x.section==='hpFlow'));return {r,rows:r.evidence.hpFlow.rows.filter(x=>x.direction==='damage'&&x.effect==='Poison')};
}
test('Court Change preserves same-team setter as physical origin, not opposing damage or kill',()=>{
 const {r,rows}=run(['|-damage|p1a: Ceruledge|87/100 psn|[from] psn','|turn|3','|-damage|p1a: Ceruledge|0 fnt|[from] psn','|faint|p1a: Ceruledge']);
 assert.equal(rows.length,1);assert.equal(rows[0].source,'Glimmora');assert.equal(rows[0].sourceSide,'p1');assert.equal(rows[0].target,'Ceruledge');assert.equal(rows[0].amount,100);assert.equal(r.candidate.totals.kills,0);assert.equal(r.candidate.totals.deaths,1);
});
test('origin stays with poisoned individual across switches and hazard removal',()=>{
 const {rows}=run(['|-damage|p1a: Ceruledge|87/100 psn|[from] psn','|turn|3','|switch|p1a: Glimmora|Glimmora|100/100','|-sideend|p1: A|move: Toxic Spikes','|turn|4','|switch|p1a: Ceruledge|Ceruledge|87/100 psn','|-damage|p1a: Ceruledge|74/100 psn|[from] psn']);
 assert.equal(rows.length,1);assert.equal(rows[0].source,'Glimmora');assert.equal(rows[0].amount,26);
});
test('cure followed by unlabelled new status never inherits old origin',()=>{
 const {rows}=run(['|-damage|p1a: Ceruledge|87/100 psn|[from] psn','|turn|3','|-curestatus|p1a: Ceruledge|psn','|-status|p1a: Ceruledge|psn','|-damage|p1a: Ceruledge|74/100 psn|[from] psn']);
 assert.equal(rows.length,2);assert.ok(rows.some(x=>x.source==='Glimmora'&&x.amount===13));assert.ok(rows.some(x=>x.source===null&&x.amount===13));
});
