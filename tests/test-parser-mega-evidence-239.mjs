import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function load(v){const window={SBL:{}};vm.runInNewContext(readFileSync(new URL('../public/parser-v'+v+'.js',import.meta.url),'utf8'),{window});return window.SBL.replays.parseLog;}
const parse=load('2.39'),previous=load('2.38');
function raw(species,events,opponent='Mew'){return {formatid:'gen9natdexdraft',log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|'+species,'|poke|p2|'+opponent,'|start','|switch|p1a: Holder|'+species+'|100/100','|switch|p2a: Other|'+opponent+'|100/100','|turn|1',...events,'|win|A'].join('\n')};}
const protectedOutput=x=>JSON.stringify(x,(k,v)=>['parserRelease','confirmedItems','itemEvidence'].includes(k)?undefined:v);
for(const [base,form,stone,legacy] of [['Charizard','Charizard-Mega-Y','Charizardite Y',true],['Garchomp','Garchomp-Mega-Z','Garchompite Z',false],['Greninja','Greninja-Mega','Greninjite',true]]){
 test(form+' explicit stone attributed to physical owner, no combat change',()=>{
  const event='|-mega|p1a: Holder|'+(legacy?base+'|':'')+stone;
  const r=raw(base,['|detailschange|p1a: Holder|'+form,event,event,'|move|p1a: Holder|Tackle|p2a: Other','|-damage|p2a: Other|80/100'],base),a=previous(r,'test',{auditEvidence:true}),b=parse(r,'test',{auditEvidence:true}),m=Object.values(b.mons).find(x=>x.side==='p1'&&x.species===form),other=Object.values(b.mons).find(x=>x.side==='p2');
  assert.equal(b.parserRelease,'2.39');assert.ok(m);assert.equal(m.confirmedItems[stone],1);assert.equal(m.gameSets[0].confirmedItems[stone],1);assert.equal(other.confirmedItems[stone],undefined);assert.equal(m.itemEvidence[stone].filter(x=>x==='Explicit Showdown Mega Stone event').length,1);assert.equal(protectedOutput(a),protectedOutput(b));
 });
}
test('Mega Stone before detailschange follows the same physical Pokémon',()=>{const b=parse(raw('Absol',['|-mega|p1a: Holder|Absol|Absolite Z','|detailschange|p1a: Holder|Absol-Mega-Z']),'test');assert.equal(Object.values(b.mons).find(x=>x.side==='p1'&&x.species==='Absol-Mega-Z').confirmedItems['Absolite Z'],1);});
test('stone-less Mega event, bare species and non-stone move do not invent items',()=>{for(const [base,event,form] of [['Rayquaza','|-mega|p1a: Holder|Rayquaza|','Rayquaza-Mega'],['Dragonite','|-mega|p1a: Holder|Dragonite|','Dragonite-Mega'],['Rayquaza','|-mega|p1a: Holder|Rayquaza|Dragon Ascent','Rayquaza-Mega']]){const b=parse(raw(base,['|detailschange|p1a: Holder|'+form,event]),'test');assert.deepEqual(Object.keys(Object.values(b.mons).find(x=>x.side==='p1').confirmedItems),[]);}});
test('Transform appearance does not confer a Mega Stone on Ditto',()=>{const b=parse(raw('Ditto',['|-transform|p1a: Holder|p2a: Other|[from] ability: Imposter','|detailschange|p1a: Holder|Charizard-Mega-X','|-mega|p1a: Holder|Charizard|Charizardite X'],'Charizard'),'test');const m=Object.values(b.mons).find(x=>x.side==='p1');assert.equal(m.species,'Ditto');assert.equal(m.confirmedItems['Charizardite X'],undefined);});
