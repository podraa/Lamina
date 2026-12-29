import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {replayId,fetchReplay,importReplay,loadReplayImport,handleReplayImport,replayWritesEnabled,resolveImportFixture,validStartDate,saveSeasonStart,manageReplay,reprocessReplayBatch} from '../worker/lamina-replay-import.mjs';
const A='11111111-1111-4111-8111-111111111111',U='22222222-2222-4222-8222-222222222222',V='33333333-3333-4333-8333-333333333333',E='pilot@example.test';
const source=readFileSync(new URL('../public/parser-v2.7.js',import.meta.url),'utf8'),sha=createHash('sha256').update(source).digest('hex');
const log=['|player|p1|Alpha','|player|p2|Beta','|poke|p1|Pikachu','|poke|p2|Eevee','|switch|p1a: Pika|Pikachu|100/100','|switch|p2a: Eev|Eevee|100/100','|turn|1','|move|p1a: Pika|Tackle|p2a: Eev','|-damage|p2a: Eev|0 fnt','|faint|p2a: Eev','|win|Alpha'].join('\n');
const fetcher=async()=>new Response(JSON.stringify({id:'gen9-test-123',formatid:'gen9ou',log}));
const payload={replay:'gen9-test-123',seasonId:'s',week:'1',home:'Alpha Team',away:'Beta Team'};
function fixture(){
 const d=new DatabaseSync(':memory:');
 d.exec(`CREATE TABLE legacy_auth_users(id TEXT,email TEXT);
 CREATE TABLE leagues(id TEXT,name TEXT,status TEXT NOT NULL DEFAULT 'active');
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);
 CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,season_key TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE profiles(id TEXT,username TEXT);
 CREATE TABLE showdown_account_aliases(id TEXT,league_id TEXT,user_id TEXT,showdown_username TEXT,username_key TEXT,created_by TEXT,UNIQUE(league_id,username_key));
 CREATE TABLE replay_parser_active(singleton INTEGER,parser_id TEXT);
 CREATE TABLE replay_parser_versions(id TEXT,version_label TEXT,sha256 TEXT,source_text TEXT,status TEXT);
 CREATE TABLE league_replays(league_id TEXT,replay_id TEXT,replay_data TEXT,season_id TEXT,PRIMARY KEY(league_id,replay_id));
 CREATE TABLE replays(league_id TEXT,replay_id TEXT,replay_data TEXT,season_id TEXT);`);
 d.prepare('INSERT INTO leagues(id,name) VALUES (?,?)').run(A,'Test');
 for(const [id,role,team,alias] of [[U,'commissioner','Alpha Team','Alpha'],[V,'coach','Beta Team','Beta']]){
  d.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(id,E);
  d.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(A,id,role,'active','player');
  d.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(id,A,team,'active');
  d.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(A,id,id,'active','2026-01-01');
  d.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(A,'s',id,'participating');
  d.prepare('INSERT INTO showdown_account_aliases(id,league_id,user_id,showdown_username) VALUES (?,?,?,?)').run(id,A,id,alias);
 }
 d.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run('s',A,'Season','s','active',JSON.stringify({settings:{fixture:{rounds:[{week:'1',matches:[{home:payload.home,away:payload.away}]}]}}}),'2026-01-01','2026-01-01');
 d.prepare('INSERT INTO replay_parser_active VALUES (?,?)').run(1,'p');
 d.prepare('INSERT INTO replay_parser_versions VALUES (?,?,?,?,?)').run('p','2.7',sha,source,'deployed');
 const db={prepare(q){return{bind(...a){return{async first(){return d.prepare(q).get(...a)||null},async all(){return{results:d.prepare(q).all(...a)}},async run(){return /^\s*SELECT\b/i.test(q)?{results:d.prepare(q).all(...a),meta:{changes:0}}:d.prepare(q).run(...a)}}}}}};
 d.exec('CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT)');
 db.batch=async stmts=>{d.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());d.exec('COMMIT');return out;}catch(e){d.exec('ROLLBACK');throw e;}};
 return {db,d};
}
test('only official replay URLs or IDs are accepted',async()=>{
 assert.equal(replayId('https://replay.pokemonshowdown.com/gen9-test-123'),'gen9-test-123');
 for(const x of ['https://example.com/gen9-test-123','https://replay.pokemonshowdown.com.evil.test/gen9-test-123','https://replay.pokemonshowdown.com/gen9-test-123?x=1','../secret','__state'])assert.equal(replayId(x),null);
 await assert.rejects(fetchReplay('gen9-test-123',async()=>new Response('x'.repeat(600000))));
});
test('authoritative parser imports official replay once with fixture week and provenance',async()=>{
 const {db,d}=fixture();
 const info=await loadReplayImport(db,U,E,A,true);
 assert.equal(info.body.writeAvailable,true);
 assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,201);
 const saved=JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data);
 assert.equal(saved.week,'1');assert.equal(saved.parserSourceSha256,sha);assert.equal(saved.winner,'Alpha');
 const duplicate=await importReplay(db,U,E,A,payload,fetcher);assert.equal(duplicate.status,200);assert.equal(duplicate.body.alreadyPresent,true);assert.equal(duplicate.body.saved,false);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,1);
});
test('wrong roles, stale season, unknown parser and unresolved aliases fail closed',async()=>{
 const {db,d}=fixture();
 assert.equal((await importReplay(db,V,E,A,payload,fetcher)).status,404);
 assert.equal((await importReplay(db,U,E,A,{...payload,seasonId:'old'},fetcher)).status,409);
 d.prepare('UPDATE replay_parser_versions SET sha256=?').run('bad');
 assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,423);
 d.prepare('UPDATE replay_parser_versions SET sha256=?').run(sha);
 d.prepare('DELETE FROM showdown_account_aliases WHERE user_id=?').run(V);
 assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,409);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,0);
});
test('default-off write gate does not query D1',async()=>{
 const request=new Request('https://example.test/api/pilot/replay-import/'+A,{method:'POST'});
 assert.equal((await handleReplayImport(request,{AUTH_PILOT_ENABLED:'true'},null,async()=>null)).status,423);
});

