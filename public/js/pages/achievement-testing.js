(() => {
 const $=id=>document.getElementById(id);
 const endpoint='/api/pilot/admin/parser-testing';
 const output=$('achievementResults'), status=$('achievementStatus'), run=$('achievementRun'), stop=$('achievementStop');
 if(!output||!status||!run||!stop)return;
 let cancelled=false, report=null;
 const controls=document.createElement('div'), filter=document.createElement('select'), download=document.createElement('button');
 filter.setAttribute('aria-label','Filter achievement results');
 for(const [value,label] of [['all','All results'],['matched','Matched'],['not-matched','Unmatched'],['unresolved','Unresolved']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;filter.append(option);
 }
 download.type='button';download.textContent='Export JSON';download.disabled=true;
 controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
 controls.append(filter,download);output.before(controls);
 filter.addEventListener('change',()=>{output.replaceChildren();for(const result of report?.results||[])render(result);});
 download.addEventListener('click',()=>{
  if(!report)return;
  const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download='lamina-achievement-audit.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 stop.addEventListener('click',()=>{cancelled=true;stop.disabled=true;});
 async function request(query='',payload){
  const response=await fetch(endpoint+query,{credentials:'same-origin',cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
  const data=await response.json();
  if(!response.ok)throw new Error('Request failed ('+response.status+')');
  return data;
 }
 function render(result){
  const group=document.createElement('details'), heading=document.createElement('summary');
  heading.textContent=result.replayId+' | '+result.counts.matched+' matched, '+result.counts['not-matched']+' unmatched, '+result.counts.unresolved+' unresolved';
  group.append(heading);
  const visible=result.results.filter(rule=>filter.value==='all'||rule.status===filter.value);
  if(!visible.length)return;
  heading.style.overflowWrap='anywhere';
  for(const rule of visible){
   const row=document.createElement('details'), label=document.createElement('summary'), evidence=document.createElement('pre');
   label.textContent=rule.id+' | '+rule.status+(rule.provisional?' (provisional)':'');
   evidence.textContent=JSON.stringify({side:rule.side,turn:rule.turn,reason:rule.reason,evidence:rule.evidence},null,2);
   evidence.style.whiteSpace='pre-wrap';evidence.style.overflowWrap='anywhere';row.append(label,evidence);group.append(row);
  }
  output.append(group);
 }
 run.addEventListener('click',async()=>{
  cancelled=false;run.disabled=true;stop.disabled=false;output.replaceChildren();
  const totals={matched:0,'not-matched':0,unresolved:0};let done=0,failed=0;
  report=null;download.disabled=true;
  try{
   const scope=$('achievementScope').value;
   const ids=scope==='single'?[$('achievementReplay').value.trim()]: (await request('?scope='+scope)).ids;
   if(!ids.length||!ids[0])throw new Error('No replays selected');
   report={schemaVersion:1,scope,startedAt:new Date().toISOString(),selectedIds:ids,results:[],failures:[],totals,complete:false};
   for(const replay of ids){
    if(cancelled)break;
    status.textContent='Checking '+(done+failed+1)+' of '+ids.length;
    try{
     const result=await request('',{action:'achievement-preview',replay});
     report.results.push(result);render(result);for(const key of Object.keys(totals))totals[key]+=result.counts[key];done++;
    }catch(e){failed++;report.failures.push({replayId:replay,reason:e.message});}
   }
   status.textContent=(cancelled?'Stopped. ':'')+done+' checked, '+failed+' unavailable, '+(ids.length-done-failed)+' not checked. '+totals.matched+' matched, '+totals['not-matched']+' unmatched, '+totals.unresolved+' unresolved.';
  }catch(e){status.textContent=e.message;}
  finally{if(report){report.finishedAt=new Date().toISOString();report.complete=report.results.length+report.failures.length===report.selectedIds.length;report.cancelled=cancelled;download.disabled=false;}run.disabled=false;stop.disabled=true;}
 });
})();
