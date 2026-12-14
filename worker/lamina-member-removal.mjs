import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadLeagueAdminOverview} from './lamina-admin.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const result=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
export const memberRemovalEnabled=env=>env.LAMINA_MULTI_ACCOUNT_ENABLED==='true'&&env.LAMINA_REGISTRATION_ENABLED==='true';
// Franchise ownership and season participation are intentionally protected: the
// roster/FA reconciliation currently requires active memberships for owners.
const ownershipGuard=`m.franchise_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM franchise_assignments f WHERE f.league_id=m.league_id AND f.user_id=m.user_id AND f.status='active')
 AND NOT EXISTS(SELECT 1 FROM league_season_memberships sm JOIN league_seasons s ON s.id=sm.season_id AND s.league_id=sm.league_id AND s.status='active' WHERE sm.league_id=m.league_id AND sm.user_id=m.user_id AND sm.status='participating')`;
export async function loadMemberDirectory(db,actorId,leagueId,role){
 const rows=await db.prepare(`SELECT m.id AS membershipId,p.username,m.role,m.status,m.member_type AS memberType,
 m.created_at AS joinedAt, f.name AS linkedFranchise,
 (SELECT group_concat(af.name,', ') FROM franchise_assignments a JOIN franchises af ON af.id=a.franchise_id AND af.league_id=a.league_id WHERE a.league_id=m.league_id AND a.user_id=m.user_id AND a.status='active') AS assignedFranchise,
 CASE WHEN m.user_id=? THEN 'Your own membership'
 WHEN m.role='owner' THEN 'League owner protected'
 WHEN m.role='admin' THEN 'Revoke administrator permissions first'
 WHEN m.role='commissioner' THEN 'Commissioner protected'
 WHEN m.role='manager' AND ?<>'commissioner' THEN 'Commissioner approval required'
 WHEN m.status NOT IN ('active','pending') THEN 'Membership inactive'
 WHEN NOT (${ownershipGuard}) THEN 'Franchise or season participation linked'
 ELSE NULL END AS removalBlocked
 FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id
 LEFT JOIN franchises f ON f.id=m.franchise_id AND f.league_id=m.league_id
 WHERE m.league_id=? ORDER BY CASE m.status WHEN 'active' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,COALESCE(p.username,'') COLLATE NOCASE,m.id`).bind(actorId,role,leagueId).all();
 return (rows.results||[]).map(x=>({...x,username:x.username||'Member awaiting profile',franchiseName:x.assignedFranchise||x.linkedFranchise||null,canRemove:x.removalBlocked===null}));
}
export async function removeLeagueMember(db,actorId,email,leagueId,payload){
 if(!uuid(leagueId)||!uuid(payload?.membershipId)||payload?.confirm!==true)return result(400,{error:'Explicit member removal confirmation required'});
 const access=await loadLeagueAdminOverview(db,actorId,email,leagueId);if(access.status!==200)return access;
 const memberId=payload.membershipId;
 const member=await db.prepare(`SELECT m.user_id AS target,m.role,m.status,CASE WHEN ${ownershipGuard} THEN 1 ELSE 0 END AS safe FROM league_members m WHERE m.id=? AND m.league_id=?`).bind(memberId,leagueId).first();
 if(!member)return result(404,{error:'League member not found'});
 if(member.target===actorId||['owner','admin','commissioner'].includes(member.role)||(member.role==='manager'&&access.body.role!=='commissioner'))return result(403,{error:'This membership is protected'});
 if(!['active','pending'].includes(member.status))return result(409,{error:'Membership is already inactive'});
 if(!member.safe)return result(409,{error:'This member has a franchise or active season participation. Resolve ownership before removal to protect rosters and results.'});
 const update=db.prepare(`UPDATE league_members AS m SET status='removed',requested_franchise_id=NULL,updated_at=CURRENT_TIMESTAMP
 WHERE m.id=? AND m.league_id=? AND m.user_id<>? AND m.status IN ('active','pending')
 AND m.role IN ('player','manager') AND ${ownershipGuard}
 AND EXISTS(SELECT 1 FROM league_members a JOIN leagues l ON l.id=a.league_id AND l.status='active' WHERE a.league_id=m.league_id AND a.user_id=? AND a.status='active' AND (a.role='commissioner' OR (a.role IN ('owner','admin','manager') AND m.role='player')))`).bind(memberId,leagueId,actorId,actorId);
 const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'league_member_removed','League membership removed',?,? WHERE changes()=1").bind(actorId,JSON.stringify({membershipId:memberId,previousStatus:member.status}),leagueId);
 const cancel=db.prepare("UPDATE franchise_requests SET status='cancelled',resolved_at=CURRENT_TIMESTAMP,resolved_by=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND user_id=? AND status='pending' AND changes()=1").bind(actorId,leagueId,member.target);
 const r=await db.batch([update,audit,cancel]);
 if(changed(r[0])!==1||changed(r[1])!==1)return result(409,{error:'Membership changed; refresh and try again'});
 return result(200,{committed:true,leagueId,membershipId:memberId,status:'removed'});
}
export async function handleMemberRemoval(req,env,ctx,getSession){
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true'||!memberRemovalEnabled(env))return reply(404,{error:'Member removal unavailable'});
 const url=new URL(req.url),m=url.pathname.match(/^\/api\/pilot\/admin\/members\/remove\/([^/]+)$/);
 if(!m||!uuid(m[1]))return reply(400,{error:'Invalid league'});
 if(req.headers.get('origin')!==url.origin)return reply(403,{error:'Invalid origin'});
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
 try{
  const session=await getSession(req,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!await authorizedPilotAccount(env,u))return reply(401,{error:'Sign in first'});
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:'Request too large'});
  let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
  const r=await removeLeagueMember(env.AUTH_DB,u.id,u.email,m[1],p);return reply(r.status,r.body);
 }catch{console.error('[Lamina members] REMOVAL_FAILED');return reply(503,{error:'Member removal unavailable'});}
}
