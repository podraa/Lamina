import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {rosterAtWeek,resolveRosterForms,projectReplayFacts,formId} from '../worker/lamina-replay-facts.mjs';import {buildStatsDetail} from '../worker/lamina-stats-detail.mjs';import {qualify,generate} from '../worker/lamina-finals-rules.mjs';
const snapshot=JSON.stringify({settings:{rosters:{A:['Garchomp','Excadrill'],B:['Garchomp-Mega'],C:['Garchomp-Mega-Z','Excadrill-Mega']}}});
const aliases=['A','B','C'].map(x=>({showdownUsername:x,franchiseId:x,franchiseName:x}));
const replay=(id,p1,p2,week,s1,s2)=>({replayId:id,replayData:JSON.stringify({week,players:{p1,p2},winner:p1,teamRoster:{p1:[s1],p2:[s2]},mons:{a:{side:'p1',species:s1,kills:1,deaths:0,damageDealt:20},b:{side:'p2',species:s2,kills:0,deaths:1,damageDealt:0}}})});
test('base and separately drafted Mega/Z forms, even without evolution, credited to exact side roster',()=>{const p=projectReplayFacts([replay('gen9-one','A','B','1','Garchomp','Garchomp'),replay('gen9-two','A','C','2','Excadrill','Garchomp')],aliases,{rosterForWeek:w=>rosterAtWeek(snapshot,[],w)});assert.deepEqual(p.pokemon.map(x=>x.franchiseName+'|'+x.formId).sort(),['A|excadrill','A|garchomp','B|garchomp-mega','C|garchomp-mega-z']);assert.equal(p.unresolvedRosterForms,0);});
test('effective week reverse transfers, queued ignored, unclear corrections withheld',()=>{const moves=[{operations:JSON.stringify([{franchise:'A',remove:['Garchomp-Mega-Z'],add:['Garchomp']},{franchise:'C',remove:['Garchomp'],add:['Garchomp-Mega-Z']}]),metadata:JSON.stringify({status:'effective',effectiveWeek:'Week 3'})}];const old=rosterAtWeek(snapshot,moves,2),now=rosterAtWeek(snapshot,moves,3);assert.equal(resolveRosterForms(old,'A',[{species:'Garchomp'}],['Garchomp']).get('garchomp').id,'garchomp-mega-z');assert.equal(resolveRosterForms(now,'A',[{species:'Garchomp'}],['Garchomp']).get('garchomp').id,'garchomp');const unknown=rosterAtWeek(snapshot,[{...moves[0],metadata:'{}'}],1);assert.equal(resolveRosterForms(unknown,'A',[{species:'Garchomp'}],[]).get('garchomp'),null);});
test('contradictory explicit form and ambiguous owned family never silently merge',()=>{const a=rosterAtWeek(snapshot,[],1);const result=resolveRosterForms(a,'B',[{species:'Garchomp-Mega-Z'},{species:'Garchomp'}],['Garchomp']);assert.equal(result.get('garchomp-mega-z'),null);assert.equal(result.get('garchomp'),null);const both=rosterAtWeek({settings:{rosters:{A:['Garchomp','Garchomp-Mega']}}},[],1);assert.equal(resolveRosterForms(both,'A',[{species:'Garchomp'}],['Garchomp']).get('garchomp'),null);});
test('Stats aggregate keeps same species on different franchises separate, luck too',()=>{const window={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),{window});const g=[{pokemon:[{species:'Garchomp',formId:'garchomp',franchiseName:'A',kills:2},{species:'Garchomp',formId:'garchomp',franchiseName:'B',kills:3}],luckPokemon:[{species:'Garchomp',formId:'garchomp',team:'A',score:1},{species:'Garchomp',formId:'garchomp',team:'B',score:2}]}];assert.equal(window.LaminaStatsUI.aggregate(g).length,2);assert.equal(window.LaminaStatsUI.aggregateLuck(g,'pokemon').length,2);});
test('conference qualification followed by overall lowest four play-in seeds',()=>{const c={mode:'conference',mainDraw:8,playIns:2,conferenceA:5,conferenceB:5,reseed:true},groups=['a','b'].map((code,j)=>({code,standings:Array.from({length:5},(_,i)=>({team:code+i,wins:j===0?10-i:5-i,differential:0,damageDealt:0}))}));const seeds=qualify(groups,c).map(x=>x.team),b=generate(c,seeds,seeds,'2027-02-01');assert.deepEqual(b.rounds[0].matches.flatMap(m=>[m.teamA,m.teamB]).sort(),seeds.slice(6).sort());assert.deepEqual(seeds.slice(6),['b1','b2','b3','b4']);});

