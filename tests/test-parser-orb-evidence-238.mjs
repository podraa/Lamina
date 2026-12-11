import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function load(version){const window={SBL:{}};vm.runInNewContext(readFileSync(new URL('../public/parser-v'+version+'.js',import.meta.url),'utf8'),{window});return window.SBL.replays.parseLog;}
const parse=load('2.38'),previous=load('2.37');
function raw(species,item,status,tag=''){return {formatid:'gen9natdexdraft',log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|'+species,'|poke|p2|Mew','|start','|switch|p1a: Orb holder|'+species+'|100/100','|switch|p2a: Mew|Mew|100/100','|turn|1','|-status|p1a: Orb holder|'+status+'|[from] item: '+item+tag,'|turn|2','|-damage|p1a: Orb holder|88/100 '+status+'|[from] '+status,'|win|B'].join('\n')};}
for(const [species,item,status] of [['Conkeldurr','Flame Orb','brn'],['Gliscor','Toxic Orb','tox']]){
 test(item+' explicit self activation confirms item without changing combat attribution',()=>{
  const log=raw(species,item,status),a=previous(log,'test',{auditEvidence:true}),b=parse(log,'test',{auditEvidence:true}),m=Object.values(b.mons).find(x=>x.side==='p1'),opp=Object.values(b.mons).find(x=>x.side==='p2');
  assert.equal(b.parserRelease,'2.38');assert.equal(m.confirmedItems[item],1);assert.equal(m.gameSets[0].confirmedItems[item],1);assert.equal(opp.confirmedItems[item],undefined);
  for(const key of ['attribution','hpFlow','luckOpportunities','luck','misc'])assert.equal(JSON.stringify(a[key]),JSON.stringify(b[key]),key);
  for(const key of ['kills','deaths','assists','damageDealt','damageTaken'])assert.equal(m[key],Object.values(a.mons).find(x=>x.side==='p1')[key]);
 });
 test(item+' with explicit different owner is not confirmed on status recipient',()=>{
  const b=parse(raw(species,item,status,'|[of] p2a: Mew'),'test');assert.equal(Object.values(b.mons).find(x=>x.side==='p1').confirmedItems[item],undefined);
 });
}
