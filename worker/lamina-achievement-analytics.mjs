import {BATTLE_ACHIEVEMENTS,sourceGate} from './lamina-battle-achievements.mjs';
import {DISCOVERY_ACHIEVEMENTS,projectDiscoveryAchievements} from './lamina-discovery-achievements.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {siteAdminFor} from './lamina-admin.mjs';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const definitions=[...BATTLE_ACHIEVEMENTS.map(d=>({...d,source:'battle'})),...DISCOVERY_ACHIEVEMENTS];
const limits={members:1000,holdings:20000,claims:10000};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});

// One account per active, sign-in-eligible member, regardless of number of
// leagues. Include zero-award accounts. This is prevalence, not a per-battle
// success rate or an estimate of the probability of a rare interaction.
function cohortQuery(env,leagueId){
 const multi=env.LAMINA_MULTI_ACCOUNT_ENABLED==='true';
 const eligibility=multi?`EXISTS(SELECT 1 FROM lamina_account_access g JOIN legacy_auth_users l ON l.id=g.user_id
  WHERE g.status='active' AND g.user_id=u.id AND lower(l.email)=lower(u.email)
  AND EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=u.id AND a."providerId"='credential' AND a."accountId"=u.id))`:'lower(u.email)=?';
 const args=multi?[]:[String(env.AUTH_PILOT_EMAIL||'').trim().toLowerCase()];
 if(leagueId)args.push(leagueId);
 return {sql:`WITH cohort AS (SELECT u.id AS userId,COALESCE(NULLIF(trim(p.username),''),NULLIF(trim(u.name),''),'League member') AS name
  FROM "user" u LEFT JOIN profiles p ON p.id=u.id WHERE ${eligibility}
  AND EXISTS(SELECT 1 FROM league_members m WHERE m.user_id=u.id AND m.status='active'${leagueId?' AND m.league_id=?':''}))`,args};
}

export function projectAchievementAnalytics({members,holdings,claims,leagueId=null}){
 const known=new Map(definitions.map(d=>[d.id,{id:d.id,name:d.name,description:d.description,secret:!!d.secret,source:d.source}]));
 const users=new Map(members.map(m=>[m.userId,{name:m.name,achievementIds:new Set()}]));
 for(const h of holdings)if(users.has(h.userId)&&known.get(h.achievementId)?.source==='battle')users.get(h.userId).achievementIds.add(h.achievementId);
 const byUser=new Map();
 for(const c of claims){if(!users.has(c.userId))continue;if(!byUser.has(c.userId))byUser.set(c.userId,[]);byUser.get(c.userId).push(c);}
 for(const [id,rows] of byUser)for(const a of projectDiscoveryAchievements(rows).awards)users.get(id).achievementIds.add(a.achievementId);
 const counts=new Map();let usersWithUnlocks=0,uniqueUnlocks=0;
 const people=[...users.values()].map(u=>{
  const achievementIds=[...u.achievementIds].sort();
  if(achievementIds.length)usersWithUnlocks++;
  uniqueUnlocks+=achievementIds.length;
  for(const id of achievementIds)counts.set(id,(counts.get(id)||0)+1);
  return {name:u.name,achievementIds};
 }).sort((a,b)=>b.achievementIds.length-a.achievementIds.length||a.name.localeCompare(b.name));
 const eligibleUsers=users.size;
 return {ready:true,readOnly:true,leagueId,eligibleUsers,usersWithUnlocks,uniqueUnlocks,members:people,
  achievements:[...known.values()].map(d=>({...d,unlockedUsers:counts.get(d.id)||0,eligibleUsers,unlockRate:eligibleUsers?(counts.get(d.id)||0)/eligibleUsers*100:null}))};
}

export async function readAchievementAnalytics(db,env,leagueId=null){
 const {sql,args}=cohortQuery(env,leagueId);
 // A single read batch uses one database snapshot. The same live source gate
 // as the personal gallery suppresses replaced/deleted replays and fixtures.
 const [people,battle,discovery]=await db.batch([
  db.prepare(sql+' SELECT userId,name FROM cohort ORDER BY userId LIMIT ?').bind(...args,limits.members+1),
  db.prepare(sql+` SELECT DISTINCT c.userId,json_extract(a.value,'$.achievementId') AS achievementId
   FROM battle_achievement_evaluations e JOIN league_seasons s ON s.id=e.season_id AND s.league_id=e.league_id
   JOIN json_each(e.awards) a JOIN cohort c ON json_extract(a.value,'$.coachId')='account:'||c.userId
   WHERE ${sourceGate}${leagueId?' AND e.league_id=?':''} LIMIT ?`).bind(...args,...(leagueId?[leagueId]:[]),limits.holdings+1),
  db.prepare(sql+' SELECT c.userId,d.discovery_id AS discoveryId,d.claimed_at AS claimedAt FROM lamina_discovery_claims d JOIN cohort c ON c.userId=d.user_id LIMIT ?').bind(...args,limits.claims+1)
 ]);
 const members=people.results||[],holdings=battle.results||[],claims=discovery.results||[];
 // Never label a truncated result as an exact unlock rate.
 if(members.length>limits.members||holdings.length>limits.holdings||claims.length>limits.claims)return {ready:false,readOnly:true,leagueId,reason:'scope-too-large'};
 return projectAchievementAnalytics({members,holdings,claims,leagueId});
}

export async function handleAchievementAnalytics(request,env,ctx,getSession){
 const url=new URL(request.url),leagueId=url.searchParams.get('league')||null;
 if(env.AUTH_PILOT_ENABLED!=='true'||url.pathname!=='/api/pilot/admin/achievement-analytics')return reply(404,{error:'Not found'});
 if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(leagueId&&!uuid.test(leagueId))return reply(400,{error:'Invalid league identifier'});
 const db=env.AUTH_DB;if(!db)return reply(503,{error:'Achievement analytics unavailable'});
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site administrator required'});
  if(leagueId&&!await db.prepare('SELECT id FROM leagues WHERE id=?').bind(leagueId).first())return reply(404,{error:'League not found'});
  const data=await readAchievementAnalytics(db,env,leagueId);
  if(!(await siteAdminFor(db,u.id)).isSiteAdmin||!await authorizedPilotAccount(env,u))return reply(403,{error:'Site administrator required'});
  return reply(200,data);
 }catch(e){
  // A missing migration is unavailable, never a misleading zero rate.
  console.warn('[Lamina achievement analytics]',e?.message||'unknown');
  return reply(503,{error:'Achievement analytics unavailable; check award and discovery storage'});
 }
}