test('detailed health, KO, luck, and misc use the same verified roster identity',()=>{const row=replay('gen9-three','B','C','1','Garchomp','Garchomp'),r=JSON.parse(row.replayData);r.mons.a.killLog=[{turn:1,victim:'Garchomp',cause:'Earthquake'}];r.mons.b.deathLog=[{turn:1,killer:'Garchomp',cause:'Earthquake'}];r.luckPokemon={'p1|a':{species:'Garchomp',crits:1},'p2|b':{species:'Garchomp',crits:2}};r.hpFlow={version:1,unit:'max-hp-percent',unknownEvents:0,rows:[{direction:'healing',category:'Move',effect:'Rest',sourceSide:'p1',targetSide:'p1',source:'Garchomp',target:'Garchomp',amount:40,events:1}]};r.misc={firstBlood:{pokemon:'Garchomp',side:'p1'},closers:[{pokemon:'Garchomp',side:'p1'}],pokemon:{'p1|a':{species:'Garchomp',downs:1},'p2|b':{species:'Garchomp',fallen:1}}};row.replayData=JSON.stringify(r);const resolve=a=>new Map(a.map(x=>[x.showdownUsername.toLowerCase(),x]));const project=(rows,a,o)=>projectReplayFacts(rows,a,{...o,rosterForWeek:w=>rosterAtWeek(snapshot,[],w)});const g=buildStatsDetail([row],aliases,project,resolve,formId).games[0];assert.equal(g.pokemon.find(x=>x.franchiseName==='B').damageHealed,40);assert.equal(g.luckPokemon.find(x=>x.team==='B').formId,'garchomp-mega');assert.equal(g.luckPokemon.find(x=>x.team==='C').formId,'garchomp-mega-z');assert.equal(g.events.find(x=>x.kind==='kill').formId,'garchomp-mega');assert.equal(g.misc.singles.firstBlood.formId,'garchomp-mega');assert.equal(g.misc.events.closers[0].team,'B');});

test('unresolved Mega transaction on another franchise cannot suppress Vibey Vulpix base Garchomp',()=>{const snapshot={settings:{rosters:{'Vibey Vulpix':['Garchomp'],B:['Garchomp-Mega'],C:['Garchomp-Mega-Z']}}};const movements=[{operations:[{franchise:'B',remove:['Mew'],add:['Garchomp-Mega']}],metadata:{status:'effective'}}];const r=rosterAtWeek(snapshot,movements,2);assert.equal(resolveRosterForms(r,'Vibey Vulpix',[{species:'Garchomp'}],['Garchomp']).get('garchomp').id,'garchomp');assert.equal(resolveRosterForms(r,'B',[{species:'Garchomp'}],[]).get('garchomp'),null);assert.equal(resolveRosterForms(r,'C',[{species:'Garchomp'}],[]).get('garchomp').id,'garchomp-mega-z');const a=[{showdownUsername:'Vibey',franchiseId:'v',franchiseName:'Vibey Vulpix'},{showdownUsername:'C',franchiseId:'c',franchiseName:'C'}],g=projectReplayFacts([replay('gen9-vibey','Vibey','C','2','Garchomp','Garchomp')],a,{rosterForWeek:()=>r});assert.deepEqual(g.pokemon.map(x=>x.franchiseName+'|'+x.formId).sort(),['C|garchomp-mega-z','Vibey Vulpix|garchomp']);});

