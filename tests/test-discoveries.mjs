import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {discoveryState,discoveryMarkState,discoveryAction,changeDiscoveryEvent} from '../worker/lamina-discovery-state.mjs';
const migration=readFileSync(new URL('../d1/013_lamina_discovery_progression.sql',import.meta.url),'utf8');
const now=1800000000000,HOUR=3600000;
function fixture(install=true){
 const raw=new DatabaseSync(':memory:');
 raw.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY); INSERT INTO legacy_auth_users VALUES('a'),('b');");
 if(install)raw.exec(migration);
 const db={async batch(statements){raw.exec('BEGIN');try{const results=[];for(const st of statements)results.push(await st.all());raw.exec('COMMIT');return results;}catch(e){raw.exec('ROLLBACK');throw e;}},prepare(sql){return {bind(...args){const st=raw.prepare(sql);return {first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({meta:{changes:st.run(...args).changes}})};}};}};
 return {db,raw};
}
const inspect=(db,u,place)=>discoveryAction(db,u,{action:'inspect',place},now);
const solve=(db,u,id,answer,t=now)=>discoveryAction(db,u,{action:'solve',id,answer},t);
const state=(db,u,t=now)=>discoveryState(db,u,{now:t});
const admin=(db,action,generation,t=now)=>changeDiscoveryEvent(db,{action,generation,confirm:true},t);

test('migration is idempotent; unearned names and answers never leak in collection responses',async()=>{
 const {db,raw}=fixture();raw.exec(migration);
 const s=await state(db,'a');assert.deepEqual(s,{ready:true,collection:[],trail:null,event:null});
 assert.doesNotMatch(JSON.stringify(s),/strata|echo|Hidden Layer|Anomaly imprint/i);
});
test('two ordered inspections and a server-verified answer are required; account ownership persists independently',async()=>{
 const {db}=fixture();
 assert.equal((await inspect(db,'a','stats')).body.message,'Nothing unusual here.');
 assert.equal((await solve(db,'a','layer','strata')).status,409);
 await inspect(db,'a','home');assert.equal((await state(db,'a')).trail.stage,1);
 await inspect(db,'a','stats');assert.equal((await state(db,'a')).trail.stage,2);
 assert.equal((await solve(db,'a','layer','wrong')).status,422);
 assert.equal((await solve(db,'a','layer','  STRATA  ')).status,200);
 const own=await state(db,'a');assert.equal(own.collection.length,1);assert.equal(own.trail,null);
 assert.equal(own.collection[0].name,'The Hidden Layer');assert.equal(own.collection[0].claimedAt,now);
 assert.equal((await solve(db,'a','layer','strata',now+HOUR)).body.alreadyOwned,true);
 assert.equal((await state(db,'a',now+HOUR)).collection[0].claimedAt,now);
 assert.deepEqual((await state(db,'b')).collection,[]);
 assert.equal((await solve(db,'b','layer','strata')).status,409);
});
test('event launch requires explicit confirmation and current generation; repeat/stop/expiry preserve earned ownership',async()=>{
 const {db}=fixture();
 assert.equal((await solve(db,'a','anomaly','echo')).status,409);
 assert.equal((await changeDiscoveryEvent(db,{action:'launch',generation:0},now)).status,400);
 assert.equal((await admin(db,'launch',0)).status,200);
 assert.equal((await admin(db,'launch',0)).status,409);
 assert.equal((await admin(db,'launch',1)).status,409);
 const a=await state(db,'a');assert.equal(a.event.endsAt,now+72*HOUR);assert.doesNotMatch(JSON.stringify(a),/Anomaly imprint|echo/i);
 assert.equal((await solve(db,'a','anomaly','echo')).status,200);
 assert.equal((await state(db,'a')).event,null);
 assert.equal((await solve(db,'b','anomaly','echo',now+72*HOUR)).status,409);
 assert.equal((await admin(db,'stop',1,now+1)).status,200);
 assert.equal((await state(db,'b',now+2)).event,null);
 assert.equal((await state(db,'a',now+2)).collection[0].name,'Anomaly imprint');
 assert.equal((await admin(db,'launch',1,now+2)).status,200);
 assert.equal((await solve(db,'a','anomaly','echo',now+3)).body.alreadyOwned,true);
});
test('incorrect guesses are bounded and retry counters reset next hour',async()=>{
 const {db}=fixture();await inspect(db,'a','home');await inspect(db,'a','stats');
 for(let i=0;i<5;i++)assert.equal((await solve(db,'a','layer','wrong')).status,422);
 assert.equal((await solve(db,'a','layer','strata')).status,429);
 assert.equal((await solve(db,'a','layer','strata',now+HOUR)).status,200);
 assert.equal((await solve(db,'a','__proto__','anything')).status,400);
});
test('missing migration makes the feature unavailable, not a workspace outage',async()=>{
 const {db}=fixture(false);
 assert.equal((await state(db,'a')).ready,false);
 assert.equal((await inspect(db,'a','home')).status,503);
 assert.equal((await admin(db,'launch',0)).status,503);
});

