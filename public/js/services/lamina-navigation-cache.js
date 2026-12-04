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
 function createViews({now=()=>Date.now(),ttl=30000,max=5}={}){
   let scope=null,owner=null;const entries=new Map();
   function sync(nextScope,nextOwner){if(scope!==nextScope||owner!==nextOwner){entries.clear();scope=nextScope;owner=nextOwner;}}
   function clear(){entries.clear();}
   function get(key){const entry=entries.get(key);if(!entry)return null;if(now()-entry.at>=ttl){entries.delete(key);return null;}entries.delete(key);entries.set(key,entry);return entry;}
   function put(key,node){entries.delete(key);entries.set(key,{node,at:now(),scroll:0});while(entries.size>max)entries.delete(entries.keys().next().value);}
   function scroll(key,value){const entry=entries.get(key);if(entry)entry.scroll=value;}
   return {sync,clear,get,put,scroll};
 }
 const viewEligible=view=>['rosters','free-agency','stats','trades'].includes(view);
 window.LaminaNavigationCache={create,eligible,createViews,viewEligible};
})();