test('cosmetic family sizes and segment aliases resolve across previews, KOs and health without collapsing competitive forms',()=>{const s={settings:{rosters:{A:['Maushold','Dudunsparce'],B:['Mew']}}};const row=replay('gen9-mice','A','B','1','Maushold-Four','Mew'),r=JSON.parse(row.replayData);r.teamRoster.p1=['Maushold','Dudunsparce-Three-Segment'];r.mons.a.sentOut=1;r.mons.c={side:'p1',species:'Dudunsparce-Two-Segment',sentOut:1};r.hpFlow={version:1,unit:'max-hp-percent',unknownEvents:0,rows:[{direction:'healing',category:'Move',effect:'Rest',sourceSide:'p1',targetSide:'p1',source:'Maushold-Four',target:'Maushold-Four',amount:20,events:1}]};r.mons.a.killLog=[{turn:1,victim:'Mew',cause:'Population Bomb'}];row.replayData=JSON.stringify(r);const project=(rows,a,o)=>projectReplayFacts(rows,a,{...o,rosterForWeek:w=>rosterAtWeek(s,[],w)});const p=project([row],aliases,{});assert.equal(p.unresolvedRosterForms,0);const m=p.pokemon.find(x=>x.formId==='maushold');assert.equal(m.games,1);assert.equal(m.kills,1);assert.equal(p.pokemon.find(x=>x.formId==='dudunsparce').games,1);const g=buildStatsDetail([row],aliases,project,a=>new Map(a.map(x=>[x.showdownUsername.toLowerCase(),x])),formId).games[0];assert.equal(g.pokemon.find(x=>x.formId==='maushold').healingProvided,20);assert.equal(g.events.find(x=>x.kind==='kill').formId,'maushold');for(const name of ['Garchomp-Mega','Garchomp-Mega-Z','Rotom-Wash','Oricorio-Sensu','Tatsugiri-Droopy','Squawkabilly-Blue'])assert.notEqual(formId(name),formId(name.split('-')[0]));});
test('duplicate cosmetic alias slots remain quarantined, including across franchises',()=>{for(const rosters of [{A:['Maushold','Maushold-Four']},{A:['Maushold'],B:['Maushold-Four']}]){const r=rosterAtWeek({settings:{rosters}},[],1);assert.equal(resolveRosterForms(r,'A',[{species:'Maushold-Four'}],[]).get('maushold'),null);}});

test('fixture evidence recovers exact forms blocked only by undated roster movements, never invents legal timing',()=>{
 const s={settings:{rosters:{A:['Tornadus-Therian','Glimmora'],B:['Mew']}}};
 const moves=[{operations:[{franchise:'A',remove:['Metagross'],add:['Tornadus-Therian','Glimmora']}],metadata:{status:'effective'}}];
 const row=replay('gen9-evidence','A','B','1','Tornadus-Therian','Mew'),r=JSON.parse(row.replayData);r.teamRoster.p1=['Tornadus-Therian','Glimmora','Metagross'];r.mons.c={side:'p1',species:'Glimmora',kills:2,damageDealt:80};r.mons.d={side:'p1',species:'Metagross',kills:1,damageDealt:30};row.replayData=JSON.stringify(r);
 const options={rosterForWeek:w=>rosterAtWeek(s,moves,w),allowObservedTiming:true};
 const p=projectReplayFacts([row],aliases,options);assert.equal(p.unresolvedRosterForms,0);assert.equal(p.observedTimingRecoveries,3);assert.equal(p.pokemon.find(x=>x.formId==='glimmora').kills,2);assert.equal(p.pokemon.find(x=>x.formId==='metagross').damageDealt,30);assert.equal(p.pokemon.find(x=>x.formId==='tornadus-therian').rosterTimingUnverified,true);
 const strict=projectReplayFacts([row],aliases,{...options,allowObservedTiming:false});assert.ok(strict.unresolvedRosterForms>0);
 const g=buildStatsDetail([row],aliases,(rs,a,o)=>projectReplayFacts(rs,a,{...o,...options}),a=>new Map(a.map(x=>[x.showdownUsername.toLowerCase(),x])),formId).games[0];assert.equal(g.observedTimingRecoveries,3);assert.equal(g.pokemon.find(x=>x.formId==='glimmora').kills,2);
});
test('timing recovery never overrides duplicates, revised transactions, ambiguous competitive forms or opponent evidence',()=>{
 const m=[{operations:[{franchise:'A',remove:['Garchomp-Mega'],add:['Garchomp']}],metadata:{status:'effective'}}],s={settings:{rosters:{A:['Garchomp'],B:['Mew']}}};
 const resolve=(snapshot,moves,species,extra={})=>resolveRosterForms(rosterAtWeek(snapshot,moves,1),'A',[{species}],[species],{allowObservedTiming:true,...extra}).get(formId(species));
 assert.equal(resolve(s,m,'Garchomp'),null);
 const exact=[{operations:[{franchise:'A',remove:['Ditto'],add:['Glimmora']}],metadata:{status:'effective'}}],good={settings:{rosters:{A:['Glimmora'],B:['Mew']}}};
 assert.equal(resolve(good,exact,'Glimmora').id,'glimmora');assert.equal(resolve(good,exact,'Glimmora',{opponentIds:new Set(['glimmora'])}),null);
 assert.equal(resolve({settings:{rosters:{A:['Glimmora'],B:['Glimmora']}}},exact,'Glimmora'),null);
 assert.equal(resolve(good,[{...exact[0],metadata:{status:'effective',edits:[{status:'effective',operations:exact[0].operations}]}}],'Glimmora'),null);
});
test('catalogue blue Squawkabilly alias is exact and not a blanket colour merge',()=>{assert.equal(formId('squawkabillyb'),formId('Squawkabilly-Blue'));assert.equal(formId('squawkabillyblue'),formId('Squawkabilly-Blue'));assert.notEqual(formId('Squawkabilly-Yellow'),formId('Squawkabilly-Blue'));const s={settings:{rosters:{A:['squawkabillyb'],B:['Mew']}}};const p=projectReplayFacts([replay('gen9-bird','A','B','1','Squawkabilly-Blue','Mew')],aliases,{rosterForWeek:w=>rosterAtWeek(s,[],w)});assert.equal(p.unresolvedRosterForms,0);assert.equal(p.pokemon.find(x=>x.franchiseName==='A').formId,'squawkabilly-blue');});

