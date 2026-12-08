/** Isolated read-only broadcast briefing. No private coach notes, draft queues,
 * pending trades, votes, raw replay IDs or inferred hidden sets. */
import {siteAdminFor} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadReadSection} from './lamina-read.mjs';
import {loadPilotReplayFacts,formId} from './lamina-replay-facts.mjs';
import {loadLadder} from './lamina-ladder.mjs';
import {loadPilotFixtures} from './lamina-fixtures.mjs';
import {projectTradeHistory} from './lamina-trade-history.mjs';
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const list=x=>Array.isArray(x)?x:[];
const n=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
const week=x=>String(x??'').trim().replace(/^week\s*/i,'').toLowerCase();
const pair=(a,b)=>JSON.stringify([a,b].sort());
const fixtureKey=(w,a,b)=>JSON.stringify([week(w),pair(a,b)]);
const safeLabel=x=>typeof x==='string'?x.slice(0,160):'';
const order=(a,b)=>week(a.week).localeCompare(week(b.week),undefined,{numeric:true})||n(a.uploadtime)-n(b.uploadtime);
export function buildBroadcastDesk(roster,facts,ladder,fixtures){
 const games=list(facts.detail?.games).slice().sort(order);
 const standings=new Map(list(ladder.groups).flatMap(g=>list(g.standings)).map(t=>[t.team,t]));
 const teams=list(roster.teams).map(t=>{
  const name=t.franchiseName,teamGames=games.filter(g=>list(g.teams).includes(name));
  // Only exact six-member, verified lineups with explicit preview coverage
  // enter the bring-frequency denominator. Partial games are not absences.
  const complete=teamGames.filter(g=>{
    const brought=list(g.pokemon).filter(m=>m.franchiseName===name&&n(m.games)>0);
    return (g.previewCoverage?g.previewCoverage[name]===true:g.partialSideRosters===0)&&new Set(brought.map(m=>m.formId)).size===6&&brought.length===6&&brought.every(m=>m.formId);
  });
  const completeSet=new Set(complete);
  const record=standings.get(name);
  const rosterRows=list(t.pokemon).map(p=>{
    const id=formId(p.name),monGames=teamGames.flatMap(g=>list(g.pokemon).filter(m=>m.franchiseName===name&&m.formId===id).map(m=>({g,m})));
    const entered=monGames.filter(({m})=>n(m.sentInGames)>0);
    const moves=new Map();
    for(const {m} of entered)for(const move of list(m.observedMoves)){
      if(!move.name||!n(move.uses))continue;
      const old=moves.get(move.name)||{name:move.name,games:0,uses:0};old.games++;old.uses+=n(move.uses);moves.set(move.name,old);
    }
    const completeBrings=complete.filter(g=>list(g.pokemon).some(m=>m.franchiseName===name&&m.formId===id&&n(m.games)>0)).length;
    // A known presence remains evidence even if the sixth slot is unresolved.
    // Only complete previews establish an absence; never count unknown slots as benching.
    const verifiedGames=new Set(monGames.filter(({m})=>n(m.games)>0||n(m.sentInGames)>0).map(({g})=>g));
    // A same-side, exact-form replay observation establishes that the coach
    // brought this Pokémon even when historical roster ownership is uncertain.
    // It is not authority to credit any performance or rewrite past ownership.
    const replayGames=new Set(teamGames.filter(g=>list(g.battleView?.pokemon).some(m=>m.franchiseName===name&&m.formId===id&&(n(m.games)>0||n(m.sentInGames)>0))));
    const seenGames=new Set([...verifiedGames,...replayGames]);
    const replayOnlyBrings=[...seenGames].filter(g=>!verifiedGames.has(g)).length;
    const observedBrings=seenGames.size, reviewedGames=teamGames.length;
    const bringExact=reviewedGames>0&&teamGames.every(g=>completeSet.has(g)||seenGames.has(g));
    const sum=key=>monGames.reduce((a,{m})=>a+n(m[key]),0);
    const rosterTimingUnverified=monGames.some(({m})=>m.rosterTimingUnverified===true);
    const performancePartial=replayOnlyBrings>0||!bringExact||facts.detail?.limited===true||facts.partialImport===true;
    const healingKnown=monGames.length>0&&monGames.every(({m})=>m.healingProvidedKnown===true&&typeof m.healingProvided==='number');
    return {id,name:p.name,points:typeof p.points==='number'?p.points:null,brings:completeBrings,bringGames:complete.length,observedBrings,reviewedGames,bringExact,replayOnlyBrings,performancePartial,rosterTimingUnverified,recordedAppearances:verifiedGames.size,enteredGames:entered.length,
      kills:monGames.length?sum('kills'):null,deaths:monGames.length?sum('deaths'):null,assists:monGames.length?sum('assists'):null,damage:monGames.length?sum('damageDealt'):null,
      healing:healingKnown?sum('healingProvided'):null,observedMoves:[...moves.values()].sort((a,b)=>b.games-a.games||b.uses-a.uses||a.name.localeCompare(b.name)).slice(0,8)};
  }).sort((a,b)=>b.observedBrings-a.observedBrings||b.brings-a.brings||b.recordedAppearances-a.recordedAppearances||n(b.damage)-n(a.damage)||a.name.localeCompare(b.name));
  const recent=teamGames.slice(-4).reverse().map(g=>{
    const idx=g.teams.indexOf(name),opponent=g.teams[1-idx],rows=list(g.pokemon).filter(m=>m.franchiseName===name&&n(m.games)>0);
    const observed=list(g.battleView?.pokemon).filter(m=>m.franchiseName===name&&(n(m.games)>0||n(m.sentInGames)>0));
    // Raw replay observations are display-only, not current-roster attribution.
    const unique=items=>[...new Map(items.filter(m=>m.formId&&m.species).map(m=>[m.formId,m])).values()];
    const raw=unique(observed),verified=unique(rows),useObserved=raw.length>verified.length&&raw.length<=6;
    return {week:g.week,opponent,winner:g.winner===name?'W':g.winner===opponent?'L':'?',complete:completeSet.has(g),lineupSource:useObserved?'observed':'matched',lineup:(useObserved?raw:verified).map(m=>safeLabel(m.species)).filter(Boolean)};
  });
  const lastCoach=teamGames.slice().reverse().map(g=>g.coaches?.[g.teams.indexOf(name)]).find(Boolean)||null;
  return {name,colour:/^#[a-f0-9]{6}$/i.test(t.colour||'')?t.colour:null,lastRecordedCoach:lastCoach,record:record?{wins:record.wins,losses:record.losses,games:record.games,differential:record.differential,rank:record.rank}:null,recordedGames:teamGames.length,completeLineups:complete.length,partialLineups:teamGames.length-complete.length,roster:rosterRows,recent};
 });
 const names=new Set(teams.map(t=>t.name)),completed=new Set(list(ladder.matchResults).map(r=>fixtureKey(r.week,r.home,r.away)));
 const matches=list(fixtures.rounds).flatMap(r=>list(r.matches).map(m=>({week:r.week,home:m.home,away:m.away}))).filter(m=>m.home!==m.away&&names.has(m.home)&&names.has(m.away)&&!completed.has(fixtureKey(m.week,m.home,m.away)));
 const rosterReview=games.flatMap(g=>list(g.rosterDiagnostics).map(d=>({week:g.week,team:safeLabel(d.team),observed:safeLabel(d.observed),candidates:list(d.candidates).map(safeLabel),reason:safeLabel(d.reason),movementEvidence:list(d.movementEvidence).slice(0,8).map(m=>({kind:safeLabel(m.kind),week:Number.isInteger(m.week)?m.week:null,effectiveAt:safeLabel(m.effectiveAt),reason:safeLabel(m.reason)}))}))).slice(0,600);
 return {teams,matches,rosterReview,coverage:{observedTimingRecoveries:facts.observedTimingRecoveries||0,recordedGames:games.length,partial:!!(facts.partialImport||facts.detail?.limited||facts.detail?.excluded||facts.unresolvedRosterForms||facts.partialSideRosters||facts.excludedNonFixtureReplays||ladder.partialReplayIndex||roster.reconciliationStatus!=='reconciled'),rosterStatus:roster.reconciliationStatus||'unknown',resultIndexPartial:!!ladder.partialReplayIndex}};
}
export function broadcastMovements(rows){return projectTradeHistory(rows).trades.filter(t=>t.status==='effective'&&Number.isInteger(t.effectiveWeek)&&t.effectiveWeek>0).map(t=>({key:JSON.stringify([t.effectiveWeek,t.kind,t.franchises]),week:t.effectiveWeek,kind:t.kind,franchises:t.franchises})).slice(0,100);}
export async function loadBroadcastDesk(db,userId,email,leagueId,loaders={roster:loadReadSection,facts:loadPilotReplayFacts,ladder:loadLadder,fixtures:loadPilotFixtures}){
 if(!(await siteAdminFor(db,userId)).isSiteAdmin)return res(403,{error:'Site admin access required'});
 // Existing loaders independently verify league membership and identity.
 const parts=await Promise.all([loaders.roster(db,userId,email,leagueId,'rosters'),loaders.facts(db,userId,email,leagueId,{detail:true,diagnostics:true}),loaders.ladder(db,userId,email,leagueId),loaders.fixtures(db,userId,email,leagueId)]);
 const failure=parts.find(x=>x.status!==200);if(failure)return res(failure.status,{error:'Selected league data unavailable'});
 const [roster,facts,ladder,fixtures]=parts.map(x=>x.body);
 const season=roster.season,league=roster.league;
 if(!season){if(parts.some(x=>x.body.league?.leagueId!==leagueId||x.body.season))return res(409,{error:'Season changed while building briefing; refresh'});if(!(await siteAdminFor(db,userId)).isSiteAdmin)return res(403,{error:'Site admin access required'});return res(200,{league,season:null,readOnly:true,siteAdmin:true,teams:[],matches:[],coverage:{recordedGames:0,partial:true}});}
 if(parts.some(x=>x.body.league?.leagueId!==leagueId||x.body.season?.id!==season.id))return res(409,{error:'Season changed while building briefing; refresh'});
 const movementRows=(await db.prepare("SELECT season_name AS seasonName,created_at AS createdAt,transaction_type AS transactionType,operations,metadata FROM admin_roster_transactions WHERE league_id=? AND season_id=? AND transaction_type IN ('manual_trade','roster_edit') ORDER BY created_at DESC,id DESC LIMIT 201").bind(leagueId,season.id).all()).results||[];
 // Recheck role after asynchronous reads and before emitting private briefing.
 if(!(await siteAdminFor(db,userId)).isSiteAdmin)return res(403,{error:'Site admin access required'});
 return res(200,{league,season:{id:season.id,name:season.name},readOnly:true,siteAdmin:true,...buildBroadcastDesk(roster,facts,ladder,fixtures),movements:broadcastMovements(movementRows)});
}
export async function handleBroadcastDesk(request,env,ctx,getSession){
 if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return reply(503,{error:'Broadcast desk unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/admin\/broadcast-desk\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league identifier'});
 try{
  const session=await getSession(request,env,ctx),user=session?.user;
  if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
  if(!(await authorizedPilotAccount(env,user)))return reply(403,{error:'Account access required'});
  const result=await loadBroadcastDesk(env.AUTH_DB,user.id,user.email,match[1]);return reply(result.status,result.body);
 }catch{return reply(503,{error:'Broadcast desk unavailable'});}
}
