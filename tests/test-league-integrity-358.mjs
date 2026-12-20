import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {exactFormId,exactFormKey,cataloguePokemonId,formId} from '../worker/lamina-form-identity.mjs';
import {ownershipKey,projectRosters,projectFreeAgency,reconcileOwnership} from '../worker/lamina-ownership.mjs';
import {tradeFormKey} from '../worker/lamina-discord-trades.mjs';
import {planRosterTransaction,planFreeAgencyBoard} from '../worker/lamina-roster-write.mjs';
import {prepareInitialBoard} from '../worker/lamina-league-setup.mjs';
import {rosterAtWeek,resolveRosterForms} from '../worker/lamina-replay-facts.mjs';

const directory=[{franchiseId:'a',franchiseName:'Alpha',participation:'participating'},{franchiseId:'b',franchiseName:'Beta',participation:'participating'}];
const rules={salaryCap:20,teamSalaryCaps:{},minRosterSize:1,maxRosterSize:3};
const mon=(name,points=5)=>({name,points});
const snapshot=(rosters,mons)=>({settings:{rosters,freeAgency:{mons}}});
const pairs=[
 ['Mega Charizard X','Charizard-Megax'],['Mega Charizard Y','Charizard-Mega-Y'],
 ['Mega Absol Z','Absol-Mega-Z'],['Primal Kyogre','Kyogre-Primal'],
 ['Alolan Ninetales','Ninetales-Alola'],['Galarian Darmanitan','Darmanitan-G'],
 ['Qwilfish-H','Qwilfish-Hisui'],['Hisuian Arcanine','Arcanine-Hisui'],
 ['Paldean Wooper','Wooper-Paldea'],['Flabébé','Flabebe'],
 ['Nidoran♀','Nidoran-F'],['Squawkabilly-B','Squawkabilly Blue Plumage'],
 ['Squawkabilly Green Plumage','Squawkabilly']
];
test('exact form aliases agree across ownership, trade detection, stats and the browser',()=>{
 const window={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),{window});
 for(const [a,b] of pairs){
  assert.equal(exactFormId(a),exactFormId(b),a);
  assert.equal(ownershipKey(a),ownershipKey(b),a);
  assert.equal(tradeFormKey(a),tradeFormKey(b),a);
  assert.equal(window.LaminaStatsUI.formId(a),formId(a),a);
  assert.equal(window.LaminaStatsUI.formId(b),formId(b),b);
  assert.equal(formId(a),formId(b),a);
 }
 for(const [a,b] of [['Charizard','Mega Charizard X'],['Mega Charizard X','Mega Charizard Y'],['Garchomp-Mega','Garchomp-Mega-Z'],['Qwilfish','Qwilfish-Hisui'],['Nidoran♀','Nidoran♂'],['Squawkabilly-Blue','Squawkabilly-Yellow'],['Unown-A','Unown-G'],['Maushold-Three','Maushold-Four']]){
  assert.notEqual(exactFormKey(a),exactFormKey(b),a);
 }
 assert.equal(formId('Maushold-Three'),formId('Maushold-Four')); // pre-existing stats-only grouping
 assert.equal(cataloguePokemonId('Squawkabilly-B'),'squawkabillyb');
 assert.equal(ownershipKey('Squawkabilly-B'),'squawkabillyblue');
});
test('duplicate aliases within one roster, across rosters or duplicate franchise spelling fail closed',()=>{
 for(const rosters of [
  {Alpha:[mon('Mew'),mon('Mew')],Beta:[mon('Gengar')]},
  {Alpha:[mon('Qwilfish-H'),mon('Qwilfish-Hisui')],Beta:[mon('Gengar')]},
  {Alpha:[mon('Ninetales-Alola')],Beta:[mon('Alolan Ninetales')]},
  {Alpha:[mon('Mew')],alpha:[mon('Gengar')],Beta:[mon('Ditto')]}
 ]){
  const data=snapshot(rosters,[mon('Pikachu')]);
  const result=reconcileOwnership(data,directory);
  assert.equal(result.status,'reconciliation_required');
  assert.equal(result.report.contradictoryOwnership,true);
  assert.equal(result.freeAgency.available,0);
  assert.throws(()=>planRosterTransaction(data,directory,rules,{kind:'free_agency',reason:'test',operations:[{franchise:'Alpha',remove:[],add:['Pikachu']}]}),/reconciled/);
 }
});
test('exact regional and Mega forms reconcile without treating another form as owned',()=>{
 const data=snapshot({Alpha:[mon('Qwilfish-H')],Beta:[mon('Mega Charizard X',10)]},[mon('Qwilfish-Hisui'),mon('Qwilfish'),mon('Charizard-Mega-X',10),mon('Mega Charizard Y',10)]);
 const result=reconcileOwnership(data,directory);assert.equal(result.status,'reconciled');
 for(const [name,availability] of [['Qwilfish-Hisui','taken'],['Qwilfish','available'],['Charizard-Mega-X','taken'],['Mega Charizard Y','available']])assert.equal(result.freeAgency.pokemon.find(x=>x.name===name).availability,availability);
 const before=structuredClone(data);
 const p=planRosterTransaction(data,directory,rules,{kind:'manual_trade',reason:'Confirmed',operations:[{franchise:'Alpha',remove:['Hisuian Qwilfish'],add:['Charizard-Mega-X']},{franchise:'Beta',remove:['Mega Charizard X'],add:['Qwilfish-Hisui']}]});
 assert.deepEqual(p.data.settings.rosters,{Alpha:[mon('Mega Charizard X',10)],Beta:[mon('Qwilfish-H')]});
 assert.deepEqual(data,before);
 assert.throws(()=>planRosterTransaction(data,directory,rules,{kind:'free_agency',reason:'Already owned',operations:[{franchise:'Beta',remove:[],add:['Qwilfish-Hisui']}]}),/already owned/);
 const resolved=resolveRosterForms(rosterAtWeek(data,[],1),'Alpha',[{species:'Qwilfish-Hisui'}],['Qwilfish-Hisui']);
 assert.equal(resolved.get('qwilfish-hisui').id,'qwilfish-hisui');
});
test('sitting-out franchise retains protected ownership and published price',()=>{
 const data=snapshot({Alpha:[mon('Mew')],Beta:[mon('Qwilfish-H',8)]},[mon('Mew'),mon('Qwilfish-Hisui',8),mon('Ditto')]);
 const dir=[directory[0],{...directory[1],participation:'sitting_out'}];
 const before=structuredClone(data);
 for(const edit of [{name:'Qwilfish-Hisui',action:'remove',expectedPoints:8},{name:'Hisuian Qwilfish',action:'price',points:7,expectedPoints:8}]){
  assert.throws(()=>planFreeAgencyBoard(data,dir,rules,[edit],new Map()),/rostered/);
 }
 assert.deepEqual(data,before);
 const p=planFreeAgencyBoard(data,dir,rules,[{name:'Ditto',action:'price',points:7,expectedPoints:5}],new Map());
 assert.equal(p.settings.freeAgency.mons.find(x=>x.name==='Ditto').points,7);
});
test('malformed or out-of-range point values do not turn into valid prices',()=>{
 for(const invalid of [true,false,' ',{},[],1000,-1]){
  const data=snapshot({Alpha:[mon('Mew',invalid)],Beta:[mon('Gengar')]},[mon('Ditto',invalid)]);
  assert.equal(projectRosters(data).teams[0].pokemon[0].points,null);
  assert.equal(projectFreeAgency(data,projectRosters(data)).pokemon.find(x=>x.name==='Ditto').points,null);
 }
 const data=snapshot({Alpha:[mon('Mew')],Beta:[mon('Gengar')]},[mon('Ditto')]);
 assert.throws(()=>planFreeAgencyBoard(data,directory,rules,[{name:'Ditto',action:'price',points:1000,expectedPoints:5}],new Map()),/Invalid point/);
});
test('setup board uses exact catalogue rows but rejects duplicate aliases',()=>{
 const franchises=directory.map(x=>({id:x.franchiseId,name:x.franchiseName}));
 const catalogue=new Map([['qwilfishhisui',{name:'Qwilfish-Hisui'}],['squawkabillyb',{name:'Squawkabilly-B'}],['mew',{name:'Mew'}]]);
 const valid=prepareInitialBoard('Qwilfish-H\t5\tAlpha\nSquawkabilly-B\t6\tBeta',franchises,rules,catalogue);
 assert.equal(valid.rosters.Alpha[0].name,'Qwilfish-Hisui');assert.equal(valid.rosters.Beta[0].name,'Squawkabilly-B');
 assert.throws(()=>prepareInitialBoard('Qwilfish-H\t5\tAlpha\nHisuian Qwilfish\t5\tBeta',franchises,rules,catalogue),/duplicate/);
});

test('D1 catalogue fallback preserves literal requested catalogue IDs, not ownership aliases',async()=>{
 const {catalogueProfiles}=await import('../worker/lamina-catalogue.mjs');
 const requested=[];
 const db={prepare(sql){return{bind(...args){return{
  async first(){return sql.includes('pokemon_catalog_meta')?{version:'v1'}:{available:1};},
  async all(){requested.push(...args.slice(1));return {results:args.slice(1).map(id=>({id,name:id,types:'["normal"]',stats:'{"hp":50,"atk":50,"def":50,"spa":50,"spd":50,"spe":50}',abilities:'{}',version:'v1'}))};}
 };},async first(){return {version:'v1'};}};}};
 const result=await catalogueProfiles(db,['squawkabillyb','squawkabillyblue']);
 assert.deepEqual(requested,['squawkabillyb','squawkabillyblue']);
 assert.deepEqual(result.profiles.map(x=>x.id),requested);assert.deepEqual(result.missing,[]);
});
