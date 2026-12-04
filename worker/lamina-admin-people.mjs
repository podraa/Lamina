import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Commissioner People & Franchises: exact D1 league-scoped review summaries.
 * No email addresses, private account IDs, queue contents or mutable season
 * snapshot JSON are returned. Mutations remain disabled until cutover gates.
 */
import {loadLeagueAdminOverview} from './lamina-admin.mjs';
import {loadMemberDirectory,memberRemovalEnabled} from './lamina-member-removal.mjs';

const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const respond=(status,body)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-robots-tag':'noindex, nofollow'
}});
const trim=(v,n=160)=>typeof v==='string'&&v.trim().length<=n?v.trim():null;
export async function loadAdminPeople(db,userId,email,leagueId){
 const access=await loadLeagueAdminOverview(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const season=access.body.season;
 const directory=await loadMemberDirectory(db,userId,leagueId,access.body.role);
 const [members,claims,franchises]=await Promise.all([
  db.prepare(`SELECT lm.id AS requestId,p.username AS username,
    f.name AS requestedFranchise,lm.requested_at AS requestedAt
    FROM league_members lm
    LEFT JOIN profiles p ON p.id=lm.user_id
    LEFT JOIN franchises f ON f.id=lm.requested_franchise_id AND f.league_id=lm.league_id
    WHERE lm.league_id=? AND lm.status='pending'
    ORDER BY lm.requested_at ASC,lm.id ASC LIMIT 151`).bind(leagueId).all(),
  db.prepare(`SELECT r.id AS requestId,p.username AS username,
    f.id AS franchiseId,f.name AS franchiseName,r.created_at AS requestedAt,
    m.status AS membershipStatus
    FROM franchise_requests r
    JOIN franchises f ON f.id=r.franchise_id AND f.league_id=r.league_id
    LEFT JOIN profiles p ON p.id=r.user_id
    LEFT JOIN league_members m ON m.league_id=r.league_id AND m.user_id=r.user_id
    WHERE r.league_id=? AND r.status='pending'
    ORDER BY r.created_at ASC,r.id ASC LIMIT 151`).bind(leagueId).all(),
  db.prepare(`SELECT f.id AS franchiseId,f.name AS franchiseName,
    fa.id AS assignmentId,p.username AS ownerName,
    sm.status AS participation
    FROM franchises f
    LEFT JOIN franchise_assignments fa ON fa.franchise_id=f.id AND fa.league_id=f.league_id AND fa.status='active'
    LEFT JOIN profiles p ON p.id=fa.user_id
    LEFT JOIN league_season_memberships sm ON sm.league_id=f.league_id
      AND sm.user_id=fa.user_id AND sm.season_id=?
    WHERE f.league_id=? AND f.status='active'
    ORDER BY f.name ASC,fa.id ASC LIMIT 301`).bind(season?.seasonId||'',leagueId).all()
 ]);
 const pendingMembers=(members.results||[]).slice(0,150).map(row=>({
  requestId:trim(row.requestId,80),
  username:trim(row.username,80)||'Member awaiting profile',
  requestedFranchise:trim(row.requestedFranchise,160),
  requestedAt:trim(row.requestedAt,80)
 }));
 const pendingClaims=(claims.results||[]).slice(0,150).map(row=>({
  requestId:trim(row.requestId,80),
  username:trim(row.username,80)||'Member awaiting profile',
  franchiseId:trim(row.franchiseId,80),
  franchiseName:trim(row.franchiseName,160),
  membershipStatus:trim(row.membershipStatus,32),
  requestedAt:trim(row.requestedAt,80)
 }));
 const lookup=new Map();
 for(const row of franchises.results||[]){
  const id=trim(row.franchiseId,80),name=trim(row.franchiseName,160);
  if(!id||!name)continue;
  if(!lookup.has(id))lookup.set(id,{franchiseId:id,franchiseName:name,owners:[],participation:null});
  const item=lookup.get(id);
  if(row.assignmentId){
   item.owners.push(trim(row.ownerName,80)||'Assigned member');
   item.participation=trim(row.participation,32)||'not_recorded';
  }
 }
 const assigned=[...lookup.values()].map(row=>({
  franchiseId:row.franchiseId,franchiseName:row.franchiseName,
  assignmentStatus:row.owners.length===0?'unassigned':row.owners.length===1?'assigned':'reconciliation_required',
  owner:row.owners.length===1?row.owners[0]:null,
  participation:row.owners.length===1?row.participation:null
 }));
 return {status:200,body:{
  league:access.body.league,season:season?{id:season.seasonId,name:season.seasonName}:null,
  pendingMembers,pendingClaims,franchises:assigned,members:directory,
  partial:(members.results||[]).length>150||(claims.results||[]).length>150||(franchises.results||[]).length>300,
  readOnly:true,permissions:{
   canReviewRequests:true,canApproveRequests:false,canAssignFranchises:false,canRemoveMembers:false,
   canInspectPrivateDraftQueues:false
  },source:'cloudflare-d1-staging'
 }};
}
export async function handlePilotAdminPeople(request,env,ctx,getSession){
 if(request.method!=='GET')return respond(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return respond(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return respond(503,{error:'Administrator directory unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/admin\/people\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return respond(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return respond(503,{error:'Session verification unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return respond(401,{error:'Sign in to the pilot first'});
 if (!(await authorizedPilotAccount(env,user)))return respond(403,{error:'Outside pilot'});
 try{const result=await loadAdminPeople(env.AUTH_DB,user.id,user.email,match[1]);
   if(result.status===200){result.body.permissions.canRemoveMembers=memberRemovalEnabled(env);const onboarding=env.LAMINA_REGISTRATION_ENABLED==='true'&&env.LAMINA_MULTI_ACCOUNT_ENABLED==='true';if(env.LAMINA_WRITE_PILOT_ENABLED==='true'||onboarding)result.body.permissions.canApproveRequests=true;if(onboarding){result.body.permissions.canReviewMembership=true;const l=await env.AUTH_DB.prepare('SELECT join_code AS joinCode FROM leagues WHERE id=?').bind(match[1]).first();result.body.joinCode=l?.joinCode||null;}}
   return respond(result.status,result.body);}
 catch(e){console.warn('[Lamina admin people] Directory unavailable:',e?.message||'unknown');
   return respond(503,{error:'Administrator directory unavailable'});}
}
