// Conditional reference diagnostics, deliberately separate from the verified scorer.
// Raw action evidence can be reconciled without knowing hidden sets. It does not
// prove every simulator RNG check was visible or the historical server revision.
import {auditRawActionChecks,formatEvidence} from './lamina-luck-format.mjs';
import {explicitCheck} from './lamina-luck-explicit.mjs';
const fresh=()=>({checks:0,expectedSuccesses:0,observedSuccesses:0,net:0,variance:0});
function add(b,p,y){b.checks++;b.expectedSuccesses+=p;b.observedSuccesses+=y;b.net+=y-p;b.variance+=p*(1-p);}
const unavailable=reason=>({available:false,reason,verified:false,rankable:false});
export function referenceActionDiagnostic(raw,ledger){
 const profile=formatEvidence(raw).profile;
 if(profile==='unknown'||ledger?.referenceProfile!==profile||ledger?.limited||ledger?.enabled!==true||!Array.isArray(ledger.rows))return unavailable('Missing or incompatible format-bound ledger');
 const reconciliation=auditRawActionChecks(raw.log,ledger.rows);
 const categories={};
 for(const kind of ['paralysis','confusion']){
  const count=reconciliation.counts[kind];
  if(!count)continue;
  if(count.extra||count.missing){categories[kind]={available:false,reason:'Raw action evidence mismatch'};continue;}
  const teams={p1:fresh(),p2:fresh()},seen=new Set();let accepted=0,invalid=false;
  for(const row of ledger.rows.filter(r=>r.kind===kind)){
   const check=explicitCheck(row,profile),side=row.actor?.side;
   if(!check)continue;
   const key=[side,row.turn,row.actor?.pokemon].join('|');
   if(!['p1','p2'].includes(side)||seen.has(key)){invalid=true;break;}
   seen.add(key);
   const p=check.probability,y=Number(check.success),opposite=side==='p1'?'p2':'p1';
   add(teams[side],p,y);add(teams[opposite],1-p,1-y);accepted++;
  }
  if(invalid||accepted!==count.rawSuccess+count.rawFailure){categories[kind]={available:false,reason:'Incomplete or duplicate explicit action evidence'};continue;}
  categories[kind]={available:true,checks:accepted,teams};
 }
 return {available:true,profile,categories,verified:false,rankable:false,scope:'observed paralysis and confusion only, conditional on pinned format reference; not complete RNG coverage or a public luck score'};
}
