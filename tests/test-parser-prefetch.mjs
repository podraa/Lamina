import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedPrefetch} from '../public/js/services/lamina-parser-prefetch.mjs';
const gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
test('prefetch is bounded, preserves order, and captures independent failures',async()=>{
 const gates=Array.from({length:6},gate),started=[];
 const q=orderedPrefetch([0,1,2,3,4,5],i=>{started.push(i);return gates[i].promise;},{width:4});
 const first=q.take();await Promise.resolve();assert.deepEqual(started,[0,1,2,3]);
 gates[2].reject(new Error('third failed'));gates[1].resolve('second');gates[0].resolve('first');
 assert.deepEqual(await first,{item:0,ok:true,value:'first'});await Promise.resolve();assert.deepEqual(started,[0,1,2,3,4]);
 assert.deepEqual(await q.take(),{item:1,ok:true,value:'second'});
 const third=await q.take();assert.equal(third.item,2);assert.equal(third.ok,false);assert.equal(third.error.message,'third failed');
 gates[3].resolve(3);gates[4].resolve(4);gates[5].resolve(5);
 for(const i of [3,4,5])assert.deepEqual(await q.take(),{item:i,ok:true,value:i});
 assert.equal(await q.take(),null);q.close();
});
test('stop and close prevent new work from being dispatched',async()=>{
 const gates=[gate(),gate(),gate()],started=[];let stopped=false;
 const q=orderedPrefetch([0,1,2],i=>{started.push(i);return gates[i].promise;},{width:2,shouldStop:()=>stopped});
 const first=q.take();await Promise.resolve();assert.deepEqual(started,[0,1]);stopped=true;gates[0].resolve(0);gates[1].resolve(1);await first;
 assert.equal(await q.take(),null);assert.deepEqual(started,[0,1]);q.close();assert.equal(await q.take(),null);
});
