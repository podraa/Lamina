import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={SBL:{}};
vm.runInNewContext(readFileSync(new URL('../public/parser-v2.35.js',import.meta.url),'utf8'),{window});
const head=['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Mew','|poke|p2|Pikachu','|switch|p1a: Mew|Mew|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|turn|1'];
for(const event of ['|cant|p2a: Pikachu|flinch','|-flinch|p2a: Pikachu']){
 for(const [move,random] of [['Fake Out',false],['Upper Hand',false],['Air Slash',true],['Iron Head',true]]){
  test(move+' '+event,()=>{
   const r=window.SBL.replays.parseLog({formatid:'gen9natdexdraft',log:[...head,'|move|p1a: Mew|'+move+'|p2a: Pikachu','|-damage|p2a: Pikachu|70/100',event,'|win|A'].join('\n')},'gen9-test');
   assert.equal(r.luck.p1.flinches,Number(random));
   assert.equal(r.luck.p1.flinchLuck>0,random);
   assert.equal(Object.values(r.luckPokemon).reduce((a,b)=>a+b.flinches,0),Number(random));
   assert.equal(r.misc.flinches[move],1);
   assert.equal(Object.values(r.mons).reduce((a,b)=>a+b.damageDealt,0),30);
  });
 }
}