test('API uses authenticated identity, denies anonymous and ordinary members admin actions, rejects cross-origin writes',async()=>{
 const {handleDiscoveries}=await import('../worker/lamina-discoveries.mjs');
 const {db,raw}=expandedFixture();
 raw.exec(`ALTER TABLE legacy_auth_users ADD COLUMN email TEXT;
 UPDATE legacy_auth_users SET email=id||'@lamina.test';
 CREATE TABLE "user"(id TEXT,email TEXT);
 INSERT INTO "user" SELECT id,email FROM legacy_auth_users;
 CREATE TABLE "account"("userId" TEXT,"providerId" TEXT,"accountId" TEXT);
 INSERT INTO "account" SELECT id,'credential',id FROM legacy_auth_users;
 CREATE TABLE lamina_account_access(user_id TEXT,status TEXT);
 INSERT INTO lamina_account_access VALUES ('a','active'),('b','active');
 CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_admins VALUES ('a','super_admin','active');`);
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true'};
 const call=(id,admin=false,body=null,origin='https://lamina.test',query='')=>{
  const path=(admin?'/api/pilot/admin/discoveries':'/api/pilot/discoveries')+query;
  const req=new Request('https://lamina.test'+path,body?{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}:{});
  return handleDiscoveries(req,env,null,async()=>id?{session:{id:'session'},user:{id,email:id+'@lamina.test'}}:null);
 };
 assert.equal((await call(null)).status,401);
 const markQuery='?view=marks';
 assert.equal((await call(null,false,null,undefined,markQuery)).status,401);
 assert.deepEqual(await (await call('a',false,null,undefined,markQuery)).json(),{ready:true,places:['home']});
 assert.equal((await call('b',true,null,undefined,markQuery)).status,403);
 assert.equal((await call('b',true)).status,403);
 assert.equal((await call('b',true,{action:'launch',generation:0,confirm:true})).status,403);
 assert.equal((await call('a',true,{action:'launch',generation:0,confirm:true},'https://other.test')).status,403);
 assert.equal((await call('a',true,{action:'launch',generation:0,confirm:true})).status,200);
 assert.equal((await call('b',false,{action:'solve',id:'anomaly',answer:'echo',userId:'a'})).status,200);
 assert.equal((await (await call('b')).json()).collection.length,1);
 assert.equal((await (await call('a')).json()).collection.length,0);
 for(const id of ['a','b']){
  for(const place of ['home','stats']){const r=await call(id,false,{action:'inspect',place});assert.equal(r.status,200);assert.notEqual((await r.json()).message,'Nothing unusual here.');}
  assert.equal((await call(id,false,{action:'solve',id:'layer',answer:'strata'})).status,200);
  for(const place of ['history','rosters','team']){const r=await call(id,false,{action:'inspect',place});assert.equal(r.status,200);assert.notEqual((await r.json()).message,'Nothing unusual here.');}
  assert.equal((await call(id,false,{action:'solve',id:'lost-page',answer:'palimpsest'})).status,200);
  const own=await (await call(id)).json();assert.ok(own.collection.some(c=>c.id==='layer')&&own.collection.some(c=>c.id==='lost-page'));
 }
});

const extensionMigration=readFileSync(new URL('../d1/014_lamina_archive_trails.sql',import.meta.url),'utf8');
function expandedFixture(){const f=fixture();f.raw.exec(extensionMigration);f.raw.exec(extensionMigration);return f;}
async function earnLayer(db,user='a'){await inspect(db,user,'home');await inspect(db,user,'stats');assert.equal((await solve(db,user,'layer','strata')).status,200);}
const visitorAdmin=(db,action,generation,t=now)=>changeDiscoveryEvent(db,{action,eventId:'visitor',generation,confirm:true},t);
const find=(db,u,place,t=now)=>discoveryAction(db,u,{action:'inspect',place},t);

