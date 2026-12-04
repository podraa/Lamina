/* Session-memory reads only. Never caches write responses, admin data, MVP
 * ballots or private notes. In-flight requests are shared; results are copied
 * so view-specific decoration cannot pollute the shared cache. */
(()=>{
 const clone=x=>structuredClone(x);
 function create({now=()=>Date.now(),ttl=30000,max=32}={}){
   const entries=new Map();let generation=0;
   function clear(){generation++;entries.clear();}
   async function read(path,loader){
     let entry=entries.get(path);
     if(entry&&(entry.pending||entry.expires>now())){
       entries.delete(path);entries.set(path,entry);
       return clone(await entry.promise);
     }
     const token=generation;
     entry={pending:true,expires:0};
     entry.promise=Promise.resolve().then(loader).then(value=>{
       entry.pending=false;entry.expires=now()+ttl;
       if(token!==generation||entries.get(path)!==entry)return value;
       return value;
     }).catch(error=>{if(entries.get(path)===entry)entries.delete(path);throw error;});
     entries.set(path,entry);
     while(entries.size>max)entries.delete(entries.keys().next().value);
     return clone(await entry.promise);
   }
   return {read,clear};
 }
 const eligible=path=>/^\/api\/pilot\/(?:read\/(?:rosters|free-agency|season|stats|replays)|my-team|rules|ladder|replay-facts|trade-history)\/[a-f0-9-]{36}$/i.test(path)||/^\/api\/pilot\/replay-facts\/[a-f0-9-]{36}\?detail=1$/i.test(path);
 window.LaminaNavigationCache={create,eligible};
})();
