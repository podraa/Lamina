import test from 'node:test';
import assert from 'node:assert/strict';
import {W,H,DIRECTIONS} from '../public/private-preview/victors-sorrow-engine.js';
import {createFractalRun,createFusionRun,convergenceTransition as act,convergenceTile as tile,convergenceFindPath as find,convergenceSurvey,convergenceGateInfo,fractalPlan,fusionPlan,convergenceExitOpen,CONVERGENCE_ENDING} from '../public/private-preview/victors-sorrow-convergence.js';
const select=(s,i)=>act(s,{type:'select',index:i});
const move=(s,dx,dy)=>act(s,{type:'move',dx,dy});
const use=(s,dx,dy)=>act(s,{type:'use',dx,dy});
function route(s,tx,ty){
 const view=convergenceSurvey(s.stage,s.route,s,s.phase),direct=['.','g','Y','E'].includes(tile(view,tx,ty)),q=[{x:s.x,y:s.y,p:[]}],seen=new Set();
 for(const {x,y,p} of q){const k=x+','+y;if(seen.has(k))continue;seen.add(k);
  if(direct&&x===tx&&y===ty)return p;
  if(!direct&&Math.abs(tx-x)+Math.abs(ty-y)===1&&find({...view,x,y},tx,ty)?.path.length===0)return [...p,{type:'face',dx:tx-x,dy:ty-y}];
  for(const [dx,dy] of DIRECTIONS){const t=tile(view,x+dx,y+dy);if(['.','g','Y','E'].includes(t))q.push({x:x+dx,y:y+dy,p:[...p,{type:'move',dx,dy}]});else if(t==='f'&&s.party.includes(5))q.push({x:x+2*dx,y:y+2*dy,p:[...p,{type:'fly',dx,dy}]});}
 }
 throw Error('No route to '+tx+','+ty+' from '+s.x+','+s.y+' stage '+s.stage+' phase '+s.phase+' '+s.route+' '+JSON.stringify(s.angles));
}
function travel(s,x,y){for(const a of route(s,x,y)){if(a.type==='fly'){s=select(s,5);s=use(s,a.dx,a.dy);}else s=act(s,a);assert.equal(s.failed,false,s.message);}return s;}
function useAt(s,x,y,skill){s=travel(s,x,y);if(skill!==undefined)s=select(s,skill);return use(s,...s.facing);}
const illuminate=s=>useAt(s,1,8,2);
const findTile=(s,t)=>{for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(tile(s,x,y)===t)return [x,y];throw Error('No '+t);};
function swap(s,out,incoming){return act(s,{type:'swap',out,in:incoming});}
function fractalRun(routeName){
 let s=createFractalRun(routeName,routeName==='corruption'?[0,1,2,3,4,5]:[1,2,5]);s=illuminate(s);assert.equal(s.lit,true);if(routeName==='ideals')s=swap(s,2,4);
 let count=0;
 for(let fold=0;fold<2;fold++){
  assert.equal(s.phase,fold);const plan=fractalPlan(s);assert.ok(plan&&plan.length>=4,JSON.stringify(plan));
  for(const a of plan){s=useAt(s,...a.at,a.skill);assert.equal(s.failed,false,s.message);count++;}
  if(fold===0)assert.equal(s.echoes,2);
 }
 assert.equal(s.echoes,3);assert.ok(convergenceExitOpen(s));s=travel(s,5,6);assert.equal(s.finished,true);return {s,count};
}
function fusionRun(routeName){
 let s=createFusionRun(routeName,routeName==='corruption'?[0,1,2,3,4,5]:routeName==='ideals'?[2,3,4]:[1,2,3]);s=illuminate(s);assert.equal(s.lit,true);let count=0;
 for(let core=0;core<3;core++){
  s=useAt(s,...findTile(s,'k'));assert.equal(s.carrying,true,s.message);
  let plan=fusionPlan(s);assert.ok(plan&&plan.length>=4,JSON.stringify(plan));
  for(const a of plan){s=useAt(s,...a.at,a.skill);assert.equal(s.failed,false,s.message);count++;}
  assert.equal(s.echoes,core+1,s.message);assert.equal(s.used,0);assert.equal(s.carrying,false);
 }
 s=travel(s,5,6);assert.equal(s.finished,true);return {s,count};
}
for(const r of ['truth','ideals','corruption']){
 test('Fractal Matters '+r+': both folds are playable with actual movements and field actions',()=>{const {s,count}=fractalRun(r);assert.equal(s.memories,7);assert.ok(count>=9);});
 test('Trial by Fusion and Flames '+r+': all three deliveries converge',()=>{const {s,count}=fusionRun(r);assert.equal(s.memories,7);assert.ok(count>=12);assert.ok(CONVERGENCE_ENDING.includes('six companions'));});
}
test('Truth surveys are read only; wrong light action resets',()=>{for(const create of [createFractalRun,createFusionRun]){let s=create('truth',[1,2,create===createFractalRun?5:3]);const before=structuredClone(s);const v=convergenceSurvey(s.stage,'truth',s,0);assert.equal(v.lit,true);assert.equal(v.seen,511);assert.deepEqual(s,before);s=useAt(s,1,8,1);assert.equal(s.failed,true);assert.equal(s.echoes,0);}});
test('A used thermal duct cannot be traversed again by walking and preserves heat without commitment',()=>{let s=illuminate(createFusionRun('corruption',[0,1,2,3,4,5]));s=useAt(s,...findTile(s,'k'));const first=fusionPlan(s)[0];s=useAt(s,...first.at,first.skill);const heat=s.heat;assert.equal(tile(s,...first.at),'z');s=travel(s,...first.at);s=move(s,...s.facing);assert.equal(s.heat,heat);assert.equal(s.carrying,true);assert.equal(tile(s,...first.at),'z');});
test('Ideals can use Cut as a neutral-duct substitute and reverse exactly one delivery duct',()=>{
 let s=illuminate(createFusionRun('ideals',[2,3,4]));s=useAt(s,...findTile(s,'k'));const plan=fusionPlan(s);assert.ok(plan.some(a=>a.reverse));
 for(const a of plan){const before=s.heat;s=useAt(s,...a.at,a.skill);if(a.reverse){assert.ok(s.tempered);assert.equal(s.heat,before-convergenceGateInfo(s,...a.at).delta);}}
 assert.equal(s.echoes,1);assert.equal(s.tempered,false);assert.equal(s.swapsLeft,2);
});
test('Corruption links duct sealing across the shared furnace; no route has a separate finale',()=>{
 let s=illuminate(createFusionRun('corruption',[0,1,2,3,4,5]));s=useAt(s,...findTile(s,'k'));
 const plan=fusionPlan(s);let paired=false;
 for(const a of plan){const g=convergenceGateInfo(s,...a.at);s=useAt(s,...a.at,a.skill);if(g?.pair!==null&&g?.pair!==undefined){assert.ok(s.used&(1<<g.pair));paired=true;}}
 assert.equal(paired,true);assert.equal(s.echoes,1);
});
test('Truth: wrong heat skill resets the whole trial',()=>{
 let s=illuminate(createFusionRun('truth',[1,2,3]));s=useAt(s,...findTile(s,'k'));const a=fusionPlan(s)[0];const wrong=s.party.find(i=>i!==a.skill);s=useAt(s,...a.at,wrong);assert.equal(s.failed,true);assert.equal(s.echoes,0);assert.equal(s.carrying,false);
});

