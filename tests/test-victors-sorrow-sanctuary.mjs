import test from 'node:test';
import assert from 'node:assert/strict';
import {createSanctuaryRun,sanctuaryTile,sanctuaryTransition,sanctuaryFindPath,sanctuaryPlan,sanctuaryStationInfo,sanctuaryExitOpen,sanctuaryReserves,sanctuaryChart,sanctuarySurvey} from '../public/private-preview/victors-sorrow-sanctuary.js';
const gates=[[2,5],[6,5],[10,5],[4,2],[4,8],[8,2],[8,8]];
const act=(s,type,dx,dy)=>sanctuaryTransition(s,{type,dx,dy});
const select=(s,index)=>sanctuaryTransition(s,{type:'select',index});
function follow(s,p){for(const [dx,dy] of p.path){s=act(s,'move',dx,dy);assert.equal(s.failed,false);}if(p.face)s=act(s,'face',...p.face);return s;}
function travel(s,x,y){
 if(s.party.includes(3))s=select(s,3);
 for(let n=0;n<7;n++){const p=sanctuaryFindPath(s,x,y);if(p)return follow(s,p);
  let discovered=false;for(const [gx,gy] of gates){const t=sanctuaryTile(s,gx,gy);if(t!=='g'&&t!=='~')continue;const path=sanctuaryFindPath(s,gx,gy);if(!path)continue;const old=s.seen,q=follow(s,path);s=q;if(s.seen!==old){discovered=true;break;}}
  if(!discovered)break;
 }
 assert.fail('No route to '+x+','+y+' in '+s.route+' tide '+s.tide+' at '+s.x+','+s.y+' seen '+s.seen+' anchors '+s.anchorsMask);
}
function use(s,x,y,skill){s=travel(s,x,y);if(skill!==undefined)s=select(s,skill);return act(s,'use',...s.facing);}
function illuminate(s){assert.equal(sanctuaryTile(s,10,3),'?');s=use(s,2,8,2);assert.equal(s.lit,true);assert.ok(sanctuaryChart(s).length>5);assert.equal(sanctuaryTile(s,10,3),s.route==='truth'?'V':'?');return s;}
function playPlan(s,firstAnchor=0,replace=true){
 const plan=sanctuaryPlan(s,{firstAnchor});assert.ok(plan&&plan.length>=9);
 for(const a of plan){
  if(a.type==='turn')s=use(s,...a.at,s.route==='ideals'?undefined:1);
  else if(a.type==='claim')s=use(s,...a.at);
  else{const st=sanctuaryStationInfo({...s,seen:63},...a.at);assert.ok(st);s=use(s,...a.at,st.skill);assert.equal(s.anchorPending,a.flag);const before=s.party.slice(),budget=s.swapsLeft,incoming=replace?sanctuaryReserves(s)[0]:null;s=sanctuaryTransition(s,{type:'anchor-confirm',incoming});
   assert.ok(s.anchorsMask&a.flag);assert.ok(!s.party.includes(st.skill));assert.equal(s.swapsLeft,budget-(replace?1:0));assert.equal(s.party.length,before.length-(replace?0:1));assert.ok(!sanctuaryReserves(s).includes(st.skill));
  }
  assert.equal(s.failed,false,s.message);
 }
 assert.equal(s.memories,7);assert.equal(s.echoes,3);assert.equal(sanctuaryExitOpen(s),true);s=travel(s,11,9);assert.equal(s.finished,true);return s;
}
test('Truth: full illuminated layout, visible tide chart, strict wrong field inputs and wrong tide commitments',()=>{
 let s=createSanctuaryRun('truth',[1,2,3]);s=use(s,2,8,1);assert.equal(s.failed,true);assert.match(s.message,/Flash/);
 s=illuminate(createSanctuaryRun('truth',[1,2,3]));assert.equal(sanctuaryTile(s,4,8),'T');s=use(s,2,7,1);assert.equal(s.failed,false);assert.equal(sanctuaryTile(s,2,5),'g');s=travel(s,2,5);assert.ok(s.seen&1);assert.equal(sanctuaryTile(s,2,3),'V');s=use(s,2,7,1);
 // The first wheel may be turned from either connected room to lower Amber,
 // so find a later clearly nonoptimal action with all state inspected.
 if(!s.failed){s=use(s,1,2);assert.equal(s.failed,false);s=use(s,2,3,1);assert.equal(s.failed,true);}
});
test('Truth: complete the full exact hydraulic circuit (11 committed changes)',()=>{
 const initial=illuminate(createSanctuaryRun('truth',[1,2,3]));assert.equal(sanctuaryPlan(initial).length,11);playPlan(initial);
});
test('Ideals: two genuinely different routes; two held stations, active reserve replacements and rejoining',()=>{
 for(const first of [1,2]){let s=illuminate(createSanctuaryRun('ideals',[1,2,3]));assert.equal(sanctuaryPlan(s,{firstAnchor:first}).length,9);s=playPlan(s,first);assert.equal(s.anchorsMask,first|4);assert.equal(s.anchored.length,2);assert.deepEqual(s.anchored.map(a=>a.index).sort(),[1,2]);assert.equal(s.party.length,3);assert.equal(s.swapsLeft,0);}
});
test('Ideals: anchor without a replacement, optional regular exchange, no stationary member selectable; room rewind does not refund',()=>{
 let s=illuminate(createSanctuaryRun('ideals',[1,2,3]));s=use(s,1,7,1);s=sanctuaryTransition(s,{type:'anchor-confirm',incoming:null});assert.equal(s.party.length,2);assert.equal(s.swapsLeft,2);s=select(s,1);assert.notEqual(s.active,1);s=sanctuaryTransition(s,{type:'swap',out:2,in:4});assert.equal(s.swapsLeft,1);s=sanctuaryTransition(s,{type:'restart-room'});assert.deepEqual(s.party,[1,2,3]);assert.equal(s.anchored.length,0);assert.equal(s.swapsLeft,1);s=illuminate(s);s=playPlan(s,2,false);assert.equal(s.party.length,1);assert.equal(s.active,3);
});
test('Corruption: paired tide changes, no forced reset and a ten-action circuit',()=>{
 let s=illuminate(createSanctuaryRun('corruption',[0,1,2,3,4,5]));const old=s.tide;s=use(s,2,7,1);assert.equal(s.tide,old^5);assert.equal(s.failed,false);s=sanctuaryTransition(s,{type:'restart-room'});s=illuminate(s);assert.equal(sanctuaryPlan(s).length,10);playPlan(s);
});

test('Truth pre-entry survey exposes all mechanisms but does not advance the live run or open gates',()=>{
 const s=createSanctuaryRun('truth',[1,2,3]),before=structuredClone(s),view=sanctuarySurvey('truth',s);
 assert.equal(sanctuaryTile(view,10,3),'V');assert.equal(sanctuaryTile(view,4,8),'T');
 assert.equal(sanctuaryExitOpen(view),false);assert.equal(view.echoes,0);assert.deepEqual(s,before);
 assert.equal(sanctuaryTile(s,10,3),'?');assert.ok(sanctuaryChart(view).length>5);
});
