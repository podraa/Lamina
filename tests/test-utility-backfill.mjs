import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {utilityBackfillPlan,publicBackfillPlan,utilityBackfillBatch} from '../worker/lamina-utility-backfill.mjs';
import {auditUtility,matchesUtilityParticipants} from '../worker/lamina-utility-audit.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',U='admin',ID='gen9-test-123';
const record={week:'1',players:{p1:'Alice',p2:'Bob'},winner:'Alice',mons:{p1:{Mew:{kills:3}},p2:{Slowbro:{damage:22}}},hpFlow:{unknownEvents:0,rows:[]},luck:{p1:3,p2:-3},teamRoster:['Mew','Slowbro'],processedAt:'2026-01-01',parserVersionLabel:'2.41',custom:{preserve:['value',null]}};
const raw={id:ID,formatid:'gen9ou',log:['|player|p1|Alice','|player|p2|Bob','|gen|9','|gametype|singles','|poke|p1|Mew','|poke|p1|Corviknight','|poke|p2|Slowbro','|switch|p1a: Mew|Mew|100/100','|switch|p2a: Slowbro|Slowbro|100/100','|turn|1','|move|p1a: Mew|Stealth Rock|p2a: Slowbro','|-sidestart|p2: Bob|move: Stealth Rock','|turn|2','|move|p1a: Mew|U-turn|p2a: Slowbro','|-damage|p2a: Slowbro|50/100','|switch|p1a: Corviknight|Corviknight|100/100|[from] U-turn','|win|Alice'].join('\n')};
function setup(){
 const d=new DatabaseSync(':memory:');
 d.exec(`CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE leagues(id TEXT,name TEXT,status TEXT);
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,status TEXT,data TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE showdown_account_aliases(league_id TEXT,user_id TEXT,showdown_username TEXT);
 CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT,PRIMARY KEY(league_id,replay_id));
 CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT);`);
 const snapshot=JSON.stringify({settings:{fixture:{rounds:[{week:'1',matches:[{home:'Alpha Team',away:'Beta Team'}]}]}}});
 d.prepare('INSERT INTO site_admins VALUES (?,?,?)').run(U,'admin','active');
 for(const l of [A,B]){
  d.prepare('INSERT INTO leagues VALUES (?,?,?)').run(l,'Test','active');
  d.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?)').run('s',l,'Season','active',snapshot);
  for(const [id,team,alias] of [['a','Alpha Team','Alice'],['b','Beta Team','Bob']]){
   d.prepare('INSERT INTO league_members VALUES (?,?,?)').run(l,id,'active');
   d.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?)').run(l,id,id,'active');
   d.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(id,l,team,'active');
   d.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(l,'s',id,'participating');
   d.prepare('INSERT INTO showdown_account_aliases VALUES (?,?,?)').run(l,id,alias);
  }
 }
 const original=JSON.stringify(record,null,2);
 for(const l of [A,B])for(const table of ['league_replays','replays'])d.prepare('INSERT INTO '+table+' VALUES (?,?,?,?)').run(l,'s',ID,original);
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}},async run(){if(/^\s*SELECT\b/i.test(q))return{results:d.prepare(q).all(...a),meta:{changes:0}};const r=d.prepare(q).run(...a);return{results:[],meta:{changes:r.changes}};}}}}}};
 db.batch=async stmts=>{d.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 const stored=(table='league_replays',league=A)=>d.prepare('SELECT replay_data FROM '+table+' WHERE league_id=? AND replay_id=?').get(league,ID).replay_data;
 const plan=async()=>{const r=await utilityBackfillPlan(db,U,A,'s');assert.equal(r.status,200);return publicBackfillPlan(r.body);};
 const batch=(action,items,options={},payload={})=>utilityBackfillBatch(db,U,{league:A,season:'s',action,items,confirm:true,...payload},{loadRaw:async()=>raw,writesEnabled:true,...options});
 const preview=async()=>{const p=await plan();assert.equal(p.missing,1);const {token}=p.entries[0];const r=await batch('audit',[{token}]);assert.equal(r.status,200);assert.equal(r.body.results[0].status,'ready');return r.body.results[0];};
 return {d,db,original,stored,plan,batch,preview};
}
test('independent count and participant checks reconcile direct protocol',()=>{
 const a=auditUtility(raw);assert.equal(a.ok,true);assert.equal(a.counts.completedPivots,1);assert.equal(a.counts.hazardsSet,1);
 assert.equal(matchesUtilityParticipants(raw,record),true);
 assert.equal(matchesUtilityParticipants(raw,{...record,winner:'Bob'}),false);
 assert.equal(matchesUtilityParticipants({...raw,log:raw.log+'\n|player|p1|Other'},record),false);
});
test('audit is read only; additive apply preserves every field and other scope',async()=>{
 const f=setup(),p=await f.plan();assert.equal(p.eligible,1);assert.equal(p.missing,1);assert.ok(!JSON.stringify(p).includes(ID));assert.ok(!JSON.stringify(p).includes('Alice'));
 const r=await f.preview();assert.ok(!('sidecar' in r));assert.equal(f.stored(),f.original);
 const item={token:r.token,proof:r.proof};const applied=await f.batch('apply',[item]);
 assert.equal(applied.body.results[0].status,'saved');assert.equal(applied.body.results[0].protectedFieldsVerified,true);
 const updated=JSON.parse(f.stored());assert.equal(updated.utilityEvidence.version,2);delete updated.utilityEvidence;assert.deepEqual(updated,record);
 assert.equal(f.stored('replays'),f.original);assert.equal(f.stored('league_replays',B),f.original);assert.equal(f.d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,1);
 assert.equal((await f.plan()).existing,1);assert.equal((await f.batch('apply',[item])).body.results[0].status,'existing');
});
test('site-admin, explicit confirmation, write gate and scope enforced',async()=>{
 const f=setup(),r=await f.preview(),item={token:r.token,proof:r.proof};
 assert.equal((await utilityBackfillPlan(f.db,'a',A,'s')).status,403);
 assert.equal((await f.batch('apply',[item],{writesEnabled:false})).status,423);
 assert.equal((await f.batch('apply',[item],{},{confirm:false})).status,423);
 assert.equal((await f.batch('apply',[item],{},{league:B})).status,409);
 assert.equal((await f.batch('audit',Array(5).fill({token:r.token}))).status,400);
 assert.equal(f.stored(),f.original);
});
test('stale proof and exact byte compare-and-swap reject altered record or raw log',async()=>{
 const f=setup(),r=await f.preview(),item={token:r.token,proof:r.proof};
 const result=await f.batch('apply',[item],{loadRaw:async()=>({...raw,log:raw.log+'\n|message|new'})});assert.equal(result.body.results[0].status,'conflict');
 const replacement=JSON.stringify({...record,custom:'new'});
 const race=await f.batch('apply',[item],{loadRaw:async()=>{f.d.prepare('UPDATE league_replays SET replay_data=? WHERE league_id=?').run(replacement,A);return raw;}});
 assert.equal(race.body.results[0].status,'conflict');assert.equal(f.stored(),replacement);assert.equal(f.d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,0);
});
test('revoked admin or changed active season stops write after raw fetch',async()=>{
 for(const q of ["UPDATE site_admins SET status='removed'","UPDATE league_seasons SET status='archived'"]){
  const f=setup(),r=await f.preview(),result=await f.batch('apply',[{token:r.token,proof:r.proof}],{loadRaw:async()=>{f.d.exec(q);return raw;}});
  assert.equal(result.body.results[0].status,'conflict');assert.equal(f.stored(),f.original);
 }
});
test('bad raw identity, unavailable log, conflicting stores and duplicate fixtures do not write',async()=>{
 const f=setup(),p=await f.plan(),item={token:p.entries[0].token};
 for(const [loadRaw,status] of [[async()=>({...raw,id:'gen9-test-other'}),'rejected'],[async()=>({...raw,log:raw.log.replace('|win|Alice','|win|Bob')}),'rejected'],[async()=>{throw Error('private secret')},'unavailable']]){
  const r=await f.batch('audit',[item],{loadRaw});assert.equal(r.body.results[0].status,status);assert.ok(!JSON.stringify(r).includes('private secret'));
 }
 f.d.prepare('INSERT INTO replays VALUES (?,?,?,?)').run(A,'s','gen9-test-456',f.original);
 assert.equal((await f.plan()).eligible,0);
 f.d.prepare('UPDATE replays SET replay_data=? WHERE league_id=? AND replay_id=?').run(JSON.stringify({...record,winner:'Bob'}),A,ID);
 assert.equal((await utilityBackfillPlan(f.db,U,A,'s')).status,409);assert.equal(f.stored(),f.original);
});
test('D1 batch verifies persisted audit marker and replay rather than changes metadata',async()=>{
 const f=setup(),r=await f.preview(),originalBatch=f.db.batch;
 // D1 may return zero, omit change counts, or return numeric strings.
 f.db.batch=async statements=>(await originalBatch(statements)).map((x,i)=>({...x,meta:i===0?{}:{changes:0},results:x.results.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,String(v)])))}));
 const applied=await f.batch('apply',[{token:r.token,proof:r.proof}]);
 assert.equal(applied.body.results[0].status,'saved');
 assert.equal(f.d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,1);
 assert.ok(JSON.parse(f.stored()).utilityEvidence);
});
test('transaction rollback on storage failure leaves no orphan audit marker',async()=>{
 const f=setup(),r=await f.preview();
 f.d.exec("CREATE TRIGGER reject_replay_update BEFORE UPDATE ON league_replays BEGIN SELECT RAISE(ABORT,'test failure'); END;");
 const applied=await f.batch('apply',[{token:r.token,proof:r.proof}]);
 assert.equal(applied.body.results[0].reason,'write_transaction_failed');
 assert.equal(f.d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,0);
 assert.equal(f.stored(),f.original);
});
