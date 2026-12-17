import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {handlePreferences,cleanWorksheetLayout,worksheetSections,cleanAchievementShowcase,ownedShowcase} from '../worker/lamina-preferences.mjs';
const source=readFileSync(new URL('../public/js/services/lamina-preferences.js',import.meta.url),'utf8');
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const response=x=>({ok:true,json:async()=>x});
function fixture(transport){let a='account-a',l='league-a';const ctx={window:{}};vm.runInNewContext(source,ctx);return {svc:ctx.window.SBL.laminaPreferences.create({account:()=>a,league:()=>l,transport}),account:x=>{a=x;},league:x=>{l=x;}};}
test('preference reads wait for saves; queued edits keep their original league',async()=>{
 const pending=deferred(),started=deferred(),calls=[];
 const f=fixture(async(url,options)=>{calls.push({url,options});if(calls.length===1){started.resolve();await pending.promise;}return response(options.method==='GET'?{leagueId:'league-b'}:{saved:true});});
 const one=f.svc.save({watchlist:['Pikachu']});await started.promise;
 const two=f.svc.save({theme:'slate'});f.league('league-b');const read=f.svc.load();
 assert.equal(calls.length,1);pending.resolve();
 await Promise.all([one,two,read]);
 assert.equal(calls.length,3);assert.ok(calls[1].url.endsWith('/league-a'));assert.ok(calls[2].url.endsWith('/league-b'));
 assert.equal(calls[0].options.headers['x-lamina-expected-account'],'account-a');
});
test('queued account-A writes never execute under account B',async()=>{
 const pending=deferred(),started=deferred();let count=0;
 const f=fixture(async()=>{count++;started.resolve();await pending.promise;return response({saved:true});});
 const one=f.svc.save({theme:'slate'});await started.promise;
 const two=f.svc.save({spriteStyle:'2d'});const rejected=assert.rejects(two,/Account changed/);
 f.account('account-b');pending.resolve();await one;await rejected;assert.equal(count,1);
});
test('a preference read that overlaps a newer edit cannot hydrate stale settings',async()=>{
 const pending=deferred(),started=deferred();
 const f=fixture(async(url,options)=>{if(options.method==='GET'){started.resolve();await pending.promise;return response({leagueId:'league-a',theme:'old'});}return response({saved:true});});
 const read=f.svc.load();await started.promise;await f.svc.save({theme:'new'});pending.resolve();assert.equal(await read,null);
});
test('server rejects account mismatch before touching the preference database',async()=>{
 const url='https://example.test/api/pilot/personal/preferences/00000000-0000-4000-8000-000000000001';
 const env={AUTH_PILOT_ENABLED:'true'},session=async()=>({session:{id:'session'},user:{id:'account-b',email:'b@example.test'}});
 for(const method of ['GET','PUT']){
  const request=new Request(url,{method,headers:{origin:'https://example.test','content-type':'application/json','x-lamina-expected-account':'account-a'},...(method==='PUT'?{body:'{"theme":"slate"}'}:{})});
  const result=await handlePreferences(request,env,null,session);assert.equal(result.status,409);
 }
});

test('worksheet layout retains required sections, permits optional visibility and order, rejects duplicates and legacy threat widgets',()=>{
 const base=worksheetSections.map(id=>({id,visible:true}));
 const x=[base[0],base[3],base[2],{...base[1],visible:false},...base.slice(4)];
 assert.deepEqual(cleanWorksheetLayout(x),x);
 for(const bad of [null,[],[...x,x[0]],x.map(y=>y.id==='notebook'?{...y,visible:false}:y),x.map(y=>y.id==='utility'?{...y,id:'threats'}:y),[x[1],x[0],...x.slice(2)]])assert.equal(cleanWorksheetLayout(bad),null);
 assert.equal(cleanWorksheetLayout(x.map(y=>y.id==='utility'?{...y,visible:'true'}:y)),null);
});

test('older six-section layout migrates without losing order or visibility',()=>{const old=['overview','speed','typechart','utility','switch','notebook'].map(id=>({id,visible:id!=='utility'}));const x=cleanWorksheetLayout(old);assert.deepEqual(x.map(y=>y.id),['overview','scouting','speed','typechart','coverage','utility','switch','notebook']);assert.equal(x.find(y=>y.id==='utility').visible,false);});
test('showcase preference allows only five distinct owned catalogue achievements in selected order',()=>{const defs=[{id:'A01'},{id:'S22'},{id:'G05'}],awards=[{achievementId:'A01'},{achievementId:'S22'}];assert.deepEqual(ownedShowcase(['S22','A01'],defs,awards),['S22','A01']);assert.deepEqual(ownedShowcase([],defs,awards),[]);for(const x of [['G05'],['S99'],['A01','A01'],['../A01'],null,['A01','A02','A03','A04','A05','A06']])assert.equal(ownedShowcase(x,defs,awards),null);assert.equal(cleanAchievementShowcase(undefined),null);});
