import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const window={};const context=vm.createContext({window});
vm.runInContext(read('public/js/services/lamina-stats-ui.js'),context);
vm.runInContext(read('public/js/services/lamina-scouting.js'),context);
const {profileScouting}=window.LaminaStatsUI,{summarize}=window.SBL.laminaScouting;
const lineup=(franchiseId,name)=>({franchiseId,franchiseName:franchiseId==='b'?'B':'A',previewComplete:true,records:[{formId:'mew',brought:true,entered:true,moves:[{name,uses:1}],items:[],abilities:null}]});
test('profile evidence uses same scoped records as preparation without mixing opposing copies',()=>{
 const g={id:'one',week:'1',teams:['A','B'],scoutingLineups:[lineup('a','Psychic'),lineup('b','Protect')]};
 const {franchiseId,performance}=profileScouting([g],{teams:['A'],formId:'mew'});
 const x=summarize(performance,franchiseId,'mew');
 assert.equal(x.moves[0].name,'Psychic');assert.equal(x.abilityCovered,0);assert.equal(x.entered,1);
 assert.equal(profileScouting([g],{teams:['A','B'],formId:'mew'}),null);
 assert.equal(profileScouting([{...g,scoutingLineups:null}],{teams:['A'],formId:'mew'}),null);
 assert.equal(profileScouting([g,{...g,id:'two',scoutingLineups:[lineup('c','Psychic'),lineup('b','Protect')]}],{teams:['A'],formId:'mew'}),null);
});
test('profiles retain explicit contribution lanes and use the shared evidence renderer',()=>{
 const s=read('public/js/services/lamina-stats-ui.js');
 assert.match(s,/analytics-contribution-lanes/);assert.match(s,/Healing to teammates/);
 assert.match(s,/S\.render\(b,S\.summarize/);assert.match(s,/Catalogue base stats, not observed battle stats/);
});
