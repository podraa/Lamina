import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildDemoAnalytics,buildDemoSnapshot,publicDemoProjection,publicDemo,managePublicDemo} from '../worker/lamina-public-demo.mjs';
import worker from '../worker/index.mjs';
const league='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',season='33333333-3333-4333-8333-333333333333',otherSeason='44444444-4444-4444-8444-444444444444';
const secret='PRIVATE-BALLOT-NOTES-QUEUE-PASSWORD';
const input={
 league:'SBL',season:'Season 1',publishedAt:'2026-12-17T12:00:00.000Z',
 fixture:{fixtureStatus:'published',rounds:[{week:'1',matches:[{home:'Alpha',away:'Beta',private:secret}]},{week:'2',matches:[{home:'Beta',away:'Alpha'}]}]},
 ladder:{status:'verified_fixture_based',partialReplayIndex:false,groups:[{name:'League',standings:[{team:'Alpha',rank:1,wins:1,losses:0,games:1,differential:3,coachName:secret},{team:'Beta',rank:2,wins:0,losses:1,games:1,differential:-3}]}],matchResults:[{week:'1',home:'Beta',away:'Alpha',winner:'Alpha',homeScore:0,awayScore:3,replayId:secret}],secret},
 analytics:{replayCount:1,partial:false,pokemon:[{team:'Alpha',name:'Pikachu',brought:1,entered:1,kills:2,deaths:0,damageDealt:175.2,damageTaken:48,moves:[{name:'Thunderbolt',games:1,uses:3,secret}],items:[{name:'Light Ball',games:1,secret}],secret}]},
 rosters:{teams:[{franchiseName:'Alpha',pokemon:[{name:'Pikachu',points:4.5,notes:secret}]},{franchiseName:'Beta',pokemon:[{name:'Eevee',points:null}]},{franchiseName:'Hidden',pokemon:[{name:secret,points:5}]}]}
};
test('projection lists only published fixtures, verified scores and participating rosters',()=>{
 const q=buildDemoSnapshot(input);
 assert.equal(q.matchCount,2);assert.equal(q.verifiedMatches,1);assert.deepEqual(q.rounds[0].matches[0].result,{winner:'Alpha',homeScore:3,awayScore:0});
 assert.equal(q.rounds[1].matches[0].result,null);assert.equal(q.rosters.length,2);assert.equal(q.rosters[0].pokemon[0].points,4.5);assert.equal(q.analytics.pokemon[0].moves[0].uses,3);
 assert.ok(!JSON.stringify(q).includes(secret));
 assert.ok(!JSON.stringify(publicDemoProjection({...q,secret,groups:q.groups.map(g=>({...g,secret}))})).includes(secret));
 assert.throws(()=>buildDemoSnapshot({...input,ladder:{...input.ladder,partialReplayIndex:true}}));
 assert.throws(()=>buildDemoSnapshot({...input,fixture:{...input.fixture,fixtureStatus:'not_published'}}));
 assert.throws(()=>publicDemoProjection({...q,rounds:[...q.rounds,q.rounds[0]]}));
});
function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT,state TEXT,updated_at TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,name TEXT,status TEXT,data TEXT);
 INSERT INTO leagues VALUES('${league}','SBL','active','{"unrelated":"keep"}',NULL),('${other}','Other private league','active','{}',NULL);
 INSERT INTO league_members VALUES('${league}','owner','owner','active'),('${other}','owner','owner','active'),('${league}','admin','admin','active'),('${league}','ordinaryOwner','owner','active');
 INSERT INTO site_admins VALUES('owner','super_admin','active'),('admin','admin','active');
 INSERT INTO league_seasons VALUES('${season}','${league}','Season 1','active','{"private":"${secret}"}'),('${otherSeason}','${other}','Other season','draft','{}');`);
 const db={prepare(q){const st=sql.prepare(q);let args=[];return {bind(...a){args=a;return this;},async first(){return st.get(...args)||null;},async all(){return {results:st.all(...args)};},async run(){return {meta:{changes:Number(st.run(...args).changes)}};}};}};
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true'};
 const request=(path='/api/public/demo',method='GET',body,origin='https://laminaapp.org')=>new Request('https://laminaapp.org'+path,{method,headers:{origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const manage=(id=league,actor='owner',body,origin)=>managePublicDemo(request('/api/pilot/admin/public-demo/'+id,body?'POST':'GET',body,origin),env,{},async()=>actor?{session:{id:'session'},user:{id:actor}}:null,{authorize:async()=>true,loadSource:async()=>input});
 return {sql,env,request,manage};
}
test('explicit owner plus site-admin publication; guest never selects a tenant; withdrawal is immediate',async()=>{
 const {sql,env,request,manage}=setup();
 const publish={action:'publish',seasonId:season,confirm:true};
 assert.equal((await worker.fetch(request(),env,{})).status,404);
 assert.equal((await manage(league,null,publish)).status,401);
 assert.equal((await manage(league,'admin',publish)).status,403);
 assert.equal((await manage(league,'ordinaryOwner',publish)).status,403);
 assert.equal((await manage(league,'owner',publish,'https://evil.example')).status,403);
 assert.equal((await manage(league,'owner',{...publish,confirm:false})).status,400);
 assert.equal((await manage(league,'owner',{...publish,seasonId:otherSeason})).status,409);
 assert.equal((await manage(other,'owner',{...publish,seasonId:otherSeason})).status,409);
 const response=await manage(league,'owner',publish);
 assert.equal(response.status,200);assert.equal((await response.json()).published.season,'Season 1');
 const state=JSON.parse(sql.prepare('SELECT state FROM leagues WHERE id=?').get(league).state);assert.equal(state.unrelated,'keep');
 const anonymous=await worker.fetch(request(),env,{});assert.equal(anonymous.status,200);assert.equal(anonymous.headers.get('cache-control'),'no-store');
 const publicBody=await anonymous.text();assert.ok(!publicBody.includes(secret));assert.ok(!publicBody.includes(league));assert.ok(!publicBody.includes('Other private league'));assert.equal(JSON.parse(publicBody).league,'SBL');assert.equal(JSON.parse(publicBody).analytics,undefined);
 assert.equal((await manage(league,'owner',{...publish,includeAnalytics:true})).status,200);
 const expanded=await (await publicDemo(request(),env)).text();assert.equal(JSON.parse(expanded).analytics.pokemon[0].items[0].name,'Light Ball');assert.ok(!expanded.includes(secret));
 assert.equal((await publicDemo(request('/api/public/demo?league='+other),env)).status,400);
 assert.equal((await publicDemo(request('/api/public/demo','POST',{}),env)).status,405);
 const head=await publicDemo(request('/api/public/demo','HEAD'),env);assert.equal(head.status,200);assert.equal(await head.text(),'');
 sql.prepare("UPDATE league_seasons SET status='active' WHERE id=?").run(otherSeason);
 assert.equal((await manage(other,'owner',{...publish,seasonId:otherSeason})).status,409);
 assert.equal((await manage(league,'owner',{action:'unpublish',confirm:true})).status,200);
 assert.equal((await publicDemo(request(),env)).status,404);
 assert.deepEqual(JSON.parse(sql.prepare('SELECT state FROM leagues WHERE id=?').get(league).state),{unrelated:'keep'});
});
test('public read does not expose extra fields or any data when publication is ambiguous',async()=>{
 const {sql,env,request}=setup(),q=buildDemoSnapshot(input);
 const write=sql.prepare("UPDATE leagues SET state=json_object('laminaPublicDemoV1',json(?)) WHERE id=?");
 write.run(JSON.stringify({...q,secret}),league);
 assert.ok(!(await (await publicDemo(request(),env)).text()).includes(secret));
 write.run(JSON.stringify(q),other);
 assert.equal((await publicDemo(request(),env)).status,404);
});
test('guest UI uses isolated public endpoint and hidden landing link, no private services',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('public/lamina-landing.html'),/id="publicDemoLink"[^>]*hidden/);
 assert.match(read('public/js/pages/lamina-demo-entry.js'),/method:'HEAD',credentials:'omit'/);
 const script=read('public/js/pages/lamina-demo.js');
 assert.match(script,/fetch\('\/api\/public\/demo'/);assert.doesNotMatch(script,/innerHTML|\/api\/pilot|localStorage/);
 assert.match(read('public/js/pages/lamina-workspace.js'),/leagueAdminRole\(\)==='owner'&&canSiteAdmin\(\)\)renderPublicDemoControl/);
});

test('anonymous aggregate projection excludes internal identifiers and enforces coverage and franchise boundaries',()=>{
 const facts={replaysAttributed:1,status:'projected',pokemon:[{franchiseId:secret,franchiseName:'Alpha',formId:'pikachu',species:'Pikachu',games:1,sentInGames:1,kills:2,deaths:0,damageDealt:175.2,damageTaken:48,observedMoves:[{name:'Thunderbolt',games:1,uses:3}],private:secret}],scoutingGames:[{id:secret,teams:['Alpha','Beta'],franchiseIds:[secret,'other'],lineups:[{franchiseId:secret,records:[{formId:'pikachu',items:['Light Ball','Light Ball']}]}]}]};
 const analytics=buildDemoAnalytics(facts);const snap=buildDemoSnapshot({...input,analytics});assert.equal(snap.analytics.pokemon[0].items[0].games,1);assert.ok(!JSON.stringify(snap).includes(secret));
 assert.throws(()=>buildDemoSnapshot({...input,analytics:{...analytics,replayCount:2}}));
 assert.throws(()=>buildDemoSnapshot({...input,analytics:{...analytics,pokemon:[{...analytics.pokemon[0],team:'Hidden'}]}}));
});
