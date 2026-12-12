import test from 'node:test';
import assert from 'node:assert/strict';
import {prepOwnershipEpisode,projectReplayFacts,rosterAtWeek,canReadPrepFacts} from '../worker/lamina-replay-facts.mjs';
const snapshot={settings:{seasonStartDate:'2026-11-23',rosters:{A:['Garchomp'],B:['Mew'],C:['Garchomp-Mega-Z']}}};
const trade=(id,week,from,to,extra={})=>({id,transactionType:'manual_trade',operations:[{franchise:from,remove:['Garchomp'],add:['Mew']},{franchise:to,remove:['Mew'],add:['Garchomp']}],metadata:{status:'effective',kind:'manual_trade',effectiveWeek:week,...extra}});
const history=[trade('out',2,'A','B'),trade('back',4,'B','A')];
const get=(name,week,opts={})=>prepOwnershipEpisode(snapshot,history,{leagueId:'L',seasonId:'S',franchiseId:name,franchiseName:name,exactForm:'Garchomp',week,...opts});
test('ownership episodes are stable across battles and distinct after transfer and reacquisition',()=>{
 const a=get('A',1),b=get('B',2),b2=get('B',3),a2=get('A',4);
 for(const row of [a,b,b2,a2])assert.equal(row.status,'derived',row.reason);
 assert.equal(a.basis,'reconstructed_initial_roster');assert.equal(b.startWeek,2);
 assert.equal(b.episodeId,b2.episodeId);assert.notEqual(a.episodeId,b.episodeId);assert.notEqual(a.episodeId,a2.episodeId);
 assert.equal(a2.startWeek,4);assert.equal(get('A',2).episodeId,null);
 assert.notEqual(get('A',4,{seasonId:'S2'}).episodeId,a2.episodeId);
 assert.equal(get('C',1,{exactForm:'Garchomp-Mega-Z'}).status,'derived');
 assert.equal(get('C',1).episodeId,null);
});
test('incomplete, revised, undated, duplicate and conflicting movements never receive an invented episode',()=>{
 const call=(s,m,o={})=>prepOwnershipEpisode(s,m,{leagueId:'L',seasonId:'S',franchiseId:'A',franchiseName:'A',exactForm:'Garchomp',week:4,...o});
 assert.equal(call(snapshot,history,{historyComplete:false}).episodeId,null);
 const undated={...history[0],metadata:{kind:'manual_trade',status:'effective'}};
 assert.equal(call(snapshot,[undated,history[1]]).episodeId,null);
 const revised={...history[0],metadata:{status:'cancelled',edits:[{status:'effective',operations:history[0].operations}]}};
 assert.equal(call(snapshot,[revised,history[1]]).episodeId,null);
 assert.equal(call(snapshot,[history[1],{...history[1],id:'other'}]).episodeId,null);
 assert.equal(call(snapshot,[trade('impossible',2,'B','A'),history[1]]).episodeId,null);
 const duplicate={settings:{rosters:{A:['Garchomp','Garchomp'],B:['Mew']}}};
 assert.equal(call(duplicate,[]).episodeId,null);
 const queued={...trade('queued',5,'A','B'),metadata:{status:'queued',kind:'manual_trade',effectiveWeek:5}};
 assert.equal(call(snapshot,[...history,queued]).episodeId,call(snapshot,history).episodeId);
});
test('same-week manual transfer needs upload evidence before the move; weekly eligibility alone cannot establish episode',()=>{
 const manual=trade('out',2,'A','B',{appliedManually:true,appliedAt:'2026-12-02T00:00:00Z'});
 const s={settings:{seasonStartDate:'2026-11-23',rosters:{A:['Mew'],B:['Garchomp']}}};
 const args={leagueId:'L',seasonId:'S',franchiseId:'A',franchiseName:'A',exactForm:'Garchomp',week:2};
 const before=prepOwnershipEpisode(s,[manual],{...args,replayUploadTime:'2026-12-01T00:00:00Z'});
 assert.equal(before.status,'derived');assert.equal(before.basis,'reconstructed_initial_roster');
 assert.equal(prepOwnershipEpisode(s,[manual],{...args,replayUploadTime:'2026-12-03T00:00:00Z'}).episodeId,null);
 const confirmed={settings:{...s.settings,laminaWeeklyRosters:{'2':{A:{pokemon:['Garchomp']}}}}};
 assert.equal(prepOwnershipEpisode(confirmed,[manual],args).episodeId,null);
});
test('existing replay fact projection remains franchise/form aggregate, not episode-split',()=>{
 const row=(id,week,franchise)=>({replayId:id,replayData:{week,players:{p1:franchise,p2:'C'},winner:franchise,teamRoster:{p1:['Garchomp'],p2:['Garchomp-Mega-Z']},mons:{a:{side:'p1',species:'Garchomp',sentOut:1,kills:1},b:{side:'p2',species:'Garchomp-Mega-Z',sentOut:1,deaths:1}}}});
 const aliases=['A','B','C'].map(x=>({showdownUsername:x,franchiseId:x,franchiseName:x}));
 const facts=projectReplayFacts([row('gen9-aaa',1,'A'),row('gen9-bbb',2,'B'),row('gen9-ccc',4,'A')],aliases,{rosterForWeek:w=>rosterAtWeek(snapshot,history,w)});
 assert.equal(facts.pokemon.find(x=>x.franchiseId==='A').kills,2);assert.ok(!facts.pokemon.some(x=>'episodeId' in x));
});

test('shared reconstruction preserves ownership results for each form and week',()=>{
 for(const week of [1,2,3,4,Number.MAX_SAFE_INTEGER]){
  const roster=rosterAtWeek(snapshot,history,week);
  for(const name of ['A','B','C'])for(const exactForm of ['Garchomp','Mew','Garchomp-Mega-Z']){
   const args={week,exactForm,current:week===Number.MAX_SAFE_INTEGER};
   assert.deepEqual(get(name,week,{...args,reconstruction:{data:snapshot,roster}}),get(name,week,args));
  }
 }
});

test('Prep reads require active membership and participation in the exact season, with existing admin exception',()=>{
 const active={status:200,body:{league:{membershipStatus:'active'},activeFranchise:{franchiseId:'A'},seasons:[{seasonId:'S',seasonStatus:'active',myParticipationStatus:'participating'}]}};
 assert.equal(canReadPrepFacts(active,'S'),true);assert.equal(canReadPrepFacts(active,'other'),false);
 for(const status of ['sitting_out','not_recorded',null])assert.equal(canReadPrepFacts({...active,body:{...active.body,seasons:[{...active.body.seasons[0],myParticipationStatus:status}]}},'S'),false);
 assert.equal(canReadPrepFacts({...active,body:{...active.body,activeFranchise:null}},'S'),false);
 assert.equal(canReadPrepFacts({...active,body:{...active.body,league:{membershipStatus:'inactive'}}},'S'),false);
 assert.equal(canReadPrepFacts({status:404},'S',true),false);assert.equal(canReadPrepFacts({...active,body:{...active.body,activeFranchise:null}},'S',true),true);
});
