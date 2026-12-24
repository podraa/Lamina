import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,transition,tile,findPath,visibleOrder,championParties,normalParty,validParty} from '../public/private-preview/victors-sorrow-engine.js';
function step(s,type,dx,dy){return transition(s,{type,dx,dy});}
function walk(s,x,y){const p=findPath(s,x,y);assert.ok(p,'Cannot reach '+x+','+y+' from '+s.x+','+s.y+' on '+s.route);for(const [dx,dy] of p.path)s=step(s,'move',dx,dy);if(p.face)s=step(s,'face',...p.face);return s;}
function select(s,i){return transition(s,{type:'select',index:i});}
function use(s,x,y,i){if(i!==undefined)s=select(s,i);s=walk(s,x,y);return step(s,'use',...s.facing);}
function cross(s,x,y,i){s=select(s,i);s=walk(s,x,y);return step(s,'use',...s.facing);}
test('Truth: three locked companions, correct memory sequence, complete',()=>{
 let s=createRun('truth',[0,2,4]);assert.equal(visibleOrder(s).length,0);s=use(s,2,2,2);assert.equal(visibleOrder(s).map(v=>v.name).join(','),'Crescent,Sun,Diamond');s=use(s,5,9,0);s=use(s,8,9);s=use(s,3,3);s=use(s,11,3,4);s=use(s,14,3);s=walk(s,15,10);assert.equal(s.finished,true);
});
test('Truth: wrong committed seal resets, safe movement and unlit seal do not',()=>{
 let s=createRun('truth',[0,2,4]);s=use(s,3,3);assert.equal(s.failed,false);assert.equal(s.seals.length,0);s=use(s,2,2,2);s=use(s,3,3);assert.equal(s.failed,true);assert.equal(s.attempts,1);assert.equal(s.lit,false);assert.deepEqual(s.seals,[]);assert.equal(tile(s,5,9),'r');assert.deepEqual([s.x,s.y],[2,10]);
});
test('Ideals: water entrance, stone route, one substitution',()=>{
 let s=createRun('ideals',[3,0,4]);s=use(s,3,2);s=select(s,3);s=walk(s,5,3);assert.equal(s.branch,'water');assert.equal(tile(s,5,9),'#');s=walk(s,8,6);s=transition(s,{type:'swap',out:3,in:1});assert.equal(s.swapsLeft,1);s=use(s,8,7);s=use(s,7,8,0);s=walk(s,7,9);s=use(s,11,9,4);s=use(s,14,2);s=walk(s,15,10);assert.equal(s.finished,true);
});
test('Ideals: chasm entrance and weight route; substitution limit',()=>{
 let s=createRun('ideals',[5,1,4]);s=use(s,3,2);s=cross(s,5,9,5);assert.equal(s.branch,'high');assert.equal(tile(s,5,3),'#');s=walk(s,8,9);s=transition(s,{type:'swap',out:5,in:0});s=transition(s,{type:'swap',out:0,in:5});assert.equal(s.swapsLeft,0);let before=[...s.party];s=transition(s,{type:'swap',out:5,in:0});assert.deepEqual(s.party,before);s=walk(s,9,9);s=select(s,1);s=step(s,'use',0,-1);assert.equal(tile(s,9,8),'.');s=use(s,8,7);s=use(s,11,9,4);s=use(s,14,2);s=walk(s,15,10);assert.equal(s.finished,true);
});
test('Corruption: switches, archive spine, counterweight, rope, all six available',()=>{
 let s=createRun('corruption',[0,1,2,3,4,5]);s=use(s,3,5,2);assert.equal(tile(s,5,3),'.');assert.equal(tile(s,5,9),'G');s=use(s,3,2);s=walk(s,6,3);s=use(s,8,2);s=use(s,8,6,0);assert.equal(s.spine,true);s=walk(s,8,9);s=select(s,1);s=step(s,'use',1,0);assert.equal(s.weight,true);assert.equal(tile(s,11,10),'^');s=cross(s,11,10,5);s=use(s,14,9);s=use(s,13,6,4);assert.equal(tile(s,11,3),'G');s=walk(s,15,2);assert.equal(s.finished,true);assert.equal(s.failed,false);
});
test('Championship selection uses only actual recorded usage and exact forms',()=>{
 const career={readOnly:true,history:[{seasonId:'a',champion:true,name:'Season A'},{seasonId:'b',champion:false,name:'Season B'}],pokemon:Array.from({length:8},(_,i)=>({formId:'id'+i,name:'Form '+i,bySeason:[{seasonId:'a',used:i,drafted:1}]}))};assert.deepEqual(championParties(career)[0].names,['Form 7','Form 6','Form 5','Form 4','Form 3','Form 2']);career.pokemon=career.pokemon.slice(0,5);assert.deepEqual(championParties(career)[0].names,[]);assert.equal(normalParty(['a','b','c','d','e','A']),null);assert.equal(validParty('truth',[0,0,2]),false);
});
import {handleVictorsSorrowPreview} from '../worker/lamina-victors-sorrow-preview.mjs';
test('Private preview checks session and site-admin role for every asset before fetching',async()=>{
 let fetched=0;
 const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{},ASSETS:{async fetch(){fetched++;return new Response('asset',{headers:{'cache-control':'public,max-age=3600'}});}}};
 const paths=['victors-sorrow','victors-sorrow.html','victors-sorrow.css','victors-sorrow.js','victors-sorrow-engine.js'];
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
 assert.equal(fetched,5);
});
