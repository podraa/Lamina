import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/js/services/lamina-navigation-cache.js',import.meta.url),'utf8');
const sandbox={window:{},structuredClone};vm.runInNewContext(source,sandbox);
const {create,eligible}=sandbox.window.LaminaNavigationCache;
test('navigation coalesces requests, isolates mutable copies and expires',async()=>{
 let now=0,calls=0;const cache=create({now:()=>now,ttl:30});
 const load=async()=>({n:++calls,rows:[]});
 const [a,b]=await Promise.all([cache.read('a',load),cache.read('a',load)]);
 a.rows.push('private');assert.equal(b.rows.length,0);assert.equal(calls,1);
 now=31;assert.equal((await cache.read('a',load)).n,2);
});
test('in-flight invalidation and errors never repopulate the cache',async()=>{
 const cache=create();let finish;const pending=cache.read('a',()=>new Promise(r=>finish=r));
 await Promise.resolve();cache.clear();const next=await cache.read('a',async()=>({n:2}));finish({n:1});
 await pending;assert.equal(next.n,2);assert.equal((await cache.read('a',async()=>({n:3}))).n,2);
 await assert.rejects(cache.read('b',async()=>{throw Error('offline')}));
 assert.equal((await cache.read('b',async()=>({n:4}))).n,4);
});
test('prefetch cache excludes admin, private notes and MVP',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.equal(eligible('/api/pilot/read/rosters/'+id),true);
 for(const path of ['mvp','admin/overview','personal/notes','replay-import','roster-editor'])assert.equal(eligible('/api/pilot/'+path+'/'+id),false);
});

test('detailed Stats reads may be prefetched, arbitrary query strings may not',()=>{const path='/api/pilot/replay-facts/11111111-1111-4111-8111-111111111111';assert.equal(eligible(path+'?detail=1'),true);assert.equal(eligible(path+'?private=1'),false);});
