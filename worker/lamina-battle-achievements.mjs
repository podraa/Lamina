import {readDiscoveryAchievements} from './lamina-discovery-achievements.mjs';
import {achievementPlayers} from './lamina-achievement-players.mjs';
import {executeAwardProjection,awardProjectionSummary,awardDiagnostic} from './lamina-achievement-projection.mjs';
import {deriveBattleAwards,VERIFIED_INTERACTION_RULES} from './lamina-achievement-awards.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {formId,fixtureStatRows,readSeasonReplayInputs} from './lamina-replay-facts.mjs';
import {fetchReplay,replayId,activeParser} from './lamina-replay-import.mjs';
import {COMBAT_RULES,deriveCombatAwards} from './lamina-achievement-combat.mjs';
import {PROMOTED_BATCH_RULES,derivePromotedBatchAwards} from './lamina-achievement-promotion.mjs';
import {AWARD_PROTOCOL_IDS,AWARD_PROTOCOL_RULES,deriveProtocolAwards} from './lamina-achievement-protocol.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {achievementReleasePublished} from './lamina-release-spotlight.mjs';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const norm=x=>String(x??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
export const publicReplayId=x=>String(x??'').replace(/-[a-z0-9]{31}pw$/i,'');
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const teamKey=x=>String(x??'').trim().toLowerCase();
const weekKey=x=>teamKey(x).replace(/^week\s*/,'');
function fixtureIdentity(parsed,aliases,seasonData){
 const team=name=>{
  const names=new Set(aliases.filter(a=>norm(a.showdownUsername)===norm(name)).map(a=>teamKey(a.franchiseName)));
  return names.size===1?[...names][0]:null;
 };
 const p1=team(parsed?.players?.p1),p2=team(parsed?.players?.p2);
 if(!p1||!p2||p1===p2)return null;
 const matches=projectPublishedFixtures(seasonData).rounds.flatMap(r=>r.matches.filter(x=>weekKey(r.week)===weekKey(parsed.week)&&[teamKey(x.home),teamKey(x.away)].sort().join('|')===[p1,p2].sort().join('|')).map(x=>({...x,week:r.week})));
 return matches.length===1?matches[0]:null;
}
const missingTable=e=>/no such table: battle_achievement_evaluations/i.test(String(e?.message));
export const BATTLE_ACHIEVEMENTS=Object.freeze([
 {id:'G04',name:'Speedrun Any%',description:'Win a battle in fewer than 10 turns.'},
 {id:'G05',name:'Overtime',description:'Win a battle after more than 50 turns.'},
 {id:'G06',name:'This Meeting Could Have Been an Email',description:'Win a battle after more than 100 turns.'},
 ...VERIFIED_INTERACTION_RULES,
 ...COMBAT_RULES,
 ...AWARD_PROTOCOL_RULES,
 ...PROMOTED_BATCH_RULES
]);

// Require independent, matching stored facts and explicit normal termination.
 // A forfeit, incomplete log or ambiguous form never produces a duration award.