test('effective roster reconstruction handles acquisitions, departures and repeated ownership changes in chronological order',()=>{
 const s={settings:{seasonStartDate:'2026-11-23',rosters:{A:['Mew'],B:['Scizor-Mega'],C:['Ditto']}}};
 const moves=[
  {id:'t2',operations:[{franchise:'B',remove:['Ditto'],add:['Scizor-Mega']},{franchise:'C',remove:['Scizor-Mega'],add:['Ditto']}],metadata:{kind:'manual_trade',status:'effective',effectiveWeek:3}},
  {id:'t1',operations:[{franchise:'A',remove:['Scizor-Mega'],add:['Mew']},{franchise:'C',remove:['Mew'],add:['Scizor-Mega']}],metadata:{kind:'manual_trade',status:'effective',effectiveAt:'2026-11-30T00:00:00Z'}},
  {id:'q',operations:[{franchise:'B',remove:['Scizor-Mega'],add:['Mew']}],metadata:{status:'queued',effectiveWeek:4}}
 ];
 for(const [week,owner] of [[1,'A'],[2,'C'],[3,'B'],[4,'B']]){
  const r=rosterAtWeek(s,moves,week);assert.equal(resolveRosterForms(r,owner,[{species:'Scizor'}],['Scizor']).get('scizor').id,'scizor-mega');
  for(const team of ['A','B','C'].filter(x=>x!==owner))assert.equal(resolveRosterForms(r,team,[{species:'Scizor'}],[]).get('scizor'),null);
 }
});
test('unique historical Mega does not require evolution in battle; simultaneous base and Mega stay ambiguous',()=>{
 const s={settings:{rosters:{A:['Scizor-Mega'],B:['Mew']}}},moves=[{operations:[{franchise:'A',remove:['Ditto'],add:['Scizor-Mega']}],metadata:{status:'effective'}}];
 const r=rosterAtWeek(s,moves,2);assert.equal(resolveRosterForms(r,'A',[{species:'Scizor'}],['Scizor'],{allowObservedTiming:true}).get('scizor').id,'scizor-mega');
 const both={settings:{rosters:{A:['Scizor','Scizor-Mega'],B:['Mew']}}};assert.equal(resolveRosterForms(rosterAtWeek(both,moves,2),'A',[{species:'Scizor'}],['Scizor'],{allowObservedTiming:true}).get('scizor'),null);
 const conflicting=resolveRosterForms(r,'A',[{species:'Scizor'},{species:'Scizor-Mega-Z'}],['Scizor'],{allowObservedTiming:true});assert.equal(conflicting.get('scizor'),null);
});
test('form-only corrections use the single corrected slot rather than simultaneous historical candidates; undated trades stay ambiguous',()=>{
 const s={settings:{rosters:{A:['Glimmora-Mega'],B:['Mew']}}};
 const ops=[{franchise:'A',remove:['Glimmora'],add:['Glimmora-Mega']}];
 const get=meta=>resolveRosterForms(rosterAtWeek(s,[{operations:ops,metadata:meta}],1),'A',[{species:'Glimmora'}],['Glimmora'],{allowObservedTiming:true}).get('glimmora');
 assert.equal(get({kind:'correction',status:'effective'}).id,'glimmora-mega');assert.equal(get({kind:'correction',status:'effective'}).timingUnverified,true);assert.equal(get({kind:'manual_trade',status:'effective'}),null);
 const base={settings:{rosters:{A:['Glimmora'],B:['Mew']}}};assert.equal(resolveRosterForms(rosterAtWeek(base,[{operations:[{franchise:'A',remove:['Glimmora-Mega'],add:['Glimmora']}],metadata:{kind:'correction'}}],1),'A',[{species:'Glimmora'}],['Glimmora'],{allowObservedTiming:true}).get('glimmora').id,'glimmora');
});
test('manual same-week movement after replay upload reconstructs the earlier roster; later upload is not proof',()=>{
 const s={settings:{rosters:{A:['Glimmora-Mega'],B:['Mew']}}};
 const m=[{operations:[{franchise:'A',remove:['Glimmora'],add:['Glimmora-Mega']}],metadata:{kind:'manual_trade',status:'effective',effectiveWeek:1,appliedManually:true,appliedAt:'2026-11-26T00:00:00Z'}}];
 const before=rosterAtWeek(s,m,1,{replayUploadTime:'2026-11-25T00:00:00Z'});assert.equal(resolveRosterForms(before,'A',[{species:'Glimmora'}],[]).get('glimmora').id,'glimmora');
 const after=rosterAtWeek(s,m,1,{replayUploadTime:'2026-11-27T00:00:00Z'});assert.equal(resolveRosterForms(after,'A',[{species:'Glimmora'}],[],{allowObservedTiming:true}).get('glimmora'),null);
});
test('legacy colour names are exact aliases, not equivalent different colours',()=>{for(const s of ['Squawkabilly-B','Squawkabilly Blue Plumage','squawkabillyblueplumage'])assert.equal(formId(s),'squawkabilly-blue');assert.equal(formId('Squawkabilly Green Plumage'),'squawkabilly');assert.notEqual(formId('Squawkabilly White Plumage'),formId('Squawkabilly Blue Plumage'));const p=projectReplayFacts([replay('gen9-plumage','A','B','1','Squawkabilly-Blue','Mew')],aliases,{rosterForWeek:w=>rosterAtWeek({settings:{rosters:{A:['Squawkabilly Blue Plumage'],B:['Mew']}}},[],w)});assert.equal(p.unresolvedRosterForms,0);});

