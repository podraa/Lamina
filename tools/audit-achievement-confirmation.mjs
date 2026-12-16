// Run the exact independent confirmation implementation against local private replay logs.
// Usage: node tools/audit-achievement-confirmation.mjs corpus.json reviewed-parser-audit.json
// Prints aggregate results only. Never commit the inputs.
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {confirmBatch,CONFIRMED_BATCH_IDS} from '../worker/lamina-achievement-confirmation.mjs';
const [p,a]=process.argv.slice(2);
if(!p||!a)throw Error('Supply private corpus and reviewed parser audit locally');
const c=JSON.parse(readFileSync(p)),aud=JSON.parse(readFileSync(a)),idx=new Map(),seen=new Set(),reasons={},counts=Object.fromEntries(CONFIRMED_BATCH_IDS.map(id=>[id,{battles:0,p1:0,p2:0}]));
for(const x of aud)if(x.validated&&x.candidateVersion==='2.39'){const key=JSON.stringify([x.replayId,x.logSha]);if(idx.has(key))throw Error('Duplicate audit evidence');idx.set(key,x);}
let eligible=0;
for(const r of c.logs){const key=JSON.stringify([r.replayId,r.logSha]);if(seen.has(key)||!idx.has(key)||createHash('sha256').update(r.raw.log).digest('hex')!==r.logSha)throw Error('Invalid corpus');seen.add(key);const result=confirmBatch(r.raw.log);if(!result.eligible){reasons[result.reason]=(reasons[result.reason]||0)+1;continue;}eligible++;const got=new Set();for(const x of result.matches){if(!counts[x.id]||!['p1','p2'].includes(x.side)||!Number.isFinite(x.value)||!Number.isInteger(x.turn)||x.turn<0)throw Error('Invalid match');const k=x.id+':'+x.side;if(got.has(k))throw Error('Duplicate match');got.add(k);counts[x.id][x.side]++;}for(const id of new Set(result.matches.map(x=>x.id)))counts[id].battles++;}
if(!seen.size)throw Error('Empty corpus');
console.log(JSON.stringify({replays:seen.size,eligible,withheld:seen.size-eligible,reasons,counts},null,2));
