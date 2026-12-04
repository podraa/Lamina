import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTradeHistory,handleTradeHistory} from '../worker/lamina-trade-history.mjs';
test('trade history returns only reciprocal transfers and no private audit metadata',()=>{
 const valid={seasonName:'Season 16',createdAt:'2026-12-01',actorId:'SECRET',reason:'SECRET',operations:JSON.stringify([{franchise:'Alpha',remove:['Mew'],add:['Gengar']},{franchise:'Beta',remove:['Gengar'],add:['Mew']}])};
 const bad={...valid,operations:JSON.stringify([{franchise:'Alpha',remove:['Mew'],add:['Pikachu']},{franchise:'Beta',remove:['Gengar'],add:['Mew']}])};
 const p=projectTradeHistory([valid,bad]);
 assert.equal(p.trades.length,1);assert.equal(p.invalidRecords,1);assert.ok(!JSON.stringify(p).includes('SECRET'));
});
test('trade history requires authenticated session',async()=>{
 const r=await handleTradeHistory(new Request('https://example.test/api/pilot/trade-history/11111111-1111-4111-8111-111111111111'),{AUTH_PILOT_ENABLED:'true'},null,async()=>null);
 assert.equal(r.status,401);
});

test('explicit FA movements are included but corrections stay private',()=>{const row={transactionType:'roster_edit',metadata:{kind:'free_agency'},operations:[{franchise:'Alpha',remove:['Mew'],add:['Pikachu']}]};const p=projectTradeHistory([row,{...row,metadata:{kind:'correction'}}]);assert.equal(p.trades.length,1);assert.equal(p.trades[0].kind,'free_agency');});
