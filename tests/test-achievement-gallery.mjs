import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/js/services/lamina-achievement-gallery.js';
const {collection,filter,rarity}=globalThis.LaminaAchievementGallery;
const defs=[{id:'A01',name:'Sweep',description:'Six KOs'},{id:'G05',name:'Overtime',description:'50 turns'},{id:'S22',name:'Secret earned',description:'Secret',secret:true},{id:'S40',name:'Hidden secret',description:'Do not reveal',secret:true},{id:'B99',name:'Unclassified',description:'Other'}];
const awards=[{achievementId:'A01',seasonId:'old'},{achievementId:'A01',seasonId:'now'},{achievementId:'S22',seasonId:'old'}];
test('collection never reveals unearned secrets or private awards in layout preview',()=>{assert.deepEqual(collection({definitions:defs,awards}).map(r=>r.id),['A01','G05','S22','B99']);assert.deepEqual(collection({definitions:defs,awards,preview:true}).map(r=>r.id),['A01','G05','B99']);assert.ok(collection({definitions:defs,awards,preview:true}).every(r=>r.awards.length===0));});
test('fixed recovered rarity values, secret rarity and explicit unknown rarity',()=>{assert.equal(rarity(defs[0]),'master');assert.equal(rarity(defs[1]),'great');assert.equal(rarity(defs[2]),'cherish');assert.equal(rarity(defs[4]),'unrated');});
test('season filters count repeats without changing lifetime, search and state filters compose',()=>{const items=collection({definitions:defs,awards},'now');assert.equal(items[0].lifetime.length,2);assert.equal(items[0].awards.length,1);assert.deepEqual(filter(items,{status:'earned',query:'sweep',tier:'master'}).map(r=>r.id),['A01']);assert.deepEqual(filter(items,{status:'locked'}).map(r=>r.id),['G05','B99']);assert.equal(filter(items,{status:'secret'}).length,0);});