test('legacy undated Glimmora candidate in Free Agency does not suppress the sole exact roster form',()=>{
 const snapshot={settings:{rosters:{'Re:uniclus':['Glimmora'],B:['Mew']},freeAgency:{mons:[{name:'Glimmora-Mega',points:15}]}}};
 const moves=[{transactionType:'roster_edit',operations:[{franchise:'Re:uniclus',remove:['Glimmora-Mega'],add:['Glimmora']}],metadata:{status:'effective'}}];
 const a=[{showdownUsername:'Reuniclus',franchiseId:'a',franchiseName:'Re:uniclus'},aliases[1]],row=replay('gen9-glimmora-fa','Reuniclus','B','1','Glimmora','Mew'),raw=JSON.parse(row.replayData);
 raw.mons.a.sentOut=1;raw.mons.a.killLog=[{turn:1,victim:'Mew',cause:'Power Gem'}];raw.hpFlow={version:1,unit:'max-hp-percent',unknownEvents:0,rows:[{direction:'damage',category:'Move',effect:'Power Gem',sourceSide:'p1',targetSide:'p2',source:'Glimmora',target:'Mew',amount:20,events:1}]};row.replayData=JSON.stringify(raw);
 const project=(rows,as,o)=>projectReplayFacts(rows,as,{...o,rosterForWeek:w=>rosterAtWeek(snapshot,moves,w),allowObservedTiming:true});
 const p=project([row],a,{});assert.equal(p.unresolvedRosterForms,0);assert.equal(p.observedTimingRecoveries,1);const mon=p.pokemon.find(x=>x.franchiseName==='Re:uniclus');assert.equal(mon.formId,'glimmora');assert.equal(mon.kills,1);assert.equal(mon.damageDealt,20);assert.equal(mon.rosterTimingUnverified,true);assert.ok(!p.pokemon.some(x=>x.formId==='glimmora-mega'));
 const g=buildStatsDetail([row],a,project,as=>new Map(as.map(x=>[x.showdownUsername.toLowerCase(),x])),formId).games[0];assert.equal(g.events.find(x=>x.kind==='kill').formId,'glimmora');assert.equal(g.hpFlow.rows[0].sourceFormId,'glimmora');
 const check=(s,m=moves,mons=[{species:'Glimmora'}],opts={})=>resolveRosterForms(rosterAtWeek(s,m,1,opts),'Re:uniclus',mons,['Glimmora'],{allowObservedTiming:true}).get('glimmora');
 assert.equal(check({...snapshot,settings:{...snapshot.settings,freeAgency:{mons:[]}}}),null);
 assert.equal(check({...snapshot,settings:{...snapshot.settings,rosters:{...snapshot.settings.rosters,B:['Mew','Glimmora-Mega']}}}),null);
 assert.equal(check({...snapshot,settings:{...snapshot.settings,rosters:{...snapshot.settings.rosters,'Re:uniclus':['Glimmora','Glimmora-Mega']}}}),null);
 assert.equal(check(snapshot,[{...moves[0],metadata:{kind:'manual_trade',status:'effective'}}]),null);
 assert.equal(check(snapshot,[{...moves[0],metadata:{kind:'free_agency',status:'effective'}}]),null);
 assert.equal(check(snapshot,moves,[{species:'Glimmora'},{species:'Glimmora-Mega'}]),null);
 assert.equal(check(snapshot,moves,[{species:'Glimmora'}],{historyComplete:false}),null);
 const dated=[{...moves[0],metadata:{kind:'free_agency',status:'effective',effectiveWeek:2}}];
 assert.equal(check(snapshot,dated).id,'glimmora-mega');
});