test('independent replay flag does not enable the general write gate and permits emergency stop',()=>{
 assert.equal(replayWritesEnabled({}),false);
 assert.equal(replayWritesEnabled({LAMINA_REPLAY_IMPORT_ENABLED:'true'}),true);
 assert.equal(replayWritesEnabled({LAMINA_WRITE_PILOT_ENABLED:'true'}),true);
 assert.equal(replayWritesEnabled({LAMINA_REPLAY_IMPORT_ENABLED:'false',LAMINA_WRITE_PILOT_ENABLED:'true'}),false);
});
test('independent activation still enforces login, origin and commissioner role',async()=>{
 const {db,d}=fixture(),env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:E,AUTH_DB:db,LAMINA_REPLAY_IMPORT_ENABLED:'true'};
 const url='https://example.test/api/pilot/replay-import/'+A;
 const session=id=>async()=>({session:{id:'s'},user:{id,email:E}});
 const get=async id=>handleReplayImport(new Request(url),env,null,session(id));
 const info=await get(U);assert.equal(info.status,200);assert.equal((await info.json()).writeAvailable,true);
 assert.equal((await get(V)).status,404);
 const post=origin=>new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(payload)});
 assert.equal((await handleReplayImport(post('https://evil.test'),env,null,session(U))).status,403);
 assert.equal((await handleReplayImport(post('https://example.test'),env,null,async()=>null)).status,401);
 assert.equal((await handleReplayImport(post('https://example.test'),env,null,session(V))).status,404);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,0);
});

test('link alone identifies fixture and saves; a second result cannot overwrite or duplicate it',async()=>{
 const {db,d}=fixture();
 const r=await importReplay(db,U,E,A,{replay:'https://replay.pokemonshowdown.com/gen9-test-123',seasonId:'s'},fetcher);
 assert.equal(r.status,201);assert.equal(r.body.home,'Alpha Team');assert.equal(r.body.week,'1');
 const second=await importReplay(db,U,E,A,{replay:'gen9-test-456',seasonId:'s'},async()=>new Response(JSON.stringify({id:'gen9-test-456',formatid:'gen9ou',log})));
 assert.equal(second.status,409);assert.match(second.body.error,/already has a replay/);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,1);
});
test('repeat opponents use configured Monday weeks or a deliberate override, not arbitrary match selection',()=>{
 const matches=[{week:'1',home:'Alpha',away:'Beta'},{week:'2',home:'Beta',away:'Alpha'}];
 assert.equal(resolveImportFixture(matches,'Alpha','Beta',{},{}).candidates.length,2);
 assert.equal(resolveImportFixture(matches,'Alpha','Beta',{uploadtime:Date.parse('2026-11-17')},{weekStartDate:'2026-11-09'}).match.week,'2');
 assert.equal(resolveImportFixture(matches,'Alpha','Beta',{}, {},[],'Week 1').match.week,'1');
 assert.ok(resolveImportFixture(matches,'Alpha','Other',{},{}).error);
});

