import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {deriveVerifiedDurationAwards,publicReplayId,readCoachAwards,readPlayerAchievementCollection,readCelebrationEligibility} from '../worker/lamina-battle-achievements.mjs';
const parsed={players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p2:['Pikachu']},mons:{x:{side:'p2',species:'Pikachu',deaths:1}}};
const log='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|faint|p2a: Pikachu\n|win|A';
const input={leagueId:'league',id:'gen9-test-123',parsed,log,coaches:{p1:'account:old',p2:'account:new'}};
test('normal completed official result gives the historical winner one award',()=>{
 const r=deriveVerifiedDurationAwards(input);
 assert.equal(r.status,'evaluated');
 assert.equal(r.awards.length,1);
 assert.equal(r.awards[0].coachId,'account:old');
 assert.equal(r.awards[0].achievementId,'G04');
});
test('forfeit, unfinished roster, and conflicting stored winner are not awards',()=>{
 for(const x of [
 {...input,log:log.replace('|win|A','|message|B forfeited.\n|win|A')},
 {...input,log:log.replace('|faint|p2a: Pikachu\n','')},
 {...input,parsed:{...parsed,winner:'B'}},
 {...input,parsed:{...parsed,teamRoster:{p2:['Pikachu','Raichu']}}}
 ])assert.equal(deriveVerifiedDurationAwards(x).status,'unresolved');
});
test('private replay token is never part of an award identity',()=>{
 const privateId=input.id+'-'+'a'.repeat(31)+'pw';
 assert.equal(publicReplayId(privateId),input.id);
 assert.equal(deriveVerifiedDurationAwards({...input,id:privateId}).awards[0].replayId,input.id);
});

test('ledger reads are coach and league scoped; corrections and fixture deletion suppress stale awards',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec("CREATE TABLE leagues(id TEXT PRIMARY KEY); CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,name TEXT,data TEXT,status TEXT DEFAULT 'active'); CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT); CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);");
  sqlite.exec(readFileSync(new URL('../d1/009_battle_achievements.sql',import.meta.url),'utf8'));
  const snapshot=JSON.stringify({settings:{fixture:{rounds:[{week:1,matches:[{home:'A',away:'B'}]}]}}});
  sqlite.prepare('INSERT INTO leagues VALUES(?)').run('league');
  sqlite.prepare('INSERT INTO league_seasons(id,league_id,name,data) VALUES(?,?,?,?)').run('season','league','Season 1',snapshot);
  sqlite.prepare('INSERT INTO league_replays VALUES(?,?,?,?)').run('league','season',input.id,'original');
  const awards=JSON.stringify(deriveVerifiedDurationAwards(input).awards);
  sqlite.prepare('INSERT INTO battle_achievement_evaluations(league_id,replay_id,season_id,source_id,source_data,fixture_week,fixture_home,fixture_away,awards) VALUES(?,?,?,?,?,?,?,?,?)').run('league',input.id,'season',input.id,'original','1','A','B',awards);
  const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sqlite.prepare(q).all(...args)})})})};
  const count=async(l,u)=>(await readCoachAwards(db,l,u)).awards.length;
  assert.equal(await count('league','old'),1);
  assert.equal(await count('league','new'),0);
  assert.equal(await count('other','old'),0);
  // Legacy test evidence must never enter the public collection, including
  // secret definitions or eligibility for personal showcase favourites.
  sqlite.exec("CREATE TABLE historical_battle_achievement_evaluations(league_id TEXT,awards TEXT)");
  sqlite.prepare('INSERT INTO historical_battle_achievement_evaluations VALUES(?,?)').run('league',JSON.stringify([{achievementId:'S22',coachId:'account:old'}]));
  const projected=await readPlayerAchievementCollection(db,'league','old');
  assert.deepEqual(projected.awards.map(a=>a.achievementId),['G04']);
  assert.ok(!projected.definitions.some(r=>r.id==='S22'));
  const original=await readCelebrationEligibility(db,'league','old');
  assert.deepEqual(original.awards.map(a=>a.achievementId),['G04']);
  assert.deepEqual(original.definitions.map(d=>d.id),['G04']);
  assert.equal((await readCelebrationEligibility(db,'league','new')).awards.length,0);
  // The season in which live awards were introduced may eventually close.
  sqlite.exec("UPDATE league_seasons SET status='archived'");
  assert.equal((await readPlayerAchievementCollection(db,'league','old')).awards.length,1);
  assert.equal((await readPlayerAchievementCollection(db,'league','new')).awards.length,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM historical_battle_achievement_evaluations').get().n,1);
  sqlite.exec("UPDATE league_replays SET replay_data='changed'");
  assert.equal(await count('league','old'),0);
  assert.equal((await readCelebrationEligibility(db,'league','old')).awards.length,0);
  sqlite.exec("UPDATE league_replays SET replay_data='original'");
  assert.equal(await count('league','old'),1);
  sqlite.prepare('UPDATE league_seasons SET data=?').run(JSON.stringify({settings:{fixture:{rounds:[]}}}));
  assert.equal(await count('league','old'),0);
  sqlite.prepare('UPDATE league_seasons SET data=?').run(snapshot);
  sqlite.exec('DELETE FROM league_replays');
  assert.equal(await count('league','old'),0);
  // Museum claims are account-wide and independent of the replay ledger.
  sqlite.exec("CREATE TABLE lamina_discovery_claims(user_id TEXT,discovery_id TEXT,claimed_at INTEGER,PRIMARY KEY(user_id,discovery_id)); INSERT INTO lamina_discovery_claims VALUES ('old','layer',1800000000000)");
  const archive=await readPlayerAchievementCollection(db,'league','old');
  assert.deepEqual(archive.awards.map(a=>a.achievementId),['X01']);
  assert.equal(archive.definitions.find(r=>r.id==='X01').source,'discovery');
  const celebrations=await readCelebrationEligibility(db,'league','old');
  assert.deepEqual(celebrations.awards.map(a=>a.achievementId),['X01']);
  assert.equal(celebrations.definitions.find(d=>d.id==='X01').source,'discovery');
  assert.ok(!archive.definitions.some(r=>r.id==='X02'));
  assert.deepEqual((await readPlayerAchievementCollection(db,'other','old')).awards.map(a=>a.achievementId),['X01']);
  assert.equal((await readPlayerAchievementCollection(db,'league','new')).awards.length,0);
  assert.equal(await count('league','old'),0);
 }finally{sqlite.close();}
});

