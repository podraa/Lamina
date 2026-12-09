import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {validBroadcastEntry} from '../worker/lamina-broadcast-state.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/js/services/lamina-broadcast-desk.js'),css=read('public/css/pages/lamina-broadcast-motion.css'),hd=read('public/css/pages/lamina-hd-motion.css');
const window={};vm.runInNewContext(js,{window});const {resolveTransition,cleanBriefing,cleanStories,briefingStore}=window.LaminaBroadcastDesk;
test('weekly mix is deterministic, rotates without repeating adjacent effects, and honours overrides',()=>{
 const values=Array.from({length:4},(_,i)=>resolveTransition('auto',3,i));assert.equal(new Set(values).size,4);
 assert.notEqual(resolveTransition('auto',3,1),resolveTransition('auto',4,1));
 assert.equal(resolveTransition('auto','Week 3',1),resolveTransition('auto',3,1));
 assert.equal(resolveTransition('push',3,1),'push');assert.equal(resolveTransition('push',3,1,'cut'),'cut');
 assert.equal(resolveTransition('unknown',3,1),resolveTransition('auto',3,1));
});
test('saved fixture and per-slide effects round-trip, legacy defaults remain compatible with cloud validator',()=>{
 const memory=new Map(),scope=['u','l','s'],key=JSON.stringify(['fixture','3','A','B']),s=briefingStore({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},scope);
 const b=cleanBriefing(null);assert.equal(b.transition,'auto');assert.equal(b.stories[0].transition,'auto');
 b.transition='vertical';b.stories=cleanStories([{type:'custom',headline:'My story',transition:'zoom'}]);assert.equal(s.save(key,b),true);
 const result=s.get(key,[]);assert.equal(result.transition,'vertical');assert.equal(result.stories[0].transition,'zoom');
 const fullKey='lamina:broadcast-prep:'+JSON.stringify(scope)+':fixture:'+key,value=JSON.parse(memory.get(fullKey));assert.ok(validBroadcastEntry(fullKey,value,scope));
 assert.equal(validBroadcastEntry(fullKey,{...value,transition:'bad'},scope),false);
 assert.equal(validBroadcastEntry(fullKey,{...value,stories:[{...value.stories[0],transition:'bad'}]},scope),false);
});
test('presentation changes are scoped and pending media hides the still pose',()=>{
 assert.match(js,/bd-spot-atomic/);assert.match(hd,/data-hd-motion="loading"\]>img:not\(\.lm-hd-webp\)\{visibility:hidden\}/);
 assert.match(css,/\.bd-presenting>\.bd-sync-actions\{display:none!important\}/);
 assert.match(js,/if\(entry\.team\.colour\)graphic\.style\.setProperty\('--bs-left',entry\.team\.colour\)/);
 assert.match(css,/\.bd-presenting \.bs-roster-spread/);assert.match(css,/\.bs-motion-stage\.bs-movement/);
 assert.match(js,/chapter==='opening'\?'shutter':resolveTransition/);
 assert.match(js,/transition==='cut'\|\|!previous/);
});
