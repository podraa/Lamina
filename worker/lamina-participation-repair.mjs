import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
/** Narrow, confirmed staging migration repair. Restore ONLY absent participation
 * when published rosters and fixtures independently agree with active assignments.
 * Existing statuses, roster data, fixtures, aliases and accounts are untouched.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {readSeasonSnapshot,projectRosters,reconcileOwnership} from './lamina-ownership.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const changes=r=>Number(r?.meta?.changes??r?.changes??0);
const norm=x=>String(x??'').trim().toLowerCase();
const sort=xs=>[...xs].sort();
const directorySql="SELECT a.user_id AS userId,a.franchise_id AS franchiseId,f.name AS franchiseName,sm.status AS participation,sm.user_id AS recordedUser FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.season_id=? AND sm.user_id=a.user_id WHERE a.league_id=? AND a.status='active'";
export function planParticipationRepair(snapshot,directory){
 const data=readSeasonSnapshot(snapshot),rosters=projectRosters(data),fixture=projectPublishedFixtures(data);
 const blocked=(reason)=>({status:'blocked',reason,candidates:[],outsideFixture:[]});
 if(rosters.status!=='published'||!fixture.matchCount||!rosters.teams.length)return blocked('Published rosters and fixtures are both required');
 const rosterNames=rosters.teams.map(t=>norm(t.franchiseName));
 const fixtureNames=new Set(fixture.rounds.flatMap(r=>r.matches.flatMap(m=>[norm(m.home),norm(m.away)])));
 if(new Set(rosterNames).size!==rosterNames.length||JSON.stringify(sort(rosterNames))!==JSON.stringify(sort(fixtureNames)))return blocked('Roster and fixture franchise sets do not agree');
 if(directory.length>200||new Set(directory.map(x=>x.userId)).size!==directory.length||new Set(directory.map(x=>x.franchiseId)).size!==directory.length||new Set(directory.map(x=>norm(x.franchiseName))).size!==directory.length)return blocked('Active assignments are ambiguous');
 const byName=new Map(directory.map(x=>[norm(x.franchiseName),x]));
 const teams=rosterNames.map(n=>byName.get(n));
 if(teams.some(x=>!x||!x.userId||!x.franchiseId))return blocked('A published franchise has no unique active owner');
 if(teams.some(x=>x.recordedUser!=null&&x.participation!=='participating'))return blocked('A scheduled franchise already has a conflicting participation status');
 if(reconcileOwnership(data,directory,{includePool:false}).report.contradictoryOwnership)return blocked('Published ownership is contradictory');
 const candidates=teams.filter(x=>x.recordedUser==null).sort((a,b)=>a.franchiseName.localeCompare(b.franchiseName));
 return {status:candidates.length?'ready':'complete',reason:null,candidates,outsideFixture:directory.filter(x=>!fixtureNames.has(norm(x.franchiseName))).map(x=>x.franchiseName).sort()};
}
async function context(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 if(!isLeagueAdminRole(access.body.league.role))return res(404,{error:'League administration not available'});
 const league=await db.prepare("SELECT id FROM leagues WHERE id=? AND status='active'").bind(leagueId).first();
 if(!league)return res(404,{error:'Active league required'});
 const seasons=(await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' LIMIT 2").bind(leagueId).all()).results||[];
 if(seasons.length!==1)return res(409,{error:'Exactly one active season required'});
 const season=seasons[0];
 const directory=(await db.prepare(directorySql+' ORDER BY a.user_id,a.franchise_id LIMIT 201').bind(season.seasonId,leagueId).all()).results||[];
 const plan=planParticipationRepair(season.seasonData,directory);
 const raw=JSON.stringify([leagueId,season.seasonId,season.seasonData,directory]);
 const revision=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,'0')).join('');
 return res(200,{season,directory,plan,revision,league:access.body.league});
}
export async function loadParticipationRepair(db,userId,email,leagueId){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,plan,revision,league}=c.body;
 return res(200,{league:{leagueId,leagueName:league.leagueName},season:{id:season.seasonId,name:season.seasonName},revision,status:plan.status,reason:plan.reason,candidates:plan.candidates.map(x=>x.franchiseName),outsideFixture:plan.outsideFixture});
}
export async function applyParticipationRepair(db,userId,email,leagueId,payload){
 if(payload?.confirm!==true)return res(400,{error:'Explicit repair confirmation required'});
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,directory,plan,revision}=c.body;
 if(payload.seasonId!==season.seasonId||payload.revision!==revision)return res(409,{error:'Season or participation changed; review the new plan'});
 if(plan.status!=='ready')return res(409,{error:plan.reason||'No missing participation to restore'});
 if(typeof db.batch!=='function')return res(503,{error:'Atomic repair unavailable'});
 // A single shared guard compares the complete active directory, including
 // existing statuses, and the exact season JSON. Both statements use it.
 const expected=JSON.stringify(directory.map(x=>[x.userId,x.franchiseId,x.franchiseName,x.participation??null,x.recordedUser??null]));
 const candidates=JSON.stringify(plan.candidates.map(x=>x.userId));
 const guard=String.raw`WITH directory AS (${directorySql}), expected AS (SELECT value AS row FROM json_each(?)), valid AS (
 SELECT s.id AS seasonId,s.league_id AS leagueId FROM league_seasons s JOIN leagues l ON l.id=s.league_id AND l.status='active'
 WHERE s.id=? AND s.league_id=? AND s.status='active' AND s.data=?
 AND (SELECT COUNT(*) FROM league_seasons WHERE league_id=s.league_id AND status='active')=1
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))
 AND (SELECT COUNT(*) FROM directory)=(SELECT COUNT(*) FROM expected)
 AND NOT EXISTS(SELECT json_array(userId,franchiseId,franchiseName,participation,recordedUser) FROM directory EXCEPT SELECT row FROM expected)
 AND NOT EXISTS(SELECT row FROM expected EXCEPT SELECT json_array(userId,franchiseId,franchiseName,participation,recordedUser) FROM directory)
 ) `;
 const args=[season.seasonId,leagueId,expected,season.seasonId,leagueId,season.seasonData,userId];
 const metadata=JSON.stringify({seasonId:season.seasonId,restoredFranchises:plan.candidates.map(x=>x.franchiseName),source:'published_roster_and_fixture',revision});
 const audit=guard+"INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'season_participation_repair','Restored missing imported season participation',?,leagueId FROM valid";
 const insert=guard+"INSERT INTO league_season_memberships(league_id,season_id,user_id,status,updated_by) SELECT valid.leagueId,valid.seasonId,c.value,'participating',? FROM valid CROSS JOIN json_each(?) c";
 const results=await db.batch([db.prepare(audit).bind(...args,userId,metadata),db.prepare(insert).bind(...args,userId,candidates)]);
 if(changes(results[0])!==1||changes(results[1])!==plan.candidates.length)return res(409,{error:'Repair not confirmed; refresh data health'});
 return res(200,{saved:true,restored:plan.candidates.length});
}
export async function handleParticipationRepair(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(request.url),m=url.pathname.match(/^\/api\/pilot\/admin\/participation-repair\/([^/]+)$/);
 if(!m||!UUID.test(m[1]))return reply(400,{error:'Invalid league'});
 // Intentionally independent of the general write gate, but limited to the
 // verified staging origin and one configured migration pilot account.
 let staging=false;try{staging=url.origin===new URL(env.AUTH_BASE_URL).origin&&url.hostname.startsWith('battle-tower-staging.')&&url.hostname.endsWith('.workers.dev');}catch{}
 if(!staging||env.LAMINA_MULTI_ACCOUNT_ENABLED==='true')return reply(404,{error:'Migration repair restricted to single-account staging'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 if(!session?.session?.id||!session?.user?.id||!session?.user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,session.user))return reply(403,{error:'Outside pilot'});
 try{
  let r;
  if(request.method==='GET')r=await loadParticipationRepair(env.AUTH_DB,session.user.id,session.user.email,m[1]);
  else{
   if(request.headers.get('origin')!==url.origin)return reply(403,{error:'Invalid origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   const raw=await request.text();if(raw.length>2000)return reply(413,{error:'Request too large'});
   let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
   r=await applyParticipationRepair(env.AUTH_DB,session.user.id,session.user.email,m[1],body);
  }
  return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina participation repair]',e?.message||'unknown');return reply(503,{error:'Participation repair unavailable'});}
}
