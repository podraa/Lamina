import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {planCelebrations,consumeCelebrations} from '../worker/lamina-celebration-state.mjs';

const now=1800000000000,L='league-a',O='league-b';
const rule=(id,source='battle')=>({id,name:'Achievement '+id,description:'Earned '+id,source,secret:source==='discovery'});
const award=(id,source='battle',earnedAt=now-200000)=>({achievementId:id,source,earnedAt});
const records=(awards,limited=false)=>({ready:true,limited,awards,definitions:[rule('A01'),rule('G04'),rule('G06'),rule('X01','discovery'),rule('X02','discovery')]});
function fixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT); INSERT INTO leagues VALUES ('league-a','active'),('league-b','active');
 CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT); INSERT INTO league_members VALUES ('a','league-a','active'),('a','league-b','active'),('b','league-a','active');
 CREATE TABLE match_prep_layouts(user_id TEXT PRIMARY KEY,layout TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO match_prep_layouts(user_id,layout) VALUES ('a','{"widgets":[{"id":"notes"}],"laminaPreferences":{"theme":"snowfall","leagues":{"league-a":{"achievementShowcase":["G04"]}}}}');`);
 const db={prepare(q){return {bind(...args){return {first:async()=>raw.prepare(q).get(...args)||null,run:async()=>({meta:{changes:raw.prepare(q).run(...args).changes}})};}};}};
 return {raw,db};
}
const check=(db,u,l,awards,t=now)=>consumeCelebrations(db,u,l,records(awards),t);
test('first check baselines old awards, but an actual recent discovery can still show',()=>{
 const p=planCelebrations({},L,records([award('A01'),award('X01','discovery'),award('X02','discovery',now-1000)]),now);
 assert.deepEqual(p.notifications.map(r=>r.id),['X02']);
 assert.deepEqual(p.patch.laminaPreferences.achievementCelebrationsV1.account,['X01','X02']);
 assert.deepEqual(p.patch.laminaPreferences.achievementCelebrationsV1.leagues[L],['A01']);
});
test('only first verified unlocks celebrate; one batch, no replay of repeats or removed awards',async()=>{
 const {raw,db}=fixture();
 assert.deepEqual((await check(db,'a',L,[award('A01')])).notifications,[]);
 const found=await check(db,'a',L,[award('A01'),award('G04'),award('G04'),award('X01','discovery',now)]);
 assert.deepEqual(found.notifications.map(a=>a.id),['X01','G04']);
 assert.deepEqual((await check(db,'a',L,[award('G04'),award('X01','discovery',now)])).notifications,[]);
 assert.deepEqual((await check(db,'a',L,[award('A01'),award('G04'),award('X01','discovery',now)])).notifications,[]);
 const l=JSON.parse(raw.prepare("SELECT layout FROM match_prep_layouts WHERE user_id='a'").get().layout);
 assert.deepEqual(l.widgets,[{id:'notes'}]);assert.equal(l.laminaPreferences.theme,'snowfall');
 assert.deepEqual(l.laminaPreferences.leagues[L].achievementShowcase,['G04']);
 assert.deepEqual(l.laminaPreferences.achievementCelebrationsV1.leagues[L],['A01','G04']);
});
test('discovery receipts are account-wide; battle first unlocks are isolated by league and accounts',async()=>{
 const {db}=fixture();
 await check(db,'a',L,[]);await check(db,'a',O,[]);
 assert.deepEqual((await check(db,'a',L,[award('G04'),award('X01','discovery',now)])).notifications.map(a=>a.id),['X01','G04']);
 assert.deepEqual((await check(db,'a',O,[award('G04'),award('X01','discovery',now)])).notifications.map(a=>a.id),['G04']);
 await check(db,'b',L,[]);
 assert.deepEqual((await check(db,'b',L,[award('G04'),award('X01','discovery',now)])).notifications.map(a=>a.id),['X01','G04']);
});
test('two tabs racing cannot receive the same unlock and membership must remain active',async()=>{
 const {db,raw}=fixture();
 await check(db,'a',L,[]);
 const results=await Promise.all([check(db,'a',L,[award('G06')]),check(db,'a',L,[award('G06')])]);
 assert.equal(results.flatMap(x=>x.notifications).length,1);
 assert.equal(results.flatMap(x=>x.notifications)[0].id,'G06');
 raw.exec("UPDATE league_members SET status='removed' WHERE user_id='a' AND league_id='league-a'");
 assert.deepEqual((await check(db,'a',L,[award('A01'),award('G06')])).notifications,[]);
 assert.equal((await check(db,'a',L,[award('A01'),award('G06')])).ready,false);
});
test('unavailable or truncated evidence cannot set an incorrect battle baseline',()=>{
 assert.deepEqual(planCelebrations({},L,{ready:false},now),{notifications:[],patch:null});
 const p=planCelebrations({},L,records([award('G04')],true),now);
 assert.equal(p.patch.laminaPreferences.achievementCelebrationsV1.leagues,undefined);
});
test('client ranks real existing rarity tiers, groups duplicates and includes a reduced-motion fallback',()=>{
 const ctx={};runInNewContext(readFileSync(new URL('../public/js/services/lamina-achievement-celebrations.js',import.meta.url),'utf8'),ctx);
 const ranked=ctx.LaminaAchievementCelebrations.rankRewards([{id:'A01',name:'Master'},{id:'G04',name:'Great'},{id:'X01',name:'Secret'},{id:'G04',name:'Great again'}],d=>({A01:'master',G04:'great',X01:'cherish'})[d.id]);
 assert.deepEqual(Array.from(ranked,r=>r.id),['X01','A01','G04']);
 const css=readFileSync(new URL('../public/css/pages/lamina-achievement-celebrations.css',import.meta.url),'utf8');
 assert.match(css,/prefers-reduced-motion:\s*reduce/);assert.match(css,/animation:none!important/);
 for(const tier of ['great','ultra','master','cherish'])assert.ok(css.includes('data-tier='+tier));
});