test('private Showdown links fetch full id and accept authenticated base id response',async()=>{
 const {db,d}=fixture(),base='gen9-test-123',password='a'.repeat(31),id=base+'-'+password+'pw';
 const get=async(url,options)=>{
  assert.equal(url,'https://replay.pokemonshowdown.com/'+id+'.json');
  assert.equal(options.redirect,'manual');
  return new Response(JSON.stringify({id:base,password,private:1,formatid:'gen9ou',log}));
 };
 const raw=await fetchReplay(id,get);assert.equal(raw.id,base);assert.equal(Object.hasOwn(raw,'password'),false);
 const r=await importReplay(db,U,E,A,{replay:'https://replay.pokemonshowdown.com/'+id,seasonId:'s'},get);
 assert.equal(r.status,201);assert.equal(r.body.replayId,id);
 const row=d.prepare('SELECT replay_id,replay_data FROM league_replays').get();
 assert.equal(row.replay_id,id);assert.equal(JSON.parse(row.replay_data).id,id);assert.equal(Object.hasOwn(JSON.parse(row.replay_data),'password'),false);
 assert.equal((await importReplay(db,U,E,A,{replay:base,seasonId:'s'},fetcher)).status,409);
});
test('private replay identity validation rejects unrelated base IDs and mismatched credentials',async()=>{
 const base='gen9-test-123',password='a'.repeat(31),id=base+'-'+password+'pw';
 const response=(id,password)=>async()=>new Response(JSON.stringify({id,password,log}));
 await assert.rejects(fetchReplay(id,response('gen9-test-999',password)),e=>e.code==='ID_MISMATCH');
 await assert.rejects(fetchReplay(id,response(base,'b'.repeat(31))),e=>e.code==='PASSWORD_MISMATCH');
 await assert.rejects(fetchReplay(base,response(base,password)),e=>e.code==='PASSWORD_MISMATCH');
 await assert.rejects(fetchReplay(id,async()=>new Response('',{status:404})),e=>e.code==='HTTP_ERROR');
 await assert.rejects(fetchReplay(id,async()=>new Response('<html>bad</html>')),e=>e.code==='INVALID_RESPONSE');
});
test('fetch failures are actionable and do not include private credentials',async()=>{
 const {db,d}=fixture(),id='gen9-test-123-'+'a'.repeat(31)+'pw';
 const r=await importReplay(db,U,E,A,{replay:id,seasonId:'s'},async()=>new Response('',{status:404}));
 assert.equal(r.status,422);assert.equal(r.body.code,'HTTP_ERROR');assert.match(r.body.error,/404/);assert.ok(!r.body.error.includes(id));assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,0);
});

test('public replay fetch uses compatible manual redirect mode and refuses redirects',async()=>{
 let calls=0;
 const result=await fetchReplay('gen9-test-123',async(url,options)=>{
  calls++;assert.equal(options.redirect,'manual');
  assert.equal(url,'https://replay.pokemonshowdown.com/gen9-test-123.json');
  return new Response(JSON.stringify({id:'gen9-test-123',formatid:'gen9ou',log}));
 });
 assert.equal(result.id,'gen9-test-123');
 await assert.rejects(fetchReplay('gen9-test-123',async(url,options)=>{
  calls++;assert.equal(options.redirect,'manual');
  return new Response(null,{status:302,headers:{location:'https://example.invalid/private'}});
 }),e=>e.code==='REDIRECT_BLOCKED');
 assert.equal(calls,2);
});

test('explicit non-Monday season start uses exact seven-day intervals',()=>{const matches=[{week:'1',home:'Alpha',away:'Beta'},{week:'2',home:'Beta',away:'Alpha'}],settings={seasonStartDate:'2026-11-27'};assert.equal(validStartDate('2026-02-30'),false);assert.equal(resolveImportFixture(matches,'Alpha','Beta',{uploadtime:Date.parse('2026-12-03T23:59:59Z')},settings).match.week,'1');assert.equal(resolveImportFixture(matches,'Alpha','Beta',{uploadtime:Date.parse('2026-12-04T00:00:00Z')},settings).match.week,'2');assert.equal(resolveImportFixture(matches.slice(0,1),'Alpha','Beta',{uploadtime:Date.parse('2026-12-04')},settings).candidates.length,1);});

