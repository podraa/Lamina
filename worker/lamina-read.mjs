import {readReplayIndex} from './lamina-replay-index.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina CP4.200 read-first batch. Deliberately scoped to the one-account staging
 * pilot. The API projects public league information; it never returns raw season
 * snapshots, admin notes, private queues, or raw replay parser data.
 */
import { loadPilotLeague } from './lamina-league.mjs';
import { projectPublishedFixtures } from './lamina-fixtures.mjs';
import {readSeasonSnapshot,projectRosters,projectFreeAgency,attachFranchiseDirectory,reconcileOwnership} from './lamina-ownership.mjs';
export {readSeasonSnapshot,projectRosters,projectFreeAgency,attachFranchiseDirectory} from './lamina-ownership.mjs';

export const READ_SECTIONS = Object.freeze(['rosters','free-agency','season','stats','replays','draft']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_HEADERS = {
  'content-type':'application/json; charset=utf-8',
  'cache-control':'private, no-store','vary':'Cookie',
  'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  'x-robots-tag':'noindex, nofollow'
};
const reply = (status,body)=>new Response(JSON.stringify(body),{status,headers:JSON_HEADERS});
const text=(x,max=140)=>typeof x==='string'&&x.trim()&&x.trim().length<=max?x.trim():null;
async function activeSeason(db,leagueId){
  return db.prepare(`SELECT id AS seasonId, name AS seasonName, status AS seasonStatus, data AS seasonData
    FROM league_seasons WHERE league_id = ? AND status = 'active'
    ORDER BY created_at DESC, id DESC LIMIT 1`).bind(leagueId).first();
}
async function directory(db,leagueId,seasonId){
  const rows=await db.prepare(`SELECT f.id AS franchiseId, f.name AS franchiseName,
    f.conference AS conference, sm.status AS participation
    FROM franchise_assignments a
    JOIN franchises f ON f.id = a.franchise_id AND f.league_id = a.league_id
    JOIN league_members m ON m.user_id = a.user_id AND m.league_id = a.league_id AND m.status = 'active'
    LEFT JOIN league_season_memberships sm
      ON sm.league_id = a.league_id AND sm.user_id = a.user_id AND sm.season_id = ?
    WHERE a.league_id = ? AND a.status = 'active' AND f.status = 'active'
    ORDER BY f.name ASC LIMIT 200`).bind(seasonId||'',leagueId).all();
  return rows.results||[];
}
async function replayMetadata(db,leagueId,seasonId) {
  const index=await readReplayIndex(db,leagueId,seasonId,{metadata:true});
  const entries=index.entries.map(e=>({replayId:e.replayId,createdAt:text(e.createdAt,80),source:e.source,conflict:e.conflict})).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  return {replays:entries.slice(0,100),reportedCount:entries.length,conflictCount:index.conflictIds.length,partial:index.truncated||entries.length>100||index.conflictIds.length>0};
}

export async function loadReadSection(db,userId,email,leagueId,section){
  const overview=await loadPilotLeague(db,userId,email,leagueId);
  if (overview.status!==200) return overview;
  return projectLeagueReadSection(db,{leagueId:overview.body.league.leagueId,leagueName:overview.body.league.leagueName},section);
}
// Internal projector: callers must independently authorize the exact league.
export async function projectLeagueReadSection(db,league,section){
  const leagueId=league.leagueId;
  const seasonRow=await activeSeason(db,leagueId);
  const season=seasonRow?{id:seasonRow.seasonId,name:seasonRow.seasonName,status:seasonRow.seasonStatus}:null;
  const base={league,season,readOnly:true,source:'cloudflare-d1-staging',section};
  if (!seasonRow) return {status:200,body:{...base,status:'no_active_season',items:[]}};
  // Replay metadata is independent of the roster/fixture JSON. A damaged
  // season snapshot must not hide already imported replay IDs.
  if (section==='replays') return {status:200,body:{...base,status:'metadata_only',...await replayMetadata(db,leagueId,season.id)}};
  if(section==='draft'){
    const rows=(await db.prepare(`SELECT pick_number AS pickNumber,team AS franchise,mon_name AS name,points FROM draft_picks
      WHERE league_id=? AND season_id=? AND reverted_at IS NULL ORDER BY pick_number ASC,id ASC LIMIT 5001`).bind(leagueId,season.id).all()).results||[];
    const picks=[],seen=new Set();let invalid=0;
    for(const row of rows.slice(0,5000)){
      const number=row.pickNumber,franchise=text(row.franchise,160),name=text(row.name,120);
      if(!Number.isSafeInteger(number)||number<1||!franchise||!name||seen.has(number)){invalid++;continue;}
      seen.add(number);picks.push({pickNumber:number,franchise,name,points:Number.isSafeInteger(row.points)&&row.points>=0?row.points:null});
    }
    return {status:200,body:{...base,status:picks.length?'recorded':'no_recorded_picks',picks,partial:rows.length>5000||invalid>0,invalidRecords:invalid}};
  }
  const data=readSeasonSnapshot(seasonRow.seasonData);
  if (section==='rosters' || section==='free-agency') {
    const rows=await directory(db,leagueId,season.id);
    let ownership;
    if(section==='rosters')ownership=reconcileOwnership(data,rows,{includePool:false});
    else{
      // A damaged roster source must not hide a valid published catalogue.
      // All catalogue entries remain unverified, never falsely available.
      let rosterValid=true;try{projectRosters(data);}catch{rosterValid=false;}
      if(!rosterValid){
        const p=projectFreeAgency(data,{status:'not_published',teams:[]});
        return {status:200,body:{...base,...p,reconciliationStatus:'reconciliation_required',
          dataStatus:'roster_projection_failed',lastUpdated:'snapshot_only'}};
      }
      ownership=reconcileOwnership(data,rows);
    }
    const p=section==='rosters'?ownership.rosters:ownership.freeAgency;
    return {status:200,body:{...base,...p,reconciliationStatus:ownership.status,
      reconciliation:ownership.report,ownershipSource:ownership.ownershipSource,
      lastUpdated:'snapshot_only',dataStatus:p.status==='not_published'?'missing_snapshot_data':ownership.status==='reconciled'?'verified':'requires_reconciliation'}};
  }
  if (section==='season') {
    return {status:200,body:{...base,...projectPublishedFixtures(data)}};
  }
  if (section==='stats') {
    const rows=await directory(db,leagueId,season.id);
    let ownership=null,pool=null;
    try{ownership=reconcileOwnership(data,rows,{includePool:false});}catch{}
    try{pool=ownership?reconcileOwnership(data,rows).freeAgency:projectFreeAgency(data,{status:'not_published',teams:[]});}catch{}
    const rosters=ownership?.rosters;
    const picks=await db.prepare(`SELECT COUNT(*) AS pickCount FROM draft_picks
      WHERE league_id = ? AND season_id = ? AND reverted_at IS NULL`).bind(leagueId,season.id).first();
    const teamCount=rosters?.teams.length??null;
    return {status:200,body:{...base,status:'overview_only',reconciliationStatus:ownership?.status||'reconciliation_required',
      reconciliation:ownership?.report||null,ownershipSource:ownership?.ownershipSource||null,
      projectionWarnings:[...(!rosters?['roster_projection_failed']:[]),...(!pool?['pool_projection_failed']:[])],
      metrics:{publishedRosters:teamCount,
      rosteredPokemon:rosters?rosters.teams.reduce((n,t)=>n+t.pokemonCount,0):null,
      draftPicks:Number(picks?.pickCount||0), freeAgencyPool:pool?.pokemon.length??null,
      availablePokemon:pool?.available??null,takenPokemon:pool?.taken??null},
      warning:'Detailed replay-derived Pokémon performance statistics are not yet migrated.'}};
  }
  return {status:404,body:{error:'Unknown section'}};
}

export async function handlePilotRead(request,env,ctx,getSession){
  if(request.method!=='GET') return reply(405,{error:'Method not allowed'});
  if(env.AUTH_PILOT_ENABLED!=='true') return reply(404,{error:'Not found'});
  if(!env.AUTH_DB || typeof env.AUTH_DB.prepare!=='function' || !env.AUTH_PILOT_EMAIL || typeof getSession!=='function')
    return reply(503,{error:'Lamina read service unavailable'});
  const parts=new URL(request.url).pathname.split('/');
  const section=parts.length===6&&parts[1]==='api'&&parts[2]==='pilot'&&parts[3]==='read'?parts[4]:'';
  const leagueId=parts[5]||'';
  if(!READ_SECTIONS.includes(section)||!uuid.test(leagueId))return reply(400,{error:'Invalid section or league'});
  let session;
  try {session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
  if(!session?.session?.id||!session?.user?.id||!session?.user?.email)
    return reply(401,{error:'Sign in to the pilot first'});
  if (!(await authorizedPilotAccount(env,session.user)))
    return reply(403,{error:'Outside pilot'});
  try{
    const result=await loadReadSection(env.AUTH_DB,session.user.id,session.user.email,leagueId,section);
    return reply(result.status,result.body);
  }catch(e){
    console.warn('[Lamina read] '+section+' projection failed:',e?.message||'unknown');
    return reply(503,{error:'League read data temporarily unavailable'});
  }
}

/** On staging only, opt-in to Cloudflare read page on the existing page URLs. */
export function shouldServeReadView(url,env){
  const pages=['/rosters.html','/free-agency.html','/season.html','/stats.html','/replays.html'];
  if(!pages.includes(url.pathname)||url.searchParams.get('lamina_d1_preview')!=='1') return false;
  if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_BASE_URL) return false;
  try{
    const base=new URL(env.AUTH_BASE_URL);
    return base.protocol==='https:'&&url.origin===base.origin&&
      url.hostname.startsWith('battle-tower-staging.')&&url.hostname.endsWith('.workers.dev');
  }catch{return false;}
}
export async function serveReadView(request,env){
  const asset=await env.ASSETS.fetch(new Request(new URL('/lamina-read.html',request.url),{method:'GET'}));
  const headers=new Headers(asset.headers);
  headers.set('cache-control','private, no-store'); headers.set('x-robots-tag','noindex, nofollow');
  headers.set('x-content-type-options','nosniff');headers.set('referrer-policy','no-referrer');
  return new Response(asset.body,{status:asset.status,headers});
}
