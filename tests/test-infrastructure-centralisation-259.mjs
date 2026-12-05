import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {accountReadiness,classifyAccount} from '../worker/lamina-account-readiness.mjs';
import {replayReadiness,copyLegacyReplays} from '../worker/lamina-replay-reconciliation.mjs';
function database(){
 const sqlite=new DatabaseSync(':memory:');
 const db={prepare(sql){let args=[];const statement={bind(...v){args=v;return statement;},async all(){return {results:sqlite.prepare(sql).all(...args)};},async first(){return sqlite.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}};}};return statement;},
 async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 return {sqlite,db};
}
test('account readiness classifies reset-eligible, provisioned, revoked and manual review without exposing email',async()=>{
 const {sqlite,db}=database();
 sqlite.exec('CREATE TABLE legacy_auth_users(id TEXT,email TEXT);CREATE TABLE profiles(id TEXT,username TEXT,status TEXT,email TEXT);CREATE TABLE lamina_account_access(user_id TEXT,status TEXT);CREATE TABLE "user"(id TEXT,email TEXT);CREATE TABLE "account"("userId" TEXT,"accountId" TEXT,"providerId" TEXT,password TEXT);CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT);CREATE TABLE leagues(id TEXT,status TEXT);INSERT INTO leagues VALUES(\'L\',\'active\')');
 for(const id of ['ready','waiting','eligible','revoked','bad','collision']){
  const email=id+'@example.org';sqlite.prepare('INSERT INTO legacy_auth_users VALUES(?,?)').run(id,email);
  sqlite.prepare('INSERT INTO profiles VALUES(?,?,?,?)').run(id,id,id==='bad'?'rejected':'pending',email);
  sqlite.prepare('INSERT INTO league_members VALUES(?,\'L\',\'active\')').run(id);
 }
 sqlite.exec('INSERT INTO lamina_account_access VALUES(\'ready\',\'active\'),(\'waiting\',\'active\'),(\'revoked\',\'revoked\');INSERT INTO "user" VALUES(\'ready\',\'ready@example.org\'),(\'waiting\',\'waiting@example.org\'),(\'other\',\'collision@example.org\');INSERT INTO "account" VALUES(\'ready\',\'ready\',\'credential\',\'hash\'),(\'waiting\',\'waiting\',\'credential\',NULL)');
 assert.deepEqual(await accountReadiness(db),{ready:1,awaiting_password:1,self_service:1,revoked:1,manual_review:2});
 assert.equal(classifyAccount({eligible:1,email:'invalid'}),'manual_review');
 const detail=await accountReadiness(db,{includeExceptions:true});
 assert.equal(detail.exceptions.length,2);
 assert.equal(detail.exceptions[0].username,'bad');
 assert.ok(detail.exceptions[0].reasons.some(x=>x.includes('rejected')));
 assert.equal(detail.exceptions[1].username,'collision');
 assert.ok(detail.exceptions[1].reasons.some(x=>x.includes('conflicts')));
 assert.doesNotMatch(JSON.stringify(detail),/@example\.org|passwordHash|accountId/);
 sqlite.close();
});
function replayFixture(){
 const {sqlite,db}=database();
 sqlite.exec('CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);INSERT INTO site_admins VALUES(\'admin\',\'admin\',\'active\');CREATE TABLE league_seasons(id TEXT,league_id TEXT,status TEXT);INSERT INTO league_seasons VALUES(\'S\',\'L\',\'active\'),(\'Old\',\'L\',\'archived\');CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT,created_at TEXT,UNIQUE(league_id,replay_id));CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT,created_at TEXT,UNIQUE(league_id,replay_id));CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT);');
 const record=JSON.stringify({players:{p1:'A',p2:'B'},winner:'A',week:'1',mons:{m:{kills:1}},parserSourceSha256:'old'});
 const add=(table,id,season='S',data=record)=>sqlite.prepare('INSERT INTO '+table+' VALUES(?,?,?,?,?)').run('L',season,id,data,'2026-11-22');
 add('league_replays','new');add('replays','old');add('replays','archived','Old');add('replays','__sentinel');add('replays','both');add('league_replays','both');
 return {sqlite,db,add,record};
}
test('canonical-only replays are normal; legacy copies preserve exact payload and timestamp, audit and are idempotent',async()=>{
 const {sqlite,db,record}=replayFixture();
 assert.deepEqual(await replayReadiness(db),{primaryOnly:1,legacyOnly:1,copyable:1,invalid:0,scopeConflicts:0});
 assert.equal((await copyLegacyReplays(db,'not-admin')).status,403);
 const first=await copyLegacyReplays(db,'admin');assert.equal(first.status,200);assert.equal(first.body.copied,1);assert.equal(first.body.legacyOnly,0);
 assert.equal(sqlite.prepare("SELECT replay_data FROM league_replays WHERE replay_id='old'").get().replay_data,record);
 assert.equal(sqlite.prepare("SELECT created_at FROM league_replays WHERE replay_id='old'").get().created_at,'2026-11-22');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM replays').get().n,4);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM admin_logs').get().n,1);
 assert.equal((await copyLegacyReplays(db,'admin')).body.copied,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM admin_logs').get().n,1);sqlite.close();
});
test('malformed and cross-season records are not copied or overwritten',async()=>{
 const {sqlite,db,add}=replayFixture();add('replays','broken','S','not-json');add('replays','collision','S');add('league_replays','collision','Old');
 const p=await replayReadiness(db);assert.equal(p.invalid,1);assert.equal(p.scopeConflicts,1);
 assert.equal((await copyLegacyReplays(db,'admin')).status,409);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM league_replays WHERE replay_id='old'").get().n,0);sqlite.close();
});
