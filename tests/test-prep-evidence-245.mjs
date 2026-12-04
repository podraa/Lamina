import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../public/js/services/lamina-catalogue.js',import.meta.url),'utf8');
test('shared move evidence distinguishes observed moves, missing data and retryable failures',async()=>{
 let calls=0;
 const ctx={window:{},Map,Set,URLSearchParams,fetch:async()=>{
  calls++;
  if(calls===1)return {ok:false};
  return {ok:true,json:async()=>({version:'v1',available:true,moves:[{name:'Dragon Claw',id:'dragonclaw'},{name:'Dragon-Claw',id:'dragonclaw'},{name:'Flamethrower',id:'flamethrower'}]})};
 }};
 vm.runInNewContext(src,ctx);
 const c=ctx.window.SBL.laminaCatalogue;
 const mon={profile:{id:'charizard'},observedMoves:['Dragon Claw']};
 assert.equal((await c.moveEvidence({},'v1')).status,'unavailable');
 assert.equal((await c.moveEvidence(mon,'v1')).status,'request_failed');
 const r=await c.moveEvidence(mon,'v1');
 assert.equal(r.status,'available');assert.equal(r.moves.length,2);
 assert.equal(r.moves[0].evidence,'observed');assert.equal(r.moves[1].evidence,'catalogued');
 assert.equal((await c.moveEvidence(mon,'v2')).status,'request_failed');
});
