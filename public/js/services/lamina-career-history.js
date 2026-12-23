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
 const status=n('p','ch-status');status.setAttribute('role','status');panel.append(status);root.append(panel);
 const content=n('div','ch-content');panel.append(content);let generation=0,busy=false,preview=null,data,batch=[],batchPreview=null;
 const invalidate=()=>{preview=null;review.replaceChildren();save.disabled=true;};
 const season=n('select'),name=n('input'),csv=n('textarea'),file=n('input'),review=n('div','ch-review'),save=button('Save verified history',()=>void commit(),'primary-action'),clear=button('Remove saved import',()=>void remove()),previewBtn=button('Preview import',()=>void inspect(),'primary-action');
 name.maxLength=100;name.placeholder='e.g. Season 2';csv.rows=10;csv.placeholder='type,coach,team,pokemon\nroster,coach-name,Historical team,Pikachu\nchampion,coach-name,Historical team,\nmvp,coach-name,Historical team,Pikachu';
 file.type='file';file.multiple=true;file.accept='.xlsx,.xls,.csv,.tsv,.json';const nameField=field('Historical season name',name);
 const directory=n('details','ch-directory');directory.append(n('summary','','Coach directory'));const search=n('input');search.type='search';search.placeholder='Find a coach';search.setAttribute('aria-label','Search coach directory');const people=n('div','ch-people');directory.append(search,people);
 const official=n('p','ch-note');const fields=n('div','ch-fields');fields.append(field('Season',season),nameField,official,field('Upload season workbooks, import pack or CSV',file),field('Historical records',csv));
 const download=button('Download CSV template',()=>{const a=n('a');a.href=URL.createObjectURL(new Blob(['type,coach,team,pokemon\n'],{type:'text/csv;charset=utf-8'}));a.download='lamina-career-history-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
 const batchSelect=n('select'),batchField=field('Workbook season',batchSelect),batchNotes=n('div','ch-note'),batchReview=n('div','ch-review');
 const previewAllBtn=button('Preview all seasons',()=>void previewAll()),saveAllBtn=button('Save verified seasons',()=>void saveAll(),'primary-action');
 const archiveBtn=button('Archive all saved replay links',()=>void archiveBatch());
 batchField.hidden=true;archiveBtn.hidden=true;previewAllBtn.hidden=true;saveAllBtn.hidden=true;saveAllBtn.disabled=true;fields.append(batchField,batchNotes);
 const actions=n('div','ch-actions');actions.append(download,previewBtn,save,clear,previewAllBtn,saveAllBtn,archiveBtn);
 content.append(fields,directory,actions,review,batchReview);
 save.disabled=true;clear.disabled=true;content.hidden=true;
 const active=()=>valid()&&root.isConnected;
 function paintPeople(){people.replaceChildren();const q=search.value.trim().toLowerCase();for(const m of (data?.members||[]).filter(m=>[m.name,m.id,...m.aliases].some(x=>String(x).toLowerCase().includes(q)))){const row=n('div','ch-person'),copy=n('div');copy.append(n('strong','',m.name),n('small','ch-note',[...m.aliases, m.status==='removed'?'Former member':'Active member'].join(' · ')),n('code','',m.id));row.append(copy,button('Copy ID',async()=>{try{await navigator.clipboard.writeText(m.id);status.textContent='Member ID copied.';}catch{status.textContent='Select and copy the ID shown in the directory.';}}));people.append(row);}if(!people.children.length)people.append(n('p','ch-note','No matching members.'));}
 function disabled(value){busy=value;for(const x of [season,name,csv,file,previewBtn,batchSelect,archiveBtn,previewAllBtn])x.disabled=value;save.disabled=value||!preview;saveAllBtn.disabled=value||!batchPreview?.length;clear.disabled=value||!data?.seasons.find(s=>s.ref===season.value)?.saved;}
 async function loadPage(selected=null){
  const g=++generation;disabled(true);invalidate();status.textContent='Loading historical seasons…';
  try{const x=await load();if(!active()||g!==generation)return;if(!x.ready)throw Error('Historical import storage unavailable.');data=x;season.replaceChildren();for(const s of x.seasons)season.append(new Option(s.name+' · '+s.source+(s.saved?' · '+s.saved.recordCount+' saved'+(s.saved.pendingCount?' · '+s.saved.pendingCount+' pending':''):''),s.ref));season.append(new Option('Add an older season','new'));season.value=selected&&[...season.options].some(o=>o.value===selected)?selected:'new';content.hidden=false;paintPeople();await choose();}
  catch(e){if(active()){content.hidden=true;status.textContent=e.message||'Historical imports unavailable.';}}
  finally{if(active()&&g===generation)disabled(false);}
 }
 async function choose(){
  const g=++generation,ref=season.value;invalidate();name.value='';nameField.hidden=ref!=='new';csv.value='';official.textContent='';disabled(true);status.textContent='Loading saved records…';
  try{if(ref!=='new'){const x=await post({action:'load',ref});if(!active()||g!==generation)return;if(x.records?.length)csv.value=encode(x.records);const flags=[];if(x.official?.draft)flags.push('Official draft picks already exist.');if(x.official?.champion)flags.push('An official champion is recorded.');official.textContent=flags.join(' ');}
   if(active()&&g===generation)status.textContent='';
  }catch(e){if(active()&&g===generation)status.textContent=e.message;}
  finally{if(active()&&g===generation)disabled(false);}
 }
 function payload(){return {ref:season.value,name:name.value,rows:parseCSV(csv.value),partial:true};}
 async function inspect(){
  if(busy||!active())return;invalidate();let p;try{p=payload();}catch(e){status.textContent=e.message;return;}
  disabled(true);status.textContent='Validating coach identities and forms…';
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
  if(!confirm(preview.revision?'Replace the saved historical import with this preview? Unmatched rows remain separately pending.':'Save verified records and keep unmatched rows pending?'))return;
  const p=preview;disabled(true);try{const x=await post({action:'save',...p,confirm:true});if(!x.saved)throw Error('Save was not verified.');if(active()){onSaved();resetBatchPreview();await loadPage(x.ref);status.textContent='Historical careers updated. Unmatched rows remain pending; departed coaches were excluded.';}}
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
  invalidate();status.textContent='Season detected: '+e.name+'. Preview the records before saving.';
 }
 async function previewAll(){
  if(busy||!active())return;resetBatchPreview();invalidate();disabled(true);const ready=[];let verified=0,pending=0,excluded=0;
  batchReview.append(n('h4','','Batch preview'));
  try{
   for(const e of batch){
    if(!active())return;const line=n('div','ch-record');line.append(n('strong','',e.name));batchReview.append(line);
    try{
     if(!e.rows.length)throw Error('No career records in the source.');
     const p={...target(e),rows:e.rows,partial:true};const x=await post({action:'preview',...p});
     if(!x.valid)throw Error((x.errors||['Preview unavailable']).slice(0,3).join(' '));
     ready.push({...p,token:x.token,revision:x.season.revision});verified+=x.records.length;pending+=x.pending?.length||0;excluded+=x.skipped?.length||0;
     line.append(n('span','',x.records.length+' verified · '+(x.pending?.length||0)+' pending · '+(x.skipped?.length||0)+' excluded'));
     if(x.pending?.length||x.skipped?.length){const details=n('details','ch-directory');details.append(n('summary','','Review excluded or unresolved records'));const list=n('ul','ch-errors');for(const q of [...(x.pending||[]),...(x.skipped||[])])list.append(n('li','',q.original.coach+' · '+(q.original.pokemon||q.original.type)+': '+q.reason));details.append(list);batchReview.append(details);}
    }catch(error){line.append(n('span','ch-errors','Not ready: '+error.message));}
   }
   if(active()){batchPreview=ready;status.textContent=ready.length+' of '+batch.length+' seasons ready: '+verified+' verified, '+pending+' pending, '+excluded+' excluded. Review before saving.';}
  }finally{if(active())disabled(false);}
 }
 async function saveAll(){
  if(busy||!active()||!batchPreview?.length)return;
  if(!confirm('Save '+batchPreview.length+' reviewed seasons? Matching historical imports will be replaced, unresolved rows remain pending, and official records stay unchanged.'))return;
  const work=batchPreview;disabled(true);let saved=0,failed=[];
  try{
   for(const p of work){
    if(!active())return;
    try{const x=await post({action:'save',...p,confirm:true});if(!x.saved)throw Error('Save not verified.');saved++;}
    catch(error){failed.push(p.name+': '+error.message);}
   }
   if(active()){onSaved();resetBatchPreview();await loadPage();status.textContent=saved+' of '+work.length+' seasons saved.'+(failed.length?' Preview again for failed seasons: '+failed.join('; '):' Pending rows are retained in each season.');}
  }finally{if(active())disabled(false);}
 }
 async function archiveBatch(){
  if(!canArchive||busy||!active())return;const selected=batch.filter(e=>e.replays?.length),total=selected.reduce((n,e)=>n+e.replays.length,0);
  if(!total||!confirm('Archive '+total+' private replay references by season for parser testing? No live battle records will change.'))return;
  disabled(true);let saved=0;
  try{
   for(const e of selected)for(let i=0;i<e.replays.length;i+=500){
    if(!active())return;const response=await fetch('/api/pilot/admin/parser-testing',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'archive-add',league:data.leagueId,season:e.name,replays:e.replays.slice(i,i+500)})}),x=await response.json();
    if(!response.ok||!x.saved)throw Error(x.error||'Replay archive unavailable');saved+=x.count;status.textContent=saved+' replay references archived…';
   }
   if(active())status.textContent=saved+' replay references archived. Raw logs are retrieved when tests run.';
  }catch(e){if(active())status.textContent=saved+' saved before stopping. '+e.message+' Retry safely after correcting the issue.';}
  finally{if(active())disabled(false);}
 }
 batchSelect.addEventListener('change',()=>void selectBatch(Number(batchSelect.value)));
 file.addEventListener('change',async()=>{
  const selected=[...file.files||[]];if(!selected.length)return;
  if(selected.length>20||selected.some(f=>f.size>5000000)){status.textContent='Select at most 20 files, each up to 5 MB.';return;}
  const g=generation;disabled(true);
  try{
   if(selected.every(f=>/\.xlsx?$/i.test(f.name))){
    if(!global.XLSX||!global.LaminaHistoryWorkbook)throw Error('Excel reader unavailable. Refresh and retry.');
    const books=[];for(const f of selected){const b=global.XLSX.read(await f.arrayBuffer(),{type:'array',cellFormula:true});books.push(global.LaminaHistoryWorkbook.fromXlsx(global.XLSX,b,f.name));}
    if(!active()||g!==generation)return;activateBatch(global.LaminaHistoryWorkbook.parseWorkbooks(books));await selectBatch(0);
   }else if(selected.length===1&&/\.json$/i.test(selected[0].name)){
    const pack=JSON.parse(await selected[0].text());const entries=pack.seasons;
    if(pack.format!=='lamina-history-pack-v1'||!Array.isArray(entries)||!entries.length||entries.length>20||entries.some(e=>!Number.isInteger(e.number)||e.name!=='Season '+e.number||!Array.isArray(e.rows)||e.rows.length>800||!Array.isArray(e.replays)||e.replays.length>1500||!Array.isArray(e.notes)||!Array.isArray(e.unverified)))throw Error('Invalid historical import pack.');
    if(pack.league&&data.leagueName&&String(pack.league).trim().toLowerCase()!==data.leagueName.trim().toLowerCase())throw Error('This pack belongs to '+pack.league+'. Switch to that league before importing.');
    if(!active()||g!==generation)return;activateBatch(entries);await selectBatch(0);
   }else if(selected.length===1){
    const f=selected[0],value=await f.text(),number=global.LaminaHistoryWorkbook?.seasonNumber(f.name);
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