test('older migration still supports the original trail and event, extensions remain unavailable',async()=>{
 const {db}=fixture();
 assert.equal((await discoveryState(db,'a',{admin:true,now})).extendedReady,false);
 assert.equal((await find(db,'a','history')).body.message,'Nothing unusual here.');
 assert.equal((await visitorAdmin(db,'launch',0)).status,503);
 assert.equal((await solve(db,'a','lost-page','palimpsest')).status,503);
 await earnLayer(db);assert.equal((await state(db,'a')).extensionUnavailable,true);assert.equal((await find(db,'a','history')).status,503);assert.equal((await admin(db,'launch',0)).status,200);
});

test('Lost Page requires the earned seal plus all three ordered impressions; reward is private and permanent',async()=>{
 const {db}=expandedFixture();
 assert.equal((await state(db,'a')).lostTrail,null);
 assert.equal((await find(db,'a','history')).body.message,'Nothing unusual here.');
 assert.equal((await solve(db,'a','lost-page','palimpsest')).status,409);
 await earnLayer(db);assert.equal((await state(db,'a')).lostTrail.stage,0);
 assert.equal((await find(db,'a','team')).body.message,'Nothing unusual here.');
 assert.match((await find(db,'a','history')).body.message,/PALI/);
 assert.equal((await state(db,'a')).lostTrail.stage,1);
 assert.equal((await find(db,'a','team')).body.message,'Nothing unusual here.');
 assert.match((await find(db,'a','rosters')).body.message,/Middle impression: MP/);
 assert.match((await find(db,'a','team')).body.message,/Last impression: SEST/);
 assert.equal((await state(db,'a')).lostTrail.stage,3);
 assert.equal((await solve(db,'a','lost-page','wrong')).status,422);
 assert.equal((await solve(db,'a','lost-page',' PALIMPSEST ')).status,200);
 const owned=await state(db,'a');assert.equal(owned.lostTrail,null);
 assert.deepEqual(owned.collection.map(x=>x.id),['layer','lost-page']);
 assert.equal((await solve(db,'a','lost-page','palimpsest',now+1)).body.alreadyOwned,true);
 assert.deepEqual((await state(db,'b')).collection,[]);
});

test('visitor event has an independent 48-hour window and two ordered clues; history mark can advance both trails',async()=>{
 const {db}=expandedFixture();
 assert.equal((await state(db,'a')).visitorEvent,null);
 assert.equal((await find(db,'a','free-agency')).body.message,'Nothing unusual here.');
 assert.equal((await visitorAdmin(db,'launch',0)).status,200);
 assert.equal((await admin(db,'launch',0)).status,200);
 const stateAdmin=await discoveryState(db,'a',{admin:true,now});
 assert.equal(stateAdmin.events.length,2);
 assert.equal(stateAdmin.events.find(x=>x.id==='visitor').hours,48);
 assert.equal((await state(db,'a')).visitorEvent.endsAt,now+48*HOUR);
 assert.equal((await find(db,'a','history')).body.message,'Nothing unusual here.');
 assert.equal((await solve(db,'a','visitor','wanderer')).status,409);
 await earnLayer(db);
 assert.match((await find(db,'a','free-agency')).body.message,/Walk quietly/);
 const combined=(await find(db,'a','history')).body.message;
 assert.match(combined,/PALI/);assert.match(combined,/Read the first letter/);
 const st=await state(db,'a');assert.equal(st.visitorEvent.stage,2);assert.equal(st.lostTrail.stage,1);
 assert.doesNotMatch(JSON.stringify(st.collection),/calling card/i);
 assert.equal((await solve(db,'a','visitor','wanderer')).status,200);
 assert.equal((await state(db,'a')).visitorEvent,null);
 assert.equal((await visitorAdmin(db,'stop',1,now+1)).status,200);
 assert.equal((await state(db,'a',now+2)).collection.some(r=>r.id==='visitor'),true);
 assert.equal((await state(db,'b',now+2)).visitorEvent,null);
 assert.equal((await state(db,'b',now+2)).event!==null,true);
});

