(() => {
 const $=id=>document.getElementById(id);
 const endpoint='/api/pilot/admin/parser-testing';
 const output=$('achievementResults'), status=$('achievementStatus'), run=$('achievementRun'), stop=$('achievementStop');
 if(!output||!status||!run||!stop)return;
 let cancelled=false;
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
  for(const rule of result.results){
   const row=document.createElement('details'), label=document.createElement('summary'), evidence=document.createElement('pre');
   label.textContent=rule.id+' | '+rule.status+(rule.provisional?' (provisional)':'');
   evidence.textContent=JSON.stringify({side:rule.side,turn:rule.turn,reason:rule.reason,evidence:rule.evidence},null,2);
   evidence.style.whiteSpace='pre-wrap';row.append(label,evidence);group.append(row);
  }
  output.append(group);
 }
 run.addEventListener('click',async()=>{
  cancelled=false;run.disabled=true;stop.disabled=false;output.replaceChildren();
  const totals={matched:0,'not-matched':0,unresolved:0};let done=0,failed=0;
  try{
   const scope=$('achievementScope').value;
   const ids=scope==='single'?[$('achievementReplay').value.trim()]: (await request('?scope='+scope)).ids;
   if(!ids.length||!ids[0])throw new Error('No replays selected');
   for(const replay of ids){
    if(cancelled)break;
    status.textContent='Checking '+(done+failed+1)+' of '+ids.length;
    try{
     const result=await request('',{action:'achievement-preview',replay});
     render(result);for(const key of Object.keys(totals))totals[key]+=result.counts[key];done++;
    }catch{failed++;}
   }
   status.textContent=(cancelled?'Stopped. ':'')+done+' checked, '+failed+' unavailable, '+(ids.length-done-failed)+' not checked. '+totals.matched+' matched, '+totals['not-matched']+' unmatched, '+totals.unresolved+' unresolved.';
  }catch(e){status.textContent=e.message;}
  finally{run.disabled=false;stop.disabled=true;}
 });
})();
