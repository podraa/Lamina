import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {recordUsageSample,readUserAnalytics,expireUsage,shouldRecordUsage,handleUserAnalytics} from '../worker/lamina-user-analytics.mjs';
function fixture(){const sql=new DatabaseSync(':memory:');sql.exec("CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY);CREATE TABLE leagues(id TEXT PRIMARY KEY);CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT);CREATE TABLE profiles(id TEXT,username TEXT);CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);INSERT INTO legacy_auth_users VALUES('a'),('b');INSERT INTO leagues VALUES('L'),('other');INSERT INTO league_members VALUES('a','L','active'),('b','L','active'),('a','other','active');INSERT INTO profiles VALUES('a','Alpha'),('b','Beta');");sql.exec(readFileSync(new URL('../d1/012_user_analytics.sql',import.meta.url),'utf8'));const db={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...args),run:async()=>/^\s*SELECT\b/i.test(q)?{results:sql.prepare(q).all(...args)}:{meta:{changes:Number(sql.prepare(q).run(...args).changes)}}})})};db.batch=async stmts=>{sql.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}};return {db,sql};}
const p={action:'heartbeat',share:true,usage:true,section:'stats',continuous:true};
const now=Date.UTC(2026,11,17,12);
test('sharing-enabled only, server-time dedupe, league isolation, visible continuity and retention',async()=>{const {db,sql}=fixture();try{
 for(const bad of [{...p,usage:false},{...p,share:false},{...p,section:'site-admin'},{...p,section:'private notes'}])assert.equal(shouldRecordUsage(bad),false);
 assert.equal(await recordUsageSample(db,'L','a',p,now),true);
 assert.equal(await recordUsageSample(db,'L','a',p,now+1000),false);
 assert.equal(await recordUsageSample(db,'L','a',p,now+45000),true);
 assert.equal(await recordUsageSample(db,'L','a',{...p,continuous:false},now+90000),true);
 assert.equal(await recordUsageSample(db,'L','a',{...p,section:'prep'},now+100000),true);
 assert.equal(await recordUsageSample(db,'other','b',p,now+100000),false);
 assert.equal(await recordUsageSample(db,'other','a',p,now+120000),true);
 await recordUsageSample(db,'L','b',p,now+120000);
 const r=await readUserAnalytics(db,'L',7,now+120000);assert.equal(r.summary.dau,2);assert.equal(r.summary.mau,2);assert.equal(r.summary.entries,4);assert.equal(r.summary.seconds,45);assert.equal(r.trend.length,7);assert.equal(r.pages.length,2);assert.equal(r.coaches.length,2);assert.ok(!Object.hasOwn(r.coaches[0],'user_id'));assert.equal((await readUserAnalytics(db,'other',30,now+120000)).summary.entries,1);
 sql.exec("UPDATE league_members SET status='removed' WHERE user_id='b' AND league_id='L'");assert.equal((await readUserAnalytics(db,'L',30,now+120000)).summary.dau,1);
 await expireUsage(db,now+91*86400000);assert.equal(sql.prepare('SELECT count(*) n FROM lamina_usage_daily').get().n,0);assert.equal(sql.prepare('SELECT count(*) n FROM lamina_usage_cursor').get().n,0);
 }finally{sql.close();}});
test('missing optional storage fails closed and site admin route rejects unauthorized reads',async()=>{const {db,sql}=fixture();try{sql.exec('DROP TABLE lamina_usage_daily');assert.equal(await recordUsageSample(db,'L','a',p,now),false);assert.equal((await readUserAnalytics(db,'L',30,now)).ready,false);const url='https://example.test/api/pilot/admin/user-analytics/11111111-1111-4111-8111-111111111111',env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'a@example.test',AUTH_DB:db};assert.equal((await handleUserAnalytics(new Request(url),env,null,async()=>null)).status,401);assert.equal((await handleUserAnalytics(new Request(url),env,null,async()=>({session:{id:'s'},user:{id:'a',email:'a@example.test'}}))).status,403);assert.equal((await handleUserAnalytics(new Request(url,{method:'POST'}),env,null,async()=>null)).status,405);}finally{sql.close();}});
test('client defaults to existing activity sharing and uses no additional sampling endpoint',()=>{const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');assert.match(js,/const sharingUsage=\(\)=>sharingPresence\(\)/);assert.match(js,/accountKey\('presence-sharing'\),'on'/);assert.doesNotMatch(js,/usageSharing/);assert.match(js,/JSON.stringify\(\{action:'heartbeat',share:true,section,usage,continuous\}\)/);assert.match(js,/sharingUsage\(\)&&!s.userPreview/);});

test('registration discloses usage collection and existing workspace control',()=>{const html=readFileSync(new URL('../public/auth-pilot.html',import.meta.url),'utf8');assert.match(html,/records general page activity and estimated visible time/);assert.match(html,/Usage records are retained for 90 days/);assert.match(html,/turn off activity sharing in the workspace/);});

test('member section breakdowns respect period, league, active membership and duplicate names without exposing identifiers',async()=>{const {db,sql}=fixture();try{
 sql.exec("UPDATE profiles SET username='Same name' WHERE id='b'; UPDATE profiles SET username='Same name' WHERE id='a'");
 const insert=sql.prepare("INSERT INTO lamina_usage_daily(league_id,user_id,day,section,samples,entries,seconds) VALUES(?,?,?,?,?,?,?)");
 for(const row of [['L','a','2026-12-17','stats',3,2,90],['L','a','2026-12-16','stats',2,1,30],['L','a','2026-12-17','prep',2,1,45],['L','a','2026-12-01','season',2,1,60],['other','a','2026-12-17','draft',3,2,90],['L','b','2026-12-17','rosters',2,1,30],['L','b','2026-12-17','site-admin',1,1,0]])insert.run(...row);
 const week=await readUserAnalytics(db,'L',7,now),month=await readUserAnalytics(db,'L',30,now);
 assert.deepEqual(week.coaches.map(m=>m.name),['Same name','Same name']);
 assert.deepEqual(week.coaches[0].sections,[{section:'stats',label:'Statistics',days:2,entries:3,seconds:120},{section:'prep',label:'Match Prep',days:1,entries:1,seconds:45}]);
 assert.deepEqual(week.coaches[1].sections,[{section:'rosters',label:'Rosters',days:1,entries:1,seconds:30}]);
 assert.equal(month.coaches[0].sections.find(x=>x.section==='season').seconds,60);
 assert.deepEqual((await readUserAnalytics(db,'other',7,now)).coaches[0].sections.map(x=>x.section),['draft']);
 assert.ok(!JSON.stringify(week.coaches).includes('user_id'));
 sql.exec("UPDATE league_members SET status='removed' WHERE user_id='b' AND league_id='L'");
 assert.equal((await readUserAnalytics(db,'L',7,now)).coaches.length,1);
 }finally{sql.close();}});
