import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {discoveryAction,discoveryState,discoveryMarkState} from '../worker/lamina-discovery-state.mjs';
import {spiritPuzzle,SPIRIT_ID,SPIRIT_SEALS,spiritOwnership} from '../worker/lamina-spirit-covenant.mjs';
import {linkTargets,archiveState,validAnswer,publicBoard,casebook,SPIRIT_STORY_VERSION} from '../worker/lamina-spirit-puzzles.mjs';
import {loadPreferences,savePreferences,loadSocialHub} from '../worker/lamina-preferences.mjs';
const now=1800000000000,HOUR=3600000;
function fixture(){
 const raw=new DatabaseSync(':memory:');raw.exec(`CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);
 INSERT INTO legacy_auth_users VALUES ('a','a@test'),('b','b@test'),('c','c@test');
 CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO leagues VALUES ('l1','One','active'),('l2','Two','active');
 CREATE TABLE league_members(user_id TEXT,league_id TEXT,role TEXT,status TEXT,member_type TEXT);
 INSERT INTO league_members VALUES ('a','l1','player','active','player'),('b','l1','player','active','player'),('c','l2','player','active','player');
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);
 INSERT INTO franchises VALUES ('f1','l1','A','active'),('f2','l1','B','active'),('f3','l2','C','active');
 CREATE TABLE franchise_assignments(user_id TEXT,league_id TEXT,franchise_id TEXT,status TEXT,assigned_at TEXT);
 INSERT INTO franchise_assignments VALUES ('a','l1','f1','active','1'),('b','l1','f2','active','1'),('c','l2','f3','active','1');
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT,season_key TEXT);
 CREATE TABLE league_season_memberships(user_id TEXT,league_id TEXT,season_id TEXT,status TEXT);
 INSERT INTO league_season_memberships VALUES ('a','l1','s1','participating'),('b','l1','s1','participating'),('c','l2','s2','participating');
 CREATE TABLE league_member_preferences(league_id TEXT,user_id TEXT,signature_pokemon TEXT);
 CREATE TABLE match_prep_layouts(user_id TEXT PRIMARY KEY,layout TEXT,updated_at TEXT);
 CREATE TABLE battle_achievement_evaluations(league_id TEXT,season_id TEXT,source_id TEXT,source_data TEXT,fixture_week TEXT,fixture_home TEXT,fixture_away TEXT,awards TEXT);
 CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE draft_picks(league_id TEXT,season_id TEXT,pick_number INTEGER,team TEXT,mon_name TEXT,reverted_at TEXT);
 INSERT INTO draft_picks VALUES ('l1','s1',1,'A','Milotic',NULL),('l1','s1',3,'A','Lucario',NULL),('l1','s1',5,'A','Alakazam',NULL),('l1','s1',2,'B','Gengar',NULL),('l2','s2',1,'C','Magikarp',NULL);`);
 const snapshot=JSON.stringify({settings:{rosters:{A:['Milotic','Lucario','Alakazam'],B:['Gengar']},fixture:{rounds:[{week:'1',matches:[{home:'A',away:'B'}]}]}}});
 raw.prepare("INSERT INTO league_seasons VALUES('s1','l1','Season 1','active',?,'1','1','1')").run(snapshot);
 raw.prepare("INSERT INTO league_seasons VALUES('s2','l2','Season 2','active',?,'1','1','2')").run(JSON.stringify({settings:{rosters:{C:[]}}}));
 for(const f of ['013_lamina_discovery_progression.sql','014_lamina_archive_trails.sql','015_lamina_spirit_covenant.sql'])raw.exec(readFileSync(new URL('../d1/'+f,import.meta.url),'utf8'));
 const db={async batch(statements){raw.exec('BEGIN');try{const results=[];for(const st of statements)results.push(await st.all());raw.exec('COMMIT');return results;}catch(e){raw.exec('ROLLBACK');throw e;}},prepare(sql){return {bind(...args){const st=raw.prepare(sql);return {first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)})};}};}};
 const claim=(u,id)=>raw.prepare('INSERT INTO lamina_discovery_claims VALUES(?,?,?)').run(u,id,now);
 function award(u,id,i,verified=true){const replay=u+i;raw.prepare('INSERT INTO battle_achievement_evaluations VALUES(?,?,?,?,?,?,?,?)').run('l1','s1',replay,'original','1','A','B',JSON.stringify([{coachId:'account:'+u,achievementId:id}]));if(verified)raw.prepare('INSERT INTO league_replays VALUES(?,?,?,?)').run('l1','s1',replay,'original');}
 function eligible(u){claim(u,'layer');claim(u,'lost-page');['A04','A02','F02','A01'].forEach((id,i)=>award(u,id,i));}
 const start=u=>discoveryAction(db,u,{action:'spirit-start'},now);
 const solve=(u,stage,answer,t=now)=>discoveryAction(db,u,{action:'spirit-answer',stage,answer},t);
 const locate=async(u,stage,place,t=now)=>{
  const snapshot=JSON.parse(raw.prepare('SELECT snapshot FROM lamina_spirit_quests WHERE user_id=?').get(u).snapshot);
  const targets=linkTargets(snapshot,stage);
  if(place!==spiritPuzzle(snapshot,stage).place)return discoveryAction(db,u,{action:'spirit-inspect',stage,place,record:'wrong',proof:'opening'},t);
  let result;for(const x of targets){result=await discoveryAction(db,u,{action:'spirit-inspect',stage,...x},t);if(result.status!==200)return result;}return result;
 };
 const load=(u,l='l1')=>loadPreferences(db,u,u+'@test',l);
 const save=(u,p,l='l1')=>savePreferences(db,u,u+'@test',l,p);
 return {db,raw,claim,award,eligible,start,solve,locate,load,save};
}
test('13 ordered stages freeze only the coach’s own published picks; claims are account scoped and permanent',async()=>{
 const {db,raw,eligible,start,solve,locate,load,save}=fixture();
 assert.equal((await start('a')).status,409);assert.equal((await discoveryMarkState(db,'a',{now})).spirit,undefined);assert.equal((await discoveryState(db,'a',{now})).spirit,undefined);assert.equal((await save('a',{theme:'threefold-spirit'})).status,403);
 eligible('a');eligible('b');
 assert.equal((await discoveryState(db,'a',{now})).spirit.available,true);
 assert.equal((await start('a')).status,200);assert.equal((await start('b')).status,200);
 const row=u=>raw.prepare('SELECT stage,snapshot FROM lamina_spirit_quests WHERE user_id=?').get(u);
 const a=JSON.parse(row('a').snapshot),b=JSON.parse(row('b').snapshot);
 assert.deepEqual(new Set(a.anchors.map(x=>x.name)),new Set(['Milotic','Lucario','Alakazam']));assert(a.anchors.every(x=>x.source==='draft'));
 assert(b.anchors.every(x=>x.source==='catalogue'));assert.notDeepEqual(a,b);
 assert.equal((await start('a')).body.alreadyStarted,true);
 raw.exec("UPDATE draft_picks SET mon_name='Ditto' WHERE team='A'");
 assert.deepEqual(JSON.parse(row('a').snapshot),a);
 const first=await discoveryState(db,'a',{now});assert.equal(first.spirit.stage,0);assert(!Object.hasOwn(first.spirit,'answer'));assert(!Object.hasOwn(first.spirit,'hint'));assert.equal(first.spirit.found,false);assert.equal((await discoveryMarkState(db,'a',{now})).spirit.stage,0);assert.equal(Object.hasOwn((await discoveryMarkState(db,'a',{now})).spirit,'place'),false);
 assert.equal((await solve('a',1,{wrong:'x'})).status,409);
 assert.equal((await solve('a',0,{wrong:'x'})).status,409);assert.equal((await locate('a',0,'home')).status,422);assert.equal((await locate('a',0,spiritPuzzle(a,0).place)).status,200);assert.equal((await solve('a',0,{wrong:'x'})).status,422);
 for(let i=0;i<13;i++){
  const p=spiritPuzzle(a,i);assert.equal((await locate('a',i,p.place,now+i)).status,200);const found=(await discoveryState(db,'a',{now})).spirit;assert.equal(found.found,true);assert.equal(found.title,p.title);assert.equal(Object.hasOwn(found,'answer'),false);assert.equal(Object.hasOwn((await discoveryMarkState(db,'a',{now})),'spirit'),false);const r=await solve('a',i,p.answer,now+i);assert.equal(r.status,200,JSON.stringify(r));assert.equal(row('a').stage,i+1);
  if(i===3){assert.deepEqual((await spiritOwnership(db,'a')).titles,['acuity-title']);assert.equal((await save('a',{spiritTitle:'acuity-title'})).status,200);assert.equal((await save('a',{spiritCrest:true})).status,403);}
 }
 assert.equal((await solve('a',12,spiritPuzzle(a,12).answer)).body.alreadyOwned,true);
 assert.equal(raw.prepare("SELECT COUNT(*) n FROM lamina_discovery_claims WHERE user_id='a' AND discovery_id=?").get(SPIRIT_ID).n,1);
 const completed=await discoveryState(db,'a',{now});assert.equal(completed.spirit.completed,true);assert.deepEqual(completed.spirit.anchors,a.anchors.map(x=>x.name));assert(SPIRIT_SEALS.every(id=>completed.collection.some(c=>c.id===id)));
 assert.equal((await spiritOwnership(db,'b')).final,false);
 assert.equal((await load('a')).body.spirit.unlocked,true);
 const allThemes=['threefold-spirit','threefold-spirit-amethyst','threefold-spirit-jade'];
 assert.equal((await load('a')).body.spirit.firstVictor,true);
 assert.equal((await load('a')).body.spirit.themeChoiceRequired,false);
 assert.equal((await save('a',{theme:'threefold-spirit'})).status,200);
 assert.equal((await save('b',{spiritThemeChoice:'threefold-spirit'})).status,403);
 assert.equal((await save('a',{spiritThemeChoice:'threefold-spirit'})).status,200);
 assert.equal((await save('a',{spiritThemeChoice:'threefold-spirit-jade'})).status,200);
 assert.equal((await save('a',{theme:'threefold-spirit-jade'})).status,200);
 assert.equal((await save('a',{themeFavorites:allThemes})).status,200);
 assert.equal((await save('a',{themeRecent:allThemes})).status,200);
 assert.equal((await save('a',{theme:'snowfall'})).status,200);
 assert.equal((await load('a')).body.spirit.themeChoice,null);
 assert.deepEqual((await load('a')).body.spirit.allowedThemes,allThemes);
 for(const p of [{theme:'threefold-spirit'},{spiritCrest:true},{spiritBanner:true},{spiritTitle:'guardian-title'}])assert.equal((await save('a',p)).status,200);
 const publicBefore=(await load('b')).body.spiritPublic;assert.deepEqual(publicBefore,[{franchiseId:'f1',title:'guardian-title',crest:true,banner:true}]);
 assert.equal((await load('c','l2')).body.spiritPublic,undefined);
 assert.equal((await save('a',{spiritShareAnchors:true})).status,200);
 assert.deepEqual((await load('b')).body.spiritPublic[0].anchors,a.anchors.map(x=>x.name));
 assert.equal((await save('a',{spiritCrest:false})).status,200);
 assert.equal((await load('b')).body.spiritPublic[0].crest,false);
 assert.equal((await load('a')).body.theme,'threefold-spirit');
 raw.exec("UPDATE league_season_memberships SET status='sitting_out' WHERE user_id='a'");
 assert.equal((await load('b')).body.spiritPublic,undefined);
 raw.exec("DELETE FROM league_replays WHERE replay_id='a3'");
 assert.equal((await discoveryState(db,'a',{now})).spirit.completed,true);
});
test('eligibility, throttling and account mismatch are enforced without affecting legacy claims',async()=>{
 const {db,raw,claim,award,start,solve,locate,save,load}=fixture();
 claim('a','layer');claim('a','lost-page');claim('a','origin-cipher');
 ['A04','A02','F02'].forEach((id,i)=>award('a',id,i));award('a','A01',3,false);
 assert.equal((await start('a')).status,409);
 assert.equal((await load('a')).body.lakeGuardianUnlocked,true);
 assert.equal((await save('a',{spiritTitle:'guardian-title'})).status,403);
 assert.equal((await save('a',{themeFavorites:['threefold-spirit']})).status,403);
 raw.prepare('INSERT INTO league_replays VALUES(?,?,?,?)').run('l1','s1','a3','original');
 assert.equal((await start('a')).status,200);
 assert.equal((await locate('a',0,'history')).status,200);
 for(let i=0;i<5;i++)assert.equal((await solve('a',0,{wrong:'x'})).status,422);
 const limited=await solve('a',0,spiritPuzzle(JSON.parse(raw.prepare('SELECT snapshot FROM lamina_spirit_quests WHERE user_id=?').get('a').snapshot),0).answer);assert.equal(limited.status,429);assert.match(limited.body.error,/minute/);
 assert.equal((await solve('a',0,spiritPuzzle(JSON.parse(raw.prepare('SELECT snapshot FROM lamina_spirit_quests WHERE user_id=?').get('a').snapshot),0).answer,now+300000)).status,200);
 raw.exec("DELETE FROM league_replays WHERE replay_id='a3'");
 assert.equal((await solve('a',1,{wrong:'x'},now+HOUR)).status,409);
 raw.exec("INSERT INTO match_prep_layouts VALUES('b','{\"laminaPreferences\":{\"theme\":\"threefold-spirit\",\"spiritCrest\":true,\"spiritBanner\":true,\"spiritTitle\":\"guardian-title\",\"themeFavorites\":[\"threefold-spirit\"]}}','1')");
 const b=(await load('b')).body;assert.equal(b.theme,null);assert.deepEqual(b.themeFavorites,[]);assert.equal(b.spirit,undefined);assert.equal(b.spiritPublic,undefined);
});
test('optional migration not installed preserves the legacy discovery system',async()=>{
 const {db,raw,eligible,start}=fixture();eligible('a');raw.exec('DROP TABLE lamina_spirit_quests');
 const s=await discoveryState(db,'a',{now});assert.equal(s.spirit,undefined);assert.equal(s.originCipher.stage,0);assert.equal((await start('a')).status,503);
});

