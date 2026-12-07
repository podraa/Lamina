import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {auditBundle,stageEvents} from '../tools/research-corpus-bundle.mjs';
const log=['|player|p1|A','|player|p2|B','|gametype|singles','|gen|9','|tier|[Gen 9 Champions] NatDex Draft','|rule|Fixture only','|turn|1','|switch|p1a: A|Pikachu|100/100','|-damage|p1a: A|75/100','|win|A'].join('\n');
const row=(id,over={})=>({battleId:id,scopes:['historical'],status:'retrieved',raw:{log},hubSha:createHash('sha256').update(log).digest('hex'),...over});
const bundle=records=>({version:1,inventory:{historical:{count:records.length,limited:false},current:{count:0,limited:false}},records});
test('retrieval, integrity, and unknowns stay distinct',()=>{
 const r=auditBundle(bundle([row('battle-1'),row('battle-2',{status:'unavailable'}),row('battle-3',{hubSha:'bad'})]));
 assert.deepEqual(r.counts,{candidate:1,unavailable:1,'integrity-failed':1});
 assert.equal(r.scoped.historical.reconciled,true);
 assert.equal(r.ledger.length,10);
 assert.ok(r.ledger.every(e=>e.actorId===null&&e.before===null&&e.after===null));
});
test('same log under different identities quarantines both and removes ledger',()=>{
 const r=auditBundle(bundle([row('battle-1'),row('battle-2')]));
 assert.equal(r.counts['identity-conflict'],2);assert.equal(r.ledger.length,0);
 assert.throws(()=>auditBundle(bundle([row('battle-1'),row('battle-1')])));
});
test('event order, source index and turn boundaries remain observable',()=>{
 const events=stageEvents('|turn|2\n|-damage|p1a: A|50/100\n|unrecognised|x','key');
 assert.deepEqual(events.map(e=>[e.index,e.turn,e.type]),[[0,2,'turn'],[1,2,'-damage'],[2,2,'unrecognised']]);
});