test('event generation invalidates stale progress and expiry denies new rewards',async()=>{
 const {db}=expandedFixture();
 await visitorAdmin(db,'launch',0);
 await find(db,'a','free-agency');await find(db,'a','history');
 assert.equal((await state(db,'a')).visitorEvent.stage,2);
 await visitorAdmin(db,'stop',1,now+1);
 assert.equal((await solve(db,'a','visitor','wanderer',now+2)).status,409);
 await visitorAdmin(db,'launch',1,now+2);
 assert.equal((await state(db,'a',now+3)).visitorEvent.stage,0);
 assert.equal((await solve(db,'a','visitor','wanderer',now+3)).status,409);
 assert.equal((await find(db,'a','history',now+3)).body.message,'Nothing unusual here.');
 await find(db,'a','free-agency',now+3);await find(db,'a','history',now+3);
 assert.equal((await solve(db,'a','visitor','wanderer',now+48*HOUR+2)).status,409);
 assert.equal((await state(db,'a',now+48*HOUR+2)).visitorEvent,null);
 assert.equal((await state(db,'a')).collection.length,0);
 assert.equal((await changeDiscoveryEvent(db,{action:'launch',eventId:'unknown',generation:0,confirm:true},now)).status,400);
});

test('ordinary players can complete the same two permanent discoveries independently, even after the owner completed both',async()=>{
 const {db}=expandedFixture();
 for(const u of ['a','b']){
  const before=await state(db,u);assert.equal(before.collection.length,0);
  assert.match((await inspect(db,u,'home')).body.message,/A thin seam/);
  assert.match((await inspect(db,u,'stats')).body.message,/A second fragment/);
  assert.equal((await solve(db,u,'layer','strata')).status,200);
  assert.equal((await state(db,u)).lostTrail.stage,0);
  for(const place of ['history','rosters','team'])assert.notEqual((await find(db,u,place)).body.message,'Nothing unusual here.');
  assert.equal((await solve(db,u,'lost-page','palimpsest')).status,200);
  assert.deepEqual((await state(db,u)).collection.map(r=>r.id),['layer','lost-page']);
 }
});

test('site-admin event previews show the same clues and rewards without launching or mutating discoveries',async()=>{
 const {db,raw}=expandedFixture();
 const before=await state(db,'a'),adminState=await discoveryState(db,'a',{admin:true,now});
 const anomaly=adminState.events.find(e=>e.id==='anomaly'),visitor=adminState.events.find(e=>e.id==='visitor');
 assert.equal(anomaly.active,false);assert.equal(visitor.active,false);
 assert.equal(anomaly.preview.steps.length,1);assert.equal(visitor.preview.steps.length,3);
 assert.equal(anomaly.preview.reward.name,'Anomaly imprint');assert.equal(visitor.preview.reward.mark,'visitor');
 assert.equal(visitor.preview.steps.at(-1).challenge,true);
 assert.deepEqual(await state(db,'a'),before);
 assert.equal(Object.hasOwn(before,'events'),false);
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM lamina_discovery_claims').get().n,0);
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM lamina_discovery_trails').get().n,0);
});

test('site-admin diagnostics exclude the viewing account, reveal no identities, and track independent stages',async()=>{
 const {db}=expandedFixture();
 await earnLayer(db,'a');await earnLayer(db,'b');
 await find(db,'b','history');
 await admin(db,'launch',0);await visitorAdmin(db,'launch',0);
 await solve(db,'b','anomaly','echo');
 await find(db,'b','free-agency');
 const report=(await discoveryState(db,'a',{admin:true,now})).otherAccountProgress;
 assert.deepEqual(report,{
  layer:{started:1,ready:1,claimed:1},anomaly:{attempted:1,claimed:1},
  lostPage:{started:1,ready:0,claimed:0},visitor:{started:1,ready:0,claimed:0},originCipher:{started:0,ready:0,claimed:0}
 });
 assert.equal(Object.hasOwn(await state(db,'b'),'otherAccountProgress'),false);
 await find(db,'b','rosters');await find(db,'b','team');
 assert.equal((await solve(db,'b','lost-page','palimpsest')).status,200);
 await find(db,'b','history');assert.equal((await solve(db,'b','visitor','wanderer')).status,200);
 const after=(await discoveryState(db,'a',{admin:true,now})).otherAccountProgress;
 assert.deepEqual(after.lostPage,{started:1,ready:1,claimed:1});
 assert.deepEqual(after.visitor,{started:1,ready:1,claimed:1});
 await visitorAdmin(db,'stop',1,now+1);await visitorAdmin(db,'launch',1,now+2);
 assert.deepEqual((await discoveryState(db,'a',{admin:true,now:now+3})).otherAccountProgress.visitor,{started:0,ready:0,claimed:1});
});

