import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const result=(status,body)=>({status,body});
function publicSummary(raw){
 try{
  const x=JSON.parse(raw);if(x?.version!==1||!Array.isArray(x.groups)||x.groups.length>10||!Number.isInteger(x.matchCount)||x.matchCount<1)return null;
  const text=v=>typeof v==='string'&&v.length<=160?v:null;
  return {champion:text(x.champion),matchCount:x.matchCount,groups:x.groups.map(g=>({name:text(g.name)||'Standings',teams:(Array.isArray(g.teams)?g.teams:[]).slice(0,200).filter(t=>text(t.team)&&[t.rank,t.wins,t.losses,t.differential,t.games].every(Number.isFinite)).map(t=>({team:t.team,rank:t.rank,wins:t.wins,losses:t.losses,differential:t.differential,games:t.games}))}))};
 }catch{return null;}
}
export async function loadSeasonHistory(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 // Metadata only: never project a historical roster through today's assignments,
 // or expose frozen private state, account identities or legacy raw JSON.
 const seasons=(await db.prepare("SELECT s.id,s.name,s.season_key AS seasonKey,s.status,fs.frozen_at AS frozenAt,json_extract(fs.season_state,'$.laminaArchiveSummary') AS archiveSummary FROM league_seasons s LEFT JOIN sbl_season_frozen_snapshots fs ON fs.league_id=s.league_id AND fs.season_id=s.id WHERE s.league_id=? AND s.status NOT IN ('active','draft') ORDER BY s.updated_at DESC,s.id LIMIT 100").bind(leagueId).all()).results||[];
 const legacy=(await db.prepare("SELECT id,name,season_label AS seasonKey,status FROM sbl_legacy_seasons WHERE league_id=? AND status NOT IN ('draft','active') ORDER BY created_at DESC,id LIMIT 100").bind(leagueId).all()).results||[];
 return result(200,{league:{leagueId,leagueName:access.body.league.leagueName},readOnly:true,seasons:seasons.map(({archiveSummary,...s})=>({...s,source:'season',snapshotAvailable:!!s.frozenAt,...(publicSummary(archiveSummary)?{summary:publicSummary(archiveSummary)}:{})})),legacy:legacy.map(s=>({...s,source:'legacy'})),note:'Frozen standings and recorded finals champions are shown when available. Missing historical results and MVP awards are not inferred.'});
}
export async function handleSeasonHistory(req,env,ctx,getSession){
 const send=r=>new Response(JSON.stringify(r.body),{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer'}});
 if(req.method!=='GET')return send(result(405,{error:'Method not allowed'}));
 if(env.AUTH_PILOT_ENABLED!=='true')return send(result(404,{error:'Not found'}));
 const leagueId=new URL(req.url).pathname.split('/').at(-1);if(!uuid.test(leagueId))return send(result(400,{error:'Invalid league'}));
 try{const session=await getSession(req,env,ctx),u=session?.user;if(!session?.session?.id||!await authorizedPilotAccount(env,u))return send(result(401,{error:'Sign in first'}));
 return send(await loadSeasonHistory(env.AUTH_DB,u.id,u.email,leagueId));}catch(e){return send(result(503,{error:'Season history unavailable'}));}
}
