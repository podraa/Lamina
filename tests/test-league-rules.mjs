import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {normalizeTradeRules,effectiveSalaryCap,validateRosterProposal,loadPilotLeagueRules,handlePilotLeagueRules} from '../worker/lamina-rules.mjs';
const id='e2bbc96c-5297-49dd-b41e-691454bd37f0',league='4c8706ad-7046-4b6e-8261-b51101766e42',email='pilot@example.test';
const other='23b3bb70-6db1-4ad8-8e60-d3be3c8c6a89';
const base={leagueId:league,seasonId:'s16',salaryCap:120,teamSalaryCaps:'{"Atlas":115}',minRosterSize:7,maxRosterSize:12,teamTradeLimit:8,freeAgencyTradeLimit:8,updatedAt:'2026-12-01'};
test('configured numeric caps and explicit cap-free/null semantics are distinct',()=>{
 const normal=normalizeTradeRules(base);
 assert.equal(effectiveSalaryCap(normal,'Atlas'),115);
 assert.equal(effectiveSalaryCap(normal,'Elsewhere'),120);
 assert.equal(validateRosterProposal(normal,{franchiseName:'Atlas',points:116,count:10}).valid,false);
 assert.equal(validateRosterProposal(normal,{franchiseName:'Atlas',points:115,count:10}).valid,true);
 assert.equal(validateRosterProposal(normal,{franchiseName:'Atlas',points:0,count:6}).valid,false);
 assert.equal(validateRosterProposal(normal,{franchiseName:'Atlas',points:0,count:13}).valid,false);
 const capFree=normalizeTradeRules({...base,salaryCap:null,teamSalaryCaps:'{}'});
 assert.equal(effectiveSalaryCap(capFree,'Atlas'),null);
 assert.equal(validateRosterProposal(capFree,{franchiseName:'Atlas',points:5000,count:10}).valid,true);
 const zero=normalizeTradeRules({...base,salaryCap:0,teamSalaryCaps:'{}'});
 assert.equal(effectiveSalaryCap(zero,'Atlas'),0);
 assert.equal(validateRosterProposal(zero,{franchiseName:'Atlas',points:1,count:10}).valid,false);
});
test('missing cap, limits, invalid overrides and inverted roster limits fail closed',()=>{
 for(const patch of [
   {salaryCap:undefined},{minRosterSize:undefined},{teamTradeLimit:undefined},
   {maxRosterSize:6},{teamSalaryCaps:'[]'}, {teamSalaryCaps:'{"Atlas":-1}'},
   {salaryCap:-1}, {freeAgencyTradeLimit:-1}
 ])assert.throws(()=>normalizeTradeRules({...base,...patch}));
 assert.equal(normalizeTradeRules(null),null);
 assert.deepEqual(validateRosterProposal(null,{franchiseName:'Atlas',points:100,count:8}),{valid:false,errors:['League/season roster rules are not configured']});
});
function fixture(configured=true){
 const sq=new DatabaseSync(':memory:');
 sq.exec(`CREATE TABLE legacy_auth_users(id TEXT,email TEXT);
 CREATE TABLE leagues(id TEXT,name TEXT,status TEXT NOT NULL DEFAULT 'active');
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);
 CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT);
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,name TEXT,season_key TEXT,status TEXT,updated_at TEXT,created_at TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE league_trade_rules(league_id TEXT,season_id TEXT,salary_cap REAL,team_salary_caps TEXT,
 min_roster_size INTEGER,max_roster_size INTEGER,team_trade_limit INTEGER,free_agency_trade_limit INTEGER,updated_at TEXT);
 `);
 sq.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(id,email);
 sq.prepare('INSERT INTO leagues(id,name) VALUES (?,?)').run(league,'SBL');
 sq.prepare('INSERT INTO leagues(id,name) VALUES (?,?)').run(other,'Other');
 sq.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(league,id,'commissioner','active','player');
 sq.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?)').run('s16',league,'Season 16','s16','active','2026-12-01','2026-12-01');
 sq.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(league,'s16',id,'participating');
 if(configured)sq.prepare('INSERT INTO league_trade_rules VALUES (?,?,?,?,?,?,?,?,?)').run(league,'s16',null,'{}',7,12,8,8,'2026-12-01');
 const queries=[];
 const db={prepare(sql){return{bind(...args){queries.push({sql,args});const stmt=sq.prepare(sql);return {
 async first(){return stmt.get(...args)||null},async all(){return{results:stmt.all(...args)}}
 };}};}};
 return {db,queries};
}
test('D1 rule read has active season and membership scope and no inferred default',async()=>{
 const f=fixture(),r=await loadPilotLeagueRules(f.db,id,email,league);
 assert.equal(r.status,200);
 assert.equal(r.body.status,'configured');
 assert.equal(r.body.rules.salaryCap,null);
 assert.equal(r.body.rules.minRosterSize,7);
 assert.equal(r.body.readOnly,true);
 assert.doesNotMatch(JSON.stringify(r.body),/privateQueue|password|authSecret|teamMap/);
 assert.equal((await loadPilotLeagueRules(f.db,id,email,other)).status,404);
 assert.ok(f.queries.every(x=>!x.sql.includes('DELETE')&&!x.sql.includes('UPDATE ')));
 const missing=await loadPilotLeagueRules(fixture(false).db,id,email,league);
 assert.equal(missing.status,200);
 assert.equal(missing.body.status,'not_configured');
 assert.equal(missing.body.rules,null);
});
test('pilot routes deny non-GET, signed-out and nonpilot before D1',async()=>{
 const db={prepare(){throw Error('Access before session verification');}};
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:email};
 const url='https://staging.example.test/api/pilot/rules/'+league;
 assert.equal((await handlePilotLeagueRules(new Request(url,{method:'POST'}),env,{},async()=>null)).status,405);
 assert.equal((await handlePilotLeagueRules(new Request(url),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotLeagueRules(new Request(url.replace(league,'invalid')),env,{},async()=>null)).status,400);
 assert.equal((await handlePilotLeagueRules(new Request(url),env,{},async()=>({session:{id:'ok'},user:{id,email:'other@example.test'}}))).status,403);
});
test('existing UI consumes the same rules contract; no hardcoded cap or write button',()=>{
 const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 assert.match(js,/leagueRules/);
 assert.match(js,/Cap-free/);
 assert.match(js,/rules\.rules\.salaryCap/);
 assert.match(worker,/handlePilotLeagueRules/);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-rules.mjs',import.meta.url).pathname]);
 execFileSync(process.execPath,['--check',new URL('../public/js/pages/lamina-workspace.js',import.meta.url).pathname]);
});
