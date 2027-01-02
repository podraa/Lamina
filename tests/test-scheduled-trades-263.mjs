import test from 'node:test';
import assert from 'node:assert/strict';
import {tradeTiming,pendingMovements} from '../worker/lamina-trade-timing.mjs';
import {prepareRosterMutation,planRosterTransaction,planFreeAgencyBoard,validatePending,projectScheduledChoices,projectedFreeAgencyBoard,reverseAppliedTrade,restoreMissingDropPrices} from '../worker/lamina-roster-write.mjs';
import {reconcileOwnership} from '../worker/lamina-ownership.mjs';
import {projectTradeHistory} from '../worker/lamina-trade-history.mjs';
const now=Date.parse('2026-12-05T02:00:00Z');
const roster={settings:{seasonStartDate:'2026-11-30',fixture:{rounds:[1,2,3,4].map(week=>({week,matches:[]}))},rosters:{A:[{name:'Pikachu',points:10},{name:'Raichu',points:10}],B:[{name:'Gengar',points:10},{name:'Haunter',points:10}]},freeAgency:{mons:[{name:'Eevee',points:10},{name:'Ditto',points:10}]}}};
const directory=['A','B'].map(franchiseName=>({franchiseName,franchiseId:franchiseName,participation:'participating'}));
const rules={salaryCap:100,teamSalaryCaps:{},minRosterSize:1,maxRosterSize:10};
const trade={kind:'manual_trade',reason:'Agreed',operations:[{franchise:'A',remove:['Pikachu'],add:['Gengar']},{franchise:'B',remove:['Gengar'],add:['Pikachu']}],weeksAhead:1,expectedEffectiveAt:'2026-12-06T14:00:00.000Z'};
test('fixture calendar next week and week after next, not Friday cutoff',()=>{
 assert.deepEqual(tradeTiming(roster,now).choices,[{weeksAhead:1,week:2,effectiveAt:'2026-12-06T14:00:00.000Z'},{weeksAhead:2,week:3,effectiveAt:'2026-12-13T14:00:00.000Z'}]);
 assert.equal(tradeTiming(roster,Date.parse('2026-12-06T13:59:59Z')).currentWeek,1);
 assert.equal(tradeTiming(roster,Date.parse('2026-12-06T14:00:00Z')).currentWeek,2);
 assert.equal(tradeTiming(roster,Date.parse('2026-12-21T00:00:00Z')).choices.length,0);
 assert.equal(tradeTiming({settings:{}},now),null);
});
test('queue leaves current ownership unchanged and planned activation preserves metadata',()=>{
 const p=prepareRosterMutation(roster,directory,rules,trade,now,'T1');
 assert.equal(p.status,'queued');assert.equal(p.week,2);
 assert.deepEqual(p.data.settings.rosters,roster.settings.rosters);
 assert.equal(pendingMovements(p.data).length,1);
 const applied=planRosterTransaction(p.data,directory,rules,pendingMovements(p.data)[0]);
 assert.equal(applied.data.settings.rosters.A.at(-1).name,'Gengar');
 assert.equal(applied.data.settings.rosters.A.at(-1).points,10);
});
test('edit preserves ID, revalidates Pokémon and date, rejects stale edit and duplicate reservations',()=>{
 const p=prepareRosterMutation(roster,directory,rules,trade,now,'T1');
 const edit={...trade,editTradeId:'T1',expectedRevision:'T1',weeksAhead:2,expectedEffectiveAt:'2026-12-13T14:00:00.000Z'};
 const q=prepareRosterMutation(p.data,directory,rules,edit,now,'R2');
 assert.equal(q.id,'T1');assert.equal(q.revision,'R2');assert.equal(q.week,3);assert.equal(pendingMovements(q.data).length,1);
 assert.deepEqual(q.data.settings.rosters,roster.settings.rosters);
 assert.throws(()=>prepareRosterMutation(q.data,directory,rules,edit,now,'R3'),/changed/);
 assert.throws(()=>prepareRosterMutation(p.data,directory,rules,trade,now,'T2'),/not uniquely owned/);
 assert.throws(()=>prepareRosterMutation(roster,directory,rules,{...trade,expectedEffectiveAt:'2026-12-08T00:00:00.000Z'},now,'T3'),/week changed/);
});
test('Free Agency queued, corrections immediate, reserved corrections rejected',()=>{
 const fa={kind:'free_agency',reason:'Agreed',operations:[{franchise:'A',remove:[],add:['Eevee']}],weeksAhead:1,expectedEffectiveAt:trade.expectedEffectiveAt};
 const p=prepareRosterMutation(roster,directory,rules,fa,now,'FA');
 assert.deepEqual(p.data.settings.rosters,roster.settings.rosters);
 const correction={kind:'correction',reason:'Fix',operations:[{franchise:'B',remove:['Haunter'],add:['Ditto']}]};
 const q=prepareRosterMutation(p.data,directory,rules,correction,now,'C');
 assert.equal(q.status,'effective');assert.equal(q.data.settings.rosters.B.at(-1).name,'Ditto');
 assert.throws(()=>prepareRosterMutation(p.data,directory,rules,{...correction,operations:[{franchise:'B',remove:[],add:['Eevee']}]},now,'C2'),/queued movement/);
});
test('queued public history exposes effective timing without private reason or actor',()=>{
 const p=projectTradeHistory([{transactionType:'manual_trade',seasonName:'Season',createdAt:'2026-12-05',operations:trade.operations,metadata:{status:'queued',effectiveAt:trade.expectedEffectiveAt,effectiveWeek:2,actorId:'secret',reason:'secret'}}]);
 assert.equal(p.trades[0].status,'queued');assert.equal(p.trades[0].effectiveWeek,2);assert.doesNotMatch(JSON.stringify(p),/secret/);
});