test('Showdown empty and repeated player announcements do not erase official identities',()=>{
 const amended=log.replace('|turn|1','|player|p1|A\n|player|p2|\n|player|p2|B\n|turn|1')+'\n|player|p1|\n|player|p2|';
 const r=deriveVerifiedDurationAwards({...input,log:amended});
 assert.equal(r.status,'evaluated');assert.equal(r.awards[0].coachId,'account:old');
 assert.equal(deriveVerifiedDurationAwards({...input,log:amended+'\n|player|p1|Other'}).status,'unresolved');
});

test('hidden team preview forms match only their explicitly allowed species family',()=>{
 for(const [preview,species] of [['Urshifu-*','Urshifu-Rapid-Strike'],['Greninja-*','Greninja'],['Silvally-*','Silvally-Fire']]){
 const p={...parsed,teamRoster:{p2:[preview]},mons:{x:{side:'p2',species,deaths:1}}};
 assert.equal(deriveVerifiedDurationAwards({...input,parsed:p}).status,'evaluated');
 assert.equal(deriveVerifiedDurationAwards({...input,parsed:{...p,mons:{x:{side:'p2',species:'Pikachu',deaths:1}}}}).status,'unresolved');
 }
});
test('losing roster exhausted before winner recoil on final turn is a normal win',()=>{
 const final=log.replace('|win|A','|-damage|p1a: A|0 fnt|[from] Recoil\n|faint|p1a: A\n|win|A');
 assert.equal(deriveVerifiedDurationAwards({...input,log:final}).status,'evaluated');
 assert.equal(deriveVerifiedDurationAwards({...input,log:final.replace('|win|A','|move|p1a: A|Tackle|p2a: Pikachu\n|win|A')}).status,'unresolved');
 assert.equal(deriveVerifiedDurationAwards({...input,log:final,parsed:{...parsed,teamRoster:{p2:['Pikachu','Raichu']}}}).status,'unresolved');
});
