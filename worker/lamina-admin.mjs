import {isLeagueAdminRole,loadLeaguePermissions,changeLeagueAdmin} from './lamina-league-permissions.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina: Better Auth + D1 administrator recognition and scoped read-only summaries.
 * This does NOT grant write access. League administration and site administration
 * are separate permissions, verified from the authenticated user every request.
 * Site-admin status NEVER grants private draft queue inspection to league admins.
 */
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const JSON_HEADERS = {
  'content-type':'application/json; charset=utf-8',
  'cache-control':'private, no-store',
  'vary':'Cookie',
  'x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow',
  'referrer-policy':'no-referrer'
};
const respond = (status,body)=>new Response(JSON.stringify(body),{status,headers:JSON_HEADERS});
const siteRoles = new Set(['admin','super_admin','superadmin']);
const isLeagueManager = isLeagueAdminRole;
const canon = value=>typeof value==='string'?value.trim().toLowerCase():'';

async function linkedLegacyIdentity(db,userId,email) {
  const row=await db.prepare('SELECT id FROM legacy_auth_users WHERE id = ? AND lower(email) = lower(?) LIMIT 1')
    .bind(userId,email).first();
  return !!row;
}

export async function siteAdminFor(db,userId) {
  const row=await db.prepare('SELECT role, status FROM site_admins WHERE user_id = ? LIMIT 1')
    .bind(userId).first();
  const role=canon(row?.role);
  if(canon(row?.status)!=='active'||!siteRoles.has(role))return {isSiteAdmin:false,isSuperAdmin:false,role:null};
  return {isSiteAdmin:true,isSuperAdmin:role==='super_admin'||role==='superadmin',role};
}

/** Publicly callable only through the auth-gated Worker handler below. */
export async function loadAdminAccess(db,userId,email) {
  if(!await linkedLegacyIdentity(db,userId,email))
    return {status:409,body:{error:'Account identity mapping mismatch'}};
  const site=await siteAdminFor(db,userId);
  // Admin access is scoped exclusively to active league memberships.
  const rows=await db.prepare(`
    SELECT m.league_id AS leagueId, l.name AS leagueName, m.role AS role
    FROM league_members m JOIN leagues l ON l.id=m.league_id
    WHERE m.user_id = ? AND m.status='active'
      AND m.role IN ('owner','admin','commissioner','manager')
      AND l.status='active'
    ORDER BY l.name COLLATE NOCASE LIMIT 150
  `).bind(userId).all();
  return {status:200,body:{
    siteAdmin:site,
    leagueAdministration:(rows.results||[]).map(x=>({leagueId:x.leagueId,leagueName:x.leagueName,role:x.role})),
    source:'cloudflare-d1-staging',
    readOnly:true
  }};
}
async function count(db,query,...params) {
  const result=await db.prepare(query).bind(...params).first();
  return Math.max(0,Number(result?.total||0));
}
export async function loadLeagueAdminOverview(db,userId,email,leagueId){
  if(!await linkedLegacyIdentity(db,userId,email))
    return {status:409,body:{error:'Account identity mapping mismatch'}};
  const membership=await db.prepare(`
    SELECT l.id AS leagueId,l.name AS leagueName,m.role AS role
    FROM league_members m JOIN leagues l ON l.id=m.league_id
    WHERE m.league_id=? AND m.user_id=? AND m.status='active'
      AND m.role IN ('owner','admin','commissioner','manager') AND l.status='active'
    LIMIT 1
  `).bind(leagueId,userId).first();
  // 404 avoids revealing the existence of another league's admin resources.
  if(!membership || !isLeagueManager(membership.role))
    return {status:404,body:{error:'League administration not available'}};
  const season=await db.prepare(`
    SELECT id AS seasonId,name AS seasonName,status AS seasonStatus
    FROM league_seasons WHERE league_id=? AND status='active'
    ORDER BY created_at DESC,id DESC LIMIT 1
  `).bind(leagueId).first();
  const totals={
    activeMembers:await count(db,`SELECT COUNT(*) AS total FROM league_members WHERE league_id=? AND status='active'`,leagueId),
    pendingMembers:await count(db,`SELECT COUNT(*) AS total FROM league_members WHERE league_id=? AND status='pending'`,leagueId),
    pendingFranchiseClaims:await count(db,`SELECT COUNT(*) AS total FROM franchise_requests WHERE league_id=? AND status='pending'`,leagueId),
    activeFranchises:await count(db,`SELECT COUNT(*) AS total FROM franchises WHERE league_id=? AND status='active'`,leagueId),
    manualRosterTransactions:season
      ?await count(db,`SELECT COUNT(*) AS total FROM admin_roster_transactions WHERE league_id=? AND season_id=?`,leagueId,season.seasonId):0,
    openMvpWindows:season
      ?await count(db,`SELECT COUNT(*) AS total FROM sbl_mvp_matches WHERE league_id=? AND season_id=? AND voting_open=1`,leagueId,season.seasonId):0
  };
  return {status:200,body:{
    league:{leagueId:membership.leagueId,leagueName:membership.leagueName},
    role:membership.role,
    season:season||null,
    totals,
    readOnly:true,
    permissions:{canViewLeagueAdmin:true,canManageFranchiseClaims:false,canEditRosters:false,canSetMvpWindows:false,canInspectPrivateDraftQueues:false},
    source:'cloudflare-d1-staging'
  }};
}
export async function loadSiteAdminOverview(db,userId,email){
  if(!await linkedLegacyIdentity(db,userId,email))
    return {status:409,body:{error:'Account identity mapping mismatch'}};
  const admin=await siteAdminFor(db,userId);
  if(!admin.isSiteAdmin)
    return {status:403,body:{error:'Site administration requires an active site-admin role'}};
  return {status:200,body:{
    siteAdmin:admin,
    totals:{
      leagues:await count(db,`SELECT COUNT(*) AS total FROM leagues WHERE status='active'`),
      legacyAccounts:await count(db,`SELECT COUNT(*) AS total FROM legacy_auth_users`),
      activeMemberships:await count(db,`SELECT COUNT(*) AS total FROM league_members WHERE status='active'`),
      activeFranchises:await count(db,`SELECT COUNT(*) AS total FROM franchises WHERE status='active'`)
    },
    permissions:{canViewSiteAdmin:true,canInspectPrivateDraftQueues:false,canManageUsers:false,canDeleteLeagues:true},
    readOnly:true,source:'cloudflare-d1-staging'
  }};
}

