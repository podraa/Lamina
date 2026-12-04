import test from 'node:test';import assert from 'node:assert/strict';
import {verifyActiveManifest} from '../tools/restore-catalogue-learnsets.mjs';
test('catalogue reconciliation requires matching active version and exact counts',()=>{
 const m={version:'v1',expected:91723},counts={v1:91723};
 assert.deepEqual(verifyActiveManifest(m,counts),{version:'v1',expected:91723});
 assert.deepEqual(verifyActiveManifest(m,counts,91723),{version:'v1',expected:91723});
 assert.throws(()=>verifyActiveManifest(m,{v2:91723}),/Archive does not match/);
 assert.throws(()=>verifyActiveManifest(m,{v1:91722}),/Archive does not match/);
 assert.throws(()=>verifyActiveManifest(m,counts,91722),/does not match manifest/);
 assert.throws(()=>verifyActiveManifest(m,counts,91724),/does not match manifest/);
 assert.throws(()=>verifyActiveManifest(m,counts,undefined),/does not match manifest/);
 assert.throws(()=>verifyActiveManifest({version:'v1',expected:0},{}),/manifest unavailable/);
});
