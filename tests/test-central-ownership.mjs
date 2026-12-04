import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectRosters,projectFreeAgency,projectMyRoster,reconcileOwnership} from '../worker/lamina-ownership.mjs';

const snap=rosters=>({settings:{rosters,freeAgency:{mons:[{name:'Mew',points:11},{name:'Gengar',points:8},{name:'Mega Charizard X',points:20}]}}});
const member=(name,id,participation='participating')=>({franchiseId:id,franchiseName:name,participation,conference:'East'});
test('all page read paths share one exact species/form and cost projection',()=>{
  const data=snap({Alpha:[{name:'Mew',points:11}],Beta:[{name:'Gengar',points:8}]});
  const reconciled=reconcileOwnership(data,[member('Alpha','fran-a'),member('Beta','fran-b')]);
  assert.equal(reconciled.status,'reconciled');
  assert.deepEqual(reconciled.rosters.teams.map(x=>x.franchise.franchiseId),['fran-a','fran-b']);
  assert.deepEqual(reconciled.freeAgency.pokemon.map(x=>x.availability),['taken','taken','available']);
  assert.equal(reconciled.freeAgency.available,1);
  assert.equal(projectMyRoster(data,{franchiseId:'fran-a',franchiseName:'Alpha'}).rosterPoints,11);
});
test('sitting out keeps published ownership reserved while suppressing public roster',()=>{
  const data=snap({Alpha:[{name:'Mew'}],Beta:[{name:'Gengar'}]});
  const reconciled=reconcileOwnership(data,[member('Alpha','fran-a','sitting_out'),member('Beta','fran-b')]);
  assert.equal(reconciled.status,'reconciled');
  assert.deepEqual(reconciled.rosters.teams.map(x=>x.franchiseName),['Beta']);
  assert.equal(reconciled.freeAgency.pokemon.find(m=>m.name==='Mew').availability,'taken');
});
test('stale franchise rename forces unverified Free Agency instead of falsely available stock',()=>{
  const data=snap({'Old Name':[{name:'Mew'}]});
  const reconciled=reconcileOwnership(data,[member('New Name','same-id')]);
  assert.equal(reconciled.status,'reconciliation_required');
  assert.equal(reconciled.report.unmatchedSnapshotTeams,1);
  assert.equal(reconciled.freeAgency.pokemon.find(x=>x.name==='Mega Charizard X').availability,'unknown');
  assert.equal(reconciled.freeAgency.available,0);
  assert.equal(reconciled.rosters.teams.length,0);
});
test('duplicate published species ownership is never treated as verified',()=>{
  const data=snap({Alpha:['Mew'],Beta:['Mew']});
  const reconciled=reconcileOwnership(data,[member('Alpha','a'),member('Beta','b')]);
  assert.equal(reconciled.status,'reconciliation_required');
  assert.equal(reconciled.report.contradictoryOwnership,true);
  assert.equal(reconciled.freeAgency.pokemon.find(x=>x.name==='Mew').availability,'taken');
  assert.equal(reconciled.freeAgency.pokemon.find(x=>x.name==='Mega Charizard X').availability,'unknown');
});
test('base and Mega are distinct; no approximate franchise mapping',()=>{
  const data=snap({Alpha:['Mega Charizard X']});
  const ok=reconcileOwnership(data,[member('Alpha','a')]);
  assert.equal(ok.freeAgency.pokemon.find(x=>x.name==='Mega Charizard X').availability,'taken');
  assert.equal(ok.freeAgency.pokemon.find(x=>x.name==='Mew').availability,'available');
  const bad=reconcileOwnership(data,[member('ALPHA GUESS','a')]);
  assert.equal(bad.status,'reconciliation_required');
});
test('shared implementation is imported by all relevant Workers; no duplicate normalizers',()=>{
  const get=x=>readFileSync(new URL(x,import.meta.url),'utf8');
  const read=get('../worker/lamina-read.mjs'),team=get('../worker/lamina-my-team.mjs');
  assert.match(read,/from '\.\/lamina-ownership\.mjs'/);
  assert.match(team,/projectMyRoster/);
  assert.doesNotMatch(team,/function normalizeRoster/);
  assert.doesNotMatch(read,/function projectRosters/);
  assert.doesNotMatch(read,/function projectFreeAgency/);
});

test('missing participation labels assigned roster without marking unowned picks available',()=>{
 const result=reconcileOwnership(snap({Alpha:['Mew'],Beta:['Gengar']}),[member('Alpha','a','participating'),member('Beta','b',null)]);
 assert.equal(result.rosters.teams.length,2);
 assert.equal(result.rosters.teams.find(x=>x.franchiseName==='Beta').franchise.participation,'not_recorded');
 assert.deepEqual(result.rosters.participatingFranchises,['Alpha']);
 assert.equal(result.report.participationUnrecorded,1);
 assert.equal(result.status,'reconciliation_required');
 assert.equal(result.freeAgency.pokemon.find(x=>x.name==='Gengar').availability,'taken');
 assert.equal(result.freeAgency.pokemon.find(x=>x.name==='Mega Charizard X').availability,'unknown');
});
test('missing pool remains not published, even if ownership is unreconciled',()=>{
 const result=reconcileOwnership({settings:{}},[]);
 assert.equal(result.freeAgency.status,'not_published');
 assert.equal(result.report.poolPublished,false);
});

test('roster reads are independent of malformed catalogue and My Team uses unambiguous canonical name',()=>{
 const data=snap({Alpha:['Mew']});data.settings.freeAgency.mons.push({name:'Mew'});
 assert.equal(reconcileOwnership(data,[member('Alpha','a')],{includePool:false}).rosters.teams.length,1);
 assert.equal(projectMyRoster(data,{franchiseName:' alpha '}).rosterStatus,'available');
});

test('rostered forms absent from the pool still appear as taken',()=>{const result=reconcileOwnership(snap({Alpha:[{name:'Pikachu',points:5}]}),[member('Alpha','a')]);const mon=result.freeAgency.pokemon.find(x=>x.name==='Pikachu');assert.equal(mon.availability,'taken');assert.equal(mon.owner,'Alpha');});

test('an explicitly participating franchise without a published roster prevents free-agent claims',()=>{const result=reconcileOwnership(snap({Alpha:['Mew']}),[member('Alpha','a'),member('Beta','b')]);assert.equal(result.report.missingParticipatingRosters,1);assert.equal(result.status,'reconciliation_required');assert.equal(result.freeAgency.available,0);assert.equal(result.freeAgency.pokemon.find(m=>m.name==='Gengar').availability,'unknown');});
