import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {loadLadder} from './lamina-ladder.mjs';
import {pendingMovements} from './lamina-trade-timing.mjs';
const fail=(status,error)=>({status,body:{error}});
const ownerGuard="EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active')";
export function validateSeasonClosure(snapshot,ladder){
 const settings=snapshot?.settings;
 if(!settings||typeof settings!=='object')throw Error('Season settings unavailable');
 const fixture=projectPublishedFixtures(snapshot);
 if(!fixture.matchCount||ladder?.partialReplayIndex!==false||ladder.playedMatches!==fixture.matchCount||ladder.unverifiedMatches!==0)throw Error('Resolve every regular-season fixture with verified results before closing the season');
 if(pendingMovements(snapshot).length)throw Error('Resolve scheduled trades and Free Agency movements first');
 const finals=settings.laminaFinals;
 if(settings.finals?.rounds?.length&&settings.finals.status!=='inactive')throw Error('Legacy finals require explicit reconciliation before rollover');
 if((settings.laminaFinalsConfig||finals)&&(!finals?.champion||!finals.rounds?.length||finals.rounds.some(r=>!r.matches?.length||r.matches.some(m=>!m.winner))))throw Error('Complete the configured finals before closing the season');
 return {champion:finals?.champion||null,matchCount:fixture.matchCount};
}
// All archive writes are in one D1 batch. The original season JSON and all
// replay, ballot and award rows are preserved under their original season IDs.
export async function closeSeason(db,league,user,p,{ladderLoader=loadLadder}={}){
 if(p?.confirm!==true||typeof p.seasonId!=='string')return fail(400,'Confirm season closure');
 const access=await db.prepare("SELECT l.id,l.name,u.email FROM leagues l JOIN league_members m ON m.league_id=l.id JOIN legacy_auth_users u ON u.id=m.user_id WHERE l.id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active'").bind(league,user).first();
 if(!access)return fail(404,'League setup not available');
 const active=(await db.prepare("SELECT id,name,season_key AS seasonKey,data FROM league_seasons WHERE league_id=? AND status='active' LIMIT 2").bind(league).all()).results||[];
 if(active.length!==1||active[0].id!==p.seasonId)return fail(409,'Active season changed. Refresh.');
 const season=active[0];
 const snapshot=JSON.parse(season.data),ladder=await ladderLoader(db,user,access.email,league);
 if(ladder.status!==200||ladder.body.season?.id!==season.id)return fail(409,'Season standings unavailable');
 let verified;try{verified=validateSeasonClosure(snapshot,ladder.body);}catch(e){return fail(409,e.message);}
 // Do not close while an explicit MVP window remains open. Automatically
 // opened voting must also have been closed through the existing MVP workflow.
 const open=await db.prepare("SELECT count(*) AS n FROM sbl_mvp_matches WHERE league_id=? AND season_id=? AND voting_open=1").bind(league,season.id).first();
 if(Number(open?.n)>0)return fail(409,'Close all MVP voting windows first');
 const policy=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='lamina_mvp_publications'").first();
 if(policy&&!snapshot.settings.laminaMvpClosedAt)return fail(409,'Close regular-season MVP voting before archiving');
 const rule=await db.prepare("SELECT * FROM league_trade_rules WHERE league_id=? AND season_id=?").bind(league,season.id).first();
 if(!rule)return fail(409,'Season rules unavailable for archive');
 const revision=crypto.randomUUID(),frozen={...snapshot,laminaArchiveRevision:revision,laminaArchiveSummary:{version:1,champion:verified.champion,matchCount:verified.matchCount,groups:(ladder.body.groups||[]).map(g=>({name:g.name??g.label??null,teams:(g.standings||[]).map(t=>({team:t.team,rank:t.rank,wins:t.wins,losses:t.losses,differential:t.differential,games:t.games}))}))}};
 const archive=db.prepare("INSERT INTO sbl_season_frozen_snapshots(season_id,league_id,season_key,season_name,season_state,franchise_definitions,ownership_assignments,effective_trade_rules) SELECT s.id,s.league_id,s.season_key,s.name,?,COALESCE((SELECT json_group_array(json_object('id',f.id,'name',f.name,'conference',f.conference,'status',f.status,'metadata',json(f.metadata))) FROM franchises f WHERE f.league_id=s.league_id),'[]'),COALESCE((SELECT json_group_array(json_object('franchiseId',a.franchise_id,'userId',a.user_id,'status',a.status,'participation',sm.status,'assignedAt',a.assigned_at,'vacatedAt',a.vacated_at)) FROM franchise_assignments a LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.season_id=s.id AND sm.user_id=a.user_id WHERE a.league_id=s.league_id),'[]'),? FROM league_seasons s WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=? AND "+ownerGuard+" AND (SELECT count(*) FROM league_seasons WHERE league_id=? AND status='active')=1 AND NOT EXISTS(SELECT 1 FROM sbl_mvp_matches WHERE league_id=? AND season_id=? AND voting_open=1) AND NOT EXISTS(SELECT 1 FROM sbl_season_frozen_snapshots WHERE season_id=s.id)").bind(JSON.stringify(frozen),JSON.stringify(rule),league,season.id,season.data,league,user,league,league,season.id);
 const gate="EXISTS(SELECT 1 FROM sbl_season_frozen_snapshots WHERE league_id=? AND season_id=? AND json_extract(season_state,'$.laminaArchiveRevision')=?)";
 const update=db.prepare("UPDATE league_seasons SET status='archived',updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND "+gate).bind(league,season.id,season.data,league,season.id,revision);
 const archived="EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='archived' AND data=?)";
 const args=[league,season.id,revision,league,season.id,season.data];
 const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'season_archived','Season closed and frozen',?,? WHERE "+gate+" AND "+archived).bind(user,JSON.stringify({revision,seasonId:season.id,champion:verified.champion,matchCount:verified.matchCount}),league,...args);
 const check=db.prepare("SELECT CASE WHEN "+gate+" AND "+archived+" AND EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?) THEN 1 ELSE 0 END AS verified").bind(...args,league,user,revision);
 const out=await db.batch([archive,update,audit,check]);
 return Number(out.at(-1)?.results?.[0]?.verified)===1?{status:200,body:{saved:true,archived:true,seasonId:season.id}}:fail(409,'Season or permissions changed. Refresh and retry.');
}
