import test from 'node:test';
import assert from 'node:assert/strict';
import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
const base=parserFor('2.33'),next=parserFor('2.34');
const guard=['|move|p1a: Fire|Burning Bulwark|p1a: Fire','|-singleturn|p1a: Fire|move: Protect'];
const attack=['|move|p2a: Fish|Fishious Rend|p1a: Fire','|-activate|p1a: Fire|move: Protect'];
const status='|-status|p2a: Fish|brn';
const tick='|-damage|p2a: Fish|94/100 brn|[from] brn';
function run(events){
 const raw={formatid:'gen9natdexdraft',log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Gouging Fire','|poke|p1|Pikachu','|poke|p2|Dracovish','|start','|switch|p1a: Fire|Gouging Fire|100/100','|switch|p2a: Fish|Dracovish|100/100','|turn|1',...events,'|win|A'].join('\n')};
 const r=compareReplay(raw,'test',base,next);assert.equal(r.candidate.issues.length,0);assert.ok(!r.sections.some(x=>/^luck/i.test(x.section)));return r;
}
test('Burning Bulwark credits defender for residual burn even after switching',()=>{
 const r=run([...guard,...attack,status,tick,'|turn|2','|switch|p1a: Pikachu|Pikachu|100/100','|-damage|p2a: Fish|88/100 brn|[from] brn','|turn|3','|-damage|p2a: Fish|0 fnt|[from] brn','|faint|p2a: Fish']);
 const row=r.evidence.hpFlow.rows.find(x=>x.effect==='Burn');assert.equal(row.source,'Gouging Fire');assert.equal(row.amount,100);
 assert.equal(r.candidate.totals.kills,1);assert.equal(r.candidate.totals.indirectDamage,100);
 assert.equal(r.candidate.attribution.unattributedDamage,0);
});
test('ordinary Protect, stale guard, nonadjacent or explicitly self-inflicted burn cannot inherit guard credit',()=>{
 for(const events of [
 ['|move|p1a: Fire|Protect|p1a: Fire',guard[1],...attack,status,tick],
 [...guard,'|turn|2',...attack,status,tick],
 [...guard,...attack,'|-activate|p1a: Fire|item: Leftovers',status,tick],
 [...guard,...attack,status+'|[from] item: Flame Orb',tick],
 [guard[0],...attack,status,tick]
 ]){
 const r=run(events);assert.equal(r.changes.length,0);assert.equal(r.candidate.totals.indirectDamage,0);
 }
});
test('cure clears previously credited guard burn',()=>{
 const r=run([...guard,...attack,status,tick,'|turn|2','|-curestatus|p2a: Fish|brn',status,'|-damage|p2a: Fish|88/100 brn|[from] brn']);
 const rows=r.evidence.hpFlow.rows.filter(x=>x.effect==='Burn');assert.ok(rows.some(x=>x.source==='Gouging Fire'&&x.amount===6));assert.ok(rows.some(x=>x.source===null&&x.amount===6));
});