test('season start persists with audit and does not change existing replay assignments',async()=>{
 const {db,d}=fixture();
 assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,201);
 const before=d.prepare('SELECT replay_data FROM league_replays').get().replay_data;
 const body={seasonId:'s',startDate:'2026-11-27',previousStartDate:null};
 assert.equal((await saveSeasonStart(db,V,E,A,body)).status,404);
 assert.equal((await saveSeasonStart(db,U,E,A,{...body,startDate:'2026-02-30'})).status,400);
 assert.equal((await saveSeasonStart(db,U,E,A,body)).status,200);
 assert.equal((await loadReplayImport(db,U,E,A,true)).body.startDate,body.startDate);
 assert.equal((await saveSeasonStart(db,U,E,A,body)).status,409);
 assert.equal(d.prepare('SELECT replay_data FROM league_replays').get().replay_data,before);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,1);
});

test('normalized profile and imported team map restore aliases automatically before replay import',async()=>{
 const {db,d}=fixture();d.exec('DELETE FROM showdown_account_aliases');
 d.prepare('INSERT INTO profiles VALUES (?,?)').run(U,'Al_pha');
 const data=JSON.parse(d.prepare('SELECT data FROM league_seasons').get().data);data.teamMap={beta:'Beta Team'};d.prepare('UPDATE league_seasons SET data=?').run(JSON.stringify(data));
 const r=await importReplay(db,U,E,A,payload,fetcher);assert.equal(r.status,201,JSON.stringify(r.body));
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM showdown_account_aliases').get().n,2);
 assert.equal(d.prepare("SELECT COUNT(*) AS n FROM admin_logs WHERE action_type='showdown_alias_add'").get().n,1);
});
test('unrecorded participation is explained and not bypassed',async()=>{
 const {db,d}=fixture();d.prepare('DELETE FROM league_season_memberships WHERE user_id=?').run(V);
 const r=await importReplay(db,U,E,A,payload,fetcher);
 assert.equal(r.status,409);assert.equal(r.body.code,'MAPPING_REQUIRED');
 assert.ok(r.body.mappingIssues.some(x=>x.username==='Beta'&&x.status==='not_recorded'));
});

test('manual aliases are persisted, protected against normalized duplicates and scoped to admins',async()=>{const {db,d}=fixture();const {manageMapper,loadMapper}=await import('../worker/lamina-showdown-mapper.mjs');const p={seasonId:'s',operation:'add',userId:U,names:['New Alt','Another Alt']};assert.equal((await manageMapper(db,V,E,A,p)).status,404);assert.equal((await manageMapper(db,U,E,A,p)).status,200);assert.equal((await manageMapper(db,U,E,A,{...p,userId:V,names:['new_alt']})).status,409);const info=await loadMapper(db,U,E,A,true);assert.equal(info.body.aliases.length,4);const a=info.body.aliases.find(x=>x.username==='New Alt');assert.equal((await manageMapper(db,U,E,A,{seasonId:'s',operation:'remove',aliasId:a.id})).status,200);await importReplay(db,U,E,A,payload,fetcher);assert.equal((await manageMapper(db,U,E,A,{seasonId:'s',operation:'remove',aliasId:U})).status,409);});

test('manual replay week and deletion preserve parser data and enforce league roles',async()=>{
 const {db,d}=fixture();
 const data=JSON.parse(d.prepare('SELECT data FROM league_seasons').get().data);
 data.settings.fixture.rounds.push({week:'2',matches:[{home:payload.home,away:payload.away}]});
 d.prepare('UPDATE league_seasons SET data=?').run(JSON.stringify(data));
 assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,201);
 const before=JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data);
 const edit={action:'set-replay-week',seasonId:'s',replayId:'gen9-test-123',previousWeek:'1',previousOverride:true,week:'2'};
 assert.equal((await manageReplay(db,V,E,A,edit)).status,404);
 assert.equal((await manageReplay(db,U,E,A,edit)).status,200);
 const after=JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data);
 assert.deepEqual(after,{...before,week:'2',weekOverride:true});
 assert.equal((await manageReplay(db,U,E,A,edit)).status,409);
 assert.equal((await manageReplay(db,U,E,A,{...edit,action:'delete-replay',previousWeek:'2'})).status,200);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,0);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM admin_logs').get().n,2);
});

