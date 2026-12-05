import test from 'node:test';
import assert from 'node:assert/strict';
import {tradeTiming,pendingMovements} from '../worker/lamina-trade-timing.mjs';
import {prepareRosterMutation,planRosterTransaction,validatePending} from '../worker/lamina-roster-write.mjs';
import {projectTradeHistory} from '../worker/lamina-trade-history.mjs';
const now=Date.parse('2026-12-05T02:00:00Z');
const roster={settings:{seasonStartDate:'2026-11-30',fixture:{rounds:[1,2,3,4].map(week=>({week,matches:[]}))},rosters:{A:[{name:'Pikachu',points:10},{name:'Raichu',points:10}],B:[{name:'Gengar',points:10},{name:'Haunter',points:10}]},freeAgency:{mons:[{name:'Eevee',points:10},{name:'Ditto',points:10}]}}};
const directory=['A','B'].map(franchiseName=>({franchiseName,franchiseId:franchiseName,participation:'participating'}));
const rules={salaryCap:100,teamSalaryCaps:{},minRosterSize:1,maxRosterSize:10};
const trade={kind:'manual_trade',reason:'Agreed',operations:[{franchise:'A',remove:['Pikachu'],add:['Gengar']},{franchise:'B',remove:['Gengar'],add:['Pikachu']}],weeksAhead:1,expectedEffectiveAt:'2026-12-07T00:00:00.000Z'};
test('fixture calendar next week and week after next, not Friday cutoff',()=>{
 assert.deepEqual(tradeTiming(roster,now).choices,[{weeksAhead:1,week:2,effectiveAt:'2026-12-07T00:00:00.000Z'},{weeksAhead:2,week:3,effectiveAt:'2026-12-14T00:00:00.000Z'}]);
 assert.equal(tradeTiming(roster,Date.parse('2026-12-07T00:00:00Z')).currentWeek,2);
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
 const edit={...trade,editTradeId:'T1',expectedRevision:'T1',weeksAhead:2,expectedEffectiveAt:'2026-12-14T00:00:00.000Z'};
 const q=prepareRosterMutation(p.data,directory,rules,edit,now,'R2');
 assert.equal(q.id,'T1');assert.equal(q.revision,'R2');assert.equal(q.week,3);assert.equal(pendingMovements(q.data).length,1);
 assert.deepEqual(q.data.settings.rosters,roster.settings.rosters);
 assert.throws(()=>prepareRosterMutation(q.data,directory,rules,edit,now,'R3'),/changed/);
 assert.throws(()=>prepareRosterMutation(p.data,directory,rules,trade,now,'T2'),/already involved/);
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
