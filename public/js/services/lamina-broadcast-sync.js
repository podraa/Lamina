/* Private, revision-checked cloud storage for the existing Broadcast Desk stores.
 * Local journal survives a refresh or navigation; never overwrite another device
 * on a stale revision. The server is the source of truth on first hydration. */
(function(){
'use strict';
const parse=s=>{try{return JSON.parse(s);}catch{return null;}};
function belongs(key,scope){
 const prefix='lamina:broadcast-prep:'+JSON.stringify(scope)+':';
 if(key.startsWith(prefix))return true;
 const card='lamina:broadcast-card:';if(!key.startsWith(card))return false;
 const a=parse(key.slice(card.length));return Array.isArray(a)&&a.length===5&&scope.every((v,i)=>a[i]===v);
}
const journalPrefix='lamina:broadcast-pending:';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function open({accountId,leagueId,seasonId,storage,fetcher=fetch}){
 const scope=[accountId,leagueId,seasonId],values=new Map(),versions=new Map(),pending=new Map(),conflicts=new Set(),errors=new Set(),inflight=new Set(),timers=new Map(),listeners=new Set();
 let ready=false,offline=false,durable=true;
 const url='/api/pilot/admin/broadcast-desk/'+encodeURIComponent(leagueId)+'/state?season='+encodeURIComponent(seasonId);
 const headers={'x-lamina-expected-account':accountId,'content-type':'application/json'};
 const read=k=>{try{return storage?.getItem(k)??null;}catch{return null;}};
 const write=(k,v)=>{try{if(!storage)return false;storage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
 const drop=k=>{try{storage?.removeItem(k);}catch{}};
 const status=()=>conflicts.size?'Sync conflict: another device changed this entry. Your local edits are retained.':offline?(durable?'Cloud unavailable. Changes are kept locally until you reopen Broadcast Desk.':'Cloud and browser storage unavailable. Changes may be lost if you leave.'):errors.size?'Some changes are not synced. Retry sync.':pending.size?(durable?'Saving to your account…':'Saving to your account… local recovery unavailable.'):'Saved to your account · available across devices.';
 const notify=()=>{for(const f of listeners)f(status());};
 const request=async(method,body)=>{const r=await fetcher(url,{method,headers,credentials:'same-origin',cache:'no-store',...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});if(!r.ok){const e=Error('Sync HTTP '+r.status);e.status=r.status;throw e;}return r.json();};
 const legacy=new Map(),journal=new Map();
 try{for(let i=0;i<(storage?.length||0);i++){const k=storage.key(i);if(typeof k!=='string')continue;if(belongs(k,scope)){const v=parse(read(k));if(v!==null)legacy.set(k,v);}else if(k.startsWith(journalPrefix)&&belongs(k.slice(journalPrefix.length),scope)){const v=parse(read(k));if(v&&Object.hasOwn(v,'value'))journal.set(k.slice(journalPrefix.length),v);}}}catch{}
 try{const r=await request('GET');if(!Array.isArray(r.entries))throw Error('Invalid cloud response');for(const e of r.entries){if(!belongs(e.key,scope)||!Number.isSafeInteger(e.revision)||e.revision<1)throw Error('Invalid cloud entry');values.set(e.key,e.value);versions.set(e.key,e.revision);}ready=true;}catch{offline=true;for(const [k,v] of legacy)values.set(k,v);}
 function queue(k,v,revision){const entry={value:v,revision};pending.set(k,entry);if(!write(journalPrefix+k,entry))durable=false;if(ready&&!conflicts.has(k))schedule(k);}
 function schedule(k,delay=350){clearTimeout(timers.get(k));timers.set(k,setTimeout(()=>{timers.delete(k);void flush(k);},delay));}
 async function flush(k){
  if(!ready||inflight.has(k)||conflicts.has(k)||!pending.has(k))return;
  const sent=pending.get(k);inflight.add(k);errors.delete(k);notify();
  try{
   const r=await request('PUT',{key:k,value:sent.value,revision:sent.revision});
   if(r.saved!==true||r.revision!==sent.revision+1)throw Error('Invalid acknowledgement');
   versions.set(k,r.revision);
   if(pending.get(k)===sent){pending.delete(k);drop(journalPrefix+k);}
   else{const next=pending.get(k);next.revision=r.revision;write(journalPrefix+k,next);}
  }catch(e){if(e.status===409)conflicts.add(k);else errors.add(k);}
  finally{inflight.delete(k);notify();if(pending.has(k)&&!errors.has(k)&&!conflicts.has(k))schedule(k,0);}
 }
 // Restore explicitly unsynced edits first. A lost response is reconciled
 // by comparing the server value, not by overwriting a newer revision.
 for(const [k,p] of journal){
  if(ready&&versions.has(k)&&same(values.get(k),p.value)){drop(journalPrefix+k);continue;}
  const rev=versions.get(k)||0;
  if(ready&&(p.revision===rev||p.revision===null&&rev===0)){values.set(k,p.value);queue(k,p.value,rev);}
  else if(!ready){values.set(k,p.value);pending.set(k,p);}
  else{pending.set(k,p);conflicts.add(k);}
 }
 // Import missing legacy records only. Remote resets are durable null
 // tombstones, so a second device cannot resurrect deleted card text.
 for(const [k,v] of legacy)if(!values.has(k)&&!pending.has(k)){values.set(k,v);queue(k,v,ready?0:null);}
 if(ready)for(const [k,v] of values){if(conflicts.has(k))continue;if(v===null)drop(k);else write(k,v);}
 function set(k,v){
  if(!belongs(k,scope))throw Error('Wrong broadcast storage scope');
  if(values.has(k)&&same(values.get(k),v))return;
  if(conflicts.has(k))throw Error('Sync conflict; copy unsynced changes before continuing');
  values.set(k,v);if(v===null)drop(k);else write(k,v);
  const old=pending.get(k),revision=old?old.revision:ready?(versions.get(k)||0):null;
  queue(k,v,revision);notify();
 }
 return {cloud:true,getItem:k=>values.has(k)?JSON.stringify(values.get(k)):null,setItem:(k,v)=>{const parsed=JSON.parse(v);set(k,parsed);},removeItem:k=>set(k,null),
  subscribe(f){listeners.add(f);f(status());return()=>listeners.delete(f);},
  retry(){for(const k of pending.keys())if(!conflicts.has(k))schedule(k,0);notify();},
  recovery(){return JSON.stringify([...pending].map(([key,p])=>({key,value:p.value,revision:p.revision})),null,2);},
  get pendingCount(){return pending.size;},get conflictCount(){return conflicts.size;},get ready(){return ready;}
 };
}
window.LaminaBroadcastSync={open,belongs};
})();