test('weekly eligibility overrides legacy form candidates only for the confirmed week',()=>{
 const s={settings:{rosters:{A:['Glimmora-Mega'],B:['Mew']},laminaWeeklyRosters:{'1':{A:{pokemon:['Glimmora'],revision:'r'}}}}};
 const m=[{operations:[{franchise:'A',remove:['Glimmora'],add:['Glimmora-Mega']}],metadata:{status:'effective'}}];
 const get=(week,name)=>resolveRosterForms(rosterAtWeek(s,m,week,{weeklyEligibility:true}),'A',[{species:name}],[name],{allowObservedTiming:true}).get(formId(name));
 assert.equal(get(1,'Glimmora').id,'glimmora');assert.equal(get(1,'Glimmora-Mega'),null);assert.equal(get(2,'Glimmora'),null);
 assert.equal(rosterAtWeek(s,m,1,{weeklyEligibility:true}).confirmed.has('a'),true);
 assert.equal(s.settings.rosters.A[0],'Glimmora-Mega');
});
test('confirmed weekly rosters never override duplicate exact ownership',()=>{
 const s={settings:{rosters:{A:['Glimmora-Mega'],B:['Glimmora']},laminaWeeklyRosters:{'1':{A:{pokemon:['Glimmora']}}}}};
 assert.equal(resolveRosterForms(rosterAtWeek(s,[],1,{weeklyEligibility:true}),'A',[{species:'Glimmora'}],[]).get('glimmora'),null);
});
test('explicit effective week is authoritative regardless of replay upload date in weekly mode',()=>{
 const s={settings:{rosters:{A:['Glimmora'],B:['Mew']}}},m=[{operations:[{franchise:'A',remove:['Glimmora-Mega'],add:['Glimmora']}],metadata:{kind:'manual_trade',status:'effective',effectiveWeek:2,appliedManually:true,appliedAt:'2026-12-02T00:00:00Z'}}];
 for(const stamp of ['2026-12-01','2026-12-03']){const r=rosterAtWeek(s,m,2,{weeklyEligibility:true,replayUploadTime:stamp});assert.equal(resolveRosterForms(r,'A',[{species:'Glimmora'}],[]).get('glimmora').id,'glimmora');}
 assert.equal(resolveRosterForms(rosterAtWeek(s,m,1,{weeklyEligibility:true}),'A',[{species:'Glimmora'}],[]).get('glimmora').id,'glimmora-mega');
});