test('administrator sandbox verifies every real puzzle rule in both scenarios and never persists progress',async()=>{
 const {spiritPreview,spiritAdminStatus}=await import('../worker/lamina-spirit-covenant.mjs');
 const {db,raw}=fixture();
 assert.deepEqual(await spiritAdminStatus(db,'a'),{simulation:true,migrationReady:true,eligible:false,earned:false,adminGrant:false});
 for(const mode of ['catalogue','draft']){
  const start=spiritPreview({action:'spirit-preview-start',mode});
  assert.equal(start.status,200);const {snapshot,state,sampleDraft}=start.body;
  assert.equal(state.stage,0);assert.equal(Object.hasOwn(state,'answer'),false);
  assert(snapshot.anchors.every(a=>a.source===mode));assert.equal(!!sampleDraft,mode==='draft');
  assert.equal(spiritPreview({action:'spirit-preview-answer',snapshot,stage:0,answer:'wrong'}).status,409);
  for(let stage=0;stage<13;stage++){
   const rule=spiritPuzzle(snapshot,stage);assert.equal(spiritPreview({action:'spirit-preview-locate',snapshot,stage,place:'not-a-place'}).status,422);let found={body:{snapshot}};for(const [i,x] of linkTargets(snapshot,stage).entries()){found=spiritPreview({action:'spirit-preview-locate',snapshot:found.body.snapshot,stage,...x});assert.equal(found.status,200);if(i<linkTargets(snapshot,stage).length-1)assert.equal(found.body.state.found,false);}assert.equal(found.body.state.found,true);assert.equal(Object.hasOwn(found.body.state,'answer'),false);const response=spiritPreview({action:'spirit-preview-answer',snapshot:found.body.snapshot,stage,answer:rule.answer});
   assert.equal(response.status,200);
   if(stage===12)assert.equal(response.body.state.completed,true);
   else assert.equal(response.body.state.stage,stage+1);
   if([3,7,11,12].includes(stage))assert.equal(response.body.reward.id,stage===12?SPIRIT_ID:SPIRIT_SEALS[(stage-3)/4]);
   assert.equal(Object.hasOwn(response.body.state,'answer'),false);
  }
  assert.equal(spiritPreview({action:'spirit-preview-skip',snapshot,stage:0}).body.state.stage,1);
 }
 for(const table of ['lamina_spirit_quests','lamina_discovery_claims','lamina_discovery_attempts','match_prep_layouts'])assert.equal(raw.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
 raw.exec('DROP TABLE lamina_spirit_quests');assert.equal((await spiritAdminStatus(db,'a')).migrationReady,false);
});

test('self-grant is super-admin-only, confirmed, account-bound, separate from titles and awards, and safely reversible',async()=>{
 const {handleDiscoveries}=await import('../worker/lamina-discoveries.mjs');
 const {readDiscoveryAchievements}=await import('../worker/lamina-discovery-achievements.mjs');
 const {SPIRIT_ADMIN_GRANT}=await import('../worker/lamina-spirit-covenant.mjs');
 const {db,raw,eligible,start,solve,locate}=fixture();
 const load=(u,l='l1')=>loadPreferences(db,u,u+'@lamina.test',l);
 const save=(u,p,l='l1')=>savePreferences(db,u,u+'@lamina.test',l,p);
 raw.exec(`UPDATE legacy_auth_users SET email=id||'@lamina.test';
 CREATE TABLE "user"(id TEXT,email TEXT);INSERT INTO "user" SELECT id,email FROM legacy_auth_users;
 CREATE TABLE "account"("userId" TEXT,"providerId" TEXT,"accountId" TEXT);INSERT INTO "account" SELECT id,'credential',id FROM legacy_auth_users;
 CREATE TABLE lamina_account_access(user_id TEXT,status TEXT);INSERT INTO lamina_account_access VALUES ('a','active'),('b','active'),('c','active');
 CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);INSERT INTO site_admins VALUES ('a','super_admin','active'),('b','admin','active');`);
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true'};
 const call=(id,p,options={})=>handleDiscoveries(new Request('https://lamina.test/api/pilot/'+(options.ordinary?'':'admin/')+'discoveries',{method:'POST',headers:{origin:options.origin||'https://lamina.test','content-type':'application/json',...(options.expected?{'x-lamina-expected-account':options.expected}:{})},body:JSON.stringify(p)}),env,null,async()=>id?{session:{id:'session'},user:{id,email:id+'@lamina.test'}}:null);
 const action={action:'spirit-admin-grant',confirm:true,enabled:true};
 assert.equal((await call(null,action)).status,401);
 assert.equal((await call('c',action)).status,403);
 assert.equal((await call('b',action)).status,403);
 assert.equal((await call('a',action,{ordinary:true})).status,400);
 assert.equal((await call('a',action,{expected:'b'})).status,409);
 assert.equal((await call('a',action,{origin:'https://other.test'})).status,403);
 assert.equal((await call('a',{...action,userId:'b'})).status,400);
 assert.equal((await call('a',{...action,confirm:false})).status,400);
 assert.equal((await call('c',{action:'spirit-preview-start',mode:'catalogue'})).status,403);
 assert.equal((await call('b',{action:'spirit-preview-start',mode:'catalogue'})).status,200);
 assert.equal((await call('a',action)).status,200);
 assert.equal((await call('a',action)).status,200);
 assert.equal(raw.prepare('SELECT COUNT(*) n FROM lamina_discovery_claims WHERE discovery_id=?').get(SPIRIT_ADMIN_GRANT).n,1);
 assert.equal((await load('a')).body.spirit.adminGranted,true);
 assert.equal((await save('a',{spiritThemeChoice:'threefold-spirit-jade'})).status,403);
 assert.equal((await save('a',{theme:'threefold-spirit-amethyst'})).status,200);
 assert.equal((await save('a',{theme:'threefold-spirit-jade'})).status,200);
 assert.deepEqual((await load('a')).body.spirit.titles,[]);
 assert.equal((await load('b')).body.spirit,undefined);
 assert.equal((await save('a',{theme:'threefold-spirit'})).status,200);
 assert.equal((await save('a',{spiritCrest:true})).status,200);
 assert.equal((await save('a',{spiritBanner:true})).status,200);
 assert.equal((await save('a',{spiritTitle:'guardian-title'})).status,403);
 assert.equal((await save('a',{spiritShareAnchors:true})).status,403);
 assert.deepEqual((await readDiscoveryAchievements(db,'a')).awards,[]);
 assert.deepEqual((await discoveryState(db,'a',{now})).collection,[]);
 assert.equal((await start('a')).status,409);
 assert.equal((await load('b')).body.spiritPublic[0].adminGranted,true);
 assert.equal((await load('b')).body.spiritPublic[0].crest,true);
 assert.equal((await call('a',{...action,enabled:false})).status,200);
 assert.equal((await load('a')).body.theme,null);
 assert.equal((await load('a')).body.spirit,undefined);
 assert.equal((await load('b')).body.spiritPublic,undefined);
 assert.equal((await save('a',{spiritCrest:true})).status,403);
 assert.equal((await call('a',action)).status,200);
 eligible('a');assert.equal((await start('a')).status,200);
 const snapshot=JSON.parse(raw.prepare('SELECT snapshot FROM lamina_spirit_quests WHERE user_id=?').get('a').snapshot);
 for(let stage=0;stage<13;stage++){const q=spiritPuzzle(snapshot,stage);assert.equal((await locate('a',stage,q.place)).status,200);assert.equal((await solve('a',stage,q.answer)).status,200);}
 assert.equal((await call('a',{...action,enabled:false})).status,200);
 assert.equal((await load('a')).body.spirit.unlocked,true);
 assert.equal((await load('a')).body.spirit.adminGranted,undefined);
 assert((await readDiscoveryAchievements(db,'a')).awards.some(a=>a.achievementId==='X07'));
 assert.equal((await load('a')).body.theme,'threefold-spirit');
 assert.equal((await load('a')).body.spirit.firstVictor,true);
 assert.equal((await load('a')).body.spirit.themeChoiceRequired,false);
 assert.equal((await save('a',{spiritThemeChoice:'threefold-spirit-jade'})).status,200);
 assert.equal((await load('a')).body.theme,'threefold-spirit-jade');
});

test('existing in-progress snapshots keep earned stages and old throttles do not block the redesigned companion clue',async()=>{
 const {db,raw,eligible,start,solve,locate}=fixture();eligible('a');await start('a');
 const s=JSON.parse(raw.prepare('SELECT snapshot FROM lamina_spirit_quests WHERE user_id=?').get('a').snapshot);
 raw.prepare('UPDATE lamina_spirit_quests SET stage=2,snapshot=? WHERE user_id=?').run(JSON.stringify({...s,storyVersion:4,foundStage:2,linkStage:2,linkParts:[0]}),'a');
 assert.equal((await discoveryState(db,'a',{now})).spirit.found,false);
 raw.prepare('INSERT INTO lamina_discovery_attempts VALUES(?,?,?,?)').run('a',SPIRIT_ID+':2',Math.floor(now/HOUR),5);
 const q=spiritPuzzle(s,2);assert.equal(q.kind,'board');assert(q.fields.some(f=>f.options?.some(o=>o.label.includes(s.anchors[0].name))));
 assert.equal((await solve('a',2,q.answer)).status,409);
 assert.equal((await locate('a',2,q.place)).status,200);
 assert.equal((await solve('a',2,q.answer)).status,200);
 assert.equal(raw.prepare('SELECT stage FROM lamina_spirit_quests WHERE user_id=?').get('a').stage,3);
});

test('social gallery includes sitting-out members, verifies equipped rewards and pins, and keeps private state within the account',async()=>{
 const {db,raw,claim,save}=fixture();
 raw.exec("CREATE TABLE profiles(id TEXT PRIMARY KEY,username TEXT); INSERT INTO profiles VALUES ('a','Alpha'),('b','Beta'),('c','Gamma'); CREATE TABLE lamina_release_spotlight(singleton INTEGER,generation INTEGER); INSERT INTO lamina_release_spotlight VALUES (1,1); UPDATE league_season_memberships SET status='sitting_out' WHERE user_id='a';");
 claim('a','layer');claim('a',SPIRIT_ID);claim('a','origin-cipher');claim('c','anomaly');
 for(const patch of [{spiritCrest:true},{spiritBanner:true},{spiritTitle:'guardian-title'},{lakeGuardian:true}])assert.equal((await save('a',patch)).status,200);
 const read=async()=>{const r=await loadSocialHub(db,'b','b@test','l1');assert.equal(r.status,200);assert.equal(r.body.readOnly,true);return r.body.profiles;};
 let group=await read();assert.deepEqual(group.map(p=>p.name),['Beta','Alpha']);
 assert.equal(group[1].firstVictor,true);assert.equal(group[0].firstVictor,undefined);assert.equal(group[1].spirit.crest,true);assert.equal(group[1].spirit.banner,true);assert.equal(group[1].spirit.anchors,undefined);assert.equal(group[1].museumShared,true);assert(group[1].museum.some(x=>x.id===SPIRIT_ID));assert(group[1].museum.some(x=>x.id==='layer'));assert.equal(group[0].museumShared,true);assert.deepEqual(group[0].museum,[]);
 assert.equal((await loadSocialHub(db,'c','c@test','l1')).status,404);
 const p=JSON.parse(raw.prepare("SELECT layout FROM match_prep_layouts WHERE user_id='a'").get().layout);
 p.laminaPreferences.leagues={l1:{achievementShowcase:['X01','X03','X07'],watchlist:['not public']}};
 raw.prepare("UPDATE match_prep_layouts SET layout=? WHERE user_id='a'").run(JSON.stringify(p));
 raw.prepare("INSERT INTO match_prep_layouts VALUES('b',?,'1')").run(JSON.stringify({laminaPreferences:{spiritCrest:true,spiritBanner:true,spiritTitle:'guardian-title',lakeGuardian:true,leagues:{l1:{achievementShowcase:['X07'],shareMuseum:true}}}}));
 assert.equal((await save('a',{shareMuseum:true})).status,200);
 group=await read();assert.equal(group[0].spirit,null);assert.equal(group[0].lakeGuardian,false);assert.deepEqual(group[0].showcase,[]);
 assert.deepEqual(group[1].showcase.map(x=>x.id),['X01','X07']);assert.equal(group[1].museumShared,true);assert(group[1].museum.some(x=>x.id===SPIRIT_ID));assert(group[1].museum.some(x=>x.id==='layer'));assert(group[1].museum.every(x=>Object.keys(x).every(k=>['id','name','kind','mark'].includes(k))));
 assert(!/a@test|b@test|not public|watchlist|snapshot|claimedAt|userId/.test(JSON.stringify(group)));
 assert.equal((await save('a',{shareMuseum:false})).status,200);group=await read();assert.equal(group[1].museumShared,false);assert.deepEqual(group[1].museum,[]);assert.equal(group[0].museumShared,true);assert.equal((await save('a',{shareMuseum:true})).status,200);assert((await read())[1].museum.some(x=>x.id===SPIRIT_ID));
});

test('all Pokémon research boards validate complete answers, preserve order and keep future sources and solutions private',()=>{
 const variants=[{source:'draft',league:'SBL',season:'16',franchise:'Example'}, {source:'catalogue'}];
 for(const variant of variants){
  const anchors=[{name:'Lucario',number:448,letter:1},{name:'Milotic',number:350,letter:1},{name:'Shedinja',number:292,letter:1}].map(x=>({...x,...variant}));
  for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
   const snapshot={storyVersion:SPIRIT_STORY_VERSION,offset:3,anchors:order.map(i=>anchors[i])};
   for(let stage=0;stage<13;stage++){
    const q=spiritPuzzle(snapshot,stage),pub=publicBoard(q);
    assert(!Object.hasOwn(pub,'answer'));assert(!Object.hasOwn(pub,'lesson'));assert(pub.fields.every(f=>f.type==='text'&&!Object.hasOwn(f,'options')));
    assert.equal(casebook(snapshot,stage).length,stage+1);
    assert(validAnswer(snapshot,stage,q.answer));
    assert(!validAnswer(snapshot,stage,{...q.answer,extra:true}));
    for(const f of q.fields){
     const answer=q.answer[f.id],values=f.options.map(o=>o.value);
     assert(['select','multi','sequence'].includes(f.type));
     assert((Array.isArray(answer)?answer:[answer]).every(v=>values.includes(v)));
     const wrong=f.type==='select'?values.find(v=>v!==answer):f.type==='multi'?answer.slice(1):[...answer].reverse();
     assert(!validAnswer(snapshot,stage,{...q.answer,[f.id]:wrong}));
     if(f.type==='multi')assert(validAnswer(snapshot,stage,{...q.answer,[f.id]:[...answer].reverse()}));
    }
   }
  }
 }
});

