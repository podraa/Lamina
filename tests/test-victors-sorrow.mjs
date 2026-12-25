import test from 'node:test';
import assert from 'node:assert/strict';
import {W,DIRECTIONS,createRun,transition,tile,findPath,mirrorDistance,mirrorLinks,beamState,vaultSolution,exitOpen,championParties,normalParty,validParty,archiveSurvey} from '../public/private-preview/victors-sorrow-engine.js';
const mirrors=[[4,5],[4,2],[8,2],[8,7],[10,7],[10,9]];
const act=(s,type,dx,dy)=>transition(s,{type,dx,dy});
const select=(s,index)=>transition(s,{type:'select',index});
function travel(s,x,y){const p=findPath(s,x,y);assert.ok(p,'Unreachable '+x+','+y+' from '+s.x+','+s.y+' ('+s.route+')');for(const [dx,dy] of p.path)s=act(s,'move',dx,dy);if(p.face)s=act(s,'face',...p.face);return s;}
function use(s,x,y,skill){if(skill!==undefined)s=select(s,skill);s=travel(s,x,y);return act(s,'use',...s.facing);}
const swap=(s,out,incoming)=>transition(s,{type:'swap',out,in:incoming});
function rotate(s,i){return use(s,...mirrors[i]);}
function correctMirror(s){const d=mirrorDistance(s);return Array.from({length:s.mirrorPhase===0?3:6},(_,i)=>i).find(i=>{const next= [i,...mirrorLinks(s,i)].reduce((m,n)=>m^(1<<n),s.mirrors);return mirrorDistance(s,next)===d-1;});}
function lightChamber(s){
 assert.equal(tile(s,4,5),'?');assert.equal(tile(s,2,9),'?');s=use(s,2,5,2);assert.equal(tile(s,4,5),'M');assert.equal(tile(s,2,9),'?');
 let rotations=0;while(s.mirrorPhase<2){const i=correctMirror(s);assert.notEqual(i,undefined);const before=s.mirrorPhase;s=rotate(s,i);assert.equal(s.failed,false);rotations++;assert.ok(rotations<20);if(before===0&&s.mirrorPhase===1){assert.equal(tile(s,8,7),'M');assert.equal(tile(s,2,9),'O');assert.equal(tile(s,10,9),'M');}}
 assert.equal(s.echoes,2);assert.ok(rotations>=5);assert.equal(tile(s,11,9),'D');return travel(s,11,9);
}
function pushSolution(s){s=select(s,1);const steps=vaultSolution(s);assert.ok(steps&&steps.length>=9,'Meaningful weight puzzle');for(const {box:[x,y],dir} of steps){const [dx,dy]=DIRECTIONS[dir];s=travel(s,x-dx,y-dy);assert.deepEqual([s.x,s.y],[x-dx,y-dy]);s=act(s,'face',dx,dy);s=act(s,'use',dx,dy);assert.equal(s.failed,false,s.message);}assert.equal(s.echoes,3);assert.equal(exitOpen(s),true);return s;}
test('Progressive discovery: no hidden geometry is displayed or accessible before light, the first receiver changes the map',()=>{
 let s=createRun('truth',[1,2,4]);assert.equal(findPath(s,8,7),null);assert.equal(tile(s,8,7),'?');s=use(s,2,5,2);assert.equal(beamState(s).hit,false);assert.equal(tile(s,8,7),'O');assert.equal(tile(s,10,9),'?');assert.equal(tile(s,11,9),'?');while(s.mirrorPhase===0)s=rotate(s,correctMirror(s));assert.equal(s.echoes,1);assert.equal(tile(s,8,7),'M');assert.equal(tile(s,10,9),'M');assert.equal(tile(s,2,9),'O');assert.equal(tile(s,11,9),'#');while(s.mirrorPhase===1)s=rotate(s,correctMirror(s));assert.equal(tile(s,11,9),'D');
});
test('Truth: wrong field move, nonoptimal mirror and invalid weight push reset; inspection does not',()=>{
 let s=createRun('truth',[1,2,4]);s=travel(s,2,5);assert.equal(s.failed,false);s=act(s,'move',...s.facing);assert.equal(s.failed,false);s=act(s,'use',...s.facing);assert.equal(s.failed,true);assert.match(s.message,/requires Flash/);
 s=use(createRun('truth',[1,2,4]),2,5,2);s=rotate(s,correctMirror(s));const wrong=[0,1,2].find(i=>mirrorDistance(s,s.mirrors^(1<<i))>=mirrorDistance(s));assert.notEqual(wrong,undefined);s=rotate(s,wrong);assert.equal(s.failed,true);assert.equal(s.lit,false);
 s=lightChamber(createRun('truth',[1,2,4]));s=use(s,3,7,4);s=select(s,1);s=travel(s,3,4);s=act(s,'use',0,1);assert.equal(s.failed,true);assert.equal(s.chamber,0);assert.equal(s.echoes,0);
});
test('Truth: full two-room playthrough with locked party; visible weights, shutter still locks passage',()=>{
 let s=lightChamber(createRun('truth',[1,2,4]));assert.equal(s.chamber,1);assert.equal(tile(s,9,6),'?');s=use(s,3,7,4);assert.equal(s.branch,'woven');assert.equal(tile(s,9,6),'b');assert.equal(tile(s,6,3),'G');assert.equal(tile(s,11,9),'#');assert.equal(findPath(s,9,6),null);s=pushSolution(s);assert.equal(s.seenRight,true);assert.equal(tile(s,6,3),'g');assert.equal(tile(s,11,9),'E');s=travel(s,11,9);assert.equal(s.finished,true);
});
test('Ideals: distinct woven and stone routes, arbitrary mid-room exchange and no third exchange',()=>{
 let s=lightChamber(createRun('ideals',[1,2,4]));s=use(s,3,7,4);assert.equal(s.branch,'woven');s=pushSolution(s);s=travel(s,11,7);s=swap(s,2,5);assert.equal(s.active,5);assert.equal(s.swapsLeft,1);s=act(s,'use',0,1);assert.equal(s.finished,true);
 let q=lightChamber(createRun('ideals',[1,2,4]));q=swap(q,4,0);assert.equal(q.swapsLeft,1);q=use(q,5,8,0);assert.equal(q.branch,'stone');assert.equal(tile(q,6,4),'G');q=pushSolution(q);q=travel(q,11,7);q=swap(q,2,3);assert.equal(q.swapsLeft,0);const before=q.party;q=swap(q,1,2);assert.deepEqual(q.party,before);q=travel(q,11,9);assert.equal(q.finished,true);
});
test('Ideals: experimentation and room reset preserve exchange consumptions',()=>{
 let s=createRun('ideals',[1,2,4]);s=use(s,2,5,2);s=rotate(s,0);s=rotate(s,0);assert.equal(s.failed,false);s=swap(s,4,0);s=transition(s,{type:'restart-room'});assert.equal(s.swapsLeft,1);assert.equal(s.active,0);assert.equal(s.lit,false);assert.equal(tile(s,4,5),'?');
 s=lightChamber(s);s=use(s,5,8,0);s=swap(s,0,3);s=select(s,1);const initial=s.boxes.slice();const a=vaultSolution(s)[0], [x,y]=a.box,[dx,dy]=DIRECTIONS[a.dir];s=travel(s,x-dx,y-dy);s=act(s,'use',dx,dy);assert.notDeepEqual(s.boxes,initial);s=transition(s,{type:'restart-room'});assert.equal(s.branch,'stone');assert.deepEqual(s.boxes,initial);assert.equal(s.swapsLeft,0);assert.equal(s.echoes,2);
});
test('Corruption: linked mirror rotations, hidden second seal, opposite shutters and a three-weight vault',()=>{
 let s=createRun('corruption',[0,1,2,3,4,5]);s=use(s,2,5,2);const old=s.mirrors;s=rotate(s,0);assert.equal(s.mirrors,old^1^4);assert.equal(s.failed,false);s=transition(s,{type:'restart-room'});s=lightChamber(s);assert.equal(tile(s,3,7),'.');s=use(s,5,8,0);assert.equal(tile(s,3,7),'v');s=use(s,3,7,4);assert.equal(s.branch,'corrupted');assert.equal(s.boxes.length,3);assert.equal(tile(s,6,3),'G');assert.equal(tile(s,6,6),'g');s=pushSolution(s);assert.equal(tile(s,6,3),'g');assert.equal(tile(s,6,6),'G');s=select(s,3);s=travel(s,11,9);assert.equal(s.finished,true);
});
test('Championship selection uses only actual recorded usage and exact forms',()=>{
 const career={readOnly:true,history:[{seasonId:'a',champion:true,name:'Season A'},{seasonId:'b',champion:false,name:'Season B'}],pokemon:Array.from({length:8},(_,i)=>({formId:'id'+i,name:'Form '+i,bySeason:[{seasonId:'a',used:i,drafted:1}]}))};assert.deepEqual(championParties(career)[0].names,['Form 7','Form 6','Form 5','Form 4','Form 3','Form 2']);career.pokemon=career.pokemon.slice(0,5);assert.deepEqual(championParties(career)[0].names,[]);assert.equal(normalParty(['a','b','c','d','e','A']),null);assert.equal(validParty('truth',[0,0,2]),false);
});
import {handleVictorsSorrowPreview} from '../worker/lamina-victors-sorrow-preview.mjs';
test('Private preview checks session and site-admin role for every asset before fetching',async()=>{
 let fetched=0;
 const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{},ASSETS:{async fetch(){fetched++;return new Response('asset',{headers:{'cache-control':'public,max-age=3600'}});}}};
 const paths=['victors-sorrow','victors-sorrow.html','victors-sorrow.css','victors-sorrow.js','victors-sorrow-engine.js','victors-sorrow-sanctuary.js','victors-sorrow-convergence.js','victors-sorrow-rewards.js','victors-sorrow-environments.js','victors-sorrow-environments.css','victors-sorrow-prologue.js'];
 const user={session:{id:'session'},user:{id:'admin',email:'admin@example.invalid'}};
 const deps={getSession:async()=>user,authorizedAccount:async()=>true,siteAdminFor:async()=>({isSiteAdmin:true})};
 const request=(p,method='GET')=>new Request('https://example.invalid/private-preview/'+p,{method});
 for(const path of paths){
  assert.equal((await handleVictorsSorrowPreview(request(path),env,null,{...deps,getSession:async()=>null})).status,401);
  assert.equal((await handleVictorsSorrowPreview(request(path),env,null,{...deps,authorizedAccount:async()=>false})).status,403);
  assert.equal((await handleVictorsSorrowPreview(request(path),env,null,{...deps,siteAdminFor:async()=>({isSiteAdmin:false})})).status,403);
 }
 assert.equal(fetched,0);
 assert.equal((await handleVictorsSorrowPreview(request('other.js'),env,null,deps)).status,404);
 assert.equal((await handleVictorsSorrowPreview(request(paths[0],'POST'),env,null,deps)).status,405);
 assert.equal((await handleVictorsSorrowPreview(request(paths[0]),{...env,AUTH_PILOT_ENABLED:'false'},null,deps)).status,404);
 assert.equal(fetched,0);
 for(const path of paths){const response=await handleVictorsSorrowPreview(request(path),env,null,deps);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.ok(response.headers.get('content-security-policy').includes("script-src 'self'"));}
 assert.equal(fetched,paths.length);
});

