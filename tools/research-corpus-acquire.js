// Run only in DevTools on the authenticated Lamina site, as a site admin.
(async()=>{
 const endpoint='/api/pilot/admin/parser-testing';
 const request=async(query,body)=>{
  const r=await fetch(endpoint+query,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  return {status:r.status,data:await r.json()};
 };
 const scopes=['historical','current'], inventory={}, ids=new Map();
 for(const scope of scopes){
  const {status,data}=await request('?scope='+scope);
  if(status!==200||!Array.isArray(data.ids))throw Error('Inventory unavailable: '+scope);
  inventory[scope]={count:data.ids.length,limited:!!data.limited,sources:data.sources};
  for(const full of data.ids){
   if(typeof full!=='string'||!/^[a-z0-9][a-z0-9-]{4,179}$/i.test(full))throw Error('Invalid inventory identity');
   const key=full.replace(/-[a-z0-9]{31}pw$/i,'').toLowerCase();
   const row=ids.get(key)||{battleId:key,scopes:[],links:[]};
   if(!row.scopes.includes(scope))row.scopes.push(scope);
   if(!row.links.includes(full))row.links.push(full);
   ids.set(key,row);
  }
 }
 if(Object.values(inventory).some(x=>x.limited))throw Error('Inventory truncated; do not claim census');
 const records=[];
 for(const row of ids.values()){
  let result={battleId:row.battleId,scopes:row.scopes,attempts:[],status:'unavailable'};
  for(const replay of row.links.sort((a,b)=>b.length-a.length)){
   for(let attempt=0;attempt<2;attempt++){
    try{
     const {status,data}=await request('',{action:'acquire-log',replay});
     result.attempts.push({status,code:data.code||null,retryable:!!data.retryable});
     if(status===401||status===403)throw new Error('AUTH_STOP');
     if(status===200&&data.replayId===row.battleId&&typeof data.raw?.log==='string'){
      result={...result,status:'retrieved',raw:{log:data.raw.log,format:data.raw.format,formatid:data.raw.formatid},hubSha:data.logSha};break;
     }
     if(!data.retryable)break;
    }catch(e){if(e.message==='AUTH_STOP')throw Error('Authorization lost; acquisition stopped');result.attempts.push({code:'CLIENT_ERROR'});}
    await new Promise(r=>setTimeout(r,1500));
   }
   if(result.status==='retrieved')break;
  }
  records.push(result);
  await new Promise(r=>setTimeout(r,350));
 }
 const bundle={version:1,acquiredAt:new Date().toISOString(),source:'parser-testing-hub',inventory,records};
 const url=URL.createObjectURL(new Blob([JSON.stringify(bundle)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='PRIVATE-research-corpus.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 console.info('Research export complete:',records.length,'records;',records.filter(r=>r.status==='retrieved').length,'retrieved. Keep file outside Git.');
})();