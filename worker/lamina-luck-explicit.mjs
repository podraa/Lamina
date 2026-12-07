// Protocol evidence can establish a narrow class of checks without hidden sets.
// It is still conditional on independent approval of the historical ruleset.
// Never use this helper to infer all eligible checks from the exported rows.
export function explicitCheck(row){
 const c=row?.context||{};
 if(row?.target!==null||!Number.isInteger(row.turn)||row.turn<1)return null;
 if(row.kind==='paralysis'&&row.probability===.75&&row.probabilityKind==='gen9-standard-assumption'&&row.outcome==='blocked'&&c.checkEvidence==='explicit-paralysis-cant')return {check:'paralysis-before-move',probability:.75,success:false};
 if(row.kind==='paralysis'&&row.probability===.75&&row.probabilityKind==='gen9-standard-assumption'&&row.outcome==='acted'&&c.checkEvidence==='ordinary-move-while-paralyzed'&&c.actionStatus==='par'&&typeof c.actionMove==='string'&&c.actionMove.trim())return {check:'paralysis-before-move',probability:.75,success:true};
 if(row.kind==='confusion'&&c.activationObserved===true){
  if(row.outcome==='self-hit-observed'&&c.checkEvidence==='explicit-confusion-self-damage')return {check:'confusion-before-move',probability:.67,success:false};
  if(row.outcome==='acted-observed'&&c.checkEvidence==='move-after-confusion-activation')return {check:'confusion-before-move',probability:.67,success:true};
 }
 if(row.kind==='freeze'&&row.outcome==='blocked-action-observed'&&c.checkEvidence==='explicit-freeze-cant')return {check:'freeze-before-move',probability:.2,success:false};
 // Unsuccessful freeze checks alone are an outcome-selected sample. They
 // must not enter a normalized score without verified successful checks too.
 return null;
}
export function inspectExplicitChecks(rows){
 const out={};for(const row of rows){const c=explicitCheck(row);if(!c)continue;const t=out[row.kind]??={success:0,failure:0};t[c.success?'success':'failure']++;}
 return out;
}