test('public coach profiles allow only safe customization and automatically display imported championships',async()=>{
 const {db,raw,save,load}=fixture();
 raw.exec(`CREATE TABLE profiles(id TEXT PRIMARY KEY,username TEXT); INSERT INTO profiles VALUES ('a','Alpha'),('b','Beta'),('c','Gamma');
 CREATE TABLE lamina_release_spotlight(singleton INTEGER,generation INTEGER); INSERT INTO lamina_release_spotlight VALUES (1,1);
 CREATE TABLE sbl_legacy_seasons(id TEXT,league_id TEXT,name TEXT,season_label TEXT,status TEXT);
 CREATE TABLE sbl_season_frozen_snapshots(season_id TEXT,league_id TEXT,frozen_at TEXT,season_state TEXT,franchise_definitions TEXT,ownership_assignments TEXT);
 CREATE TABLE lamina_career_history_imports(league_id TEXT,season_ref TEXT,season_name TEXT,records TEXT,updated_at TEXT);
 `);
 raw.prepare('INSERT INTO lamina_career_history_imports VALUES(?,?,?,?,?)').run('l1','manual:season5','Season 5',JSON.stringify([{type:'champion',userId:'a',team:'Historic A'}]),'1');
 assert.equal((await save('a',{publicProfile:{headline:'Strategist',bio:'Welcome to my profile.',accent:'violet'}})).status,200);
 assert.equal((await save('a',{publicProfile:{headline:'x',bio:'x',accent:'bad'}})).status,400);
 assert.equal((await save('a',{publicProfile:{headline:'x',bio:'x',accent:'gold',championships:99}})).status,400);
 const data=(await loadSocialHub(db,'b','b@test','l1')).body.profiles;
 const a=data.find(p=>p.name==='Alpha'),b=data.find(p=>p.name==='Beta');
 assert.deepEqual(a.profile,{headline:'Strategist',bio:'Welcome to my profile.',accent:'violet'});
 assert.deepEqual(a.championships,[{season:'Season 5',franchise:'Historic A',imported:true}]);assert.deepEqual(b.championships,[]);
 const championProfile={headline:'Legacy',bio:'',accent:'gold',frame:'standard',banner:'champion-gilded'};
 for(const banner of ['champion-gilded','champion-platinum','champion-crimson','champion-season-5']){
  assert.equal((await save('a',{publicProfile:{...championProfile,banner}})).status,200);
  assert.equal((await save('b',{publicProfile:{...championProfile,banner}})).status,403);
 }
 assert.equal((await save('a',{publicProfile:{...championProfile,banner:'champion-season-6'}})).status,403);
 assert.equal((await save('a',{publicProfile:{...championProfile,banner:'champion-season-5'}})).status,200);
 assert.equal((await loadSocialHub(db,'b','b@test','l1')).body.profiles.find(p=>p.name==='Alpha').profile.banner,'champion-season-5');
 raw.exec("DELETE FROM lamina_career_history_imports WHERE league_id='l1'");
 assert.equal((await loadSocialHub(db,'b','b@test','l1')).body.profiles.find(p=>p.name==='Alpha').profile.banner,'auto');
 raw.prepare('INSERT INTO lamina_career_history_imports VALUES(?,?,?,?,?)').run('l1','manual:season5','Season 5',JSON.stringify([{type:'champion',userId:'a',team:'Historic A'}]),'1');
 assert.deepEqual((await load('a')).body.spirit.championships,a.championships);
 assert.deepEqual((await load('b')).body.spiritPublic.find(x=>x.franchiseId==='f1').championships,a.championships);
 assert.equal((await load('c','l2')).body.spiritPublic,undefined);
 assert.equal((await loadSocialHub(db,'c','c@test','l1')).status,404);
});

