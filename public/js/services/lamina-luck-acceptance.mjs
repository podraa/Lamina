// Read-only regression acceptance report shared by the Testing Hub and offline audit.
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const protectedFields=new Set(['killLog','deathLog','assistLog','hpFlow','teamRoster','moves','moveDamage','items','confirmedItems','inferredItems','itemEvidence']);
const categories=['accuracy','critical','secondary','paralysis','confusion','protect','sleep','freeze','multihit'];
export function auditLuckBatch(records,{expectedCount=null,minimumCorpus=138}={}){
 if(!Array.isArray(records)||!Number.isSafeInteger(minimumCorpus)||minimumCorpus<1||expectedCount!==null&&(!Number.isSafeInteger(expectedCount)||expectedCount<0))throw Error('Invalid corpus audit input');
 const pairs=new Set(),ids=new Map(),hashes=new Map(),conflict=new Set(),accepted=[],seen=new Set();
 const totals={submitted:records.length,failed:0,duplicates:0,conflicts:0,compared:0,invariantFailures:0,protectedChanges:0,missingEvidence:0,limited:0,invalidLedger:0};
 const observations=Object.fromEntries(categories.map(k=>[k,0])),outcomes={},profiles={};
 const valid=r=>r?.validated===true&&r.readOnly===true&&r.testOnly===true&&typeof r.replayId==='string'&&r.replayId.length>0&&sha(r.logSha)&&sha(r.baselineSha)&&sha(r.candidateSha);
 for(const r of records){if(!valid(r))continue;pairs.add(r.baselineSha+'|'+r.candidateSha);
  const prev=ids.get(r.replayId),other=hashes.get(r.logSha);
  if(prev&&prev!==r.logSha)conflict.add(r.replayId);
  if(other&&other!==r.replayId){conflict.add(other);conflict.add(r.replayId);}
  ids.set(r.replayId,r.logSha);hashes.set(r.logSha,r.replayId);
 }
 for(const r of records){
  if(!valid(r)){totals.failed++;continue;}
  if(conflict.has(r.replayId)){totals.conflicts++;continue;}
  if(seen.has(r.logSha)){totals.duplicates++;continue;}seen.add(r.logSha);totals.compared++;
  const c=r.comparison,issues=c?.candidate?.issues;
  const invariantBad=!Array.isArray(issues)||issues.length>0||Number(c?.candidate?.attribution?.invalidHpEvents||0)>0;
  if(invariantBad)totals.invariantFailures++;
  const protectedBad=!Array.isArray(c?.changes)||c.changes.length>0||!Array.isArray(c?.sections)||c.sections.some(x=>protectedFields.has(x?.section)||protectedFields.has(x?.field));
  if(protectedBad)totals.protectedChanges++;
  const l=c?.evidence?.luckOpportunities;
  if(!l||l.version!==4||l.enabled!==true||!Array.isArray(l.rows)){totals.missingEvidence++;continue;}
  if(l.limited===true)totals.limited++;
  const counts=l.counts||{},local={};let validLedger=true;
  for(const row of l.rows){if(!categories.includes(row?.kind)||typeof row.outcome!=='string'||!row.outcome){validLedger=false;continue;}const k=row.kind+'|'+row.outcome;local[k]=(local[k]||0)+1;}
  for(const k of categories){
    const n=counts[k],actual=l.rows.filter(x=>x?.kind===k).length;
    if(!Number.isSafeInteger(n)||n<0||actual>n||l.limited!==true&&actual!==n){validLedger=false;continue;}
  }
  const declared=l.outcomes||{};for(const [k,n] of Object.entries(declared))if(!Number.isSafeInteger(n)||n<0||!categories.includes(k.split('|')[0])||(local[k]||0)>n||l.limited!==true&&(local[k]||0)!==n)validLedger=false;
  for(const [k,n] of Object.entries(local))if(!Number.isSafeInteger(declared[k])||declared[k]<n)validLedger=false;
  for(const k of categories)if(Object.entries(declared).filter(([key])=>key.startsWith(k+'|')).reduce((n,[,v])=>n+v,0)!==counts[k])validLedger=false;
  if(!validLedger){totals.invalidLedger++;continue;}
  // Format is candidate evidence, not a historical ruleset approval.
  const profile=['standard-gen9','champions-gen9'].includes(l.referenceProfile)?l.referenceProfile:'unknown';
  const group=profiles[profile]??={replays:0,observations:0,paralysis:{acted:0,blocked:0,unresolved:0,referenceActProbability:profile==='standard-gen9'?.75:profile==='champions-gen9'?.875:null}};
  group.replays++;group.observations+=l.rows.length;
  for(const row of l.rows.filter(x=>x.kind==='paralysis')){
   const c=row.context||{},p=group.paralysis.referenceActProbability;
   const validReference=p!==null&&row.probability===p&&row.probabilityKind===(profile==='standard-gen9'?'gen9-standard-assumption':'champions-reference-only');
   if(validReference&&row.outcome==='blocked'&&c.checkEvidence==='explicit-paralysis-cant')group.paralysis.blocked++;
   else if(validReference&&row.outcome==='acted'&&c.checkEvidence==='ordinary-move-while-paralyzed'&&c.actionStatus==='par')group.paralysis.acted++;
   else group.paralysis.unresolved++;
  }
  for(const k of categories)observations[k]+=counts[k];
  for(const [k,n] of Object.entries(declared))outcomes[k]=(outcomes[k]||0)+n;
  if(!invariantBad&&!protectedBad&&l.limited!==true)accepted.push(r.logSha);
 }
 const blockers=[];
 if(pairs.size!==1)blockers.push('One exact parser checksum pair required');
 if(expectedCount===null)blockers.push('Expected corpus size not established');
 else if(totals.compared!==expectedCount)blockers.push('Incomplete or inconsistent corpus');
 if(totals.compared<minimumCorpus)blockers.push('Minimum corpus not reached');
 for(const k of ['failed','duplicates','conflicts','invariantFailures','protectedChanges','missingEvidence','limited','invalidLedger'])if(totals[k])blockers.push(k+': '+totals[k]);
 return {version:1,expectedCount,minimumCorpus,totals,observations,outcomes,profiles,parserComparison:pairs.size===1?[...pairs][0].split('|'):null,accepted:accepted.length,regressionPassed:blockers.length===0,blockers,scope:'candidate observations and regression only; no eligibility or probability approval',rankable:false};
}
