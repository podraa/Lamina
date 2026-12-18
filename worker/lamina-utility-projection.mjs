// Additive evidence, deliberately independent of official parser statistics.
import {utilityActors} from './lamina-utility-actors.mjs';
const countMetrics=['completedPivots','hazardsSet','ownHazardTypesCleared'];
const hpMetrics=['hazardDamage','statusDamage','otherDamage','allyHealing','selfHealing'];
const keys=[...countMetrics,...hpMetrics];
const sides=['p1','p2'];
const other=s=>s==='p1'?'p2':'p1';
const amount=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e9;
const empty=()=>Object.fromEntries(keys.map(k=>[k,{value:0,known:false,moves:{}}]));
export function captureUtility(raw){
 try {
  const evidence=utilityActors(raw);
  return evidence&&JSON.stringify(evidence).length<=32000?evidence:null;
 }catch{return null;}
}
export function projectUtility(record,pokemon,teams,identity,hpFlow,{battleObserved=false}={}){
 const bySide=Object.fromEntries(sides.map(s=>[s,{team:teams[s],metrics:empty()}]));
 const individuals=new Map(pokemon.map(p=>[p,empty()]));
 const getSide=p=>sides.find(s=>teams[s]===p.franchiseName);
 const get=(s,k)=>bySide[s].metrics[k];
 const credit=(s,k,value,p,moves={})=>{
  const t=get(s,k);t.value+=value;t.unallocated=(t.unallocated||0)+(p?0:value);
  const m=individuals.get(p)?.[k];if(!m)return;
  m.value+=value;for(const [move,n] of Object.entries(moves))if(typeof move==='string'&&move.length<=100&&!['__proto__','constructor','prototype'].includes(move)&&amount(n)&&n<=value)m.moves[move]=(m.moves[move]||0)+n;
 };
 const evidence=record.utilityEvidence;
 const valid=evidence?.version===2&&Array.isArray(evidence.rows)&&evidence.rows.length<=100;
 if(valid)for(const s of sides)for(const k of countMetrics){
  const total=evidence.totals?.[s]?.[k],unallocated=evidence.unallocated?.[s]?.[k];
  const rows=evidence.rows.filter(r=>r?.side===s);
  if(!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(unallocated)||unallocated<0||rows.some(r=>!Number.isSafeInteger(r[k])||r[k]<0)||rows.reduce((n,r)=>n+r[k],unallocated)!==total)continue;
  get(s,k).known=true;
  credit(s,k,unallocated,null);
  for(const r of rows)credit(s,k,r[k],battleObserved?null:identity(s,r.species),r.moves?.[k]);
 }
 const complete=!!hpFlow&&!hpFlow.limited&&record.hpFlow?.unknownEvents===0&&record.hpFlow.rows.every(r=>r&&amount(r.amount)&&sides.includes(r.targetSide)&&['damage','healing'].includes(r.direction));
 if(hpFlow){
  for(const s of sides)for(const k of hpMetrics)get(s,k).known=complete;
  const lookup=(team,id)=>!battleObserved&&id?pokemon.find(p=>p.franchiseName===team&&p.formId===id):null;
  for(const r of hpFlow.rows){
   const target=sides.find(s=>teams[s]===r.targetTeam),source=sides.find(s=>teams[s]===r.sourceTeam);
   if(!target||!amount(r.amount))continue;
   const actor=lookup(r.sourceTeam,r.sourceFormId),recipient=lookup(r.targetTeam,r.targetFormId);
   const k=r.direction==='damage'?(r.category==='Entry hazard'?'hazardDamage':r.category==='Status'&&['Poison','Bad poison','Burn'].includes(r.effect)?'statusDamage':['Weather','Ability','Held item','Item','Recoil','Other','Status','Move effect','Field effect','Residual','Residual move'].includes(r.category)?'otherDamage':null):null;
   if(r.direction==='damage'&&!k&&!['Direct move','Direct attack','Direct','Attack','Move','HP redistribution','Self damage','HP cost','HP spending','HP expenditure'].includes(r.category)){get(other(target),'otherDamage').known=false;}
   if(k){if(source===other(target))credit(source,k,r.amount,actor,{[r.effect]:r.amount});else if(!source)credit(other(target),k,r.amount,null);continue;}
   if(r.direction!=='healing'||r.category==='HP redistribution')continue;
   if(source===target&&actor&&recipient){if(actor===recipient)credit(source,'selfHealing',r.amount,actor,{[r.effect]:r.amount});else if(r.category==='Team support')credit(source,'allyHealing',r.amount,actor,{[r.effect]:r.amount});}
   else if(!source||source===target){if(r.category==='Team support')credit(target,'allyHealing',r.amount,null);credit(target,'selfHealing',r.amount,null);}
  }
 }
 for(const [p,metrics] of individuals){
  const s=getSide(p);if(!s)continue;
  for(const k of keys){const t=get(s,k);metrics[k].known=!battleObserved&&t.known&&!t.unallocated;}
  p.utility=metrics;
 }
 return {version:1,teams:Object.values(bySide)};
}

// Prep uses the same projection and only returns its three small observed measures.
export function projectPrepUtility(record,records,teams,identity){
 const raw=record.hpFlow,flow=raw?.version===1&&raw.unit==='max-hp-percent'&&Array.isArray(raw.rows)?{limited:raw.rows.length>1500,rows:raw.rows.slice(0,1500).flatMap(r=>{
  if(!r||!amount(r.amount)||!teams[r.targetSide]||!['damage','healing'].includes(r.direction))return [];
  return [{direction:r.direction,category:r.category,effect:r.effect,amount:r.amount,sourceTeam:teams[r.sourceSide]||null,targetTeam:teams[r.targetSide],sourceFormId:identity(r.sourceSide,r.source)?.formId||null,targetFormId:identity(r.targetSide,r.target)?.formId||null}];
 })}:null;
 const projected=projectUtility(record,records,teams,identity,flow);
 const keep=metrics=>Object.fromEntries(['completedPivots','hazardsSet','allyHealing'].map(k=>[k,{known:metrics[k].known,value:metrics[k].value,...(metrics[k].unallocated?{unallocated:metrics[k].unallocated}:{})}]));
 for(const r of records)r.utility=keep(r.utility);
 return projected.teams.map(t=>({team:t.team,metrics:keep(t.metrics)}));
}