/** All paths are GET-only, restricted to one authenticated pilot account. */
export async function handlePilotAdmin(request,env,ctx,getSession){
  const permissionPath=new URL(request.url).pathname.match(/^\/api\/pilot\/admin\/permissions\/([^/]+)$/);
  if(request.method!=='GET'&&!(permissionPath&&request.method==='POST'))return respond(405,{error:'Method not allowed'});
  if(permissionPath&&!UUID.test(permissionPath[1]))return respond(400,{error:'Invalid league identifier'});
  if(permissionPath&&request.method==='POST'&&request.headers.get('origin')!==new URL(request.url).origin)return respond(403,{error:'Invalid request origin'});
  if(env.AUTH_PILOT_ENABLED!=='true')return respond(404,{error:'Not found'});
  if(!env.AUTH_DB||typeof env.AUTH_DB.prepare!=='function'||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')
    return respond(503,{error:'Administrator service unavailable'});
  const path=new URL(request.url).pathname;
  const leaguePath=path.match(/^\/api\/pilot\/admin\/(overview|data-health)\/([^/]+)$/);
  if(path!=='/api/pilot/admin/access'&&path!=='/api/pilot/admin/site'&&!leaguePath&&!permissionPath)
    return respond(404,{error:'Unknown administrator endpoint'});
  if(leaguePath&&!UUID.test(leaguePath[2]))return respond(400,{error:'Invalid league identifier'});
  let session;
  try{session=await getSession(request,env,ctx);}catch{return respond(503,{error:'Session verification unavailable'});}
  const user=session?.user;
  if(!session?.session?.id||!user?.id||!user?.email)return respond(401,{error:'Sign in to the pilot first'});
  if (!(await authorizedPilotAccount(env,user)))
    return respond(403,{error:'Outside pilot'});
  try{
    if(permissionPath){
      if(!await linkedLegacyIdentity(env.AUTH_DB,user.id,user.email))return respond(409,{error:'Account identity mapping mismatch'});
      if(request.method==='GET'){const result=await loadLeaguePermissions(env.AUTH_DB,permissionPath[1],user.id);return respond(result.status,result.body);}
      if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return respond(415,{error:'JSON required'});
      const raw=await request.text();if(raw.length>4096)return respond(413,{error:'Request too large'});
      let body;try{body=JSON.parse(raw);}catch{return respond(400,{error:'Invalid request body'});}
      if(!UUID.test(body?.userId||''))return respond(400,{error:'Invalid member identifier'});
      const result=await changeLeagueAdmin(env.AUTH_DB,permissionPath[1],user.id,body.userId,body.role);return respond(result.status,result.body);
    }
    const result=path==='/api/pilot/admin/access'
      ?await loadAdminAccess(env.AUTH_DB,user.id,user.email)
      :path==='/api/pilot/admin/site'
        ?await loadSiteAdminOverview(env.AUTH_DB,user.id,user.email)
        :leaguePath[1]==='data-health'
          ?await loadLeagueDataHealth(env.AUTH_DB,user.id,user.email,leaguePath[2])
          :await loadLeagueAdminOverview(env.AUTH_DB,user.id,user.email,leaguePath[2]);
    return respond(result.status,result.body);
  }catch(e){
    console.warn('[Lamina admin] Access summary failed:',e?.message||'unknown');
    return respond(503,{error:'Administrator data unavailable'});
  }
}

// Commissioner/manager only. Each read is independently inspected so a malformed
// projection cannot turn all other data sources into an apparently empty season.
export async function loadLeagueDataHealth(db,userId,email,leagueId){
  const access=await loadLeagueAdminOverview(db,userId,email,leagueId);
  if(access.status!==200)return access;
  const {loadReadSection}=await import('./lamina-read.mjs');
  const sections={};
  const active=access.body.season;
  let snapshot=null;
  if(active){
    const row=await db.prepare("SELECT data,updated_at AS updatedAt FROM league_seasons WHERE league_id=? AND id=?").bind(leagueId,active.seasonId).first();
    try{
      const raw=typeof row?.data==='string'?JSON.parse(row.data):row?.data;
      const settings=raw?.settings;
      snapshot={status:settings&&typeof settings==='object'&&!Array.isArray(settings)?'settings_present':'settings_missing',
        updatedAt:row?.updatedAt||null,rosterKeys:settings?.rosters&&typeof settings.rosters==='object'&&!Array.isArray(settings.rosters)?Object.keys(settings.rosters).length:null,
        poolEntries:Array.isArray(settings?.freeAgency?.mons)?settings.freeAgency.mons.length:null,
        fixtureRounds:Array.isArray(settings?.fixture?.rounds)?settings.fixture.rounds.length:null};
    }catch{snapshot={status:'invalid_json'};}
  }
  const seasons=await db.prepare("SELECT id AS seasonId,name AS seasonName,status AS seasonStatus,updated_at AS updatedAt FROM league_seasons WHERE league_id=? ORDER BY created_at DESC LIMIT 30").bind(leagueId).all();
  for(const section of ['rosters','free-agency','season','replays','stats']){
    try{
      const result=await loadReadSection(db,userId,email,leagueId,section);
      if(result.status!==200){sections[section]={status:'unavailable',count:null};continue;}
      const p=result.body;
      const count=section==='rosters'?p.teams?.length:section==='free-agency'?p.pokemon?.length:section==='season'?p.matchCount:section==='stats'?p.metrics?.rosteredPokemon:p.reportedCount;
      sections[section]={status:p.dataStatus||p.status||p.fixtureStatus||'unknown',count:count??null};
      if(section==='rosters'&&p.reconciliation)sections[section].reconciliation=p.reconciliation;
    }catch{sections[section]={status:'projection_failed',count:null};}
  }
  return {status:200,body:{league:access.body.league,season:access.body.season,
    snapshot,seasons:seasons.results||[],sections,totals:access.body.totals,readOnly:true,source:'cloudflare-d1-staging'}};
}