const baseForm=x=>x.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');
// Showdown intentionally hides these form families in team preview. Restrict
// fallback to known wildcard families, never arbitrary species prefixes.
const previewFamilies={
 'greninja-*':new Set(['greninja','greninja-ash','greninja-bond']),
 'urshifu-*':new Set(['urshifu','urshifu-single-strike','urshifu-rapid-strike']),
 'silvally-*':new Set(['silvally',...['bug','dark','dragon','electric','fairy','fighting','fire','flying','ghost','grass','ground','ice','poison','psychic','rock','steel','water'].map(t=>'silvally-'+t)])
};
const compatiblePreview=(preview,observed)=>baseForm(preview)===baseForm(observed)||previewFamilies[preview]?.has(baseForm(observed));
export function deriveVerifiedDurationAwards({leagueId,id,parsed,log,coaches,auditParsed=null}){
 const unresolved=reason=>({status:'unresolved',reason,awards:[]});
 if(typeof log!=='string'||log.length>524288)return unresolved('invalid-log');
 const rows=log.split(/\r?\n/).filter(x=>x.startsWith('|')).map(x=>x.split('|').slice(1));
 const players=achievementPlayers(rows);if(!players)return unresolved('ambiguous-log-players');
 const wins=rows.filter(r=>r[0]==='win');
 if(!['p1','p2'].every(s=>norm(players[s])&&norm(players[s])===norm(parsed?.players?.[s]))||wins.length!==1||!norm(parsed?.winner)||norm(wins[0][1])!==norm(parsed.winner))return unresolved('stored-result-mismatch');
 const winner=['p1','p2'].filter(s=>norm(players[s])===norm(wins[0][1]));
 if(winner.length!==1)return unresolved('ambiguous-winner');
 const loser=winner[0]==='p1'?'p2':'p1';
 if(rows.some(r=>['message','-message','raw','html'].includes(r[0])&&/forfeit|inactivity|timed out|disconnected/i.test(r.slice(1).join(' '))))return unresolved('forfeit-or-timeout');
 const lastFaint=rows.findLastIndex(r=>r[0]==='faint'&&new RegExp('^'+loser+'[a-z]?: ').test(r[1]||''));
 const lastTurn=rows.findLastIndex(r=>r[0]==='turn');
 const winIndex=rows.findIndex(r=>r[0]==='win');
 if(lastFaint<=lastTurn||lastFaint>=winIndex||rows.slice(lastFaint+1,winIndex).some(r=>['move','switch','drag','replace','turn','-revive'].includes(r[0])))return unresolved('normal-completion-not-proven');
 const roster=parsed?.teamRoster?.[loser];
 if(!Array.isArray(roster)||!roster.length||roster.length>6)return unresolved('missing-losing-roster');
 const ids=roster.map(m=>formId(typeof m==='string'?m:m?.species||m?.name));
 if(ids.some(x=>!x)||new Set(ids).size!==ids.length)return unresolved('ambiguous-roster');
 const fainted=new Set();
 for(const m of Object.values(parsed.mons||{})){
  if(m?.side!==loser||!(Number(m.deaths)>0))continue;
  const observed=formId(m.species),candidates=ids.includes(observed)?[observed]:ids.filter(x=>compatiblePreview(x,observed));
  if(candidates.length!==1||fainted.has(candidates[0]))return unresolved('ambiguous-fainted-slot');
  fainted.add(candidates[0]);
 }
 if(fainted.size!==ids.length)return unresolved('losing-roster-not-exhausted');
 const result=deriveBattleAwards({leagueId,replayId:publicReplayId(id),log,coaches});
 if(result.status!=='evaluated')return result;
 // Require explicit initial active identities before evaluating protocol rules.
 if(['p1','p2'].every(s=>rows.some(r=>r[0]==='switch'&&r[1]?.startsWith(s+'a: ')))){
  const protocol=deriveProtocolAwards({leagueId,replayId:publicReplayId(id),log,coaches,parsed});
  result.awards.push(...protocol.filter(a=>AWARD_PROTOCOL_IDS.includes(a.achievementId)));
 }
 const batch=derivePromotedBatchAwards({leagueId,replayId:publicReplayId(id),log,coaches,auditParsed});
 result.awards.push(...batch.awards);
 result.batchStatus=batch.status;result.batchReason=batch.reason||null;
 if(!auditParsed)return result;
 const combat=deriveCombatAwards({leagueId,replayId:publicReplayId(id),coaches,log,parsed:auditParsed});
 return {...result,awards:[...result.awards,...combat.awards],combatStatus:combat.status,combatReason:combat.reason};
}

// The read path only exposes an award while its official stored replay
// still exists unchanged. A deletion, week correction or reprocess hides
// stale awards until a fresh verified evaluation replaces the entire set.
export const sourceGate=`(EXISTS(SELECT 1 FROM league_replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data=e.source_data)
 OR EXISTS(SELECT 1 FROM replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data=e.source_data))
 AND NOT EXISTS(SELECT 1 FROM league_replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data<>e.source_data)
 AND NOT EXISTS(SELECT 1 FROM replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data<>e.source_data)
 AND (SELECT COUNT(*) FROM json_each(s.data,'$.settings.fixture.rounds') round
 JOIN json_each(round.value,'$.matches') match
 WHERE trim(CAST(json_extract(round.value,'$.week') AS TEXT))=e.fixture_week
 AND ((trim(json_extract(match.value,'$.home'))=e.fixture_home AND trim(json_extract(match.value,'$.away'))=e.fixture_away)
 OR (trim(json_extract(match.value,'$.home'))=e.fixture_away AND trim(json_extract(match.value,'$.away'))=e.fixture_home)))=1`;