test('Ideals and Corruption may rewind only the current fold or core; completed memories and exchanges survive',()=>{
 for(const r of ['ideals','corruption']){
  let s=illuminate(createFractalRun(r,r==='ideals'?[1,2,5]:[0,1,2,3,4,5]));
  if(r==='ideals')s=swap(s,2,4);
  for(const a of fractalPlan(s))s=useAt(s,...a.at,a.skill);
  assert.equal(s.phase,1);assert.equal(s.echoes,2);
  const budget=s.swapsLeft;s=act(s,{type:'restart-room'});assert.equal(s.phase,1);assert.equal(s.echoes,2);assert.equal(s.memories,3);assert.equal(s.swapsLeft,budget);
  for(const a of fractalPlan(s))s=useAt(s,...a.at,a.skill);assert.equal(s.echoes,3);
  s=illuminate(createFusionRun(r,r==='ideals'?[2,3,4]:[0,1,2,3,4,5]));
  s=useAt(s,...findTile(s,'k'));for(const a of fusionPlan(s))s=useAt(s,...a.at,a.skill);assert.equal(s.echoes,1);
  s=useAt(s,...findTile(s,'k'));const step=fusionPlan(s)[0];s=useAt(s,...step.at,step.skill);assert.ok(s.used);
  const remaining=s.swapsLeft;s=act(s,{type:'restart-room'});assert.equal(s.echoes,1);assert.equal(s.memories,1);assert.equal(s.used,0);assert.equal(s.carrying,false);assert.equal(s.swapsLeft,remaining);
  assert.ok(findTile(s,'k'));
 }
});
