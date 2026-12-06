(function(){
'use strict';
const key=v=>String(v||'').toLowerCase().replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/^primal[ -]+(kyogre|groudon)$/,'$1-primal').replace(/^mega[ -]+(.+?)[ -]+([xyz])$/,'$1-mega-$2').replace(/^mega[ -]+(.+)$/,'$1-mega').replace(/[^a-z0-9]/g,'');
const norm=v=>String(v??'').trim().toLowerCase();
const cell=v=>String(v??'').trim();
const monName=v=>typeof v==='string'?v:v?.name;
const el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n;};
const button=(x,fn,c='small-button')=>{const n=el('button',c,x);n.type='button';n.addEventListener('click',fn);return n;};
function dialog(title){const d=el('dialog','stat-dialog roster-tools-dialog'),head=el('div','stat-dialog-head'),body=el('div','stat-dialog-body');head.append(el('h2','',title),button('Close',()=>d.close()));d.append(head,body);d.setAttribute('aria-label',title);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return {d,body};}
function select(label,options){const wrap=el('label','filter-field',label),input=el('select');for(const [v,t] of options)input.append(new Option(t,v));wrap.append(input);return {wrap,input};}
function fixtureRows(data,filter='all',single='all'){
 return data.matches.filter((m,i)=>(single==='all'||String(i)===single)&&(filter==='all'||(filter==='final'&&m.result)||(filter==='upcoming'&&data.resultsKnown&&!m.result)));
}
function drawFixture(canvas,data,rows){
 const width=1100,rowH=58,height=120+rows.length*rowH+48;
 canvas.width=width;canvas.height=height;const c=canvas.getContext('2d');if(!c)throw Error('PNG rendering unavailable');
 c.fillStyle='#f7f8fa';c.fillRect(0,0,width,height);
 const text=(v,x,y,size=22,weight=500,colour='#162431',align='left',max=1000)=>{c.font=weight+' '+size+'px system-ui, sans-serif';c.fillStyle=colour;c.textAlign=align;c.textBaseline='middle';let t=String(v??'');while(t.length>1&&c.measureText(t).width>max)t=t.slice(0,-1);if(t!==String(v??''))t=t.slice(0,-1)+'…';c.fillText(t,x,y);};
 const col=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v:'#a4adb7';
 text([data.league,data.season].filter(Boolean).join(' / '),32,28,18,500,'#5b6773');
 text(data.week,32,67,34,700);text(rows.length+' matches',1068,68,19,500,'#5b6773','right');
 c.fillStyle='#d9dee5';c.fillRect(32,98,1036,1);
 rows.forEach((m,i)=>{const y=108+i*rowH;c.fillStyle=i%2?'#f0f2f5':'#ffffff';c.fillRect(32,y,1036,rowH-3);c.fillStyle=col(m.homeColour);c.fillRect(32,y,5,rowH-3);c.fillStyle=col(m.awayColour);c.fillRect(1063,y,5,rowH-3);text(m.home,49,y+27,22,m.result?.winner===m.home?700:500,'#162431','left',410);text(m.away,1051,y+27,22,m.result?.winner===m.away?700:500,'#162431','right',410);text(m.result?m.result.homeScore+' : '+m.result.awayScore:'vs',550,y+21,23,700,'#162431','center',150);if(m.inter)text('Interconference',550,y+43,11,500,'#5b6773','center',140);});
 text('LAMINA',32,height-24,13,700,'#5b6773');text(data.resultsKnown?'Verified results where available':'Result data unavailable',1068,height-24,14,500,'#5b6773','right');
}
function fixtureDialog(data){
 const {d,body}=dialog('Export fixture PNG'),controls=el('div','roster-tools-controls'),filter=select('Matches',[['all','All matches'],['final','Completed only'],['upcoming','Without verified result']]),match=select('Scope',[['all','Whole selected week'],...data.matches.map((m,i)=>[String(i),m.home+' vs '+m.away])]),canvas=el('canvas','fixture-export-preview'),status=el('p','small muted'),save=button('Download PNG',()=>{},'primary-action');
 controls.append(filter.wrap,match.wrap);if(!data.resultsKnown)filter.input.disabled=true;
 body.append(controls,status,canvas);const actions=el('div','toolbar');actions.append(save);body.append(actions);
 let rows=[];const render=()=>{try{rows=fixtureRows(data,filter.input.value,match.input.value);save.disabled=!rows.length;canvas.hidden=!rows.length;status.textContent=rows.length?'Compact schedule, '+rows.length+' matches.':'No matches for this selection.';if(rows.length)drawFixture(canvas,data,rows);}catch(e){save.disabled=true;status.textContent=e.message;}};
 filter.input.addEventListener('change',render);match.input.addEventListener('change',render);
 save.addEventListener('click',()=>{save.disabled=true;canvas.toBlob(blob=>{save.disabled=false;if(!blob){status.textContent='PNG could not be created.';return;}const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=('Lamina-'+data.league+'-'+data.week).replace(/[^a-zA-Z0-9-]+/g,'-')+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);},'image/png');});
 d.showModal();render();
}
// Explicitly supported layouts: long Franchise/Pokémon table or roster columns
// headed by exact published franchise names. Missing teams never imply drops.
function parseRosterRows(rows,teams,layout='auto'){
 if(!Array.isArray(rows)||rows.length>5000)throw Error('Spreadsheet must contain at most 5,000 rows.');
 const names=new Map(teams.map(t=>[norm(t.name),t.name])),out=new Map(),warnings=[];
 const add=(team,mon)=>{const n=cell(mon);if(!n)return;if(n.length>120||!key(n))throw Error('Invalid Pokémon cell: '+n);if(!out.has(team))out.set(team,[]);out.get(team).push(n);};
 const header=(rows[0]||[]).map(norm),teamCol=header.findIndex(x=>['franchise','team','franchise name','team name'].includes(x)),monCol=header.findIndex(x=>['pokémon','pokemon','mon','species','pokemon name','pokémon name'].includes(x));
 if(layout==='long'||layout==='auto'&&teamCol>=0&&monCol>=0){
  if(teamCol<0||monCol<0)throw Error('Use Franchise and Pokémon column headers.');
  for(const row of rows.slice(1)){if(!row.some(x=>cell(x)))continue;const t=names.get(norm(row[teamCol]));if(!t){warnings.push('Unmatched franchise: '+cell(row[teamCol]));continue;}if(!cell(row[monCol])){warnings.push('Blank Pokémon for '+t);continue;}add(t,row[monCol]);}
 }else{
  const mapped=header.map(x=>names.get(x)||null);if(!mapped.some(Boolean))throw Error('No recognised franchise headers. Use a Franchise/Pokémon table or franchise columns.');
  if(new Set(mapped.filter(Boolean)).size!==mapped.filter(Boolean).length)throw Error('Duplicate franchise column.');
  for(let i=0;i<mapped.length;i++){if(!mapped[i]){if(header[i])warnings.push('Ignored column: '+cell(rows[0][i]));continue;}out.set(mapped[i],[]);for(const row of rows.slice(1))add(mapped[i],row[i]);}
 }
 for(const [team,mons] of out)if(!mons.length)warnings.push('Empty roster for '+team+'; verify this is intentional.');
 return {rosters:out,warnings:[...new Set(warnings)]};
}
function compareRosters(teams,available,pending,parsed){
 const current=new Map(),target=new Map(),warnings=[...parsed.warnings],missing=teams.filter(t=>!parsed.rosters.has(t.name)).map(t=>t.name);
 for(const t of teams)for(const m of t.pokemon){const n=monName(m),k=key(n);if(current.has(k))throw Error('Duplicate published ownership: '+n);current.set(k,{team:t.name,name:n});}
 for(const [team,mons] of parsed.rosters)for(const n of mons){const k=key(n);if(target.has(k))throw Error('Duplicate uploaded ownership: '+n);target.set(k,{team,name:n});}
 const pool=new Map((available||[]).map(x=>[key(x.name),x])),reserved=new Set((pending||[]).flatMap(q=>q.operations.flatMap(o=>[...o.remove,...o.add])).map(key));
 const transfers=[],pickups=[],drops=[],unknown=[];
 for(const [k,t] of target){const c=current.get(k);if(c&&c.team!==t.team)transfers.push({name:c.name,from:c.team,to:t.team,key:k});else if(!c){const a=pool.get(k);if(a&&a.points!=null)pickups.push({team:t.team,name:a.name,key:k});else unknown.push({team:t.team,name:t.name,key:k});}}
 for(const [k,c] of current)if(parsed.rosters.has(c.team)&&!target.has(k))drops.push({...c,key:k});
 const suggestions=[],review=[],blocked=missing.length>0||warnings.length>0||unknown.length>0;
 const add=(kind,operations,keys,label)=>suggestions.push({kind,operations,label,blocked:blocked||keys.some(k=>reserved.has(k)),reserved:keys.some(k=>reserved.has(k))});
 // Only isolated reciprocal pairs are offered as trade candidates. Multiple
 // linked teams, one-way transfers, or simultaneous FA on those teams require review.
 const byPair=new Map(),degree=new Map(),faTeams=new Set([...pickups,...drops].map(x=>x.team));
 for(const t of transfers){const pair=[t.from,t.to].sort(),id=JSON.stringify(pair);if(!byPair.has(id))byPair.set(id,{pair,rows:[]});byPair.get(id).rows.push(t);for(const [a,b] of [[t.from,t.to],[t.to,t.from]]){if(!degree.has(a))degree.set(a,new Set());degree.get(a).add(b);}}
 for(const {pair,rows} of byPair.values()){const [a,b]=pair;if(rows.some(x=>x.from===a)&&rows.some(x=>x.from===b)&&pair.every(t=>degree.get(t).size===1&&!faTeams.has(t))){add('manual_trade',pair.map(franchise=>({franchise,remove:rows.filter(x=>x.from===franchise).map(x=>x.name),add:rows.filter(x=>x.to===franchise).map(x=>x.name)})),rows.map(x=>x.key),'Possible trade: '+a+' / '+b);}else review.push(...rows.map(t=>t.name+': '+t.from+' → '+t.to+' (linked or one-way transfer)'));}
 for(const t of teams){const a=pickups.filter(x=>x.team===t.name),r=drops.filter(x=>x.team===t.name);if(!a.length&&!r.length)continue;if(a.length&&!degree.has(t.name)){add('free_agency',[{franchise:t.name,remove:r.map(x=>x.name),add:a.map(x=>x.name)}],[...a,...r].map(x=>x.key),'Possible Free Agency: '+t.name);}else review.push(...a.map(x=>x.name+': acquisition by '+t.name),...r.map(x=>x.name+': dropped by '+t.name));}
 for(const t of unknown)review.push(t.name+': not found in published ownership or priced Free Agency ('+t.team+')');
 return {suggestions,review,missing,warnings,transfers,pickups,drops,unknown,complete:!blocked};
}
// Detect repeated coach / Points pairs separated by totals, not just row 1.
function rosterBlocks(rows){
 const blocks=[],warnings=[];let active=new Map();
 for(let i=0;i<rows.length;i++){const row=rows[i]||[],headers=[];
  for(let c=0;c+1<row.length;c++)if(cell(row[c])&&['points','pts','cost'].includes(norm(row[c+1])))headers.push(c);
  if(headers.length){if(active.size){warnings.push('Roster section above row '+(i+1)+' has no closing Total row.');active.clear();}
   for(const c of headers){const b={id:i+':'+c,label:cell(row[c]),row:i+1,column:c+1,mons:[]};blocks.push(b);active.set(c,b);}continue;}
  for(const [c,b] of active){const name=cell(row[c]);if(['total','subtotal'].includes(norm(name))){active.delete(c);continue;}if(!name){if(cell(row[c+1]))warnings.push('Points without Pokémon at row '+(i+1)+', column '+(c+1));continue;}b.mons.push(name);}
 }
 if(active.size)warnings.push('Final roster section has no closing Total row.');
 return {blocks,warnings};
}
function blockMatches(block,teams){
 const mons=new Set(block.mons.map(key));
 return teams.map(t=>({name:t.name,overlap:t.pokemon.filter(m=>mons.has(key(monName(m)))).length})).sort((a,b)=>b.overlap-a.overlap||a.name.localeCompare(b.name));
}
function mappedBlocks(parsed,mapping,aliases,teams){
 const out=new Map(),warnings=[...parsed.warnings],valid=new Set(teams.map(t=>t.name));
 for(const b of parsed.blocks){const team=mapping[b.id];if(!valid.has(team))throw Error('Select a franchise for '+b.label);if(out.has(team))throw Error('Franchise mapped more than once: '+team);if(!b.mons.length)warnings.push('Empty roster for '+team);out.set(team,b.mons.map(n=>aliases[n]||n));}
 return {rosters:out,warnings};
}
function distance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let k=1;k<=b.length;k++)next[k]=Math.min(prev[k]+1,next[k-1]+1,prev[k-1]+(a[i-1]===b[k-1]?0:1));prev=next;}return prev[b.length];}
function compareDialog({teams,available,pending,onReview}){
 const {d,body}=dialog('Compare spreadsheet & rosters'),hint=el('p','small muted','Upload the full current roster snapshot. Use Franchise and Pokémon columns (one Pokémon per row), or coach/franchise columns with adjacent Points columns and Total rows. Coach labels can be mapped to franchises. Nothing is applied automatically.'),file=el('input'),sheet=select('Worksheet',[]),result=el('div','roster-compare-result'),status=el('p','small muted'),run=button('Compare rosters',()=>compare(),'primary-action');
 file.type='file';file.accept='.xlsx,.xls,.csv,.tsv';file.setAttribute('aria-label','Upload roster spreadsheet');sheet.wrap.hidden=true;run.disabled=true;body.append(hint,file,sheet.wrap,run,status,result);let workbook=null,version=0;const mappingPanel=el('div','roster-compare-result');body.insertBefore(mappingPanel,run);let mappings=null,aliases=null,detected=null;const reset=()=>{mappingPanel.replaceChildren();mappings=null;aliases=null;detected=null;run.textContent='Compare rosters';};
 file.addEventListener('change',async()=>{const id=++version;run.disabled=true;workbook=null;result.replaceChildren();reset();sheet.wrap.hidden=true;const f=file.files?.[0];if(!f)return;try{if(f.size>5000000)throw Error('File exceeds 5 MB.');if(!window.XLSX)throw Error('Spreadsheet reader unavailable. Refresh the page.');const bytes=await f.arrayBuffer();if(id!==version||!d.open)return;workbook=window.XLSX.read(bytes,{type:'array',sheetRows:5002});sheet.input.replaceChildren();for(const n of workbook.SheetNames)sheet.input.append(new Option(n,n));sheet.wrap.hidden=false;run.disabled=false;status.textContent='Select the sheet containing current rosters.';}catch(e){status.textContent=e.message;}});
 function prepareBlocks(found){
  detected=found;mappings=new Map();aliases=new Map();mappingPanel.replaceChildren();
  mappingPanel.append(el('h3','','Match coach labels to franchises'),el('p','small muted','Suggested matches use shared Pokémon, not coach identity. Check every selection. Points and Total rows are ignored.'));
  for(const b of found.blocks){const ranked=blockMatches(b,teams),top=ranked[0],second=ranked[1],field=select(b.label+' ('+b.mons.length+' Pokémon)',[['','Choose franchise'],...teams.map(t=>[t.name,t.name])]);if(top&&norm(top.name)===norm(b.label))field.input.value=top.name;else if(top?.overlap>=3&&top.overlap>(second?.overlap||0)+1)field.input.value=top.name;field.wrap.append(el('small','muted',top?.overlap?top.name+' · '+top.overlap+' shared Pokémon':'No reliable suggestion'));mappingPanel.append(field.wrap);mappings.set(b.id,field.input);}
  const known=[...new Map([...teams.flatMap(t=>t.pokemon.map(monName)),...(available||[]).map(x=>x.name)].map(n=>[key(n),n])).values()],byKey=new Map(known.map(n=>[key(n),n]));
  const unknown=[...new Set(found.blocks.flatMap(b=>b.mons))].filter(n=>!byKey.has(key(n)));
  if(unknown.length){mappingPanel.append(el('h3','','Check unmatched Pokémon'),el('p','small muted','Choose an exact published name for spelling or form differences. Nothing is corrected automatically.'));
   const list=el('datalist');list.id='roster-compare-canonical';for(const n of known){const o=el('option');o.value=n;list.append(o);}mappingPanel.append(list);
   for(const n of unknown){const field=el('label','filter-field',n),input=el('input');input.setAttribute('list',list.id);input.placeholder='Choose published Pokémon';const candidates=known.map(v=>({v,d:distance(key(n),key(v))})).sort((a,b)=>a.d-b.d).slice(0,3);field.append(input,el('small','muted','Possible matches: '+candidates.map(x=>x.v).join(', ')));mappingPanel.append(field);aliases.set(n,input);}
  }
  for(const w of found.warnings)mappingPanel.append(el('p','alert',w));
  run.textContent='Confirm mapping & compare';status.textContent=found.blocks.length+' roster blocks detected. Verify mappings and spelling corrections.';
 }
 function compare(){result.replaceChildren();try{const rows=window.XLSX.utils.sheet_to_json(workbook.Sheets[sheet.input.value],{header:1,defval:'',raw:false,blankrows:false});let parsed;
 const found=rosterBlocks(rows);
 if(found.blocks.length){if(!detected){prepareBlocks(found);return;}
  const map=Object.fromEntries([...mappings].map(([id,input])=>[id,input.value])),known=new Map([...teams.flatMap(t=>t.pokemon.map(monName)),...(available||[]).map(x=>x.name)].map(n=>[key(n),n])),fixed=Object.create(null);
  for(const [n,input] of aliases){if(input.value.trim()){const exact=known.get(key(input.value));if(!exact)throw Error('Choose a published Pokémon for '+n);fixed[n]=exact;}}
  parsed=mappedBlocks(detected,map,fixed,teams);
 }else parsed=parseRosterRows(rows,teams);
 const report=compareRosters(teams,available,pending,parsed);
 status.textContent=report.transfers.length+' transfers · '+report.pickups.length+' pickups · '+report.drops.length+' drops · '+report.unknown.length+' unknown.';
 if(report.missing.length)result.append(el('p','alert','Missing franchises: '+report.missing.join(', ')+'. Upload a complete snapshot before preparing moves.'));
 for(const w of report.warnings)result.append(el('p','small muted',w));
 for(const s of report.suggestions){const card=el('section','txn-franchise');card.append(el('strong','',s.label));for(const o of s.operations)card.append(el('p','small',o.franchise+': sends/drops '+(o.remove.join(', ')||'none')+'; receives '+(o.add.join(', ')||'none')));const review=button('Review in roster editor',()=>{d.close();onReview(s);});review.disabled=s.blocked;if(s.reserved)card.append(el('p','small muted','Touches a queued movement. Review the existing queue first.'));card.append(review);result.append(card);}
 if(report.review.length){const box=el('section','txn-franchise');box.append(el('strong','','Needs manual review'));for(const x of report.review)box.append(el('p','small',x));result.append(box);}
 if(!report.suggestions.length&&!report.review.length&&!report.missing.length)result.append(el('p','muted','No differences found.'));
 result.append(el('p','small muted','These are inferred candidates from two snapshots, not proof of an agreed trade. Confirm each movement and refresh the comparison after applying it.'));
 }catch(e){status.textContent=e.message;}}
 sheet.input.addEventListener('change',()=>{result.replaceChildren();reset();run.textContent='Compare rosters';});d.showModal();
}
window.LaminaRosterTools={fixtureRows,drawFixture,fixtureDialog,parseRosterRows,compareRosters,compareDialog,rosterBlocks,blockMatches,mappedBlocks};
})();