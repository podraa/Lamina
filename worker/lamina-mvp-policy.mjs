import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
// Independent, balanced league-admin review. Never expose private ballot picks.
export const matchKey=m=>JSON.stringify([m.week,m.home,m.away]);
const norm=x=>String(x??'').trim().toLowerCase();
const changes=r=>Number(r?.meta?.changes??r?.changes??0);
const result=(status,body)=>({status,body});
const manager=a=>isLeagueAdminRole(a?.league?.role);
export async function policyReady(db){
 const r=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name IN ('lamina_mvp_assignments','lamina_mvp_publications')) OR (type='trigger' AND name IN ('lamina_mvp_lock_reopen','lamina_mvp_lock_insert','lamina_mvp_lock_update'))").bind().first();
 return Number(r?.n)===5;
}
const adminSql="SELECT m.user_id AS adminId,f.name AS franchise FROM league_members m LEFT JOIN franchise_assignments a ON a.league_id=m.league_id AND a.user_id=m.user_id AND a.status='active' LEFT JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' WHERE m.league_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')";
const assignSql="SELECT week,home_team AS home,away_team AS away,admin_id AS adminId FROM lamina_mvp_assignments WHERE league_id=? AND season_id=?";
const ballotSql="SELECT week,home_team AS home,away_team AS away,voter_id AS adminId FROM sbl_mvp_ballots WHERE league_id=? AND season_id=? AND voter_role='admin'";
export async function policyState(db,leagueId,seasonId){
 const [dir,assignments,legacy,publications,season]=await Promise.all([
 db.prepare(adminSql+' ORDER BY m.user_id,f.name LIMIT 401').bind(leagueId).all(),
 db.prepare(assignSql+' LIMIT 2001').bind(leagueId,seasonId).all(),
 db.prepare(ballotSql+' LIMIT 2001').bind(leagueId,seasonId).all(),
 db.prepare("SELECT week,home_team AS home,away_team AS away,released_at AS releasedAt FROM lamina_mvp_publications WHERE league_id=? AND season_id=? LIMIT 2001").bind(leagueId,seasonId).all(),
 db.prepare('SELECT data FROM league_seasons WHERE league_id=? AND id=?').bind(leagueId,seasonId).first()
 ]);
 const rows=dir.results||[];
 if(rows.length>400||[assignments,legacy,publications].some(x=>(x.results||[]).length>2000))throw Error('MVP policy limit exceeded');
 const map=new Map();
 for(const row of rows){if(!map.has(row.adminId))map.set(row.adminId,{adminId:row.adminId,franchises:[]});if(row.franchise)map.get(row.adminId).franchises.push(row.franchise);}
 const configured=JSON.parse(season?.data||'{}').settings?.mvpReviewerIds;
 const selection=Array.isArray(configured)?configured:null;
 return {rows,admins:[...map.values()].map(a=>({...a,selected:selection===null||selection.includes(a.adminId)})),selection,assignments:assignments.results||[],legacy:legacy.results||[],publications:publications.results||[]};
}
export const eligible=(a,m)=>!!a&&!a.franchises.some(f=>[norm(m.home),norm(m.away)].includes(norm(f)));
function balanceRound(matches,admins,existing=[],legacy=[],seasonLoads=new Map()){
 const byMatch=new Map(matches.map(m=>[matchKey(m),m])),byAdmin=new Map(admins.map(a=>[a.adminId,a]));
 if(byMatch.size!==matches.length||byAdmin.size!==admins.length)throw Error('Ambiguous fixtures or admins');
 const fixed=new Map(),persisted=new Map(),pending=new Map(),loads=new Map(admins.map(a=>[a.adminId,0]));
 for(const row of existing){
  const k=matchKey(row),m=byMatch.get(k);
  if(!m||fixed.has(k)||!eligible(byAdmin.get(row.adminId),m))throw Error('Existing admin assignment needs reconciliation');
  fixed.set(k,row.adminId);persisted.set(k,row.adminId);loads.set(row.adminId,loads.get(row.adminId)+1);
 }
 for(const row of legacy){
  const k=matchKey(row),m=byMatch.get(k);
  if(!m||!eligible(byAdmin.get(row.adminId),m)||fixed.has(k)&&fixed.get(k)!==row.adminId)throw Error('Imported admin ballot needs reconciliation');
  if(!fixed.has(k)){fixed.set(k,row.adminId);loads.set(row.adminId,loads.get(row.adminId)+1);}
 }
 const allowed=m=>admins.filter(a=>a.selected!==false&&eligible(a,m)).map(a=>a.adminId).sort();
 const unavailable=[];
 // Augment through unpublished assignments to find the least-loaded reachable
 // reviewer. Existing persisted assignments are never silently changed.
 for(const [k,m] of byMatch){
  if(fixed.has(k))continue;
  const paths=new Map(),queue=[];
  for(const a of allowed(m)){paths.set(a,{from:null,game:k});queue.push(a);}
  if(!queue.length){unavailable.push(m);continue;}
  for(let i=0;i<queue.length;i++){
   const current=queue[i];
   for(const [game,owner] of pending)if(owner===current)
    for(const next of allowed(byMatch.get(game)))if(!paths.has(next)){paths.set(next,{from:current,game});queue.push(next);}
  }
  queue.sort((a,b)=>loads.get(a)-loads.get(b)||(seasonLoads.get(a)||0)-(seasonLoads.get(b)||0)||a.localeCompare(b));
  let current=queue[0];loads.set(current,loads.get(current)+1);
  while(current!==null){const p=paths.get(current);pending.set(p.game,current);current=p.from;}
 }
 const additions=[...fixed,...pending].filter(([k])=>!persisted.has(k)).map(([k,adminId])=>({...byMatch.get(k),adminId}));
 return {additions,unavailable,workloads:admins.map(a=>({adminId:a.adminId,count:loads.get(a.adminId)})),assigned:fixed.size+pending.size};
}
// Balance independently in each published round. Season totals break ties,
// never override the round's workload objective.
export function balanceReviewers(matches,admins,existing=[],legacy=[]){
 const keys=new Set(matches.map(matchKey)),ids=new Set(admins.map(a=>a.adminId));
 if(keys.size!==matches.length||ids.size!==admins.length||[...existing,...legacy].some(x=>!keys.has(matchKey(x))))throw Error('Ambiguous fixtures or admins');
 const rounds=new Map(),loads=new Map(admins.map(a=>[a.adminId,0]));
 for(const m of matches){if(!rounds.has(m.week))rounds.set(m.week,[]);rounds.get(m.week).push(m);}
 const additions=[],unavailable=[];let assigned=0;
 for(const [week,round] of rounds){
  const p=balanceRound(round,admins,existing.filter(x=>x.week===week),legacy.filter(x=>x.week===week),loads);
  additions.push(...p.additions);unavailable.push(...p.unavailable);assigned+=p.assigned;
  for(const w of p.workloads)loads.set(w.adminId,loads.get(w.adminId)+w.count);
 }
 return {additions,unavailable,assigned,workloads:admins.map(a=>({adminId:a.adminId,count:loads.get(a.adminId)}))};
}
export async function saveReviewerSelection(db,userId,leagueId,ctx,payload){
 const {access,season}=ctx;
 if(!manager(access))return result(404,{error:'League management not available'});
 if(!season)return result(409,{error:'No active season'});
 const ids=payload.reviewerIds;
 if(!Array.isArray(ids)||ids.length>200||ids.some(x=>typeof x!=='string'||x.length>100)||new Set(ids).size!==ids.length)return result(400,{error:'Invalid reviewer selection'});
 const state=await policyState(db,leagueId,season.seasonId);
 if(ids.some(id=>!state.admins.some(a=>a.adminId===id)))return result(400,{error:'Only active league admins may review'});
 const key=x=>x===null?null:JSON.stringify([...x].sort());
 if(payload.previousReviewerIds!==null&&!Array.isArray(payload.previousReviewerIds))return result(400,{error:'Selection revision required'});
 if(key(payload.previousReviewerIds)!==key(state.selection))return result(409,{error:'Reviewer selection changed; refresh'});
 if(key(ids)===key(state.selection))return result(200,{saved:true});
 const data=JSON.parse(season.seasonData),token=crypto.randomUUID();
 if(!data.settings||Array.isArray(data.settings)||typeof data.settings!=='object')return result(409,{error:'Season settings unavailable'});
 data.settings.mvpReviewerIds=[...ids].sort();data.settings.mvpReviewerRevision=token;
 const out=await db.batch([
 db.prepare("UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')) AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=x.value AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')))").bind(JSON.stringify(data),leagueId,season.seasonId,season.seasonData,userId,JSON.stringify(ids)),
 db.prepare("DELETE FROM lamina_mvp_assignments WHERE league_id=? AND season_id=? AND EXISTS(SELECT 1 FROM league_seasons s WHERE s.id=lamina_mvp_assignments.season_id AND s.league_id=lamina_mvp_assignments.league_id AND json_extract(s.data,'$.settings.mvpReviewerRevision')=?) AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=lamina_mvp_assignments.league_id AND b.season_id=lamina_mvp_assignments.season_id AND b.week=lamina_mvp_assignments.week AND b.home_team=lamina_mvp_assignments.home_team AND b.away_team=lamina_mvp_assignments.away_team AND b.voter_role='admin') AND NOT EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=lamina_mvp_assignments.league_id AND p.season_id=lamina_mvp_assignments.season_id AND p.week=lamina_mvp_assignments.week AND p.home_team=lamina_mvp_assignments.home_team AND p.away_team=lamina_mvp_assignments.away_team)").bind(leagueId,season.seasonId,token),
 db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'mvp_reviewer_selection','MVP reviewer pool updated',?,league_id FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.mvpReviewerRevision')=?").bind(userId,JSON.stringify({seasonId:season.seasonId,reviewerIds:ids}),leagueId,season.seasonId,token)
 ]);
 return changes(out[0])===1&&changes(out[2])===1?result(200,{saved:true,removedUnsubmitted:changes(out[1])}):result(409,{error:'Reviewer selection change not confirmed; refresh'});
}
export async function autoAssign(db,userId,leagueId,ctx,{rebalance=false}={}){
 const {access,season,published}=ctx;
 if(!manager(access))return result(404,{error:'League management not available'});
 if(!season)return result(409,{error:'No active season'});
 const state=await policyState(db,leagueId,season.seasonId);
 const lockedKeys=new Set([...state.legacy,...state.publications].map(matchKey));
 const fixed=rebalance?state.assignments.filter(a=>lockedKeys.has(matchKey(a))):state.assignments;
 let plan;try{plan=balanceReviewers(published,state.admins,fixed,state.legacy);}catch(e){return result(409,{error:e.message});}
 const before=new Map(state.assignments.map(x=>[matchKey(x),x.adminId]));
 plan.additions=plan.additions.filter(x=>before.get(matchKey(x))!==x.adminId);
 // A deselected reviewer with no eligible replacement cannot silently retain a new assignment.
 if(rebalance&&plan.unavailable.some(m=>before.has(matchKey(m))))return result(409,{error:'Some previously assigned games have no eligible reviewer; adjust reviewer selection first'});
 if(!plan.additions.length)return result(200,{saved:true,assigned:plan.assigned,unassigned:plan.unavailable.length,added:0});
 const encode=rows=>JSON.stringify(rows.map(r=>[r.week,r.home,r.away,r.adminId]));
 const directory=JSON.stringify(state.rows.map(r=>[r.adminId,r.franchise??null]));
 const values=JSON.stringify(plan.additions.map(r=>[r.week,r.home,r.away,r.adminId]));
 const sql="WITH admins AS ("+adminSql+"), prior AS ("+assignSql+"), ballots AS ("+ballotSql+"), publications AS (SELECT week,home_team AS home,away_team AS away,released_at AS releasedAt FROM lamina_mvp_publications WHERE league_id=? AND season_id=?), valid AS ("+
 "SELECT s.id,s.league_id FROM league_seasons s WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=? "+
 "AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')) "+
 "AND (SELECT COUNT(*) FROM admins)=json_array_length(?) AND NOT EXISTS(SELECT json_array(adminId,franchise) FROM admins EXCEPT SELECT value FROM json_each(?)) "+
 "AND (SELECT COUNT(*) FROM prior)=json_array_length(?) AND NOT EXISTS(SELECT json_array(week,home,away,adminId) FROM prior EXCEPT SELECT value FROM json_each(?)) "+
 "AND (SELECT COUNT(*) FROM ballots)=json_array_length(?) AND NOT EXISTS(SELECT json_array(week,home,away,adminId) FROM ballots EXCEPT SELECT value FROM json_each(?)) "+
 "AND (SELECT COUNT(*) FROM publications)=json_array_length(?) AND NOT EXISTS(SELECT json_array(week,home,away,releasedAt) FROM publications EXCEPT SELECT value FROM json_each(?))) "+
 "INSERT INTO lamina_mvp_assignments(league_id,season_id,week,home_team,away_team,admin_id,assigned_by) "+
 "SELECT valid.league_id,valid.id,json_extract(v.value,'$[0]'),json_extract(v.value,'$[1]'),json_extract(v.value,'$[2]'),json_extract(v.value,'$[3]'),? FROM valid CROSS JOIN json_each(?) v WHERE 1=1 ON CONFLICT(league_id,season_id,week,home_team,away_team) DO UPDATE SET admin_id=excluded.admin_id,assigned_by=excluded.assigned_by";
 const prior=encode(state.assignments),ballots=encode(state.legacy),publications=JSON.stringify(state.publications.map(x=>[x.week,x.home,x.away,x.releasedAt]));
 const out=await db.prepare(sql).bind(leagueId,leagueId,season.seasonId,leagueId,season.seasonId,
 leagueId,season.seasonId,leagueId,season.seasonId,season.seasonData,userId,directory,directory,prior,prior,ballots,ballots,publications,publications,userId,values).run();
 return changes(out)===plan.additions.length?result(200,{saved:true,assigned:plan.assigned,unassigned:plan.unavailable.length,added:plan.additions.length}):result(409,{error:'Assignments or season changed; refresh'});
}
export async function releaseResult(db,userId,leagueId,ctx,match){
 const {access,season}=ctx;
 if(!manager(access))return result(404,{error:'League management not available'});
 if(!match)return result(404,{error:'Published fixture not found'});
 // Require both coaches plus the assigned independent reviewer. Release does
 // not expose individual voter identities; the API returns aggregate scores.
 const sql="INSERT INTO lamina_mvp_publications(league_id,season_id,week,home_team,away_team,released_by) "+
 "SELECT w.league_id,w.season_id,w.week,w.home_team,w.away_team,? FROM sbl_mvp_matches w "+
 "JOIN league_seasons s ON s.id=w.season_id AND s.league_id=w.league_id AND s.status='active' "+
 "JOIN lamina_mvp_assignments a ON a.league_id=w.league_id AND a.season_id=w.season_id AND a.week=w.week AND a.home_team=w.home_team AND a.away_team=w.away_team "+
 "WHERE w.league_id=? AND w.season_id=? AND w.week=? AND w.home_team=? AND w.away_team=? AND w.voting_open=0 AND s.data=? "+
 "AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=w.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')) "+
 "AND EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='admin' AND b.voter_id=a.admin_id) "+
 "AND NOT EXISTS(SELECT 1 FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='coach' AND b.voter_id=a.admin_id) "+
 "AND (SELECT COUNT(DISTINCT f.name) FROM sbl_mvp_ballots b JOIN franchise_assignments fa ON fa.league_id=b.league_id AND fa.user_id=b.voter_id AND fa.status='active' JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=b.league_id AND f.status='active' JOIN league_members lm ON lm.league_id=b.league_id AND lm.user_id=b.voter_id AND lm.status='active' JOIN league_season_memberships sm ON sm.league_id=b.league_id AND sm.season_id=b.season_id AND sm.user_id=b.voter_id AND sm.status='participating' WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team AND b.voter_role='coach' AND f.name IN(w.home_team,w.away_team))=2 "+
 "AND (SELECT COUNT(*) FROM sbl_mvp_ballots b WHERE b.league_id=w.league_id AND b.season_id=w.season_id AND b.week=w.week AND b.home_team=w.home_team AND b.away_team=w.away_team)=3 "+
 "ON CONFLICT(league_id,season_id,week,home_team,away_team) DO NOTHING";
 const out=await db.prepare(sql).bind(userId,leagueId,season.seasonId,match.week,match.home,match.away,season.seasonData,userId).run();
 return changes(out)===1?result(200,{saved:true,released:true,match}):result(409,{error:'Close voting and collect both coaches and the assigned independent admin ballot before release'});
}