test('reprocess uses selected parser, preserves fixture and winner, rejects failed or stale operations',async()=>{
 const {db,d}=fixture();await importReplay(db,U,E,A,payload,fetcher);
 const old=JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data);
 const newer=readFileSync(new URL('../public/parser-v2.8.js',import.meta.url),'utf8'),hash=createHash('sha256').update(newer).digest('hex');
 d.prepare('INSERT INTO replay_parser_versions VALUES (?,?,?,?,?)').run('p2','2.8',hash,newer,'deployed');d.prepare('UPDATE replay_parser_active SET parser_id=?').run('p2');
 const request={action:'reprocess-replay',seasonId:'s',replayId:'gen9-test-123',previousWeek:'1',previousOverride:true,confirm:true,parserSha:hash};
 assert.equal((await manageReplay(db,V,E,A,request,fetcher)).status,404);
 assert.equal((await manageReplay(db,U,E,A,{...request,parserSha:sha},fetcher)).status,409);
 assert.equal((await manageReplay(db,U,E,A,request,async()=>new Response('',{status:404}))).status,422);
 assert.deepEqual(JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data),old);
 assert.equal((await manageReplay(db,U,E,A,request,async()=>new Response(JSON.stringify({id:'gen9-test-123',log:log.replace('|win|Alpha','|win|Beta')})))).status,409);
 const done=await manageReplay(db,U,E,A,request,fetcher);assert.equal(done.status,200,JSON.stringify(done.body));assert.equal(done.body.reprocessed,true);
 const updated=JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data);assert.equal(updated.parserVersionLabel,'2.8');assert.equal(updated.parserSourceSha256,hash);assert.equal(updated.week,old.week);assert.equal(updated.weekOverride,old.weekOverride);assert.equal(updated.winner,old.winner);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM admin_logs WHERE action_type='reprocess_replay'").get().n,1);
});

test('league replay validation is retired; no fetch, registry or replay changes',async()=>{
 const {db,d}=fixture();assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,201);
 const snapshot=()=>JSON.stringify({replays:d.prepare('SELECT * FROM league_replays').all(),legacy:d.prepare('SELECT * FROM replays').all(),seasons:d.prepare('SELECT * FROM league_seasons').all(),registry:d.prepare('SELECT * FROM replay_parser_active').all(),logs:d.prepare('SELECT * FROM admin_logs').all()});
 const before=snapshot();let calls=0;const get=async()=>{calls++;throw Error('must not fetch');};
 const request={action:'validate-replay',seasonId:'s',replayId:'gen9-test-123'};
 for(const user of [U,V])assert.equal((await manageReplay(db,user,E,A,request,get)).status,410);
 assert.equal(calls,0);assert.equal(snapshot(),before);
 const info=(await loadReplayImport(db,U,E,A,true)).body;assert.equal(info.reviewedParsers,undefined);
});

test('reprocessing verifies records despite misleading D1 change metadata',async()=>{const {db,d}=fixture();await importReplay(db,U,E,A,payload,fetcher);const batch=db.batch;db.batch=async stmts=>(await batch(stmts)).map(r=>({...r,meta:{changes:99}}));const request={action:'reprocess-replay',seasonId:'s',replayId:'gen9-test-123',previousWeek:'1',previousOverride:true,confirm:true,parserSha:sha};const done=await manageReplay(db,U,E,A,request,fetcher);assert.equal(done.status,200,JSON.stringify(done.body));assert.equal(JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data).parserSourceSha256,sha);assert.equal(d.prepare("SELECT COUNT(*) n FROM admin_logs WHERE action_type='reprocess_replay'").get().n,1);});
test('reprocessing detects concurrent replay edit before save without overwriting or auditing',async()=>{const {db,d}=fixture();await importReplay(db,U,E,A,payload,fetcher);const request={action:'reprocess-replay',seasonId:'s',replayId:'gen9-test-123',previousWeek:'1',previousOverride:true,confirm:true,parserSha:sha};const done=await manageReplay(db,U,E,A,request,async()=>{d.exec("UPDATE league_replays SET replay_data=json_set(replay_data,'$.externalEdit',1)");return fetcher();});assert.equal(done.status,409);assert.equal(done.body.code,'REPLAY_WRITE_CONFLICT');assert.equal(JSON.parse(d.prepare('SELECT replay_data FROM league_replays').get().replay_data).externalEdit,1);assert.equal(d.prepare("SELECT COUNT(*) n FROM admin_logs").get().n,0);});

