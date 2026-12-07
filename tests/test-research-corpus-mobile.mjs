import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeInventory,screen,exportBundle} from '../public/js/services/lamina-research-corpus.js';
import {inspectLog} from '../tools/research-corpus-audit.mjs';
const inv=ids=>({testOnly:true,readOnly:true,limited:false,ids});
const privateId='gen9draft-123-'+'a'.repeat(31)+'pw';
test('merge overlap, retain credentials only in memory, label partial exports',()=>{
 const s=mergeInventory({historical:inv([privateId]),current:inv(['gen9draft-123','gen9draft-124'])});
 assert.equal(s.jobs.length,2);assert.deepEqual(s.jobs[0].scopes,['historical','current']);
 const b=exportBundle(s,'test');assert.equal(b.partial,true);assert.equal(b.records[0].battleId,'gen9draft-123');
 assert.ok(!JSON.stringify(b).includes(privateId));assert.ok(!Object.hasOwn(b.records[0],'links'));
});
test('fail closed on limited, unauthorized or duplicate scope inventory',()=>{
 assert.throws(()=>mergeInventory({historical:{...inv([]),limited:true},current:inv([])}));
 assert.throws(()=>mergeInventory({historical:{ids:[]},current:inv([])}));
 assert.throws(()=>mergeInventory({historical:inv([privateId,'gen9draft-123']),current:inv([])}));
});
test('browser screening matches offline auditor without approving rules',()=>{
 const log=['|player|p1|A','|player|p2|B','|gen|9','|gametype|singles','|tier|[Gen 9 Champions] NatDex Draft','|rule|test','|turn|1','|win|A'].join('\n');
 for(const raw of [{log},{log,formatid:'gen9ou'},{log:log.replace('|gen|9','')},{log:log.replace('|win|A','')},{log:log.replace('singles','doubles')}]){
  assert.equal(screen(raw),inspectLog(raw).status);
 }
});
