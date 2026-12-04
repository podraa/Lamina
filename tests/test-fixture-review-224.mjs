import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx={window:{}};vm.runInNewContext(readFileSync(new URL('../public/js/services/fixture-manual.js',import.meta.url),'utf8'),ctx);const m=ctx.window.SBL.fixtureManual;
const old=[{week:'1',matches:[{home:'Alpha',away:'Beta'}]},{week:'2',matches:[{home:'Alpha',away:'Beta'}]}];const mapper={accounts:[{userId:'a',franchiseName:'Alpha',participation:'participating'},{userId:'b',franchiseName:'Beta',participation:'participating'}],known:[{username:'coach-a',userId:'a'}],aliases:[{username:'coach-b',userId:'b'}]};
test('partial upload preserves week one and resolves mapped coaches before review',()=>{const p=m.prepareImport(m.parseText('Week,Home,Away\nWeek 2,coach-b,coach-a').rounds,old,['Alpha','Beta'],mapper);assert.equal(p.rounds[0],old[0]);assert.equal(p.rounds[1].week,'2');assert.equal(p.rounds[1].matches[0].home,'Beta');assert.equal(p.added.length,1);assert.equal(p.removed.length,1);assert.equal(p.preserved[0],'1');assert.throws(()=>m.prepareImport(m.parseText('Week 2,unknown,Alpha').rounds,old,['Alpha','Beta'],mapper),/Cannot resolve/);});