test('Truth survey reveals the planned rooms without modifying live state, exposing solutions or opening locks',()=>{
 const s=createRun('truth',[1,2,4]),before=structuredClone(s);
 const one=archiveSurvey(0,'truth',s),two=archiveSurvey(1,'truth',s),vault=archiveSurvey(2,'truth',s);
 assert.equal(tile(one,4,5),'M');assert.equal(tile(two,10,9),'M');assert.equal(tile(two,11,9),'#');
 assert.equal(tile(vault,9,6),'b');assert.equal(tile(vault,6,3),'G');assert.equal(exitOpen(vault),false);
 assert.deepEqual(s,before);assert.equal(tile(s,4,5),'?');
});

import {ENVIRONMENTS,environmentName,paintTerrain,paintGate,paintPedestal} from '../public/private-preview/victors-sorrow-environments.js';
function recordTerrain(name,t,x=1,y=1,options={}){
 const ops=[],ctx=new Proxy({}, {get(_,k){return (...args)=>ops.push([k,...args]);},set(_,k,v){ops.push([k,v]);return true;}});
 const handled=paintTerrain(ctx,name,t,x,y,options);return {handled,ops};
}
test('Every trial has distinct floor and wall artwork, including the Echoed Glass vault',()=>{
 const names=[environmentName(1,0),environmentName(1,1),environmentName(2),environmentName(3),environmentName(4)];
 assert.equal(new Set(names).size,5);
 assert.deepEqual(names,Object.keys(ENVIRONMENTS));
 for(const tile of ['.','#']){
  const paintings=names.map(name=>recordTerrain(name,tile,1,1,{lit:true}).ops);
  assert.equal(new Set(paintings.map(JSON.stringify)).size,names.length);
 }
 for(const name of names){
  assert.equal(recordTerrain(name,'M').handled,false);
  assert.equal(recordTerrain(name,'#').handled,true);
  assert.equal(recordTerrain(name,'.').handled,true);
 }
});
test('Environment artwork preserves concealed tiles and stops ambient animation in surveys',()=>{
 const base=recordTerrain('glass','?',3,5,{lit:false}).ops;
 for(const name of Object.keys(ENVIRONMENTS)){
  assert.deepEqual(recordTerrain(name,'?',3,5,{lit:true,animate:true,now:999}).ops,base);
  assert.deepEqual(recordTerrain(name,'#',3,5,{lit:true,animate:false,now:999}).ops,recordTerrain(name,'#',3,5,{lit:true,animate:false,now:1}).ops);
 }
 assert.equal(recordTerrain('water','w').handled,true);
 // Gates, memories and all new decorative surfaces stay inside the cell and
 // receive only visible state. Exercise all gate types and temperature signs.
 const ctx=new Proxy({}, {get(){return ()=>{};},set(){return true;}});
 for(const [name,codes] of [['water','gT~'],['fractal','gjf'],['fusion','gcz']]){
  for(const code of codes)for(const delta of [-2,0,2])assert.doesNotThrow(()=>paintGate(ctx,name,code,3,5,{delta,animate:true,now:420}));
  assert.doesNotThrow(()=>paintPedestal(ctx,name,3,5,true));
 }
});

