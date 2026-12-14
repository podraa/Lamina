import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
import {fixtureAliases,knownMapping} from './lamina-showdown-mapper.mjs';
/** Commissioner-only fixture publication. Explicit reviewed corrections may
 * replace unplayed fixtures, with transactional replay and MVP guards. */
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
const key=m=>JSON.stringify([m.week,m.home,m.away]);
const flatten=rounds=>rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})));
export function planFixture(snapshot,rounds,participants,{allowCorrections=false}={}){
 const data=typeof snapshot==='string'?JSON.parse(snapshot):structuredClone(snapshot);
 if(!data?.settings||typeof data.settings!=='object'||Array.isArray(data.settings))throw Error('Season settings unavailable');
 const current=projectPublishedFixtures(data),next=projectPublishedFixtures({settings:{fixture:{rounds}}});
 if(!next.matchCount)throw Error('At least one fixture match required');
 const allowed=new Set(participants),seen=new Set(),roundKeys=new Set();
 for(const round of next.rounds){
   const weekKey=String(round.week).toLowerCase().replace(/^week\s*/,'').trim();
   if(roundKeys.has(weekKey))throw Error('Duplicate round');
   roundKeys.add(weekKey);
   const teams=new Set();
   for(const m of round.matches){
     if(m.home===m.away||!allowed.has(m.home)||!allowed.has(m.away))throw Error('Fixture must use participating franchise names');
     if(teams.has(m.home)||teams.has(m.away))throw Error('A franchise appears twice in a round');
     teams.add(m.home);teams.add(m.away);seen.add(key({...m,week:round.week}));
   }
 }
 const removed=flatten(current.rounds).filter(m=>!seen.has(key(m)));
 if(removed.length&&!allowCorrections)throw Error('Existing published matches cannot be removed or renamed without review');
 if(current.rounds.some((r,i)=>next.rounds[i]?.week!==r.week))throw Error('Existing round order cannot change');
 const rawRounds=data.settings.fixture?.rounds||[];
 const preserved=next.rounds.map((r,i)=>{
   const old=rawRounds[i],projected=current.rounds[i];
   if(!old||!projected)return r;
   const oldMatches=new Map(projected.matches.map((m,j)=>[key({...m,week:r.week}),old.matches[j]]));
   return {...old,matches:r.matches.map(m=>oldMatches.get(key({...m,week:r.week}))||m)};
 });
 data.settings.fixture={...(data.settings.fixture||{}),rounds:preserved};
 return {data,matchCount:next.matchCount,previousCount:current.matchCount,removed};
}
async function context(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 if(!isLeagueAdminRole(access.body.league.role))return res(404,{error:'League management not available'});
 const season=await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 if(!season)return res(409,{error:'No active season'});
 const rows=await db.prepare("SELECT f.name AS franchiseName FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=? AND sm.status='participating' WHERE a.league_id=? AND a.status='active' ORDER BY f.name LIMIT 201").bind(season.seasonId,leagueId).all();
 const participants=(rows.results||[]).map(x=>x.franchiseName);
 if(participants.length>200||new Set(participants).size!==participants.length)return res(409,{error:'Franchise directory requires reconciliation'});
 return res(200,{season,participants,league:access.body.league});
}
export function resolveFixtureNames(rounds,participants,mapping){
 const allowed=new Set(participants),norm=x=>String(x??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const resolve=value=>{
  if(allowed.has(value))return value;
  const exact=participants.filter(n=>norm(n)===norm(value));
  if(exact.length===1)return exact[0];
  const result=knownMapping(value,mapping.accounts,mapping.aliases,mapping.teamMap);
  if(result.account?.participation==='participating'&&allowed.has(result.account.franchiseName))return result.account.franchiseName;
  throw Error('Cannot resolve "'+String(value)+'" to a participating franchise ('+result.status+'). Check User Management > Showdown mapping or use the exact franchise name.');
 };
 return rounds.map(r=>({...r,matches:r.matches.map(m=>({...m,home:resolve(m.home),away:resolve(m.away)}))}));
}
export async function loadFixtureEditor(db,userId,email,leagueId,enabled){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,participants,league}=c.body;
 return res(200,{league:{leagueId,leagueName:league.leagueName},season:{id:season.seasonId,name:season.seasonName},participants,
  ...projectPublishedFixtures(season.seasonData),writeAvailable:!!enabled});
}
export async function publishFixture(db,userId,email,leagueId,payload){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,participants}=c.body;
 if(payload?.seasonId!==season.seasonId)return res(409,{error:'Active season changed; refresh'});
 const current=projectPublishedFixtures(season.seasonData);
 const correction=payload.mode==='correct';
 if(correction&&JSON.stringify(payload.previousRounds)!==JSON.stringify(current.rounds))return res(409,{error:'Published fixture changed since the editor was opened; refresh'});
 let plan;try{
  let rounds=payload.rounds;
  const projected=projectPublishedFixtures({settings:{fixture:{rounds}}});
  if(projected.rounds.some(r=>r.matches.some(m=>!participants.includes(m.home)||!participants.includes(m.away)))){
   const mapping=await fixtureAliases(db,userId,email,leagueId,season.seasonId);
   rounds=resolveFixtureNames(projected.rounds,participants,mapping);
  }
  plan=planFixture(season.seasonData,rounds,participants,{allowCorrections:correction});
 }catch(e){return res(400,{error:e.message});}
 // Replay attribution is week + franchise pair. Unknown mappings protect the entire replay week.
 const removed=JSON.stringify(plan.removed.map(m=>[m.week,m.home,m.away]));
 const tables=plan.removed.length?new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('lamina_mvp_assignments','lamina_mvp_publications')").bind().all()).results.map(x=>x.name)):new Set();
 const guards=[];const guardArgs=[];
 if(plan.removed.length){
  const exact=t=>"EXISTS(SELECT 1 FROM json_each(?) x JOIN "+t+" v ON v.week=json_extract(x.value,'$[0]') AND v.home_team=json_extract(x.value,'$[1]') AND v.away_team=json_extract(x.value,'$[2]') WHERE v.league_id=league_seasons.league_id AND v.season_id=league_seasons.id)";
  for(const t of ['sbl_mvp_ballots','sbl_mvp_matches',...(tables.has('lamina_mvp_publications')?['lamina_mvp_publications']:[])]){
   guards.push(' AND NOT '+exact(t));guardArgs.push(removed);
  }
  const wk=x=>{const v="replace(replace(lower(trim("+x+")),'week',''),' ','')";return "(CASE WHEN "+v+"<>'' AND "+v+" NOT GLOB '*[^0-9]*' THEN CAST(CAST("+v+" AS INTEGER) AS TEXT) ELSE "+v+" END)";};
  const normalized=x=>"lower(replace(replace(replace(replace(replace("+x+",' ',''),'_',''),'-',''),'.',''),'''',''))";
  const mapped=side=>"SELECT DISTINCT f.name FROM showdown_account_aliases a JOIN franchise_assignments fa ON fa.league_id=a.league_id AND fa.user_id=a.user_id AND fa.status='active' JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members lm ON lm.league_id=a.league_id AND lm.user_id=a.user_id AND lm.status='active' JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=r.season_id AND sm.status='participating' WHERE a.league_id=r.league_id AND "+normalized("a.showdown_username")+"="+normalized("json_extract(r.replay_data,'$.players."+side+"')");
  for(const t of ['league_replays','replays']){
   const a=mapped('p1'),b=mapped('p2');
   guards.push(" AND NOT EXISTS(SELECT 1 FROM json_each(?) x JOIN "+t+" r ON r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id WHERE substr(r.replay_id,1,2)<>'__' AND (NOT json_valid(r.replay_data) OR json_extract(r.replay_data,'$.week') IS NULL OR ("+wk("json_extract(r.replay_data,'$.week')")+"="+wk("json_extract(x.value,'$[0]')")+" AND ((SELECT COUNT(*) FROM ("+a+"))<>1 OR (SELECT COUNT(*) FROM ("+b+"))<>1 OR (("+a+") IN (json_extract(x.value,'$[1]'),json_extract(x.value,'$[2]')) AND ("+b+") IN (json_extract(x.value,'$[1]'),json_extract(x.value,'$[2]')))))))");
   guardArgs.push(removed);
  }
 }
 if(typeof db.batch!=='function')return res(503,{error:'Transactional writes unavailable'});
 const token=crypto.randomUUID();
 plan.data.settings.fixture.publicationId=token;
 const updated=JSON.stringify(plan.data);
 // Compare exact snapshot and participant directory at write time. The
 // publication token ties the audit INSERT to this particular update.
 const q=String.raw`
 UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP
 WHERE league_id=? AND id=? AND status='active' AND data=?
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))
 AND NOT EXISTS(SELECT 1 FROM json_each(?) expected WHERE NOT EXISTS(
  SELECT 1 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active'
  JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active'
  JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=league_seasons.id AND sm.status='participating'
  WHERE a.league_id=league_seasons.league_id AND a.status='active' AND f.name=expected.value))`;
 const used=[...new Set(flatten(plan.data.settings.fixture.rounds).flatMap(m=>[m.home,m.away]))];
 const audit=JSON.stringify({seasonId:season.seasonId,publicationId:token,previousMatches:plan.previousCount,publishedMatches:plan.matchCount,removed:plan.removed,previousRounds:current.rounds});
 const results=await db.batch([
  db.prepare(q+guards.join('')).bind(updated,leagueId,season.seasonId,season.seasonData,userId,JSON.stringify(used),...guardArgs),
  ...(plan.removed.length&&tables.has('lamina_mvp_assignments')?[db.prepare("DELETE FROM lamina_mvp_assignments WHERE league_id=? AND season_id=? AND EXISTS(SELECT 1 FROM league_seasons s WHERE s.id=lamina_mvp_assignments.season_id AND s.league_id=lamina_mvp_assignments.league_id AND json_extract(s.data,'$.settings.fixture.publicationId')=?) AND EXISTS(SELECT 1 FROM json_each(?) x WHERE week=json_extract(x.value,'$[0]') AND home_team=json_extract(x.value,'$[1]') AND away_team=json_extract(x.value,'$[2]'))").bind(leagueId,season.seasonId,token,removed)]:[]),
  db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'fixture_publish','Manual fixture published',?,league_id FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.fixture.publicationId')=?").bind(userId,audit,leagueId,season.seasonId,token)
 ]);
 if(changed(results[0])!==1)return res(409,{error:'Fixture changed, participation changed, or a removed matchup has a replay or MVP voting record. Review affected matches and refresh.'});
 if(changed(results.at(-1))!==1)return res(503,{error:'Fixture audit not confirmed'});
 return res(200,{saved:true,matchCount:plan.matchCount});
}
export function fixtureWritesEnabled(env){return env.LAMINA_FIXTURE_WRITE_ENABLED!=='false'&&(env.LAMINA_FIXTURE_WRITE_ENABLED==='true'||env.LAMINA_WRITE_PILOT_ENABLED==='true');}
export async function handleFixtureWrite(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/fixture-editor\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league'});
 const enabled=fixtureWritesEnabled(env);
 if(request.method==='POST'&&!enabled)return reply(423,{error:'Fixture writes disabled until cutover'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 if(!session?.session?.id||!session?.user?.id||!session?.user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,session.user))return reply(403,{error:'Outside pilot'});
 try{
  let r;
  if(request.method==='GET')r=await loadFixtureEditor(env.AUTH_DB,session.user.id,session.user.email,match[1],enabled);
  else{
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   const raw=await request.text();if(raw.length>250000)return reply(413,{error:'Fixture too large'});
   let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
   r=await publishFixture(env.AUTH_DB,session.user.id,session.user.email,match[1],body);
  }
  return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina fixture editor]',e?.message||'unknown');return reply(503,{error:'Fixture editor unavailable'});}
}