test('bulk reprocessing pipelines fetches, commits serially, preserves metadata and isolates retrieval failure',async()=>{
 const {db,d}=fixture();assert.equal((await importReplay(db,U,E,A,payload,fetcher)).status,201);
 const original=d.prepare('SELECT replay_data FROM league_replays WHERE replay_id=?').get('gen9-test-123').replay_data;
 const ids=['gen9-test-123','gen9-test-124','gen9-test-125'];
 for(const id of ids.slice(1))d.prepare('INSERT INTO league_replays VALUES (?,?,?,?)').run(A,id,JSON.stringify({...JSON.parse(original),id,week:'2'}),'s');
 const items=ids.map((replayId,i)=>({replayId,previousWeek:i?'2':'1',previousOverride:true}));
 const request={action:'reprocess-batch',seasonId:'s',parserSha:sha,confirm:true,items};
 let concurrent=0,peak=0,calls=0;
 const get=async url=>{calls++;concurrent++;peak=Math.max(peak,concurrent);await new Promise(r=>setTimeout(r,10));concurrent--;const id=url.split('/').at(-1).replace('.json','');return id===ids[1]?new Response('',{status:404}):new Response(JSON.stringify({id,log}));};
 assert.equal((await reprocessReplayBatch(db,V,E,A,request,get)).status,404);
 assert.equal((await reprocessReplayBatch(db,U,E,A,{...request,items:[items[0],items[0]]},get)).status,400);
 assert.equal((await reprocessReplayBatch(db,U,E,A,{...request,items:[{...items[0],replayId:'gen9-test-999'}]},get)).status,409);
 assert.equal(calls,0);
 const done=await reprocessReplayBatch(db,U,E,A,request,get);
 assert.equal(done.status,200,JSON.stringify(done.body));assert.equal(done.body.batch,true);
 assert.deepEqual(done.body.results.map(x=>x.status),[200,422,200]);assert.equal(peak,3);assert.equal(calls,3);
 assert.equal(d.prepare("SELECT COUNT(*) n FROM admin_logs WHERE action_type='reprocess_replay'").get().n,2);
 for(const [i,id] of ids.entries()){const saved=JSON.parse(d.prepare('SELECT replay_data FROM league_replays WHERE replay_id=?').get(id).replay_data);assert.equal(saved.week,i?'2':'1');assert.equal(saved.weekOverride,true);assert.equal(saved.winner,'Alpha');assert.equal(saved.parserSourceSha256,sha);}
});
test('bulk retrieval detects concurrent edits and stops subsequent writes',async()=>{
 const {db,d}=fixture();await importReplay(db,U,E,A,payload,fetcher);
 const original=d.prepare('SELECT replay_data FROM league_replays').get().replay_data;
 d.prepare('INSERT INTO league_replays VALUES (?,?,?,?)').run(A,'gen9-test-124',original,'s');
 const request={seasonId:'s',parserSha:sha,confirm:true,items:['gen9-test-123','gen9-test-124'].map(replayId=>({replayId,previousWeek:'1',previousOverride:true}))};
 let changed=false;
 const done=await reprocessReplayBatch(db,U,E,A,request,async url=>{if(!changed){changed=true;d.exec("UPDATE league_replays SET replay_data=json_set(replay_data,'$.externalEdit',1) WHERE replay_id='gen9-test-123'");}return new Response(JSON.stringify({id:url.split('/').at(-1).replace('.json',''),log}));});
 assert.equal(done.status,200);assert.equal(done.body.stopped,true);assert.equal(done.body.results[0].status,409);assert.equal(done.body.results[1].skipped,true);
 assert.equal(JSON.parse(d.prepare("SELECT replay_data FROM league_replays WHERE replay_id='gen9-test-123'").get().replay_data).externalEdit,1);
 assert.equal(d.prepare("SELECT replay_data FROM league_replays WHERE replay_id='gen9-test-124'").get().replay_data,original);assert.equal(d.prepare('SELECT COUNT(*) n FROM admin_logs').get().n,0);
});