test('written answers accept capitalization, punctuation, and ordered lore events without exposing choices',()=>{
 const snapshot={storyVersion:SPIRIT_STORY_VERSION,offset:2,anchors:[{name:'Shedinja',number:292,source:'catalogue',letter:1},{name:'Lucario',number:448,source:'catalogue',letter:1},{name:'Milotic',number:350,source:'catalogue',letter:1}]};
 const first=spiritPuzzle(snapshot,0);assert(validAnswer(snapshot,0,{...first.answer,acuity:' U X I E '}));
 const companion=spiritPuzzle(snapshot,2);assert(validAnswer(snapshot,2,{...companion.answer,partner:'shedinja'}));
 const battle=spiritPuzzle(snapshot,9);assert(validAnswer(snapshot,9,{...battle.answer,lake:'Dark, Bug and Ghost',shell:'rock ghost flying dark fire'}));
 const chain=spiritPuzzle(snapshot,11),field=chain.fields.find(x=>x.type==='sequence');const letters=chain.answer.history.map(x=>String.fromCharCode(65+field.options.findIndex(o=>o.value===x))).join(', ');
 assert(validAnswer(snapshot,11,{...chain.answer,history:letters}));
 const archive=archiveState(snapshot,6);assert.equal(archive.notes.length,3);assert(!Object.hasOwn(archive,'records'));assert(archive.notes.every(n=>n.slot&&n.text&&n.stage===undefined));
 const a=linkTargets(snapshot,6)[0];const updated={...snapshot,linkStage:6,linkParts:[a.part]};assert.equal(archiveState(updated,6).notes.length,2);
});