test('legacy immediate trade can be reversed, but later overlapping changes and queued conflicts block reversal',()=>{
 const applied=planRosterTransaction(roster,directory,rules,trade).data;
 const prior={id:'old',kind:'manual_trade',status:'effective',operations:trade.operations,createdAt:'2026-12-01T00:00:00Z',rawMetadata:JSON.stringify({kind:'manual_trade',source:'lamina-d1',tradeCreditsApplied:false})};
 const restored=reverseAppliedTrade(applied,directory,rules,prior,[]);
 assert.ok(restored.settings.rosters.A.some(m=>m.name==='Pikachu'));assert.ok(restored.settings.rosters.B.some(m=>m.name==='Gengar'));
 const later={id:'later',transactionType:'roster_edit',createdAt:'2026-12-02T00:00:00Z',operations:JSON.stringify([{franchise:'B',remove:['Pikachu'],add:['Eevee']}]),metadata:JSON.stringify({kind:'correction'})};
 assert.throws(()=>reverseAppliedTrade(applied,directory,rules,prior,[later]),/later or same-time/);
 assert.throws(()=>reverseAppliedTrade(roster,directory,rules,prior,[]),/not uniquely owned/);
 const next=prepareRosterMutation(applied,directory,rules,{...trade,operations:trade.operations.map(o=>({franchise:o.franchise,remove:o.add,add:o.remove}))},now,'R');
 assert.throws(()=>reverseAppliedTrade(next.data,directory,rules,prior,[]),/queued movement/);
});
test('cancelled movements are omitted from public history',()=>{
 const p=projectTradeHistory([{transactionType:'manual_trade',operations:trade.operations,metadata:{status:'cancelled'}}]);
 assert.equal(p.trades.length,0);
});

