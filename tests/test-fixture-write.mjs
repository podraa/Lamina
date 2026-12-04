import test from 'node:test';
import assert from 'node:assert/strict';
import {planFixture,handleFixtureWrite} from '../worker/lamina-fixture-write.mjs';
const rounds=[{week:'Week 1',matches:[{home:'Alpha',away:'Beta'}]}];
const snap={settings:{rosters:{Alpha:['Mew']},fixture:{rounds},privateDraft:{secret:true}}};
test('manual fixture plan preserves other season settings and existing match identities',()=>{
 const next=[...rounds,{week:'Week 2',matches:[{home:'Beta',away:'Alpha'}]}];
 const p=planFixture(snap,next,['Alpha','Beta']);
 assert.equal(p.matchCount,2);assert.equal(p.previousCount,1);
 assert.deepEqual(p.data.settings.rosters,snap.settings.rosters);
 assert.deepEqual(p.data.settings.privateDraft,snap.settings.privateDraft);
 assert.throws(()=>planFixture(snap,[next[1]],['Alpha','Beta']),/cannot be removed/);
 assert.throws(()=>planFixture(snap,next,['Alpha']),/participating/);
 assert.throws(()=>planFixture(snap,[{week:'Week 1',matches:[...rounds[0].matches,{home:'Alpha',away:'Gamma'}]}],['Alpha','Beta','Gamma']),/twice/);
});
test('write flag defaults off before database access',async()=>{
 const r=await handleFixtureWrite(new Request('https://example.test/api/pilot/fixture-editor/11111111-1111-4111-8111-111111111111',{method:'POST'}),{AUTH_PILOT_ENABLED:'true'},null,async()=>null);
 assert.equal(r.status,423);
});
