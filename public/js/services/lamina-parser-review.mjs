// Independent non-luck audit, no production mutations or probability scoring.
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const valid=r=>r?.validated===true&&r.readOnly===true&&r.testOnly===true&&sha(r.logSha)&&sha(r.baselineSha)&&sha(r.candidateSha)&&typeof r.replayId==='string';
export function reviewNonLuck(records,{expectedCount=null}={}){
 const counts={records:0,matched:0,duplicates:0,conflicts:0,failed:0,coreChanges:0,invariantFailures:0,invalidHp:0,unknownHp:0,unknownDamageGroups:0,unknownDamageEvents:0,unknownRecoveryGroups:0,unknownRecoveryEvents:0,identityWarnings:0,limitedAbilityEvidence:0,missingEvidence:0};
 const seen=new Set(),hashes=new Set(),pairs=new Set(),cases=[],blockers=[];
 for(const r of records||[]){
  counts.records++;if(!valid(r)){counts.failed++;continue;}
  if(seen.has(r.replayId)||hashes.has(r.logSha)){counts.duplicates++;continue;}
  seen.add(r.replayId);hashes.add(r.logSha);pairs.add(r.baselineSha+'|'+r.candidateSha);counts.matched++;
  const c=r.comparison,e=c?.evidence,flow=e?.hpFlow,reasons=[];
  if(!c||!Array.isArray(c.changes)||!Array.isArray(c.candidate?.issues)||!Number.isSafeInteger(c.candidate?.attribution?.invalidHpEvents)||!Array.isArray(flow?.rows)||!Number.isSafeInteger(flow?.unknownEvents)||!Array.isArray(e?.abilityEvidence?.events)){counts.missingEvidence++;reasons.push('Missing required evidence');}
  if(c?.changes?.length){counts.coreChanges+=c.changes.length;reasons.push('Core statistic change');}
  if(c?.candidate?.issues?.length){counts.invariantFailures+=c.candidate.issues.length;reasons.push('Invariant failure');}
  counts.invalidHp+=c?.candidate?.attribution?.invalidHpEvents||0;counts.unknownHp+=flow?.unknownEvents||0;
  if(c?.candidate?.attribution?.invalidHpEvents||flow?.unknownEvents)reasons.push('HP accounting warning');
  for(const row of flow?.rows||[]){
   if(!Number.isFinite(row.amount)||row.amount<=0||!Number.isSafeInteger(row.events)||row.events<1||!row.target||!['p1','p2'].includes(row.targetSide)||!['damage','healing'].includes(row.direction)||((row.source==null)!==(row.sourceSide==null))||(row.source!=null&&!['p1','p2'].includes(row.sourceSide))){counts.invariantFailures++;reasons.push('Invalid HP-flow row');continue;}
   if(row.source==null){if(row.direction==='damage'){counts.unknownDamageGroups++;counts.unknownDamageEvents+=row.events;}else{counts.unknownRecoveryGroups++;counts.unknownRecoveryEvents+=row.events;}reasons.push('Unknown '+row.direction+' source');}
  }
  const warnings=(c?.candidate?.warnings||[]).filter(w=>/illusion|transform|identity|form/i.test(w.code||''));
  if(warnings.length){counts.identityWarnings+=warnings.length;reasons.push('Identity/form evidence to review');}
  if(e?.abilityEvidence?.limited){counts.limitedAbilityEvidence++;reasons.push('Ability evidence truncated');}
  if(e?.faintReview?.issues?.length||e?.faintReview?.counts?.possibleMissedCredit||e?.faintReview?.counts?.needsReview)reasons.push('Faint provenance to review');
  if(reasons.length)cases.push({replayId:r.replayId,logSha:r.logSha,reasons:[...new Set(reasons)]});
 }
 if(pairs.size!==1)blockers.push('Expected one exact parser checksum pair');
 if(expectedCount!==null&&counts.matched!==expectedCount)blockers.push('Incomplete corpus');
 for(const k of ['failed','duplicates','coreChanges','invariantFailures','invalidHp','unknownHp','missingEvidence','limitedAbilityEvidence'])if(counts[k])blockers.push(k+': '+counts[k]);
 return {version:1,scope:'Non-luck regression and evidence review, not independent ground truth',expectedCount,counts,blockers,regressionPassed:!blockers.length,cases};
}
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('');
// Only exact compared logs, fetched by existing site-admin authorized path.
// Never copy replay access tokens, source URLs, account data, or arbitrary raw metadata.
export async function makePrivateReviewBundle(records,obtain,{expectedCount=null,onProgress=()=>{}}={}){
 const review=reviewNonLuck(records,{expectedCount});
 const logs=[],unavailable=[],seen=new Set();
 for(const r of records||[]){
  if(!valid(r)||seen.has(r.replayId))continue;seen.add(r.replayId);
  const id=r.replayId;
  try{
   if(!/^(?:uploaded-[a-f0-9]{64}|[a-z0-9]+(?:-[a-z0-9]+)*-\d+)$/i.test(id))throw Error('Noncanonical replay ID');
   const item=await obtain(r),raw=item?.raw;
   if(typeof raw?.log!=='string'||new TextEncoder().encode(raw.log).length>512*1024||!raw.log.includes('|win|')||await digest(raw.log)!==r.logSha)throw Error('Log unavailable or checksum mismatch');
   logs.push({replayId:id,logSha:r.logSha,raw:{log:raw.log,format:typeof raw.format==='string'?raw.format:'',formatid:typeof raw.formatid==='string'?raw.formatid:''}});
  }catch{unavailable.push({replayId:id.replace(/-[a-z0-9]{31}pw$/i,''),reason:'Unable to verify exact compared log'});}
  onProgress(logs.length+unavailable.length,review.counts.matched);
 }
 return {version:1,private:true,scope:'Private raw replay review; includes player names and original battle logs',review,records,logs,unavailable};
}
