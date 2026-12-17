// Protocol evidence can establish a narrow class of checks without hidden sets.
// It is still conditional on independent approval of the historical ruleset.
// Never use this helper to infer all eligible checks from the exported rows.
import {referenceParalysis} from './lamina-luck-format.mjs';
export function explicitCheck(row,profile='standard-gen9'){
 const par=referenceParalysis(profile);
 const c=row?.context||{};
 if(par===null||row?.target!==null||!Number.isInteger(row.turn)||row.turn<1)return null;
 if(row.kind==='paralysis'&&((profile==='standard-gen9'&&row.probabilityKind==='gen9-standard-assumption'&&row.probability===.75)||(profile==='champions-gen9'&&row.probabilityKind==='champions-reference-only'&&row.probability===.875))&&row.outcome==='blocked'&&c.checkEvidence==='explicit-paralysis-cant')return {check:'paralysis-before-move',probability:par,success:false};
 if(row.kind==='paralysis'&&((profile==='standard-gen9'&&row.probabilityKind==='gen9-standard-assumption'&&row.probability===.75)||(profile==='champions-gen9'&&row.probabilityKind==='champions-reference-only'&&row.probability===.875))&&row.outcome==='acted'&&c.checkEvidence==='ordinary-move-while-paralyzed'&&c.actionStatus==='par'&&typeof c.actionMove==='string'&&c.actionMove.trim())return {check:'paralysis-before-move',probability:par,success:true};
 if(row.kind==='confusion'&&c.activationObserved===true){
  if(row.outcome==='self-hit-observed'&&c.checkEvidence==='explicit-confusion-self-damage')return {check:'confusion-before-move',probability:.67,success:false};
  if(row.outcome==='acted-observed'&&['move-after-confusion-activation','paralysis-after-confusion-activation'].includes(c.checkEvidence))return {check:'confusion-before-move',probability:.67,success:true};
 }
 if(profile==='standard-gen9'&&row.kind==='freeze'&&row.outcome==='blocked-action-observed'&&c.checkEvidence==='explicit-freeze-cant')return {check:'freeze-before-move',probability:.2,success:false};
 // Unsuccessful freeze checks alone are an outcome-selected sample. They
 // must not enter a normalized score without verified successful checks too.
 return null;
}
export function inspectExplicitChecks(rows,profile='standard-gen9'){
 const out={};for(const row of rows){const c=explicitCheck(row,profile);if(!c)continue;const t=out[row.kind]??={success:0,failure:0};t[c.success?'success':'failure']++;}
 return out;
}
