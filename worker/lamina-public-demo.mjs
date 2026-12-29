// A single deliberately published guest snapshot. Never grant anonymous access to member APIs.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const KEY='$.laminaPublicDemoV1';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow'};
const send=(status,body,head=false)=>new Response(head?null:JSON.stringify(body),{status,headers});
const label=(x,max=160)=>{if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('Invalid public label');return x.trim();};
const integer=(x,min=0,max=2000)=>{if(!Number.isInteger(x)||x<min||x>max)throw Error('Invalid public count');return x;};
const points=x=>{if(x===null)return null;if(!Number.isFinite(x)||x<0||x>999)throw Error('Invalid roster points');return x;};
const list=(x,max)=>{if(!Array.isArray(x)||x.length>max)throw Error('Invalid public list');return x;};
const norm=x=>x.trim().toLowerCase();
const matchKey=(week,a,b)=>JSON.stringify([norm(week),...[norm(a),norm(b)].sort()]);
// Public analytics are deliberately limited to anonymous aggregate battle evidence.
// An owner and site admin must explicitly opt in when (re)publishing.
const count=x=>integer(x,0,1000000);
const damage=x=>{if(!Number.isFinite(x)||x<0||x>10000000)throw Error('Invalid damage');return Math.round(x*10)/10;};
function projectAnalytics(x,teams,verified){
 const replayCount=integer(x.replayCount,0,Math.min(verified,300));
 if(typeof x.partial!=='boolean')throw Error('Invalid analytics coverage');
 const seen=new Set();
 const pokemon=list(x.pokemon,400).map(p=>{
  const team=label(p.team),name=label(p.name,120),k=norm(team)+'|'+norm(name);
  if(!teams.has(norm(team))||seen.has(k))throw Error('Invalid analytics franchise or species');seen.add(k);
  const brought=integer(p.brought,0,replayCount),entered=integer(p.entered,0,replayCount);
  const moves=list(p.moves,12).map(m=>({name:label(m.name,100),games:integer(m.games,1,replayCount),uses:count(m.uses)}));
  const items=list(p.items,6).map(m=>({name:label(m.name,100),games:integer(m.games,1,replayCount)}));
  return {team,name,brought,entered,kills:count(p.kills),deaths:count(p.deaths),damageDealt:damage(p.damageDealt),damageTaken:damage(p.damageTaken),moves,items};
 });
 return {replayCount,partial:x.partial,pokemon};
}
// Consume the existing canonical replay fact projection, never raw logs,
// usernames, replay identifiers, private prep notes, or ownership episodes.
export function buildDemoAnalytics(facts,{partial=false}={}){
 const items=new Map();
 for(const game of facts.scoutingGames||[])for(const lineup of game.lineups||[]){
  const team=game.teams?.[game.franchiseIds?.indexOf(lineup.franchiseId)];
  if(!team)continue;
  for(const record of lineup.records||[]){
   if(!Array.isArray(record.items))continue;
   const k=lineup.franchiseId+'|'+record.formId,counts=items.get(k)||new Map();
   for(const item of new Set(record.items)){counts.set(item,(counts.get(item)||0)+1);}
   items.set(k,counts);
  }
 }
 const pokemon=(facts.pokemon||[]).slice(0,400).map(p=>({
  team:p.franchiseName,name:p.species,brought:p.games,entered:p.sentInGames,kills:p.kills,deaths:p.deaths,damageDealt:p.damageDealt,damageTaken:p.damageTaken,
  moves:(p.observedMoves||[]).slice(0,12).map(m=>({name:m.name,games:m.games,uses:m.uses})),
  items:[...(items.get(p.franchiseId+'|'+p.formId)||[])].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,6).map(([name,games])=>({name,games}))
 }));
 return {replayCount:facts.replaysAttributed,partial:!!(partial||facts.status==='partial'||facts.truncated||facts.scoutingLimited||(facts.pokemon||[]).length>400),pokemon};
}
// Used both at publication and read time. Never pass through nested values or
// trust a stored JSON blob to have only public fields.
export function publicDemoProjection(x){
 if(x?.version!==1)throw Error('Unsupported demo snapshot');
 const publishedAt=label(x.publishedAt,40);if(!Number.isFinite(Date.parse(publishedAt)))throw Error('Invalid publication date');
 const groups=list(x.groups,10).map(g=>({name:label(g.name),teams:list(g.teams,200).map(t=>({
  team:label(t.team),rank:integer(t.rank,1,200),wins:integer(t.wins),losses:integer(t.losses),
  games:integer(t.games),differential:integer(t.differential,-12000,12000)
 }))}));
 const teams=new Set();for(const g of groups)for(const t of g.teams){if(teams.has(norm(t.team))||t.games!==t.wins+t.losses)throw Error('Invalid standings');teams.add(norm(t.team));}
 const seen=new Set();let matches=0,verified=0;
 const rounds=list(x.rounds,80).map(r=>{const week=label(r.week,80);return {week,matches:list(r.matches,80).map(m=>{
  const home=label(m.home),away=label(m.away),k=matchKey(week,home,away);
  if(norm(home)===norm(away)||seen.has(k))throw Error('Ambiguous fixture');seen.add(k);matches++;
  if(m.result===null)return {home,away,result:null};
  const winner=label(m.result.winner),homeScore=integer(m.result.homeScore,0,6),awayScore=integer(m.result.awayScore,0,6);
  if(!teams.has(norm(home))||!teams.has(norm(away))||homeScore===awayScore||norm(winner)!==norm(homeScore>awayScore?home:away))throw Error('Invalid match result');
  verified++;return {home,away,result:{winner,homeScore,awayScore}};
 })};});
 if(!matches||matches>2000||!teams.size)throw Error('No published competition');
 const rosterNames=new Set();
 const rosters=list(x.rosters,200).map(r=>{const team=label(r.team);if(!teams.has(norm(team))||rosterNames.has(norm(team)))throw Error('Invalid roster team');rosterNames.add(norm(team));return {team,pokemon:list(r.pokemon,80).map(p=>({name:label(p.name,120),points:points(p.points)}))};});
 return {version:1,league:label(x.league),season:label(x.season),publishedAt,groups,rounds,rosters,matchCount:matches,verifiedMatches:verified,...(x.analytics?{analytics:projectAnalytics(x.analytics,teams,verified)}:{})};
}

