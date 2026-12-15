// Read-only mobile corpus collector. No storage, external requests or parser writes.
const endpoint='/api/pilot/admin/parser-testing',idPattern=/^[a-z0-9][a-z0-9-]{4,179}$/i;
const redact=s=>s.toLowerCase().replace(/-[a-z0-9]{31}pw$/i,'');
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const unique=a=>[...new Set(a.filter(Boolean))];
const bytes=s=>new TextEncoder().encode(s);
export function mergeInventory(inputs){
 const inventory={},jobs=new Map();
 for(const scope of ['historical','current']){
  const x=inputs[scope];
  if(!x?.testOnly||!x.readOnly||!Array.isArray(x.ids)||x.limited!==false)throw Error('Inventory unavailable or truncated');
  inventory[scope]={count:x.ids.length,limited:false,sources:x.sources};
  const scopeKeys=new Set();
  for(const full of x.ids){
   if(typeof full!=='string'||!idPattern.test(full))throw Error('Invalid inventory ID');
   const key=redact(full);
   if(scopeKeys.has(key))throw Error('Duplicate ID inside scope; inventory needs review');
   scopeKeys.add(key);
   const job=jobs.get(key)||{battleId:key,scopes:[],links:[],status:'pending',attempts:[]};
   job.scopes.push(scope);if(!job.links.includes(full))job.links.push(full);
   jobs.set(key,job);
  }
 }
 return {inventory,jobs:[...jobs.values()]};
}
export function screen(raw){
 if(typeof raw?.log!=='string'||bytes(raw.log).length>512*1024)return 'invalid';
 const lines=raw.log.split(/\r?\n/);if(lines.length>10000)return 'invalid';
 const rows=lines.map(l=>l.split('|')).filter(r=>r[0]===''&&r[1]);
 const vals=k=>unique(rows.filter(r=>r[1]===k).map(r=>norm(r[2])));
 const formats=unique([norm(raw.format),norm(raw.formatid),...vals('tier')]),gens=vals('gen'),types=vals('gametype');
 const players=unique(rows.filter(r=>r[1]==='player'&&r[2]&&r[3]).map(r=>r[2]));
 const turns=rows.filter(r=>r[1]==='turn').map(r=>Number(r[2]));
 if(rows.filter(r=>r[1]==='win'&&r[2]).length!==1||rows.some(r=>r[1]==='tie')||!players.includes('p1')||!players.includes('p2')||!turns.length||turns.some((n,i)=>!Number.isInteger(n)||n<1||(i>0&&n<=turns[i-1])))return 'invalid';
 if(formats.some(f=>f!=='gen9championsnatdexdraft')||gens.some(g=>g!=='9')||types.some(t=>t!=='singles')||players.some(p=>!['p1','p2'].includes(p)))return 'incompatible';
 if(!formats.length||gens.length!==1||types.length!==1)return 'unknown';
 return 'candidate';
}
export function exportBundle(state,now=new Date().toISOString()){
 return {version:1,acquiredAt:now,source:'parser-testing-hub',partial:state.jobs.some(j=>j.status==='pending'),inventory:state.inventory,records:state.jobs.map(j=>({battleId:j.battleId,scopes:j.scopes,status:j.status,attempts:j.attempts,...(j.status==='retrieved'?{raw:j.raw,hubSha:j.hubSha}:{})}))};
}
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const safeCode=x=>typeof x==='string'&&/^[A-Z0-9_]{1,48}$/.test(x)?x:'UNKNOWN_ERROR';
async function request(query='',body){
 const r=await fetch(endpoint+query,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 if(r.status===401||r.status===403)throw Object.assign(Error('Site administrator sign-in required'),{auth:true});
 let data;try{data=await r.json();}catch{data={};}
 return {status:r.status,data};
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),set=(id,value)=>{$(id).textContent=String(value);};
 let state=null,busy=false,paused=false,used=0;
 const cap=32*1024*1024;
 function refresh(){
  const jobs=state?.jobs||[],got=jobs.filter(j=>j.status==='retrieved'),failed=jobs.filter(j=>j.status==='unavailable'),pending=jobs.filter(j=>j.status==='pending');
  set('historical',state?.inventory.historical.count??'–');set('current',state?.inventory.current.count??'–');set('unique',state?jobs.length:'–');set('overlap',state?jobs.filter(j=>j.scopes.length===2).length:'–');
  set('retrieved',got.length);set('candidate',got.filter(j=>j.screen==='candidate').length);set('excluded',got.filter(j=>j.screen!=='candidate').length);set('failed',failed.length);
  $('progress').max=Math.max(jobs.length,1);$('progress').value=got.length+failed.length;
  $('scan').disabled=busy||!!state;$('authorize').disabled=busy;
  $('start').disabled=busy||!$('authorize').checked||!pending.length;
  $('retry').disabled=busy||!$('authorize').checked||!failed.length;
  $('pause').disabled=!busy||!state||paused;$('download').disabled=busy||!state||!$('authorize').checked;
  $('summary').disabled=busy||!state;$('clear').disabled=busy||!state;
  const reasons=new Map();for(const j of failed){const code=j.attempts.at(-1)?.code||'UNKNOWN_ERROR';reasons.set(code,(reasons.get(code)||0)+1);}
  $('failures').replaceChildren(...[...reasons].map(([code,count])=>{const l=document.createElement('li');l.textContent=code+': '+count;return l;}));
 }
 $('authorize').onchange=refresh;
 $('scan').onclick=async()=>{busy=true;refresh();set('status','Scanning authorised Hub inventory…');try{
  const inputs={};for(const scope of ['historical','current']){const r=await request('?scope='+scope);if(r.status!==200)throw Error('Inventory unavailable');inputs[scope]=r.data;}
  state=mergeInventory(inputs);set('status',state.jobs.length+' unique IDs found. Confirm authorisation to acquire.');
 }catch(e){set('status',e.auth?'Sign in as site administrator and retry.':'Inventory unavailable, invalid or truncated. No census claimed.');}finally{busy=false;refresh();}};
 async function acquire(j){
  for(const replay of [...j.links].sort((a,b)=>b.length-a.length)){
   for(let i=0;i<2;i++){
    if(paused)return;
    try{
     const {status,data}=await request('',{action:'acquire-log',replay});
     const retryable=data.retryable===true||status===429||status>=500;
     const code=status===200?'RESPONSE_VALIDATION':safeCode(data.code||'HTTP_'+status);
     if(status===200&&data.testOnly===true&&data.readOnly===true&&data.replayId===j.battleId&&typeof data.raw?.log==='string'&&bytes(data.raw.log).length<=512*1024&&await sha(data.raw.log)===data.logSha){
      const size=bytes(data.raw.log).length;
      if(used+size>cap)throw Object.assign(Error('Memory cap reached'),{cap:true});
      j.raw={log:data.raw.log,format:typeof data.raw.format==='string'?data.raw.format:'',formatid:typeof data.raw.formatid==='string'?data.raw.formatid:''};j.hubSha=data.logSha;j.screen=screen(j.raw);j.status='retrieved';used+=size;j.attempts.push({status,code:'OK',retryable:false});return;
     }
     j.attempts.push({status,code,retryable});if(!retryable)break;
    }catch(e){if(e.auth||e.cap)throw e;j.attempts.push({code:'NETWORK_ERROR',retryable:true});}
    if(i===0&&!paused)await wait(1500);
   }
  }
  if(!paused)j.status='unavailable';
 }
 async function run(retry){
  if(busy||!state||!$('authorize').checked)return;
  busy=true;paused=false;if(retry)for(const j of state.jobs)if(j.status==='unavailable')j.status='pending';refresh();
  let message='Acquisition complete. Export the private bundle.',consecutive=0;
  try{for(const j of state.jobs){if(paused){message='Paused. Resume or download partial bundle.';break;}if(j.status!=='pending')continue;
    set('status','Acquiring '+(state.jobs.filter(x=>x.status!=='pending').length+1)+' / '+state.jobs.length+'…');
    await acquire(j);refresh();
    consecutive=j.status==='unavailable'&&j.attempts.at(-1)?.retryable?consecutive+1:0;
    if(consecutive>=3){message='Repeated temporary failures. Resume or retry later.';break;}if(!paused)await wait(350);
  }}catch(e){message=e.auth?'Authorization lost. Sign in again before resuming.':e.cap?'32 MB memory cap reached. Download partial bundle; remaining IDs are pending.':'Acquisition stopped. Resume or export partial bundle.';}
  finally{busy=false;paused=false;set('status',message);refresh();}
 }
 $('start').onclick=()=>run(false);$('retry').onclick=()=>run(true);$('pause').onclick=()=>{paused=true;set('status','Pausing after current request…');refresh();};
 function download(name,obj){const url=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 $('download').onclick=()=>{if(!busy&&state&&$('authorize').checked){const b=exportBundle(state);download('PRIVATE-research-corpus'+(b.partial?'-partial':'')+'.json',b);}};
 $('summary').onclick=()=>{if(!busy&&state){const counts={};for(const j of state.jobs){const k=j.status==='retrieved'?j.screen:j.status;counts[k]=(counts[k]||0)+1;}download('research-screening-summary.json',{version:1,counts,inventory:{historical:state.inventory.historical.count,current:state.inventory.current.count,unique:state.jobs.length},compatible:0,note:'Preliminary screening only; no ruleset approval or identity/hash deduplication across distinct IDs.'});}};
 $('clear').onclick=()=>{if(!busy&&confirm('Discard in-memory logs and inventory? Export first if needed.')){state=null;used=0;$('authorize').checked=false;set('status','Session cleared.');refresh();}};
 refresh();
}
