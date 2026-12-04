import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const ctx={window:{}};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-season-hub.js',import.meta.url),'utf8'),ctx);
const create=ctx.window.LaminaSeasonHub.createWeekSwitcher;
function fixture(reduce=()=>false){
 const animations=[],commits=[],created=[];
 const classes=()=>{const s=new Set();return {add:k=>s.add(k),remove:k=>s.delete(k),contains:k=>s.has(k)};};
 const animate=(frames,opts)=>{let resolve;const a={frames,opts,finished:new Promise(r=>resolve=r),finish:()=>resolve(),cancel:()=>resolve()};animations.push(a);return a;};
 const stage={children:[],style:{},classList:classes(),isConnected:true,animate,append(n){this.children.push(n);},getBoundingClientRect(){return {height:this.children.filter(n=>!n.classList.contains('fixture-grid-outgoing')).reduce((h,n)=>h+n.h,0)};}};
 const render=i=>{const n={i,h:150+i*40,classList:classes(),animate,setAttribute(k,v){this[k]=v;},remove(){stage.children=stage.children.filter(x=>x!==n);}};created.push(i);return n;};
 const switcher=create({stage,render,reduce,onCommit:i=>commits.push(i)});
 const settle=async()=>{for(const a of animations.slice())a.finish();await new Promise(r=>setImmediate(r));};
 return {stage,animations,commits,created,switcher,settle};
}
test('keeps outgoing week until incoming and height animations finish; coalesces rapid navigation',async()=>{
 const f=fixture();f.switcher.show(0);assert.deepEqual(f.commits,[0]);assert.equal(f.animations.length,0);
 f.switcher.show(1);assert.deepEqual(f.stage.children.map(n=>n.i),[0,1]);assert.equal(f.stage.children[0].inert,true);assert.equal(f.stage.children[0]['aria-hidden'],'true');assert.equal(f.stage.style.height,'190px');assert.equal(f.animations.length,3);
 assert.equal(f.animations[1].frames[0].transform,'translateX(10px)');
 f.switcher.show(2);f.switcher.show(3);assert.deepEqual(f.created,[0,1]);
 await f.settle();assert.deepEqual(f.commits,[0,1,3]);assert.deepEqual(f.stage.children.map(n=>n.i),[1,3]);
 await f.settle();assert.deepEqual(f.stage.children.map(n=>n.i),[3]);assert.equal(f.stage.style.height,'');assert.equal(f.stage.classList.contains('fixture-stage-moving'),false);
 f.switcher.show(0);assert.equal(f.animations.at(-2).frames[0].transform,'translateX(-10px)');await f.settle();assert.deepEqual(f.stage.children.map(n=>n.i),[0]);
});
test('reduced motion swaps directly; repeated selection is a no-op',()=>{const f=fixture(()=>true);f.switcher.show(0);f.switcher.show(1);f.switcher.show(1);assert.deepEqual(f.commits,[0,1]);assert.deepEqual(f.stage.children.map(n=>n.i),[1]);assert.equal(f.animations.length,0);});
test('leaving fixture view does not render queued weeks after transition',async()=>{const f=fixture();f.switcher.show(0);f.switcher.show(1);f.switcher.show(2);f.stage.isConnected=false;await f.settle();assert.deepEqual(f.commits,[0,1]);assert.deepEqual(f.stage.children.map(n=>n.i),[1]);});
