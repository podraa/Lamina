import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveFixtureNames} from '../worker/lamina-fixture-write.mjs';
const map={accounts:[{userId:'a',franchiseName:'Alpha',username:'Coach A',participation:'participating'},{userId:'b',franchiseName:'Beta',username:'Coach B',participation:'participating'}],aliases:[{userId:'b',username:'showdown_b'}],teamMap:{old_a:'Alpha'}};
const rounds=(home,away)=>[{week:'Week 2',matches:[{home,away}]}];
test('mixed franchise, saved alias, profile and legacy names resolve to participating franchises',()=>{for(const h of ['Alpha','alpha','CoachA','old_a'])assert.deepEqual(resolveFixtureNames(rounds(h,'showdown_b'),['Alpha','Beta'],map),rounds('Alpha','Beta'));assert.throws(()=>resolveFixtureNames(rounds('unknown','Beta'),['Alpha','Beta'],map),/unknown/);assert.throws(()=>resolveFixtureNames(rounds('Alpha','showdown_b'),['Alpha'],map),/participating/);});
