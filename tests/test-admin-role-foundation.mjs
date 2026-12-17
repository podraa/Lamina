import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadAdminAccess,loadLeagueAdminOverview,loadSiteAdminOverview,handlePilotAdmin} from '../worker/lamina-admin.mjs';

const USER='e2bbc96c-5297-49dd-b41e-691454bd37f0';
const OTHER='a2bbc96c-5297-49dd-b41e-691454bd37f0';
const LEAGUE='4c8706ad-7046-4b6e-8261-b51101766e42';
const NO_ACCESS='f41a5d64-0e37-40d2-bca1-3160056f333e';
const EMAIL='pilot@example.test';
function fixture({role='commissioner',siteRole='admin',siteStatus='active',memberStatus='active',identity=true}={}){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);
    CREATE TABLE site_admins(user_id TEXT PRIMARY KEY,role TEXT,status TEXT);
    CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT);
    CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT);
    CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,name TEXT,status TEXT,created_at TEXT);
    CREATE TABLE franchises(id TEXT,league_id TEXT,status TEXT);
    CREATE TABLE franchise_requests(id TEXT,league_id TEXT,status TEXT);
    CREATE TABLE admin_roster_transactions(id TEXT,league_id TEXT,season_id TEXT);
    CREATE TABLE sbl_mvp_matches(league_id TEXT,season_id TEXT,voting_open INTEGER);
  `);
  if(identity)sqlite.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(USER,EMAIL);
  sqlite.prepare('INSERT INTO site_admins VALUES (?,?,?)').run(USER,siteRole,siteStatus);
  sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(LEAGUE,'SBL','active');
  sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(NO_ACCESS,'Other League','active');
  sqlite.prepare('INSERT INTO league_members VALUES (?,?,?,?)').run(LEAGUE,USER,role,memberStatus);
  sqlite.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?)').run('season16',LEAGUE,'Season 16','active','2026-11-30');
  sqlite.prepare('INSERT INTO franchises VALUES (?,?,?)').run('team1',LEAGUE,'active');
  sqlite.prepare('INSERT INTO franchise_requests VALUES (?,?,?)').run('r1',LEAGUE,'pending');
  sqlite.prepare('INSERT INTO sbl_mvp_matches VALUES (?,?,?)').run(LEAGUE,'season16',1);
  const calls=[];
  const db={prepare(sql){return {bind(...args){calls.push({sql,args});const statement=sqlite.prepare(sql);return {
    async first(){return statement.get(...args)||null},
    async all(){return {results:statement.all(...args)}}
  };}};}};
  return {db,calls,sqlite};
}
const session={session:{id:'signed-in'},user:{id:USER,email:EMAIL}};
const env=db=>({AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:db});
const req=(path,method='GET')=>new Request('https://staging.example.test'+path,{method});
test('active league admins are recognised from D1, while ordinary players are not',async()=>{
  const commissioner=await loadAdminAccess(fixture().db,USER,EMAIL);
  assert.equal(commissioner.status,200);
  assert.deepEqual(commissioner.body.leagueAdministration,[{leagueId:LEAGUE,leagueName:'SBL',role:'commissioner'}]);
  assert.equal(commissioner.body.siteAdmin.isSiteAdmin,true);
  assert.equal(commissioner.body.siteAdmin.isSuperAdmin,false);
  for(const role of ['manager','commissioner']){
    assert.equal((await loadLeagueAdminOverview(fixture({role}).db,USER,EMAIL,LEAGUE)).status,200);
  }
  for(const role of ['player','observer']){
    const f=fixture({role});
    assert.equal((await loadAdminAccess(f.db,USER,EMAIL)).body.leagueAdministration.length,0);
    assert.equal((await loadLeagueAdminOverview(f.db,USER,EMAIL,LEAGUE)).status,404);
  }
  assert.equal((await loadLeagueAdminOverview(fixture({memberStatus:'removed'}).db,USER,EMAIL,LEAGUE)).status,404);
});
test('site admin authority comes only from active site_admins records',async()=>{
  for(const [role,status,allowed,superAdmin] of [
    ['admin','active',true,false],['super_admin','active',true,true],
    ['admin','suspended',false,false],['other','active',false,false]
  ]){
    const f=fixture({siteRole:role,siteStatus:status});
    const result=await loadAdminAccess(f.db,USER,EMAIL);
    assert.equal(result.body.siteAdmin.isSiteAdmin,allowed);
    assert.equal(result.body.siteAdmin.isSuperAdmin,superAdmin);
    assert.equal((await loadSiteAdminOverview(f.db,USER,EMAIL)).status,allowed?200:403);
  }
});
test('league summaries never return private queues, season JSON or permission to edit',async()=>{
  const f=fixture();
  const r=await loadLeagueAdminOverview(f.db,USER,EMAIL,LEAGUE);
  assert.equal(r.status,200);
  assert.equal(r.body.totals.pendingFranchiseClaims,1);
  assert.equal(r.body.totals.openMvpWindows,1);
  assert.equal(r.body.permissions.canEditRosters,false);
  assert.equal(r.body.permissions.canInspectPrivateDraftQueues,false);
  assert.doesNotMatch(JSON.stringify(r.body),/privateQueue|draft_state|settings\.rosters/);
  assert.equal((await loadLeagueAdminOverview(f.db,USER,EMAIL,NO_ACCESS)).status,404);
});
test('identity mismatch, signed-out, nonpilot, unauthorised IDs and writes fail closed',async()=>{
  assert.equal((await loadAdminAccess(fixture({identity:false}).db,USER,EMAIL)).status,409);
  for(const [p,method,auth,status] of [
    ['/api/pilot/admin/access','GET',async()=>null,401],
    ['/api/pilot/admin/access','POST',async()=>session,405],
    ['/api/pilot/admin/overview/not-a-uuid','GET',async()=>session,400],
    ['/api/pilot/admin/overview/'+NO_ACCESS,'GET',async()=>session,404],
    ['/api/pilot/admin/access','GET',async()=>({...session,user:{id:USER,email:'other@example.test'}}),403],
  ]){
    const f=fixture();const response=await handlePilotAdmin(req(p,method),env(f.db),{},auth);
    assert.equal(response.status,status);
    if([400,401,403,405].includes(status))assert.equal(f.calls.length,0);
  }
});
test('workspace has role-specific admin surfaces and single horizontal navigation without dock',()=>{
  const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../public/css/pages/lamina-workspace.css',import.meta.url),'utf8');
  const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
  const worker=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
  assert.match(html,/id="leagueAdminNav"/);
  assert.match(html,/id="siteAdminNav"/);
  assert.doesNotMatch(html,/class="quick-dock"|<aside/);
  assert.match(js,/\['free-agency','Free Agency'\]/);
  assert.match(css,/\.page-navigation\{/);
  assert.match(css,/\.sidebar,.sidebar-backdrop,.quick-dock,.hero,.topbar\{display:none!important\}/);
  assert.match(js,/updateAdminNav\(\)/);
  assert.doesNotMatch(js,/data-dock-view/);
  assert.match(js,/canSiteAdmin\(\)/);
  assert.match(js,/canLeagueAdmin\(\)/);
  assert.match(worker,/handlePilotAdmin/);
  execFileSync(process.execPath,['--check',new URL('../public/js/pages/lamina-workspace.js',import.meta.url).pathname]);
});
