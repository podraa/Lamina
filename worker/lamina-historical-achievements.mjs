import {executeAwardProjection,awardProjectionSummary,awardDiagnostic} from './lamina-achievement-projection.mjs';
import {fetchReplay,replayId,activeParser} from './lamina-replay-import.mjs';
import {deriveVerifiedDurationAwards,publicReplayId} from './lamina-battle-achievements.mjs';
const response=(status,body)=>({status,body});
const missingTable=e=>String(e?.message||'').match(/no such table: (historical_battle_achievement_evaluations|battle_achievement_evaluations|sbl_legacy_replays|sbl_legacy_username_mappings|league_seasons|league_replays|replays)\b/i)?.[1]||null;
const missing=e=>!!missingTable(e);
const key=x=>String(x??'').trim().toLowerCase();
const canonicalSql=column=>`(CASE WHEN substr(${column},-2)='pw' AND substr(${column},-34,1)='-' THEN substr(${column},1,length(${column})-34) ELSE ${column} END)`;
const archiveId=canonicalSql('r.replay_id');
const sourceMatches=`r.league_id=h.league_id AND r.legacy_season_id=h.legacy_season_id AND r.replay_id=h.source_id`;
const approvedWhere=side=>`m.league_id=h.league_id AND m.legacy_season_id=h.legacy_season_id AND m.status='approved' AND lower(trim(m.showdown_username))=lower(trim(h.${side}_name))`;
const mappingGate=(side,withElo)=>{
 const where=approvedWhere(side),count=`(SELECT COUNT(*) FROM sbl_legacy_username_mappings m WHERE ${where})`;
 const approved=`(${count}=1 AND EXISTS(SELECT 1 FROM sbl_legacy_username_mappings m WHERE ${where} AND m.account_user_id=h.${side}_user_id))`;
 if(!withElo)return approved;
 // Exact historical Elo match only. No inference from the current franchise,
 // no unconfirmed aliases, no fallback over an approved account or duplicate.
 const elo=`(${count}<=1 AND NOT EXISTS(SELECT 1 FROM sbl_legacy_username_mappings m WHERE ${where} AND NULLIF(m.account_user_id,'') IS NOT NULL) AND EXISTS(SELECT 1 FROM historical_coach_elo e WHERE e.league_id=h.league_id AND e.replay_id=h.replay_id AND lower(trim(e.p1_name))=lower(trim(h.p1_name)) AND lower(trim(e.p2_name))=lower(trim(h.p2_name)) AND e.${side}_coach=CASE WHEN h.${side}_user_id LIKE 'guest:%' THEN h.${side}_user_id ELSE 'account:'||h.${side}_user_id END))`;
 return `(${approved} OR ${elo})`;
};
async function hasEloHistory(db){return !!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='historical_coach_elo'").bind().first();}
const guestKey=name=>String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
function verifiedEloIdentity(value,name){
 if(typeof value!=='string')return null;
 if(value==='guest:'+guestKey(name)&&guestKey(name))return {id:value,source:'historical-elo-guest',guest:true};
 if(value.startsWith('account:')&&value.length>8&&!value.slice(8).startsWith('guest:'))return {id:value.slice(8),source:'historical-elo-replay',guest:false};
 return null;
}
// A replay copied into a demonstrably closed season may still be awarded from
// the authoritative legacy archive. Unknown season states, active replays,
// contradictory stored players, and any existing current-ledger row block it.
const closedCopy=table=>`NOT EXISTS(SELECT 1 FROM ${table} r LEFT JOIN league_seasons s ON s.id=r.season_id AND s.league_id=r.league_id WHERE r.league_id=h.league_id AND ${archiveId}=h.replay_id AND (
 s.id IS NULL OR s.status NOT IN ('closed','completed','archived') OR s.status IS NULL
 OR CASE WHEN json_valid(r.replay_data) THEN
 COALESCE(lower(trim(json_extract(r.replay_data,'$.players.p1'))),'')<>lower(trim(h.p1_name))
 OR COALESCE(lower(trim(json_extract(r.replay_data,'$.players.p2'))),'')<>lower(trim(h.p2_name))
 ELSE 1 END
 ))`;
const noDuplicate=`${closedCopy('league_replays')} AND ${closedCopy('replays')} AND NOT EXISTS(SELECT 1 FROM battle_achievement_evaluations e WHERE e.league_id=h.league_id AND e.replay_id=h.replay_id)`;
const provenance=withElo=>`(SELECT COUNT(*) FROM sbl_legacy_replays r WHERE r.league_id=h.league_id AND ${archiveId}=h.replay_id)=1 AND EXISTS(SELECT 1 FROM sbl_legacy_replays r WHERE ${sourceMatches}) AND ${mappingGate('p1',withElo)} AND ${mappingGate('p2',withElo)} AND ${noDuplicate}`;

export async function historicalAwardIds(db,leagueId){
 try{
  const rows=(await db.prepare('SELECT replay_id AS id FROM sbl_legacy_replays WHERE league_id=? ORDER BY replay_id LIMIT 1501').bind(leagueId).all()).results||[];
  return {ids:[...new Set(rows.slice(0,1500).map(r=>publicReplayId(replayId(r.id))).filter(Boolean))],limited:rows.length>1500};
 }catch(e){if(missing(e))return {ids:[],limited:false,unavailable:true};throw e;}
}
async function source(db,league,id){
 const rows=(await db.prepare(`SELECT r.replay_id AS sourceId,r.replay_url AS url,r.legacy_season_id AS season FROM sbl_legacy_replays r WHERE r.league_id=? AND ${archiveId}=? LIMIT 2`).bind(league,id).all()).results||[];
 if(rows.length!==1||!rows[0].season)return null;
 return rows[0];
}
async function mappedCoach(db,league,season,name,fallback){
 const rows=(await db.prepare("SELECT account_user_id AS userId FROM sbl_legacy_username_mappings WHERE league_id=? AND legacy_season_id=? AND status='approved' AND lower(trim(showdown_username))=? LIMIT 2").bind(league,season,key(name)).all()).results||[];
 if(rows.length>1)return null;
 if(rows.length===1&&rows[0].userId)return {id:String(rows[0].userId),source:'approved-archive',guest:false};
 return verifiedEloIdentity(fallback,name);
}
export async function recordHistoricalAwards(db,league,requested,{fetcher=fetch,loadParser=activeParser,dryRun=false}={}){
 const id=publicReplayId(replayId(requested));
 if(!id)return response(400,{error:'Valid archived replay ID required'});
 let diagnostics;
 try{
  const row=await source(db,league,id);
  if(!row)return response(409,{error:'Replay is not uniquely present in this league archive'});
  const urlId=replayId(row.url),storedId=replayId(row.sourceId);
  const full=urlId&&publicReplayId(urlId)===id?urlId:storedId;
  if(!full||publicReplayId(full)!==id)return response(409,{error:'Archive replay identity mismatch'});
  const parser=await loadParser(db);if(parser.status!=='ready')return response(423,{error:'Reviewed active parser unavailable'});
  let raw,parsed;try{raw=await fetchReplay(full,fetcher);parsed=parser.parse(raw,full,{auditEvidence:true});}catch{return response(422,{error:'Archive replay cannot be retrieved or parsed'});}
  const p1=parsed?.players?.p1,p2=parsed?.players?.p2;
  if(!p1||!p2||key(p1)===key(p2))return response(422,{error:'Unresolved archive players'});
  const withElo=await hasEloHistory(db);
  const winnerSide=key(parsed.winner)===key(p1)?'p1':key(parsed.winner)===key(p2)?'p2':null;
  const elo=withElo&&winnerSide?await db.prepare('SELECT p1_coach AS p1,p2_coach AS p2 FROM historical_coach_elo WHERE league_id=? AND replay_id=? AND lower(trim(p1_name))=? AND lower(trim(p2_name))=? AND winner_side=?').bind(league,id,key(p1),key(p2),winnerSide).first():null;
  const [a,b]=await Promise.all([mappedCoach(db,league,row.season,p1,elo?.p1),mappedCoach(db,league,row.season,p2,elo?.p2)]);
  const mapped=!!a&&!!b&&a.id!==b.id;
  const coachId=x=>x.guest?x.id:'account:'+x.id;
  // In dry-run mode, independently evaluate battle evidence even when account
  // mappings are missing. Synthetic IDs are never persisted or returned.
  const result=mapped||dryRun?deriveVerifiedDurationAwards({leagueId:league,id,parsed,log:raw.log,coaches:mapped?{p1:coachId(a),p2:coachId(b)}:{p1:'diagnostic:p1',p2:'diagnostic:p2'},auditParsed:parsed}):null;
  diagnostics=dryRun?{legacySeasonId:row.season,players:{p1,p2},winner:parsed.winner,parserVersion:parser.version||null,parserSha:parser.sha||null,mapping:{p1:!!a,p2:!!b,distinct:mapped,p1Source:a?.source||null,p2Source:b?.source||null,p1Guest:a?.guest===true,p2Guest:b?.guest===true},battle:awardDiagnostic(result)}:undefined;
  if(!mapped)return response(409,{error:'Both archive coaches require distinct approved season mappings',replayId:id,missingMappings:[...(!a?[p1]:[]),...(!b?[p2]:[])],mappingConflict:!!a&&!!b&&a.id===b.id,diagnostics});
  if(result.status!=='evaluated')return response(422,{error:'Historical battle evidence unresolved',reason:result.reason,replayId:id,diagnostics});
  // Guest identities are explicitly assigned in Elo; they are not accounts.
  // Preserve potential guest matches in diagnostics, but never grant them to a user.
  const accountResult={...result,awards:result.awards.filter(x=>x.coachId.startsWith('account:'))};
  // Recheck exact archive source, both approved mappings and no current
  // replay duplicate in the same SQL statement as the write.
  const eligible=await executeAwardProjection(db,{insert:`INSERT INTO historical_battle_achievement_evaluations(league_id,replay_id,legacy_season_id,source_id,p1_name,p2_name,p1_user_id,p2_user_id,awards)`,select:`SELECT h.league_id,h.replay_id,h.legacy_season_id,h.source_id,h.p1_name,h.p2_name,h.p1_user_id,h.p2_user_id,h.awards FROM
  (SELECT ? AS league_id,? AS replay_id,? AS legacy_season_id,? AS source_id,? AS p1_name,? AS p2_name,? AS p1_user_id,? AS p2_user_id,? AS awards) h
  WHERE ${provenance(withElo)}`,conflict:`ON CONFLICT(league_id,replay_id) DO UPDATE SET legacy_season_id=excluded.legacy_season_id,source_id=excluded.source_id,p1_name=excluded.p1_name,p2_name=excluded.p2_name,p1_user_id=excluded.p1_user_id,p2_user_id=excluded.p2_user_id,awards=excluded.awards,updated_at=CURRENT_TIMESTAMP`,args:[league,id,row.season,row.sourceId,p1,p2,a.id,b.id,JSON.stringify(accountResult.awards)],dryRun});
  return eligible?response(200,{saved:!dryRun,dryRun,evaluated:true,replayId:id,...awardProjectionSummary(accountResult),diagnostics}):response(409,{error:'Archive mapping changed or replay already exists in the season stores',replayId:id,diagnostics});
 }catch(e){const table=missingTable(e);if(table)return response(503,{error:'Historical award or archive storage unavailable',reason:'missing-storage-table',storageTable:table,replayId:id,dryRun,diagnostics});throw e;}
}
export async function readHistoricalAwards(db,league,userId){
 try{
  const withElo=await hasEloHistory(db);
  const rows=(await db.prepare(`SELECT h.replay_id AS replayId,h.legacy_season_id AS seasonId,'Historical season' AS seasonName,
  json_extract(a.value,'$.achievementId') AS achievementId,json_extract(a.value,'$.evidence.turn') AS turn,json_extract(a.value,'$.evidence.kind') AS evidenceKind,json_extract(a.value,'$.evidence.value') AS evidenceValue,json_extract(a.value,'$.evidence.source') AS evidenceSource
  FROM historical_battle_achievement_evaluations h JOIN json_each(h.awards) a WHERE h.league_id=? AND json_extract(a.value,'$.coachId')=? AND ${provenance(withElo)}
  ORDER BY h.updated_at DESC,h.replay_id,achievementId LIMIT 1001`).bind(league,'account:'+userId).all()).results||[];
  return rows;
 }catch(e){if(missing(e))return [];throw e;}
}
