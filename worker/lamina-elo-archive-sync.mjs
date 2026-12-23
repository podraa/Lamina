// Site-admin-only bridge between parsed historical career facts and the
// existing private, chronological coach Elo table. The ordinary archive
// remains untouched; previously imported Elo matches cannot be overwritten.
import {historyCoachDirectory,historyAliasMap,coachKey} from './lamina-history-coaches.mjs';
const read=x=>{try{return JSON.parse(x);}catch{return null;}};
const rows=x=>x.results||[];
const base=x=>String(x||'').toLowerCase().replace(/-[a-z0-9]{31}pw$/,'');
const timestamp=x=>Number.isSafeInteger(x)&&x>0;
export async function syncArchivedElo(db,{league,seasonId,before,actor,cursor='',coaches,fetchOutcome}){
 if(before===null||!timestamp(before))return {status:409,body:{error:'Set the active-season start date before syncing historical Elo.'}};
 if(typeof cursor!=='string'||cursor.length>180||cursor&&!/^[a-z0-9-]+$/i.test(cursor))return {status:400,body:{error:'Invalid sync cursor'}};
 const schema=await db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='lamina_historical_career_battles'").bind().first();
 if(!schema)return {status:409,body:{error:'Process the historical replay archive in Historical career import first (migration 017).'}};
 const [directory,explicit,archive]=await Promise.all([
  historyCoachDirectory(db,league),
  db.prepare('SELECT username_key AS key,coach_id AS coachId FROM historical_coach_aliases WHERE league_id=? LIMIT 2001').bind(league).all(),
  db.prepare(`SELECT b.replay_id AS id,b.season_label AS season,b.facts,a.replay_url AS url
   FROM lamina_historical_career_battles b JOIN lamina_historical_test_replays a ON a.league_id=b.league_id AND a.season_label=b.season_label AND a.replay_id=b.replay_id
   WHERE b.league_id=? AND b.status='ready' AND b.replay_id>?
   AND NOT EXISTS(SELECT 1 FROM lamina_historical_test_replays x WHERE x.league_id=b.league_id AND x.replay_id=b.replay_id AND x.season_label<>b.season_label)
   AND NOT EXISTS(SELECT 1 FROM historical_coach_elo h WHERE h.league_id=b.league_id AND h.replay_id=b.replay_id)
   AND NOT EXISTS(SELECT 1 FROM league_replays r WHERE r.league_id=b.league_id AND r.season_id=? AND (r.replay_id=b.replay_id OR (substr(r.replay_id,1,length(b.replay_id)+1)=b.replay_id||'-' AND length(r.replay_id)=length(b.replay_id)+34)))
   AND NOT EXISTS(SELECT 1 FROM replays r WHERE r.league_id=b.league_id AND r.season_id=? AND (r.replay_id=b.replay_id OR (substr(r.replay_id,1,length(b.replay_id)+1)=b.replay_id||'-' AND length(r.replay_id)=length(b.replay_id)+34)))
   ORDER BY b.replay_id LIMIT 26`).bind(league,cursor,seasonId,seasonId).all()
 ]);
 const old=rows(explicit);if(old.length>2000)return {status:409,body:{error:'Historical alias capacity exceeded'}};
 const known=historyAliasMap(directory),chosen=new Map(old.map(x=>[x.key,x.coachId])),valid=new Set(coaches.map(x=>x.id));
 const identify=name=>{const k=coachKey(name);if(!k)return null;const manual=chosen.get(k);if(manual)return valid.has(manual)||manual==='guest:'+k?manual:null;const id=known.get(k);return id&&valid.has('account:'+id)?'account:'+id:null;};
 const all=rows(archive);const jobs=[];let missing=0;
 for(const row of all.slice(0,25)){
  const facts=read(row.facts),p1=facts?.players?.p1,p2=facts?.players?.p2,a=identify(p1),b=identify(p2);
  // Only five network lookups if the older career projection lacks dates.
  const needsDate=!!(a&&b&&a!==b&&!timestamp(facts?.eloPlayedAt));
  if(needsDate&&missing===5)break;if(needsDate)missing++;
  jobs.push({row,facts,p1,p2,a,b,needsDate});
 }
 const outcomes=await Promise.all(jobs.map(async j=>{
  if(!j.a||!j.b||j.a===j.b)return {type:'unmapped'};
  const win1=j.facts?.sides?.p1?.won,win2=j.facts?.sides?.p2?.won;if(typeof win1!=='boolean'||typeof win2!=='boolean'||win1===win2)return {type:'ineligible'};
  const winnerSide=win1?'p1':'p2';let playedAt=j.facts.eloPlayedAt;
  if(j.needsDate){try{const out=await fetchOutcome(j.row.url,j.row.id,before);if(base(out.replayId)!==j.row.id||out.p1!==j.p1||out.p2!==j.p2||out.winnerSide!==winnerSide)return {type:'ineligible'};playedAt=out.playedAt;}catch{return {type:'unavailable'};}}
  if(!timestamp(playedAt)||playedAt>=before)return {type:'ineligible'};
  return {type:'ready',j,winnerSide,playedAt};
 }));
 const statements=outcomes.filter(x=>x.type==='ready').map(x=>db.prepare(`INSERT OR IGNORE INTO historical_coach_elo(league_id,replay_id,played_at,p1_coach,p2_coach,winner_side,p1_name,p2_name,imported_by)
 SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='active')
 AND (SELECT COUNT(*) FROM historical_coach_elo WHERE league_id=?)<10000
 AND NOT EXISTS(SELECT 1 FROM league_replays WHERE league_id=? AND season_id=? AND (replay_id=? OR (substr(replay_id,1,length(?)+1)=?||'-' AND length(replay_id)=length(?)+34)))
 AND NOT EXISTS(SELECT 1 FROM replays WHERE league_id=? AND season_id=? AND (replay_id=? OR (substr(replay_id,1,length(?)+1)=?||'-' AND length(replay_id)=length(?)+34)))`)
 .bind(league,x.j.row.id,x.playedAt,x.j.a,x.j.b,x.winnerSide,x.j.p1,x.j.p2,actor,league,seasonId,league,league,seasonId,x.j.row.id,x.j.row.id,x.j.row.id,x.j.row.id,league,seasonId,x.j.row.id,x.j.row.id,x.j.row.id,x.j.row.id));
 const writes=statements.length?await db.batch(statements):[],added=writes.reduce((n,x)=>n+Number(x.meta?.changes||0),0);
 const skipped=type=>outcomes.filter(x=>x.type===type).length;
 return {status:200,body:{scanned:jobs.length,added,unmapped:skipped('unmapped'),unavailable:skipped('unavailable'),ineligible:skipped('ineligible')+statements.length-added,cursor:jobs.at(-1)?.row.id||cursor,done:jobs.length===all.length}};
}
