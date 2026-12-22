/* Shared owner-controlled D1 draft room, scoped to the signed-in league. */
(function(global){
'use strict';
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
const button=(label,fn,cls='small-button')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
const showPoints=n=>Number.isFinite(n)?String(Math.round(n*100)/100):'—';
const limit=36;
function render(root,{league,valid,preview=()=>false,icon,spiritFor=()=>null,onHistory=()=>{},onSetup=()=>{},onSaved=()=>{}}){
 const spiritMark=(node,id)=>global.LaminaSpiritUI?.appendMark(node,spiritFor(id))||node;
 const panel=el('div','lamina-draft-room'),head=el('header','draft-room-header'),heading=el('div'),title=el('h1','','Draft room'),subtitle=el('p','muted','Loading…'),tools=el('div','draft-room-tools');
 heading.append(title,subtitle);head.append(heading,tools);const status=el('p','draft-room-status');status.setAttribute('role','status');const body=el('div','draft-room-content');panel.append(head,status,body);root.append(panel);
 const endpoint='/api/pilot/draft-room/'+encodeURIComponent(league);
 let data=null,busy=false,polling=false,timer=null,spectator=false,query='',filter='available',page=0,selectedTeam=null,order=[],format='snake',rounds=0,lastRevision=null,stopped=false,loadSeq=0,loadFailed=false;
 const allowed=()=>panel.isConnected&&valid();
 const error=e=>String(e?.message||'Draft request failed').slice(0,220);
 async function request(payload,revision){
  const response=await fetch(endpoint+(revision?'?since='+encodeURIComponent(revision):''),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000),...(payload?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})});
  const x=await response.json();if(!response.ok)throw Error(x.error||'Draft service unavailable');return x;
 }
 const manage=()=>data?.canManage&&!preview()&&!spectator;
 const queueAllowed=()=>!!data?.ownTeam&&!spectator&&!preview()&&data.status!=='completed';
 const teamName=id=>data?.franchises?.find(t=>t.id===id)?.name||'Unknown franchise';
 const getMon=id=>data?.pool?.find(m=>m.id===id);
 const respect=()=>data?.available&&data.status==='live'&&manage()&&!busy;
 async function load(force=false){
  if(!allowed()||polling||busy)return;
  const seq=++loadSeq;polling=true;try{
   const next=await request(null,force?null:data?.revision);
   if(!allowed()||seq!==loadSeq)return;if(next.league!==league)throw Error('Draft scope mismatch');
   if(next.unchanged&&data){
    const changed=JSON.stringify(next.queue)!==JSON.stringify(data.queue)||next.assignedReady!==data.assignedReady||next.canManage!==data.canManage||next.ownTeam!==data.ownTeam||next.status!==data.status;
    data={...data,...next};if(changed||loadFailed){loadFailed=false;paint();}return;
   }
   if(!data||lastRevision!==next.revision||next.seasonId!==data.seasonId){
    order=next.config?.order?.slice()||next.franchises?.map(t=>t.id)||[];format=next.config?.format||'snake';rounds=next.config?.rounds||next.rules?.max||1;
    lastRevision=next.revision;
   }
   data=next;loadFailed=false;paint();
  }catch(e){if(allowed()&&seq===loadSeq){loadFailed=true;status.textContent=error(e);if(!data){body.replaceChildren(el('p','muted','Draft room unavailable.'),button('Retry',()=>void load(true)));}else{paintTools();for(const b of body.querySelectorAll('button,input,select'))b.disabled=true;}}}finally{if(seq===loadSeq)polling=false;}
 }
 async function mutate(action,extra={}){
  if(!allowed()||busy||!data||action!=='queue'&&!manage()||action==='queue'&&!queueAllowed())return;
  ++loadSeq;polling=false;busy=true;status.textContent='Saving…';paintTools();
  // Disable controls while a request is outstanding. A server revision check
  // prevents double clicks, stale turns and concurrent commissioners.
  for(const b of body.querySelectorAll('button,input,select'))b.disabled=true;
  try{const r=await request({action,seasonId:data.seasonId,revision:data.revision,...extra});if(!allowed())return;if(!r.saved)throw Error('Save was not verified');status.textContent=action==='queue'?'Queue saved.':action==='complete'?'Draft completed. Official picks and rosters saved.':'Saved.';onSaved();}
  catch(e){if(allowed())status.textContent=error(e);}
  finally{busy=false;if(allowed())await load(true);}
 }
 const queueUpdate=ids=>void mutate('queue',{previous:data.queue.slice(),ids});
 function paintTools(){
  tools.replaceChildren(button('Refresh',()=>void load(true)),button(spectator?'Exit spectator view':'Spectator view',()=>{spectator=!spectator;paint();}));
  if(busy)for(const b of tools.querySelectorAll('button'))b.disabled=true;
 }
 function config(parent){
  const section=el('section','panel draft-config'),header=el('div','draft-room-section-head');header.append(el('h2','','Draft configuration'),el('p','muted','Choose the order, format and number of rounds. The league rules determine roster sizes and budgets.'));section.append(header);
  const form=el('div','draft-config-fields'),label=el('label','filter-field','Format'),f=el('select');f.append(new Option('Snake','snake'),new Option('Linear','linear'));f.value=format;f.addEventListener('change',()=>format=f.value);label.append(f);
  const count=el('label','filter-field','Rounds'),n=el('input');n.type='number';n.min='1';n.max=String(data.rules.max);n.step='1';n.value=String(rounds);n.addEventListener('input',()=>rounds=Number(n.value));count.append(n);form.append(label,count);
  section.append(form,el('h3','','First-round order'));const list=el('ol','draft-order-list');
  function reorder(index,step){const j=index+step;if(j<0||j>=order.length)return;[order[index],order[j]]=[order[j],order[index]];paintOrder();}
  function paintOrder(){list.replaceChildren();order.forEach((id,i)=>{const row=el('li','draft-order-row'),name=el('strong','',teamName(id)),up=button('↑',()=>reorder(i,-1)),down=button('↓',()=>reorder(i,1));up.setAttribute('aria-label','Move '+teamName(id)+' up');down.setAttribute('aria-label','Move '+teamName(id)+' down');up.disabled=i===0;down.disabled=i===order.length-1;row.append(el('span','muted',String(i+1)),name,up,down);list.append(row);});}
  paintOrder();section.append(list);
  const actions=el('div','toolbar'),save=button('Save configuration',()=>void mutate('configure',{order,format,rounds}),'primary-action');actions.append(save);
  if(data.status==='configured'){
   const start=button('Start draft',()=>{if(global.confirm('Start the draft using the saved configuration?'))void mutate('start',{confirm:true});},'primary-action');start.disabled=!data.assignedReady;actions.append(start,button('Cancel configuration',()=>{if(global.confirm('Cancel the unopened draft configuration?'))void mutate('cancel-configuration');}));
   if(!data.assignedReady)section.append(el('p','alert','Assign one active coach to every franchise before starting.'));
   section.append(el('p','muted small','Save any changes to the order or rounds before pressing Start draft.'));
  }section.append(actions);parent.append(section);
 }
 function teamGrid(parent){
  const section=el('section','panel draft-teams'),head=el('div','draft-room-section-head');head.append(el('h2','','Franchises'),el('p','muted','Select a franchise to view its roster.'));section.append(head);
  const grid=el('div','draft-team-grid'),detail=el('div','draft-team-detail');if(!data.teams.some(t=>t.id===selectedTeam))selectedTeam=data.current||data.ownTeam||data.teams[0]?.id;
  function paintDetail(){
   detail.replaceChildren();const t=data.teams.find(x=>x.id===selectedTeam);if(!t)return;
   for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.team===t.id));
   detail.append(spiritMark(el('h3','',t.name+' roster'),t.id));const rows=el('div','draft-roster-list');for(const m of t.roster){const r=el('div','draft-roster-row');if(icon)r.append(icon('taken',m.name));r.append(el('strong','',m.name),el('span','muted',showPoints(m.points)+' pts'));rows.append(r);}detail.append(rows);if(!t.roster.length)detail.append(el('p','muted','No Pokémon yet.'));
  }
  for(const t of data.teams){const b=button('',()=>{selectedTeam=t.id;paintDetail();},'draft-team-tile');b.dataset.team=t.id;b.classList.toggle('on-clock',t.id===data.current);
   b.append(spiritMark(el('strong','',t.name),t.id),el('span','draft-team-money',showPoints(t.remaining)+' pts left'),el('small','muted',t.roster.length+' / '+data.rules.max+' · '+(t.finished?'Finished':t.id===data.current?'On the clock':'Roster')));grid.append(b);}
  section.append(grid,detail);paintDetail();parent.append(section);
 }
 function recent(parent){
  const sec=el('section','panel draft-picks-panel');sec.append(el('h2','','Recorded picks'));
  const list=el('div','draft-picks-list'),picks=data.picks.slice().reverse();for(const p of picks.slice(0,spectator?30:12)){const row=el('div','draft-pick-row');row.append(el('span','draft-pick-number','#'+p.pickNumber));if(icon)row.append(icon('taken',p.name));const copy=el('div');copy.append(el('strong','',p.name),el('small','muted',p.team));row.append(copy,el('span','',showPoints(p.points)+' pts'));list.append(row);}sec.append(list);if(!picks.length)sec.append(el('p','muted','No official picks yet.'));if(picks.length>(spectator?30:12))sec.append(el('p','muted small','Showing latest '+(spectator?30:12)+' of '+picks.length+' picks.'));parent.append(sec);
 }
 function queue(parent){
  if(!queueAllowed())return;
  const sec=el('section','panel draft-private-queue');sec.append(el('h2','','My private queue'),el('p','muted small','Only your signed-in account can read or edit this list. Picks are never made automatically.'));
  const list=el('ol','draft-order-list');data.queue.forEach((id,i)=>{const m=getMon(id);if(!m)return;const row=el('li','draft-order-row'),desc=el('div');desc.append(el('strong','',m.name),el('small','muted',m.taken?'Already taken':showPoints(m.points)+' pts'));const move=delta=>{const ids=data.queue.slice(),j=i+delta;if(j>=0&&j<ids.length){[ids[i],ids[j]]=[ids[j],ids[i]];queueUpdate(ids);}};const up=button('↑',()=>move(-1)),down=button('↓',()=>move(1)),remove=button('Remove',()=>queueUpdate(data.queue.filter(x=>x!==id)));up.setAttribute('aria-label','Move '+m.name+' up');down.setAttribute('aria-label','Move '+m.name+' down');up.disabled=i===0;down.disabled=i===data.queue.length-1;row.append(el('span','muted',String(i+1)),desc,up,down,remove);list.append(row);});sec.append(list);if(!data.queue.length)sec.append(el('p','muted','Add Pokémon from the draftboard.'));parent.append(sec);
 }
 function board(parent){
  const sec=el('section','panel draft-board-panel'),h=el('div','draft-room-section-head');h.append(el('h2','','Draftboard'),el('p','muted',data.pool.filter(m=>!m.taken).length+' available · '+data.pool.length+' total'));sec.append(h);
  const controls=el('div','toolbar'),search=el('input'),f=el('select'),list=el('div','draft-board-list'),pagination=el('div','toolbar draft-page-controls');search.type='search';search.placeholder='Search Pokémon';search.setAttribute('aria-label','Search draftboard');search.value=query;f.setAttribute('aria-label','Draftboard availability');f.append(new Option('Available','available'),new Option('Taken','taken'),new Option('All','all'));f.value=filter;
  const currentTeam=data.teams.find(t=>t.id===data.current),queueSet=new Set(data.queue);
  function paintRows(){
   const q=query.trim().toLowerCase(),items=data.pool.filter(m=>(filter==='all'||(filter==='taken'?m.taken:!m.taken))&&(!q||m.name.toLowerCase().includes(q))).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));page=Math.max(0,Math.min(page,Math.ceil(items.length/limit)-1));list.replaceChildren();pagination.replaceChildren();
   for(const m of items.slice(page*limit,(page+1)*limit)){
    const row=el('div','draft-board-row');if(icon)row.append(icon('taken',m.name));const label=el('div');label.append(el('strong','',m.name),el('small','muted',m.taken?'Taken':showPoints(m.points)+' pts'));row.append(label);
    const actions=el('div','draft-row-actions');
    if(queueAllowed()){
     const inQueue=queueSet.has(m.id),q=button(inQueue?'Queued':'+ Queue',()=>queueUpdate(inQueue?data.queue.filter(id=>id!==m.id):[...data.queue,m.id]));q.setAttribute('aria-label',(inQueue?'Remove ':'Queue ')+m.name);q.disabled=!inQueue&&(m.taken||data.queue.length>=200);actions.append(q);
    }
    if(respect()&&currentTeam&&!m.taken){const b=button('Pick',()=>void mutate('pick',{team:currentTeam.id,mon:m.id}),'primary-action');b.setAttribute('aria-label','Pick '+m.name);b.disabled=m.points>currentTeam.remaining+1e-8||currentTeam.roster.length>=data.rules.max;actions.append(b);}
    row.append(actions);list.append(row);
   }
   if(!items.length)list.append(el('p','muted','No Pokémon match your filters.'));
   if(items.length>limit){const prev=button('Previous',()=>{page--;paintRows();}),next=button('Next',()=>{page++;paintRows();});prev.disabled=page===0;next.disabled=(page+1)*limit>=items.length;pagination.append(prev,el('span','muted',Math.min(items.length,page*limit+1)+'–'+Math.min(items.length,(page+1)*limit)+' of '+items.length),next);}
  }
  search.addEventListener('input',()=>{query=search.value;page=0;paintRows();});f.addEventListener('change',()=>{filter=f.value;page=0;paintRows();});controls.append(search,f);sec.append(controls,list,pagination);paintRows();parent.append(sec);
 }
 function paint(){
  if(!allowed())return;paintTools();body.replaceChildren();if(!data)return;
  subtitle.textContent=data.seasonName||data.leagueName||'Draft room';
  if(!data.available){body.append(el('section','panel',data.reason||'No pre-season draft available.'),button(data.canManage?'Open league setup':'View season',data.canManage?onSetup:onHistory));return;}
  const banner=el('section','draft-current panel');const current=data.teams.find(t=>t.id===data.current);
  banner.append(el('div','draft-clock-label',data.status==='live'?'Live draft':data.status==='completed'?'Completed draft':data.status==='configured'?'Ready to start':'Pre-draft setup'));
  banner.append(spiritMark(el('h2','',current?current.name+' is on the clock':data.status==='completed'?'Draft completed':data.status==='live'?'All scheduled turns used':'Draft has not started'),current?.id));
  if(current)banner.append(el('p','muted','Pick '+data.pickNumber+' · '+showPoints(current.remaining)+' points remaining · '+current.roster.length+' Pokémon'));
  if(data.status==='live'&&!data.assignedReady)banner.append(el('p','alert','A franchise assignment changed. Resolve active coach assignments before making picks.'));
  if(manage()&&data.status==='live'){
   const actions=el('div','toolbar');
   if(current){const pass=button('Skip turn',()=>void mutate('skip',{team:current.id})),finishTeam=button('Finish team',()=>{if(global.confirm('Finish '+current.name+' for this draft?'))void mutate('finish-team',{team:current.id});});finishTeam.disabled=current.roster.length<data.rules.min;actions.append(pass,finishTeam);}
   const undo=button('Undo last action',()=>void mutate('undo'));undo.disabled=!data.canUndo;const done=button('Complete draft',()=>{if(global.confirm('Save official draft picks and transfer all rosters to season setup? This ends live drafting.'))void mutate('complete',{confirm:true});},'primary-action');done.disabled=!data.canComplete;actions.append(undo,done);if(!data.assignedReady)for(const b of actions.querySelectorAll('button'))b.disabled=true;banner.append(actions);
  }
  if(data.status==='completed'&&manage())banner.append(button('Return to season setup',onSetup,'primary-action'));body.append(banner);
  if(manage()&&['unconfigured','configured'].includes(data.status))config(body);
  const columns=el('div','draft-room-columns'),main=el('div','draft-room-main'),side=el('div','draft-room-side');teamGrid(main);if(!spectator&&data.status!=='completed')board(main);recent(side);queue(side);columns.append(main,side);body.append(columns);
  if(busy)for(const b of body.querySelectorAll('button,input,select'))b.disabled=true;
 }
 async function tick(){if(stopped||!allowed()){stopped=true;return;}if(!document.hidden&&!busy)await load(false);if(!stopped&&allowed())timer=setTimeout(tick,5000);}
 paintTools();void load(true).finally(()=>{if(allowed())timer=setTimeout(tick,5000);});
 return ()=>{stopped=true;clearTimeout(timer);};
}
global.LaminaDraftRoom={render};
})(globalThis);
