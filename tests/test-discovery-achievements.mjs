import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {projectDiscoveryAchievements,readDiscoveryAchievements} from '../worker/lamina-discovery-achievements.mjs';
const now=1800000000000;
const row=(discoveryId,claimedAt=now)=>({discoveryId,claimedAt});
function fixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY); INSERT INTO legacy_auth_users VALUES ('a'),('b');");
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:raw.prepare(q).all(...args)})})})};
 return {raw,db};
}
test('unearned definitions, answers and locations stay hidden; each claim has a single achievement',()=>{
 assert.deepEqual(projectDiscoveryAchievements([]),{definitions:[],awards:[]});
 const r=projectDiscoveryAchievements([row('layer'),row('layer',now+1),row('invalid'),row('visitor',-1)]);
 assert.deepEqual(r.definitions.map(d=>d.id),['X01']);
 assert.deepEqual(r.awards,[{achievementId:'X01',source:'discovery',earnedAt:now,evidenceKind:'discovery'}]);
 assert.equal(r.definitions[0].secret,true);
 assert.doesNotMatch(JSON.stringify(r),/strata|palimpsest|wanderer|echoes|Free Agency|History/i);
});
test('the founding collection is unlocked only on the fourth artifact, dated to the final claim',()=>{
 const claims=[row('anomaly',now+5),row('layer',now+1),row('lost-page',now+2),row('visitor',now+3)];
 assert.equal(projectDiscoveryAchievements(claims.slice(0,3)).awards.length,3);
 const r=projectDiscoveryAchievements(claims);
 assert.equal(r.awards.length,5);assert.equal(r.awards.find(a=>a.achievementId==='X05').earnedAt,now+5);
 assert.equal(r.definitions.every(d=>d.secret&&d.source==='discovery'),true);
 assert.equal(r.awards.every(a=>!a.replayId&&!a.seasonId),true);
});
test('Origin Cipher is a distinct secret award, not part of the founding collection',()=>{
 const r=projectDiscoveryAchievements([row('origin-cipher')]);
 assert.equal(r.awards.length,1);assert.equal(r.awards[0].achievementId,'X06');
 assert.equal(r.definitions[0].secret,true);
 assert.equal(projectDiscoveryAchievements([row('layer'),row('lost-page')]).awards.some(a=>a.achievementId==='X06'),false);
});
test('real migrations, existing claims, closed events and account isolation',async()=>{
 const {raw,db}=fixture();
 assert.deepEqual(await readDiscoveryAchievements(db,'a'),{definitions:[],awards:[]});
 raw.exec(readFileSync(new URL('../d1/013_lamina_discovery_progression.sql',import.meta.url),'utf8'));
 raw.exec(readFileSync(new URL('../d1/014_lamina_archive_trails.sql',import.meta.url),'utf8'));
 const insert=raw.prepare('INSERT INTO lamina_discovery_claims VALUES(?,?,?)');
 insert.run('a','layer',now);insert.run('a','anomaly',now+1);insert.run('b','visitor',now+2);
 const first=await readDiscoveryAchievements(db,'a');
 assert.deepEqual(first.awards.map(a=>a.achievementId),['X01','X03']);
 assert.deepEqual((await readDiscoveryAchievements(db,'b')).awards.map(a=>a.achievementId),['X04']);
 raw.exec("UPDATE lamina_discovery_events SET generation=3,ends_at=0;");
 assert.deepEqual(await readDiscoveryAchievements(db,'a'),first);
 assert.equal(raw.prepare('SELECT COUNT(*) n FROM lamina_discovery_claims').get().n,3);
});

test('gallery shows found archive achievements only in Lifetime and allows showcase selection',async()=>{
 const {runInNewContext}=await import('node:vm');
 const sandbox={};runInNewContext(readFileSync(new URL('../public/js/services/lamina-achievement-gallery.js',import.meta.url),'utf8'),sandbox);
 const g=sandbox.LaminaAchievementGallery;
 const d=projectDiscoveryAchievements([row('layer'),row('visitor',now+1)]);
 const lifetime=g.collection(d);
 assert.equal(lifetime.length,2);
 assert.equal(lifetime[0].category,'Discoveries');
 assert.equal(lifetime[0].tier,'cherish');
 assert.equal(g.collection(d,'season-1').length,0);
 assert.equal(g.collection({...d,preview:true}).length,0);
 assert.deepEqual(Array.from(g.showcaseSelection(lifetime,['X01','X02','X04'])),['X01','X04']);
 assert.deepEqual(Array.from(g.recentDiscoveries(lifetime),r=>r.id),['X04','X01']);
 assert.equal(g.recentBattles(lifetime).length,0);
});
