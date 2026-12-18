import {buildCoachHints} from './lamina-discord-matching.mjs';
import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
import {loadLadder} from './lamina-ladder.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {policyReady,policyState,eligible,autoAssign,releaseResult,saveReviewerSelection} from './lamina-mvp-policy.mjs';
/**
 * Lamina CP4.201: current-season MVP read model and feature-gated 3/2/1 coach vote.
 * The live Supabase workflow stays authoritative until formal migration cutover.
 * A caller-provided league ID selects a resource; it never confers access.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {formId} from './lamina-replay-facts.mjs';
import {readSeasonSnapshot,projectRosters} from './lamina-ownership.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const canon=x=>String(x??'').trim().toLowerCase();
const result=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'
}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
function flatFixture(snapshot){
 const fixture=projectPublishedFixtures(snapshot);
 return fixture.rounds.flatMap(round=>round.matches.map(m=>({week:round.week,home:m.home,away:m.away})));
}
function key(m){return JSON.stringify([m.week,m.home,m.away]);}
function findMatch(matches,payload){
 return matches.find(m=>m.week===payload?.week&&m.home===payload?.home&&m.away===payload?.away)||null;
}
export function verifyMatchPicks(candidates,picks){
 if(!Array.isArray(picks)||picks.length!==3||picks.some(x=>typeof x!=='string'||!x.trim()||x.length>100))return null;
 const keys=picks.map(formId);if(keys.some(x=>!x)||new Set(keys).size!==3)return null;
 const allowed=new Map(candidates.map(x=>[formId(x),x]));
 const approved=keys.map(x=>allowed.get(x)||null);
 return approved.every(Boolean)?approved:null;
}
// Historical manual-window mode only. Live regular-season voting uses verified replay candidates.
export function verifyPicks(snapshot,match,picks){
 if(!Array.isArray(picks)||picks.length!==3||picks.some(x=>typeof x!=='string'||!x.trim()||x.length>100))
   return null;
 if(new Set(picks.map(canon)).size!==3)return null;
 const teams=projectRosters(readSeasonSnapshot(snapshot)).teams;
 const candidates=new Map();
 for(const team of teams){
  if(team.franchiseName!==match.home&&team.franchiseName!==match.away)continue;
  for(const mon of team.pokemon) candidates.set(canon(mon.name),mon.name);
 }
 if(candidates.size<3)return null;
 const approved=picks.map(x=>candidates.get(canon(x))||null);
 return approved.every(Boolean)?approved:null;
}
async function scoped(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const season=await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1")
   .bind(leagueId).first();
 if(!season)return result(200,{league:access.body.league,season:null,matches:[],readOnly:true,status:'no_active_season'});
 const published=flatFixture(season.seasonData);
 const participating=access.body.seasons.some(s=>s.seasonId===season.seasonId&&s.myParticipationStatus==='participating');
 return result(200,{access:access.body,season,published,participating});
}
// Automatic voting mode derives completed matches from verified fixture results.
function isSeasonClosed(season){return !!JSON.parse(season.seasonData).settings?.laminaMvpClosedAt;}
async function completedGames(db,userId,email,leagueId,season){
 const ladder=await loadLadder(db,userId,email,leagueId,{includeMvpCandidates:true});
 if(ladder.status!==200||ladder.body.season?.id!==season.seasonId||ladder.body.partialReplayIndex)throw Error('Verified results unavailable');
 return {keys:new Set(ladder.body.matchResults.map(key)),candidates:new Map(ladder.body.matchResults.map(m=>[key(m),m.mvpCandidates||[]])),complete:ladder.body.playedMatches>0&&ladder.body.unverifiedMatches===0};
}
async function autoWindow(db,userId,email,leagueId,season,match,completed=null){
 if(isSeasonClosed(season))return result(409,{error:'Regular-season voting has ended'});
 completed??=await completedGames(db,userId,email,leagueId,season);
 if(!completed.keys.has(key(match)))return result(409,{error:'Awaiting a verified match result'});
 // Materialize the window only on an eligible ballot attempt. Never reopen a released match.
 const sql="INSERT INTO sbl_mvp_matches(league_id,season_id,week,home_team,away_team,voting_open,updated_by) SELECT s.league_id,s.id,?,?,?,1,? FROM league_seasons s WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=? AND NOT EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=s.league_id AND p.season_id=s.id AND p.week=? AND p.home_team=? AND p.away_team=?) ON CONFLICT(league_id,season_id,week,home_team,away_team) DO UPDATE SET voting_open=1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP WHERE sbl_mvp_matches.voting_open=0";
 await db.prepare(sql).bind(match.week,match.home,match.away,userId,leagueId,season.seasonId,season.seasonData,match.week,match.home,match.away).run();
 return result(200,{ready:true});
}
// Counts only, never disclose another voter's picks. Validate the two distinct
// participating franchise owners and the single assigned independent reviewer.
async function ballotProgress(db,leagueId,seasonId){
 const rows=await db.prepare(`SELECT b.week,b.home_team AS home,b.away_team AS away,
 SUM(CASE WHEN b.voter_role='coach' THEN 1 ELSE 0 END) AS coaches,
 SUM(CASE WHEN b.voter_role='admin' THEN 1 ELSE 0 END) AS admins,
 COUNT(DISTINCT CASE WHEN b.voter_role='coach' THEN (
 SELECT f.name FROM franchise_assignments fa JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active'
 JOIN league_members lm ON lm.league_id=fa.league_id AND lm.user_id=fa.user_id AND lm.status='active'
 JOIN league_season_memberships sm ON sm.league_id=fa.league_id AND sm.season_id=b.season_id AND sm.user_id=fa.user_id AND sm.status='participating'
 WHERE fa.league_id=b.league_id AND fa.user_id=b.voter_id AND fa.status='active' AND f.name IN(b.home_team,b.away_team) LIMIT 1) END) AS validCoaches,
 SUM(CASE WHEN b.voter_role='admin' AND EXISTS(SELECT 1 FROM lamina_mvp_assignments a WHERE a.league_id=b.league_id AND a.season_id=b.season_id AND a.week=b.week AND a.home_team=b.home_team AND a.away_team=b.away_team AND a.admin_id=b.voter_id)
 AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots c WHERE c.league_id=b.league_id AND c.season_id=b.season_id AND c.week=b.week AND c.home_team=b.home_team AND c.away_team=b.away_team AND c.voter_role='coach' AND c.voter_id=b.voter_id)
 THEN 1 ELSE 0 END) AS validAdmins
 FROM sbl_mvp_ballots b WHERE b.league_id=? AND b.season_id=? GROUP BY b.week,b.home_team,b.away_team LIMIT 2001`).bind(leagueId,seasonId).all();
 if((rows.results||[]).length>2000)throw Error('MVP progress limit exceeded');
 return new Map((rows.results||[]).map(x=>[key(x),{coaches:Number(x.coaches),admins:Number(x.admins),complete:Number(x.coaches)===2&&Number(x.admins)===1&&Number(x.validCoaches)===2&&Number(x.validAdmins)===1}]));
}
async function closeSeasonVoting(db,userId,email,leagueId,payload){
 const ctx=await scoped(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {access,season}=ctx.body;
 if(!isLeagueAdminRole(access?.league?.role))return result(404,{error:'League management not available'});
 if(!season||payload.seasonId!==season.seasonId||payload.confirm!==true)return result(409,{error:'Confirm the active season before closing voting'});
 if(isSeasonClosed(season))return result(409,{error:'Voting already closed'});
 const completed=await completedGames(db,userId,email,leagueId,season);
 if(!completed.complete)return result(409,{error:'Resolve all regular-season results before closing voting'});
 const progress=await ballotProgress(db,leagueId,season.seasonId);
 if(ctx.body.published.some(m=>!progress.get(key(m))?.complete))return result(409,{error:'Every game needs both player ballots and one assigned independent admin ballot before voting closes'});
 const stamp=new Date().toISOString(),token=crypto.randomUUID();
 const q="UPDATE league_seasons SET data=json_set(data,'$.settings.laminaMvpClosedAt',?,'$.settings.laminaMvpCloseRevision',?),updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))";
 const gate="EXISTS(SELECT 1 FROM league_seasons s WHERE s.league_id=? AND s.id=? AND json_extract(s.data,'$.settings.laminaMvpCloseRevision')=?)";
 const r=await db.batch([db.prepare(q).bind(stamp,token,leagueId,season.seasonId,season.seasonData,userId),db.prepare("UPDATE sbl_mvp_matches SET voting_open=0,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND season_id=? AND voting_open=1 AND "+gate).bind(userId,leagueId,season.seasonId,leagueId,season.seasonId,token),db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'mvp_season_close','Closed regular-season MVP voting',?,? WHERE "+gate).bind(userId,JSON.stringify({seasonId:season.seasonId,closedAt:stamp}),leagueId,leagueId,season.seasonId,token)]);
 return changed(r[0])===1&&changed(r[2])===1?result(200,{saved:true,closedAt:stamp}):result(409,{error:'Season changed; refresh'});
}
export async function loadPilotMvp(db,userId,email,leagueId,{writeAvailable=false,automatic=false}={}){
 const ctx=await scoped(db,userId,email,leagueId);
 if(ctx.status!==200||!ctx.body.season)return ctx;
 const {access,season,published,participating}=ctx.body;
 const installed=await policyReady(db);
 const policy=installed?await policyState(db,leagueId,season.seasonId):{admins:[],assignments:[],publications:[]};
 const assigned=new Map(policy.assignments.map(x=>[key(x),x.adminId])),released=new Map(policy.publications.map(x=>[key(x),x.releasedAt]));
 const admin=policy.admins.find(x=>x.adminId===userId);
 const [windows,votes,closed]=await Promise.all([
  db.prepare("SELECT w.week,w.home_team AS home,w.away_team AS away,w.voting_open AS isOpen, EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='admin') AS hasAdminBallot FROM sbl_mvp_matches w WHERE w.league_id=? AND w.season_id=? LIMIT 2001")
    .bind(leagueId,season.seasonId).all(),
  db.prepare("SELECT week,home_team AS home,away_team AS away,voter_role AS role,first_pick AS firstPick,second_pick AS secondPick,third_pick AS thirdPick,submitted_at AS submittedAt FROM sbl_mvp_ballots WHERE league_id=? AND season_id=? AND voter_id=? LIMIT 2001")
    .bind(leagueId,season.seasonId,userId).all(),
  installed?db.prepare(`SELECT b.week,b.home_team AS home,b.away_team AS away,b.first_pick AS firstPick,b.second_pick AS secondPick,b.third_pick AS thirdPick
    FROM sbl_mvp_ballots b JOIN lamina_mvp_publications p ON p.league_id=b.league_id AND p.season_id=b.season_id AND p.week=b.week AND p.home_team=b.home_team AND p.away_team=b.away_team
    WHERE b.league_id=? AND b.season_id=? LIMIT 6001`).bind(leagueId,season.seasonId).all():Promise.resolve({results:[]})
 ]);
 const completed=automatic?await completedGames(db,userId,email,leagueId,season):null,seasonClosed=automatic&&isSeasonClosed(season);
 const windowMap=new Map((windows.results||[]).map(w=>[key(w),w]));
 const mine=new Map();
 for(const v of votes.results||[]){
  const k=key(v);if(!mine.has(k))mine.set(k,[]);
  mine.get(k).push({role:v.role,firstPick:v.firstPick,secondPick:v.secondPick,thirdPick:v.thirdPick,submittedAt:v.submittedAt});
 }
 const own=access.activeFranchise?.franchiseName;
 const manager=isLeagueAdminRole(access.league.role);
 const progress=manager&&installed?await ballotProgress(db,leagueId,season.seasonId):new Map();
 const names=manager?await db.prepare('SELECT p.id,p.username FROM profiles p JOIN league_members m ON m.user_id=p.id WHERE m.league_id=? AND m.status=\'active\' AND m.role IN (\'owner\',\'admin\',\'commissioner\',\'manager\') LIMIT 401').bind(leagueId).all().catch(()=>({results:[]})): {results:[]};
 const reviewerNames=new Map((names.results||[]).map(x=>[x.id,String(x.username||'').slice(0,80)]));
 const matches=published.map(m=>{
  const canCoachVote=!!own&&participating&&(m.home===own||m.away===own);
  const approved=automatic?(completed.candidates.get(key(m))||[]):verifyAvailableCandidates(season.seasonData,m);
  const ownBallots=mine.get(key(m))||[],window=windowMap.get(key(m));
  const canAdminVote=manager&&admin?.selected!==false&&assigned.get(key(m))===userId&&eligible(admin,m)&&!canCoachVote;
  const releasedAt=released.get(key(m))||null;
  return {...m,votingOpen:!releasedAt&&(automatic?!seasonClosed&&completed.keys.has(key(m)):window?.isOpen===1),releasedAt,
   ...(automatic?{completed:completed.keys.has(key(m))}:{}),
   canCoachVote,canAdminVote,canManageWindow:manager,ownBallots,
   ...(automatic?{candidateSource:approved.length>=3?'verified_replay':'awaiting_verified_participants'}:{}),
   ...(manager?{reviewerAssigned:assigned.has(key(m)),reviewerLabel:assigned.has(key(m))?(reviewerNames.get(assigned.get(key(m)))||'Assigned admin'):null,ballotProgress:progress.get(key(m))||{coaches:0,admins:0,complete:false}}:{}),
   candidates:canCoachVote?approved:[],adminCandidates:canAdminVote?approved:[]};
 });
 const publishedKeys=new Set(published.map(key)),totals=new Map(),matchTotals=new Map();
 const truncated=(closed.results||[]).length>6000;
 if(!truncated)for(const b of closed.results||[]){
   if(!publishedKeys.has(key(b)))continue;
   for(const [name,points] of [[b.firstPick,3],[b.secondPick,2],[b.thirdPick,1]]){
     const k=canon(name);if(!k)continue;
     const row=totals.get(k)||{name,points:0,firsts:0,votes:0};
     row.points+=points;row.firsts+=points===3?1:0;row.votes++;totals.set(k,row);
     const mk=key(b),local=matchTotals.get(mk)||new Map(),entry=local.get(k)||{name,points:0};entry.points+=points;local.set(k,entry);matchTotals.set(mk,local);
   }
 }
 return result(200,{league:{leagueId,leagueName:access.league.leagueName},
  season:{id:season.seasonId,name:season.seasonName},matches:matches.map(m=>({...m,...(m.releasedAt&&!truncated?{result:[...(matchTotals.get(key(m))||new Map()).values()].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name))}:{})})),
  ...(manager?{reviewerSelection:policy.selection??null,reviewerWorkloads:policy.admins.map((a,i)=>({adminId:a.adminId,selected:a.selected!==false,label:[reviewerNames.get(a.adminId),a.franchises.join(' / ')].filter(Boolean).join(' · ')||'Non-playing admin '+(i+1)+' · '+a.adminId.slice(-6),mine:a.adminId===userId,count:policy.assignments.filter(x=>x.adminId===a.adminId).length,byRound:[...new Set(published.map(m=>m.week))].map(week=>({week,count:policy.assignments.filter(x=>x.adminId===a.adminId&&x.week===week).length}))})),assignedMatches:policy.assignments.length}:{}),
  viewer:{participating:!!participating,leagueAdmin:manager,selectedReviewer:!!admin&&admin.selected!==false},
  ...(manager?{allBallotsComplete:published.length>0&&published.every(m=>progress.get(key(m))?.complete)}:{}),
  policyReady:installed,automaticVoting:automatic,seasonVotingClosed:seasonClosed,regularSeasonComplete:completed?.complete??false,
  totals:truncated?[]:[...totals.values()].sort((a,b)=>b.points-a.points||b.firsts-a.firsts||a.name.localeCompare(b.name)),
  totalsStatus:truncated?'limit_exceeded':'explicitly_released_only',
  readOnly:!writeAvailable||!installed,writeAvailable:writeAvailable&&installed,source:'cloudflare-d1-staging',
  notice:'Ballots and totals stay private until an admin explicitly releases a result.'});
}
function verifyAvailableCandidates(snapshot,match){
 const teams=projectRosters(readSeasonSnapshot(snapshot)).teams;
 const names=[];
 for(const team of teams) if(team.franchiseName===match.home||team.franchiseName===match.away)
  for(const mon of team.pokemon) if(!names.some(x=>canon(x)===canon(mon.name)))names.push(mon.name);
 return names.sort((a,b)=>a.localeCompare(b));
}

const managerRole=access=>isLeagueAdminRole(access?.league?.role);
async function coachDirectory(db,leagueId,seasonId){
 const rows=(await db.prepare("SELECT DISTINCT f.name AS franchise,m.user_id AS voterId FROM league_members m JOIN league_season_memberships sm ON sm.league_id=m.league_id AND sm.user_id=m.user_id AND sm.season_id=? AND sm.status='participating' JOIN franchise_assignments fa ON fa.league_id=m.league_id AND fa.user_id=m.user_id AND fa.status='active' JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active' WHERE m.league_id=? AND m.status='active' LIMIT 401").bind(seasonId,leagueId).all()).results||[];
 if(rows.length>400)throw Error('Coach directory limit exceeded');
 return rows;
}
const picksOf=b=>[b.firstPick,b.secondPick,b.thirdPick];
function tallyBallots(rows){
 const map=new Map();
 for(const b of rows)for(const [i,name] of picksOf(b).entries()){const k=canon(name);if(!k)continue;const x=map.get(k)||{name,points:0,firsts:0,votes:0};x.points+=3-i;x.firsts+=i===0?1:0;x.votes++;map.set(k,x);}
 return [...map.values()].sort((a,b)=>b.points-a.points||b.firsts-a.firsts||a.name.localeCompare(b.name));
}
// Explicit admin-only read. Never included in the ordinary coach response.
export async function loadPrivateMvp(db,userId,email,leagueId,{automatic=false,includeDiscordCoachHints=false}={}){
 const ctx=await scoped(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {access,season,published}=ctx.body;
 if(!managerRole(access))return result(404,{error:'League management not available'});
 if(!season)return result(409,{error:'No active season'});
 if(!await policyReady(db))return result(423,{error:'MVP publication migration required'});
 const id=season.seasonId;
 const [directory,policy,progress,ballots,windows,completed]=await Promise.all([
  coachDirectory(db,leagueId,id),policyState(db,leagueId,id),ballotProgress(db,leagueId,id),
  db.prepare("SELECT week,home_team AS home,away_team AS away,voter_id AS voterId,voter_role AS role,first_pick AS firstPick,second_pick AS secondPick,third_pick AS thirdPick,submitted_at AS submittedAt FROM sbl_mvp_ballots WHERE league_id=? AND season_id=? LIMIT 6001").bind(leagueId,id).all(),
  db.prepare("SELECT week,home_team AS home,away_team AS away,voting_open AS isOpen FROM sbl_mvp_matches WHERE league_id=? AND season_id=? LIMIT 2001").bind(leagueId,id).all(),
  automatic?completedGames(db,userId,email,leagueId,season):null
 ]);
 if((ballots.results||[]).length>6000||(windows.results||[]).length>2000)throw Error('MVP viewer limit exceeded');
 const names=(await db.prepare("SELECT DISTINCT p.id,p.username FROM profiles p JOIN league_members m ON m.user_id=p.id WHERE m.league_id=? AND m.status='active' LIMIT 401").bind(leagueId).all().catch(()=>({results:[]}))).results||[];
 if(names.length>400)throw Error('MVP name directory limit exceeded');
 const label=new Map(names.map(x=>[x.id,String(x.username||'').slice(0,80)]));
 // Internal Discord review opt-in only; normal private and coach responses
 // are unchanged. Alias lookup is constrained to this league.
 let discordHints=null;
 if(includeDiscordCoachHints){
  const aliases=(await db.prepare("SELECT user_id AS voterId,showdown_username AS alias FROM showdown_account_aliases WHERE league_id=? LIMIT 2001").bind(leagueId).all().catch(()=>({results:[]}))).results||[];
  discordHints=buildCoachHints(names,aliases.length<=2000?aliases:[]);
 }
 // Read the latest event for each ballot once, rather than a correlated scan
 // for each administrative log entry. Never return an old manual reference
 // when the coach has subsequently submitted their own vote.
 const manualLogs=await db.prepare("SELECT admin_id AS enteredBy,json_extract(metadata,'$.eventId') AS eventId,json_extract(metadata,'$.reference') AS reference FROM admin_logs WHERE league_id=? AND action_type='mvp_discord_ballot' AND json_extract(metadata,'$.seasonId')=? LIMIT 12001").bind(leagueId,id).all();
 if((manualLogs.results||[]).length>12000)throw Error('MVP audit limit exceeded');
 const provenance=new Map(),manualById=new Map((manualLogs.results||[]).map(x=>[x.eventId,x]));
 if(manualById.size){
  const latest=(await db.prepare("SELECT e.id,e.week,e.home_team AS home,e.away_team AS away,e.actor_id AS voterId FROM sbl_mvp_event_log e JOIN (SELECT MAX(rowid) AS latest FROM sbl_mvp_event_log WHERE league_id=? AND season_id=? AND event_type IN ('ballot_added','ballot_updated') GROUP BY week,home_team,away_team,actor_id) x ON e.rowid=x.latest LIMIT 6001").bind(leagueId,id).all()).results||[];
  if(latest.length>6000)throw Error('MVP audit limit exceeded');
  for(const e of latest){const manual=manualById.get(e.id);if(manual)provenance.set(JSON.stringify([key(e),e.voterId]),manual);}
 }
 const assigned=new Map(policy.assignments.map(x=>[key(x),x.adminId])),released=new Map(policy.publications.map(x=>[key(x),x.releasedAt])),open=new Map((windows.results||[]).map(x=>[key(x),x.isOpen===1]));
 const rows=ballots.results||[],groups=new Map(),publishedKeys=new Set(published.map(key));
 for(const b of rows){if(!groups.has(key(b)))groups.set(key(b),[]);groups.get(key(b)).push(b);}
 const matches=published.map(m=>{
  const k=key(m),saved=groups.get(k)||[],candidates=automatic?(completed.candidates.get(k)||[]):verifyAvailableCandidates(season.seasonData,m),releasedAt=released.get(k)||null;
  const votingOpen=!releasedAt&&(automatic?!isSeasonClosed(season)&&completed.keys.has(k):open.get(k)===true);
  const coachSlots=[m.home,m.away].map(franchise=>{const owners=directory.filter(x=>x.franchise===franchise);const unique=owners.length===1&&directory.filter(x=>x.voterId===owners[0].voterId).length===1;const voter=unique?owners[0]:null;
   return {franchise,label:voter?(label.get(voter.voterId)||franchise):franchise,eligible:!!voter,ballotPresent:!!voter&&saved.some(x=>x.role==='coach'&&x.voterId===voter.voterId),...(discordHints?{discordHints:voter?discordHints.get(voter.voterId)||[]:[]}:{})};});
  const votes=saved.map(b=>{const owner=directory.find(x=>x.voterId===b.voterId&&[m.home,m.away].includes(x.franchise)),manual=b.role==='coach'?provenance.get(JSON.stringify([k,b.voterId])):null;
   return {role:b.role,franchise:b.role==='coach'?owner?.franchise||null:null,label:label.get(b.voterId)||owner?.franchise||(b.role==='admin'?'Independent admin':'Unresolved coach'),picks:picksOf(b),submittedAt:b.submittedAt,source:manual?'discord':'website_or_imported',...(manual?{enteredBy:label.get(manual.enteredBy)||'League admin',reference:manual.reference||null}:{}),validPicks:!!verifyMatchPicks(candidates,picksOf(b)),eligible:b.role==='coach'?!!owner:assigned.get(k)===b.voterId};});
  return {...m,votingOpen,releasedAt,completed:automatic?completed.keys.has(k):null,candidates,coachSlots,votes,reviewerLabel:label.get(assigned.get(k))||(assigned.has(k)?'Assigned admin':null),progress:progress.get(k)||{coaches:0,admins:0,complete:false},totals:tallyBallots(saved)};
 });
 const included=rows.filter(x=>publishedKeys.has(key(x)));
 return result(200,{private:true,league:{leagueId,leagueName:access.league.leagueName},season:{id,name:season.seasonName},matches,totals:tallyBallots(included),ballotCount:included.length,orphanBallotCount:rows.length-included.length,automaticVoting:automatic,seasonVotingClosed:automatic&&isSeasonClosed(season)});
}

export async function castPilotCoachBallot(db,userId,email,leagueId,payload,{automatic=false,manual=false}={}){
 if(!payload||typeof payload!=='object'||Array.isArray(payload)||payload.asAdmin)
  return result(400,{error:'Invalid coach ballot'});
 const ctx=await scoped(db,userId,email,leagueId);
 if(ctx.status!==200)return ctx;
 const {season,published,access,participating}=ctx.body;
 if(!season)return result(409,{error:'No active season'});
 if(payload.seasonId!==season.seasonId)return result(409,{error:'Active season changed; refresh before voting'});
 const match=findMatch(published,payload);
 if(!match)return result(404,{error:'Published fixture match not found'});
 let voterId=userId,previous=null;
 if(manual){
  if(!managerRole(access))return result(404,{error:'League management not available'});
  if(payload.confirm!==true||!['string'].includes(typeof payload.franchise)||![match.home,match.away].includes(payload.franchise))return result(400,{error:'Confirm the coach and Discord ballot'});
  if(payload.reference!=null&&(typeof payload.reference!=='string'||payload.reference.length>500))return result(400,{error:'Invalid optional Discord reference'});
  const dir=await coachDirectory(db,leagueId,season.seasonId),owners=dir.filter(x=>x.franchise===payload.franchise);
  if(owners.length!==1||dir.filter(x=>x.voterId===owners[0].voterId).length!==1)return result(409,{error:'Coach assignment is ambiguous or unavailable'});
  voterId=owners[0].voterId;
  previous=await db.prepare("SELECT first_pick AS firstPick,second_pick AS secondPick,third_pick AS thirdPick,submitted_at AS submittedAt FROM sbl_mvp_ballots WHERE league_id=? AND season_id=? AND week=? AND home_team=? AND away_team=? AND voter_id=? AND voter_role='coach'").bind(leagueId,season.seasonId,match.week,match.home,match.away,voterId).first();
  if(previous){if(payload.replace!==true||JSON.stringify(payload.expectedPicks)!==JSON.stringify(picksOf(previous))||payload.expectedSubmittedAt!==previous.submittedAt)return result(409,{error:'Coach already has a ballot; review the saved vote and explicitly confirm replacement'});}
  else if(payload.replace===true)return result(409,{error:'Coach ballot changed; refresh'});
 }else if(!participating || !access.activeFranchise || ![match.home,match.away].includes(access.activeFranchise.franchiseName))
   return result(403,{error:'Only participating match coaches may vote'});
 const completed=automatic?await completedGames(db,userId,email,leagueId,season):null;
 const candidates=completed?.candidates.get(key(match))||[];
 if(automatic&&candidates.length<3)return result(409,{error:'Verified match participants unavailable; ask a league admin to review the replay'});
 const picks=automatic?verifyMatchPicks(candidates,payload.picks):verifyPicks(season.seasonData,match,payload.picks);
 if(!picks)return result(400,{error:automatic?'Select three distinct Pokémon brought to the verified match':'Select three distinct Pokémon from the two published rosters'});
 // Atomically recheck the window, active season, participation, membership
 // and current franchise ownership inside the same SQLite INSERT/UPSERT.
 // A vote rejected by a closed window must not change a saved ballot.
 if(!await policyReady(db))return result(423,{error:'MVP publication migration required'});
 if(automatic){const ready=await autoWindow(db,userId,email,leagueId,season,match,completed);if(ready.status!==200)return ready;}
 let sql=String.raw`
 INSERT INTO sbl_mvp_ballots
 (league_id,season_id,week,home_team,away_team,voter_id,voter_role,first_pick,second_pick,third_pick)
 SELECT w.league_id,w.season_id,w.week,w.home_team,w.away_team,?,'coach',?,?,?
 FROM sbl_mvp_matches w
 JOIN league_seasons s ON s.id=w.season_id AND s.league_id=w.league_id AND s.status='active'
 JOIN league_members lm ON lm.league_id=w.league_id AND lm.user_id=? AND lm.status='active'
 JOIN league_season_memberships sm ON sm.league_id=w.league_id AND sm.season_id=w.season_id
    AND sm.user_id=lm.user_id AND sm.status='participating'
 JOIN franchise_assignments fa ON fa.league_id=w.league_id AND fa.user_id=lm.user_id AND fa.status='active'
 JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=w.league_id AND f.status='active'
 WHERE w.league_id=? AND w.season_id=? AND w.week=? AND w.home_team=? AND w.away_team=?
   AND w.voting_open=1 AND f.name IN(w.home_team,w.away_team) AND s.data=?
   AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='admin' AND b.voter_id=lm.user_id)
   AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots b JOIN franchise_assignments other ON other.league_id=b.league_id AND other.user_id=b.voter_id AND other.status='active' WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='coach' AND b.voter_id<>lm.user_id AND other.franchise_id=fa.franchise_id)
   AND (SELECT COUNT(*) FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='coach' AND b.voter_id<>lm.user_id)<2
   AND NOT EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=w.league_id AND p.season_id=w.season_id AND p.week=w.week AND p.home_team=w.home_team AND p.away_team=w.away_team)
   AND EXISTS (
     SELECT 1 FROM json_each(json_extract(s.data,'$.settings.fixture.rounds')) AS round,
       json_each(json_extract(round.value,'$.matches')) AS game
     WHERE CAST(json_extract(round.value,'$.week') AS TEXT)=w.week
       AND json_extract(game.value,'$.home')=w.home_team
       AND json_extract(game.value,'$.away')=w.away_team)
 ON CONFLICT(league_id,season_id,week,home_team,away_team,voter_id,voter_role)
 DO UPDATE SET first_pick=excluded.first_pick,second_pick=excluded.second_pick,
    third_pick=excluded.third_pick,submitted_at=CURRENT_TIMESTAMP
 WHERE EXISTS (
  SELECT 1 FROM sbl_mvp_matches w WHERE w.league_id=excluded.league_id
    AND w.season_id=excluded.season_id AND w.week=excluded.week
    AND w.home_team=excluded.home_team AND w.away_team=excluded.away_team AND w.voting_open=1)
 RETURNING voter_role
`;
 const args=[voterId,...picks,voterId,leagueId,season.seasonId,match.week,match.home,match.away,season.seasonData];
 if(manual){
  const guard=" AND f.name=? AND EXISTS(SELECT 1 FROM league_members mgr WHERE mgr.league_id=w.league_id AND mgr.user_id=? AND mgr.status='active' AND mgr.role IN ('owner','admin','commissioner','manager')) AND (SELECT COUNT(DISTINCT fa2.user_id) FROM franchise_assignments fa2 JOIN league_members m2 ON m2.league_id=fa2.league_id AND m2.user_id=fa2.user_id AND m2.status='active' JOIN league_season_memberships sm2 ON sm2.league_id=fa2.league_id AND sm2.user_id=fa2.user_id AND sm2.season_id=w.season_id AND sm2.status='participating' WHERE fa2.league_id=w.league_id AND fa2.franchise_id=fa.franchise_id AND fa2.status='active')=1";
  const existing="SELECT 1 FROM sbl_mvp_ballots old WHERE old.league_id=w.league_id AND old.season_id=w.season_id AND old.week=w.week AND old.home_team=w.home_team AND old.away_team=w.away_team AND old.voter_id=lm.user_id AND old.voter_role='coach'";
  sql=sql.replace(' ON CONFLICT(league_id,season_id,week,home_team,away_team,voter_id,voter_role)',guard+(previous?" AND EXISTS("+existing+" AND old.first_pick=? AND old.second_pick=? AND old.third_pick=? AND old.submitted_at=?)":" AND NOT EXISTS("+existing+")")+' ON CONFLICT(league_id,season_id,week,home_team,away_team,voter_id,voter_role)');
  args.push(payload.franchise,userId);if(previous)args.push(...picksOf(previous),previous.submittedAt);
  // The ballot trigger and the delegated-entry audit are in the same D1 batch.
  // changes() is the preceding top-level ballot statement's count, not trigger writes.
  const audit="INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'mvp_discord_ballot','Recorded a coach ballot from Discord',json_set(json(?),'$.eventId',e.id),? FROM sbl_mvp_event_log e WHERE changes()=1 AND e.league_id=? AND e.season_id=? AND e.week=? AND e.home_team=? AND e.away_team=? AND e.actor_id=? AND e.event_type IN ('ballot_added','ballot_updated') ORDER BY e.rowid DESC LIMIT 1";
  const meta=JSON.stringify({seasonId:season.seasonId,...match,voterId,source:'discord',reference:typeof payload.reference==='string'&&payload.reference.trim()?payload.reference.trim():null,replaced:!!previous});
  const batch=await db.batch([db.prepare(sql).bind(...args),db.prepare(audit).bind(userId,meta,leagueId,leagueId,season.seasonId,match.week,match.home,match.away,voterId)]);
  if(changed(batch[1])!==1)return result(409,{error:'Voting closed, eligibility or ballot changed; refresh'});
  return result(200,{saved:true,match:{...match},points:[3,2,1],source:'discord'});
 }
 const out=await db.prepare(sql).bind(...args).all();
 return out.results?.length===1?result(200,{saved:true,source:'cloudflare-d1-staging',match:{...match},points:[3,2,1]})
  :result(409,{error:'Voting has closed or eligibility changed'});
}
export async function setPilotMvpWindow(db,userId,email,leagueId,payload){
 if(!payload||typeof payload!=='object'||Array.isArray(payload)||typeof payload.open!=='boolean')
  return result(400,{error:'Invalid window request'});
 const ctx=await scoped(db,userId,email,leagueId);
 if(ctx.status!==200)return ctx;
 const {season,published,access}=ctx.body;
 if(!season)return result(409,{error:'No active season'});
 if(payload.seasonId!==season.seasonId)return result(409,{error:'Active season changed; refresh before updating'});
 if(!isLeagueAdminRole(access.league.role))
  return result(404,{error:'League management not available'});
 const match=findMatch(published,payload);
 if(!match)return result(404,{error:'Published fixture match not found'});
 if(!await policyReady(db))return result(423,{error:'MVP publication migration required'});
 if(payload.open){const allocated=await autoAssign(db,userId,leagueId,ctx.body);if(allocated.status!==200)return allocated;const state=await policyState(db,leagueId,season.seasonId);if(!state.assignments.some(a=>key(a)===key(match)))return result(409,{error:'No independent admin is eligible for this match'});}
 // Recheck both the current season and exact published fixture at write time.
 const sql=String.raw`
 INSERT INTO sbl_mvp_matches(league_id,season_id,week,home_team,away_team,voting_open,updated_by)
 SELECT s.league_id,s.id,?,?,?, ?,?
 FROM league_seasons s WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=?
 AND EXISTS (SELECT 1 FROM league_members lm WHERE lm.league_id=s.league_id AND lm.user_id=? AND lm.status='active' AND lm.role IN ('owner','admin','commissioner','manager'))
 AND EXISTS (
   SELECT 1 FROM json_each(json_extract(s.data,'$.settings.fixture.rounds')) AS round,
     json_each(json_extract(round.value,'$.matches')) AS game
   WHERE CAST(json_extract(round.value,'$.week') AS TEXT)=?
     AND json_extract(game.value,'$.home')=?
     AND json_extract(game.value,'$.away')=?)
 AND NOT EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=s.league_id AND p.season_id=s.id AND p.week=? AND p.home_team=? AND p.away_team=?)
 ON CONFLICT(league_id,season_id,week,home_team,away_team)
 DO UPDATE SET voting_open=excluded.voting_open,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP
 RETURNING voting_open
`;
 const out=await db.prepare(sql).bind(match.week,match.home,match.away,payload.open?1:0,userId,
  leagueId,season.seasonId,season.seasonData,userId,match.week,match.home,match.away,match.week,match.home,match.away).all();
 return out.results?.length===1?result(200,{saved:true,votingOpen:payload.open,match})
  :result(409,{error:'Published fixture or active season changed'});
}
// D1 meta.changes includes audit-trigger writes. RETURNING confirms the exact
// ballot or window changed by this statement, independent of audit row counts.
// A single admin ballot per match. Only its original author may replace it;
// no silent takeover by a second commissioner. The partial unique index is
// the database backstop and the conditional INSERT handles a concurrent vote.
export async function castPilotAdminBallot(db,userId,email,leagueId,payload,{automatic=false}={}){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return result(400,{error:'Invalid admin ballot'});
 const ctx=await scoped(db,userId,email,leagueId);
 if(ctx.status!==200)return ctx;
 const {season,published,access}=ctx.body;
 if(!season||payload.seasonId!==season.seasonId)return result(409,{error:'Active season changed; refresh before voting'});
 if(!isLeagueAdminRole(access.league.role))return result(404,{error:'League management not available'});
 const match=findMatch(published,payload);
 if(!match)return result(404,{error:'Published fixture match not found'});
 const completed=automatic?await completedGames(db,userId,email,leagueId,season):null;
 const candidates=completed?.candidates.get(key(match))||[];
 if(automatic&&candidates.length<3)return result(409,{error:'Verified match participants unavailable; ask a league admin to review the replay'});
 const picks=automatic?verifyMatchPicks(candidates,payload.picks):verifyPicks(season.seasonData,match,payload.picks);
 if(!picks)return result(400,{error:automatic?'Select three distinct Pokémon brought to the verified match':'Select three distinct Pokémon from the two published rosters'});
 if(!await policyReady(db))return result(423,{error:'MVP publication migration required'});
 const state=await policyState(db,leagueId,season.seasonId);
 if(state.assignments.find(a=>key(a)===key(match))?.adminId!==userId||state.admins.find(a=>a.adminId===userId)?.selected===false||!eligible(state.admins.find(a=>a.adminId===userId),match))return result(403,{error:'Only the assigned independent admin can review this match'});
 if(automatic){const ready=await autoWindow(db,userId,email,leagueId,season,match,completed);if(ready.status!==200)return ready;}
 const sql=`
 INSERT INTO sbl_mvp_ballots(league_id,season_id,week,home_team,away_team,voter_id,voter_role,first_pick,second_pick,third_pick)
 SELECT w.league_id,w.season_id,w.week,w.home_team,w.away_team,?,'admin',?,?,?
 FROM sbl_mvp_matches w JOIN league_seasons s ON s.id=w.season_id AND s.league_id=w.league_id AND s.status='active'
 JOIN league_members lm ON lm.league_id=w.league_id AND lm.user_id=? AND lm.status='active' AND lm.role IN ('owner','admin','commissioner','manager')
 WHERE w.league_id=? AND w.season_id=? AND w.week=? AND w.home_team=? AND w.away_team=? AND w.voting_open=1 AND s.data=?
 AND EXISTS(SELECT 1 FROM lamina_mvp_assignments a WHERE a.league_id=w.league_id AND a.season_id=w.season_id AND a.week=w.week AND a.home_team=w.home_team AND a.away_team=w.away_team AND a.admin_id=lm.user_id)
 AND NOT EXISTS(SELECT 1 FROM franchise_assignments fa JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active' WHERE fa.league_id=w.league_id AND fa.user_id=lm.user_id AND fa.status='active' AND lower(trim(f.name)) IN(lower(trim(w.home_team)),lower(trim(w.away_team))))
 AND NOT EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=w.league_id AND p.season_id=w.season_id AND p.week=w.week AND p.home_team=w.home_team AND p.away_team=w.away_team)
 AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='coach' AND b.voter_id=lm.user_id)
 AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='admin' AND b.voter_id<>?)
 ON CONFLICT(league_id,season_id,week,home_team,away_team,voter_id,voter_role)
 DO UPDATE SET first_pick=excluded.first_pick,second_pick=excluded.second_pick,third_pick=excluded.third_pick,submitted_at=CURRENT_TIMESTAMP
 RETURNING voter_role`;
 const out=await db.prepare(sql).bind(userId,...picks,userId,leagueId,season.seasonId,match.week,match.home,match.away,season.seasonData,userId).all();
 return out.results?.length===1?result(200,{saved:true,source:'cloudflare-d1-staging',match,points:[3,2,1]})
  :result(409,{error:'Voting closed, season changed, or an admin ballot already exists'});
}
export async function manageMvpPolicy(db,userId,email,leagueId,payload,{automatic=false}={}){
 const ctx=await scoped(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 if(!ctx.body.season||payload.seasonId!==ctx.body.season.seasonId)return result(409,{error:'Active season changed; refresh'});
 if(!await policyReady(db))return result(423,{error:'MVP publication migration required'});
 if(payload.operation==='reviewers')return saveReviewerSelection(db,userId,leagueId,ctx.body,payload);
 if(payload.operation==='assign')return autoAssign(db,userId,leagueId,ctx.body,{rebalance:payload.rebalance===true});
 if(automatic&&!isSeasonClosed(ctx.body.season))return result(409,{error:'Release results after regular-season voting closes'});
 return releaseResult(db,userId,leagueId,ctx.body,findMatch(ctx.body.published,payload));
}
export async function auditReady(db){
 const row=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name='sbl_mvp_event_log') OR (type='trigger' AND name IN ('mvp_vote_insert_audit','mvp_vote_update_audit','mvp_window_insert_audit','mvp_window_update_audit'))").bind().first();
 return Number(row?.n)===5;
}
export function mvpWritesEnabled(env){
 return env.LAMINA_MVP_WRITE_ENABLED!=='false'&&(env.LAMINA_MVP_WRITE_ENABLED==='true'||env.LAMINA_WRITE_PILOT_ENABLED==='true');
}
export async function handlePilotMvp(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(request.url),match=url.pathname.match(/^\/api\/pilot\/mvp\/([^/]+)(\/private)?$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league identifier'});
 const privateView=!!match[2]||url.searchParams.get('private')==='1';
 if(privateView&&request.method!=='GET')return reply(405,{error:'Private ballot viewer is read-only'});
 if(request.method==='POST'&&!mvpWritesEnabled(env))
  return reply(423,{error:'D1 MVP writes are disabled until migration cutover'});
 if(!env.AUTH_DB?.prepare||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')
  return reply(503,{error:'MVP pilot unavailable'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session verification unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
 if (!(await authorizedPilotAccount(env,user)))return reply(403,{error:'Outside pilot'});
 try{
  let r;
  const enabled=mvpWritesEnabled(env);
  const [auditInstalled,publicationInstalled]=await Promise.all([auditReady(env.AUTH_DB),policyReady(env.AUTH_DB)]);
  const ready=enabled&&auditInstalled&&publicationInstalled,automatic=env.LAMINA_MVP_SEASON_VOTING_ENABLED==='true';
  if(request.method==='GET'){r=privateView?await loadPrivateMvp(env.AUTH_DB,user.id,user.email,match[1],{automatic}):await loadPilotMvp(env.AUTH_DB,user.id,user.email,match[1],{writeAvailable:ready,automatic});if(r.status===200)r.body.activation={enabled,auditInstalled,publicationInstalled};}
  else {
   if(!ready)return reply(423,{error:'MVP audit and publication migrations must be installed before writes'});
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid request origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   const raw=await request.text();
   if(raw.length>20000)return reply(413,{error:'Request too large'});
   let payload;
   try{payload=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
   r=payload?.operation==='coach-ballot'
    ?await castPilotCoachBallot(env.AUTH_DB,user.id,user.email,match[1],payload,{automatic})
    :payload?.operation==='discord-coach-ballot'
      ?await castPilotCoachBallot(env.AUTH_DB,user.id,user.email,match[1],payload,{automatic,manual:true})
    :payload?.operation==='admin-ballot'
      ?await castPilotAdminBallot(env.AUTH_DB,user.id,user.email,match[1],payload,{automatic})
    :payload?.operation==='window'
      ?automatic?result(409,{error:'Voting stays open for the regular season'}):await setPilotMvpWindow(env.AUTH_DB,user.id,user.email,match[1],payload)
      :payload?.operation==='close-season'&&automatic?await closeSeasonVoting(env.AUTH_DB,user.id,user.email,match[1],payload)
      :['assign','release','reviewers'].includes(payload?.operation)?await manageMvpPolicy(env.AUTH_DB,user.id,user.email,match[1],payload,{automatic})
      :result(400,{error:'Unsupported MVP operation'});
  }
  return reply(r.status,r.body);
 }catch(e){
  console.warn('[Lamina MVP] request failed:',e?.message||'unknown');
  return reply(503,{error:'MVP service unavailable'});
 }
}
