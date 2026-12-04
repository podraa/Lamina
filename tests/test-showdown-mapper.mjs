import test from 'node:test';
import assert from 'node:assert/strict';
import {knownMapping,rosterSuggestions} from '../worker/lamina-showdown-mapper.mjs';
const a={userId:'a',franchiseName:'Alpha',username:'fabel_vv',participation:'participating'},b={userId:'b',franchiseName:'Beta',username:'Other',participation:'participating'};
test('saved aliases take precedence, normalization and legacy lookup are conservative',()=>{
 assert.equal(knownMapping('fabel vv',[a,b],[]).account.userId,'a');
 assert.equal(knownMapping('different',[a,b],[],{different:'Beta'}).account.userId,'b');
 assert.equal(knownMapping('fabel vv',[a,b],[],{'fabel vv':'Beta'}).status,'conflict');
 assert.equal(knownMapping('fabel vv',[a,b],[{username:'fabelvv',userId:'b'}]).account.userId,'b');
 assert.equal(knownMapping('fabel vv',[a,b],[{username:'fabelvv',userId:'b'},{username:'fabel vv',userId:'a'}]).status,'conflict');
});
test('roster overlap suggests accounts only above 70 percent with at least four observed mons',()=>{
 const data={settings:{rosters:{Alpha:['Mew','Ditto','Pikachu','Gengar'],Beta:['Mew','Ditto']}}};
 assert.equal(rosterSuggestions(['Mew','Ditto','Pikachu'],[a,b],data).length,0);
 assert.deepEqual(rosterSuggestions(['Mew','Ditto','Pikachu','Gengar'],[a,b],data).map(x=>x.userId),['a']);
});
