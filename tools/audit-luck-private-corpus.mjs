// Local-only. Do not commit the private input or replay-level output.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
import vm from 'node:vm';
const [path,version='2.35']=process.argv.slice(2);
if(!path||!/^2\.\d+$/.test(version))throw Error('Usage: node tools/audit-luck-private-corpus.mjs PRIVATE_EXPORT.json [parser-version]');
const source=readFileSync(new URL('../public/parser-v'+version+'.js',import.meta.url),'utf8');
const window={SBL:{}};vm.runInNewContext(source,{window});
const data=JSON.parse(readFileSync(path,'utf8')),hash=s=>createHash('sha256').update(s).digest('hex');
const records=new Map(data.records.map(r=>[r.replayId,r]));
const seen=new Set(),out={version,parserSha:hash(source),logs:0,formats:{},categories:{},failures:0,missing:0,hashMismatch:0,duplicate:0,limited:0,verified:0};
for(const l of data.logs){
 if(seen.has(l.replayId)){out.duplicate++;continue;}seen.add(l.replayId);
 if(!records.has(l.replayId)){out.missing++;continue;}
 if(typeof l.raw?.log!=='string'||hash(l.raw.log)!==l.logSha||records.get(l.replayId).logSha!==l.logSha){out.hashMismatch++;continue;}
 try{
  const parsed=window.SBL.replays.parseLog(l.raw,l.replayId,{auditEvidence:true}),ledger=parsed.luckOpportunities;
  if(!ledger?.enabled||!Array.isArray(ledger.rows)){out.missing++;continue;}
  out.logs++;out.formats[l.raw.formatid]=(out.formats[l.raw.formatid]||0)+1;out.limited+=Number(!!ledger.limited);
  const review=reviewLuckOpportunities(ledger);out.verified+=review.verifiedCandidates;
  for(const row of review.rows){const b=out.categories[row.kind]??={total:0,conditional:0,unresolved:0,deterministic:0,notReached:0,explicitSuccess:0,explicitFailure:0};b.total++;
   if(row.classification==='conditional')b.conditional++;
   if(row.classification==='unresolved')b.unresolved++;
   if(row.classification==='deterministic-observed')b.deterministic++;
   if(row.classification==='not-reached')b.notReached++;
   if(row.protocolCheck)b[row.protocolCheck.success?'explicitSuccess':'explicitFailure']++;
  }
 }catch{out.failures++;}
}
out.missing+=data.records.filter(r=>!seen.has(r.replayId)).length;
console.log(JSON.stringify(out,null,2));
if(out.failures||out.missing||out.hashMismatch||out.duplicate||out.limited)process.exitCode=1;
