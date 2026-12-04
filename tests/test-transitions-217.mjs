import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const sandbox={window:{}};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-transitions.js',import.meta.url),'utf8'),sandbox);
const {create}=sandbox.window.LaminaTransitions;
function fake(){const queue=[],classes=new Set();const doc={documentElement:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}},startViewTransition(update){let done,finish;const t={updateCallbackDone:new Promise(r=>done=r),finished:new Promise(r=>finish=r),skipTransition(){finish();},run(){update();done();finish();}};queue.push(t);return t;}};return {doc,queue,classes};}
test('rapid navigation only applies latest transition, never a cancelled snapshot',async()=>{
 const {doc,queue}=fake(),s=create({doc,reduce:()=>false});let page='original';
 const first=s.swap(()=>page='old');const second=s.swap(()=>page='new');
 queue[0].run();queue[1].run();assert.equal(await first,false);assert.equal(await second,true);assert.equal(page,'new');
});
test('scope guard prevents cross-league updates; reduced motion is synchronous',async()=>{
 const {doc,queue}=fake(),s=create({doc,reduce:()=>false});let valid=true,n=0;
 const p=s.swap(()=>n++,{valid:()=>valid});valid=false;s.cancel();queue[0].run();assert.equal(await p,false);assert.equal(n,0);
 const reduced=create({doc,reduce:()=>true});assert.equal(await reduced.swap(()=>n++),true);assert.equal(n,1);assert.equal(queue.length,1);
});
test('unsupported browser commits without waiting and uses opacity fallback',async()=>{
 const {doc}=fake();delete doc.startViewTransition;let n=0,animated=0;
 const s=create({doc,reduce:()=>false});assert.equal(await s.swap(()=>n++,{target:()=>({animate(){animated++;}})}),true);assert.equal(n,1);assert.equal(animated,1);
});
