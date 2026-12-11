// Test-only local SQLite adapter. Never imported by the hosted preview Worker.
import {DatabaseSync} from 'node:sqlite';
import {handleWorksheet} from '../worker/lamina-worksheet.mjs';
import preview from '../preview/analytics-worker.mjs';
const leagueId='11111111-1111-4111-8111-111111111111',seasonId='22222222-2222-4222-8222-222222222222',ownId='33333333-3333-4333-8333-333333333333',opponentId='44444444-4444-4444-8444-444444444444';
const userId='preview-demo-only',email='test-only@example.test',other='other-test-only';
export async function createWorksheetBrowserFixture(){
 const base=await (await preview.fetch(new Request('https://demo.test/api/pilot/read/rosters/'+leagueId),{})).json();
 const [a,b]=base.teams;
 const rounds=[{week:'1',matches:[{home:a.franchiseName,away:b.franchiseName}]},{week:'2',matches:[{home:b.franchiseName,away:a.franchiseName}]}];
 const snapshot=JSON.stringify({settings:{rosters:Object.fromEntries(base.teams.map(t=>[t.franchiseName,t.pokemon])),fixture:{rounds}}});
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec("CREATE TABLE match_prep_notes(id TEXT PRIMARY KEY,user_id TEXT,league_id TEXT,season_id TEXT,note_type TEXT,scope_key TEXT,opponent_team TEXT,content TEXT,week_key TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);CREATE TABLE leagues(id TEXT,name TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT,league_id TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT,name TEXT,season_key TEXT);CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT,role TEXT,member_type TEXT);CREATE TABLE league_season_memberships(user_id TEXT,league_id TEXT,season_id TEXT,status TEXT);CREATE TABLE franchise_assignments(user_id TEXT,league_id TEXT,franchise_id TEXT,status TEXT,assigned_at TEXT);CREATE TABLE franchises(id TEXT,league_id TEXT,status TEXT,name TEXT);CREATE TABLE legacy_auth_users(id TEXT,email TEXT)");
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(leagueId,base.league.leagueName,'active');
 sqlite.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run(seasonId,leagueId,'active',snapshot,'1','1',base.season.name,'demo');
 for(const [user,id,name,mail] of [[userId,ownId,a.franchiseName,email],[other,opponentId,b.franchiseName,'other@example.test']]){
  sqlite.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(user,mail);
  sqlite.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(user,leagueId,'active','member','coach');
  sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(user,leagueId,seasonId,'participating');
  sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(user,leagueId,id,'active','1');
  sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run(id,leagueId,'active',name);
 }
 const db={prepare(sql){return{bind(...params){const q=sqlite.prepare(sql);return{async first(){return q.get(...params)||null;},async all(){return {results:q.all(...params)};}};}};}};
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:email,AUTH_DB:db};
 const session=async()=>({session:{id:'local-test'},user:{id:userId,email}});
 return {async fetch(req){
   const url=new URL(req.url);
   if(url.pathname==='/api/pilot/read/season/'+leagueId)return Response.json({...base,section:'season',rounds},{headers:{'cache-control':'no-store'}});
   if(url.pathname==='/api/pilot/personal/worksheet/'+leagueId)return handleWorksheet(req,env,{},session);
   return null;
 },reset(){sqlite.exec('DELETE FROM match_prep_notes');},close(){sqlite.close();}};
}