export function buildDemoSnapshot({league,season,fixture,ladder,rosters,analytics,publishedAt=new Date().toISOString()}){
 if(fixture.fixtureStatus!=='published'||ladder.partialReplayIndex||ladder.status!=='verified_fixture_based')throw Error('Published fixtures and a complete replay index are required');
 const map=new Map();
 for(const r of ladder.matchResults){const k=matchKey(r.week,r.home,r.away);if(map.has(k))throw Error('Ambiguous verified result');map.set(k,r);}
 const groups=ladder.groups.map(g=>({name:g.name,teams:g.standings.map(t=>({team:t.team,rank:t.rank,wins:t.wins,losses:t.losses,games:t.games,differential:t.differential}))}));
 const participants=new Set(groups.flatMap(g=>g.teams.map(t=>norm(t.team))));
 const rounds=fixture.rounds.map(r=>({week:r.week,matches:r.matches.map(m=>{
  const q=map.get(matchKey(r.week,m.home,m.away));
  if(!q)return {home:m.home,away:m.away,result:null};
  const aligned=norm(q.home)===norm(m.home);
  return {home:m.home,away:m.away,result:{winner:q.winner,homeScore:aligned?q.homeScore:q.awayScore,awayScore:aligned?q.awayScore:q.homeScore}};
 })}));
 return publicDemoProjection({version:1,league,season,publishedAt,groups,rounds,rosters:rosters.teams.filter(t=>participants.has(norm(t.franchiseName))).map(t=>({team:t.franchiseName,pokemon:t.pokemon.map(p=>({name:p.name,points:p.points??null}))})),...(analytics?{analytics}:{})});
}