import {createPrologue,prologuePath,prologueTransition,prologuePrompt,PORTALS,LORE,prologueTile} from '../public/private-preview/victors-sorrow-prologue.js';
const approachHall=(s,x,y)=>{
 const p=prologuePath(s,x,y);assert.ok(p);
 for(const [dx,dy] of p.path)s=prologueTransition(s,{type:'move',dx,dy});
 if(p.face)s=prologueTransition(s,{type:'face',dx:p.face[0],dy:p.face[1]});
 return s;
};
test('Walkable prologue reveals its story in order and requires deliberate entry',()=>{
 let s=createPrologue();const before=structuredClone(s);
 assert.equal(prologuePath(s,0,0),null);
 s=approachHall(s,6,4);s=prologueTransition(s,{type:'interact'});assert.equal(s.memories,0);
 s=approachHall(s,2,1);s=prologueTransition(s,{type:'interact'});assert.equal(s.chosen,null);
 s=approachHall(s,6,7);s=prologueTransition(s,{type:'interact'});assert.equal(s.memories,1);assert.match(s.message,/Victini/);
 s=approachHall(s,6,4);s=prologueTransition(s,{type:'interact'});assert.equal(s.memories,3);assert.match(s.message,/Reshiram.*Zekrom.*Kyurem/);
 for(const door of PORTALS){
  const near=approachHall(s,door.x,door.y);assert.equal(near.chosen,null);
  assert.equal(prologuePrompt(near).body,LORE[door.key].rules);
  const entered=prologueTransition(near,{type:'interact'});assert.equal(entered.chosen,door.key);assert.deepEqual([entered.x,entered.y],[door.x,door.y]);
 }
 assert.deepEqual(createPrologue(),before);
});
test('Replays permit walking directly to each gate without rereading lore; walls stay solid',()=>{
 const s=createPrologue(true);assert.equal(s.memories,3);assert.equal(s.chosen,null);
 for(const door of PORTALS){const near=approachHall(s,door.x,door.y);assert.equal(prologueTile(door.x,door.y),door.key);assert.equal(prologueTransition(near,{type:'interact'}).chosen,door.key);}
});
