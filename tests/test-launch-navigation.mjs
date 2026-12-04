import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sandbox={window:{},structuredClone};vm.runInNewContext(read('public/js/services/lamina-navigation-cache.js'),sandbox);
const {createViews,viewEligible}=sandbox.window.LaminaNavigationCache;
test('rendered views retain identity and scroll but expire and invalidate by scope',()=>{
 let now=0;const cache=createViews({now:()=>now,ttl:30});const owner={},node={controls:['selected']};
 cache.sync('account|league',owner);cache.put('stats',node);cache.scroll('stats',80);
 assert.equal(cache.get('stats').node,node);assert.equal(cache.get('stats').scroll,80);
 cache.sync('account|other',owner);assert.equal(cache.get('stats'),null);
 cache.put('stats',node);cache.sync('account|other',{});assert.equal(cache.get('stats'),null);
 cache.put('stats',node);now=31;assert.equal(cache.get('stats'),null);
 for(const v of ['admin','my-team','prep','site-admin','season'])assert.equal(viewEligible(v),false);
});
test('single fixture round, verified results and manual week navigation',()=>{
 const js=read('public/js/pages/lamina-workspace.js'),s=js.slice(js.indexOf('function renderSeason(root,data)'),js.indexOf('function renderLadder'));
 assert.match(s,/firstPending/);assert.match(s,/createWeekSwitcher/);assert.match(s,/switcher\.show\(i\)/);assert.match(s,/Current week/);assert.doesNotMatch(s,/fixture-week'\);details/);
});
