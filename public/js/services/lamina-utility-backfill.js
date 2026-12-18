/* Site-admin workflow: separately audit then apply exact, server-derived
 * utility sidecars. No private replay IDs, raw logs or parser payloads. */
(function(global){
'use strict';
const endpoint='/api/pilot/admin/utility-backfill';
const labels={completedPivots:'Completed pivots',hazardsSet:'Hazards set',ownHazardTypesCleared:'Own hazard types cleared',otherHazardTypesCleared:'Other hazard types cleared',ownClearTurns:'Own clearance turns'};
const node=(tag,cls='',text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=String(text);return el;};
const button=(label,fn,cls='small-button')=>{const b=node('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
const batches=(items,size=4)=>Array.from({length:Math.ceil(items.length/size)},(_,i)=>items.slice(i*size,(i+1)*size));
async function request(path,payload){
 const response=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(45000),...(payload?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})});
 let body;try{body=await response.json();}catch{throw Error('Utility service returned an invalid response.');}
 if(!response.ok)throw Error(body.error||'Utility service unavailable.');
 return body;
}
const safeError=e=>e?.name==='TimeoutError'?'Request timed out. Refresh the plan before retrying.':String(e?.message||'Utility operation unavailable.').slice(0,200);
function render(root,{allowed,preferredLeague,onSaved=()=>{}}){
 const panel=node('section','card admin-testing-panel utility-backfill-panel');
 panel.append(node('h3','','Historical utility evidence'),node('p','small muted','Audit the active season’s eligible stored battles, then apply only verified utility evidence. Official scores, replay results, achievements, parser releases and legacy replay records are not changed.'));
 const controls=node('div','toolbar'),label=node('label','filter-field','Active season'),select=node('select');select.setAttribute('aria-label','Utility backfill season');select.disabled=true;label.append(select);
 let seasons=[],plan=null,review=[],busy=false,stopped=false,serial=0,phase='idle',auditComplete=false;
 const status=node('p','small muted');status.setAttribute('role','status');const report=node('div','admin-test-results');
 const valid=()=>panel.isConnected&&allowed();
 const refresh=button('Refresh plan',()=>void loadPlan());
 const audit=button('Audit missing evidence',()=>void run('audit'),'small-button primary-action');
 const apply=button('Apply verified backfill',()=>{if(!busy&&ready().length&&auditComplete&&global.confirm('Add the verified utility sidecars to '+ready().length+' eligible replay records? All existing official statistics and results remain unchanged.'))void run('apply');});
 const stop=button('Stop after current batch',()=>{stopped=true;stop.disabled=true;status.textContent='Stopping after the current batch finishes…';});
 const ready=()=>review.filter(x=>x.status==='ready'&&typeof x.proof==='string');
 function selectSeason(){return seasons[Number(select.value)]||null;}
 function paint(){
  if(!valid())return;
  refresh.disabled=busy||!selectSeason();audit.disabled=busy||!plan?.missing;apply.disabled=busy||!auditComplete||!ready().length||plan?.writesEnabled!==true;stop.disabled=!busy||phase==='plan'||stopped;select.disabled=busy||!seasons.length;
  apply.textContent=ready().length?'Apply '+ready().length+' verified replays':'Apply verified backfill';
  report.replaceChildren();
  if(plan){
   const line=node('p','small muted',plan.eligible+' eligible fixture replays · '+plan.existing+' already have utility evidence · '+plan.missing+' missing · '+plan.excluded+' non-eligible canonical · '+plan.conflicts+' conflicts · '+plan.legacyOnly+' legacy-only (untouched)');
   report.append(line);
   if(plan.writesEnabled!==true)report.append(node('p','alert','Replay writes are disabled. Auditing remains available.'));
  }
  if(!review.length)return;
  const counts={},metrics={},unallocated={},reasons={};let checks=0;
  for(const row of review){counts[row.status]=(counts[row.status]||0)+1;checks+=row.checks||0;for(const [k,v] of Object.entries(row.counts||{}))metrics[k]=(metrics[k]||0)+v;for(const [k,v] of Object.entries(row.unallocated||{}))unallocated[k]=(unallocated[k]||0)+v;if(row.reason)reasons[row.reason]=(reasons[row.reason]||0)+1;}
  report.append(node('p','small muted',Object.entries(counts).map(([k,v])=>v+' '+k).join(' · ')+' · '+checks+' reconciliation checks'));
  if(Object.keys(metrics).length){
   const table=node('table','stats-table'),head=node('thead'),tr=node('tr');for(const h of ['Observed utility','Events','Unallocated'])tr.append(node('th','',h));head.append(tr);const body=node('tbody');
   for(const [k,value] of Object.entries(metrics)){const row=node('tr');for(const v of [labels[k]||k,value,unallocated[k]||0])row.append(node('td','',v));body.append(row);}
   table.append(head,body);const wrap=node('div','stats-scroll');wrap.append(table);report.append(wrap);
  }
  if(Object.keys(reasons).length){const details=node('details','stat-reveal');details.append(node('summary','','Skipped or unavailable evidence'));for(const [reason,count] of Object.entries(reasons))details.append(node('p','small muted',count+' · '+reason.replaceAll('_',' ')));report.append(details);}
 }
 async function loadPlan({preserve=false}={}){
  if(!valid()||busy||!selectSeason())return;
  busy=true;phase='plan';const selected=selectSeason(),n=++serial;if(!preserve){plan=null;review=[];auditComplete=false;}status.textContent='Checking fixture eligibility and stored evidence…';paint();
  try{
   const next=await request(endpoint+'?league='+encodeURIComponent(selected.leagueId)+'&season='+encodeURIComponent(selected.seasonId));
   if(!valid()||n!==serial)return;
   plan=next;status.textContent=next.missing?'Ready to audit missing historical evidence.':'No eligible replays need a backfill.';
  }catch(e){if(valid()&&n===serial)status.textContent=safeError(e);}
  finally{if(valid()&&n===serial){busy=false;phase='idle';paint();}}
 }
 async function run(action){
  if(!valid()||busy||!plan||!selectSeason())return;
  const selected=selectSeason(),n=++serial,items=action==='audit'?plan.entries.filter(x=>x.status==='missing').map(x=>({token:x.token})):ready().map(x=>({token:x.token,proof:x.proof}));
  if(!items.length)return;
  if(action==='audit'){review=[];auditComplete=false;}
  busy=true;phase=action;stopped=false;let done=0,saved=0,failed=false;const incoming=[];
  status.textContent=(action==='audit'?'Auditing':'Applying')+' 0 / '+items.length;paint();
  try{
   for(const group of batches(items)){
    if(!valid()||stopped||n!==serial)break;
    const r=await request(endpoint,{action,league:selected.leagueId,season:selected.seasonId,items:group,...(action==='apply'?{confirm:true}:{})});
    if(!Array.isArray(r.results)||r.results.length!==group.length)throw Error('Incomplete batch response; refresh before retrying.');
    if(!valid()||n!==serial)return;
    incoming.push(...r.results);done+=group.length;saved+=r.results.filter(x=>x.status==='saved').length;
    const present=new Set(r.results.filter(x=>x.status==='saved'||x.status==='existing').map(x=>x.token));
    for(const entry of plan.entries)if(present.has(entry.token))entry.status='existing';
    plan.existing=plan.entries.filter(x=>x.status==='existing').length;plan.missing=plan.entries.filter(x=>x.status==='missing').length;
    // On conflict, don't apply later replays against a potentially changed plan.
    if(action==='apply'&&r.results.some(x=>x.status==='conflict'||x.status==='rejected'||x.status==='unavailable'))stopped=true;
    review=action==='audit'?incoming.slice():[...review.filter(x=>!incoming.some(y=>y.token===x.token)),...incoming];
    status.textContent=(action==='audit'?'Audited ':'Applied ')+done+' / '+items.length;paint();
   }
  }catch(e){failed=true;if(valid()&&n===serial)status.textContent=safeError(e);}
  finally{
   if(valid()&&n===serial){
    busy=false;phase='idle';
    if(action==='audit')auditComplete=done===items.length&&!failed;
    else{auditComplete=false;if(saved||stopped||failed)onSaved();}
    if(!failed)status.textContent=action==='audit'?(auditComplete?'Audit complete. Review the totals before applying.':'Audit stopped. Run a fresh audit to resume.'):(saved+' protected-field-verified sidecars saved. '+(stopped?'Stopped: '+(incoming.find(x=>x.reason)?.reason||'stopped by administrator').replaceAll('_',' ')+'. Refresh the plan to retry remaining replays.':'Refresh the plan to verify remaining coverage.'));
    paint();
   }
  }
 }
 select.addEventListener('change',()=>void loadPlan());
 controls.append(label,refresh,audit,apply,stop);panel.append(controls,status,report);root.append(panel);paint();
 status.textContent='Loading active seasons…';
 void request('/api/pilot/admin/parser-testing?scope=seasons').then(data=>{
  if(!valid())return;
  seasons=Array.isArray(data.seasons)?data.seasons:[];select.replaceChildren();
  seasons.forEach((x,i)=>select.append(new Option(x.leagueName+' · '+x.seasonName,String(i))));
  const preferred=seasons.findIndex(x=>x.leagueId===preferredLeague);if(preferred>=0)select.value=String(preferred);
  if(!seasons.length){status.textContent='No active seasons available.';paint();return;}
  void loadPlan();
 }).catch(e=>{if(valid()){status.textContent=safeError(e);paint();}});
}
global.LaminaUtilityBackfill={render,batches};
})(globalThis);
