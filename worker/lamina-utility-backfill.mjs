// Site-admin only, additive historical sidecar writer. Never invokes an
// active parser, fixture mutation, roster mutation or achievement lifecycle.
import {siteAdminFor} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {readSeasonReplayInputs,fixtureStatRows} from './lamina-replay-facts.mjs';
import {auditUtility,matchesUtilityParticipants} from './lamina-utility-audit.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i,HEX=/^[a-f0-9]{64}$/;
const MAX_BYTES=512*1024,MAX_BATCH=4,encoder=new TextEncoder();
const scope="EXISTS(SELECT 1 FROM site_admins a WHERE a.user_id=? AND a.status='active' AND a.role IN ('admin','super_admin','superadmin'))";
const response=(status,body)=>({status,body});
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const sha=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(x)))).map(b=>b.toString(16).padStart(2,'0')).join('');
const tokenFor=(league,season,id)=>sha(JSON.stringify([league,season,id]));
const parse=x=>{try{return JSON.parse(x)}catch{return null}};
const real=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{4,179}$/.test(x);
const fetchReplay=async id=>(await import('./lamina-replay-import.mjs')).fetchReplay(id);
const redactId=x=>String(x||'').replace(/-[a-z0-9]{31}pw$/i,'');
const result=(token,status,detail={})=>({token,status,...detail});
export async function utilityBackfillPlan(db,actor,league,season){
 if(!(await siteAdminFor(db,actor)).isSiteAdmin)return response(403,{error:'Site admin required'});
 if(!UUID.test(league||'')||typeof season!=='string'||!season||season.length>100)return response(400,{error:'Select a valid league and season'});
 const active=await db.prepare("SELECT s.id AS seasonId,s.name AS seasonName,s.data AS seasonData,l.name AS leagueName FROM league_seasons s JOIN leagues l ON l.id=s.league_id WHERE s.league_id=? AND s.id=? AND s.status='active' AND l.status='active'").bind(league,season).first();
 if(!active)return response(409,{error:'Active season changed or is unavailable'});
 const inputs=await readSeasonReplayInputs(db,league,season);
 if(inputs.limited)return response(409,{error:'Replay or alias index exceeds the verification limit; no backfill permitted'});
 if(inputs.conflictCount)return response(409,{error:'Conflicting replay records must be reconciled before backfill'});
 const canonical=inputs.rows.filter(r=>r.source==='league_replays'),rows=fixtureStatRows(inputs.rows,inputs.aliases,active.seasonData).filter(r=>r.source==='league_replays');
 const entries=await Promise.all(rows.filter(row=>real(row.replayId)).map(async row=>{
  const record=parse(row.replayData);
  const present=record?.utilityEvidence!=null;
  return {token:await tokenFor(league,season,row.replayId),row,record,week:String(record?.week??'Unassigned').slice(0,80),status:present?'existing':'missing'};
 }));
 return response(200,{league,season,leagueName:active.leagueName,seasonName:active.seasonName,seasonData:active.seasonData,entries,excluded:canonical.length-entries.length,conflicts:inputs.conflictCount,legacyOnly:inputs.rows.length-canonical.length});
}
export function publicBackfillPlan(plan){
 const {entries,seasonData,...summary}=plan;return {...summary,entries:entries.map(({token,week,status})=>({token,week,status})),eligible:entries.length,missing:entries.filter(x=>x.status==='missing').length,existing:entries.filter(x=>x.status==='existing').length};
}
async function derive(entry,plan,loadRaw){
 const {token,row,record}=entry;
 if(entry.status==='existing')return result(token,'existing');
 let raw;
 try{raw=await loadRaw(row.replayId);}catch{return result(token,'unavailable',{reason:'replay_fetch_failed'});}
 // Independently match the returned ID, exact side assignments and winner.
 if(typeof raw?.id!=='string'||redactId(raw.id.toLowerCase())!==redactId(row.replayId)||!matchesUtilityParticipants(raw,record))return result(token,'rejected',{reason:'replay_identity_mismatch'});
 const audit=auditUtility(raw);
 if(!audit.ok)return result(token,'rejected',{reason:audit.reason});
 const sidecar=JSON.stringify(audit.evidence);
 if(encoder.encode(JSON.stringify({...record,utilityEvidence:audit.evidence})).length>MAX_BYTES)return result(token,'rejected',{reason:'storage_limit'});
 // The client never supplies derived evidence. The proof ties the preview
 // to the exact stored snapshot, raw log and computed evidence.
 const proof=await sha(JSON.stringify([plan.league,plan.season,token,await sha(plan.seasonData),await sha(row.replayData),await sha(raw.log),await sha(sidecar)]));
 return result(token,'ready',{proof,sidecar,counts:audit.counts,unallocated:audit.unallocated,checks:audit.checks});
}
async function save(db,actor,plan,entry,derived){
 const {row,token}=entry,sidecar=derived.sidecar,revision=crypto.randomUUID();
 // D1 statement change counts are not authoritative, and changes() can be
 // reset between statements. Use a guarded audit marker in the same atomic
 // batch; only a request which matched the exact original can create it.
 const predicate="league_id=? AND season_id=? AND replay_id=? AND replay_data=? AND (json_type(replay_data,'$.utilityEvidence') IS NULL OR json_type(replay_data,'$.utilityEvidence')='null') AND length(CAST(json_set(replay_data,'$.utilityEvidence',json(?)) AS BLOB))<=? AND EXISTS(SELECT 1 FROM league_seasons s JOIN leagues l ON l.id=s.league_id WHERE s.league_id=? AND s.id=? AND s.status='active' AND l.status='active' AND s.data=?) AND "+scope;
 const guard=[plan.league,plan.season,row.replayId,row.replayData,sidecar,MAX_BYTES,plan.league,plan.season,plan.seasonData,actor];
 const marker="EXISTS(SELECT 1 FROM admin_logs a WHERE a.league_id=? AND a.admin_id=? AND a.action_type='utility_evidence_backfill' AND json_extract(a.metadata,'$.revision')=?)";
 const markerArgs=[plan.league,actor,revision];
 const metadata=JSON.stringify({revision,seasonId:plan.season,replayToken:token,proof:derived.proof,counts:derived.counts,unallocated:derived.unallocated});
 const log=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'utility_evidence_backfill','Added audited utility evidence only',?,? FROM league_replays WHERE "+predicate).bind(actor,metadata,plan.league,...guard);
 const update=db.prepare("UPDATE league_replays SET replay_data=json_set(replay_data,'$.utilityEvidence',json(?)) WHERE "+predicate+" AND "+marker).bind(sidecar,...guard,...markerArgs);
 const verify=db.prepare("SELECT CASE WHEN "+marker+" THEN 1 ELSE 0 END AS matched, CASE WHEN "+marker+" AND EXISTS(SELECT 1 FROM league_replays WHERE league_id=? AND season_id=? AND replay_id=? AND replay_data=json_set(?,'$.utilityEvidence',json(?)) AND json_remove(replay_data,'$.utilityEvidence')=json_remove(?,'$.utilityEvidence')) THEN 1 ELSE 0 END AS verified").bind(...markerArgs,...markerArgs,plan.league,plan.season,row.replayId,row.replayData,sidecar,row.replayData);
 try{
  const writes=await db.batch([log,update,verify]),post=writes[2]?.results?.[0];
  if(Number(post?.verified)===1)return result(token,'saved',{counts:derived.counts,unallocated:derived.unallocated,checks:derived.checks,protectedFieldsVerified:true});
  return result(token,'conflict',{reason:Number(post?.matched)===0?'stored_replay_or_permissions_changed':'write_not_verified'});
 }catch{return result(token,'conflict',{reason:'write_transaction_failed'});}
}
export async function utilityBackfillBatch(db,actor,payload,{loadRaw=fetchReplay,writesEnabled=false}={}){
 const {league,season,action,items}=payload||{};
 if(!['audit','apply'].includes(action)||!Array.isArray(items)||!items.length||items.length>MAX_BATCH||new Set(items.map(x=>x?.token)).size!==items.length||items.some(x=>!HEX.test(x?.token||'')||(action==='apply'&&!HEX.test(x?.proof||''))))return response(400,{error:'Invalid bounded audit batch'});
 if(action==='apply'&&(!writesEnabled||payload.confirm!==true))return response(423,{error:'Utility writes disabled or not confirmed'});
 const planned=await utilityBackfillPlan(db,actor,league,season);if(planned.status!==200)return planned;
 const plan=planned.body,byToken=new Map(plan.entries.map(x=>[x.token,x]));
 if(items.some(x=>!byToken.has(x.token)))return response(409,{error:'Replay eligibility changed; refresh the plan'});
 const derived=await Promise.all(items.map(x=>derive(byToken.get(x.token),plan,loadRaw)));
 const results=[];
 for(let i=0;i<derived.length;i++){
  const d=derived[i],{sidecar,...publicResult}=d;
  if(action!=='apply'||d.status!=='ready'){results.push(publicResult);continue;}
  if(d.proof!==items[i].proof){results.push(result(d.token,'conflict',{reason:'preview_proof_changed'}));continue;}
  results.push(await save(db,actor,plan,byToken.get(d.token),d));
 }
 return response(200,{results,action,readOnly:action==='audit'});
}
async function boundedBody(req){
 const reader=req.body?.getReader();if(!reader)throw Error('missing request');
 let size=0,txt='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>6000){await reader.cancel();throw Error('too large');}txt+=decoder.decode(value,{stream:true});}return JSON.parse(txt+decoder.decode());}finally{reader.releaseLock();}
}
export async function handleUtilityBackfill(req,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_DB)return json(404,{error:'Not found'});
 if(!['GET','POST'].includes(req.method))return json(405,{error:'Method not allowed'});
 try{
  const s=await getSession(req,env,ctx),u=s?.user;
  if(!s?.session?.id||!u?.id||!await authorizedPilotAccount(env,u)||!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return json(403,{error:'Site admin required'});
  const {replayWritesEnabled}=await import('./lamina-replay-import.mjs');
  if(req.method==='GET'){
   const url=new URL(req.url),plan=await utilityBackfillPlan(env.AUTH_DB,u.id,url.searchParams.get('league'),url.searchParams.get('season'));
   return json(plan.status,plan.status===200?{...publicBackfillPlan(plan.body),writesEnabled:replayWritesEnabled(env)}:plan.body);
  }
  if(req.headers.get('origin')!==new URL(req.url).origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return json(403,{error:'Invalid origin or content type'});
  let payload;try{payload=await boundedBody(req);}catch{return json(400,{error:'Invalid or oversized request'});}
  const r=await utilityBackfillBatch(env.AUTH_DB,u.id,payload,{writesEnabled:replayWritesEnabled(env)});
  return json(r.status,r.body);
 }catch{return json(503,{error:'Utility backfill unavailable; no unverified write is reported'});}
}