export async function readCoachAwards(db,leagueId,userId){
 try{
  const rows=(await db.prepare(`SELECT e.replay_id AS replayId,e.season_id AS seasonId,s.name AS seasonName,
  json_extract(a.value,'$.achievementId') AS achievementId,json_extract(a.value,'$.evidence.turn') AS turn,json_extract(a.value,'$.evidence.kind') AS evidenceKind,json_extract(a.value,'$.evidence.value') AS evidenceValue,json_extract(a.value,'$.evidence.source') AS evidenceSource
  FROM battle_achievement_evaluations e JOIN league_seasons s ON s.id=e.season_id AND s.league_id=e.league_id
  JOIN json_each(e.awards) a WHERE e.league_id=? AND json_extract(a.value,'$.coachId')=? AND ${sourceGate}
  ORDER BY e.updated_at DESC,e.replay_id,achievementId LIMIT 1001`).bind(leagueId,'account:'+userId).all()).results||[];
  return {ready:true,complete:false,limited:rows.length>1000,definitions:BATTLE_ACHIEVEMENTS,awards:rows.slice(0,1000)};
 }catch(e){if(missingTable(e))return {ready:false,complete:false,definitions:BATTLE_ACHIEVEMENTS,awards:[]};throw e;}
}

// Only the live-earned ledger contributes to player collections. Legacy
// archive calculations remain private testing records, even for site admins.
// Do not restrict this reader to the active season: earned awards survive
// season rollover while their authoritative replay and fixture remain valid.
export async function readPlayerAchievementCollection(db,leagueId,userId){
 const [records,discoveries]=await Promise.all([readCoachAwards(db,leagueId,userId),readDiscoveryAchievements(db,userId)]);
 const awards=[...records.awards,...discoveries.awards],earned=new Set(awards.map(a=>a.achievementId));
 return {...records,awards,definitions:[...records.definitions,...discoveries.definitions].filter(r=>!r.secret||earned.has(r.id))};
}

// Lightweight celebration projection: one row per verified lifetime unlock.
// The same source/fixture gate is used by the full collection, but a notification
// poll never needs to return hundreds of repeat battle award occurrences.
export async function readCelebrationEligibility(db,leagueId,userId){
 try{
  const [result,discoveries]=await Promise.all([
   db.prepare(`SELECT DISTINCT json_extract(a.value,'$.achievementId') AS achievementId
   FROM battle_achievement_evaluations e JOIN league_seasons s ON s.id=e.season_id AND s.league_id=e.league_id
   JOIN json_each(e.awards) a WHERE e.league_id=? AND json_extract(a.value,'$.coachId')=? AND ${sourceGate}
   LIMIT 2601`).bind(leagueId,'account:'+userId).all(),
   readDiscoveryAchievements(db,userId)
  ]);
  const rows=result.results||[],known=new Set(BATTLE_ACHIEVEMENTS.map(d=>d.id));
  const awards=[...rows.filter(a=>known.has(a.achievementId)),...discoveries.awards];
  const earned=new Set(awards.map(a=>a.achievementId));
  return {ready:true,limited:rows.length>2600,definitions:[...BATTLE_ACHIEVEMENTS,...discoveries.definitions].filter(d=>earned.has(d.id)),awards};
 }catch(e){if(missingTable(e))return {ready:false,definitions:[],awards:[]};throw e;}
}

