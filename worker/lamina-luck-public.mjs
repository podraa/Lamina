// Public reference diagnostics. Stored candidate ledger only, not independent
// raw-log reconciliation, simulator revision proof, or a verified luck ranking.
import {explicitCheck} from './lamina-luck-explicit.mjs';
const fresh=()=>({checks:0,stopped:0,expectedStopped:0});
const add=(b,p,success)=>{b.checks++;b.stopped+=Number(!success);b.expectedStopped+=1-p;};
export function projectReferenceStatus(ledger,teams,identity,release){
 if(!['2.41','2.42'].includes(release)||ledger?.version!==4||ledger.enabled!==true||ledger.limited!==false||!Array.isArray(ledger.rows)||ledger.rows.length>20000||!['standard-gen9','champions-gen9'].includes(ledger.referenceProfile)||!teams?.p1||!teams?.p2||teams.p1===teams.p2)return null;
 const profile=ledger.referenceProfile,categories={};
 for(const kind of ['paralysis','confusion']){
  const rows=ledger.rows.filter(x=>x?.kind===kind);
  if(!Number.isSafeInteger(ledger.counts?.[kind])||ledger.counts[kind]!==rows.length)continue;
  const sides={p1:fresh(),p2:fresh()},pokemon=new Map(),seen=new Set();let invalid=false,unallocated=0;
  for(const row of rows){
   const side=row.actor?.side,check=explicitCheck(row,profile),species=row.actor?.pokemon;
   if(!['p1','p2'].includes(side)||!check||typeof species!=='string'||!species.trim()){invalid=true;break;}
   const key=JSON.stringify([side,row.turn]);
   if(seen.has(key)){invalid=true;break;}seen.add(key);
   add(sides[side],check.probability,check.success);
   const mon=identity(side,species);
   if(!mon?.formId||!mon?.species){unallocated++;continue;}
   const k=JSON.stringify([side,mon.formId]);
   if(!pokemon.has(k))pokemon.set(k,{team:teams[side],formId:mon.formId,species:mon.species,...fresh()});
   add(pokemon.get(k),check.probability,check.success);
  }
  if(invalid)continue;
  categories[kind]={checks:rows.length,teams:['p1','p2'].map(side=>({team:teams[side],...sides[side]})),pokemon:[...pokemon.values()],unallocated};
 }
 return {version:1,profile,categories,verified:false,rankable:false};
}
