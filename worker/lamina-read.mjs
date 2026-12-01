/**
 * Lamina CP4.200 read-first batch. Deliberately scoped to the one-account staging
 * pilot. The API projects public league information; it never returns raw season
 * snapshots, admin notes, private queues, or raw replay parser data.
 */
import { loadPilotLeague } from './lamina-league.mjs';
import { projectPublishedFixtures } from './lamina-fixtures.mjs';

export const READ_SECTIONS = Object.freeze(['rosters','free-agency','season','stats','replays']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_HEADERS = {
  'content-type':'application/json; charset=utf-8',
  'cache-control':'private, no-store','vary':'Cookie',
  'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  'x-robots-tag':'noindex, nofollow'
};
const reply = (status,body)=>new Response(JSON.stringify(body),{status,headers:JSON_HEADERS});
const own = (o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const text = (x,max=140)=> typeof x==='string' && x.trim() && x.trim().length<=max ? x.trim() : null;
const key = value => {
  let x=String(value||'').toLowerCase().replace(/♀/g,'-f').replace(/♂/g,'-m');
  // Preserve distinct forms. Support common Showdown Mega spellings without
  // treating base and Mega species as the same owned Pokémon.
  x=x.replace(/^mega[ -]+(.+?)[ -]+([xy])$/,'$1-mega-$2')
    .replace(/^mega[ -]+(.+)$/,'$1-mega');
  return x.replace(/[^a-z0-9]/g,'');
};
const num = x=>x===null||x===undefined||x===''?null:(Number.isFinite(Number(x)) && Number(x)>=0 && Number(x)<=999 ? Number(x):null);

export function readSeasonSnapshot(raw) {
  const data = typeof raw==='string' ? JSON.parse(raw) : raw;
  if (!data || typeof data!=='object' || Array.isArray(data)) throw new Error('Invalid season snapshot');
  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))
    return { settings:{} };
  return data;
}

/** Exact franchise names are authoritative: do not infer ownership through approximate names. */
export function projectRosters(data) {
  const rosters = data?.settings?.rosters;
  if (rosters===undefined || rosters===null) return {status:'not_published',teams:[]};
  if (typeof rosters!=='object' || Array.isArray(rosters) || Object.keys(rosters).length>200) throw new Error('Invalid roster source');
  const teams = [];
  for (const [teamName, entries] of Object.entries(rosters)) {
    const franchiseName = text(teamName,160);
    if (!franchiseName || !Array.isArray(entries) || entries.length>80) throw new Error('Invalid roster');
    const pokemon=entries.map(item=>{
      const name=text(typeof item==='string'?item:item?.name,120);
      if (!name) throw new Error('Invalid Pokémon entry');
      return {name, points:num(typeof item==='string'?null:item?.points)};
    });
    teams.push({franchiseName,pokemon,pokemonCount:pokemon.length,knownPoints:pokemon.reduce((a,x)=>a+(x.points||0),0)});
  }
  return {status:'published',teams:teams.sort((a,b)=>a.franchiseName.localeCompare(b.franchiseName))};
}

export function projectFreeAgency(data,rosters) {
  const pool=data?.settings?.freeAgency?.mons;
  if (pool===undefined || pool===null) return {status:'not_published',pokemon:[],available:0,taken:0};
  if (!Array.isArray(pool) || pool.length>3000) throw new Error('Invalid Free Agency pool');
  const owners=new Map();
  for (const team of rosters.teams) for(const mon of team.pokemon) {
    const k=key(mon.name);
    if (!owners.has(k)) owners.set(k,team.franchiseName);
    else if(owners.get(k)!==team.franchiseName) owners.set(k,'Multiple published rosters');
  }
  const used=new Set();
  const pokemon=pool.map(mon=>{
    const name=text(typeof mon==='string'?mon:mon?.name,120);
    if (!name) throw new Error('Invalid pool entry');
    const k=key(name);
    if (!k || used.has(k)) throw new Error('Duplicate or invalid pool entry');
    used.add(k);
    const owner=owners.get(k)||null;
    return {name,points:num(typeof mon==='string'?null:mon?.points),isMega:typeof mon==='string'?false:!!mon?.isMega,owner,availability:owner?'taken':rosters.status==='published'?'available':'unknown'};
  });
  return {status:rosters.status==='published'?'published':'ownership_unverified',pokemon,
    available:pokemon.filter(x=>x.availability==='available').length,
    taken:pokemon.filter(x=>x.availability==='taken').length,
    unknown:pokemon.filter(x=>x.availability==='unknown').length};
}

