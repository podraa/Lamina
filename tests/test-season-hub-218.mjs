import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sandbox={window:{}};vm.runInNewContext(read('public/js/services/lamina-season-hub.js'),sandbox);
const {currentRound,visibleRosters}=sandbox.window.LaminaSeasonHub;
test('round selection uses only verified matches, not wall-clock guesses',()=>{
 const rounds=[{week:'1',matches:[{home:'A',away:'B'}]},{week:'2',matches:[{home:'B',away:'A'}]}];
 assert.equal(currentRound(rounds,[]).week,'1');
 assert.equal(currentRound(rounds,[{week:'1',home:'A',away:'B'}]).week,'2');
 assert.equal(currentRound(rounds,[{week:'1',home:'A',away:'B'},{week:'2',home:'B',away:'A'}]).allComplete,true);
});
test('active roster list excludes sit-outs and sorts without conference grouping',()=>{
 const rows=['participating','sitting_out','not_recorded'].map((participation,i)=>({franchiseName:['Z','B','A'][i],franchise:{participation,conference:'C'}}));
 assert.equal(JSON.stringify(visibleRosters(rows).map(t=>t.franchiseName)),'["A","Z"]');
 const js=read('public/js/pages/lamina-workspace.js'),s=js.slice(js.indexOf('function renderRosters'),js.indexOf('function renderTrades'));
 assert.doesNotMatch(s,/Conference A|Conference B|franchise\?\.conference/);assert.match(s,/kind:'roster'/);
});

test('overview shows only current-round fixtures, verified recent results and no redundant Free Agency card',()=>{
 const js=read('public/js/pages/lamina-workspace.js'),home=js.slice(js.indexOf('function renderHome'),js.indexOf('function smallLine',js.indexOf('function renderHome'))),fixtures=js.slice(js.indexOf('function renderSeason(root,data)'),js.indexOf('function renderLadder'));
 assert.doesNotMatch(home,/card\('Free Agency'|section\('Free Agency'/);
 assert.match(home,/currentRound\(rounds,verified\)/);
 assert.match(home,/for\(const m of week\.matches\)if\(m!==own\)/);
 assert.match(home,/recorded\.slice\(\)\.reverse\(\)\.slice\(0,5\)/);
 assert.match(home,/!ladder\.partialReplayIndex&&Array\.isArray\(ladder\.matchResults\)/);
 assert.match(home,/overview-grid/);
 assert.match(home,/appendDiscoveryMark\(root,'home'\)/);
 assert.doesNotMatch(fixtures,/Awaiting result|fixture-card-status/);
});