// All identities are obtained from the official replay's league-scoped
// account aliases, not caller-provided coach IDs or current franchise names.
async function coachDirectory(db,leagueId){
 const rows=(await db.prepare('SELECT showdown_username AS username,user_id AS userId FROM showdown_account_aliases WHERE league_id=? ORDER BY id LIMIT 2001').bind(leagueId).all()).results||[];
 return rows.length>2000?null:rows;
}
function coachesFor(parsed,rows){
 if(!rows)return null;
 const one=name=>{const ids=new Set(rows.filter(r=>norm(r.username)===norm(name)).map(r=>r.userId));return ids.size===1&&[...ids][0]?'account:'+ [...ids][0]:null;};
 const p1=one(parsed?.players?.p1),p2=one(parsed?.players?.p2);
 return p1&&p2&&p1!==p2?{p1,p2}:null;
}
async function officialInput(db,leagueId,id){
 const season=await db.prepare("SELECT id AS seasonId,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 if(!season)return null;
 const inputs=await readSeasonReplayInputs(db,leagueId,season.seasonId);
 if(inputs.partial)return null;
 const candidates=inputs.rows.filter(r=>publicReplayId(r.replayId)===id);
 if(candidates.length!==1)return null;
 const row=candidates[0];
 if(typeof row.replayData!=='string'||!fixtureStatRows(inputs.rows,inputs.aliases,season.seasonData).some(r=>r.replayId===row.replayId))return null;
 let parsed;try{parsed=JSON.parse(row.replayData);}catch{return null;}
 const directory=await coachDirectory(db,leagueId),coaches=coachesFor(parsed,directory);
 const fixture=fixtureIdentity(parsed,inputs.aliases,season.seasonData);
 if(!coaches||!fixture)return null;
 return {season,row,parsed,coaches,directory,fixture};
}
export async function recordCurrentBattleAwards(db,leagueId,requestedId,{fetcher=fetch,dryRun=false}={}){
 const full=replayId(requestedId),id=publicReplayId(full);
 if(!full)return {status:400,body:{error:'Valid replay ID required'}};
 const input=await officialInput(db,leagueId,id);
 if(!input)return {status:409,body:{error:'Replay is not uniquely verified against a current published fixture and coach mapping'}};
 const {season,row,parsed,coaches,fixture}=input;
 let raw;try{raw=await fetchReplay(row.replayId,fetcher);}catch{return {status:422,body:{error:'Official replay log unavailable'}};}
 // Combat rules use the same reviewed parser checksum as the saved facts.
 // Missing or differing versions must not silently change attribution.
 let auditParsed=null,parserVersion=null,parserSha=null,parserStatus=null;
 try{
  const parser=await activeParser(db);parserVersion=parser.version||null;parserSha=parser.sha||null;parserStatus=parser.status;
  if(parser.status==='ready'&&parser.sha===parsed.parserSourceSha256){
   const candidate=parser.parse(raw,row.replayId,{auditEvidence:true});
   if(same(candidate.players,parsed.players)&&candidate.winner===parsed.winner&&same(candidate.teamRoster,parsed.teamRoster))auditParsed=candidate;
  }
 }catch{/* Duration and explicit interaction evidence remain independently valid. */}
 const result=deriveVerifiedDurationAwards({leagueId,id,parsed,log:raw.log,coaches,auditParsed});
 const diagnostics=dryRun?{seasonId:season.seasonId,players:parsed.players,winner:parsed.winner,parserVersion,parserSha,parserStatus,storedParserSha:parsed.parserSourceSha256||null,auditAvailable:!!auditParsed,battle:awardDiagnostic(result)}:undefined;
 if(result.status!=='evaluated')return {status:422,body:{error:'Replay evidence unresolved',reason:result.reason||'incomplete-result',replayId:id,diagnostics}};
 const current=await officialInput(db,leagueId,id);
 if(!current||current.season.seasonData!==season.seasonData||current.season.seasonId!==season.seasonId||current.row.replayData!==row.replayData||current.row.replayId!==row.replayId||!same(current.directory,input.directory)||!same(current.coaches,coaches))return {status:409,body:{error:'Replay or fixture evidence changed; retry'}};
 // One atomic row replaces every award for this replay, including zero matches.
 // Bind the exact authoritative source and active season into the write.
 const payload=JSON.stringify(result.awards);
 try{
 const eligible=await executeAwardProjection(db,{insert:`INSERT INTO battle_achievement_evaluations(league_id,replay_id,season_id,source_id,source_data,fixture_week,fixture_home,fixture_away,awards)`,select:`SELECT s.league_id,?,s.id,?,?,?,?,?,? FROM league_seasons s
 WHERE s.id=? AND s.league_id=? AND s.status='active' AND s.data=?
 AND (SELECT COUNT(*) FROM showdown_account_aliases a WHERE a.league_id=s.league_id)=?
 AND NOT EXISTS(SELECT json_array(a.showdown_username,a.user_id) FROM showdown_account_aliases a WHERE a.league_id=s.league_id EXCEPT SELECT value FROM json_each(?))
 AND EXISTS(SELECT 1 FROM showdown_account_aliases a WHERE a.league_id=s.league_id AND a.user_id=? AND lower(a.showdown_username)=lower(?))
 AND EXISTS(SELECT 1 FROM showdown_account_aliases a WHERE a.league_id=s.league_id AND a.user_id=? AND lower(a.showdown_username)=lower(?))
 AND (EXISTS(SELECT 1 FROM league_replays r WHERE r.league_id=s.league_id AND r.season_id=s.id AND r.replay_id=? AND r.replay_data=?)
 OR EXISTS(SELECT 1 FROM replays r WHERE r.league_id=s.league_id AND r.season_id=s.id AND r.replay_id=? AND r.replay_data=?))`,conflict:`ON CONFLICT(league_id,replay_id) DO UPDATE SET season_id=excluded.season_id,source_id=excluded.source_id,source_data=excluded.source_data,fixture_week=excluded.fixture_week,fixture_home=excluded.fixture_home,fixture_away=excluded.fixture_away,awards=excluded.awards,updated_at=CURRENT_TIMESTAMP`,args:[id,row.replayId,row.replayData,fixture.week,fixture.home,fixture.away,payload,season.seasonId,leagueId,season.seasonData,input.directory.length,JSON.stringify(input.directory.map(a=>[a.username,a.userId])),coaches.p1.slice(8),parsed.players.p1,coaches.p2.slice(8),parsed.players.p2,row.replayId,row.replayData,row.replayId,row.replayData],dryRun});
 if(!eligible)return {status:409,body:{error:'Source changed or exact account aliases unavailable; no award recorded',replayId:id,diagnostics}};
 return {status:200,body:{saved:!dryRun,dryRun,evaluated:true,replayId:id,...awardProjectionSummary(result),diagnostics}};
 }catch(e){if(missingTable(e))return {status:503,body:{error:'Achievement storage migration has not been applied'}};throw e;}
}
export async function handleBattleAchievements(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_DB)return reply(404,{error:'Not found'});
 const leagueId=new URL(request.url).pathname.split('/').at(-1);
 if(!uuid.test(leagueId))return reply(400,{error:'Invalid league identifier'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
 const session=await getSession(request,env,ctx),u=session?.user;
 if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Outside pilot'});
 if(request.method==='GET'){
  if(new URL(request.url).searchParams.get('scope')==='historical-recording'){
   if(!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return reply(403,{error:'Site administrator required'});
   const {historicalAwardIds}=await import('./lamina-historical-achievements.mjs');
   return reply(200,await historicalAwardIds(env.AUTH_DB,leagueId));
  }
  const access=await loadPilotLeague(env.AUTH_DB,u.id,u.email,leagueId);
  if(access.status!==200)return reply(access.status,access.body);
  const published=await achievementReleasePublished(env.AUTH_DB);
  const admin=published?false:(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin;
  if(!published&&!admin)return reply(200,{league:{leagueId},readOnly:true,published:false,ready:false,complete:false,definitions:[],awards:[]});
  const records=await readPlayerAchievementCollection(env.AUTH_DB,leagueId,u.id);
  return reply(200,{league:{leagueId},readOnly:true,published,...records});
 }
 if(!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return reply(403,{error:'Site administrator required'});
 if(Number(request.headers.get('content-length'))>2048)return reply(400,{error:'Request too large'});
 const reader=request.body?.getReader();if(!reader)return reply(400,{error:'Missing request'});
 let body='',size=0;const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return reply(400,{error:'Request too large'});}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}finally{reader.releaseLock();}
 let p;try{p=JSON.parse(body);}catch{return reply(400,{error:'Invalid request'});}
 if(!['record-current','record-historical','validate-current','validate-historical'].includes(p?.action)||p.confirm!==true)return reply(400,{error:'Explicit recording confirmation required'});
 const dryRun=p.action.startsWith('validate-');
 if(p.action==='record-historical'||p.action==='validate-historical'){
  const {recordHistoricalAwards}=await import('./lamina-historical-achievements.mjs');
  const r=await recordHistoricalAwards(env.AUTH_DB,leagueId,p.replayId,{dryRun});return reply(r.status,r.body);
 }
 const r=await recordCurrentBattleAwards(env.AUTH_DB,leagueId,p.replayId,{dryRun});return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina battle achievements]',e?.message||'unknown');return reply(503,{error:'Achievement service unavailable'});}
}
