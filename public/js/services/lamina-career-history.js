(function(global){
'use strict';
const n=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=String(text);return x;};
const button=(title,action,cls='small-button')=>{const b=n('button',cls,title);b.type='button';b.addEventListener('click',action);return b;};
const field=(title,x)=>{const l=n('label','ch-field');l.append(n('span','',title),x);return l;};
const headers=['type','coach','team','pokemon'];
const encode=rows=>[headers,...rows.map(x=>[x.type,x.userId||x.coach,x.team,x.pokemon?.name||x.pokemon||''])].map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\n');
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
function render(root,{valid,load,post,onSaved}){
 const panel=n('section','panel ch-panel'),h=n('div','panel-title');h.append(n('h3','','Historical career import'));panel.append(h,n('p','subtitle','Add historical rosters, drafts, champions and season MVPs to personal careers. Official standings, active drafts, replay statistics and achievements are not changed.'));
 const status=n('p','ch-status');status.setAttribute('role','status');panel.append(status);root.append(panel);
 const content=n('div','ch-content');panel.append(content);let generation=0,busy=false,preview=null,data;
 const invalidate=()=>{preview=null;review.replaceChildren();save.disabled=true;};
 const season=n('select'),name=n('input'),csv=n('textarea'),file=n('input'),review=n('div','ch-review'),save=button('Save verified history',()=>void commit(),'primary-action'),clear=button('Remove saved import',()=>void remove()),previewBtn=button('Preview import',()=>void inspect(),'primary-action');
 name.maxLength=100;name.placeholder='e.g. Season 2';csv.rows=10;csv.placeholder='type,coach,team,pokemon\nroster,coach-name,Historical team,Pikachu\nchampion,coach-name,Historical team,\nmvp,coach-name,Historical team,Pikachu';
 file.type='file';file.accept='.csv,.tsv,text/csv,text/tab-separated-values';const nameField=field('Historical season name',name);
 const directory=n('details','ch-directory');directory.append(n('summary','','Coach directory'));const search=n('input');search.type='search';search.placeholder='Find a coach';search.setAttribute('aria-label','Search coach directory');const people=n('div','ch-people');directory.append(search,people);
 const official=n('p','ch-note');const fields=n('div','ch-fields');fields.append(field('Season',season),nameField,official,field('Upload CSV or TSV',file),field('Historical records',csv));
 const download=button('Download CSV template',()=>{const a=n('a');a.href=URL.createObjectURL(new Blob(['type,coach,team,pokemon\n'],{type:'text/csv;charset=utf-8'}));a.download='lamina-career-history-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
 const actions=n('div','ch-actions');actions.append(download,previewBtn,save,clear);
 content.append(fields,directory,actions,review);
 save.disabled=true;clear.disabled=true;content.hidden=true;
 const active=()=>valid()&&root.isConnected;
 function paintPeople(){people.replaceChildren();const q=search.value.trim().toLowerCase();for(const m of (data?.members||[]).filter(m=>[m.name,m.id,...m.aliases].some(x=>String(x).toLowerCase().includes(q)))){const row=n('div','ch-person'),copy=n('div');copy.append(n('strong','',m.name),n('small','ch-note',[...m.aliases, m.status==='removed'?'Former member':'Active member'].join(' · ')),n('code','',m.id));row.append(copy,button('Copy ID',async()=>{try{await navigator.clipboard.writeText(m.id);status.textContent='Member ID copied.';}catch{status.textContent='Select and copy the ID shown in the directory.';}}));people.append(row);}if(!people.children.length)people.append(n('p','ch-note','No matching members.'));}
 function disabled(value){busy=value;for(const x of [season,name,csv,file,previewBtn])x.disabled=value;save.disabled=value||!preview;clear.disabled=value||!data?.seasons.find(s=>s.ref===season.value)?.saved;}
 async function loadPage(selected=null){
  const g=++generation;disabled(true);invalidate();status.textContent='Loading historical seasons…';
  try{const x=await load();if(!active()||g!==generation)return;if(!x.ready)throw Error('Historical import storage unavailable.');data=x;season.replaceChildren();for(const s of x.seasons)season.append(new Option(s.name+' · '+s.source+(s.saved?' · '+s.saved.recordCount+' saved':''),s.ref));season.append(new Option('Add an older season','new'));season.value=selected&&[...season.options].some(o=>o.value===selected)?selected:'new';content.hidden=false;paintPeople();await choose();}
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
 function payload(){return {ref:season.value,name:name.value,rows:parseCSV(csv.value)};}
 async function inspect(){
  if(busy||!active())return;invalidate();let p;try{p=payload();}catch(e){status.textContent=e.message;return;}
  disabled(true);status.textContent='Validating coach identities and forms…';
  try{const x=await post({action:'preview',...p});if(!active())return;
   if(!x.valid){status.textContent='Correct these issues before saving.';const ul=n('ul','ch-errors');for(const e of x.errors||[])ul.append(n('li','',e));review.append(ul);return;}
   preview={...p,token:x.token,revision:x.season.revision};status.textContent=x.records.length+' validated records for '+x.season.name+'. Review before saving.';
   const counts=n('div','ch-counts');for(const t of ['draft','roster','champion','mvp']){const box=n('div','ch-count');box.append(n('strong','',x.records.filter(y=>y.type===t).length),n('span','',t==='draft'?'Draft picks':t==='roster'?'Roster entries':t==='champion'?'Champions':'MVP winners'));counts.append(box);}
   const list=n('div','ch-list');for(const rec of x.records){const row=n('div','ch-record');row.append(n('strong','',rec.type==='mvp'?'MVP':rec.type==='draft'?'Draft pick':rec.type==='roster'?'Historical roster':'Champion'),n('span','',rec.coach+' · '+rec.team),n('span','',rec.pokemon?.name||''));list.append(row);}review.append(n('h4','','Review historical records'),counts,list);
  }catch(e){if(active())status.textContent=e.message;}
  finally{if(active())disabled(false);}
 }
 async function commit(){
  if(busy||!preview||!active())return;
  if(!confirm(preview.revision?'Replace the saved historical import for this season with the verified preview?':'Save the verified historical records to these personal careers?'))return;
  const p=preview;disabled(true);try{const x=await post({action:'save',...p,confirm:true});if(!x.saved)throw Error('Save was not verified.');if(active()){onSaved();await loadPage(x.ref);status.textContent='Historical careers updated.';}}
  catch(e){if(active()){invalidate();status.textContent=e.message;}}
  finally{if(active())disabled(false);}
 }
 async function remove(){
  const saved=data?.seasons.find(s=>s.ref===season.value)?.saved;if(busy||!saved||!active()||!confirm('Remove this season’s imported career records? Official records remain unchanged.'))return;
  disabled(true);try{const x=await post({action:'clear',ref:season.value,revision:saved.revision,confirm:true});if(!x.saved)throw Error('Removal was not verified.');if(active()){onSaved();await loadPage();status.textContent='Historical import removed.';}}
  catch(e){if(active())status.textContent=e.message;}
  finally{if(active())disabled(false);}
 }
 season.addEventListener('change',()=>void choose());name.addEventListener('input',invalidate);csv.addEventListener('input',invalidate);search.addEventListener('input',paintPeople);
 file.addEventListener('change',async()=>{const selected=file.files?.[0];if(!selected)return;if(selected.size>300000){status.textContent='File exceeds the 300 KB limit.';return;}const g=generation;try{const value=await selected.text();if(active()&&g===generation){csv.value=value;invalidate();}}catch{if(active())status.textContent='File could not be read.';}finally{file.value='';}});
 queueMicrotask(()=>{if(active())void loadPage();});
}
global.LaminaCareerHistory={render,parseCSV,encode};
})(globalThis);
