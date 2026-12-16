// Called only after an authenticated replay mutation has committed. The
// achievement writer independently re-verifies the current official source.
// A failed award refresh must never roll back or misreport a saved replay.
export function changedReplayIds(payload,result){
 if(!result||result.status<200||result.status>=300)return [];
 const body=result.body;
 if(payload?.action==='reprocess-batch'){
  if(body?.batch!==true||!Array.isArray(body.results))return [];
  const selected=new Set((payload.items||[]).map(x=>x.replayId));
  return [...new Set(body.results.filter(r=>r.saved===true&&r.status>=200&&r.status<300&&!r.deleted&&!r.skipped&&selected.has(r.replayId)).map(r=>r.replayId))].slice(0,3);
 }
 if(body?.saved!==true||body.deleted===true)return [];
 if(['set-replay-week','reprocess-replay'].includes(payload?.action))return typeof payload.replayId==='string'?[payload.replayId]:[];
 if(payload?.action&&payload.action!=='import-replay')return [];
 return result.status===201&&typeof body.replayId==='string'?[body.replayId]:[];
}

export async function refreshReplayAchievements(db,leagueId,ids,{record=null,logger=console}={}){
 if(!ids.length)return [];
 // Deployment is deliberately safe before the award table is installed.
 try{await db.prepare('SELECT 1 AS ready FROM battle_achievement_evaluations LIMIT 1').bind().first();}
 catch(e){
  if(/no such table: battle_achievement_evaluations/i.test(String(e?.message)))return ids.map(()=>({status:'storage-not-ready'}));
  logger.warn('[Lamina achievement refresh] Storage unavailable');
  return ids.map(()=>({status:'storage-unavailable'}));
 }
 if(!record)record=(await import('./lamina-battle-achievements.mjs')).recordCurrentBattleAwards;
 const outcomes=[];
 for(const id of ids){
  try{
   const result=await record(db,leagueId,id);
   outcomes.push(result.status===200&&result.body?.saved===true?{status:'recorded',awardCount:result.body.awardCount}:{status:'unresolved',code:result.status});
  }catch{outcomes.push({status:'unresolved',code:503});}
 }
 // Never log replay IDs, raw errors or access tokens.
 const unresolved=outcomes.filter(x=>x.status!=='recorded').length;
 if(unresolved)logger.warn('[Lamina achievement refresh] Unresolved awards: '+unresolved+' of '+ids.length);
 return outcomes;
}

export async function afterReplayMutation(db,leagueId,payload,result,ctx,{refresh=refreshReplayAchievements}={}){
 const ids=changedReplayIds(payload,result);
 if(!ids.length)return result;
 const job=Promise.resolve().then(()=>refresh(db,leagueId,ids)).catch(()=>{console.warn('[Lamina achievement refresh] Unexpected failure');return ids.map(()=>({status:'unresolved',code:503}));});
 // Cloudflare retains the task after the response, so slow Showdown retrieval
 // cannot make a successful replay import appear to have failed. The admin
 // bulk recorder remains the reconciliation path for any unresolved job.
 if(typeof ctx?.waitUntil==='function'){
  try{ctx.waitUntil(job);return {...result,body:{...result.body,achievementRefresh:{status:'scheduled',replays:ids.length}}};}
  catch{/* If scheduling is unavailable, return the actual outcome below. */}
 }
 const outcomes=await job;
 return {...result,body:{...result.body,achievementRefresh:{status:outcomes.every(x=>x.status==='recorded')?'recorded':'unresolved',replays:ids.length,outcomes}}};
}
