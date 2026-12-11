// Candidate-only probability review. No format is approved by default.
// Approval is an explicit offline reviewer decision, never inferred from a tier label.
import {scoreVerifiedRolls} from './lamina-luck-score.mjs';
import {resolveStandardProbability} from './lamina-luck-mechanics.mjs';
import {analyzeLuckSensitivity,summarizeSensitivity} from './lamina-luck-sensitivity.mjs';
import {resolveStatusRoll} from './lamina-luck-status.mjs';
import {reviewOrdinalObservation,summarizeOrdinal} from './lamina-luck-distributions.mjs';
import {explicitCheck,inspectExplicitChecks} from './lamina-luck-explicit.mjs';
import {referenceMoveOverride} from './lamina-luck-reference.mjs';
import {referenceParalysis} from './lamina-luck-format.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const validProbability=x=>finite(x)&&x>=0&&x<=1;
const participant=x=>x&&['p1','p2'].includes(x.side)&&typeof x.pokemon==='string'&&x.pokemon.trim();
const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const rulesetId=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const kinds=new Set(['accuracy','critical','secondary','paralysis','confusion','protect','sleep','freeze','multihit']);
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
export function reviewLuckOpportunities(ledger,{rulesetFingerprint=null,approvedRulesets=[],minimumVariance=5,approvedMechanicsRulesets=[],reviewedEvents=[],replaySha=null,candidateSha=null,approvedChampionsParalysis=[],reviewedGroups=[],formatProfile=ledger?.referenceProfile??'standard-gen9'}={}){
 const standard=formatProfile==='standard-gen9',par=referenceParalysis(formatProfile),profileBound=typeof ledger?.referenceProfile==='string';
 if(profileBound&&ledger.referenceProfile!==formatProfile)throw Error('Candidate format profile mismatch');
 if(!Array.isArray(approvedChampionsParalysis)||approvedChampionsParalysis.some(x=>!rulesetId(x))||!Array.isArray(reviewedGroups))throw Error('Invalid category review configuration');
 if(!Array.isArray(approvedRulesets)||approvedRulesets.some(x=>!rulesetId(x)))throw Error('Expected approved SHA-256 ruleset fingerprints');
 const approved=standard&&rulesetId(rulesetFingerprint)&&approvedRulesets.includes(rulesetFingerprint);
 if(!Array.isArray(approvedMechanicsRulesets)||approvedMechanicsRulesets.some(x=>!rulesetId(x))||!Array.isArray(reviewedEvents))throw Error('Invalid mechanic review configuration');
 const championsApproved=formatProfile==='champions-gen9'&&rulesetId(rulesetFingerprint)&&approvedChampionsParalysis.includes(rulesetFingerprint);
 const mechanicsApproved=standard&&rulesetId(rulesetFingerprint)&&approvedMechanicsRulesets.includes(rulesetFingerprint)&&rulesetId(replaySha)&&rulesetId(candidateSha);
 // Proofs are tied to the exact log SHA, row index, category and outcome.
 // They must originate from independent review, not the parser's candidate label.
 const proofs=new Map();
 for(const p of reviewedEvents){
  if(p?.replaySha!==replaySha||p.candidateSha!==candidateSha||!p.row||!Number.isInteger(p.index)||p.index<0||!kinds.has(p.kind)||p.eligibilityReviewed!==true||p.contextComplete!==true)continue;
  if(proofs.has(p.index))throw Error('duplicate reviewed event index');
  proofs.set(p.index,p);
 }
 if(!ledger||![3,4].includes(ledger.version)||ledger.enabled!==true||!Array.isArray(ledger.rows))return {version:1,available:false,reason:'unsupported or missing candidate ledger',score:null};
 // The current format-bound ledger requires a whole-category denominator review.
 // Exact individual rows alone can create outcome selection bias. Every recorded
 // candidate in the category must be classified, and the raw log must be reviewed
 // for absent opportunities. Older ledgers remain offline diagnostics only.
 const groups=new Map();
 for(const g of reviewedGroups){
  if(!rulesetId(replaySha)||!rulesetId(candidateSha)||g?.replaySha!==replaySha||g.candidateSha!==candidateSha||g.rulesetFingerprint!==rulesetFingerprint||g.formatProfile!==formatProfile||!kinds.has(g.kind)||g.denominatorReviewed!==true||g.missingEligibleChecks!==0||!Array.isArray(g.decisions))continue;
  const indices=ledger.rows.flatMap((x,i)=>x.kind===g.kind?[i]:[]),decisions=new Map();
  for(const d of g.decisions){if(!Number.isInteger(d?.index)||decisions.has(d.index)||!indices.includes(d.index)||canonical(d.row)!==canonical(ledger.rows[d.index])||!['eligible','ineligible'].includes(d.disposition)||typeof d.reason!=='string'||!d.reason.trim()){decisions.clear();break;}decisions.set(d.index,d.disposition);}
  if(decisions.size===indices.length&&indices.length){if(groups.has(g.kind))throw Error('duplicate category review');groups.set(g.kind,decisions);}
 }
 const allowed=(kind,index)=>!profileBound||groups.get(kind)?.get(index)==='eligible';
 const counts=Object.create(null),rows=[],rolls=[],seenPar=new Set();
 for(const [i,x] of ledger.rows.entries()){
  if(!kinds.has(x?.kind)||!participant(x.actor))continue;
  const c=x.context||{},row={id:String(i),kind:x.kind,turn:x.turn,actor:x.actor,target:x.target??null,move:x.move??null,outcome:x.outcome,classification:'unresolved',probability:null,probabilityKind:'unknown',reason:'eligibility or effective probability not established'};
  const opposite=participant(x.target)&&x.target.side!==x.actor.side;
  if(x.kind==='accuracy'&&opposite&&['hit','miss'].includes(x.outcome)){
   // Partial reference calculation deliberately excludes item, ability and special mechanics.
   // It must not enter the verified scorer.
   if(validProbability(c.stageGravityProbability)){
    row.classification='conditional';row.probability=c.stageGravityProbability;row.probabilityKind='stage-gravity-reference';row.reason='unknown or unvalidated effective modifiers and roll eligibility';
   }
  }else if(x.kind==='critical'&&opposite){
   if(x.outcome==='deterministic-crit'){row.classification='deterministic-observed';row.reason='guaranteed critical evidence; excluded from random scoring';}
   else if(['crit','no-crit-observed'].includes(x.outcome)&&validProbability(c.critStageProbabilityReference)){row.classification='conditional';row.probability=c.critStageProbabilityReference;row.probabilityKind='crit-stage-reference';row.reason='critical eligibility and hidden modifiers unresolved';}
  }else if(x.kind==='secondary'&&opposite){
   if(x.outcome==='not-reached'){row.classification='not-reached';row.reason='attack missed; secondary not reached';}
   else if(['proc-observed','no-proc-observed'].includes(x.outcome)&&validProbability(x.probability)){row.classification='conditional';row.probability=x.probability;row.probabilityKind='base-reference-only';row.reason='status immunity, eligibility, correlated effects or ability modifiers unresolved';}
  }else if(x.kind==='paralysis'&&x.target===null&&Number.isInteger(x.turn)&&x.turn>=1&&['acted','blocked'].includes(x.outcome)){
   const k=x.actor.side+'|'+norm(x.actor.pokemon)+'|'+x.turn;
   if(seenPar.has(k)){row.reason='duplicate individual/turn observation';}
   else{
    seenPar.add(k);row.probability=par;row.probabilityKind=standard?'gen9-standard-assumption':formatProfile==='champions-gen9'?'champions-reference-only':'unknown';row.classification=par===null?'unresolved':'conditional';row.reason='requires independent format-specific paralysis ruleset review';
    // The approved fingerprint confirms only the standard paralysis mechanic;
    // it is not permission to promote other conditional observations.
    const explicit=explicitCheck(x,formatProfile);
    const proof=proofs.get(i),exactProof=proof?.kind===x.kind&&proof.outcome===x.outcome&&proof.turn===x.turn&&proof.move===x.move&&canonical(proof.row)===canonical(x)&&proof.check==='paralysis-before-move'&&proof.actualCheckReviewed===true;
    const referenceValid=standard&&x.probabilityKind==='gen9-standard-assumption'&&x.probability===.75||formatProfile==='champions-gen9'&&x.probabilityKind==='champions-reference-only'&&x.probability===.875;
    if((approved||championsApproved)&&!ledger.limited&&referenceValid&&allowed(x.kind,i)&&(!profileBound||explicit&&exactProof)){
     row.classification='verified';row.probabilityKind='effective-verified';row.reason='reviewed format-specific paralysis rules and observed action outcome';
     rolls.push({id:row.id,kind:'paralysis',actor:x.actor,target:null,counterpart:'team-only',eligibility:'verified',probabilityKind:'effective-verified',probability:par,success:x.outcome==='acted'});
    }
   }
  }
  if(standard&&opposite&&['accuracy','critical','secondary'].includes(x.kind)&&row.classification!=='not-reached'){
   const resolved=resolveStandardProbability(x);
   if(resolved.probability!==null){
    const success=['hit','crit','deterministic-crit','proc-observed'].includes(x.outcome);
    const contradiction=(resolved.probability===0&&success)||(resolved.probability===1&&!success);
    if(contradiction){row.classification='unresolved';row.probability=null;row.probabilityKind='unknown';row.reason='observed outcome contradicts conditional mechanics; review context';}
    else {
     row.classification='conditional';row.probability=resolved.probability;row.probabilityKind='mechanics-conditional';row.reason=resolved.reason+'; independent eligibility and complete-context review required';
     const proof=proofs.get(i);
     if(mechanicsApproved&&!ledger.limited&&allowed(x.kind,i)&&proof?.kind===x.kind&&proof.outcome===x.outcome&&proof.turn===x.turn&&proof.move===x.move&&canonical(proof.row)===canonical(x)){
      row.classification='verified';row.probabilityKind='effective-verified';row.reason=resolved.reason+'; exact event independently reviewed';
      rolls.push({id:row.id,kind:x.kind,actor:x.actor,target:x.target,eligibility:'verified',probabilityKind:'effective-verified',probability:resolved.probability,success});
     }
    }
   }
  }
  if(standard&&x.target===null&&['confusion','protect','freeze','sleep','multihit'].includes(x.kind)){
   const resolved=resolveStatusRoll(x);
   row.reason=resolved.reason;
   if(resolved.probability!==null){
    row.classification='conditional';row.probability=resolved.probability;row.probabilityKind='status-check-conditional';
    const proof=proofs.get(i);
    // A specific eligibility proof is required for these checks, even if
    // standard mechanics are approved. Missing/duplicate checks remain out.
    const k=x.kind+'|'+x.actor.side+'|'+norm(x.actor.pokemon)+'|'+x.turn;
    if(mechanicsApproved&&!ledger.limited&&allowed(x.kind,i)&&Number.isInteger(x.turn)&&x.turn>=1&&proof?.kind===x.kind&&proof.outcome===x.outcome&&proof.turn===x.turn&&proof.move===x.move&&canonical(proof.row)===canonical(x)&&proof.check===resolved.check&&proof.actualCheckReviewed===true&&!seenPar.has(k)){
     seenPar.add(k);row.classification='verified';row.probabilityKind='effective-verified';row.reason=resolved.reason+'; exact check independently reviewed';
     rolls.push({id:row.id,kind:x.kind,actor:x.actor,target:null,counterpart:'team-only',eligibility:'verified',probabilityKind:'effective-verified',probability:resolved.probability,success:resolved.success});
    }
   }
  }
  if(!standard&&['accuracy','critical','secondary','protect','freeze','sleep','multihit'].includes(x.kind)&&row.classification!=='not-reached'){row.classification='unresolved';row.probability=null;row.probabilityKind='unknown';row.reason='format-specific mechanics not independently established';}
  const referenceOverride=referenceMoveOverride(x,formatProfile);if(referenceOverride)row.referenceOverride=referenceOverride;
  if(standard&&opposite&&['accuracy','critical','secondary'].includes(x.kind))row.sensitivity=analyzeLuckSensitivity(x);
  if(standard&&['sleep','multihit'].includes(x.kind))row.ordinal=reviewOrdinalObservation(x);
  const protocolCheck=explicitCheck(x,formatProfile);if(protocolCheck)row.protocolCheck={...protocolCheck,verified:false,scope:'explicit observation, ruleset and denominator validation required'};
  const bucket=counts[row.kind]??={verified:0,conditional:0,unresolved:0,'not-reached':0,'deterministic-observed':0};bucket[row.classification]++;
  rows.push(row);
 }
 // Coverage is of recorded candidates only, not of all simulator RNG calls.
 const total=Object.values(ledger.counts||{}).reduce((n,x)=>n+(Number.isInteger(x)&&x>=0?x:0),0);
 // An incomplete set of exact proofs invalidates the entire category, rather
 // than scoring just the favourable (or unfavourable) reviewed subset.
 if(profileBound){
  const rejected=new Set();
  for(const [kind,decisions] of groups){
   const eligible=[...decisions].filter(([,d])=>d==='eligible').map(([i])=>String(i)),actual=new Set(rolls.filter(r=>r.kind===kind).map(r=>r.id));
   if(eligible.length!==actual.size||eligible.some(i=>!actual.has(i)))rejected.add(kind);
  }
  for(let i=rolls.length-1;i>=0;i--)if(rejected.has(rolls[i].kind))rolls.splice(i,1);
  for(const row of rows)if(rejected.has(row.kind)&&row.classification==='verified'){counts[row.kind].verified--;counts[row.kind].conditional++;row.classification='conditional';row.probabilityKind='review-incomplete';row.reason='Category has incomplete exact event proofs; no partial score';}
  for(const kind of rejected)groups.delete(kind);
 }
 const scored=scoreVerifiedRolls(rolls,{minimumVariance});
 return {version:1,available:true,formatProfile,approvedStandardParalysis:approved,approvedChampionsParalysis:championsApproved,denominatorReviewedCategories:[...groups.keys()],limited:!!ledger.limited,recordedCandidates:total,reviewedCandidates:rows.length,verifiedCandidates:rolls.length,verifiedRandomCandidates:scored.accepted,verifiedDeterministicCandidates:scored.deterministic,recordedCoverage:total?rolls.length/total:null,counts,rows,sensitivity:summarizeSensitivity(rows),ordinal:summarizeOrdinal(rows),explicitChecks:inspectExplicitChecks(ledger.rows,formatProfile),score:scored,rankable:false,scope:'offline review; partial evidence, not a complete luck metric'};
}