test('all four discovery paths work without D1 change metadata; retry limit remains enforced',async()=>{
 const {db,raw}=expandedFixture();
 // Simulate successful writes with no usable change counts.
 const prepare=db.prepare.bind(db);
 db.prepare=sql=>({bind(...args){const st=prepare(sql).bind(...args);return {...st,run:async()=>{await st.run();return {};}};}});
 for(const u of ['a','b']){
  await earnLayer(db,u);
  for(const place of ['history','rosters','team'])await find(db,u,place);
  assert.equal((await solve(db,u,'lost-page','palimpsest')).status,200);
 }
 assert.equal((await admin(db,'launch',0)).status,200);
 assert.equal((await visitorAdmin(db,'launch',0)).status,200);
 for(let i=0;i<5;i++)assert.equal((await solve(db,'b','anomaly','wrong')).status,422);
 assert.equal((await solve(db,'b','anomaly','echo')).status,429);
 assert.equal((await solve(db,'b','anomaly','echo',now+HOUR)).status,200);
 await find(db,'b','free-agency');await find(db,'b','history');
 assert.equal((await solve(db,'b','visitor','wanderer')).status,200);
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM lamina_discovery_claims WHERE user_id=?').get('b').n,4);
});

test('Origin Cipher requires both basic seals and one verified achievement of every ordinary rarity; all four stages are isolated and ordered',async()=>{
 const {db,raw}=expandedFixture();
 raw.exec(`CREATE TABLE battle_achievement_evaluations(league_id TEXT,season_id TEXT,source_id TEXT,source_data TEXT,fixture_week TEXT,fixture_home TEXT,fixture_away TEXT,awards TEXT);
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,data TEXT);
 CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);`);
 const fixtureData=JSON.stringify({settings:{fixture:{rounds:[{week:'1',matches:[{home:'One',away:'Two'}]}]}}});
 raw.prepare('INSERT INTO league_seasons VALUES(?,?,?)').run('s1','l1',fixtureData);
 raw.prepare('INSERT INTO league_seasons VALUES(?,?,?)').run('s2','l2',fixtureData);
 const award=(id,user,achievementId,league='l1',season='s1',verified=true)=>{
  const json=JSON.stringify([{coachId:'account:'+user,achievementId}]);
  raw.prepare('INSERT INTO battle_achievement_evaluations VALUES(?,?,?,?,?,?,?,?)').run(league,season,id,'original','1','One','Two',json);
  if(verified)raw.prepare('INSERT INTO league_replays VALUES(?,?,?,?)').run(league,season,id,'original');
 };
 const answer=(u,stage,answer,t=now)=>discoveryAction(db,u,{action:'origin-answer',stage,answer},t);
 for(const [id,tier] of [['r1','A04'],['r2','A02'],['r3','F02']])award(id,'a',tier);
 award('other','b','A01');award('fake','a','A01','l1','s1',false);
 assert.equal((await answer('a',0,'chinchou')).status,409);
 await earnLayer(db,'a');for(const place of ['history','rosters','team'])await find(db,'a',place);
 await solve(db,'a','lost-page','palimpsest');
 assert.equal(Object.hasOwn(await state(db,'a'),'originCipher'),false);
 award('real','a','A01','l2','s2');
 const opened=await state(db,'a');assert.equal(opened.originCipher.stage,0);
 assert.doesNotMatch(JSON.stringify(opened),/chinchou|plusle|lanturn|levitatevoltabsorblightningrod/i);
 assert.equal((await answer('b',0,'chinchou')).status,409);
 assert.equal((await answer('a',1,'plusle')).status,409);
 assert.equal((await answer('a',0,'wrong')).status,422);
 assert.deepEqual((await answer('a',0,'Chinchou')).body,{saved:true,completed:false});
 assert.equal((await state(db,'a')).originCipher.stage,1);
 raw.exec("UPDATE league_replays SET replay_data='replacement' WHERE replay_id='real'");
 assert.equal(Object.hasOwn(await state(db,'a'),'originCipher'),false);
 assert.equal((await answer('a',1,'plusle')).status,409);
 raw.exec("UPDATE league_replays SET replay_data='original' WHERE replay_id='real'");
 assert.equal((await answer('a',1,'Plusle')).status,200);
 assert.equal((await answer('a',2,'Lanturn')).status,200);
 assert.equal((await answer('a',3,'Levitate, Water Absorb, Lightning Rod')).status,422);
 assert.deepEqual((await answer('a',3,'Levitate, Volt Absorb, Lightning Rod')).body,{saved:true,completed:true});
 assert.equal((await answer('a',3,'Levitate, Volt Absorb, Lightning Rod')).body.alreadyOwned,true);
 assert.equal((await state(db,'a')).collection.at(-1).id,'origin-cipher');
 assert.equal(Object.hasOwn(await state(db,'a'),'originCipher'),false);
 assert.deepEqual((await state(db,'b')).collection,[]);
 const report=(await discoveryState(db,'b',{admin:true,now})).otherAccountProgress;
 assert.deepEqual(report.originCipher,{started:1,ready:1,claimed:1});
});

