import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const window={};vm.runInNewContext(read('public/js/services/lamina-visible-sprites.js'),{window});
const {createScheduler}=window.LaminaVisibleSprites;
const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
function setup(opts={}){
 const loads=[],disposed=[],states=new Map();
 const s=createScheduler({...opts,eligible:n=>n.connected,load(n,source){let resolve,reject;const ready=new Promise((a,b)=>{resolve=a;reject=b;});const media={n,source,ready,resolve,reject};loads.push(media);return media;},dispose:m=>{disposed.push(m);m.reject(Error('cancelled'));},onState:(n,state)=>states.set(n,state)});
 const register=(i,kind='webp',url=String(i))=>{const node={i,connected:true};s.register(node,{url,kind});return node;};
 return {s,loads,disposed,states,register};
}
test('large roster queues no offscreen downloads, three concurrent loads and at most three WebPs',async()=>{
 const {s,loads,states,register}=setup(),nodes=Array.from({length:100},(_,i)=>register(i,i<30?'webp':'gif'));
 assert.equal(loads.length,0);
 for(const n of nodes)s.visible(n,true);
 assert.equal(loads.length,3);assert.equal(s.metrics().webp,3);
 loads.slice(0,3).forEach(m=>m.resolve());await flush();
 assert.equal(s.metrics().webp,3);assert.equal(s.metrics().loading,3);
 assert.ok(loads.slice(3).every(m=>m.source.kind==='gif'));
 for(let i=0;i<10;i++){loads.forEach(m=>m.resolve());await flush();}
 assert.equal(s.metrics().playing,24);
 s.visible(nodes[0],false);assert.equal(states.get(nodes[0]),'still');assert.equal(s.metrics().webp,3);assert.equal(loads.at(-1).source.kind,'webp');
 s.setEnabled(false);assert.equal(s.metrics().playing,0);assert.equal(s.metrics().loading,0);
});
test('offscreen and removed sprites release resources; stale events cannot restore them',async()=>{
 const {s,loads,disposed,states,register}=setup();
 const a=register(1),b=register(2);
 s.visible(a,true);s.visible(b,true);s.visible(a,false);assert.equal(disposed.length,1);
 loads[0].resolve();await flush();assert.equal(states.get(a),'still');
 b.connected=false;s.reconcile();assert.equal(disposed.length,2);assert.equal(s.metrics().registered,1);
});
test('failed asset stays static without retrying the same broken source',async()=>{
 const {s,loads,states,register}=setup(),a=register(1,'webp','same'),b=register(2,'webp','same');
 s.visible(a,true);loads[0].reject(Error('404'));await flush();
 assert.equal(states.get(a),'still');s.visible(a,false);s.visible(a,true);s.visible(b,true);
 assert.equal(loads.length,1);assert.equal(s.metrics().failedSources,1);
});
test('workspace uses still-first manager without affecting broadcast overrides',()=>{
 const js=read('public/js/pages/lamina-workspace.js'),css=read('public/css/pages/lamina-visible-sprites.css');
 assert.ok(js.includes('staticSpriteUrlCandidates?.(name,style)'));
 assert.ok(js.includes('if(!style)window.LaminaVisibleSprites?.register(k,name)'));
 assert.ok(css.includes('object-fit:contain'));assert.ok(css.includes('opacity:0'));assert.ok(css.includes('visibility:hidden'));
});

test('large WebP source-byte budget does not stack oversized portraits',async()=>{
 const {s,loads,register}=setup({maxHeavyBytes:12,maxLoading:3});
 const nodes=[{i:1,connected:true},{i:2,connected:true},{i:3,connected:true},{i:4,connected:true}];
 [8,8,18,4].forEach((bytes,i)=>s.register(nodes[i],{url:String(i),kind:'webp',bytes}));
 nodes.forEach(n=>s.visible(n,true));
 assert.equal(s.metrics().webpBytes,12);
 assert.equal(loads.length,2);
 s.visible(nodes[0],false);s.visible(nodes[3],false);
 assert.equal(s.metrics().webpBytes,8);
 s.visible(nodes[1],false);
 assert.equal(s.metrics().webpBytes,18);
 assert.equal(s.metrics().webp,1);
});

test('Free Agency Charizard Y optical scale is scoped to HOME and both motion layers',()=>{
 const css=read('public/css/pages/lamina-visible-sprites.css'),html=read('public/lamina-workspace.html');
 const rule=css.split('\n').find(line=>line.includes('scale:1.18'));
 assert.ok(rule?.startsWith('html[data-sbl-sprite-style="3d"] .fa-tile-head .mon-glyph:is('));
 assert.ok(rule.includes('[data-sprite-name="Charizard-Mega-Y" i]'));
 assert.ok(rule.includes('[data-sprite-name="Mega Charizard Y" i]'));
 assert.ok(rule.includes('>img:is(.workspace-sprite,.lm-visible-motion)'));
 assert.ok(!rule.includes('width:')&&!rule.includes('height:'));
 assert.ok(html.includes('lamina-visible-sprites.css?v=fa-optical-1'));
});

test('nearby Free Agency GIFs warm one at a time and promote without reloading',async()=>{
 const {s,loads,states,register}=setup({maxLoading:3,maxActive:5,maxWarm:2});
 const a=register(1,'gif'),b=register(2,'gif'),c=register(3,'gif'),heavy=register(4,'webp');
 s.near(a,true);s.near(b,true);s.near(c,true);s.near(heavy,true);
 assert.equal(loads.length,1);assert.equal(states.get(a),'warming');
 loads[0].resolve();await flush();assert.equal(states.get(a),'warm');assert.equal(loads.length,2);
 s.visible(a,true);assert.equal(states.get(a),'playing');assert.equal(loads.filter(m=>m.n===a).length,1);
 loads[1].resolve();await flush();assert.equal(loads.length,3);loads[2].resolve();await flush();
 assert.equal(s.metrics().warm,2);assert.equal(s.metrics().webp,0);
 s.near(b,false);assert.equal(states.get(b),'still');
 s.setEnabled(false);assert.equal(s.metrics().warm,0);assert.equal(s.metrics().playing,0);
});
test('visible sprites evict speculative loads and a cancelled warm completion cannot flash',async()=>{
 const {s,loads,states,register}=setup({maxLoading:2,maxActive:2,maxWarm:1});
 const a=register(1,'gif'),b=register(2,'gif'),c=register(3,'gif');
 s.near(a,true);s.visible(b,true);s.visible(c,true);
 assert.equal(states.get(a),'still');assert.equal(s.metrics().warm,0);
 assert.equal(loads.at(-1).n,c);loads[0].resolve();await flush();assert.equal(states.get(a),'still');
 loads.filter(m=>m.n!==a).forEach(m=>m.resolve());await flush();assert.equal(s.metrics().playing,2);
});
test('near-only work is scoped to Free Agency and heavy WebPs remain visible-only',()=>{
 const js=read('public/js/services/lamina-visible-sprites.js');
 assert.ok(js.includes("source.kind==='gif'&&node.closest('.fa-grid')"));
 assert.ok(js.includes("rootMargin:mobile?'360px 0px':'650px 0px'"));
 assert.ok(js.includes("maxActive:mobile?12:32"));
 assert.ok(js.includes("maxLoading:mobile?3:4"));
});

test('design leaderboard still-image failure unregisters the overlay and ignores stale error events',()=>{
 const js=read('public/js/services/lamina-design-preview.js');
 assert.ok(js.includes("fallback=()=>{window.LaminaVisibleSprites?.unregister(wrap);"));
 assert.ok(js.includes("if(img.parentNode!==wrap)return;"));
});
