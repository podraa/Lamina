// Offline review of Testing Hub exports, without production writes or raw-log retrieval.
// Approval file is optional; use only independently reviewed replay ruleset fingerprints.
import {formatEvidence,profileFromReplayId} from '../worker/lamina-luck-format.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
import {auditLuckBatch} from '../public/js/services/lamina-luck-acceptance.mjs';
import {auditSeasonScores} from '../worker/lamina-luck-season.mjs';
const [input,output,approvalPath,manifestPath]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node tools/review-luck-corpus.mjs <private-audit.json> <new-private-report.json> [private-approvals.json]');
const data=JSON.parse(readFileSync(input,'utf8')),records=Array.isArray(data)?data:data?.records;
if(!Array.isArray(records))throw Error('Expected audit array or records array');
const approvals=approvalPath?JSON.parse(readFileSync(approvalPath,'utf8')):{};
if(!approvals||typeof approvals!=='object'||Array.isArray(approvals))throw Error('Expected approval object');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const qualified=records.filter(r=>r?.validated===true&&r?.readOnly===true&&r?.testOnly===true);
const pairs=new Set(qualified.filter(r=>sha(r.baselineSha)&&sha(r.candidateSha)).map(r=>r.baselineSha+'|'+r.candidateSha));
if(pairs.size>1)throw Error('Mixed parser comparisons: export one exact baseline and candidate checksum pair');
const rawById=new Map((Array.isArray(data?.logs)?data.logs:[]).map(l=>[l.replayId,l]));
const byId=new Map(),byHash=new Map(),conflicts=new Set(),counts={replays:0,unavailable:0,duplicates:0,conflicts:0,limited:0,recorded:0,verified:0},categories={};
const seen=new Set(),reviews=[],sensitivity={},ordinal={},explicitChecks={};
for(const r of qualified){
 const id=r.replayId,hash=r.logSha;if(typeof id!=='string'||!sha(hash))continue;
 if(byId.has(id)&&byId.get(id)!==hash){conflicts.add(id);conflicts.add(byHash.get(byId.get(id)));} 
 if(byHash.has(hash)&&byHash.get(hash)!==id){conflicts.add(id);conflicts.add(byHash.get(hash));}
 byId.set(id,hash);byHash.set(hash,id);
}
for(const r of records){
 const id=typeof r?.replayId==='string'?r.replayId:typeof r?.id==='string'?r.id:null;
 const hash=typeof r?.logSha==='string'?r.logSha:null;
 if(!id||!sha(hash)||r.validated!==true||r.readOnly!==true||r.testOnly!==true||!sha(r.baselineSha)||!sha(r.candidateSha)){counts.unavailable++;continue;}
 if(conflicts.has(id)){counts.conflicts++;continue;}
 if(seen.has(id)||seen.has(hash)){counts.duplicates++;continue;}seen.add(id);seen.add(hash);counts.replays++;
 const raw=rawById.get(id),formatProfile=raw?.logSha===hash&&raw.raw?formatEvidence(raw.raw).profile:profileFromReplayId(id);
 const review=reviewLuckOpportunities(r.comparison?.evidence?.luckOpportunities,{formatProfile,rulesetFingerprint:approvals.replayFingerprints?.[id]??null,approvedRulesets:approvals.approvedStandardParalysis??[],approvedChampionsParalysis:approvals.approvedChampionsParalysis??[],reviewedGroups:approvals.reviewedGroupsByLogSha?.[hash]??[],approvedMechanicsRulesets:approvals.approvedStandardMechanics??[],replaySha:hash,candidateSha:r.candidateSha,reviewedEvents:approvals.reviewedEventsByLogSha?.[hash]??[]});
 reviews.push({logSha:hash,candidateSha:r.candidateSha,review});
 if(!review.available){counts.unavailable++;continue;}
 if(review.limited)counts.limited++;
 counts.recorded+=review.recordedCandidates;counts.verified+=review.verifiedCandidates;
 for(const [k,b] of Object.entries(review.explicitChecks||{})){const t=explicitChecks[k]??={};for(const [field,n] of Object.entries(b))t[field]=(t[field]||0)+n;}
 for(const [k,b] of Object.entries(review.ordinal||{})){const t=ordinal[k]??={};for(const [field,n] of Object.entries(b))t[field]=(t[field]||0)+n;}
 for(const [k,b] of Object.entries(review.sensitivity||{})){const t=sensitivity[k]??={};for(const [field,n] of Object.entries(b))t[field]=(t[field]||0)+n;}
 for(const [k,b] of Object.entries(review.counts)){const t=categories[k]??={};for(const [status,n] of Object.entries(b))t[status]=(t[status]||0)+n;}
}
const manifest=manifestPath?JSON.parse(readFileSync(manifestPath,'utf8')):null;
const acceptance=auditLuckBatch(records,{expectedCount:Number.isSafeInteger(data?.expectedCount)?data.expectedCount:null});
const season=manifest?auditSeasonScores(reviews,manifest):null;
const report={version:6,acceptance,season,sensitivity,ordinal,explicitChecks,parserComparison:pairs.size===1?[...pairs][0].split('|'):null,scope:'offline recorded candidates only; no rankings',counts,categories,recordedCoverage:counts.recorded?counts.verified/counts.recorded:null};
writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});console.log(JSON.stringify(report));
