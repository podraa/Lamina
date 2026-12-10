// Re-run a private Testing Hub bundle offline, with no network or production writes.
// Usage: node tools/review-private-parser-bundle.mjs bundle.json result.json 2.32 2.33
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parserFor,compareReplay} from './audit-replay-corpus.mjs';
import {reviewNonLuck} from '../public/js/services/lamina-parser-review.mjs';
const [input,output,baseVersion='2.32',candidateVersion='2.33']=process.argv.slice(2);
if(!input||!output)throw Error('Provide private bundle and output paths');
const bundle=JSON.parse(readFileSync(input,'utf8'));
if(bundle.version!==1||bundle.private!==true||!Array.isArray(bundle.records)||!Array.isArray(bundle.logs))throw Error('Expected private parser review bundle');
const baseline=parserFor(baseVersion),candidate=parserFor(candidateVersion);
const key=r=>r.replayId+'|'+r.logSha,approved=new Map(),seen=new Set(),seenIds=new Set(),seenHashes=new Set(),errors=[],records=[];
for(const r of bundle.records){
 if(r?.validated!==true||r.readOnly!==true||r.testOnly!==true||typeof r.replayId!=='string'||!/^[a-f0-9]{64}$/.test(r.logSha||''))continue;
 if(seenIds.has(r.replayId)||seenHashes.has(r.logSha))throw Error('Duplicate or conflicting compared replay identity');
 seenIds.add(r.replayId);seenHashes.add(r.logSha);approved.set(key(r),r);
}
for(const row of bundle.logs){
 const id=row?.replayId,hash=row?.logSha;
 if(typeof id!=='string'||!/^(?:uploaded-[a-f0-9]{64}|[a-z0-9]+(?:-[a-z0-9]+)*-\d+)$/i.test(id)||!approved.has(key(row))||seen.has(key(row)))throw Error('Unmatched or duplicate raw log');
 seen.add(key(row));
 try{
  const raw=row.raw;
  if(typeof raw?.log!=='string'||Buffer.byteLength(raw.log)>512*1024||!raw.log.includes('|win|')||createHash('sha256').update(raw.log).digest('hex')!==hash)throw Error('Invalid log');
  const comparison=compareReplay(raw,id,baseline,candidate);
  records.push({replayId:id,logSha:hash,validated:true,readOnly:true,testOnly:true,baselineVersion:baseline.version,baselineSha:baseline.sha,candidateVersion:candidate.version,candidateSha:candidate.sha,comparison});
 }catch{errors.push({replayId:id,error:'Offline parse or log validation failed'});}
}
const expectedCount=bundle.review?.expectedCount??approved.size,review=reviewNonLuck(records,{expectedCount});
const result={version:1,scope:'Private offline parser comparison; no production writes',review,errors,records};
writeFileSync(output,JSON.stringify(result)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({review,errors}));
if(!review.regressionPassed||errors.length||seen.size!==approved.size)process.exitCode=1;
