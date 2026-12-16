// Shared read-only/write path: execute the exact eligibility SELECT before
// a dry run, or the same SELECT as the atomic ledger insert in record mode.
export async function executeAwardProjection(db,{select,insert,conflict,args,dryRun=false}){
 if(dryRun){
  const row=await db.prepare('SELECT EXISTS('+select+') AS eligible').bind(...args).first();
  return Number(row?.eligible)===1;
 }
 const out=await db.prepare(insert+' '+select+' '+conflict).bind(...args).run();
 return Number(out?.meta?.changes??0)===1;
}
export function awardProjectionSummary(result){
 return {awardCount:result.awards.length,ruleCount:new Set(result.awards.map(a=>a.achievementId)).size,batchStatus:result.batchStatus||'unavailable',batchReason:result.batchReason||null,combatStatus:result.combatStatus||'unavailable',combatReason:result.combatReason||null};
}

 // Admin dry-run diagnostics only. Never include coach IDs, ledger keys,
 // replay credentials, raw logs, or raw parser records.
export function awardDiagnostic(result){
 return {status:result.status,reason:result.reason||null,...(result.status==='evaluated'?awardProjectionSummary(result):{}),awards:(result.awards||[]).map(a=>({id:a.achievementId,side:a.evidence?.side,turn:a.evidence?.turn??null,kind:a.evidence?.kind??null,value:typeof a.evidence?.value==='number'?a.evidence.value:null}))};
}
