import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const window={};vm.runInNewContext(readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),{window});
const {rosterUtilisation}=window.LaminaStatsUI;
const roster={franchiseName:'A',franchise:{franchiseId:'a'},pokemon:[{name:'Mew'},{name:'Scizor'},{name:'Garchomp'}]};
const line=(franchiseId,franchiseName,records,previewComplete)=>({franchiseId,franchiseName,records,previewComplete});
const r=(formId,brought,entered)=>({formId,brought,entered});
test('utilisation counts exact franchise and form, not opponent copies or unrelated ownership',()=>{
 const games=[
  {id:'1',teams:['A','B'],scoutingLineups:[line('a','A',[r('mew',true,true),r('scizor',true,false)],true),line('b','B',[r('garchomp',true,true)],true)]},
  {id:'2',teams:['A','B'],scoutingLineups:[line('a','A',[r('mew',null,true),r('scizor',true,false)],false)]},
  {id:'3',teams:['A','B'],scoutingLineups:[line('wrong','A',[r('garchomp',true,true)],true)]}
 ];
 const u=rosterUtilisation(games,roster);
 assert.equal(u.teamBattles,3);assert.equal(u.included,2);assert.equal(u.complete,1);
 assert.equal(u.rows[0].record.brought,1);assert.equal(u.rows[0].record.entered,2);
 assert.equal(u.rows[1].record.brought,2);assert.equal(u.rows[1].record.noEntry,1);
 assert.equal(u.rows[2].record,null);
});
test('duplicate current form is not attributed twice',()=>{
 const u=rosterUtilisation([{id:'1',teams:['A','B'],scoutingLineups:[line('a','A',[r('mew',true,true)],true)]}],{...roster,pokemon:[{name:'Mew'},{name:'Mew'}]});
 assert.ok(u.rows.every(x=>x.ambiguous&&x.record===null));
});
