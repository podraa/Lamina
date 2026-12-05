// league_replays is the write authority. Legacy-only processed rows can be
// copied without reprocessing; primary-only rows are normal. No deletes.
import {siteAdminFor} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
const active=" JOIN league_seasons s ON s.id=r.season_id AND s.league_id=r.league_id AND s.status='active' ";
const real="r.replay_id NOT LIKE '\\_\\_%' ESCAPE '\\' AND length(r.replay_id) BETWEEN 1 AND 220";
const valid="CASE WHEN json_valid(r.replay_data) THEN json_type(r.replay_data)='object' AND json_type(r.replay_data,'$.players.p1')='text' AND length(json_extract(r.replay_data,'$.players.p1'))>0 AND json_type(r.replay_data,'$.players.p2')='text' AND length(json_extract(r.replay_data,'$.players.p2'))>0 AND json_type(r.replay_data,'$.winner')='text' AND lower(trim(json_extract(r.replay_data,'$.winner'))) IN (lower(trim(json_extract(r.replay_data,'$.players.p1'))),lower(trim(json_extract(r.replay_data,'$.players.p2')))) AND json_type(r.replay_data,'$.mons')='object' ELSE 0 END";
const missing="NOT EXISTS(SELECT 1 FROM league_replays p WHERE p.league_id=r.league_id AND p.replay_id=r.replay_id)";
const sameSeason="EXISTS(SELECT 1 FROM league_replays p WHERE p.league_id=r.league_id AND p.season_id=r.season_id AND p.replay_id=r.replay_id)";
const scope="EXISTS(SELECT 1 FROM site_admins a WHERE a.user_id=? AND a.status='active' AND a.role IN ('admin','super_admin','superadmin'))";
const rows=async(db,q,...args)=>(await db.prepare(q).bind(...args).all()).results||[];
export async function replayReadiness(db){
 const legacy=await rows(db,"SELECT r.league_id AS leagueId,r.season_id AS seasonId,r.replay_id AS replayId, CASE WHEN "+missing+" AND ("+valid+") THEN 'copyable' WHEN "+missing+" THEN 'invalid' ELSE 'scope_conflict' END AS status FROM replays r"+active+" WHERE "+real+" AND NOT "+sameSeason+" ORDER BY r.league_id,r.season_id,r.replay_id LIMIT 501");
 if(legacy.length>500)throw Error('Replay review limit');
 const p=await db.prepare("SELECT COUNT(*) AS n FROM league_replays r"+active+" WHERE "+real+" AND NOT EXISTS(SELECT 1 FROM replays x WHERE x.league_id=r.league_id AND x.season_id=r.season_id AND x.replay_id=r.replay_id)").first();
 return {primaryOnly:Number(p?.n||0),legacyOnly:legacy.length,copyable:legacy.filter(x=>x.status==='copyable').length,invalid:legacy.filter(x=>x.status==='invalid').length,scopeConflicts:legacy.filter(x=>x.status==='scope_conflict').length};
}
export async function copyLegacyReplays(db,actor){
 if(!(await siteAdminFor(db,actor)).isSiteAdmin)return {status:403,body:{error:'Site admin required'}};
 const before=await replayReadiness(db);
 if(before.invalid||before.scopeConflicts)return {status:409,body:{error:'Invalid or cross-season legacy records require review',...before}};
 if(!before.copyable)return {status:200,body:{saved:true,copied:0,...before}};
 // The SQL is fixed, with active-season, role, valid-record and no-overwrite
 // checks repeated at write time. Copy the original timestamp and exact JSON.
 const q="INSERT INTO league_replays(league_id,season_id,replay_id,replay_data,created_at) SELECT r.league_id,r.season_id,r.replay_id,r.replay_data,r.created_at FROM replays r"+active+" WHERE "+real+" AND "+missing+" AND ("+valid+") AND "+scope+" ORDER BY r.league_id,r.season_id,r.replay_id LIMIT 500 ON CONFLICT(league_id,replay_id) DO NOTHING";
 const audit="INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'replay_store_reconcile','Copied legacy-only replay records into canonical store',json_object('copied',changes()),NULL WHERE changes()>0 AND "+scope;
 const result=await db.batch([db.prepare(q).bind(actor),db.prepare(audit).bind(actor,actor)]);
 const copied=Number(result[0]?.meta?.changes||0);
 return {status:200,body:{saved:true,copied,...await replayReadiness(db)}};
}
export async function handleReplayReconciliation(req,env,ctx,getSession){
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','vary':'Cookie'}});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(req.headers.get('origin')!==new URL(req.url).origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(403,{error:'Invalid origin'});
 try{
  const s=await getSession(req,env,ctx),u=s?.user;
  if(!s?.session?.id||!u?.id||!await authorizedPilotAccount(env,u)||!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return reply(403,{error:'Site admin required'});
  const raw=await req.text();if(raw.length>2000)return reply(413,{error:'Request too large'});
  const body=JSON.parse(raw);if(body?.confirm!==true)return reply(400,{error:'Confirm reconciliation'});
  const r=await copyLegacyReplays(env.AUTH_DB,u.id);return reply(r.status,r.body);
 }catch{return reply(503,{error:'Replay reconciliation unavailable'});}
}
