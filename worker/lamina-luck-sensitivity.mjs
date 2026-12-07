// Conditional sensitivity only. The modeled scenarios are not exhaustive,
// and a stable result is not a verified probability or a production score.
import {resolveStandardProbability} from './lamina-luck-mechanics.mjs';
const norm=x=>typeof x==='string'?x.toLowerCase().replace(/[^a-z0-9]/g,''):null;
const valid=x=>Array.isArray(x)&&x.length>0&&x.length<=8&&x.every(y=>typeof y==='string'&&norm(y));
const defaults={
 accuracy:[['pressure','compoundeyes','hustle','noguard','victorystar','keeneye'],['pressure','sandveil','snowcloak','noguard','unaware'],['none','widelens','zoomlens'],['none','brightpowder']],
 critical:[['pressure','superluck','merciless'],['pressure','battlearmor'],['none','scopelens'],['none']],
 secondary:[['pressure','serenegrace','sheerforce'],['pressure','shielddust','innerfocus'],['none'],['none','covertcloak']]
};
const outcomes={accuracy:['hit','miss'],critical:['crit','no-crit-observed','deterministic-crit'],secondary:['proc-observed','no-proc-observed']};
function domain(c,field,options,native=null){
 const observed=norm(c[field]);
 if(observed)return {values:[observed],basis:'observed'};
 if(valid(native))return {values:[...new Set(native.map(norm))],basis:'native-ability assumption'};
 return {values:options,basis:'representative unknown-modifier scenarios'};
}
export function analyzeLuckSensitivity(row){
 const c=row?.context||{},kind=row?.kind;
 if(!outcomes[kind]?.includes(row?.outcome))return {status:'not-assessed',reason:'unsupported observation or outcome'};
 if(c.neutralizingGasObserved||c.sourceAbilityState==='suppression-possible'||c.targetAbilityState==='suppression-possible')return {status:'not-assessed',reason:'suppression context unresolved'};
 const fields=['sourceAbility','targetAbility','sourceItem','targetItem'];
 const ds=fields.map((f,i)=>domain(c,f,defaults[kind][i],i===0?c.sourceNativeAbilities:i===1?c.targetNativeAbilities:null));
 if(kind==='critical'&&!c.sourceItem&&['farfetchd','farfetchdgalar','sirfetchd','chansey'].includes(c.sourceSpecies))ds[2].values=[...ds[2].values,c.sourceSpecies==='chansey'?'luckypunch':'leek'];
 const n=ds.reduce((v,d)=>v*d.values.length,1);if(n>512)return {status:'not-assessed',reason:'scenario cap exceeded'};
 const probabilities=new Set(),unsupported=new Map();let unavailable=0;
 for(const sourceAbility of ds[0].values)for(const targetAbility of ds[1].values)for(const sourceItem of ds[2].values)for(const targetItem of ds[3].values){
  const r=resolveStandardProbability({...row,context:{...c,sourceAbility,targetAbility,sourceItem,targetItem}},{conditionalReference:true});
  if(r.probability===null){unavailable++;unsupported.set(r.reason,(unsupported.get(r.reason)||0)+1);}else probabilities.add(r.probability);
 }
 const basis=Object.fromEntries(fields.map((f,i)=>[f,ds[i].basis]));
 if(!probabilities.size)return {status:'not-assessed',reason:'no modeled scenario resolved',scenarioCount:n,unavailable,basis,unsupported:Object.fromEntries(unsupported)};
 const values=[...probabilities].sort((a,b)=>a-b),lo=values[0],hi=values.at(-1),y=['hit','crit','deterministic-crit','proc-observed'].includes(row.outcome)?1:0;
 return {status:values.length>1?'sensitive':unavailable?'partial-stable':'stable-in-model',scenarioCount:n,resolved:n-unavailable,unavailable,modeledProbabilityRange:[lo,hi],modeledResidualRange:[y-hi,y-lo],basis,unsupported:Object.fromEntries(unsupported),scope:'conditional modeled scenarios only; not exhaustive or verified',verified:false};
}
export function summarizeSensitivity(rows){
 const out={};
 for(const row of rows){const s=row.sensitivity;if(!s)continue;const b=out[row.kind]??={observations:0,assessed:0,sensitive:0,stableInModel:0,partialStable:0,notAssessed:0,withUnsupportedScenarios:0};
  b.observations++;if(s.status==='not-assessed')b.notAssessed++;else{b.assessed++;if(s.status==='sensitive')b.sensitive++;else if(s.status==='partial-stable')b.partialStable++;else if(s.status==='stable-in-model')b.stableInModel++;}
  if(s.unavailable)b.withUnsupportedScenarios++;
 }return out;
}