/** Active coaches only. Sitting-out franchises remain reserved but are not season participants. */
export function attachFranchiseDirectory(rosters,rows) {
  const participants=new Map();
  for(const row of rows) {
    const id=text(row.franchiseId,80),name=text(row.franchiseName,160);
    if (!id || !name) continue;
    if (!participants.has(name)) participants.set(name,{franchiseId:id,conference:text(row.conference,80),participation:row.participation==='sitting_out'?'sitting_out':row.participation==='participating'?'participating':'not_recorded'});
  }
  const visible=rosters.teams.filter(t=>participants.get(t.franchiseName)?.participation==='participating');
  return {...rosters,teams:visible.map(t=>({...t,franchise:participants.get(t.franchiseName)})),
    excludedCount:rosters.teams.length-visible.length,
    participatingFranchises:[...participants.entries()].filter(([,v])=>v.participation==='participating').map(([name])=>name)};
}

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
  // The migration contains two distinct replay tables. Do not add counts
  // blindly; dedupe by replay_id and never mix in legacy-season records.
  const a=await db.prepare(`SELECT replay_id AS replayId, created_at AS createdAt, 'league_replays' AS source
    FROM league_replays WHERE league_id = ? AND season_id = ?
    ORDER BY created_at DESC LIMIT 201`).bind(leagueId,seasonId).all();
  const b=await db.prepare(`SELECT replay_id AS replayId, created_at AS createdAt, 'replays' AS source
    FROM replays WHERE league_id = ? AND season_id = ?
    ORDER BY created_at DESC LIMIT 201`).bind(leagueId,seasonId).all();
  const seen=new Map();
  for(const row of [...(a.results||[]),...(b.results||[])]){
    const id=text(row.replayId,220);
    if(!id || id.startsWith('__') || seen.has(id)) continue;
    seen.set(id,{replayId:id,createdAt:text(row.createdAt,80),source:row.source});
  }
  const entries=[...seen.values()].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  return {replays:entries.slice(0,100),reportedCount:entries.length,partial:entries.length>100||(a.results||[]).length===201||(b.results||[]).length===201};
}

export async function loadReadSection(db,userId,email,leagueId,section){
  const overview=await loadPilotLeague(db,userId,email,leagueId);
  if (overview.status!==200) return overview;
  const league={leagueId:overview.body.league.leagueId,leagueName:overview.body.league.leagueName};
  const seasonRow=await activeSeason(db,leagueId);
  const season=seasonRow?{id:seasonRow.seasonId,name:seasonRow.seasonName,status:seasonRow.seasonStatus}:null;
  const base={league,season,readOnly:true,source:'cloudflare-d1-staging',section};
  if (!seasonRow) return {status:200,body:{...base,status:'no_active_season',items:[]}};
  const data=readSeasonSnapshot(seasonRow.seasonData);
  if (section==='rosters') {
    const p=attachFranchiseDirectory(projectRosters(data),await directory(db,leagueId,season.id));
    return {status:200,body:{...base,...p}};
  }
  if (section==='free-agency') {
    const p=projectFreeAgency(data,projectRosters(data));
    return {status:200,body:{...base,...p,ownershipSource:'published_season_rosters',lastUpdated:'snapshot_only'}};
  }
  if (section==='season') {
    return {status:200,body:{...base,...projectPublishedFixtures(data)}};
  }
  if (section==='replays') {
    return {status:200,body:{...base,status:'metadata_only',...await replayMetadata(db,leagueId,season.id)}};
  }
  if (section==='stats') {
    const rosters=projectRosters(data),pool=projectFreeAgency(data,rosters);
    const picks=await db.prepare(`SELECT COUNT(*) AS pickCount FROM draft_picks
      WHERE league_id = ? AND season_id = ? AND reverted_at IS NULL`).bind(leagueId,season.id).first();
    const teamCount=rosters.teams.length;
    return {status:200,body:{...base,status:'overview_only',metrics:{publishedRosters:teamCount,
      rosteredPokemon:rosters.teams.reduce((n,t)=>n+t.pokemonCount,0),
      draftPicks:Number(picks?.pickCount||0), freeAgencyPool:pool.pokemon.length,
      availablePokemon:pool.available,takenPokemon:pool.taken},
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
  if(session.user.email.trim().toLowerCase()!==env.AUTH_PILOT_EMAIL.trim().toLowerCase())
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
