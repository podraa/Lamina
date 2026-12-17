// Local-only. Do not commit the private input or replay-level output.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
import vm from 'node:vm';
import {referenceActionDiagnostic} from '../worker/lamina-luck-reference-actions.mjs';
import {resolveStandardProbability} from '../worker/lamina-luck-mechanics.mjs';
import {scanStatusEpisodes,referenceMoveOverride,referenceHitDistribution} from '../worker/lamina-luck-reference.mjs';
import {formatEvidence,auditRawActionChecks,referenceParalysis} from '../worker/lamina-luck-format.mjs';
const [path,version='2.41']=process.argv.slice(2);
if(!path||!/^2\.\d+$/.test(version))throw Error('Usage: node tools/audit-luck-private-corpus.mjs PRIVATE_EXPORT.json [parser-version]');
const source=readFileSync(new URL('../public/parser-v'+version+'.js',import.meta.url),'utf8');
const window={SBL:{}};vm.runInNewContext(source,{window});
const baseline={SBL:{}};vm.runInNewContext(readFileSync(new URL('../public/parser-v2.40.js',import.meta.url),'utf8'),{window:baseline});
const data=JSON.parse(readFileSync(path,'utf8')),hash=s=>createHash('sha256').update(s).digest('hex');
if(!Array.isArray(data.records)||!Array.isArray(data.logs)||data.records.length<148||data.records.length!==data.logs.length||new Set(data.records.map(r=>r.replayId)).size!==data.records.length)throw Error('Expected at least 148 unique paired records and logs');
const records=new Map(data.records.map(r=>[r.replayId,r]));
const seen=new Set(),out={version,parserSha:hash(source),logs:0,formats:{},categories:{},byFormat:{},flinches:{baseline:0,candidate:0,changedBattles:0,scoreChangedBattles:0},failures:0,missing:0,hashMismatch:0,duplicate:0,limited:0,verified:0,protectedChanges:0,statusCountMismatches:0,actionCheckMismatches:0,profiles:{},episodes:{},championsOverrides:{},contextCoverage:{},hitModels:{},probabilitySensitivity:{},conditionalActionDiagnostics:{}};
for(const l of data.logs){
 if(seen.has(l.replayId)){out.duplicate++;continue;}seen.add(l.replayId);
 if(!records.has(l.replayId)){out.missing++;continue;}
 if(typeof l.raw?.log!=='string'||hash(l.raw.log)!==l.logSha||records.get(l.replayId).logSha!==l.logSha){out.hashMismatch++;continue;}
 try{
  const parsed=window.SBL.replays.parseLog(l.raw,l.replayId,{auditEvidence:true}),ledger=parsed.luckOpportunities;
  const old=baseline.SBL.replays.parseLog(l.raw,l.replayId,{auditEvidence:true});
  if(['mons','misc','winner','players','teamRoster','hpFlow','attribution'].some(k=>JSON.stringify(parsed[k])!==JSON.stringify(old[k])))out.protectedChanges++;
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
  for(const e of scanStatusEpisodes(l.raw.log,profile)){const key=profile+'|'+e.kind,b=out.episodes[key]??={episodes:0,checks:0,terminations:{},referenceChecks:0,contradictions:0};b.episodes++;b.checks+=e.checks;b.terminations[e.termination]=(b.terminations[e.termination]||0)+1;for(const c of e.checkReferences){if(c.p!==null)b.referenceChecks++;if(c.p===1&&!c.success)b.contradictions++;}}
  for(const row of ledger.rows){const c=row.context||{},override=referenceMoveOverride(row,profile);if(override){const k=row.kind+'|'+row.move,b=out.championsOverrides[k]??={observations:0,reference:override};b.observations++;}
   if(['accuracy','critical','secondary'].includes(row.kind)){const k=profile+'|'+row.kind,b=out.contextCoverage[k]??={total:0,allFourKnown:0,missingSourceAbility:0,missingTargetAbility:0,missingSourceItem:0,missingTargetItem:0};b.total++;for(const [field,counter] of [['sourceAbility','missingSourceAbility'],['targetAbility','missingTargetAbility'],['sourceItem','missingSourceItem'],['targetItem','missingTargetItem']])if(!c[field])b[counter]++;if(['sourceAbility','targetAbility','sourceItem','targetItem'].every(f=>!!c[f]))b.allFourKnown++;}
   if(row.kind==='multihit'){const k=profile,b=out.hitModels[k]??={observations:0,variableReferenceAvailable:0};b.observations++;if(referenceHitDistribution(profile,'ordinary')&&['armthrust','barrage','bonerush','bulletseed','cometpunch','doubleslap','furyswipes','furyattack','iciclespear','pinmissile','rockblast','scaleshot','spikecannon','tailslap','watershuriken'].includes(String(row.move||'').toLowerCase().replace(/[^a-z0-9]/g,'')))b.variableReferenceAvailable++;}
  }
  const review=reviewLuckOpportunities(ledger,{formatProfile:profile});out.verified+=review.verifiedCandidates;
  const diag=referenceActionDiagnostic(l.raw,ledger);
  for(const [kind,d] of Object.entries(diag.categories||{})){
   const key=profile+'|'+kind,b=out.conditionalActionDiagnostics[key]??={battles:0,checks:0,rejectedBattles:0,mirroredResidualError:0};
   if(!d.available){b.rejectedBattles++;continue;}
   b.battles++;b.checks+=d.checks;b.mirroredResidualError+=Math.abs(d.teams.p1.net+d.teams.p2.net);
  }
  for(const row of review.rows){
   if(!['accuracy','critical','secondary'].includes(row.kind))continue;
   const key=profile+'|'+row.kind,b=out.probabilitySensitivity[key]??={total:0,modelStable:0,partialStable:0,sensitive:0,unavailable:0,stableRandom:0,stableDeterministic:0,knownKernelRandom:0};
   b.total++;const q=row.sensitivity;
   if(q?.status==='stable-in-model'){b.modelStable++;const p=q.modeledProbabilityRange[0];if(p===0||p===1)b.stableDeterministic++;else b.stableRandom++;}
   else if(q?.status==='partial-stable')b.partialStable++;
   else if(q?.status==='sensitive')b.sensitive++;
   else b.unavailable++;
   if(profile==='standard-gen9'){const p=resolveStandardProbability(ledger.rows[Number(row.id)]).probability;if(p!==null&&p>0&&p<1)b.knownKernelRandom++;}
  }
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
