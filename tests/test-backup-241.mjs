import test from 'node:test';import assert from 'node:assert/strict';import {verifyBackup} from '../tools/backup-verify-d1.mjs';
test('backup verification restores isolated SQL and verifies counts and references',()=>{
 const sql='CREATE TABLE parent(id TEXT PRIMARY KEY);CREATE TABLE child(id TEXT REFERENCES parent(id));INSERT INTO parent VALUES (\'p\');INSERT INTO child VALUES (\'p\');';
 assert.deepEqual(verifyBackup(sql,{requiredTables:['parent','child']}),{integrity:'ok',foreignKeyViolations:0,counts:{child:1,parent:1}});
 assert.throws(()=>verifyBackup(sql,{requiredTables:['missing']}),/lacks required tables/);
 assert.throws(()=>verifyBackup(sql+"INSERT INTO child VALUES ('absent');",{requiredTables:['parent']}),/foreign key violations/);
});