test('committed import and reprocess refresh real verified achievement ledger without duplicate awards',async()=>{
 const {db,d}=fixture();
 try{
  d.exec('CREATE UNIQUE INDEX achievement_test_leagues ON leagues(id); CREATE UNIQUE INDEX achievement_test_seasons ON league_seasons(id);');
  d.exec(readFileSync(new URL('../d1/009_battle_achievements.sql',import.meta.url),'utf8'));
  // Mirror D1 change metadata for the verified ledger upsert.
  const prepare=db.prepare.bind(db);
  db.prepare=q=>{const statement=prepare(q);return {bind(...args){const bound=statement.bind(...args);return {...bound,run:async()=>{const r=await bound.run();return {...r,meta:{...r.meta,changes:Number(r.meta?.changes??r.changes??0)}};}};}};};
  const get=async()=>new Response(JSON.stringify({id:'gen9-test-123',formatid:'gen9ou',log:'|gametype|singles\n'+log}));
  const {recordCurrentBattleAwards,readPlayerAchievementCollection}=await import('../worker/lamina-battle-achievements.mjs');
  const {afterReplayMutation,refreshReplayAchievements}=await import('../worker/lamina-achievement-lifecycle.mjs');
  const refresh=(db,league,ids)=>refreshReplayAchievements(db,league,ids,{record:(db,league,id)=>recordCurrentBattleAwards(db,league,id,{fetcher:get})});
  const imported=await importReplay(db,U,E,A,payload,get);assert.equal(imported.status,201,JSON.stringify(imported.body));
  let job;const response=await afterReplayMutation(db,A,payload,imported,{waitUntil:p=>{job=p;}},{refresh});assert.equal(response.body.achievementRefresh.status,'scheduled');
  const outcome=await job;assert.equal(outcome[0].status,'recorded',JSON.stringify(outcome));
  const first=(await readPlayerAchievementCollection(db,A,U)).awards;assert.ok(first.some(a=>a.achievementId==='G04'));
  assert.ok(!(await readPlayerAchievementCollection(db,A,V)).awards.some(a=>a.achievementId==='G04'));
  const request={action:'reprocess-replay',seasonId:'s',replayId:'gen9-test-123',previousWeek:'1',previousOverride:true,confirm:true,parserSha:sha};
  const result=await manageReplay(db,U,E,A,request,get);assert.equal(result.status,200,JSON.stringify(result.body));
  const refreshed=await afterReplayMutation(db,A,request,result,null,{refresh});assert.equal(refreshed.body.achievementRefresh.status,'recorded',JSON.stringify(refreshed.body.achievementRefresh));
  const second=(await readPlayerAchievementCollection(db,A,U)).awards;
  assert.deepEqual(second.map(a=>a.achievementId).sort(),first.map(a=>a.achievementId).sort());
  assert.equal(d.prepare('SELECT COUNT(*) n FROM battle_achievement_evaluations').get().n,1);
  assert.equal(new Set(second.map(a=>a.achievementId)).size,second.length);
 }finally{d.close();}
});


test('new replay imports confirm the exact persisted row despite unreliable D1 changes metadata',async()=>{
 const {db,d}=fixture(),batch=db.batch;
 db.batch=async stmts=>(await batch(stmts)).map(r=>({...r,meta:{changes:99}}));
 const result=await importReplay(db,U,E,A,payload,fetcher);
 assert.equal(result.status,201,JSON.stringify(result.body));assert.equal(result.body.saved,true);
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,1);
 const stored=d.prepare('SELECT replay_data FROM league_replays').get().replay_data;
 const duplicate=await importReplay(db,U,E,A,payload,()=>{throw Error('Existing replay must not be downloaded again');});
 assert.equal(duplicate.body.alreadyPresent,true);
 assert.equal(d.prepare('SELECT replay_data FROM league_replays').get().replay_data,stored);
 d.prepare('UPDATE league_replays SET season_id=?').run('historic');
 const historic=await importReplay(db,U,E,A,payload,fetcher);
 assert.equal(historic.status,409);assert.equal(historic.body.alreadyPresent,undefined);
});
test('import confirmation rejects a guarded write even when D1 reports misleading changes',async()=>{
 const {db,d}=fixture(),batch=db.batch;
 db.batch=async stmts=>{d.exec("UPDATE replay_parser_active SET parser_id='other'");return (await batch(stmts)).map(r=>({...r,meta:{changes:1}}));};
 const result=await importReplay(db,U,E,A,payload,fetcher);
 assert.equal(result.status,409);assert.equal(result.body.code,'REPLAY_WRITE_CONFLICT');
 assert.equal(d.prepare('SELECT COUNT(*) AS n FROM league_replays').get().n,0);
});
