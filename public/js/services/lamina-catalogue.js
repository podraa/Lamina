/* Exact shared catalogue lookup, shared by all new analysis panels. No base-form fallback. */
(()=>{
 const SBL=window.SBL=window.SBL||{};
 const key=x=>String(x||'').toLowerCase().replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/^primal[ -]+(kyogre|groudon)$/,'$1-primal').replace(/^mega[ -]+(.+?)[ -]+([xyz])$/,'$1-mega-$2').replace(/^mega[ -]+(.+)$/,'$1-mega').replace(/[^a-z0-9]/g,'');
 const cache=new Map();let version=null,expires=0,serial=Promise.resolve();
 async function profiles(names){
   const ids=[...new Set(names.map(key).filter(Boolean))];
   const job=async()=>{
     if(Date.now()>expires){cache.clear();version=null;}
     const pending=ids.filter(x=>!cache.has(x));
     for(let i=0;i<pending.length;i+=100){
       const part=pending.slice(i,i+100),q=new URLSearchParams();for(const id of part)q.append('name',id);
       const data=await fetchCatalogue(q);
       if(version&&data.version!==version){cache.clear();version=null;expires=0;throw Error('Catalogue version changed. Retry.');}
       version=data.version;for(const id of part)cache.set(id,null);
       for(const p of data.profiles||[])cache.set(p.id,p);
       expires=Date.now()+120000;
     }
     return {version,entries:new Map(ids.map(id=>[id,cache.get(id)||null]))};
   };
   const next=serial.then(job,job);serial=next.catch(()=>{});return next;
 }
 // Shared request boundary for Free Agency and Match Prep. Version mismatches
 // must never silently mix profiles and moves from different snapshots.
 const allCache={value:null,expires:0,pending:null};
 const learnsetCache=new Map();
 async function fetchCatalogue(query,expected){
   const r=await fetch('/api/pilot/catalogue?'+query,{credentials:'same-origin',cache:'no-store'});
   if(!r.ok)throw Error('Catalogue unavailable');
   const data=await r.json();
   if(expected!==undefined&&data.version!==expected)throw Error('Catalogue version changed');
   return data;
 }
 async function allProfiles(){
   if(allCache.value&&Date.now()<allCache.expires)return allCache.value;
   if(allCache.pending)return allCache.pending;
   allCache.pending=fetchCatalogue('all=1').then(d=>{allCache.value=d;allCache.expires=Date.now()+120000;return d;});
   try{return await allCache.pending;}finally{allCache.pending=null;}
 }
 async function learnset(name,expected){
   const id=key(name);if(!id||!expected)throw Error('Exact form and catalogue version required');
   const k=expected+'|'+id,old=learnsetCache.get(k);
   if(old&&old.expires>Date.now())return old.promise;
   if(learnsetCache.size>=256)learnsetCache.clear();
   const entry={expires:Date.now()+120000,promise:null};
   entry.promise=fetchCatalogue('learnset='+encodeURIComponent(id),expected).catch(e=>{if(learnsetCache.get(k)===entry)learnsetCache.delete(k);throw e;});
   learnsetCache.set(k,entry);return entry.promise;
 }
 async function searchMoves(term,expected){return fetchCatalogue('move='+encodeURIComponent(term),expected);}
 // A failed request, a missing exact-form learnset and a populated learnset
 // are distinct. Replay observations are not inferred from catalogue entries.
 async function moveEvidence(mon,expected){
   if(!mon?.profile?.id||!expected)return {status:'unavailable',moves:[]};
   try{
     const d=await learnset(mon.profile.id,expected);
     if(!d.available||!Array.isArray(d.moves)||!d.moves.length)return {status:'unavailable',moves:[]};
     const observed=new Set((mon.observedMoves||[]).map(key)),seen=new Set();
     const moves=d.moves.filter(m=>m&&typeof m.name==='string'&&key(m.name)&&!seen.has(key(m.name))&&seen.add(key(m.name)))
       .map(m=>({...m,evidence:observed.has(key(m.name))?'observed':'catalogued'}));
     return {status:moves.length?'available':'unavailable',moves};
   }catch{return {status:'request_failed',moves:[]};}
 }
 const types=()=>SBL.matchups.types;
 function speed(base,{level=100,iv=31,ev=0,nature=1}={}){if(!Number.isFinite(base)||base<=0)return null;return Math.floor((Math.floor((2*base+iv+Math.floor(ev/4))*level/100)+5)*nature);}
 function typeOnly(attacking,defending){if(!attacking||!defending)return null;return SBL.matchups.bestStabMultiplier(attacking.types,defending.types);}
 // Explicit fixed-power model only; no hidden set, item, ability, weather,
 // variable power, multi-hit or special move mechanics are inferred.
 function fixedPowerDamage({power,attack,defense,hp,level=100,stab=1,effectiveness=1}){
  if(![power,attack,defense,hp,level].every(x=>Number.isInteger(x)&&x>0)||level>100||power>250||![1,1.5].includes(stab)||![0,.25,.5,1,2,4].includes(effectiveness))return null;
  const base=Math.floor(Math.floor(Math.floor(2*level/5+2)*power*attack/defense)/50)+2;
  const rolls=Array.from({length:16},(_,i)=>effectiveness===0?0:Math.max(1,Math.floor(Math.floor(Math.floor(base*(85+i)/100)*stab)*effectiveness)));
  return {min:rolls[0],max:rolls[15],minPercent:100*rolls[0]/hp,maxPercent:100*rolls[15]/hp};
 }
 function interconference(a,b){const n=x=>typeof x==='string'?x.trim().toLowerCase():'';a=n(a);b=n(b);return !!a&&!!b&&!['unassigned','unknown','none','not_recorded'].includes(a)&&!['unassigned','unknown','none','not_recorded'].includes(b)&&a!==b;}
 async function calculateDamage(scenario){
   const r=await fetch('/api/pilot/battle-mechanics',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(scenario)});
   const d=await r.json();if(!r.ok)throw Error(d.error||'Calculator unavailable');return d;
 }
 SBL.laminaCatalogue={key,profiles,allProfiles,learnset,searchMoves,moveEvidence,types,speed,typeOnly,interconference,fixedPowerDamage,calculateDamage};
})();
