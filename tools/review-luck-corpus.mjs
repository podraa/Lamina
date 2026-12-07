// Offline review of Testing Hub exports, without production writes or raw-log retrieval.
// Approval file is optional; use only independently reviewed replay ruleset fingerprints.
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
const [input,output,approvalPath]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node tools/review-luck-corpus.mjs <private-audit.json> <new-private-report.json> [private-approvals.json]');
const data=JSON.parse(readFileSync(input,'utf8')),records=Array.isArray(data)?data:data?.records;
if(!Array.isArray(records))throw Error('Expected audit array or records array');
const approvals=approvalPath?JSON.parse(readFileSync(approvalPath,'utf8')):{};
if(!approvals||typeof approvals!=='object'||Array.isArray(approvals))throw Error('Expected approval object');
const seen=new Set(),counts={replays:0,unavailable:0,duplicates:0,limited:0,recorded:0,verified:0},categories={};
for(const r of records){
 const id=typeof r?.replayId==='string'?r.replayId:typeof r?.id==='string'?r.id:null;
 const hash=typeof r?.logSha==='string'?r.logSha:null;
 if(!id||!hash||r.validated!==true){counts.unavailable++;continue;}
 if(seen.has(id)||seen.has(hash)){counts.duplicates++;continue;}seen.add(id);seen.add(hash);counts.replays++;
 const review=reviewLuckOpportunities(r.comparison?.evidence?.luckOpportunities,{rulesetFingerprint:approvals.replayFingerprints?.[id]??null,approvedRulesets:approvals.approvedStandardParalysis??[],approvedMechanicsRulesets:approvals.approvedStandardMechanics??[],replaySha:hash,reviewedEvents:approvals.reviewedEventsByLogSha?.[hash]??[]});
 if(!review.available){counts.unavailable++;continue;}
 if(review.limited)counts.limited++;
 counts.recorded+=review.recordedCandidates;counts.verified+=review.verifiedCandidates;
 for(const [k,b] of Object.entries(review.counts)){const t=categories[k]??={};for(const [status,n] of Object.entries(b))t[status]=(t[status]||0)+n;}
}
const report={version:1,scope:'offline recorded candidates only; no rankings',counts,categories,recordedCoverage:counts.recorded?counts.verified/counts.recorded:null};
writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});console.log(JSON.stringify(report));
