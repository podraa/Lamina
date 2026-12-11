import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={SBL:{}};vm.runInNewContext(readFileSync(new URL('../public/parser-v2.37.js',import.meta.url),'utf8'),{window});
const head=['|gen|9','|gametype|singles','|player|p1|Alpha','|player|p2|Beta','|poke|p1|Mew','|poke|p1|Raichu','|poke|p2|Pikachu','|start','|switch|p1a: Mew|Mew|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|turn|1'];
const parse=events=>window.SBL.replays.parseLog({formatid:'gen9natdexdraft',log:[...head,...events,'|win|Alpha'].join('\n')},'test');
const mon=(r,s)=>Object.values(r.mons).find(m=>m.species===s);
test('Red Card activation is not hostile item removal or an assist',()=>{
 const r=parse(['|move|p1a: Mew|Tackle|p2a: Pikachu','|-damage|p2a: Pikachu|90/100','|-enditem|p2a: Pikachu|Red Card|[of] p1a: Mew','|drag|p1a: Raichu|Raichu|100/100','|turn|2','|move|p1a: Raichu|Thunderbolt|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(r.parserRelease,'2.37');assert.equal(mon(r,'Raichu').kills,1);assert.equal(mon(r,'Mew').assists,0);assert.equal(mon(r,'Pikachu').confirmedItems['Red Card'],1);assert.equal(r.misc.itemConsumed['Red Card'],1);
});
test('explicit Knock Off still earns an item-removal assist',()=>{
 const r=parse(['|move|p1a: Mew|Knock Off|p2a: Pikachu','|-damage|p2a: Pikachu|90/100','|-enditem|p2a: Pikachu|Leftovers|[from] move: Knock Off|[of] p1a: Mew','|turn|2','|switch|p1a: Raichu|Raichu|100/100','|move|p1a: Raichu|Thunderbolt|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Raichu').kills,1);assert.equal(mon(r,'Mew').assists,1);assert.equal(mon(r,'Mew').assistLog[0].cause,'item removal');assert.equal(r.misc.itemKnockedOff.Leftovers,1);assert.equal(r.misc.itemConsumed.Leftovers,undefined);
});
test('Fling is a removal rather than consumption and never a hostile item assist',()=>{
 const r=parse(['|move|p1a: Mew|Fling|p2a: Pikachu','|-enditem|p1a: Mew|Iron Ball|[from] move: Fling','|-damage|p2a: Pikachu|90/100']);
 assert.equal(mon(r,'Mew').confirmedItems['Iron Ball'],1);assert.equal(r.misc.itemRemoved['Iron Ball'],1);assert.equal(r.misc.itemConsumed['Iron Ball'],undefined);
});
