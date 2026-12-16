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
const mappingGate=(side)=>`(SELECT COUNT(*) FROM sbl_legacy_username_mappings m WHERE m.league_id=h.league_id AND m.legacy_season_id=h.legacy_season_id AND m.status='approved' AND lower(trim(m.showdown_username))=lower(trim(h.${side}_name)))=1 AND EXISTS(SELECT 1 FROM sbl_legacy_username_mappings m WHERE m.league_id=h.league_id AND m.legacy_season_id=h.legacy_season_id AND m.status='approved' AND lower(trim(m.showdown_username))=lower(trim(h.${side}_name)) AND m.account_user_id=h.${side}_user_id)`;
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
const provenance=`(SELECT COUNT(*) FROM sbl_legacy_replays r WHERE r.league_id=h.league_id AND ${archiveId}=h.replay_id)=1 AND EXISTS(SELECT 1 FROM sbl_legacy_replays r WHERE ${sourceMatches}) AND ${mappingGate('p1')} AND ${mappingGate('p2')} AND ${noDuplicate}`;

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
async function mappedCoach(db,league,season,name){
 const rows=(await db.prepare("SELECT account_user_id AS userId FROM sbl_legacy_username_mappings WHERE league_id=? AND legacy_season_id=? AND status='approved' AND lower(trim(showdown_username))=? LIMIT 2").bind(league,season,key(name)).all()).results||[];
 return rows.length===1&&rows[0].userId?String(rows[0].userId):null;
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
  const [a,b]=await Promise.all([mappedCoach(db,league,row.season,p1),mappedCoach(db,league,row.season,p2)]);
  const mapped=!!a&&!!b&&a!==b;
  // In dry-run mode, independently evaluate battle evidence even when account
  // mappings are missing. Synthetic IDs are never persisted or returned.
  const result=mapped||dryRun?deriveVerifiedDurationAwards({leagueId:league,id,parsed,log:raw.log,coaches:mapped?{p1:'account:'+a,p2:'account:'+b}:{p1:'diagnostic:p1',p2:'diagnostic:p2'},auditParsed:parsed}):null;
  diagnostics=dryRun?{legacySeasonId:row.season,players:{p1,p2},winner:parsed.winner,parserVersion:parser.version||null,parserSha:parser.sha||null,mapping:{p1:!!a,p2:!!b,distinct:mapped},battle:awardDiagnostic(result)}:undefined;
  if(!mapped)return response(409,{error:'Both archive coaches require distinct approved season mappings',replayId:id,missingMappings:[...(!a?[p1]:[]),...(!b?[p2]:[])],mappingConflict:!!a&&a===b,diagnostics});
  if(result.status!=='evaluated')return response(422,{error:'Historical battle evidence unresolved',reason:result.reason,replayId:id,diagnostics});
  // Recheck exact archive source, both approved mappings and no current
  // replay duplicate in the same SQL statement as the write.
  const eligible=await executeAwardProjection(db,{insert:`INSERT INTO historical_battle_achievement_evaluations(league_id,replay_id,legacy_season_id,source_id,p1_name,p2_name,p1_user_id,p2_user_id,awards)`,select:`SELECT h.league_id,h.replay_id,h.legacy_season_id,h.source_id,h.p1_name,h.p2_name,h.p1_user_id,h.p2_user_id,h.awards FROM
  (SELECT ? AS league_id,? AS replay_id,? AS legacy_season_id,? AS source_id,? AS p1_name,? AS p2_name,? AS p1_user_id,? AS p2_user_id,? AS awards) h
  WHERE ${provenance}`,conflict:`ON CONFLICT(league_id,replay_id) DO UPDATE SET legacy_season_id=excluded.legacy_season_id,source_id=excluded.source_id,p1_name=excluded.p1_name,p2_name=excluded.p2_name,p1_user_id=excluded.p1_user_id,p2_user_id=excluded.p2_user_id,awards=excluded.awards,updated_at=CURRENT_TIMESTAMP`,args:[league,id,row.season,row.sourceId,p1,p2,a,b,JSON.stringify(result.awards)],dryRun});
  return eligible?response(200,{saved:!dryRun,dryRun,evaluated:true,replayId:id,...awardProjectionSummary(result),diagnostics}):response(409,{error:'Archive mapping changed or replay already exists in the season stores',replayId:id,diagnostics});
 }catch(e){const table=missingTable(e);if(table)return response(503,{error:'Historical award or archive storage unavailable',reason:'missing-storage-table',storageTable:table,replayId:id,dryRun,diagnostics});throw e;}
}
export async function readHistoricalAwards(db,league,userId){
 try{
  const rows=(await db.prepare(`SELECT h.replay_id AS replayId,h.legacy_season_id AS seasonId,'Historical season' AS seasonName,
  json_extract(a.value,'$.achievementId') AS achievementId,json_extract(a.value,'$.evidence.turn') AS turn,json_extract(a.value,'$.evidence.kind') AS evidenceKind,json_extract(a.value,'$.evidence.value') AS evidenceValue,json_extract(a.value,'$.evidence.source') AS evidenceSource
  FROM historical_battle_achievement_evaluations h JOIN json_each(h.awards) a WHERE h.league_id=? AND json_extract(a.value,'$.coachId')=? AND ${provenance}
  ORDER BY h.updated_at DESC,h.replay_id,achievementId LIMIT 1001`).bind(league,'account:'+userId).all()).results||[];
  return rows;
 }catch(e){if(missing(e))return [];throw e;}
}
