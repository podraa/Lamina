// Local-only. Do not commit the private input or replay-level output.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
import vm from 'node:vm';
import {formatEvidence,auditRawActionChecks,referenceParalysis} from '../worker/lamina-luck-format.mjs';
const [path,version='2.36']=process.argv.slice(2);
if(!path||!/^2\.\d+$/.test(version))throw Error('Usage: node tools/audit-luck-private-corpus.mjs PRIVATE_EXPORT.json [parser-version]');
const source=readFileSync(new URL('../public/parser-v'+version+'.js',import.meta.url),'utf8');
const window={SBL:{}};vm.runInNewContext(source,{window});
const baseline={SBL:{}};vm.runInNewContext(readFileSync(new URL('../public/parser-v2.34.js',import.meta.url),'utf8'),{window:baseline});
const data=JSON.parse(readFileSync(path,'utf8')),hash=s=>createHash('sha256').update(s).digest('hex');
const records=new Map(data.records.map(r=>[r.replayId,r]));
const seen=new Set(),out={version,parserSha:hash(source),logs:0,formats:{},categories:{},byFormat:{},flinches:{baseline:0,candidate:0,changedBattles:0,scoreChangedBattles:0},failures:0,missing:0,hashMismatch:0,duplicate:0,limited:0,verified:0,protectedChanges:0,statusCountMismatches:0,actionCheckMismatches:0,profiles:{}};
for(const l of data.logs){
 if(seen.has(l.replayId)){out.duplicate++;continue;}seen.add(l.replayId);
 if(!records.has(l.replayId)){out.missing++;continue;}
 if(typeof l.raw?.log!=='string'||hash(l.raw.log)!==l.logSha||records.get(l.replayId).logSha!==l.logSha){out.hashMismatch++;continue;}
 try{
  const parsed=window.SBL.replays.parseLog(l.raw,l.replayId,{auditEvidence:true}),ledger=parsed.luckOpportunities;
  const old=baseline.SBL.replays.parseLog(l.raw,l.replayId,{auditEvidence:true});
  if(['mons','misc','winner','players'].some(k=>JSON.stringify(parsed[k])!==JSON.stringify(old[k])))out.protectedChanges++;
  if(!ledger?.enabled||!Array.isArray(ledger.rows)){out.missing++;continue;}
  out.logs++;out.formats[l.raw.formatid]=(out.formats[l.raw.formatid]||0)+1;out.limited+=Number(!!ledger.limited);
  for(const [kind,status] of [['paralysis','par'],['freeze','frz'],['sleep','slp']]){
   const raw=l.raw.log.split('\n').filter(line=>{const p=line.split('|');return p[1]==='cant'&&p[3]===status;}).length;
   const observed=ledger.rows.filter(r=>r.kind===kind&&['blocked','blocked-action-observed'].includes(r.outcome)).length;
   if(raw!==observed)out.statusCountMismatches++;
  }
  const countFlinches=x=>['p1','p2'].reduce((n,side)=>n+Number(x.luck?.[side]?.flinches||0),0);
  const f1=countFlinches(old),f2=countFlinches(parsed);
  out.flinches.baseline+=f1;out.flinches.candidate+=f2;out.flinches.changedBattles+=Number(f1!==f2);out.flinches.scoreChangedBattles+=Number(['p1','p2'].some(side=>old.luck?.[side]?.flinchLuck!==parsed.luck?.[side]?.flinchLuck));
  const evidence=formatEvidence(l.raw),profile=evidence.profile,actionAudit=auditRawActionChecks(l.raw.log,ledger.rows);
  out.actionCheckMismatches+=actionAudit.issues.length;
  const profileRow=out.profiles[profile]??={logs:0,referenceParalysis:referenceParalysis(profile),checks:{}};profileRow.logs++;
  for(const [kind,values] of Object.entries(actionAudit.counts)){const b=profileRow.checks[kind]??={};for(const [field,n] of Object.entries(values))b[field]=(b[field]||0)+n;}
  const review=reviewLuckOpportunities(ledger,{formatProfile:profile});out.verified+=review.verifiedCandidates;
  const format=out.byFormat[l.raw.formatid]??={logs:0,explicitChecks:{},candidates:{}};format.logs++;
  for(const row of review.rows){format.candidates[row.kind]=(format.candidates[row.kind]||0)+1;if(row.protocolCheck){const k=format.explicitChecks[row.kind]??={success:0,failure:0};k[row.protocolCheck.success?'success':'failure']++;}}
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
if(out.failures||out.missing||out.hashMismatch||out.duplicate||out.limited||out.protectedChanges||out.statusCountMismatches||out.actionCheckMismatches)process.exitCode=1;