test('profile banners are free or verified Covenant rewards; admin previews never certify completion',async()=>{
 const {db,raw,claim,save}=fixture();
 raw.exec("CREATE TABLE profiles(id TEXT PRIMARY KEY,username TEXT); INSERT INTO profiles VALUES ('a','Alpha'),('b','Beta'),('c','Gamma'); CREATE TABLE lamina_release_spotlight(singleton INTEGER,generation INTEGER); INSERT INTO lamina_release_spotlight VALUES (1,1);");
 const basic={headline:'Hello',bio:'A coach',accent:'blue',banner:'spectrum',frame:'standard'};
 const guardian={...basic,banner:'covenant-acuity',frame:'guardian'};
 assert.equal((await save('a',{publicProfile:basic})).status,200);
 assert.equal((await save('a',{publicProfile:{...basic,banner:'https://bad.example/image'}})).status,400);
 assert.equal((await save('a',{publicProfile:guardian})).status,403);
 assert.equal((await save('a',{publicProfile:{...basic,frame:'guardian'}})).status,403);
 const own=async(user='a')=>(await loadSocialHub(db,user,user+'@test','l1')).body.profiles.find(x=>x.own);
 assert.deepEqual((await own()).profile,basic);assert.equal((await own()).profileRewards,undefined);
 // Even a tampered storage row cannot display unearned cosmetic IDs.
 const row=JSON.parse(raw.prepare("SELECT layout FROM match_prep_layouts WHERE user_id='a'").get().layout);
 row.laminaPreferences.leagues.l1.publicProfile=guardian;
 raw.prepare("UPDATE match_prep_layouts SET layout=? WHERE user_id='a'").run(JSON.stringify(row));
 let entry=await own();assert.equal(entry.profile.banner,'auto');assert.equal(entry.profile.frame,'standard');assert.equal(entry.covenantHonor,undefined);
 claim('a',SPIRIT_ID);
 for(const banner of ['covenant-acuity','covenant-verity','covenant-valor'])assert.equal((await save('a',{publicProfile:{...guardian,banner}})).status,200);
 entry=await own();assert.equal(entry.profile.frame,'guardian');assert.equal(entry.covenantHonor,'earned');assert.deepEqual(entry.profileRewards,{guardian:true,adminIssued:false});
 const other=(await loadSocialHub(db,'b','b@test','l1')).body.profiles.find(x=>x.name==='Alpha');
 assert.equal(other.profileRewards,undefined);assert.equal(other.covenantHonor,'earned');
 claim('b','spirit-admin-cosmetics');
 assert.equal((await save('b',{publicProfile:guardian})).status,200);entry=await own('b');assert.equal(entry.covenantHonor,'admin');assert.equal(entry.profileRewards.adminIssued,true);
 raw.prepare("DELETE FROM lamina_discovery_claims WHERE user_id='b' AND discovery_id='spirit-admin-cosmetics'").run();
 entry=await own('b');assert.equal(entry.profile.banner,'auto');assert.equal(entry.profile.frame,'standard');assert.equal(entry.covenantHonor,undefined);
});

