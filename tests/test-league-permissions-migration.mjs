import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {changeLeagueAdmin,loadLeaguePermissions} from '../worker/lamina-league-permissions.mjs';
const sql=n=>readFileSync(new URL('../d1/'+n,import.meta.url),'utf8');
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(sql('001_staging_schema.sql'));
 db.exec(`CREATE TABLE "user"(id TEXT PRIMARY KEY,email TEXT);
 INSERT INTO legacy_auth_users(id,email) VALUES ('o','o@test.invalid'),('a','a@test.invalid'),('p','p@test.invalid'),('u','u@test.invalid'),('x','x@test.invalid');
 INSERT INTO "user" VALUES ('o','o@test.invalid'),('a','a@test.invalid'),('p','p@test.invalid'),('x','x@test.invalid');
 INSERT INTO leagues(id,name,created_by) VALUES ('l','League','o'),('other','Other','x');
 INSERT INTO league_members(id,league_id,user_id,role,status) VALUES ('1','l','o','commissioner','active'),('2','l','a','commissioner','active'),('3','l','p','player','active'),('4','l','u','commissioner','active'),('5','other','x','commissioner','active');`);
 return db;
}
function adapter(db){return {prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}},async batch(stmts){db.exec('BEGIN');try{const result=stmts.map(s=>s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};}
test('migration preserves membership and foreign keys; only one active owner',()=>{
 const db=fixture();try{
 const before=db.prepare('SELECT * FROM league_members ORDER BY id').all();
 db.exec(sql('008_league_permissions.sql'));
 const after=db.prepare('SELECT * FROM league_members ORDER BY id').all();
 assert.deepEqual(after.map(({role,...row})=>row),before.map(({role,...row})=>row));
 assert.deepEqual(after.map(r=>r.role),['owner','admin','player','admin','owner']);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.throws(()=>db.exec("UPDATE league_members SET role='owner' WHERE id='2'"));
 }finally{db.close();}
});
test('migration rejects legacy manager and missing creator membership',()=>{
 for(const mutation of ["UPDATE league_members SET role='manager' WHERE id='2'","UPDATE league_members SET status='removed' WHERE id='1'"]){
 const db=fixture();try{db.exec(mutation);db.exec('BEGIN');assert.throws(()=>db.exec(sql('008_league_permissions.sql')));db.exec('ROLLBACK');assert.equal(db.prepare('SELECT count(*) AS n FROM league_members').get().n,5);}finally{db.close();}
 }
});
test('owner-only grants, cross-league protection, unlinked revocation and audit',async()=>{
 const db=fixture();try{db.exec(sql('008_league_permissions.sql'));const d=adapter(db);
 assert.equal((await loadLeaguePermissions(d,'l','a')).status,403);
 assert.equal((await changeLeagueAdmin(d,'l','a','p','admin')).status,403);
 assert.equal((await changeLeagueAdmin(d,'l','x','p','admin')).status,403);
 assert.equal((await changeLeagueAdmin(d,'l','o','o','player')).status,400);
 assert.equal((await changeLeagueAdmin(d,'l','o','x','admin')).status,409);
 assert.equal((await changeLeagueAdmin(d,'l','o','p','admin')).status,200);
 assert.equal((await changeLeagueAdmin(d,'l','o','u','player')).status,200);
 assert.equal((await changeLeagueAdmin(d,'l','o','u','admin')).status,409);
 const result=await loadLeaguePermissions(d,'l','o');
 assert.equal(result.body.history.length,2);
 assert.equal(result.body.members.find(m=>m.userId==='u').role,'player');
 }finally{db.close();}
});
