// Local-only audit. Supply a private parser-review export; prints aggregate counts only.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {auditUtility,utilityParticipants} from '../worker/lamina-utility-audit.mjs';
const path=process.argv[2];
if(!path){console.error('Usage: node tools/audit-utility-sidecar-corpus.mjs PRIVATE_EXPORT.json');process.exit(1);}
const input=JSON.parse(readFileSync(path,'utf8'));
const records=new Map(input.records.map(r=>[r.replayId,r])),seen=new Set(),totals={},unallocated={},reasons={};let ok=0,checks=0;
const fail=reason=>{reasons[reason]=(reasons[reason]||0)+1;};
for(const l of input.logs){
 if(seen.has(l.replayId)){fail('duplicate_log');continue;}seen.add(l.replayId);
 if(typeof l.raw?.log!=='string'||createHash('sha256').update(l.raw.log).digest('hex')!==l.logSha||records.get(l.replayId)?.logSha!==l.logSha){fail('log_checksum_mismatch');continue;}
 if(!utilityParticipants(l.raw)){fail('ambiguous_participants');continue;}
 const a=auditUtility(l.raw);if(!a.ok){fail(a.reason);continue;}
 ok++;checks+=a.checks;
 for(const [k,n] of Object.entries(a.counts)){totals[k]=(totals[k]||0)+n;unallocated[k]=(unallocated[k]||0)+a.unallocated[k];}
}
if(records.size!==input.records.length||seen.size!==records.size)fail('corpus_size_mismatch');
console.log(JSON.stringify({records:input.records.length,logs:input.logs.length,ok,checks,totals,unallocated,reasons},null,2));
if(ok!==records.size||Object.keys(reasons).length)process.exitCode=1;
