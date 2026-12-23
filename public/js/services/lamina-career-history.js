(function(global){
'use strict';
const n=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=String(text);return x;};
const button=(title,action,cls='small-button')=>{const b=n('button',cls,title);b.type='button';b.addEventListener('click',action);return b;};
const field=(title,x)=>{const l=n('label','ch-field');l.append(n('span','',title),x);return l;};
const headers=['type','coach','team','pokemon'];
const encode=rows=>[headers,...rows.map(x=>x.type==='pending'?x.original:x).map(x=>[x.type,x.userId||x.coach,x.team,x.pokemon?.name||x.pokemon||''])].map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n');
// Quoted CSV cells, embedded delimiters and escaped quotes. No spreadsheet
// formulas are executed; imported names are always rendered as text.
function parseCSV(source){
 const s=String(source).replace(/^\uFEFF/,'');if(s.length>300000)throw Error('CSV exceeds the 300 KB limit.');
 if(!s.trim())throw Error('Paste or upload the historical records CSV.');
 const delimiter=s.split(/\r?\n/,1)[0].includes('\t')?'\t':',',table=[];let row=[],cell='',quoted=false,closed=false;
 const push=()=>{row.push(cell.trim());cell='';closed=false;};
 const finish=()=>{push();if(row.some(Boolean))table.push(row);row=[];};
 for(let i=0;i<s.length;i++){
  const c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c===delimiter){push();continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;finish();continue;}
  if(c==='"'){if(cell.trim()||closed)throw Error('Unexpected quote in CSV.');cell='';quoted=true;continue;}
  if(closed&&!/\s/.test(c))throw Error('Unexpected character after quoted CSV field.');if(!closed)cell+=c;
 }
 if(quoted)throw Error('Unclosed quoted CSV field.');finish();
 const head=table.shift()||[];if(head.length!==4||head.map(x=>x.toLowerCase()).join(',')!==headers.join(','))throw Error('Use the header: type,coach,team,pokemon');
 if(table.length>800||!table.length)throw Error('Provide between 1 and 800 records.');
 return table.map((r,i)=>{if(r.length!==4)throw Error('Row '+(i+2)+' must have four columns.');return Object.fromEntries(headers.map((k,j)=>[k,r[j]]));});
}
function render(root,{valid,load,post,onSaved,canArchive=false}){
 const panel=n('section','panel ch-panel'),h=n('div','panel-title');h.append(n('h3','','Historical career import'));panel.append(h,n('p','subtitle','Import post-draft Teams sheets and historical honors from Excel workbooks or CSV. Unmatched records stay pending; departed coaches are ignored. Official season records and achievements are not changed.'));
 const status=n('p','ch-status'),tracker=n('div','ch-tracker'),meter=n('progress','ch-progress');status.setAttribute('role','status');status.setAttribute('aria-live','polite');meter.setAttribute('aria-label','Operation progress');meter.hidden=true;tracker.append(status,meter);panel.append(tracker);root.append(panel);
 function progress(message,done=null,total=null){status.textContent=message;meter.hidden=false;if(total>0&&done!==null){meter.max=total;meter.value=done;}else meter.removeAttribute('value');}

 const content=n('div','ch-content');panel.append(content);let generation=0,busy=false,preview=null,data,batch=[],batchPreview=null,pendingData=null,resolution=null;
 const invalidate=()=>{preview=null;review.replaceChildren();save.disabled=true;};
 const season=n('select'),name=n('input'),csv=n('textarea'),file=n('input'),review=n('div','ch-review'),save=button('Save verified history',()=>void commit(),'primary-action'),clear=button('Remove saved import',()=>void remove()),previewBtn=button('Preview import',()=>void inspect(),'primary-action');
 name.maxLength=100;name.placeholder='e.g. Season 2';csv.rows=10;csv.placeholder='type,coach,team,pokemon\nroster,coach-name,Historical team,Pikachu\nchampion,coach-name,Historical team,\nmvp,coach-name,Historical team,Pikachu';
 file.type='file';file.multiple=true;file.accept='.xlsx,.xls,.csv,.tsv,.json';const nameField=field('Historical season name',name);
 const directory=n('details','ch-directory');directory.append(n('summary','','Coach directory'));const search=n('input');search.type='search';search.placeholder='Find a coach';search.setAttribute('aria-label','Search coach directory');const people=n('div','ch-people');directory.append(search,people);
 const official=n('p','ch-note'),honorsOnly=n('input');honorsOnly.type='checkbox';
 const honorMode=n('label','ch-note ch-honors-mode');honorMode.append(honorsOnly,n('span','',' Hall of Fame only (add missing awards, preserve saved history)'));
 const fields=n('div','ch-fields');fields.append(field('Season',season),nameField,official,honorMode,field('Upload season workbooks, import pack or CSV',file),field('Historical records',csv));
 const download=button('Download CSV template',()=>{const a=n('a');a.href=URL.createObjectURL(new Blob(['type,coach,team,pokemon\n'],{type:'text/csv;charset=utf-8'}));a.download='lamina-career-history-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
 const batchSelect=n('select'),batchField=field('Workbook season',batchSelect),batchNotes=n('div','ch-note'),batchReview=n('div','ch-review');
 const previewAllBtn=button('Preview all seasons',()=>void previewAll()),saveAllBtn=button('Save verified seasons',()=>void saveAll(),'primary-action');
 const archiveBtn=button('Archive all saved replay links',()=>void archiveBatch());
 batchField.hidden=true;archiveBtn.hidden=true;previewAllBtn.hidden=true;saveAllBtn.hidden=true;saveAllBtn.disabled=true;fields.append(batchField,batchNotes);
 const actions=n('div','ch-actions');actions.append(download,previewBtn,save,clear,previewAllBtn,saveAllBtn,archiveBtn);
 const receipt=n('div','ch-receipt'),resolver=n('div','ch-resolver'),groupArea=n('div','ch-resolve-groups'),resolutionReview=n('div','ch-review');
 const resolveBtn=button('Resolve pending history',()=>void openResolver(),'primary-action'),closeResolverBtn=button('Back to imports',()=>showResolver(false)),resolvePreviewBtn=button('Preview resolutions',()=>void previewResolution(),'primary-action'),resolveSaveBtn=button('Save resolutions',()=>void saveResolution(),'primary-action');
 const resolveActions=n('div','ch-actions');resolveActions.append(resolvePreviewBtn,resolveSaveBtn,closeResolverBtn);resolveSaveBtn.disabled=true;resolver.hidden=true;
 resolver.append(n('h4','','Resolve pending history'),n('p','ch-note','Choose each historical coach or Pokémon name once. Existing verified imports remain untouched. Unmatched records stay pending.'),groupArea,resolveActions,resolutionReview);
 const battlePanel=n('section','ch-receipt ch-battle-panel'),battleMetrics=n('div','ch-counts'),battleDetails=n('div','ch-battle-details'),battleActions=n('div','ch-actions'),battleMessage=n('p','ch-note');
 const battleCheck=button('Check replay archive',()=>void checkBattles()),battleProcess=button('Process archived battles',()=>void processBattles(false),'primary-action'),battleRetry=button('Retry failed replays',()=>void processBattles(true)),battlePause=button('Pause after current batch',()=>{battleStop=true;battlePause.disabled=true;battleMessage.textContent='Pausing after this batch…';});
 let battleBusy=false,battleStop=false,battleStatus=null;
 battleProcess.disabled=battleRetry.disabled=true;battlePause.hidden=true;
 battlePanel.append(n('h4','','Historical battle records'),n('p','ch-note','Process already archived replay links into career-only battle evidence. Live fixtures and achievements stay unchanged.'),battleMetrics,battleActions,battleMessage,battleDetails);
 battleActions.append(battleCheck,battleProcess,battleRetry,battlePause);
 battlePanel.hidden=!canArchive;
 content.append(receipt,battlePanel,resolveBtn,resolver,fields,directory,actions,review,batchReview);resolveBtn.hidden=true;

 save.disabled=true;clear.disabled=true;content.hidden=true;
 const active=()=>valid()&&root.isConnected;
 function paintPeople(){people.replaceChildren();const q=search.value.trim().toLowerCase();for(const m of (data?.members||[]).filter(m=>[m.name,m.id,...m.aliases,...(m.previousNames||[])].some(x=>String(x).toLowerCase().includes(q)))){const row=n('div','ch-person'),copy=n('div');copy.append(n('strong','',m.name),n('small','ch-note',[...m.aliases,...(m.previousNames||[]).map(x=>x+' (former alias)'), m.status==='removed'?'Former member':'Active member'].join(' · ')),n('code','',m.id));row.append(copy,button('Copy ID',async()=>{try{await navigator.clipboard.writeText(m.id);status.textContent='Member ID copied.';}catch{status.textContent='Select and copy the ID shown in the directory.';}}));people.append(row);}if(!people.children.length)people.append(n('p','ch-note','No matching members.'));}
 function disabled(value){busy=value;if(!value)meter.hidden=true;for(const x of [season,name,csv,file,honorsOnly,previewBtn,batchSelect,archiveBtn,previewAllBtn,resolveBtn,resolvePreviewBtn,closeResolverBtn,...groupArea.querySelectorAll('select,input')])x.disabled=value;save.disabled=value||!preview;saveAllBtn.disabled=value||!batchPreview?.length;resolveSaveBtn.disabled=value||!resolution?.work?.length;clear.disabled=value||!data?.seasons.find(s=>s.ref===season.value)?.saved;}
 function paintReceipt(){
  receipt.replaceChildren();const entries=data?.receipt?.seasons||[],coaches=data?.receipt?.coaches||[],sum=k=>entries.reduce((n,e)=>n+(Number(e[k])||0),0);
  const saved=sum('saved'),visible=sum('career'),pending=sum('pending');resolveBtn.hidden=!pending;
  receipt.append(n('h4','','Historical import status'));
  const cards=n('div','ch-counts');for(const [label,value] of [['Seasons saved',entries.length],['Verified records stored',saved],['Eligible for Careers',visible],['Pending review',pending]]){const card=n('div','ch-count');card.append(n('strong','',value),n('span','',label));cards.append(card);}
  receipt.append(cards,n('p','ch-note',entries.length?'Eligibility uses the same account-ID projection as Careers. Pending or superseded records do not count.':'No historical season records are saved for this league yet.'));
  if(!entries.length)return;
  const d=n('details','ch-directory');d.append(n('summary','','Review saved seasons and coach careers'));
  for(const e of entries){const row=n('div','ch-status-row');row.append(n('strong','',e.name),n('span','',e.saved+' stored · '+e.career+' eligible · '+e.pending+' pending'),n('small','ch-note',e.draft+' draft picks · '+e.roster+' roster entries · '+e.champion+' championships · '+e.mvp+' MVPs'));if(e.saved!==e.career)row.append(n('small','ch-note','Some stored records are superseded by official history or are not eligible for an active account.'));d.append(row);}
  const people=n('details','ch-directory');people.append(n('summary','','View coach totals ('+coaches.length+' accounts)'));
  for(const m of coaches){const row=n('div','ch-status-row');row.append(n('strong','',m.name),n('span','',m.seasons+' seasons · '+m.draft+' draft picks · '+m.roster+' roster entries · '+m.champion+' championships · '+m.mvp+' MVPs'));people.append(row);}
  receipt.append(d,people);
 }
 async function battleCall(action,extra={}){
  const response=await fetch('/api/pilot/admin/parser-testing',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action,league:data.leagueId,...extra})});
  const x=await response.json();if(!response.ok)throw Error(x.error||'Historical battle records unavailable.');return x;
 }
 function paintBattleSummary(x){
  battleStatus=x;battleMetrics.replaceChildren();
  for(const [label,v] of [['Replay links',x.total],['Parsed logs',x.ready],['Failed',x.failed],['Awaiting processing',x.remaining]]){
   const card=n('div','ch-count');card.append(n('strong','',v),n('span','',label));battleMetrics.append(card);
  }
  battleProcess.disabled=battleBusy||!x.remaining;battleRetry.disabled=battleBusy||!x.failed;
 }
 function paintBattleDetails(x){
  battleDetails.replaceChildren();
  const seasons=n('details','ch-directory');seasons.append(n('summary','','Replay processing by season'));
  for(const e of x.seasons||[]){const row=n('div','ch-status-row');row.append(n('strong','',e.season),n('span','',e.ready+' parsed · '+e.failed+' failed · '+(e.total-e.ready-e.failed)+' waiting'));seasons.append(row);}
  battleDetails.append(seasons);
  if(!x.unmatched?.length)return;
  const panel=n('details','ch-directory');panel.append(n('summary','',x.unmatched.length+' unresolved replay usernames'));panel.append(n('p','ch-note','Link older Showdown names to their current coach once. Unmatched players receive no career credit. A resolved opponent still receives their verified archive result.'));
  const controls=[],members=(data.members||[]).filter(m=>m.status==='active').sort((a,b)=>a.name.localeCompare(b.name));
  for(const entry of x.unmatched){
   const row=n('div','ch-resolve-row'),description=n('div'),select=n('select');description.append(n('strong','',entry.name),n('small','ch-note',entry.count+' replay appearances'));
   select.setAttribute('aria-label','Match replay username '+entry.name);select.append(new Option('Leave unmatched',''));
   const sorted=[...members].sort((a,b)=>Number(entry.suggested?.includes(b.id))-Number(entry.suggested?.includes(a.id))||a.name.localeCompare(b.name));
   for(const m of sorted)select.append(new Option((entry.suggested?.includes(m.id)?'Previous alias: ':'')+m.name+(m.aliases?.length?' · '+m.aliases.slice(0,3).join(', '):''),m.id));
   row.append(description,field('Current coach',select));panel.append(row);controls.push({from:entry.name,select});
  }
  const apply=button('Remember verified replay names',async()=>{
   if(busy||battleBusy||!active())return;
   const coaches=controls.filter(c=>c.select.value).map(c=>({from:c.from,to:c.select.value}));
   if(!coaches.length||!confirm('Remember '+coaches.length+' historical replay names? Only confirmed identities receive career credit.'))return;
   apply.disabled=true;try{const result=await post({action:'remember-coaches',coaches,confirm:true});if(!result.saved)throw Error('Alias save not verified.');onSaved();await checkBattles();battleMessage.textContent=result.added+' historical names remembered.'+(result.conflicts?.length?' Ambiguous names remain unresolved: '+result.conflicts.join(', '):'');}catch(e){battleMessage.textContent=e.message;}finally{apply.disabled=false;}
  },'primary-action');panel.append(apply);battleDetails.append(panel);
 }
 async function checkBattles(){
  if(!canArchive||busy||battleBusy||!data||!active())return;
  battleBusy=true;battleCheck.disabled=true;battleMessage.textContent='Checking saved replay references…';
  try{const x=await battleCall('career-archive-status');if(!active())return;battleBusy=false;paintBattleSummary(x);paintBattleDetails(x);battleMessage.textContent=x.ready+' completed replay logs parsed. '+x.remaining+' awaiting processing.';}
  catch(e){if(active()){battleMessage.textContent=e.message;battleProcess.disabled=battleRetry.disabled=true;}}
  finally{battleBusy=false;battleCheck.disabled=false;}
 }
 async function processBattles(retry){
  if(!canArchive||busy||battleBusy||!active()||!data)return;
  battleBusy=true;battleStop=false;battleCheck.disabled=battleProcess.disabled=battleRetry.disabled=true;battlePause.hidden=false;battlePause.disabled=false;disabled(true);
  let progressed=0;
  try{
   let x=retry?await battleCall('career-archive-retry',{confirm:true}):battleStatus;
   if(!x)x=await battleCall('career-archive-status');
   paintBattleSummary(x);
   while(x.remaining>0&&!battleStop&&active()){
    progress('Processing archived replays · '+(x.ready+x.failed)+' of '+x.total,x.ready+x.failed,x.total);
    battleMessage.textContent='Downloading and parsing completed replay logs. You can pause and resume; finished batches stay saved.';
    const previous=x.remaining;x=await battleCall('career-archive-process');if(!active())return;paintBattleSummary(x);
    if(x.remaining>=previous){if(x.remaining>0)throw Error('No new replay evidence was saved. Check the archive and retry.');break;}progressed+=previous-x.remaining;
   }
   if(active()){const complete=await battleCall('career-archive-status');battleBusy=false;paintBattleSummary(complete);paintBattleDetails(complete);battleMessage.textContent=(battleStop?'Paused. ':'Finished. ')+complete.ready+' parsed · '+complete.failed+' failed · '+complete.remaining+' waiting. Resolved coaches now receive career-only archived battle records.';}
  }catch(e){if(active())battleMessage.textContent='Stopped safely after '+progressed+' attempts. '+e.message;}
  finally{battleBusy=false;if(active()){disabled(false);battleCheck.disabled=false;battlePause.hidden=true;if(battleStatus)paintBattleSummary(battleStatus);if(progressed)onSaved();}}
 }
 function showResolver(open){resolver.hidden=!open;for(const area of [fields,directory,actions,review,batchReview,resolveBtn])area.hidden=open;if(!open){resolveBtn.hidden=!(data?.receipt?.seasons||[]).some(e=>e.pending>0);resolution=null;resolveSaveBtn.disabled=true;}}
 const formSuggestions={'magerna':'Magearna','duraladon':'Duraludon','frosslass':'Froslass','vaniluxe':'Vanilluxe','aegisalsh':'Aegislash','masqurain':'Masquerain','dusk mane necrozma':'Necrozma-Dusk-Mane','krickatune':'Kricketune'};
 let coachControls=[],formControls=[];
 function paintPending(){
  groupArea.replaceChildren();resolutionReview.replaceChildren();resolution=null;coachControls=[];formControls=[];
  const activeMembers=(data?.members||[]).filter(m=>m.status==='active').sort((a,b)=>a.name.localeCompare(b.name));
  const pending=pendingData?.seasons||[];groupArea.append(n('p','ch-note',pending.reduce((n,e)=>n+e.count,0)+' pending rows across '+pending.length+' seasons.'));
  if(pendingData?.coaches?.length){groupArea.append(n('h4','','Coach identities'));for(const c of pendingData.coaches){
   const row=n('div','ch-resolve-row'),copy=n('div'),choice=n('select');copy.append(n('strong','',c.from),n('small','ch-note',c.count+' records · '+c.seasons.join(', ')),n('small','ch-note',c.teams.join(' · ')));
   choice.setAttribute('aria-label','Match '+c.from+' to current coach');choice.append(new Option('Leave pending',''));
   const sorted=[...activeMembers].sort((a,b)=>Number(c.suggested.includes(b.id))-Number(c.suggested.includes(a.id))||a.name.localeCompare(b.name));
   for(const m of sorted){const aliases=[...new Set([...m.aliases,...(m.previousNames||[])])].slice(0,4);choice.append(new Option((c.suggested.includes(m.id)?'Previous alias: ':'')+m.name+(aliases.length?' · '+aliases.join(', '):''),m.id));}
   row.append(copy,field('Current account',choice));groupArea.append(row);coachControls.push({from:c.from,choice});choice.addEventListener('change',resetResolution);
  }}
  if(pendingData?.forms?.length){groupArea.append(n('h4','','Pokémon names'));const list=n('datalist');list.id='ch-catalog-'+Math.random().toString(36).slice(2);for(const name of pendingData.catalog||[])list.append(new Option(name,name));groupArea.append(list);
   for(const f of pendingData.forms){const row=n('div','ch-resolve-row'),copy=n('div'),choice=n('input');copy.append(n('strong','',f.from),n('small','ch-note',f.count+' records'));choice.setAttribute('list',list.id);choice.setAttribute('aria-label','Correct '+f.from);choice.placeholder='Search catalogue or leave pending';
    const suggested=formSuggestions[f.from.trim().toLowerCase()],exact=(pendingData.catalog||[]).find(x=>suggested&&x.toLowerCase()===suggested.toLowerCase());if(exact)choice.value=exact;
    row.append(copy,field('Correct Pokémon',choice));groupArea.append(row);formControls.push({from:f.from,choice});choice.addEventListener('input',resetResolution);
   }
  }
  if(!pendingData?.coaches?.length&&!pendingData?.forms?.length)groupArea.append(n('p','ch-note','No identity or form selections needed. Preview to retry existing matches.'));
  resolvePreviewBtn.disabled=!pending.length;resolveSaveBtn.disabled=true;
 }
 function resetResolution(){resolution=null;resolutionReview.replaceChildren();resolveSaveBtn.disabled=true;}
 async function openResolver(){
  if(busy||!active())return;disabled(true);progress('Loading pending records across saved seasons…');
  try{pendingData=await post({action:'pending-list'});if(!active())return;showResolver(true);paintPending();status.textContent='Pending history loaded. Select the current coach accounts and correct any Pokémon names.';}
  catch(e){if(active())status.textContent=e.message||'Pending records unavailable.';}
  finally{if(active())disabled(false);}
 }
 async function previewResolution(){
  if(busy||!active()||!pendingData)return;resetResolution();disabled(true);
  const coaches=coachControls.filter(x=>x.choice.value).map(x=>({from:x.from,to:x.choice.value})),forms=formControls.filter(x=>x.choice.value.trim()).map(x=>({from:x.from,to:x.choice.value.trim()}));
  const work=[],seasons=pendingData.seasons||[];let added=0,remaining=0,excluded=0;
  try{resolutionReview.append(n('h4','','Resolution preview'));
   for(const [i,e] of seasons.entries()){if(!active())return;progress('Checking '+e.name+' ('+(i+1)+' of '+seasons.length+')…',i,seasons.length);
    const p={ref:e.ref,revision:e.revision,coaches,forms},x=await post({action:'resolve-preview',...p});if(!active())return;
    const row=n('div','ch-status-row');row.append(n('strong','',e.name),n('span','',x.added.length+' new career records · '+x.remaining+' still pending · '+x.excluded+' excluded'));
    if(x.added.length){const details=n('details','ch-directory');details.append(n('summary','','Review new career records'));for(const a of x.added)details.append(n('p','ch-note',a.coach+' · '+(a.pokemon?.name||a.type)+' · '+a.team));row.append(details);}
    resolutionReview.append(row);if(x.changed)work.push({...p,token:x.token});added+=x.added.length;remaining+=x.remaining;excluded+=x.excluded;
   }
   if(active()){resolution={work,coaches,added};status.textContent=added+' new records ready · '+remaining+' pending · '+excluded+' excluded. Existing verified records are unchanged.';}
  }catch(e){resetResolution();if(active())status.textContent=e.message||'Unable to preview resolutions.';}finally{if(active())disabled(false);}
 }
 async function saveResolution(){
  if(busy||!active()||!resolution?.work?.length||!confirm('Save the reviewed historical resolutions and remember confirmed, non-conflicting old coach names? Existing verified records remain unchanged.'))return;
  const current=resolution;disabled(true);let saved=0,added=0,warning='';
  try{
   for(const [i,e] of current.work.entries()){if(!active())return;progress('Saving resolutions '+(i+1)+' of '+current.work.length+'…',i,current.work.length);const x=await post({action:'resolve-save',...e,confirm:true});if(!x.saved)throw Error('Resolution save was not verified.');saved++;added+=x.added.length;}
   if(current.coaches.length){const x=await post({action:'remember-coaches',coaches:current.coaches,confirm:true});if(!x.saved)warning=' Coach aliases were not remembered.';else if(x.conflicts?.length)warning=' Ambiguous aliases were applied to existing rows only, not remembered: '+x.conflicts.join(', ');}
  }catch(e){warning=' Stopped: '+e.message+' Refresh pending records and retry.';}
  if(active()){onSaved();showResolver(false);resetResolution();await loadPage();status.textContent=saved+' seasons updated · '+added+' new verified career records.'+warning;}
  if(active())disabled(false);
 }

 async function loadPage(selected=null){
  const g=++generation;disabled(true);invalidate();status.textContent='Loading historical seasons…';
  try{const x=await load();if(!active()||g!==generation)return;if(!x.ready)throw Error('Historical import storage unavailable.');data=x;season.replaceChildren();for(const s of x.seasons)season.append(new Option(s.name+' · '+s.source+(s.saved?' · '+s.saved.recordCount+' saved'+(s.saved.pendingCount?' · '+s.saved.pendingCount+' pending':''):''),s.ref));season.append(new Option('Add an older season','new'));season.value=selected&&[...season.options].some(o=>o.value===selected)?selected:'new';content.hidden=false;paintPeople();paintReceipt();await choose();}
  catch(e){if(active()){content.hidden=true;status.textContent=e.message||'Historical imports unavailable.';}}
  finally{if(active()&&g===generation)disabled(false);}
 }
 async function choose(){
  const g=++generation,ref=season.value;invalidate();name.value='';nameField.hidden=ref!=='new';csv.value='';official.textContent='';disabled(true);progress('Loading saved records…');
  try{if(ref!=='new'){const x=await post({action:'load',ref});if(!active()||g!==generation)return;if(x.records?.length)csv.value=encode(x.records);const flags=[];if(x.official?.draft)flags.push('Official draft picks already exist.');if(x.official?.champion)flags.push('An official champion is recorded.');official.textContent=flags.join(' ');}
   if(active()&&g===generation)status.textContent='';
  }catch(e){if(active()&&g===generation)status.textContent=e.message;}
  finally{if(active()&&g===generation)disabled(false);}
 }
 function payload(){return {ref:season.value,name:name.value,rows:parseCSV(csv.value),partial:true,honorsOnly:honorsOnly.checked===true};}
 async function inspect(){
  if(busy||!active())return;invalidate();let p;try{p=payload();}catch(e){status.textContent=e.message;return;}
  disabled(true);progress('Validating coach identities and forms…');
  try{const x=await post({action:'preview',...p});if(!active())return;
   function showIssues(){
    const issues=[...(x.pending||[]),...(x.skipped||[])];if(!issues.length)return;
    const detail=n('details','ch-directory'),summary=n('summary','',(x.pending?.length||0)+' pending · '+(x.skipped?.length||0)+' departed or excluded');detail.append(summary);
    const list=n('ul','ch-errors');for(const q of issues)list.append(n('li','',q.original.coach+' · '+q.original.team+' · '+(q.original.pokemon||q.original.type)+': '+q.reason));
    detail.append(list);review.append(detail);
    if(x.pending?.length){detail.append(button('Download unresolved rows',()=>{const a=n('a');a.href=URL.createObjectURL(new Blob([encode(x.pending.map(p=>p.original))],{type:'text/csv;charset=utf-8'}));a.download=x.season?.name?.replace(/[^a-z0-9]+/gi,'_')+'-unresolved.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}));}
   }
   if(!x.valid){showIssues();status.textContent='Correct these issues before saving.';const ul=n('ul','ch-errors');for(const e of x.errors||[])ul.append(n('li','',e));review.append(ul);return;}
   preview={...p,token:x.token,revision:x.season.revision};status.textContent=x.records.length+' verified records for '+x.season.name+'; '+(x.pending?.length||0)+' pending, '+(x.skipped?.length||0)+' excluded. Review before saving.';
   const counts=n('div','ch-counts');for(const t of ['draft','roster','champion','mvp']){const box=n('div','ch-count');box.append(n('strong','',x.records.filter(y=>y.type===t).length),n('span','',t==='draft'?'Draft picks':t==='roster'?'Roster entries':t==='champion'?'Champions':'MVP winners'));counts.append(box);}
   const list=n('div','ch-list');for(const rec of x.records){const row=n('div','ch-record');row.append(n('strong','',rec.type==='mvp'?'MVP':rec.type==='draft'?'Draft pick':rec.type==='roster'?'Historical roster':'Champion'),n('span','',rec.coach+' · '+rec.team),n('span','',rec.pokemon?.name||''));list.append(row);}review.append(n('h4','','Review historical records'),counts,list);showIssues();
  }catch(e){if(active())status.textContent=e.message;}
  finally{if(active())disabled(false);}
 }
 async function commit(){
  if(busy||!preview||!active())return;
  if(!confirm(preview.honorsOnly?'Add missing Hall of Fame awards? All saved drafts, rosters and existing awards remain unchanged.':preview.revision?'Replace the saved historical import with this preview? Unmatched rows remain separately pending.':'Save verified records and keep unmatched rows pending?'))return;
  const p=preview;disabled(true);progress('Saving and verifying historical records…');try{const x=await post({action:'save',...p,confirm:true});if(!x.saved)throw Error('Save was not verified.');if(active()){onSaved();resetBatchPreview();await loadPage(x.ref);status.textContent='Historical careers updated. Unmatched rows remain pending; departed coaches were excluded.';}}
  catch(e){if(active()){invalidate();status.textContent=e.message;}}
  finally{if(active())disabled(false);}
 }
 async function remove(){
  const saved=data?.seasons.find(s=>s.ref===season.value)?.saved;if(busy||!saved||!active()||!confirm('Remove this season’s imported career records? Official records remain unchanged.'))return;
  disabled(true);try{const x=await post({action:'clear',ref:season.value,revision:saved.revision,confirm:true});if(!x.saved)throw Error('Removal was not verified.');if(active()){onSaved();resetBatchPreview();await loadPage();status.textContent='Historical import removed.';}}
  catch(e){if(active())status.textContent=e.message;}
  finally{if(active())disabled(false);}
 }
 season.addEventListener('change',()=>void choose());name.addEventListener('input',invalidate);csv.addEventListener('input',invalidate);search.addEventListener('input',paintPeople);
 function resetBatchPreview(){batchPreview=null;batchReview.replaceChildren();saveAllBtn.disabled=true;}
 function activateBatch(entries){
  resetBatchPreview();batchNotes.replaceChildren();batch=entries;batchSelect.replaceChildren();for(const [i,e] of batch.entries())batchSelect.append(new Option(e.name+' · '+e.rows.length+' records · '+(e.replays?.length||0)+' replay links',String(i)));
  batchField.hidden=batch.length===0;previewAllBtn.hidden=batch.length<2;saveAllBtn.hidden=batch.length<2;archiveBtn.hidden=!canArchive||!batch.some(x=>x.replays?.length);
 }
 function target(e){
  const number=e.number,exact=data.seasons.filter(s=>s.name.toLowerCase()===e.name.toLowerCase());
  const match=exact.length===1?exact:data.seasons.filter(s=>[s.name,s.seasonKey].some(x=>global.LaminaHistoryWorkbook?.seasonNumber(x)===number));
  if(match.length>1)throw Error('Multiple archived seasons match '+e.name+'. Choose the correct season manually.');
  return {ref:match[0]?.ref||'new',name:e.name};
 }
 async function selectBatch(i){
  const e=batch[i];if(!e)return;let t;try{t=target(e);}catch(error){status.textContent=error.message;return;}
  season.value=t.ref;await choose();if(!active())return;
  if(season.value==='new')name.value=e.name;csv.value=e.rows.length?encode(e.rows):'';
  batchNotes.replaceChildren(n('p','',e.source+' · '+(e.replays?.length||0)+' saved replay links. '+(e.unverified?.length||0)+' unverified links.'));
  for(const note of e.notes||[])batchNotes.append(n('p','',note));
  invalidate();status.textContent='File read: '+e.name+'. Nothing has been saved yet. Preview and save the records.';
 }
 async function previewAll(){
  if(busy||!active())return;resetBatchPreview();invalidate();disabled(true);const ready=[];let verified=0,pending=0,excluded=0;
  batchReview.append(n('h4','','Batch preview'));
  try{
   for(const [i,e] of batch.entries()){
    if(!active())return;progress('Validating '+e.name+' ('+(i+1)+' of '+batch.length+')…',i,batch.length);const line=n('div','ch-record');line.append(n('strong','',e.name));batchReview.append(line);
    try{
     if(!e.rows.length)throw Error('No career records in the source.');
     const p={...target(e),rows:e.rows,partial:true,honorsOnly:honorsOnly.checked===true||e.honorsOnly===true};const x=await post({action:'preview',...p});
     if(!x.valid)throw Error((x.errors||['Preview unavailable']).slice(0,3).join(' '));
     ready.push({...p,token:x.token,revision:x.season.revision});verified+=x.records.length;pending+=x.pending?.length||0;excluded+=x.skipped?.length||0;
     line.append(n('span','',x.records.length+(p.honorsOnly?' new awards':' verified')+' · '+(x.pending?.length||0)+' pending · '+(x.skipped?.length||0)+' excluded'));
     if(p.honorsOnly&&x.records.length){const detail=n('details','ch-directory');detail.append(n('summary','','Review missing awards'));for(const a of x.records)detail.append(n('p','ch-note',(a.type==='champion'?'Champion: ':'MVP: ')+a.coach+(a.pokemon?' · '+a.pokemon.name:'')));batchReview.append(detail);}
     if(x.pending?.length||x.skipped?.length){const details=n('details','ch-directory');details.append(n('summary','','Review excluded or unresolved records'));const list=n('ul','ch-errors');for(const q of [...(x.pending||[]),...(x.skipped||[])])list.append(n('li','',q.original.coach+' · '+(q.original.pokemon||q.original.type)+': '+q.reason));details.append(list);batchReview.append(details);}
    }catch(error){line.append(n('span','ch-errors','Not ready: '+error.message));}
   }
   if(active()){batchPreview=ready;status.textContent=ready.length+' of '+batch.length+' seasons ready: '+verified+' verified, '+pending+' pending, '+excluded+' excluded. Review before saving.';}
  }finally{if(active())disabled(false);}
 }
 async function saveAll(){
  if(busy||!active()||!batchPreview?.length)return;
  if(!confirm(batchPreview.every(p=>p.honorsOnly)?'Add missing Hall of Fame awards across '+batchPreview.length+' reviewed seasons? Existing history is preserved.':'Save '+batchPreview.length+' reviewed seasons? Matching historical imports will be replaced, unresolved rows remain pending, and official records stay unchanged.'))return;
  const work=batchPreview;disabled(true);let saved=0,unchanged=0,failed=[];
  try{
   for(const [i,p] of work.entries()){
    if(!active())return;progress('Saving '+p.name+' ('+(i+1)+' of '+work.length+')…',i,work.length);
    try{const x=await post({action:'save',...p,confirm:true});if(!x.saved)throw Error('Save not verified.');if(x.unchanged)unchanged++;else saved++;}
    catch(error){failed.push(p.name+': '+error.message);}
   }
   if(active()){onSaved();resetBatchPreview();await loadPage();status.textContent=saved+' seasons updated'+(unchanged?' · '+unchanged+' already up to date':'')+' of '+work.length+' reviewed.'+(failed.length?' Preview again for failed seasons: '+failed.join('; '):' Pending rows are retained in each season.');}
  }finally{if(active())disabled(false);}
 }
 async function archiveBatch(){
  if(!canArchive||busy||!active())return;const selected=batch.filter(e=>e.replays?.length),total=selected.reduce((n,e)=>n+e.replays.length,0);
  if(!total||!confirm('Archive '+total+' private replay references by season for parser testing? No live battle records will change.'))return;
  disabled(true);let saved=0;
  try{
   for(const e of selected)for(let i=0;i<e.replays.length;i+=500){
    if(!active())return;progress('Archiving '+e.name+' · '+saved+' of '+total+' replay references…',saved,total);const response=await fetch('/api/pilot/admin/parser-testing',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'archive-add',league:data.leagueId,season:e.name,replays:e.replays.slice(i,i+500)})}),x=await response.json();
    if(!response.ok||!x.saved)throw Error(x.error||'Replay archive unavailable');saved+=x.count;progress(saved+' of '+total+' replay references archived…',saved,total);
   }
   if(active())status.textContent=saved+' replay references archived. Raw logs are retrieved when tests run.';
  }catch(e){if(active())status.textContent=saved+' saved before stopping. '+e.message+' Retry safely after correcting the issue.';}
  finally{if(active())disabled(false);}
 }
 batchSelect.addEventListener('change',()=>void selectBatch(Number(batchSelect.value)));
 honorsOnly.addEventListener('change',()=>{activateBatch([]);invalidate();status.textContent=honorsOnly.checked?'Upload the newest workbook with a Hall of Fame sheet. All listed seasons will be reviewed.':'Select workbooks for a full season import.';});
 file.addEventListener('change',async()=>{
  const selected=[...file.files||[]];if(!selected.length)return;
  if(selected.length>20||selected.some(f=>f.size>5000000)){status.textContent='Select at most 20 files, each up to 5 MB.';return;}
  const g=generation;disabled(true);progress('Reading '+selected.length+' selected file(s)…',0,selected.length);
  try{
   if(selected.every(f=>/\.xlsx?$/i.test(f.name))){
    if(!global.XLSX||!global.LaminaHistoryWorkbook)throw Error('Excel reader unavailable. Refresh and retry.');
    const books=[];for(const [i,f] of selected.entries()){progress('Reading '+f.name+' ('+(i+1)+' of '+selected.length+')…',i,selected.length);await new Promise(resolve=>setTimeout(resolve,0));const b=global.XLSX.read(await f.arrayBuffer(),{type:'array',cellFormula:true});books.push(global.LaminaHistoryWorkbook.fromXlsx(global.XLSX,b,f.name));}
    if(!active()||g!==generation)return;progress('Extracting season rows and replay links…',selected.length,selected.length);await new Promise(resolve=>setTimeout(resolve,0));const entries=honorsOnly.checked?global.LaminaHistoryWorkbook.parseHallOfFame(books):global.LaminaHistoryWorkbook.parseWorkbooks(books);if(!entries.length)throw Error('No confirmed historical awards found.');activateBatch(entries);await selectBatch(0);
   }else if(selected.length===1&&/\.json$/i.test(selected[0].name)){
    const pack=JSON.parse(await selected[0].text());const entries=pack.seasons;
    if(pack.format!=='lamina-history-pack-v1'||!Array.isArray(entries)||!entries.length||entries.length>20||entries.some(e=>!Number.isInteger(e.number)||e.name!=='Season '+e.number||!Array.isArray(e.rows)||e.rows.length>800||!Array.isArray(e.replays)||e.replays.length>1500||!Array.isArray(e.notes)||!Array.isArray(e.unverified)))throw Error('Invalid historical import pack.');
    if(pack.league&&data.leagueName&&String(pack.league).trim().toLowerCase()!==data.leagueName.trim().toLowerCase())throw Error('This pack belongs to '+pack.league+'. Switch to that league before importing.');
    if(!active()||g!==generation)return;if(entries.some(e=>e.honorsOnly===true)&&!entries.every(e=>e.honorsOnly===true))throw Error('Do not mix full-season and Hall of Fame-only packs.');if(entries.every(e=>e.honorsOnly===true))honorsOnly.checked=true;activateBatch(entries);await selectBatch(0);
   }else if(selected.length===1){
    const f=selected[0];if(/unresolved/i.test(f.name))throw Error('Use Resolve pending history for unresolved rows. Uploading a partial CSV could replace previously saved history.');const value=await f.text(),number=global.LaminaHistoryWorkbook?.seasonNumber(f.name);
    if(!active()||g!==generation)return;activateBatch([]);
    if(number){activateBatch([{name:'Season '+number,number,rows:parseCSV(value),source:f.name,notes:[],replays:[],unverified:[]}]);await selectBatch(0);}
    else{csv.value=value;invalidate();}
   }else throw Error('Upload Excel workbooks together, or one CSV/JSON pack.');
  }catch(e){if(active())status.textContent=e.message||'File could not be read.';}
  finally{file.value='';if(active())disabled(false);}
 });
 queueMicrotask(()=>{if(active())void loadPage();});
}
global.LaminaCareerHistory={render,parseCSV,encode};
})(globalThis);
