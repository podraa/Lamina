// Separate ordinal random-draw diagnostics. Do not combine these residuals
// with Bernoulli event scores (hit count and duration have different units).
// Pinned Showdown revision 75b873fd929db7ebf13288ba446ed5acde2c80d4:
// sim/battle-actions.ts 2–5 hit sampling; data/conditions.ts standard sleep.
// Observed count alone is not proof of the sampled value.
const n=x=>Number.isSafeInteger(x)&&x>=0;
const canonical=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const ordinaryMulti=new Set(['armthrust','barrage','bonerush','bulletseed','cometpunch','doubleslap','furyswipes','furyattack','iciclespear','pinmissile','rockblast','scaleshot','spikecannon','tailslap','watershuriken']);
const distributions={standardMulti:[[2,.35],[3,.35],[4,.15],[5,.15]],loadedDice:[[4,.5],[5,.5]],skillLink:[[5,1]],standardSleep:[[1,1/3],[2,1/3],[3,1/3]]};
function moments(rows){
 const mean=rows.reduce((s,[x,p])=>s+x*p,0),variance=rows.reduce((s,[x,p])=>s+p*(x-mean)**2,0);
 return {mean,variance};
}
function describe(rows,value,sign,exact){
 const {mean,variance}=moments(rows),support=rows.map(([x])=>x);
 const possible=exact?support.filter(x=>x===value):support.filter(x=>x>=value);
 if(!possible.length)return {status:'inconsistent-with-model',distribution:rows,mean,variance,observed:value,verified:false};
 const range=possible.map(x=>sign*(x-mean)).sort((a,b)=>a-b);
 return {status:exact?'complete-draw-conditional':'right-censored-conditional',distribution:rows,mean,variance,observed:value,possibleDraws:possible,favourableResidualRange:[range[0],range.at(-1)],verified:false};
}
export function reviewOrdinalObservation(row){
 if(row?.kind==='multihit'){
  const hits=row.context?.hits;
  if(!ordinaryMulti.has(canonical(row.move))||!n(hits)||hits<1||hits>5)return {status:'not-assessed',reason:'not a reviewed variable 2–5 hit move'};
  // A public hit count may be a censored lower bound. No selection based on
  // the observed count; preserve even incompatible conditional models.
  return {status:'conditional',unit:'hits',models:Object.fromEntries(['standardMulti','loadedDice','skillLink'].map(k=>[k,describe(distributions[k],hits,1,false)])),reason:'held item, ability, target survival, substitute and termination require independent review',verified:false};
 }
 if(row?.kind==='sleep'){
  return {status:'not-assessed',reason:'requires a complete sleep episode with action checks and natural wake, not a single turn or cure'};
 }
 return {status:'not-assessed',reason:'unsupported ordinal observation'};
}
// This offline helper is for independently reconstructed episodes only.
// It does not infer duration from elapsed battle turns or score external cures.
export function reviewSleepEpisode({checks,termination,standardDurationReviewed=false}={}){
 if(!n(checks)||!['natural-wake','external-cure','battle-end','unknown'].includes(termination)||!standardDurationReviewed)return {status:'not-assessed',reason:'standard-duration episode and action-check count required'};
 return {...describe(distributions.standardSleep,checks,-1,termination==='natural-wake'),unit:'blocked action checks',reason:'standard uniform sleep draw conditional on reviewed origin, normal decrement and no sleep-usable ambiguity'};
}
export function reviewCompletedHitDraw({move,hits,mechanic,completionReviewed=false}={}){
 if(!ordinaryMulti.has(canonical(move))||!n(hits)||!['standardMulti','loadedDice','skillLink'].includes(mechanic)||!completionReviewed)return {status:'not-assessed',reason:'exact completed variable hit draw and mechanic required'};
 return {...describe(distributions[mechanic],hits,1,true),unit:'hits',reason:'complete draw conditional on independently established roll and modifier context'};
}
export function summarizeOrdinal(rows){
 const result={};
 for(const row of rows){const s=row.ordinal;if(!s)continue;const b=result[row.kind]??={observations:0,conditional:0,notAssessed:0};b.observations++;if(s.status==='conditional')b.conditional++;else b.notAssessed++;}
 return result;
}
