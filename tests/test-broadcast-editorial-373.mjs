import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const js=read('../public/js/services/lamina-broadcast-desk.js'), css=read('../public/css/pages/lamina-broadcast-motion.css'), html=read('../public/lamina-workspace.html');
const window={};vm.runInNewContext(js,{window});const {editorialStarters}=window.LaminaBroadcastDesk;
const teams=[{name:'A',roster:[{id:'a',name:'Mew',kills:4},{id:'bad',name:'Ditto',kills:99,performancePartial:true}]},{name:'B',roster:[{id:'b',name:'Pikachu',kills:3},{id:'late',name:'Raichu',kills:100,rosterTimingUnverified:true}]}];
test('editorial starter sequence uses recorded reliable player totals and preserves saved formats',()=>{
 const saved=[{type:'regulars',headline:'My original headline'}],out=editorialStarters(teams,saved);
 assert.equal(Array.from(out,x=>x.type).join(','),'versus,feature,question');
 assert.equal(Array.from(out[0].players,x=>x.id).join(','),'a,b');
 assert.equal(out[1].players[0].id,'a');assert.equal(out[1].metric,'kills');
 assert.equal(out[2].metric,'none');assert.equal(out[2].players.length,0);
 assert.equal(saved[0].headline,'My original headline');assert.equal(saved.length,1);
 assert.equal(editorialStarters(teams,[...saved,...out]).length,0);
});
test('missing evidence never creates fabricated players or totals',()=>{
 const noEvidence=[{name:'A',roster:[{id:'x',name:'X',kills:null}]},{name:'B',roster:[]}];
 const out=editorialStarters(noEvidence);
 assert.equal(out[0].headline,'The head-to-head');assert.equal(out[0].players.length,0);
 assert.equal(out[1].players.length,0);
 assert.equal(editorialStarters(noEvidence.slice(0,1)).some(x=>x.type==='versus'),false);
});
test('new editorial design is scoped to story slides, excludes halos and respects motion preference',()=>{
 const renderer=js.slice(js.indexOf(' function renderStoryGraphic'),js.indexOf(' function renderStoryEditor'));
 assert.match(renderer,/bs-editorial-folio/);assert.doesNotMatch(renderer,/halo\(/);
 assert.match(renderer,/spotlightButton\(/);assert.doesNotMatch(renderer,/LaminaHdMotion/);
 assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(css,/\.bd-presenting:not\(\.bd-motion-off\).*bs-editorial-sweep/);
 assert.doesNotMatch(html,/lamina-broadcast-desk\.js\?v=CP4\.\d+(?:[a-z])?["']/);
 assert.doesNotMatch(html,/lamina-broadcast-motion\.css\?v=CP4\.\d+(?:[a-z])?["']/);
});

test('match-specific prompts use actual opponents, revealed moves and recurring selections',()=>{
 const a={name:'A',recordedGames:2,completeLineups:2,roster:[{id:'a',name:'Mew',kills:4,observedBrings:2,reviewedGames:2,bringExact:true}]};
 const b={name:'B',recordedGames:2,completeLineups:2,roster:[{id:'b',name:'Pikachu',kills:3,observedMoves:[{name:'Volt Switch',games:2,uses:5}]}]};
 const first=editorialStarters([a,b]);
 assert.equal(first[0].headline,'Mew vs Pikachu');
 assert.match(first[2].body,/Volt Switch has been observed in 2 recorded games/);
 assert.equal(first[2].players[0].id,'b');
 const withoutMoves=editorialStarters([a,{...b,roster:[{id:'b',name:'Pikachu',kills:3}]}]);
 assert.match(withoutMoves[2].body,/Mew appeared in all 2 recorded games/);
 const uncertain=editorialStarters([a,{...b,roster:[{...b.roster[0],rosterTimingUnverified:true}]}]);
 assert.doesNotMatch(uncertain[2].body,/Volt Switch/);
});
