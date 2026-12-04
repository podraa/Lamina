/* Lamina Free Agency uses the same versioned D1 catalogue as Match Prep. */
(()=>{
 const SBL=window.SBL=window.SBL||{};
 const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
 let cached=null,expires=0,pending=null;
 async function load(){
  if(cached&&Date.now()<expires)return cached;
  if(pending)return pending;
  pending=(async()=>{const r=await fetch('/api/pilot/catalogue?all=1',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Catalogue unavailable');const d=await r.json();cached={version:d.version,dex:new Map((d.profiles||[]).map(p=>[p.id,p])),moveData:null,learnsetsAvailable:d.learnsetsAvailable};expires=Date.now()+120000;return cached;})();
  try{return await pending;}finally{pending=null;}
 }
 async function searchMoves(term,data){
  if(!data?.learnsetsAvailable)return {term,known:new Set(),matches:new Set()};
  const r=await fetch('/api/pilot/catalogue?move='+encodeURIComponent(term),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Learnsets unavailable');const d=await r.json();
  if(d.version!==data.version)throw Error('Catalogue version changed');
  return {term,known:new Set(d.known),matches:new Set(d.matches)};
 }
 const id=m=>SBL.laminaCatalogue.key(m.name);
 const entry=(m,d)=>d?.dex?.get(id(m))||null;
 function stat(m,key,data){const s=entry(m,data)?.stats;if(!s||!key)return null;const v=key==='bst'?Object.values(s).reduce((n,x)=>n+Number(x),0):s[key];return Number.isFinite(v)?v:null;}
 function matches(m,f,data){
  const e=entry(m,data);
  if(f.type){if(!e?.types)return null;if(!e.types.includes(f.type))return false;}
  if(f.ability){if(!e?.abilities?.length)return null;if(!e.abilities.some(a=>norm(a).includes(norm(f.ability))))return false;}
  if(f.move){const x=data?.moveData;if(!x||x.term!==f.move||!x.known.has(id(m)))return null;if(!x.matches.has(id(m)))return false;}
  if(f.stat){const v=stat(m,f.stat,data);if(v===null)return null;if(f.statMin!==''&&v<Number(f.statMin)||f.statMax!==''&&v>Number(f.statMax))return false;}
  return true;
 }
 SBL.laminaFaFilters={load,stat,matches,searchMoves};
})();
