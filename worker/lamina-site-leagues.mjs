// Platform league support. Access is never inferred from a client-selected league.
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const marker='$.laminaLeagueRemovalV1';
const roleGuard="EXISTS(SELECT 1 FROM site_admins sa WHERE sa.user_id=? AND lower(trim(sa.status))='active' AND lower(trim(sa.role)) IN ('admin','super_admin','superadmin'))";
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'}});
const all=async(db,sql,...a)=>(await db.prepare(sql).bind(...a).all()).results||[];
const first=(db,sql,...a)=>db.prepare(sql).bind(...a).first();
const count=async(db,sql,...a)=>Number((await first(db,sql,...a))?.n||0);
const adminGate=async(db,user)=>!!await first(db,"SELECT id FROM legacy_auth_users WHERE id=? AND lower(email)=lower(?) AND "+roleGuard,user.id,user.email,user.id);
const leagueColumns=`l.id AS leagueId,l.name AS leagueName,l.status,l.updated_at AS updatedAt,l.created_at AS createdAt,
 EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=l.id AND m.user_id=? AND m.status='active') AS isMember,
 (SELECT m.role FROM league_members m WHERE m.league_id=l.id AND m.user_id=? AND m.status='active') AS myRole,
 (SELECT count(*) FROM league_members m WHERE m.league_id=l.id AND m.status='active') AS members,
 (SELECT count(*) FROM league_members m WHERE m.league_id=l.id AND m.status='pending') AS pending,
 (SELECT count(*) FROM league_seasons s WHERE s.league_id=l.id) AS seasons,
 (SELECT name FROM league_seasons s WHERE s.league_id=l.id AND s.status='active' ORDER BY s.created_at DESC LIMIT 1) AS activeSeason,
 (SELECT COALESCE(NULLIF(p.username,''),'Owner') FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id WHERE m.league_id=l.id AND m.role='owner' ORDER BY CASE WHEN m.status='active' THEN 0 ELSE 1 END LIMIT 1) AS owner,
 json_extract(l.state,'${marker}.status') AS removalStatus,json_extract(l.state,'${marker}.removedAt') AS removedAt`;