test('Free Agency reversal restores drops, releases acquisitions, and keeps original roster metadata where recorded',()=>{
 const source=structuredClone(roster);source.settings.rosters.A[0].custom='preserve';
 const fa={kind:'free_agency',reason:'Agreed',operations:[{franchise:'A',remove:['Pikachu'],add:['Eevee']}]};
 const applied=planRosterTransaction(source,directory,rules,fa);
 assert.ok(applied.data.settings.freeAgency.mons.some(m=>m.name==='Pikachu'&&m.points===10));
 const prior={id:'FA',kind:'free_agency',status:'effective',operations:applied.operations,createdAt:'2026-12-01T00:00:00Z',rawMetadata:JSON.stringify({droppedEntries:applied.droppedEntries})};
 const restored=reverseAppliedTrade(applied.data,directory,rules,prior,[]);
 assert.equal(restored.settings.rosters.A.find(m=>m.name==='Pikachu').custom,'preserve');
 assert.ok(!restored.settings.rosters.A.some(m=>m.name==='Eevee'));
 const replace=prepareRosterMutation(restored,directory,rules,{...fa,weeksAhead:1,expectedEffectiveAt:trade.expectedEffectiveAt,operations:[{franchise:'A',remove:['Pikachu'],add:['Ditto']}]},now,'new');
 assert.equal(replace.status,'queued');assert.ok(replace.data.settings.rosters.A.some(m=>m.name==='Pikachu'));
 const legacy={...prior,rawMetadata:'{}'};
 assert.ok(reverseAppliedTrade(applied.data,directory,rules,legacy,[]).settings.rosters.A.some(m=>m.name==='Pikachu'&&m.points===10));
 const missing=structuredClone(applied.data);missing.settings.freeAgency.mons=missing.settings.freeAgency.mons.filter(m=>m.name!=='Pikachu');
 assert.throws(()=>reverseAppliedTrade(missing,directory,rules,legacy,[]),/No verified historical price/);
 const noPrice=structuredClone(applied.data);noPrice.settings.freeAgency.mons=noPrice.settings.freeAgency.mons.filter(m=>m.name!=='Eevee');
 assert.throws(()=>reverseAppliedTrade(noPrice,directory,rules,prior,[]),/verified Free Agency price/);
 const later={id:'later',transactionType:'roster_edit',createdAt:'2026-12-02T00:00:00Z',operations:JSON.stringify([{franchise:'B',remove:[],add:['Pikachu']}]),metadata:JSON.stringify({kind:'correction'})};
 assert.throws(()=>reverseAppliedTrade(applied.data,directory,rules,prior,[later]),/later or same-time/);
});
test('acquisition without a drop can be reversed',()=>{
 const p=planRosterTransaction(roster,directory,rules,{kind:'free_agency',reason:'Acquire',operations:[{franchise:'A',remove:[],add:['Eevee']}]});
 const restored=reverseAppliedTrade(p.data,directory,rules,{id:'FA',kind:'free_agency',status:'effective',operations:p.operations,createdAt:'2026-12-01T00:00:00Z',rawMetadata:'{}'},[]);
 assert.deepEqual(restored.settings.rosters,roster.settings.rosters);
});

test('legacy missing FA drop prices recovered from same-season draft evidence without mutating input',()=>{
 const source=structuredClone(roster);
 const fa={kind:'free_agency',reason:'Legacy',operations:[{franchise:'A',remove:['Pikachu'],add:['Eevee']}]};
 const applied=planRosterTransaction(source,directory,rules,fa).data;
 applied.settings.freeAgency.mons=applied.settings.freeAgency.mons.filter(m=>m.name!=='Pikachu');
 const prior={id:'FA',kind:'free_agency',status:'effective',operations:fa.operations,createdAt:'2026-12-01T00:00:00Z',rawMetadata:'{}'};
 const original=JSON.stringify(applied);
 const recovery=restoreMissingDropPrices(applied,prior,[{name:'Pikachu',points:10}]);
 assert.deepEqual(recovery.recovered,[{name:'Pikachu',points:10,source:'season_draft_ledger'}]);
 const reversed=reverseAppliedTrade(applied,directory,rules,prior,[],[{name:'Pikachu',points:10}]);
 assert.equal(reversed.settings.rosters.A.find(m=>m.name==='Pikachu').points,10);
 assert.equal(JSON.stringify(applied),original);
 assert.throws(()=>reverseAppliedTrade(applied,directory,rules,prior,[],[{name:'Pikachu',points:10},{name:'Pikachu',points:11}]),/Conflicting historical prices/);
 assert.throws(()=>reverseAppliedTrade(applied,directory,rules,prior,[],[{name:'Pikachu',points:null}]),/No verified historical price/);
 applied.settings.draft={picks:[{name:'Pikachu',points:10}]};
 assert.equal(restoreMissingDropPrices(applied,prior).recovered[0].source,'season_draft_picks');
 applied.settings.draft={pool:[{name:'Pikachu',points:10,costTbd:true}]};
 assert.throws(()=>restoreMissingDropPrices(applied,prior),/No verified historical price/);
});