test('server gate rarities match the presentation catalogue',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {rarityGroups}=await import('../worker/lamina-achievement-rarity.mjs');
 const sandbox={};runInNewContext(readFileSync(new URL('../public/js/services/lamina-achievement-gallery.js',import.meta.url),'utf8'),sandbox);
 const gallery=sandbox.LaminaAchievementGallery;
 const source=readFileSync(new URL('../public/js/services/lamina-achievement-gallery.js',import.meta.url),'utf8');
 const displayGroups=JSON.parse(source.match(/const rarityGroups=Object.freeze\((\{[\s\S]*?\})\);/)[1]);
 assert.deepEqual(rarityGroups,displayGroups);
 for(const [tier,ids] of Object.entries(rarityGroups))for(const id of ids)assert.equal(gallery.rarity({id}),tier);
});

test('only the next permanent marker is available; consumed/future markers stay hidden across independent accounts',async()=>{
 const {db}=expandedFixture();
 const marks=(u='a',t=now)=>discoveryMarkState(db,u,{now:t});
 assert.deepEqual(await marks(),{ready:true,places:['home']});
 await inspect(db,'a','stats');assert.deepEqual((await marks()).places,['home']);
 await inspect(db,'a','home');assert.deepEqual((await marks()).places,['stats']);
 assert.deepEqual((await marks('b')).places,['home']);
 await inspect(db,'a','stats');assert.deepEqual((await marks()).places,[]);
 assert.equal((await solve(db,'a','layer','wrong')).status,422);assert.deepEqual((await marks()).places,[]);
 await solve(db,'a','layer','strata');assert.deepEqual((await marks()).places,['history']);
 await find(db,'a','team');assert.deepEqual((await marks()).places,['history']);
 await find(db,'a','history');assert.deepEqual((await marks()).places,['rosters']);
 await find(db,'a','rosters');assert.deepEqual((await marks()).places,['team']);
 await find(db,'a','team');assert.deepEqual((await marks()).places,[]);
 await solve(db,'a','lost-page','palimpsest');assert.deepEqual((await marks()).places,[]);
 assert.deepEqual((await marks('b')).places,['home']);
});

test('timed Visitor markers remain independent, ordered, de-duplicated and disappear at expiry',async()=>{
 const {db}=expandedFixture(),marks=(t=now)=>discoveryMarkState(db,'a',{now:t});
 await visitorAdmin(db,'launch',0);assert.deepEqual((await marks()).places,['home','free-agency']);
 await find(db,'a','free-agency');assert.deepEqual((await marks()).places,['home','history']);
 await earnLayer(db);assert.deepEqual((await marks()).places,['history']);
 await find(db,'a','history');assert.deepEqual((await marks()).places,['rosters']);
 await visitorAdmin(db,'stop',1,now+1);await visitorAdmin(db,'launch',1,now+2);
 assert.deepEqual((await marks(now+3)).places,['rosters','free-agency']);
 assert.deepEqual((await marks(now+48*HOUR+3)).places,['rosters']);
 assert.deepEqual(await discoveryMarkState(fixture(false).db,'a',{now}),{ready:false,places:[]});
 const old=fixture();await earnLayer(old.db);assert.deepEqual(await discoveryMarkState(old.db,'a',{now}),{ready:true,places:[]});
});