const cleanLeague=x=>({leagueId:x.leagueId,leagueName:x.leagueName,status:x.status,updatedAt:x.updatedAt,createdAt:x.createdAt,isMember:!!x.isMember,myRole:x.myRole,members:Number(x.members),pending:Number(x.pending),seasons:Number(x.seasons),activeSeason:x.activeSeason,owner:x.owner,removedAt:x.removalStatus==='removed'?x.removedAt:null,restorable:x.status==='archived'&&x.removalStatus==='removed'});
async function directory(db,user,url){
 const search=(url.searchParams.get('q')||'').trim().slice(0,120),filter=url.searchParams.get('status')||'all';
 const page=Number(url.searchParams.get('page')||0);
 if(!['all','active','removed'].includes(filter)||!Number.isInteger(page)||page<0||page>10000)return reply(400,{error:'Invalid directory filter'});
 const where=`WHERE (?='' OR instr(lower(l.name),lower(?))>0) AND (?='all' OR (?='active' AND l.status='active') OR (?='removed' AND l.status<>'active'))`;
 const params=[search,search,filter,filter,filter];
 const total=await count(db,'SELECT count(*) AS n FROM leagues l '+where,...params);
 const rows=await all(db,'SELECT '+leagueColumns+' FROM leagues l '+where+" ORDER BY CASE WHEN l.status='active' THEN 0 ELSE 1 END,l.name COLLATE NOCASE,l.id LIMIT 100 OFFSET ?",user.id,user.id,...params,page*100);
 return reply(200,{leagues:rows.map(cleanLeague),total,page,pageSize:100,readOnly:true,siteAdmin:true});
}
async function detail(db,user,id,project){
 const row=await first(db,'SELECT '+leagueColumns+' FROM leagues l WHERE l.id=?',user.id,user.id,id);
 if(!row)return reply(404,{error:'League not found'});
 const league=cleanLeague(row);
 const [seasons,members,replays,franchises,claims]=await Promise.all([
  all(db,"SELECT id AS seasonId,name,status,updated_at AS updatedAt,(SELECT count(*) FROM league_replays r WHERE r.league_id=s.league_id AND r.season_id=s.id) AS replayCount FROM league_seasons s WHERE league_id=? ORDER BY CASE WHEN status='active' THEN 0 WHEN status='lamina_removed_active' THEN 0 ELSE 1 END,created_at DESC,id LIMIT 100",id),
  all(db,"SELECT COALESCE(NULLIF(p.username,''),'Unnamed account') AS username,m.role,m.status AS membershipStatus,m.member_type AS memberType,f.name AS franchise FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id LEFT JOIN franchises f ON f.id=m.franchise_id AND f.league_id=m.league_id WHERE m.league_id=? ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,p.username COLLATE NOCASE LIMIT 201",id),
  count(db,'SELECT count(*) AS n FROM league_replays WHERE league_id=?',id),
  count(db,"SELECT count(*) AS n FROM franchises WHERE league_id=? AND status='active'",id),
  count(db,"SELECT count(*) AS n FROM franchise_requests WHERE league_id=? AND status='pending'",id)
 ]);
 const sections={};
 if(league.status==='active'&&league.activeSeason){
  for(const section of ['rosters','season']){
   try{
    const q=await project(db,{leagueId:id,leagueName:league.leagueName},section);
    if(q.status!==200){sections[section]={status:'unavailable'};continue;}
    const p=q.body;
    if(section==='rosters')sections.rosters={status:p.dataStatus||p.status||'unknown',teams:(p.teams||[]).slice(0,200).map(t=>({team:t.franchiseName,pokemon:(t.pokemon||[]).slice(0,80).map(m=>({name:m.name,points:m.points??null}))}))};
    else sections.season={status:p.fixtureStatus||p.status||'unknown',matchCount:p.matchCount??null,rounds:(p.rounds||[]).slice(0,80).map(r=>({week:r.week,matches:(r.matches||[]).slice(0,80).map(m=>({home:m.home,away:m.away}))}))};
   }catch{sections[section]={status:'projection_failed'};}
  }
 }
 return reply(200,{league,seasons,members:members.slice(0,200),membersLimited:members.length>200,totals:{replays,franchises,pendingClaims:claims},sections,readOnly:true,siteAdmin:true});
}
async function join(db,user,league,p){
 if(league.status!=='active')return reply(409,{error:'Restore this league before joining'});
 if(league.isMember)return reply(200,{joined:true,alreadyMember:true,leagueId:league.leagueId,myRole:league.myRole});
 if(p.confirm!==true)return reply(400,{error:'Confirm joining as a non-playing league admin'});
 const old=await first(db,'SELECT id,role,status,franchise_id FROM league_members WHERE league_id=? AND user_id=?',league.leagueId,user.id);
 if(old&&(old.role==='owner'||old.franchise_id||!['pending','rejected','cancelled','removed'].includes(old.status)))return reply(409,{error:'An existing ownership or franchise record needs reconciliation before joining'});
 const stamp=new Date().toISOString(),id=old?.id||crypto.randomUUID();
 const guard=`EXISTS(SELECT 1 FROM leagues l WHERE l.id=? AND l.status='active') AND ${roleGuard} AND NOT EXISTS(SELECT 1 FROM franchise_assignments a WHERE a.league_id=? AND a.user_id=? AND a.status='active')`;
 const member=db.prepare(`INSERT INTO league_members(id,league_id,user_id,role,status,member_type,approved_at) SELECT ?,?,?,'admin','active','spectator',? WHERE ${guard}
 ON CONFLICT(league_id,user_id) DO UPDATE SET role='admin',status='active',member_type='spectator',requested_franchise_id=NULL,approved_at=excluded.approved_at,updated_at=CURRENT_TIMESTAMP
 WHERE league_members.role IN ('player','admin') AND league_members.status IN ('pending','rejected','cancelled','removed') AND league_members.franchise_id IS NULL AND league_members.id=?`).bind(id,league.leagueId,user.id,stamp,league.leagueId,user.id,league.leagueId,user.id,id);
 const joined="EXISTS(SELECT 1 FROM league_members m WHERE m.id=? AND m.league_id=? AND m.user_id=? AND m.role='admin' AND m.status='active' AND m.approved_at=?)";
 const cancel=db.prepare("UPDATE franchise_requests SET status='cancelled',resolved_at=CURRENT_TIMESTAMP,resolved_by=?,rejection_reason='Joined as site support admin',updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND user_id=? AND status='pending' AND "+joined).bind(user.id,league.leagueId,user.id,id,league.leagueId,user.id,stamp);
 const audit=db.prepare("INSERT INTO league_permission_audit(id,league_id,actor_user_id,target_user_id,previous_role,new_role) SELECT ?,?,?,?,?, 'admin' WHERE "+joined).bind(crypto.randomUUID(),league.leagueId,user.id,user.id,old?.role||'none',id,league.leagueId,user.id,stamp);
 const result=await db.batch([member,cancel,audit]);
 if(result[0].meta?.changes!==1)return reply(409,{error:'Membership or league changed; refresh and try again'});
 return reply(200,{joined:true,leagueId:league.leagueId,myRole:'admin'});
}
async function lifecycle(db,user,league,p){
 if(p.confirm!==true||p.confirmation!==league.leagueName||p.expectedUpdatedAt!==league.updatedAt)return reply(409,{error:'Enter the exact league name and refresh stale details'});
 const id=league.leagueId,stamp=new Date().toISOString();
 if(p.action==='delete'){
  if(league.status!=='active')return reply(409,{error:'Only an active league can be removed'});
  const actionId=crypto.randomUUID(),state=JSON.stringify({status:'removed',actionId,removedAt:stamp,removedBy:user.id});
  // Membership status has a CHECK constraint. Save active/pending states on the
  // league, then use the legal 'removed' status. All statements are one D1 batch.
  const archive=db.prepare(`UPDATE leagues SET status='archived',state=json_set(json_remove(COALESCE(state,'{}'),'$.laminaPublicDemoV1'),'${marker}',json(?),'${marker}.members',json((SELECT json_group_array(json_object('id',m.id,'status',m.status)) FROM league_members m WHERE m.league_id=leagues.id AND m.status IN ('active','pending')))),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND name=? AND updated_at=? AND ${roleGuard}`).bind(state,id,league.leagueName,league.updatedAt,user.id);
  const gate=`EXISTS(SELECT 1 FROM leagues l WHERE l.id=? AND l.status='archived' AND json_extract(l.state,'${marker}.actionId')=?)`;
  const members=db.prepare("UPDATE league_members SET status='removed',updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND status IN ('active','pending') AND "+gate).bind(id,id,actionId);
  const seasons=db.prepare("UPDATE league_seasons SET status='lamina_removed_'||status,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND status IN ('active','draft') AND "+gate).bind(id,id,actionId);
  const participation=db.prepare("UPDATE league_season_memberships SET status='lamina_removed_participating' WHERE league_id=? AND status='participating' AND "+gate).bind(id,id,actionId);
  const result=await db.batch([archive,members,seasons,participation]);
  if(result[0].meta?.changes!==1)return reply(409,{error:'League or permission changed; refresh and try again'});
  return reply(200,{saved:true,removed:true,leagueId:id});
 }
 if(p.action!=='restore'||!league.restorable)return reply(409,{error:'This league was not removed through the recoverable delete tool'});
 const gate=`EXISTS(SELECT 1 FROM leagues l WHERE l.id=? AND l.status='archived' AND l.name=? AND l.updated_at=? AND json_extract(l.state,'${marker}.status')='removed') AND ${roleGuard}`;
 const args=[id,league.leagueName,league.updatedAt,user.id];
 const saved=`SELECT json_extract(j.value,'$.status') FROM leagues l,json_each(l.state,'${marker}.members') j WHERE l.id=league_members.league_id AND json_extract(j.value,'$.id')=league_members.id AND json_extract(j.value,'$.status') IN ('active','pending')`;
 const members=db.prepare("UPDATE league_members SET status=("+saved+"),updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND status='removed' AND EXISTS("+saved+") AND "+gate).bind(id,...args);
 const seasons=db.prepare("UPDATE league_seasons SET status=substr(status,16),updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND status IN ('lamina_removed_active','lamina_removed_draft') AND "+gate).bind(id,...args);
 const participation=db.prepare("UPDATE league_season_memberships SET status='participating' WHERE league_id=? AND status='lamina_removed_participating' AND "+gate).bind(id,...args);
 const restore=db.prepare(`UPDATE leagues SET status='active',state=json_remove(json_set(state,'${marker}.status','restored','${marker}.restoredAt',?,'${marker}.restoredBy',?),'${marker}.members'),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='archived' AND name=? AND updated_at=? AND json_extract(state,'${marker}.status')='removed' AND ${roleGuard}`).bind(stamp,user.id,id,league.leagueName,league.updatedAt,user.id);
 const result=await db.batch([members,seasons,participation,restore]);
 if(result[3].meta?.changes!==1)return reply(409,{error:'League or permission changed; refresh and try again'});
 return reply(200,{saved:true,restored:true,leagueId:id});
}
export async function handleSiteLeagues(request,env,ctx,getSession,{authorize,project}={}){
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(request.url),path=url.pathname.match(/^\/api\/pilot\/admin\/league-directory(?:\/([^/]+))?$/);
 if(!path||path[1]&&!UUID.test(path[1]))return reply(400,{error:'Invalid league identifier'});
 if(!['GET','POST'].includes(request.method)||request.method==='POST'&&!path[1])return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return reply(403,{error:'Invalid request origin'});
 try{
  const session=await getSession(request,env,ctx),user=session?.user;
  if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
  const authorized=authorize??(await import('./lamina-account-access.mjs')).authorizedPilotAccount;
  if(!await authorized(env,user)||!await adminGate(env.AUTH_DB,user))return reply(403,{error:'Active site administrator required'});
  const db=env.AUTH_DB;
  if(!path[1])return await directory(db,user,url);
  if(request.method==='GET')return await detail(db,user,path[1],project??(async(...args)=>(await import('./lamina-read.mjs')).projectLeagueReadSection(...args)));
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
  const raw=await request.text();if(raw.length>4096)return reply(413,{error:'Request too large'});
  let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid request body'});}
  if(!p||!['join','delete','restore'].includes(p.action))return reply(400,{error:'Invalid action'});
  const row=await first(db,'SELECT '+leagueColumns+' FROM leagues l WHERE l.id=?',user.id,user.id,path[1]);
  if(!row)return reply(404,{error:'League not found'});
  const league=cleanLeague(row);
  return p.action==='join'?await join(db,user,league,p):await lifecycle(db,user,league,p);
 }catch(e){console.warn('[Lamina league support]',e?.message||'unknown');return reply(503,{error:'League support unavailable; no unconfirmed change is reported'});}
}
