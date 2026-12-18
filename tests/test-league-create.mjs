import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createLeague,handleOnboarding,submitJoin} from '../worker/lamina-onboarding.mjs';
import {loadPilotLeague} from '../worker/lamina-league.mjs';
const id=()=>crypto.randomUUID();
function fixture({migrate=true}={}){
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const p of ['001_staging_schema.sql','002_auth_pilot_schema.sql','004_account_access.sql',...(migrate?['008_league_permissions.sql']:[])])d.exec(readFileSync(new URL('../d1/'+p,import.meta.url),'utf8'));
 const owner=id(),other=id(),email='owner@example.test',otherEmail='other@example.test';
 for(const [u,e] of [[owner,email],[other,otherEmail]])d.prepare('INSERT INTO legacy_auth_users(id,email) VALUES (?,?)').run(u,e);
 const db={prepare(sql){return{bind(...args){return{sql,args,async first(){return d.prepare(sql).get(...args)||null},async all(){return{results:d.prepare(sql).all(...args)}}}}}},async batch(stmts){d.exec('BEGIN IMMEDIATE');try{const out=stmts.map(s=>(/^\s*SELECT\b/i.test(s.sql)?{results:d.prepare(s.sql).all(...s.args),meta:{changes:0}}:{meta:{changes:Number(d.prepare(s.sql).run(...s.args).changes)}}));d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}}};
 return {d,db,owner,other,email,otherEmail};
}
test('creation produces exactly one owner, audit, private invite and no implicit season',async()=>{
 const f=fixture();try{
 const p={requestId:id(),name:'  New   League ',description:'Test'};
 const r=await createLeague(f.db,f.owner,p);assert.equal(r.status,201);
 assert.match(r.body.joinCode,/^[0-9a-f]{32}$/);
 assert.equal(r.body.leagueName,'New League');
 assert.equal(f.d.prepare('SELECT role FROM league_members WHERE league_id=?').get(p.requestId).role,'owner');
 assert.equal(f.d.prepare('SELECT count(*) n FROM league_seasons').get().n,0);
 assert.equal(f.d.prepare("SELECT count(*) n FROM admin_logs WHERE action_type='league_created'").get().n,1);
 assert.equal((await loadPilotLeague(f.db,f.owner,f.email,p.requestId)).status,200);
 assert.equal((await loadPilotLeague(f.db,f.other,f.otherEmail,p.requestId)).status,404);
 assert.equal((await createLeague(f.db,f.owner,p)).body.joinCode,r.body.joinCode);
 assert.equal((await createLeague(f.db,f.owner,{...p,name:'Different'})).status,409);
 const conflict=await createLeague(f.db,f.other,p);assert.equal(conflict.status,409);assert.equal(conflict.body.joinCode,undefined);
 assert.equal((await submitJoin(f.db,f.other,r.body.joinCode,null)).status,200);
 assert.equal((await loadPilotLeague(f.db,f.other,f.otherEmail,p.requestId)).status,404);
 assert.deepEqual(f.d.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{f.d.close();}
});
test('creation fails closed on unmigrated roles and never leaves an orphan league',async()=>{
 const f=fixture({migrate:false});try{await assert.rejects(createLeague(f.db,f.owner,{requestId:id(),name:'New league'}));assert.equal(f.d.prepare('SELECT count(*) n FROM leagues').get().n,0);}finally{f.d.close();}
});
test('name validation, per-owner cap and signed-out route rejection',async()=>{
 const f=fixture();try{
 assert.equal((await createLeague(f.db,f.owner,{requestId:id(),name:' '})).status,400);
 for(let i=0;i<10;i++)assert.equal((await createLeague(f.db,f.owner,{requestId:id(),name:'League '+i})).status,201);
 assert.equal((await createLeague(f.db,f.owner,{requestId:id(),name:'One more'})).status,409);
 assert.equal((await createLeague(f.db,f.other,{requestId:id(),name:'Other league'})).status,201);
 const req=new Request('https://example.test/api/pilot/onboarding',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json'},body:JSON.stringify({action:'create',requestId:id(),name:'Invalid caller'})});
 const env={AUTH_DB:f.db,AUTH_PILOT_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true',LAMINA_REGISTRATION_ENABLED:'true'};
 assert.equal((await handleOnboarding(req,env,{},async()=>null)).status,401);
 }finally{f.d.close();}
});