test('historical cap acknowledgement is not a general roster validation bypass',()=>{
 const fa={kind:'free_agency',reason:'Legacy',operations:[{franchise:'A',remove:['Pikachu'],add:['Eevee']}],weeksAhead:1,expectedEffectiveAt:trade.expectedEffectiveAt};
 const applied=planRosterTransaction(roster,directory,rules,fa).data;
 const prior={id:'FA',kind:'free_agency',status:'effective',operations:fa.operations,createdAt:'2026-12-01T00:00:00Z',rawMetadata:'{}'};
 const strict={...rules,teamSalaryCaps:{A:19}};
 assert.throws(()=>reverseAppliedTrade(applied,directory,strict,prior,[]),/explicit restoration acknowledgement/);
 const warnings=[];
 const reversed=reverseAppliedTrade(applied,directory,strict,prior,[],[],{allowHistoricalCap:true,warnings});
 assert.deepEqual(warnings,[{franchise:'A',points:20,cap:19,overBy:1}]);
 assert.throws(()=>prepareRosterMutation(reversed,directory,strict,{...fa,historicalInverse:true,allowHistoricalCap:true},now,'T'),/salary cap/);
 assert.throws(()=>reverseAppliedTrade(applied,directory,{...strict,minRosterSize:3},prior,[],[],{allowHistoricalCap:true}),/minimum/);
});

test('Free Agency board changes preserve rosters and reject stale or reserved edits',()=>{
 const catalogue=new Map([['bulbasaur',{name:'Bulbasaur'}]]);
 const result=planFreeAgencyBoard(roster,directory,rules,[{action:'price',name:'Eevee',points:12,expectedPoints:10},{action:'remove',name:'Ditto',expectedPoints:10},{action:'add',name:'Bulbasaur',points:8}],catalogue);
 assert.deepEqual(result.settings.rosters,roster.settings.rosters);
 assert.deepEqual(result.settings.freeAgency.mons,[{name:'Eevee',points:12},{name:'Bulbasaur',points:8}]);
 assert.throws(()=>planFreeAgencyBoard(roster,directory,rules,[{action:'price',name:'Eevee',points:12,expectedPoints:9}],catalogue),/price changed/);
 assert.throws(()=>planFreeAgencyBoard(roster,directory,rules,[{action:'add',name:'Pikachu',points:8}],catalogue),/rostered/);
 const queued=prepareRosterMutation(roster,directory,rules,{kind:'free_agency',reason:'Agreed',operations:[{franchise:'A',remove:[],add:['Eevee']}],weeksAhead:1,expectedEffectiveAt:trade.expectedEffectiveAt},now,'FA').data;
 assert.throws(()=>planFreeAgencyBoard(queued,directory,rules,[{action:'price',name:'Eevee',points:12,expectedPoints:10}],catalogue),/queued movement/);
});

