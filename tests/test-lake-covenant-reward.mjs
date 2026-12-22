import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {loadPreferences,savePreferences} from '../worker/lamina-preferences.mjs';

function fixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);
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
 INSERT INTO league_seasons VALUES ('s1','l1','Season','active','{"settings":{"rosters":{"A":[],"B":[]}}}','1','1','1'),('s2','l2','Season','active','{"settings":{"rosters":{"C":[]}}}','1','1','1');
 CREATE TABLE league_season_memberships(user_id TEXT,league_id TEXT,season_id TEXT,status TEXT);
 INSERT INTO league_season_memberships VALUES ('a','l1','s1','participating'),('b','l1','s1','participating'),('c','l2','s2','participating');
 CREATE TABLE league_member_preferences(league_id TEXT,user_id TEXT,signature_pokemon TEXT);
 CREATE TABLE match_prep_layouts(user_id TEXT PRIMARY KEY,layout TEXT,updated_at TEXT);`);
 raw.exec(readFileSync(new URL('../d1/013_lamina_discovery_progression.sql',import.meta.url),'utf8'));
 const db={prepare(sql){return {bind(...args){return {first:async()=>raw.prepare(sql).get(...args)||null,all:async()=>({results:raw.prepare(sql).all(...args)})};}};}};
 return {raw,db};
}
test('lake reward is an earned, reversible, league-scoped public cosmetic with no effect on other preferences',async()=>{
 const {raw,db}=fixture();
 const load=(u,league='l1')=>loadPreferences(db,u,u+'@test',league);
 const equip=(u,v,league='l1')=>savePreferences(db,u,u+'@test',league,{lakeGuardian:v});
 assert.equal((await equip('b',true)).status,403);
 assert.equal(Object.hasOwn((await load('b')).body,'lakeGuardianUnlocked'),false);
 raw.prepare('INSERT INTO lamina_discovery_claims VALUES(?,?,?)').run('a','origin-cipher',1800000000000);
 assert.equal((await load('a')).body.lakeGuardianUnlocked,true);
 assert.equal((await load('a')).body.lakeGuardian,false);
 assert.equal((await savePreferences(db,'a','a@test','l1',{theme:'slate'})).status,200);
 assert.equal((await equip('a',true)).status,200);
 assert.equal((await load('a')).body.lakeGuardian,true);
 assert.equal((await load('a')).body.theme,'slate');
 assert.deepEqual((await load('b')).body.lakeGuardians,['f1']);
 assert.equal(Object.hasOwn((await load('c','l2')).body,'lakeGuardians'),false);
 assert.equal((await load('c','l1')).status,404);
 // A manipulated preference without a claim can never appear publicly.
 raw.prepare('INSERT INTO match_prep_layouts VALUES(?,?,?)').run('b','{"laminaPreferences":{"lakeGuardian":true}}','1');
 assert.deepEqual((await load('a')).body.lakeGuardians,['f1']);
 // Sitting-out or ambiguous assignments must not display public titles.
 raw.exec("UPDATE league_season_memberships SET status='sitting_out' WHERE user_id='a'");
 assert.equal(Object.hasOwn((await load('b')).body,'lakeGuardians'),false);
 raw.exec("UPDATE league_season_memberships SET status='participating' WHERE user_id='a'");
 assert.equal((await equip('a',false)).status,200);
 assert.equal((await load('a')).body.lakeGuardian,false);
 assert.equal(Object.hasOwn((await load('b')).body,'lakeGuardians'),false);
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM lamina_discovery_claims').get().n,1);
});
