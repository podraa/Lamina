import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),window={};vm.runInNewContext(source,{window});
const {profileHistory}=window.LaminaStatsUI;
test('profile history is franchise and form specific and ordered newest first',()=>{
 const a={species:'Mew',formId:'mew',franchiseName:'A',kills:1},b={...a,franchiseName:'B',kills:8};
 const old={id:'one',week:'2',pokemon:[a,b]},recent={id:'two',week:'10',pokemon:[a,b]},same={id:'three',week:'10',uploadtime:40,pokemon:[a]};
 const x=profileHistory([old,recent,same],{formId:'mew',teams:['A']});
 assert.deepEqual(Array.from(x,r=>r.game.id),['three','two','one']);assert.ok(x.every(r=>r.record.kills===1));
 assert.equal(profileHistory([old],{formId:'mew',teams:['B']})[0].record.kills,8);
 assert.equal(profileHistory([old],{formId:'mew',teams:['A','B']}).length,0);
 assert.equal(profileHistory([old],{formId:'mew-mega',teams:['A']}).length,0);
});
test('profile overview exposes recent battles, health coverage and shared prep profile',()=>{
 assert.match(source,/battleHistory\(b,5\)/);assert.match(source,/Healing caused/);assert.match(source,/HP restored/);
 const prep=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');
 assert.match(prep,/Full performance profile/);assert.match(prep,/ui\.openProfile/);
 assert.doesNotMatch(source,/Fortune’s favourite/);
});
