import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
for(const path of ['matchups','lamina-catalogue','lamina-worksheet'])vm.runInContext(readFileSync(new URL('../public/js/services/'+path+'.js',import.meta.url),'utf8'),context);
const {laminaWorksheet:W,matchups:M,laminaCatalogue:C}=context.window.SBL;
const plain=x=>JSON.parse(JSON.stringify(x));
test('utility comparison retains observed moves even outside catalogue and deduplicates evidence',()=>{
 const mon={name:'Mew',scout:{available:true,moves:[{name:'Knock Off',games:3},{name:'Stealth Rock',games:2}]},candidateMoves:[{name:'Knock Off'},{name:'Defog'},{name:'Psychic'}]};
 const rows=W.utilityRows([mon],{possible:true});
 assert.deepEqual(plain(rows.find(x=>x.title==='Item removal / exchange').rows),[{name:'Knock Off',games:3,observed:true,pokemon:'Mew'}]);
 assert.equal(rows.find(x=>x.title==='Entry hazards').rows[0].games,2);
 assert.equal(rows.find(x=>x.title==='Hazard removal').rows[0].observed,false);
 assert.equal(W.utilityRows([mon]).find(x=>x.title==='Hazard removal').rows.length,0);
});
test('type summary never collapses weakness and resistance into a score or guesses missing typing',()=>{
 const rows=W.typeSummary([{name:'Garchomp',types:['Dragon','Ground']},{name:'Corviknight',types:['Flying','Steel']},{name:'Unknown',types:[]}],M);
 const electric=rows.find(x=>x.type==='Electric'),ice=rows.find(x=>x.type==='Ice');
 assert.equal(electric.immune,1);assert.equal(electric.weak,1);assert.equal(electric.unknown,1);
 assert.equal(ice.weak,1);assert.equal(ice.neutral,1);assert.equal(ice.unknown,1);
 assert.deepEqual(plain(rows.find(x=>x.type==='Ground').stab),['Garchomp']);
});
test('standard speed benchmarks use correct flooring, level and unknown values',()=>{
 assert.deepEqual(plain(W.speedBenchmarks(151,100,C)),[338,401,441,601,661]);
 assert.deepEqual(plain(W.speedBenchmarks(102,50,C)),[122,154,169,231,253]);
 assert.deepEqual(plain(W.speedBenchmarks(undefined,100,C)),[null,null,null,null,null]);
});