test('admin gets the projected free agents without changing the published pool or roster',()=>{
 const release={kind:'free_agency',reason:'Swap',operations:[{franchise:'A',remove:['Pikachu'],add:['Eevee']}],weeksAhead:1,expectedEffectiveAt:trade.expectedEffectiveAt};
 const p=prepareRosterMutation(roster,directory,rules,release,now,'zz-first');
 const current=reconcileOwnership(p.data,directory);
 assert.deepEqual(p.data.settings.rosters,roster.settings.rosters);
 assert.deepEqual(p.data.settings.freeAgency,roster.settings.freeAgency);
 assert.equal(current.freeAgency.pokemon.find(m=>m.name==='Pikachu').availability,'taken');
 assert.equal(current.freeAgency.pokemon.find(m=>m.name==='Eevee').availability,'available');
 const board=projectedFreeAgencyBoard(p.data,directory,rules);
 assert.deepEqual(board.available.find(m=>m.name==='Pikachu'),{name:'Pikachu',points:10,releaseWeek:2});
 assert.ok(!board.available.some(m=>m.name==='Eevee'));assert.ok(board.reserved.includes('Pikachu'));
 const choices=projectScheduledChoices(p.data,directory,rules,release,now);
 assert.ok(choices.available.some(m=>m.name==='Pikachu'));assert.ok(!choices.available.some(m=>m.name==='Eevee'));
 assert.ok(choices.teams.find(t=>t.name==='A').pokemon.includes('Eevee'));
 const claim={...release,operations:[{franchise:'B',remove:['Gengar'],add:['Pikachu']}]};
 const q=prepareRosterMutation(p.data,directory,rules,claim,now,'aa-second');
 assert.deepEqual(pendingMovements(q.data).map(q=>q.id),['zz-first','aa-second']);
 const final=validatePending(q.data,directory,rules,pendingMovements(q.data));
 assert.ok(final.settings.rosters.B.some(m=>m.name==='Pikachu'));
 assert.deepEqual(q.data.settings.rosters,roster.settings.rosters);
 assert.throws(()=>prepareRosterMutation(q.data,directory,rules,{...claim,operations:[{franchise:'A',remove:['Raichu'],add:['Pikachu']}]},now,'third'),/already owned/);
 const edit={...release,editTradeId:p.id,expectedRevision:p.revision};
 const beforeEdit=projectScheduledChoices(q.data,directory,rules,edit,now);
 assert.ok(beforeEdit.available.some(m=>m.name==='Eevee'));assert.ok(beforeEdit.teams.find(t=>t.name==='A').pokemon.includes('Pikachu'));
 const edited=prepareRosterMutation(q.data,directory,rules,{...edit,reason:'Updated note'},now,'rev');
 assert.deepEqual(pendingMovements(edited.data).map(q=>q.id),['zz-first','aa-second']);
 assert.throws(()=>prepareRosterMutation(q.data,directory,rules,{...edit,operations:[{franchise:'A',remove:['Raichu'],add:['Eevee']}]},now,'blocked'),/Queued movement for Week 2.*already owned/);
 assert.throws(()=>validatePending(q.data,directory,rules,pendingMovements(q.data).filter(x=>x.id!==p.id)),/already owned/);
});
test('a future drop cannot be acquired before its effective week',()=>{
 const release={kind:'free_agency',reason:'Swap',operations:[{franchise:'A',remove:['Pikachu'],add:['Eevee']}],weeksAhead:2,expectedEffectiveAt:'2026-12-13T14:00:00.000Z'};
 const p=prepareRosterMutation(roster,directory,rules,release,now,'first');
 const early={...release,weeksAhead:1,expectedEffectiveAt:trade.expectedEffectiveAt,operations:[{franchise:'B',remove:['Gengar'],add:['Pikachu']}]};
 assert.ok(!projectScheduledChoices(p.data,directory,rules,early,now).available.some(m=>m.name==='Pikachu'));
 assert.throws(()=>prepareRosterMutation(p.data,directory,rules,early,now,'too-early'),/already owned/);
 const later={...early,weeksAhead:2,expectedEffectiveAt:release.expectedEffectiveAt};
 assert.doesNotThrow(()=>prepareRosterMutation(p.data,directory,rules,later,now,'on-time'));
});
