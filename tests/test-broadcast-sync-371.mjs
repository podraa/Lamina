import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {STATE_SCHEMA,STATE_WRITE,validBroadcastEntry} from '../worker/lamina-broadcast-state.mjs';
const scope=['u','l','s'],card='lamina:broadcast-card:'+JSON.stringify([...scope,'Team','mon']),prefix='lamina:broadcast-prep:'+JSON.stringify(scope)+':',last=prefix+'last',fixture=JSON.stringify(['fixture','3','A','B']),prep=prefix+'fixture:'+fixture;
const validPrep={picks:[['A',['mon']]],openingPins:[['A',[null,'mon']]],notes:'Commentary',chapter:'opening',metric:'kills',stories:[{type:'regulars',headline:'Hello',body:'',players:[],metric:'none',tone:'team',movement:''}],storyIndex:0};
test('validate legacy keys and strict data shapes, preserve reset tombstones',()=>{
 assert.ok(validBroadcastEntry(card,{nickname:'Ace'},scope));assert.ok(validBroadcastEntry(card,null,scope));
 assert.ok(validBroadcastEntry(last,fixture,scope));assert.ok(validBroadcastEntry(prep,validPrep,scope));assert.ok(validBroadcastEntry(prefix+'motion',false,scope));
 assert.equal(validBroadcastEntry(card,{nickname:'x'.repeat(51)},scope),false);assert.equal(validBroadcastEntry(card,{role:'admin'},scope),false);
 assert.equal(validBroadcastEntry(card,{nickname:'Ace'},['other','l','s']),false);assert.equal(validBroadcastEntry(last,fixture,['u','l','other']),false);
 assert.equal(validBroadcastEntry(prep,{...validPrep,notes:'x'.repeat(20001)},scope),false);
});
test('atomic revision checks reject stale writes and unauthorized accounts',()=>{
 const d=new DatabaseSync(':memory:');try{
 d.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY);CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT);CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,status TEXT);CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);CREATE TABLE site_admins(user_id TEXT,status TEXT,role TEXT);INSERT INTO legacy_auth_users VALUES('u'),('v');INSERT INTO leagues VALUES('l','active');INSERT INTO league_seasons VALUES('s','l','active');INSERT INTO league_members VALUES('l','u','active'),('l','v','active');INSERT INTO site_admins VALUES('u','active','admin');");d.exec(STATE_SCHEMA);
 const save=(rev,v,user='u')=>d.prepare(STATE_WRITE).all(user,card,JSON.stringify(v),rev,'l','s',user,user,rev,user,card,rev,user,card,user,rev);
 assert.equal(save(0,{nickname:'First'})[0].revision,1);assert.deepEqual(save(0,{nickname:'Stale'}),[]);assert.equal(save(1,null)[0].revision,2);assert.deepEqual(save(1,{nickname:'Resurrect'}),[]);assert.deepEqual(save(0,{},'v'),[]);
 d.exec("UPDATE league_members SET status='inactive' WHERE user_id='u'");assert.deepEqual(save(2,{}),[]);
 }finally{d.close();}
});
const script=readFileSync(new URL('../public/js/services/lamina-broadcast-sync.js',import.meta.url),'utf8');
function storage(initial=[]){const m=new Map(initial);return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function setup(){const window={},cloud=new Map();let offline=false;vm.runInNewContext(script,{window,setTimeout,clearTimeout,AbortSignal,fetch:()=>{throw Error('unexpected network');}});
 const fetcher=async(url,o)=>{assert.equal(o.headers['x-lamina-expected-account'],'u');if(offline)throw Error('offline');if(o.method==='GET')return {ok:true,json:async()=>({entries:[...cloud].map(([key,v])=>({key,...v}))})};
 const p=JSON.parse(o.body),current=cloud.get(p.key);if((current?.revision??0)!==p.revision)return {ok:false,status:409};cloud.set(p.key,{value:p.value,revision:p.revision+1});return {ok:true,json:async()=>({saved:true,revision:p.revision+1})};};
 const open=s=>window.LaminaBroadcastSync.open({accountId:'u',leagueId:'l',seasonId:'s',storage:s,fetcher});
 return {open,cloud,setOffline:v=>offline=v};
}
const wait=()=>new Promise(r=>setTimeout(r,440));
test('migrate existing browser data once, restore on second device, sync card resets',async()=>{
 const {open,cloud}=setup(),local=storage([[card,JSON.stringify({nickname:'Local'})],[prep,JSON.stringify(validPrep)],[last,JSON.stringify(fixture)],['lamina:broadcast-card:'+JSON.stringify(['other','l','s','Team','mon']),JSON.stringify({nickname:'Private'})]]);
 const a=await open(local);assert.equal(JSON.parse(a.getItem(card)).nickname,'Local');await wait();assert.equal(a.pendingCount,0);assert.equal(cloud.size,3);
 const b=await open(storage([[card,JSON.stringify({nickname:'Old'})]]));assert.equal(JSON.parse(b.getItem(card)).nickname,'Local');assert.equal(JSON.parse(b.getItem(prep)).notes,'Commentary');b.removeItem(card);await wait();
 const c=await open(storage([[card,JSON.stringify({nickname:'Old'})]]));assert.equal(c.getItem(card),'null');assert.equal(cloud.get(card).value,null);
});
test('concurrent edits retain conflicting local recovery and never overwrite cloud',async()=>{
 const {open,cloud}=setup();cloud.set(card,{revision:1,value:{nickname:'Original'}});const a=await open(storage()),b=await open(storage());a.setItem(card,JSON.stringify({nickname:'Device A'}));await wait();b.setItem(card,JSON.stringify({nickname:'Device B'}));await wait();
 assert.equal(cloud.get(card).value.nickname,'Device A');assert.equal(b.conflictCount,1);assert.match(b.recovery(),/Device B/);assert.throws(()=>b.setItem(card,JSON.stringify({nickname:'Other'})));assert.match(b.recovery(),/Device B/);
});
test('unsent local journal is restored after a network failure',async()=>{
 const {open,cloud,setOffline}=setup(),local=storage();cloud.set(card,{revision:1,value:{nickname:'Original'}});const a=await open(local);setOffline(true);a.setItem(card,JSON.stringify({nickname:'Offline edit'}));await wait();assert.equal(a.pendingCount,1);setOffline(false);const b=await open(local);assert.equal(JSON.parse(b.getItem(card)).nickname,'Offline edit');await wait();assert.equal(cloud.get(card).value.nickname,'Offline edit');assert.equal(b.pendingCount,0);
});
