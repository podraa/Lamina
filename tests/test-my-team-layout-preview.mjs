import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
const start=js.indexOf('function myTeamPreviewData('),end=js.indexOf('function renderTeamPage(',start);
const project=vm.runInNewContext(js.slice(start,end)+'\nmyTeamPreviewData');
const data={season:{id:'s',myParticipationStatus:'sitting_out'},activeFranchise:{franchiseId:'real'},roster:[{name:'private'}],preferences:{canEditSignature:true},mvp:{private:true},achievements:{awards:[{private:true}],definitions:[{id:'G04'}]},performance:{pokemon:[]},previewRosters:{teams:[{franchise:{franchiseId:'team',participation:'participating'},franchiseName:'Team',pokemon:[{name:'Pikachu',points:5}],knownPoints:5},{franchise:{franchiseId:'inactive',participation:'not_recorded'},franchiseName:'Inactive'}]}};
test('spectator clears real franchise and private account data',()=>{
 const r=project(data,'spectator');assert.equal(r.activeFranchise,null);assert.equal(r.roster.length,0);assert.equal(r.mvp,null);assert.equal(r.achievements.awards.length,0);assert.equal(r.preferences,null);
 assert.equal(data.activeFranchise.franchiseId,'real');assert.equal(data.roster[0].name,'private');assert.equal(data.achievements.awards.length,1);
});
test('coach preview uses published participating roster only',()=>{
 const r=project(data,'coach','team');assert.equal(r.activeFranchise.franchiseId,'team');assert.equal(r.roster[0].name,'Pikachu');assert.equal(r.season.myParticipationStatus,'participating');assert.equal(r.mvp,null);assert.equal(r.achievements.awards.length,0);assert.equal(r.layoutPreview,true);
 assert.equal(project(data,'coach','inactive'),null);assert.equal(project(data,'coach','missing'),null);assert.equal(project(data,'actual'),data);
});
test('preview controls require super admin and signature actions are disabled',()=>{
 assert.match(js,/allowed=actualSiteAdmin\(\)/);assert.match(js,/if\(!actualSiteAdmin\(\)\)return;state.layoutPreview/);assert.match(js,/if\(data.layoutPreview\)\{[\s\S]*?change.disabled=clear.disabled=true/);
});
test('achievement tab is visible after publication or in actual admin mode, independent of participation',()=>{assert.match(js,/const achievementsVisible=shown\.achievements\?\.published===true\|\|canSiteAdmin\(\)/);assert.match(js,/achievementsVisible\?\[\['achievements','Achievements'\]\]/);});
