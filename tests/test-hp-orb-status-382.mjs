import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
const base=parserFor('2.31'),next=parserFor('2.32');
function run(events){
 const raw={log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Hariyama','|poke|p1|Mew','|poke|p2|Pikachu','|start','|switch|p1a: Hariyama|Hariyama|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|turn|1',...events,'|win|B'].join('\n')};
 const r=compareReplay(raw,'test',base,next);assert.equal(r.changes.length,0);assert.equal(r.candidate.issues.length,0);assert.ok(r.sections.every(x=>x.section==='hpFlow'));return r.evidence.hpFlow.rows.filter(x=>x.direction==='damage'&&x.category==='Status');
}
test('explicit orb origin persists by physical identity, not active slot',()=>{
 const rows=run(['|-status|p1a: Hariyama|brn|[from] item: Flame Orb','|-damage|p1a: Hariyama|94/100 brn|[from] brn','|turn|2','|switch|p1a: Mew|Mew|100/100','|-status|p1a: Mew|brn','|-damage|p1a: Mew|94/100 brn|[from] brn','|turn|3','|switch|p1a: Hariyama|Hariyama|94/100 brn','|-damage|p1a: Hariyama|88/100 brn|[from] brn']);
 assert.equal(rows.find(x=>x.target==='Hariyama').source,'Hariyama');assert.equal(rows.find(x=>x.target==='Hariyama').amount,12);assert.equal(rows.find(x=>x.target==='Mew').source,null);
});
test('Toxic Orb supports both psn and tox residual protocol tags',()=>{
 const rows=run(['|-status|p1a: Hariyama|tox|[from] item: Toxic Orb','|-damage|p1a: Hariyama|94/100 tox|[from] psn','|turn|2','|-damage|p1a: Hariyama|82/100 tox|[from] tox']);
 assert.equal(rows.length,1);assert.equal(rows[0].source,'Hariyama');assert.equal(rows[0].amount,18);
});
test('cure and new unlabelled burn do not inherit old orb source',()=>{
 const rows=run(['|-status|p1a: Hariyama|brn|[from] item: Flame Orb','|-damage|p1a: Hariyama|94/100 brn|[from] brn','|turn|2','|-curestatus|p1a: Hariyama|brn','|-status|p1a: Hariyama|brn','|-damage|p1a: Hariyama|88/100 brn|[from] brn']);
 assert.equal(rows.length,2);assert.ok(rows.some(x=>x.source==='Hariyama'&&x.amount===6));assert.ok(rows.some(x=>x.source===null&&x.amount===6));
});
test('opposing burn still has its real attacker; no self credit',()=>{
 const rows=run(['|move|p2a: Pikachu|Will-O-Wisp|p1a: Hariyama','|-status|p1a: Hariyama|brn','|-damage|p1a: Hariyama|94/100 brn|[from] brn']);
 assert.equal(rows[0].source,'Pikachu');assert.equal(rows[0].sourceSide,'p2');
});