test('first victor is global, retrospective, tied by claim order, and never an administrative grant',async()=>{
 const {db,raw,claim,load,save}=fixture();
 const {SPIRIT_ADMIN_GRANT,firstSpiritVictor}=await import('../worker/lamina-spirit-covenant.mjs');
 claim('a',SPIRIT_ADMIN_GRANT);assert.equal(await firstSpiritVictor(db),null);assert.equal((await load('a')).body.spirit.firstVictor,undefined);
 claim('c',SPIRIT_ID);claim('b',SPIRIT_ID);
 raw.prepare('INSERT INTO match_prep_layouts VALUES(?,?,?)').run('c',JSON.stringify({laminaPreferences:{spiritThemeChoice:'threefold-spirit-amethyst',theme:'threefold-spirit-amethyst'}}),'1');
 assert.equal(await firstSpiritVictor(db),'c');
 assert.equal((await load('c','l2')).body.spirit.firstVictor,true);
 assert.equal((await load('c','l2')).body.spirit.themeChoice,null);
 assert.equal((await save('c',{theme:'threefold-spirit-jade'},'l2')).status,200);
 assert.equal((await load('b')).body.spirit.firstVictor,undefined);
 assert.equal((await load('b')).body.spirit.themeChoiceRequired,true);
 assert.equal((await save('b',{theme:'threefold-spirit-jade'})).status,403);
 assert.equal((await save('b',{spiritThemeChoice:'threefold-spirit'})).status,200);
 assert.equal((await save('b',{spiritThemeChoice:'threefold-spirit-jade'})).status,409);
 assert.equal((await save('b',{theme:'threefold-spirit-jade'})).status,403);
 assert.equal((await save('b',{themeFavorites:['threefold-spirit-amethyst']})).status,403);
 assert.deepEqual((await load('b')).body.spirit.allowedThemes,['threefold-spirit']);
});