async function loadDemoSource(db,leagueId,season,{includeAnalytics=false}={}){
 const [{projectPublishedFixtures},{projectLadder},{readSeasonReplayInputs,fixtureStatRows,projectReplayFacts,rosterAtWeek},{projectRosters,readSeasonSnapshot}]=await Promise.all([
  import('./lamina-fixtures.mjs'),import('./lamina-ladder.mjs'),import('./lamina-replay-facts.mjs'),import('./lamina-ownership.mjs')
 ]);
 const fixture=projectPublishedFixtures(season.data);
 const people=(await db.prepare(`SELECT f.name AS franchiseName,sm.status AS participation
  FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id
  JOIN league_members m ON m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active'
  JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=?
  WHERE a.league_id=? AND a.status='active' AND f.status='active' AND sm.status='participating'
  ORDER BY f.name LIMIT 201`).bind(season.id,leagueId).all()).results||[];
 if(people.length>200)throw Error('Too many participants');
 const replay=await readSeasonReplayInputs(db,leagueId,season.id);
 const evidence=[];
 const ladder=projectLadder(season.data,fixture,people,replay.rows,replay.aliases,{coachEvidence:evidence});
 let analytics;
 if(includeAnalytics){
  const verified=new Set(evidence.map(r=>r.replayId));
  const canonical=fixtureStatRows(replay.rows.filter(r=>r.source==='league_replays'),replay.aliases,season.data).filter(r=>verified.has(r.replayId));
  const rows=canonical.slice(0,300);
  const movements=(await db.prepare('SELECT id,transaction_type AS transactionType,operations,metadata,created_at AS createdAt FROM admin_roster_transactions WHERE league_id=? AND season_id=? ORDER BY created_at DESC,id DESC LIMIT 1001').bind(leagueId,season.id).all()).results||[];
  const cache=new Map(),rosterForWeek=week=>{const k=String(week??'');if(!cache.has(k))cache.set(k,rosterAtWeek(season.data,movements,week,{historyComplete:movements.length<=1000,weeklyEligibility:true}));return cache.get(k);};
  const facts=projectReplayFacts(rows,replay.aliases,{scouting:true,rosterForWeek,allowObservedTiming:true});
  analytics=buildDemoAnalytics(facts,{partial:replay.partial||canonical.length!==evidence.length||canonical.length>rows.length||movements.length>1000});
 }
 return {fixture,ladder:{...ladder,partialReplayIndex:replay.partial},rosters:projectRosters(readSeasonSnapshot(season.data)),analytics};
}
const ownerGuard="EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=leagues.id AND m.user_id=? AND m.role='owner' AND m.status='active') AND EXISTS(SELECT 1 FROM site_admins a WHERE a.user_id=? AND lower(trim(a.status))='active' AND lower(trim(a.role)) IN ('admin','super_admin','superadmin'))";
const otherGuard="NOT EXISTS(SELECT 1 FROM leagues other WHERE other.id<>leagues.id AND other.status='active' AND json_type(other.state,'"+KEY+"')='object')";
async function adminState(db,league,user){
 const row=await db.prepare("SELECT name,json_extract(state,'"+KEY+"') AS snapshot FROM leagues WHERE id=? AND status='active' AND "+ownerGuard).bind(league,user,user).first();
 if(!row)return null;
 const existing=await db.prepare("SELECT 1 AS present FROM leagues WHERE id<>? AND status='active' AND json_type(state,'"+KEY+"')='object' LIMIT 1").bind(league).first();
 let published=null;
 if(row.snapshot){try{const x=publicDemoProjection(JSON.parse(row.snapshot));published={season:x.season,publishedAt:x.publishedAt,analytics:!!x.analytics?.replayCount};}catch{published={invalid:true};}}
 return {leagueName:row.name,published,otherPublished:!!existing};
}
export async function publicDemo(request,env){
 if(!['GET','HEAD'].includes(request.method))return send(405,{error:'Method not allowed'});
 const head=request.method==='HEAD';
 if(new URL(request.url).search)return send(400,{error:'No query parameters accepted'},head);
 try{
  const rows=(await env.AUTH_DB.prepare("SELECT json_extract(state,'"+KEY+"') AS snapshot FROM leagues WHERE status='active' AND json_type(state,'"+KEY+"')='object' LIMIT 2").all()).results||[];
  if(rows.length!==1)return send(404,{error:'No public demo is published'},head);
  return send(200,publicDemoProjection(JSON.parse(rows[0].snapshot)),head);
 }catch{return send(503,{error:'Public demo unavailable'},head);}
}
export async function managePublicDemo(request,env,ctx,getSession,{loadSource=loadDemoSource,authorize}={}){
 const url=new URL(request.url),league=url.pathname.split('/').at(-1);
 if(!UUID.test(league)||env.AUTH_PILOT_ENABLED!=='true')return send(404,{error:'Not found'});
 if(!['GET','POST'].includes(request.method))return send(405,{error:'Method not allowed'});
 try{
  const session=await getSession(request,env,ctx);
  const authorized=authorize??(await import('./lamina-account-access.mjs')).authorizedPilotAccount;
  if(!session?.session?.id||!session?.user?.id||!await authorized(env,session.user))return send(401,{error:'Sign in first'});
  const db=env.AUTH_DB,user=session.user.id;
  const current=await adminState(db,league,user);
  if(!current)return send(403,{error:'League owner and site admin access required'});
  if(request.method==='GET')return send(200,current);
  if(request.headers.get('origin')!==url.origin)return send(403,{error:'Invalid origin'});
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return send(415,{error:'JSON required'});
  const raw=await request.text();if(raw.length>2048)return send(413,{error:'Request too large'});
  let p;try{p=JSON.parse(raw);}catch{return send(400,{error:'Invalid JSON'});}
  if(!p||p.confirm!==true)return send(400,{error:'Explicit confirmation required'});
  if(p.action==='unpublish'){
   const r=await db.prepare("UPDATE leagues SET state=json_remove(COALESCE(state,'{}'),'"+KEY+"'),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND "+ownerGuard).bind(league,user,user).run();
   if(r.meta?.changes!==1)return send(409,{error:'Publication changed; refresh'});
   return send(200,await adminState(db,league,user));
  }
  if(p.action!=='publish'||!UUID.test(p.seasonId||''))return send(400,{error:'Select the active season'});
  if(current.otherPublished)return send(409,{error:'Withdraw the existing demo before publishing another league'});
  const season=await db.prepare("SELECT id,name,data FROM league_seasons WHERE league_id=? AND id=? AND status='active' AND (SELECT count(*) FROM league_seasons WHERE league_id=? AND status='active')=1").bind(league,p.seasonId,league).first();
  if(!season)return send(409,{error:'Select the single active season'});
  let snapshot;try{const source=await loadSource(db,league,season,{includeAnalytics:p.includeAnalytics===true});snapshot=buildDemoSnapshot({...source,analytics:p.includeAnalytics===true?source.analytics:undefined,league:current.leagueName,season:season.name});}catch{return send(409,{error:'Published competition data could not be verified. Resolve fixture, roster or replay reconciliation first.'});}
  const data=JSON.stringify(snapshot);if(new TextEncoder().encode(data).length>300000)return send(409,{error:'Public snapshot too large'});
  const r=await db.prepare("UPDATE leagues SET state=json_set(COALESCE(state,'{}'),'"+KEY+"',json(?)),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND name=? AND (state IS NULL OR json_type(state)='object') AND "+ownerGuard+" AND "+otherGuard+" AND EXISTS(SELECT 1 FROM league_seasons WHERE league_id=leagues.id AND id=? AND status='active' AND name=? AND data=?) AND (SELECT count(*) FROM league_seasons WHERE league_id=leagues.id AND status='active')=1").bind(data,league,current.leagueName,user,user,season.id,season.name,season.data).run();
  if(r.meta?.changes!==1)return send(409,{error:'Competition data or permissions changed; refresh and try again'});
  return send(200,await adminState(db,league,user));
 }catch{return send(503,{error:'Public demo management unavailable'});}
}