test('Victor admin unlock is durable and account-scoped, never a route completion; cosmetics equip and publish only when owned',async()=>{
 const {db,raw,claim,load,save}=fixture();
 const {VICTOR_ADMIN_GRANT,victorOwnership}=await import('../worker/lamina-victor-rewards.mjs');
 raw.exec("CREATE TABLE site_admins(user_id TEXT PRIMARY KEY,role TEXT,status TEXT); INSERT INTO site_admins VALUES ('a','admin','active'),('c','super_admin','suspended'); CREATE TABLE profiles(id TEXT PRIMARY KEY,username TEXT); INSERT INTO profiles VALUES ('a','Alpha'),('b','Beta'),('c','Gamma'); CREATE TABLE lamina_release_spotlight(singleton INTEGER,generation INTEGER); INSERT INTO lamina_release_spotlight VALUES (1,1);");
 assert.equal((await save('b',{victorAdminUnlock:true})).status,403);
 assert.equal((await save('c',{victorAdminUnlock:true},'l2')).status,403);
 assert.equal((await save('a',{victorAdminUnlock:{accountId:'b'}})).status,400);
 assert.equal((await save('a',{theme:'victor-theme-truth'})).status,403);
 assert.equal((await save('a',{victorEquipSet:'truth'})).status,403);
 const mixed={crest:'truth',banner:'ideals',title:'mastery'};
 assert.equal((await save('a',{victorAppearance:mixed})).status,403);
 assert.equal((await save('a',{victorAdminUnlock:true})).status,200);
 assert.equal((await save('a',{victorAdminUnlock:true})).status,200);
 assert.deepEqual(raw.prepare('SELECT user_id,discovery_id FROM lamina_discovery_claims').all().map(x=>({...x})),[{user_id:'a',discovery_id:VICTOR_ADMIN_GRANT}]);
 assert.deepEqual((await victorOwnership(db,'a')).earned,[]);
 assert.equal((await load('b')).body.victorRewards,undefined);
 const themes=['victor-theme-truth','victor-theme-ideals','victor-theme-corruption'];
 assert.deepEqual((await load('a')).body.victorRewards.allowedThemes,themes);
 for(const theme of themes)assert.equal((await save('a',{theme})).status,200);
 assert.equal((await save('a',{themeFavorites:themes})).status,200);
 assert.equal((await save('a',{theme:'victor-preview-truth'})).status,403);
 assert.equal((await save('a',{victorEquipSet:'truth'})).status,200);
 let a=(await load('a')).body;assert.equal(a.theme,'victor-theme-truth');assert.deepEqual(a.victorRewards.equipped,{crest:'truth',banner:'truth',title:'truth'});
 assert.equal((await save('a',{victorEquipSet:'mastery'})).status,200);
 assert.equal((await load('a')).body.theme,'victor-theme-truth');
 assert.equal((await save('a',{victorAppearance:mixed})).status,200);
 assert.equal((await save('a',{victorAppearance:{crest:'bad',banner:null,title:null}})).status,400);
 const profile={headline:'Test',bio:'',accent:'slate',banner:'victor-banner-corruption',frame:'standard'};
 assert.equal((await save('a',{publicProfile:profile})).status,200);
 assert.equal((await save('b',{publicProfile:profile})).status,403);
 let other=(await loadSocialHub(db,'b','b@test','l1')).body.profiles.find(x=>x.name==='Alpha');
 assert.deepEqual(other.victor,mixed);assert.equal(other.victorRewards,undefined);assert.equal(other.profile.banner,'victor-banner-corruption');assert.equal(other.museum.filter(x=>x.mark.startsWith('victor-')).length,4);assert.equal(other.covenantHonor,undefined);assert.equal(other.showcase.length,0);
 assert.deepEqual((await load('b')).body.spiritPublic,[{franchiseId:'f1',victorCrest:'truth',victorTitle:'mastery'}]);
 assert.equal((await load('c','l2')).body.spiritPublic,undefined);
 assert.equal((await save('a',{shareMuseum:false})).status,200);
 other=(await loadSocialHub(db,'b','b@test','l1')).body.profiles.find(x=>x.name==='Alpha');assert.equal(other.museumShared,false);assert.deepEqual(other.museum,[]);
 raw.exec("UPDATE site_admins SET status='suspended' WHERE user_id='a'");
 assert.equal((await save('a',{victorAdminUnlock:true})).status,403);
 assert.equal((await save('a',{theme:'victor-theme-ideals'})).status,200);
 assert.deepEqual((await load('a')).body.victorRewards.equipped,mixed);
 // A manipulated preference row cannot counterfeit another account's ownership.
 raw.prepare('INSERT INTO match_prep_layouts VALUES(?,?,?)').run('b',JSON.stringify({laminaPreferences:{theme:'victor-theme-truth',themeFavorites:themes,victorAppearance:mixed,leagues:{l1:{publicProfile:profile}}}}),'now');
 let b=(await load('b')).body;assert.equal(b.theme,null);assert.deepEqual(b.themeFavorites,[]);assert.equal(b.victorRewards,undefined);
 let stranger=(await loadSocialHub(db,'a','a@test','l1')).body.profiles.find(x=>x.name==='Beta');assert.equal(stranger.victor,undefined);assert.equal(stranger.profile.banner,'auto');
 claim('b','victor-clear-truth');assert.deepEqual((await victorOwnership(db,'b')).owned,['truth']);assert.equal((await save('b',{victorEquipSet:'mastery'})).status,403);
 claim('b','victor-clear-ideals');claim('b','victor-clear-corruption');assert.deepEqual((await victorOwnership(db,'b')).earned,['truth','ideals','corruption','mastery']);
});
