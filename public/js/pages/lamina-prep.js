/* D1-powered port of the CP4.176-182 Match Prep workspace. */
(()=>{
'use strict';
const SBL=window.SBL=window.SBL||{};
const pages=[['overview','Overview'],['scouting','Scouting'],['analysis','Analysis'],['prep','My Prep']];
const tools=[
 ['overview','Team Overview','overview','full'],['threats','Threat Board','scouting','full'],
 ['matches','Replays','scouting','full'],['planner','Team Planner','analysis','full'],
 ['typechart','Type Chart','analysis','half'],['coverage','Team Coverage','analysis','full'],
 ['switch','Switch-In Analyser','analysis','full'],['speed','Speed Workbench','analysis','full'],
 ['notebook','Prep Notebook','prep','full'],['checklist','Prep Checklist','prep','half'],['findings','Saved Findings','prep','half'],['gameplan','Game Plan','prep','full']];
const Pilot=SBL.laminaPrepPilot;
const meta=new Map(tools.map(([id,title,page,width])=>[id,{id,title,page,width}]));
function cleanLayout(raw){
 const result=[],seen=new Set();
 for(const x of Array.isArray(raw)?raw:tools.map(([id,title,page,width])=>({id,page,width}))){
  const m=meta.get(typeof x==='string'?x:x?.id);if(!m||seen.has(m.id))continue;seen.add(m.id);
  result.push({id:m.id,page:pages.some(p=>p[0]===x.page)?x.page:m.page,width:x.width==='half'?'half':x.width==='full'?'full':m.width});
 }
 return result;
}
function cleanPilotLayout(raw){return cleanLayout(raw).filter(w=>Pilot.ids.includes(w.id));}
function render(root,data,ui){
 const {el,append,card,btn,icon,tag,link,openMonPicker,request,persistPreference,scope,notes,state}=ui;
 const generation=state.renderGeneration=(state.renderGeneration||0)+1,valid=()=>ui.valid()&&state.renderGeneration===generation;
 const persist=patch=>persistPreference(patch,scope.split('|').at(-1));
 const C=SBL.laminaCatalogue,M=SBL.matchups,W=SBL.laminaWorksheet;
 const shell=el('div','lp-pilot');root.append(shell);
 const teams=(data.rosters?.teams||[]).filter(t=>t.franchise?.participation==='participating'&&t.franchise.franchiseId);
 const rosterId=t=>t.franchise.franchiseId;
 const teamFor=id=>teams.find(t=>rosterId(t)===id);
 const myId=data.team?.activeFranchise?.franchiseId;
 const title=card('Match Prep',null);title.panel.classList.add('lp-match-header');
 const selects=el('div','lp-match-controls'),your=el('select'),opp=el('select');
 const select=(node,label)=>{node.setAttribute('aria-label',label);return append(el('label','txn-label',label),node);};
 function fill(node,exclude,chosen){node.replaceChildren();for(const t of teams.filter(t=>rosterId(t)!==exclude))node.append(new Option(t.franchiseName,rosterId(t)));if([...node.options].some(x=>x.value===chosen))node.value=chosen;}
 const seasonId=data.rosters?.season?.id,leagueId=data.rosters?.league?.leagueId;
 const target=state.fixtureTarget?.seasonId===seasonId?state.fixtureTarget:null;delete state.fixtureTarget;
 fill(your,null,myId||state.your);if(myId&&your.value===myId)your.disabled=true;fill(opp,your.value,target?.opponentId||state.opponent);
 const weekSelect=el('select');state.weeks??={};
 function fillWeeks(chosen){
   const left=teamFor(your.value),right=teamFor(opp.value),weeks=[];
   for(const r of data.fixtures?.rounds||[])if(r.matches.filter(m=>m.home===left?.franchiseName&&m.away===right?.franchiseName||m.away===left?.franchiseName&&m.home===right?.franchiseName).length===1)weeks.push(String(r.week));
   weekSelect.replaceChildren(new Option('General opponent prep',''));
   for(const w of [...new Set(weeks)])weekSelect.append(new Option(/^week\b/i.test(w)?w:'Week '+w,w));
   if([...weekSelect.options].some(o=>o.value===chosen))weekSelect.value=chosen;
 }
 fillWeeks(target?.week??state.weeks[seasonId+'|'+opp.value]);
 const notebook=btn('Notes',()=>activateSection('notebook'));
 selects.append(select(your,myId?'Your team':'Compare team'),select(opp,'Opponent'),select(weekSelect,'Fixture'),notebook);title.panel.append(selects);shell.append(title.panel);
 if(teams.length<2){root.append(el('p','muted','At least two participating franchises are needed.'));return;}
 let token=0;
 const workspace=card('Preparation tools',null);workspace.panel.classList.add('lp-workspace');
 const status=el('span','small muted'),tabs=el('nav','lp-pages analytics-prep-sections'),grid=el('div','lp-widget-grid analytics-worksheet'),widgets=new Map();
 const sections=[['overview','Rosters'],['scouting','Scouting'],['typechart','Typing'],['coverage','Type Coverage'],['speed','Speed Workbench'],['utility','Utility moves'],['switch','Calculate'],['notebook','Notes']];
 const labels=new Map(sections),defaults=()=>sections.map(([id])=>({id,visible:true}));
 let loadedLayout=data.team?.preferences?.prepWorksheetLayout;
 if(Array.isArray(loadedLayout)&&loadedLayout.length===6&&!loadedLayout.some(x=>x.id==='coverage')){const i=loadedLayout.findIndex(x=>x.id==='typechart');if(i>=0)loadedLayout=[...loadedLayout.slice(0,i+1),{id:'coverage',visible:true},...loadedLayout.slice(i+1)];}
 if(Array.isArray(loadedLayout)&&loadedLayout.length===7&&!loadedLayout.some(x=>x.id==='scouting'))loadedLayout=[loadedLayout[0],{id:'scouting',visible:true},...loadedLayout.slice(1)];
 let activeSection=target?'overview':state.prepSection||'overview';const sectionHooks=new Map();
 let layout=Array.isArray(loadedLayout)&&loadedLayout.length===sections.length&&new Set(loadedLayout.map(x=>x.id)).size===sections.length&&loadedLayout.every(x=>labels.has(x.id)&&typeof x.visible==='boolean')&&loadedLayout[0].id==='overview'&&loadedLayout.every(x=>!['overview','notebook'].includes(x.id)||x.visible)?loadedLayout.map(x=>({...x})):defaults();
 const editor=el('details','analytics-layout-editor'),editorBody=el('div','analytics-layout-rows'),layoutStatus=el('p','small muted');
 editor.append(el('summary','','Customise tabs'),el('p','small muted','Choose which tools are visible and in what order.'),editorBody);
 layoutStatus.setAttribute('aria-live','polite');let savingLayout=false;
 const saveLayout=btn('Save layout',async()=>{
   if(savingLayout||!valid())return;
   savingLayout=true;paintEditor();layoutStatus.textContent='Saving layout…';
   const snapshot=layout.map(x=>({...x}));
   try{const r=await persist({prepWorksheetLayout:snapshot});if(r?.saved!==true)throw Error('Layout save not confirmed');
     if(valid())layoutStatus.textContent='Layout saved to your account.';
   }catch(e){if(valid())layoutStatus.textContent='Layout not synced. '+(e?.message||'Try again.');}
   finally{savingLayout=false;if(valid())paintEditor();}
 });
 const resetLayout=btn('Reset layout',()=>{layout=defaults();paintEditor();layoutPaint();layoutStatus.textContent='Default layout restored. Save to sync.';});
 editor.append(append(el('div','lp-toolbar'),saveLayout,resetLayout),layoutStatus);
 tabs.setAttribute('aria-label','Preparation sections');
 function paintEditor(){
   editorBody.replaceChildren();saveLayout.disabled=savingLayout;resetLayout.disabled=savingLayout;
   for(const [i,section] of layout.entries()){
     const mandatory=['overview','notebook'].includes(section.id),row=el('div','analytics-layout-row'),check=el('input');
     check.type='checkbox';check.checked=section.visible;check.disabled=mandatory||savingLayout;check.setAttribute('aria-label','Show '+labels.get(section.id));
     check.addEventListener('change',()=>{section.visible=check.checked;layoutPaint();layoutStatus.textContent='Unsaved layout changes.';});
     const label=append(el('label','lp-prep-check'),check,document.createTextNode(labels.get(section.id)+(mandatory?' (required)':'')));
     const move=delta=>{const j=i+delta;if(i===0||j<1||j>=layout.length||savingLayout)return;[layout[i],layout[j]]=[layout[j],layout[i]];paintEditor();layoutPaint();layoutStatus.textContent='Unsaved layout changes.';};
     const up=btn('↑',()=>move(-1)),down=btn('↓',()=>move(1));up.setAttribute('aria-label','Move '+labels.get(section.id)+' up');down.setAttribute('aria-label','Move '+labels.get(section.id)+' down');up.disabled=i<=1||savingLayout;down.disabled=i===0||i===layout.length-1||savingLayout;
     row.append(label,append(el('div','analytics-layout-order'),up,down));editorBody.append(row);
   }
 }
 workspace.panel.append(status,tabs,editor);shell.append(workspace.panel,grid);
 const notePanel=ui.canPrep?.()?el('div',''):notes();
 function activateSection(id){
   if(!layout.some(x=>x.id===id&&x.visible))id='overview';
   activeSection=id;state.prepSection=id;
   for(const b of tabs.querySelectorAll('button')){const on=b.dataset.section===id;b.setAttribute('aria-pressed',String(on));if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
   for(const p of grid.querySelectorAll(':scope > [data-widget]'))p.hidden=p.dataset.widget!==id;
   sectionHooks.get(id)?.();
 }
 function layoutPaint(){
   tabs.replaceChildren();grid.replaceChildren();
   for(const {id,visible} of layout){
     if(!visible)continue;const label=labels.get(id),button=btn(label,()=>activateSection(id),'section-tab');button.dataset.section=id;tabs.append(button);
     const node=widgets.get(id);if(!node)continue;
     const wrap=el('section','lp-widget lp-full');wrap.dataset.widget=id;wrap.append(node);grid.append(wrap);
   }
   activateSection(activeSection);
 }

 paintEditor();
 const perf=data.performance?.season?.id===data.rosters?.season?.id?data.performance:null;
 const evidence=new Map();
 for(const row of perf?.pokemon||[]){const k=row.franchiseId+'|'+C.key(row.species),list=evidence.get(k)||[];list.push(row);evidence.set(k,list);}
 const stat=(id,name)=>{const list=evidence.get(id+'|'+C.key(name))||[];return list.length===1?list[0]:{};};
 const scoutFor=(id,formId)=>SBL.laminaScouting.summarize(perf,id,formId);
 async function movesFor(mon,version){
  if(mon.moveEvidenceStatus==='available'||mon.moveEvidenceStatus==='unavailable')return mon.candidateMoves;
  if(mon.movePending)return mon.movePending;
  mon.movePending=C.moveEvidence(mon,version).then(evidence=>{mon.moveEvidenceStatus=evidence.status;mon.candidateMoves=evidence.moves;return evidence.moves;}).finally(()=>{mon.movePending=null;});
  return mon.movePending;
 }
 async function load(){
  const run=++token,measure=ui.canAudit?.()===true,replacement=ui.canPrep?.()===true,loadStarted=performance.now();let readyMeasurement=null,selectionMeasurement=null;shell.querySelector('.prep-sheet-preview')?.remove();workspace.panel.hidden=replacement;grid.hidden=replacement;title.panel.hidden=replacement;document.querySelectorAll('dialog.lp-dossier[open]').forEach(d=>d.close());state.your=your.value;state.opponent=opp.value;status.textContent='Loading matchup…';widgets.clear();sectionHooks.clear();grid.replaceChildren(el('p','lp-empty','Loading matchup…'));
  const left=teamFor(your.value),right=teamFor(opp.value);if(!left||!right)return;
  const week=weekSelect.value,selectionKey=JSON.stringify([seasonId,rosterId(left),rosterId(right),week]);
  const privateAllowed=!!myId&&rosterId(left)===myId&&data.team?.season?.id===seasonId&&data.team?.league?.leagueId===leagueId;
  state.weeks[seasonId+'|'+rosterId(right)]=week;state.worksheetDrafts??={};state.selections??={};
  const endpoint='/api/pilot/personal/worksheet/'+encodeURIComponent(leagueId),scopeFields={seasonId,opponentId:rosterId(right),week};
  const same=x=>x?.source==='cloudflare-d1'&&x.leagueId===leagueId&&x.seasonId===seasonId&&x.ownId===rosterId(left)&&x.opponentId===rosterId(right)&&x.week===week;
  // Catalogue and saved private worksheet are independent reads.
  const readWorksheet=async()=>{
    if(!privateAllowed)return {remote:null,readError:''};
    try{
      const q=new URLSearchParams({season:seasonId,opponent:rosterId(right),week});
      const response=await fetch(endpoint+'?'+q,{credentials:'same-origin',cache:'no-store',headers:{'accept':'application/json','x-lamina-expected-account':scope.split('|')[0]}});
      const x=await response.json();if(!response.ok||!same(x))throw Error('Worksheet scope mismatch');
      return {remote:x,readError:''};
    }catch{return {remote:null,readError:'Saved worksheet unavailable. Retry by reopening this matchup.'};}
  };
  const [profiles,worksheet]=await Promise.all([C.profiles([...left.pokemon,...right.pokemon].map(m=>m.name)).catch(()=>({version:null,entries:new Map()})),readWorksheet()]);
  if(run!==token||!valid())return;
  const build=t=>t.pokemon.map(m=>{const profile=profiles.entries.get(C.key(m.name))||null,u=stat(rosterId(t),m.name);return {species:m.name,name:m.name,franchiseId:rosterId(t),profile,formId:u.formId||profile?.id||null,scout:scoutFor(rosterId(t),u.formId||profile?.id||null),types:profile?.types||[],stats:profile?.stats||{},usage:{appearances:u.games||0,kills:u.kills||0,gameSets:[]},observedMoves:(u.observedMoves||[]).map(m=>m.name),observations:u.observedMoves||[],candidateMoves:[],record:u};});
  const ours=build(left),theirs=build(right);
  let {remote,readError}=worksheet;
  const draft=state.worksheetDrafts[selectionKey];
  let conflict=!!(draft&&remote&&draft.revision!==remote.revision);
  let selected=(draft?.selected??remote?.selected??state.selections[selectionKey]??[]).filter(n=>ours.some(m=>m.name===n)).slice(0,6);
  let revision=draft?draft.revision:remote?.revision??null;
  let noteValue=draft?.notes??remote?.notes??'',saving=false;
  const worksheetNotes=el('textarea');worksheetNotes.rows=4;worksheetNotes.maxLength=8000;worksheetNotes.value=noteValue;worksheetNotes.setAttribute('aria-label','Private matchup notes');
  const saveFeedback=el('p','small muted');saveFeedback.setAttribute('aria-live','polite');
  saveFeedback.textContent=conflict?'A newer worksheet exists on another device. Reload saved worksheet before saving.':readError|| (draft?'Unsaved changes on this device.':remote?.revision?'Saved worksheet loaded.': 'No saved worksheet yet.');
  if(remote?.unavailable?.length)saveFeedback.textContent+=' No longer on your roster: '+remote.unavailable.join(', ')+'.';
  function rememberDraft(){state.worksheetDrafts[selectionKey]={revision,selected:[...selected],notes:worksheetNotes.value};saveFeedback.textContent=conflict?'Unsaved changes; newer remote worksheet exists. Reload before saving.':remote?'Unsaved changes. Save to sync across devices.':readError||'Local unsaved changes.';}
  worksheetNotes.addEventListener('input',rememberDraft);
  const active=()=>ours.filter(m=>selected.includes(m.name)),selectedOrAll=()=>selected.length?active():ours;
  widgets.clear();
  const tracking=SBL.laminaPrepItems.create({leagueId:data.team.league.leagueId,seasonId:data.team.season?.id,opponentId:rosterId(right),opponentName:right.franchiseName,valid:()=>run===token&&valid(),el,append,card,btn,request});
  const personal=card('Prep Notebook','Fixture worksheet notes are saved above. These existing notes and items are season- or opponent-level, not fixture-specific.');if(privateAllowed){personal.panel.append(notePanel);for(const [id,type] of [['checklist','task'],['findings','finding'],['gameplan','plan']]){const box=el('details','lp-disclosure');box.append(el('summary','',meta.get(id).title),tracking.panel(type));personal.panel.append(box);}widgets.set('notebook',personal.panel);
  void tracking.load();}else{personal.panel.replaceChildren(el('p','small muted','Private preparation is available when comparing your own franchise.'));widgets.set('notebook',personal.panel);}status.textContent=profiles.version?'':'Some reference data is unavailable.';
  const set=(id,p)=>widgets.set(id,p.panel);
  const panel=(id,desc)=>card(id==='speed'?'Speed tiers':id==='switch'?'Standard-rules damage calculator':meta.get(id).title,desc);
  const types=m=>m.types.join(' / ')||'Unknown typing';
  const typePills=m=>{const node=el('span','lp-types');for(const t of m.types){const pill=el('span','lp-type',t);pill.dataset.type=t.toLowerCase();node.append(pill);}if(!node.children.length)node.append(el('small','muted','Unknown'));return node;};
  const ratio=n=>n===null?'?':n+'×';
  const monButton=(m,action)=>{const b=btn('',action,'lp-mon');b.append(icon('taken',m.name),el('strong','',m.name),typePills(m));return b;};
  function dossier(m){
   const d=el('dialog','lamina-mon-picker lp-dossier analytics-quick-scout'),head=el('div','lp-toolbar'),body=el('div');d.setAttribute('aria-label',m.name+' season scouting');head.append(el('strong','','Season scouting'),btn('Close',()=>d.close()));body.append(selectedInfo(m));d.append(head,body);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
   const loadBtn=btn('Show catalogued moves',async e=>{const button=e.currentTarget;button.disabled=true;const moves=await movesFor(m,profiles.version);if(!d.open||run!==token||!valid())return;body.append(el('p','small muted',moves.length?'Catalogue candidates, not confirmed current-format legality: '+moves.map(x=>x.name).join(', '):m.moveEvidenceStatus==='request_failed'?'Move request failed. Try again.':'Exact-form learnset unavailable.'));if(m.moveEvidenceStatus==='request_failed')button.disabled=false;});body.append(loadBtn);if(ui.openProfile)body.append(btn('Full performance profile',()=>{d.close();ui.openProfile({name:m.name},m.franchiseId===rosterId(left)?left.franchiseName:right.franchiseName);}));if(privateAllowed)body.append(btn('Save scouting finding',()=>tracking.addFinding(m.name+': '+(m.observations.length?m.observations.map(x=>x.name+' ('+x.games+' games)').join(', '):'No observed moves recorded.'),'overview')));
  }
  function selectedInfo(m){
   const box=el('div','lp-dossier-info'),hero=el('div','lp-dossier-hero'),sc=m.scout;
   hero.append(icon('taken',m.name),append(el('div'),el('h3','',m.name),typePills(m),el('small','muted',m.franchiseId===rosterId(left)?left.franchiseName:right.franchiseName)));box.append(hero);
   const lv=Number(benchmarkLevel.value)||100,[uninvested,,maximum]=W.speedBenchmarks(m.stats.spe,lv,C);
   const metrics=el('div','analytics-scout-metrics');
   for(const [label,value] of [['Times brought',sc.available?String(sc.brought):'Unknown'],['0 EV Speed',uninvested??'Unknown'],['Max Speed',maximum??'Unknown']])metrics.append(append(el('div','analytics-scout-metric'),el('small','muted',label),el('strong','',value)));
   box.append(metrics,el('p','small muted',sc.available?sc.replays+' included replays · '+sc.previewCovered+' complete lineups'+(sc.partial?' · partial evidence':''):'No attributed scouting evidence available.'));
   box.append(el('p','small muted','Speed: standard level '+lv+', 31 IVs, neutral 0 EV / positive nature 252 EV. League-specific rules unverified.'));
   const moves=el('section','analytics-quick-evidence');moves.append(el('h4','','Moves used this season'));
   const sorted=[...sc.moves].sort((a,b)=>b.uses-a.uses||b.games-a.games||a.name.localeCompare(b.name)),largest=Math.max(1,...sorted.map(x=>x.uses));
   if(!sorted.length)moves.append(el('p','small muted',sc.available?'No moves recorded in available evidence.':'Evidence unavailable.'));
   for(const v of sorted){const row=el('div','analytics-scout-move'),track=el('span','analytics-scout-track'),fill=el('span');fill.style.width=(v.uses/largest*100)+'%';track.append(fill);row.append(el('strong','',v.name),track,el('span','',v.uses>0?v.uses+'×':'Unknown uses'),el('small','muted',v.games+' '+(v.games===1?'battle':'battles')));moves.append(row);}
   box.append(moves);
   for(const [kind,label] of [['items','Items revealed'],['abilities','Abilities observed']]){const group=el('section','analytics-quick-evidence');group.append(el('h4','',label));for(const v of sc[kind])group.append(append(el('div','analytics-scout-item'),el('strong','',v.name),el('small','muted',v.games+' '+(v.games===1?'battle':'battles'))));if(!sc[kind].length)group.append(el('p','small muted',sc.available?'None revealed in available evidence.':'Evidence unavailable.'));if(kind==='items')group.append(el('small','muted','Unrevealed items are unknown; items may change during battle.'));box.append(group);}
   const actions=el('div','lp-toolbar analytics-scout-actions');
   const jump=(id,fn)=>{if(!layout.some(x=>x.id===id&&x.visible))return;const d=box.closest('dialog');if(d?.open)d.close();fn();activateSection(id);};
   if(layout.some(x=>x.id==='scouting'&&x.visible))actions.append(btn('Battle history',()=>jump('scouting',()=>{scoutSide.value=m.franchiseId===rosterId(left)?'0':'1';fillScoutMons();scoutMon.value=m.name;scoutingPaint();})));
   if(layout.some(x=>x.id==='coverage'&&x.visible))actions.append(btn('Offensive coverage',()=>jump('coverage',()=>{covSide.value=m.franchiseId===rosterId(left)?'0':'1';fillCoverageMons();covMon.value=m.name;void coverageLoad();})));
   box.append(actions);return box;
  }
  const overview=card('Matchup','Select an opponent to scout them immediately. Your planned six is optional.');
  const sides=el('div','lp-team-sides'),selectionStrip=el('div','lp-selection-strip'),pickedCount=el('strong',''),picks=el('div','lp-sprite-grid'),enemyTiles=el('div','lp-sprite-grid');
  const pickReset=btn('Clear selection',()=>{selected=[];updateSelection();});
  function plannerPaint(){
   pickedCount.textContent=selected.length+'/6 selected';selectionStrip.replaceChildren();
   for(let i=0;i<6;i++){const m=ours.find(x=>x.name===selected[i]),slot=el('div','lp-selection-slot');if(m){slot.append(icon('taken',m.name),el('small','',m.name));}else slot.append(el('span','',String(i+1)),el('small','muted','Empty'));selectionStrip.append(slot);}
   picks.replaceChildren();for(const m of ours){const wrap=el('div','lp-roster-tile'),b=monButton(m,()=>{if(selected.includes(m.name))selected=selected.filter(n=>n!==m.name);else if(selected.length<6)selected.push(m.name);updateSelection();});b.setAttribute('aria-pressed',String(selected.includes(m.name)));b.disabled=selected.length===6&&!selected.includes(m.name);wrap.append(b,btn('Details',()=>dossier(m),'lp-detail-link'));picks.append(wrap);}
  }
  for(const m of theirs){const tile=monButton(m,()=>dossier(m));tile.append(el('small','muted',m.scout.available?m.scout.brought+' brought':'Replay evidence unavailable'));tile.setAttribute('aria-label','Scout '+m.name);enemyTiles.append(tile);}
  const yours=el('section','lp-team-side'),enemy=el('section','lp-team-side');
  yours.append(append(el('div','lp-side-head'),el('h3','',left.franchiseName),pickedCount),picks);
  enemy.append(append(el('div','lp-side-head'),el('h3','',right.franchiseName),el('small','muted',theirs.length+' Pokémon')),enemyTiles);
  sides.append(yours,enemy);
  const saveSix=btn('Save private worksheet',async()=>{
    if(saving||!remote||conflict||!valid()||run!==token)return;
    saving=true;saveSix.disabled=true;reloadSaved.disabled=true;saveFeedback.textContent='Saving worksheet…';
    const snapshot={revision,selected:[...selected],notes:worksheetNotes.value};
    try{
      const response=await fetch(endpoint,{method:'PUT',credentials:'same-origin',headers:{'content-type':'application/json','x-lamina-expected-account':scope.split('|')[0]},body:JSON.stringify({...scopeFields,...snapshot})});
      const result=await response.json();
      if(response.status===409)conflict=true;
      if(!response.ok||!result.saved||!same(result))throw Error(result.error||'Save not confirmed');
      if(!valid())return;revision=result.revision;remote=result;
      const current=state.worksheetDrafts[selectionKey];
      if(!current||(current.revision===snapshot.revision&&JSON.stringify(current.selected)===JSON.stringify(snapshot.selected)&&current.notes===snapshot.notes))delete state.worksheetDrafts[selectionKey];
      else if(current.revision===snapshot.revision)state.worksheetDrafts[selectionKey]={...current,revision};
      if(run===token&&valid())saveFeedback.textContent=state.worksheetDrafts[selectionKey]?'Saved earlier changes. New edits remain unsaved.':'Saved to your account. Available on other devices.';
    }catch(e){if(run===token&&valid())saveFeedback.textContent=e.message;}
    finally{saving=false;if(run===token&&valid()){saveSix.disabled=!remote||conflict;reloadSaved.disabled=false;}}
  });
  const reloadSaved=btn('Reload saved worksheet',()=>{if(state.worksheetDrafts[selectionKey]&&!confirm('Discard unsaved edits and reload the saved worksheet?'))return;delete state.worksheetDrafts[selectionKey];delete state.selections[selectionKey];void load();});
  saveSix.disabled=!remote||conflict;
  const saveArea=el('div','analytics-worksheet-save');
  if(privateAllowed){worksheetNotes.placeholder='Your game plan, reminders, or matchup notes…';const recovery=el('details','lp-disclosure');recovery.append(el('summary','','More save options'),reloadSaved);saveSix.classList.add('primary-action');saveArea.append(el('h4','',week?'Private fixture worksheet · '+week:'Private opponent worksheet'),el('small','muted','Only you can see this plan. Save to use it on another device.'),worksheetNotes,append(el('div','lp-toolbar'),saveSix,recovery),saveFeedback);}
  const plan=el('details','lp-disclosure analytics-optional-plan');plan.append(el('summary','','Your planned six (optional)'),append(el('div','analytics-plan-heading'),el('h4','','Selected Pokémon'),pickReset),selectionStrip);const shortcuts=el('div','analytics-prep-shortcuts');for(const [id,label] of [['coverage','Type coverage'],['utility','Utility finder'],['speed','Speed comparison'],['notebook','Game plan']])if(layout.some(x=>x.id===id&&x.visible))shortcuts.append(btn(label,()=>activateSection(id)));overview.panel.append(sides,shortcuts,plan,saveArea);set('overview',overview);
  // Isolated admin preview of the brief's sheet. No damage calculator or
  // legacy navigation inside the sheet. Existing save and scope paths retained.
  let previewPaint=()=>{},startSheet=()=>{};
  if(replacement){
   const preview=el('section','prep-sheet-preview'),sheet=el('section','prep-sheet'),notice=el('span','small muted');
   let evidence=null,loading=false,opened=false,projectionReadMs=null,projectionBytes=null,layoutMode='side',sortMode='speed',speedDisplay='bars',speedBenchmark=2,modScope='both',trick=false,possible=true,common=false,category='',movesLoading=false,movesLoaded=false,pendingMoves=null;
   const savedView=data.team?.preferences?.prepSheetView;const extraColumns=new Set(Array.isArray(savedView?.columns)?savedView.columns:[]);
   if(savedView){if(savedView.presentationVersion===2){speedDisplay=savedView.speedDisplay==='numbers'?'numbers':'bars';layoutMode=savedView.layout==='speed'?'speed':'side';}sortMode=['speed','draft','name'].includes(savedView.sort)?savedView.sort:'speed';possible=savedView.possible!==false;common=savedView.common===true;}
   else if(Array.isArray(data.team?.preferences?.prepPilotLayout)&&!data.team.preferences.prepPilotLayout.some(x=>x.id==='typechart'))extraColumns.delete('Weak to');
   let primaryView='overview',searchText='',teamFilter='both',scoutSelections=[null,null];
   let viewSave=Promise.resolve();function saveView(){const snapshot={presentationVersion:2,layout:layoutMode,sort:sortMode,speedDisplay,possible,common,columns:[...extraColumns]};viewSave=viewSave.catch(()=>{}).then(async()=>{if(!permitted())return;try{const result=await persist({prepSheetView:snapshot});if(result?.saved!==true)throw Error('Not saved');}catch{if(permitted())notice.textContent='View options not synced.';}});}
   const cache=new Map(),mods=[{},{}],commonMoves=new Set(['rest','protect','substitute','sleeptalk','endure','facade','round']);
   const permitted=()=>valid()&&run===token&&ui.canPrep?.();
   const project=mons=>W.worksheetEvidence(evidence,mons,SBL.laminaScouting,cache);
   const isOwn=m=>m.franchiseId===rosterId(left);
   const bench=m=>[W.championsSpeed(m.stats.spe,{points:0}),W.championsSpeed(m.stats.spe,{points:32}),W.championsSpeed(m.stats.spe,{points:32,nature:1.1})].map(n=>W.scenarioSpeed(n,{types:m.types,abilities:[]},mods[isOwn(m)?0:1],M));
   const fmt=n=>n==null?'?':String(n);
   const choice=(label,values,value,change)=>{const n=el('select');for(const [v,t] of values)n.append(new Option(t,v));n.value=value;n.setAttribute('aria-label',label);n.addEventListener('change',()=>{change(n.value);previewPaint();});return n;};
   const toggle=(label,on,action)=>{const b=btn(label,action,'prep-sheet-chip');b.setAttribute('aria-pressed',String(on));return b;};
   const utility=m=>W.utilityRows([m],{possible}).flatMap(g=>g.rows.filter(r=>common||!commonMoves.has(C.key(r.name))).map(r=>({...r,category:g.title}))).filter(r=>!category||r.category===category);
   function utilityTags(m){const wrap=el('div','prep-sheet-tags');const seen=new Set();for(const u of utility(m)){const id=C.key(u.name);if(seen.has(id))continue;seen.add(id);const t=el('span','prep-sheet-tag '+(u.observed?'seen':'possible'),u.name+(u.observed&&u.games!=null?' '+u.games:''));t.title=u.category;wrap.append(t);}if(!wrap.children.length)wrap.append(el('span','muted',m.moveEvidenceStatus==='available'&&m.scout?.available?'None':'?'));return wrap;}
   const openSheet=btn('Open matchup sheet',async()=>{
    if(!permitted()||loading)return;
    if(opened&&evidence)return;
    loading=true;openSheet.disabled=true;notice.textContent='Loading matchup sheet…';
    try{const scoped=x=>x?.league?.leagueId===leagueId&&x.season?.id===seasonId&&x.prepOwnership?.version===1;const readStarted=performance.now(),reuse=scoped(data.performance);const result=reuse?data.performance:await ui.request('/api/pilot/replay-facts/'+encodeURIComponent(leagueId)+'?scouting=1&prepIdentity=1');
     if(!permitted())return;if(!scoped(result))throw Error('Ownership scope not confirmed.');
     projectionReadMs=reuse?data.prepAudit?.scoutingReadMs??null:Math.round(performance.now()-readStarted);projectionBytes=new TextEncoder().encode(JSON.stringify(result)).length;
     evidence=result;cache.clear();opened=true;sheet.hidden=false;openSheet.setAttribute('aria-expanded','true');openSheet.textContent='Close matchup sheet preview';openSheet.hidden=true;notice.textContent='';
     workspace.panel.hidden=true;grid.hidden=true;title.panel.hidden=true;previewPaint();requestAnimationFrame(()=>{if(!permitted())return;const end=performance.now(),start=data.prepAudit?.startedAt;readyMeasurement={matchupToNextFrameMs:Math.round(end-loadStarted),initialLoadToNextFrameMs:Number.isFinite(start)?Math.round(end-start):null,completedApiRequestsDuringMatchup:apiCount(loadStarted,end),completedApiRequestsSinceInitialRead:Number.isFinite(start)?apiCount(start,end):null};});void loadMoves();
    }catch(e){if(permitted()){evidence=null;cache.clear();opened=true;sheet.hidden=false;openSheet.setAttribute('aria-expanded','true');openSheet.hidden=false;openSheet.textContent='Retry scouting';notice.textContent='Scouting temporarily unavailable. Rosters, typing and catalogue options remain available. Recorded moves, items, abilities and leads are unknown.';previewPaint();void loadMoves();}}
    finally{loading=false;if(permitted())openSheet.disabled=false;}
   },'primary-action');
   function closeSheet(){opened=false;sheet.hidden=true;workspace.panel.hidden=true;grid.hidden=true;title.panel.hidden=true;openSheet.setAttribute('aria-expanded','false');openSheet.textContent='Open matchup sheet';openSheet.hidden=false;}
   startSheet=()=>{workspace.panel.hidden=true;grid.hidden=true;title.panel.hidden=true;openSheet.click();};
   openSheet.setAttribute('aria-expanded','false');sheet.hidden=true;preview.append(openSheet,notice,sheet);shell.insertBefore(preview,workspace.panel);
   function loadMoves(){if(pendingMoves)return pendingMoves;if(!permitted())return Promise.resolve();movesLoading=true;pendingMoves=(async()=>{try{const all=[...ours,...theirs];for(let i=0;i<all.length;i+=4){await Promise.all(all.slice(i,i+4).map(m=>movesFor(m,profiles.version)));if(!permitted())return;}movesLoaded=true;}finally{movesLoading=false;pendingMoves=null;if(permitted()&&opened)previewPaint();}})();return pendingMoves;}
   function dialog(titleText,content){const d=el('dialog','prep-sheet-drawer lp-dossier');d.setAttribute('aria-label',titleText);const body=el('div','prep-sheet-drawer-body');d.append(append(el('header','prep-sheet-drawer-head'),el('strong','',titleText),btn('Close',()=>d.close())),body);body.append(content);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return d;}
   function openNotes(){if(!privateAllowed)return;const home=saveArea.parentNode,personalHome=personal.panel.parentNode;const box=el('div');box.append(saveArea,personal.panel);const saveText=btn('Save six to notes',()=>{if(!selected.length)return;const line='Planned six: '+selected.join(', ');if(worksheetNotes.value.length+line.length+1>worksheetNotes.maxLength)return;worksheetNotes.value+=(worksheetNotes.value?'\n':'')+line;rememberDraft();if(!saveSix.disabled)saveSix.click();});box.prepend(saveText);const d=dialog('Private notes',box);let timer;const saveNow=()=>{if(permitted()&&!saveSix.disabled&&state.worksheetDrafts[selectionKey])saveSix.click();};const schedule=()=>{clearTimeout(timer);timer=setTimeout(saveNow,650);};worksheetNotes.addEventListener('input',schedule);d.addEventListener('close',()=>{clearTimeout(timer);worksheetNotes.removeEventListener('input',schedule);saveNow();home?.append(saveArea);personalHome?.append(personal.panel);},{once:true});}
   function openProfile(m){let direction=isOwn(m)?'in':'out',detailTab='Usage';const body=el('div');const d=dialog(m.name,body);d.classList.remove('lp-dossier');d.classList.add('prep-scout-wide');body.classList.add('prep-scout-content');const paint=()=>{
     if(!d.open||!permitted())return;const raw=(isOwn(m)?ours:theirs).find(x=>x.formId===m.formId&&x.name===m.name)||m;const fresh=project([raw])[0],sc=fresh.scout;body.replaceChildren();
     body.append(append(el('div','prep-sheet-profile-id'),icon('taken',m.name),append(el('div'),el('h3','',m.name),typePills(m),el('small','muted',isOwn(m)?left.franchiseName:right.franchiseName))),el('p','small muted','Base / Min / Max / Max+: '+[m.stats.spe,...bench(m)].map(fmt).join(' / ')));
     const tabs=el('div','prep-detail-tabs');for(const label of ['Usage','Matchup','History'])tabs.append(toggle(label,detailTab===label,()=>{detailTab=label;paint();}));body.append(tabs);
     if(detailTab==='Usage'){
     const usage=el('section','prep-scout-usage');body.append(usage);usage.append(el('p','',sc.available?(sc.replays===0?'No included battles':sc.brought+' confirmed brought · '+sc.entered+' of '+sc.replays+' included battles entered · '+sc.previewCovered+' complete lineups'+(sc.partial?' · partial evidence':'')):'Current ownership evidence unknown'));
     const evidenceGrid=el('div','prep-scout-evidence-grid');usage.append(evidenceGrid);for(const [kind,label,covered] of [['moves','Moves seen','moveCovered'],['items','Items revealed','itemCovered'],['abilities','Abilities seen','abilityCovered']]){
      const section=el('section','prep-scout-evidence-panel');evidenceGrid.append(section);section.append(el('h4','',label));if(!sc[kind]?.length)section.append(el('p','small muted',sc.available?(sc.replays===0?'No included battles':sc.entered===0?'Never entered in included battles':sc[covered]===0?'Evidence unavailable':kind==='items'?'Not revealed in '+sc[covered]+' recorded battles':'Not seen in '+sc[covered]+' recorded battles'):'Unknown'));
      for(const item of sc[kind]||[]){const details=el('details','prep-sheet-evidence');details.append(el('summary','',item.name+' · '+item.games+' of '+sc.entered+' entered'+(sc[covered]<sc.entered?' (partial)':'')));for(const battle of item.battles||[])details.append(el('div','small muted','Week '+String(battle.week).replace(/^week\\s*/i,'')));if(kind==='moves'&&item.uses>0)details.append(el('small','muted',item.uses+' total uses'));section.append(details);}
     }
     }
     if(detailTab==='History'){
     if(fresh.episode?.history?.length){const hist=el('details');hist.append(el('summary','','Earlier or unresolved ownership'));for(const g of fresh.episode.history)hist.append(el('p','small muted','Week '+g.week+' · '+(g.record?.moves||[]).map(x=>x.name).join(', ')));body.append(hist);}
     else body.append(el('p','small muted','No earlier ownership records available.'));}
     if(detailTab==='Usage'){
     const abilities=(m.profile?.abilities||[]).filter(a=>!sc.abilities?.some(x=>C.key(x.name)===C.key(a)));if(abilities.length)body.append(el('p','small muted','Possible abilities: '+abilities.join(', ')));
     const recent=el('details');recent.append(el('summary','','Recorded battles'));for(const battle of fresh.episode?.battles||[]){const detail=el('details');detail.append(el('summary','','Week '+String(battle.week).replace(/^week\\s*/i,'')+' · '+(battle.entered?'Entered':'Brought, not entered')),el('p','small muted','Moves: '+(battle.moves?.map(v=>v.name).join(', ')||'Not revealed / unavailable')),el('p','small muted','Items: '+(battle.items?.join(', ')||'Not revealed / unavailable')),el('p','small muted','Abilities: '+(battle.abilities?.join(', ')||'Not revealed / unavailable')));recent.append(detail);}body.append(recent);return;}
     if(detailTab==='History')return;
     body.append(overviewCoverage(fresh,project(isOwn(m)?theirs:ours))); const u=el('details');u.append(el('summary','','Utility'),utilityTags(fresh));body.append(u);
     const typing=el('details');typing.append(el('summary','','Defensive typing'));for(const t of M.types){const n=M.defense(t,m.types);if(n!==1)typing.append(el('div','prep-sheet-detail-line',t+' · '+(n===null?'?':n+'×')));}body.append(typing);
     body.append(el('h4','','Coverage'),toggle(direction==='out'?'You → Them':'Them → You',true,()=>{direction=direction==='out'?'in':'out';paint();}));
     if(!movesLoaded){body.append(el('p','small muted','Loading catalogue…'));return;}
     const source=direction==='out'?(isOwn(m)?[fresh]:project(selectedOrAll())):(isOwn(m)?project(theirs):[fresh]),targets=direction==='out'?(isOwn(m)?project(theirs):[fresh]):(isOwn(m)?[fresh]:project(selectedOrAll()));
     const model=W.matchupCoverage(source,targets,SBL.matchupIntelligence,M);
     for(const match of model.targets){if(targets.length>1)body.append(el('strong','',match.target.name));if(!match.groups.length){const x=match.exclusions;if(x.missingCatalogue)body.append(el('p','small muted','Unknown: no catalogue data for this form'));if(x.requestFailed)body.append(el('p','small muted','Move request failed. Retry from the matchup sheet.'));if(x.pending&&!x.requestFailed&&!x.missingCatalogue)body.append(el('p','small muted','Move evidence unavailable'));if(x.unverifiedFormat)body.append(el('p','small muted','Not verified for this format'));if(x.notAssessed)body.append(el('p','small muted','Some moves not assessed'));if(match.status==='none_in_catalogued_moves')body.append(el('p','small muted',direction==='out'&&selected.length?'None in your six':'None in roster'));}
      for(const g of match.groups){body.append(el('strong','',g.pokemon));const possibleList=el('details');possibleList.append(el('summary','','Possible moves'));for(const x of g.moves){const line=el('div','prep-sheet-detail-line',x.name+' · '+x.multiplier+'× · '+x.category+' · '+(x.basePower??'?')+' BP'+(x.conditions.length?' · conditional':''));(x.evidence==='seen'?body:possibleList).append(line);}if(possibleList.children.length>1)body.append(possibleList);}
      if(match.unknown.length){const unknown=el('details');unknown.append(el('summary','','Some moves not assessed'));for(const reason of match.unknown)unknown.append(el('p','small muted',reason));body.append(unknown);}
     }
     
     body.append(el('p','small muted',"Damage calculation isn't supported for this format yet."));
     if(ui.openProfile)body.append(btn('Full stats',()=>{d.close();ui.openProfile({name:m.name},isOwn(m)?left.franchiseName:right.franchiseName);}));
    };paint();if(!movesLoaded)void loadMoves().then(()=>{if(movesLoaded)paint();});}
   function settingsDialog(titleText,paint){const panel=el('div','prep-sheet-settings');const d=dialog(titleText,panel);const redraw=()=>{if(!d.open)return;panel.replaceChildren();paint(panel,redraw);};redraw();return d;}
   function chooseMatchup(){settingsDialog('Choose matchup',(panel)=>{const own=choice('Your team',teams.map(t=>[rosterId(t),t.franchiseName]),your.value,v=>{your.value=v;fill(opp,v,opp.value);fillWeeks('');panel.closest('dialog')?.close();void load();});own.disabled=!!myId;const opponent=choice('Opponent',teams.filter(t=>rosterId(t)!==your.value).map(t=>[rosterId(t),t.franchiseName]),opp.value,v=>{opp.value=v;fillWeeks(state.weeks[seasonId+'|'+v]);panel.closest('dialog')?.close();void load();});panel.append(append(el('label','prep-sheet-setting-row'),el('span','','Viewing as'),own),append(el('label','prep-sheet-setting-row'),el('span','','Opponent'),opponent));const fixture=choice('Fixture',[...weekSelect.options].map(o=>[o.value,o.text]),weekSelect.value,v=>{weekSelect.value=v;panel.closest('dialog')?.close();void load();});panel.append(append(el('label','prep-sheet-setting-row'),el('span','','Fixture'),fixture));});}
   function openPicks(){settingsDialog('Choose your six',(panel,redraw)=>{
     const count=el('p','small muted',selected.length+'/6 selected. None selected compares your full roster.');panel.append(count);
     const list=el('div','prep-sheet-picks');for(const m of ours){const on=selected.includes(m.name);const b=toggle('',on,()=>{if(on)selected=selected.filter(n=>n!==m.name);else if(selected.length<6)selected.push(m.name);else{count.textContent='Maximum six Pokémon.';return;}updateSelection();redraw();});b.setAttribute('aria-label',(on?'Remove ':'Select ')+m.name+' for plan');b.append(icon('taken',m.name),el('span','',m.name),el('span','prep-sheet-checkmark',on?'✓':''));list.append(b);}panel.append(list,btn('Clear selection',()=>{selected=[];updateSelection();redraw();},'prep-sheet-action'));
   });}
   function openSpeed(){settingsDialog('Speed modifiers',(panel,redraw)=>{
     panel.append(append(el('label','prep-sheet-setting-row'),el('span','','Display'),choice('Speed display',[['numbers','Numbers'],['bars','Bars']],speedDisplay,v=>{speedDisplay=v;saveView();redraw();})));
     const scope=choice('Modifier scope',[['you','You'],['them','Them'],['both','Both']],modScope,v=>{modScope=v;redraw();});panel.append(append(el('label','prep-sheet-setting-row'),el('span','','Apply to'),scope));
     const sides=()=>modScope==='both'?[0,1]:modScope==='you'?[0]:[1];
     for(const [k,label] of [['scarf','Choice Scarf'],['tailwind','Tailwind'],['paralysis','Paralysis']]){const on=sides().every(i=>!!mods[i][k]);panel.append(toggle(label,on,()=>{for(const i of sides())mods[i][k]=!on;previewPaint();redraw();}));}
     for(const n of [-1,1]){const on=sides().every(i=>mods[i].stage===n);panel.append(toggle(n>0?'+1 Speed stage':'−1 Speed stage',on,()=>{for(const i of sides())mods[i].stage=on?0:n;previewPaint();redraw();}));}
     panel.append(toggle('Trick Room',trick,()=>{trick=!trick;previewPaint();redraw();}));if(trick)panel.append(el('p','small muted','Slower moves first at equal priority.'));
     panel.append(el('small','muted','Champions Lv 50 scenario; abilities not applied. League format unverified.'));
   });}
   function openUtility(){settingsDialog('Utility filter',(panel,redraw)=>{
     panel.append(choice('Utility category',[['','All utility'],...W.utilityRows([]).map(g=>[g.title,g.title])],category,v=>{category=v;redraw();}),toggle('Show possible',possible,()=>{possible=!possible;saveView();previewPaint();redraw();}),toggle('Show common',common,()=>{common=!common;saveView();previewPaint();redraw();}),el('small','muted','Filled = seen. Outline = possible, legality unverified. ? = unknown.'));
   });}
   function openDiagnostics(){if(!ui.canAudit?.())return;settingsDialog('Local prep diagnostics',(panel,redraw)=>{
     const rows=[['Scouting response, decoded bytes',projectionBytes],['Scouting read, ms',projectionReadMs],['Matchup to first useful frame, ms',readyMeasurement?.matchupToNextFrameMs],['Initial read to useful frame, ms',readyMeasurement?.initialLoadToNextFrameMs],['Completed API requests since initial read',readyMeasurement?.completedApiRequestsSinceInitialRead],['Last selection to next frame, ms',selectionMeasurement?.elapsedToNextFrameMs],['Completed API requests during selection',selectionMeasurement?.completedApiRequests]];
     for(const [name,value] of rows)panel.append(el('p','small muted',name+': '+(value??'Not measured')));
     panel.append(el('p','small muted','Local browser observations only. Decoded bytes are not network transfer bytes. Concurrent requests may affect counts.'));
     const report=el('pre','small muted'),monList=project([...ours,...theirs]);report.style.whiteSpace='pre-wrap';report.style.overflowWrap='anywhere';const selector=choice('Audit Pokémon',monList.map((m,i)=>[String(i),(isOwn(m)?left.franchiseName:right.franchiseName)+' / '+m.name]),'0',()=>{});const paintReport=()=>{const mon=monList[Number(selector.value)];if(!mon)return;const raw=project([([...ours,...theirs])[Number(selector.value)]])[0];const audit=W.coverageAudit(raw,SBL.matchupIntelligence,M,{catalogueVersion:profiles.version});report.textContent=JSON.stringify({form:raw.name,exactForm:raw.formId,source:audit.source,candidates:audit.candidateCount,observed:audit.observedCount,legacyExcluded:audit.excludedCounts,observedMissing:audit.observedMissingFromCatalogue,replacement:W.matchupCoverage([raw],[],SBL.matchupIntelligence,M).sources.map(s=>({included:s.moves.length,special:s.special.length,unknown:s.unknown}))},null,2);};selector.addEventListener('change',paintReport);panel.append(selector,report,btn('Refresh measurements',redraw));paintReport();
   });}
   function openView(){settingsDialog('View options',(panel,redraw)=>{
     panel.append(append(el('label','prep-sheet-setting-row'),el('span','','Sort'),choice('Sort',[['speed','Speed'],['draft','Roster order'],['name','Name']],sortMode,v=>{sortMode=v;saveView();redraw();})));
     if(matchMedia('(min-width:1001px)').matches)panel.append(append(el('label','prep-sheet-setting-row'),el('span','','Layout'),choice('Layout',[['speed','Speed order'],['side','Side by side']],layoutMode,v=>{layoutMode=v;saveView();redraw();})));
     if(matchMedia('(min-width:601px)').matches){panel.append(el('h4','','Columns'));for(const [k] of extras){const box=el('input');box.type='checkbox';box.checked=extraColumns.has(k);box.addEventListener('change',()=>{if(box.checked)extraColumns.add(k);else extraColumns.delete(k);saveView();previewPaint();});panel.append(append(el('label','prep-sheet-setting-row'),el('span','',k),box));}}
     panel.append(el('small','muted','Filled = seen · Outline = possible · ? = unknown'));
   });}
   const columns=[['Pokémon',''],['Types',''],['Base Spe','prep-sheet-wide'],['Min','prep-sheet-wide'],['Max',''],['Max+','']];
   const benchmarkNames=['Min','Max','Max+'];
   function speedLeaderboard(mons,title='Both teams'){
    const ranked=mons.map(mon=>({mon,value:bench(mon)[speedBenchmark]})).sort((a,b)=>(b.value??-1)-(a.value??-1)||a.mon.name.localeCompare(b.mon.name));
    const scale=Math.max(1,...[...ours,...theirs].map(m=>bench(m)[speedBenchmark]).filter(n=>Number.isFinite(n)&&n>0));
    const chart=el('section','prep-speed-leaderboard');chart.setAttribute('aria-label','Speed comparison');
    const controls=el('div','prep-speed-leaderboard-head');
    controls.append(el('strong','',title),append(el('label','prep-speed-benchmark'),el('span','muted','Benchmark'),choice('Speed benchmark',benchmarkNames.map((n,i)=>[String(i),n]),String(speedBenchmark),v=>{speedBenchmark=Number(v);})));
    chart.append(controls,el('small','muted',benchmarkNames[speedBenchmark]+' Speed · Shared scale 0 to '+scale));
    const axis=el('div','prep-speed-axis');axis.append(el('span','','0'),el('span','',String(Math.round(scale/2))),el('span','',String(scale)));chart.append(axis);
    for(const {mon,value} of ranked){
     const own=isOwn(mon),row=el('div','prep-speed-ranking-row '+(own?'prep-sheet-own':'prep-sheet-them'));row.dataset.side=own?'you':'them';
     const name=btn('',()=>openProfile(mon),'prep-sheet-name');name.setAttribute('aria-label','Open profile '+mon.name+' '+(own?'You':'Them'));name.append(icon('taken',mon.name),el('strong','',mon.name),el('span','prep-sheet-side-code',own?'Y':'T'));
     const track=el('div','prep-speed-track'),label=el('span','prep-speed-value',fmt(value));
     if(Number.isFinite(value)){const fill=el('div','prep-speed-fill');fill.style.width=Math.max(0,Math.min(100,value/scale*100))+'%';track.append(fill);}else track.classList.add('unknown');
     track.setAttribute('aria-label',benchmarkNames[speedBenchmark]+' Speed: '+(value==null?'Unknown':value));row.append(name,track,label);chart.append(row);
    }
    if(!ranked.length)chart.append(el('p','small muted','No Pokémon match this filter.'));
    return chart;
   }
   const extras=[['Abilities',m=>{const wrap=el('div','prep-sheet-tags');const seen=new Set((m.scout.abilities||[]).map(x=>C.key(x.name)));for(const a of m.scout.abilities||[])wrap.append(el('span','prep-sheet-tag seen',a.name+' '+a.games));for(const a of m.profile?.abilities||[])if(!seen.has(C.key(a)))wrap.append(el('span','prep-sheet-tag possible',a));if(!wrap.children.length)wrap.append(el('span','muted','?'));return wrap;}],['BST',m=>{const stats=['hp','atk','def','spa','spd','spe'].map(k=>m.stats[k]);return stats.every(Number.isFinite)?stats.reduce((a,b)=>a+b,0):'?';}],...['hp','atk','def','spa','spd'].map(k=>[k.toUpperCase(),m=>fmt(m.stats[k])]),['Weak to',m=>!m.types.length?'?':M.types.filter(t=>M.defense(t,m.types)>1).map(t=>t+(M.defense(t,m.types)===4?' 4×':'')).join(', ')||'None'],['Brought / entered',m=>m.scout.available?m.scout.brought+' / '+m.scout.entered:'?']];
   function table(mons){const t=el('table','prep-sheet-table'),h=el('thead'),r=el('tr');for(const [label,cl] of [...columns,...extras.filter(([k])=>extraColumns.has(k)).map(([k])=>[k,'prep-sheet-wide'])]){const th=el('th',cl,label);th.scope='col';r.append(th);}h.append(r);t.append(h);
    const rows=el('tbody');const order=[...mons];if(sortMode==='speed')order.sort((a,b)=>(bench(b)[2]??-1)-(bench(a)[2]??-1)||a.name.localeCompare(b.name));if(sortMode==='name')order.sort((a,b)=>a.name.localeCompare(b.name));
    for(const m of order){const own=isOwn(m),tr=el('tr',own?'prep-sheet-own':'prep-sheet-them');tr.dataset.side=own?'you':'them';const cell=el('td'),name=btn('',()=>openProfile(m),'prep-sheet-name');name.setAttribute('aria-label','Open profile '+m.name+' '+(own?'You':'Them'));name.append(icon('taken',m.name),el('strong','',m.name),el('span','prep-sheet-side-code',own?'Y':'T'));cell.append(name);tr.append(cell,append(el('td','prep-sheet-type-cell'),typePills(m)));const [min,max,plus]=bench(m);for(const [n,cl] of [[m.stats.spe,'prep-sheet-wide'],[min,'prep-sheet-wide'],[max,''],[plus,'']])tr.append(el('td',cl+' prep-sheet-number',fmt(n)));for(const [k,value] of extras)if(extraColumns.has(k)){const cell=el('td','prep-sheet-wide'),v=value(m);if(v instanceof Node)cell.append(v);else cell.textContent=String(v);tr.append(cell);}rows.append(tr);}
    t.append(rows);return t;
   }
   function overviewCoverage(mon,targets){
    const panel=el('section','prep-overview-coverage'),content=el('div');let category='all',seen=false,type=null;
    const paint=()=>{content.replaceChildren();if(!SBL.matchupIntelligence){content.append(el('p','small muted','Coverage unavailable'));return;}const c=W.offensiveCoverage(mon,targets,SBL.matchupIntelligence,M,{category,seenOnly:seen});const grid=el('div','analytics-coverage-types');for(const t of c.types){const b=toggle(t.type+' · '+t.moves.length,type===t.type,()=>{type=type===t.type?null:t.type;paint();});b.disabled=!t.moves.length;grid.append(b);}content.append(grid);if(type){const t=c.types.find(x=>x.type===type);for(const m of t?.moves||[])content.append(append(el('div','prep-overview-evidence-row'),el('strong','',m.name),el('small','muted',m.category+' · '+m.power+' BP · '+m.evidence)));}for(const {mon:target,attacks} of c.pairs){const best=attacks.filter(a=>!type||a.type===type).sort((a,b)=>(b.estimatedPercent??-1)-(a.estimatedPercent??-1)).find(a=>a.estimatedPercent!==null);content.append(append(el('div','prep-overview-evidence-row'),el('strong','',target.name),el('small','muted',best?best.name+' · ~'+best.estimatedPercent+'%':'Unassessed')));}};
    const select=el('select');for(const [v,t] of [['all','All attacks'],['physical','Physical'],['special','Special']])select.append(new Option(t,v));select.setAttribute('aria-label','Coverage move category');select.addEventListener('change',()=>{category=select.value;type=null;paint();});const mode=el('select');mode.append(new Option('Observed + candidates','all'),new Option('Observed only','seen'));mode.setAttribute('aria-label','Coverage evidence');mode.addEventListener('change',()=>{seen=mode.value==='seen';type=null;paint();});panel.append(el('h4','','Type coverage'),append(el('div','prep-visible-filters'),select,mode),el('p','small muted','Neutral baseline estimates; catalogue candidates are not verified league legality.'),content);paint();return panel;
   }
   function scoutingOverview(own,opponents){
    const wrap=el('div','prep-overview'),rosters=el('div','prep-overview-rosters'+(layoutMode==='side'?'':' combined')),reports=el('div','prep-overview-reports'+(layoutMode==='side'?'':' combined'));
    for(const [i,mons] of [own,opponents].entries()){
     const name=i?right.franchiseName:left.franchiseName,group=el('section','prep-overview-team'),tiles=el('div','prep-overview-tiles');
     group.append(el('h3','',name),tiles);
     for(const m of mons){const b=toggle('',scoutSelections[i]===m.name,()=>{scoutSelections[i]=scoutSelections[i]===m.name?null:m.name;previewPaint();});b.classList.add('prep-overview-tile');b.setAttribute('aria-label','Compare '+name+' '+m.name);b.append(icon('taken',m.name),el('strong','',m.name),el('small','muted',m.scout.available?m.scout.brought+' brought':'Unknown'));tiles.append(b);}

     const report=el('section','prep-overview-report'),m=mons.find(x=>x.name===scoutSelections[i]),leads=SBL.laminaScouting.recordedLeads(evidence,i?rosterId(right):rosterId(left));
     rosters.append(group);
     if(m){
      const sc=m.scout;report.append(append(el('div','prep-sheet-profile-id'),icon('taken',m.name),append(el('div'),el('h3','',m.name),typePills(m))));
      const lead=leads.rows.find(x=>C.key(x.species)===C.key(m.name));const metrics=el('div','prep-scout-metrics');for(const [label,value] of [['Brought',sc.available?sc.brought+'/'+sc.replays:'?'],['Entered',sc.available?sc.entered+'/'+sc.replays:'?'],['Led (team history)',leads.available&&leads.known?(lead?.count||0)+'/'+leads.known:'?']])metrics.append(append(el('div'),el('strong','',value),el('small','muted',label)));report.append(metrics);
      const observed=[['completedPivots','Pivots'],['hazardsSet','Hazard placements'],['allyHealing','Ally healing']].flatMap(([k,label])=>{const x=sc.utility?.[k];return x?.seen>0?[label+' '+x.seen+' battle'+(x.seen===1?'':'s')]:[];});
      if(observed.length)report.append(el('p','small prep-utility-seen','Seen: '+observed.join(' · ')));
      for(const [kind,label] of [['moves','Moves revealed'],['items','Items revealed'],['abilities','Abilities observed']]){
       const block=el('section','prep-overview-evidence');block.append(el('h4','',label));const rows=[...(sc[kind]||[])].sort((a,b)=>b.games-a.games||a.name.localeCompare(b.name));
       for(const v of rows){const display=kind==='abilities'?(m.profile?.abilities||[]).find(a=>C.key(a)===C.key(v.name))||v.name:v.name;block.append(append(el('div','prep-overview-evidence-row'),el('strong','',display),el('small','muted',v.games+'/'+Math.max(v.games,sc.entered)+' battles')));}
       if(!rows.length)block.append(el('p','small muted','Not revealed or unavailable.'));report.append(block);
      }
      report.append(btn('Full scouting details',()=>openProfile(m),'prep-sheet-action'));
     }else{
      report.append(el('p','small muted','Select a Pokémon to compare its scouting report.'),el('h4','','Recorded leads'));
      for(const l of leads.rows)report.append(append(el('div','prep-overview-evidence-row'),el('strong','',l.species),el('span','',String(l.count))));
      if(!leads.rows.length)report.append(el('p','small muted','No confirmed lead evidence.'));
      report.append(el('h4','','Most brought'));for(const x of [...mons].filter(x=>x.scout.available).sort((a,b)=>b.scout.brought-a.scout.brought))report.append(append(el('div','prep-overview-evidence-row'),el('span','',x.name),el('span','',String(x.scout.brought))));
     }
     const habits=SBL.laminaScouting.teamHabits(evidence,i?rosterId(right):rosterId(left));
     const habitsRows=[['completedPivots','Completed pivots'],['hazardsSet','Hazards set'],['allyHealing','Ally healing']].filter(([k])=>habits.metrics[k]?.seen>0);
     if(habitsRows.length){const section=el('details','prep-overview-evidence');section.append(el('summary','','Team habits'),el('p','small muted',habits.battles+' recorded battles; only positive observed evidence shown.'));for(const [k,label] of habitsRows){const x=habits.metrics[k];section.append(append(el('div','prep-overview-evidence-row'),el('strong','',label),el('small','muted',x.seen+' seen · '+x.covered+' fully measured')));}report.append(section);}
     reports.append(report);
    }
    wrap.append(rosters,el('h3','prep-comparison-heading','Scouting comparison'),reports);return wrap;
   }
   function utilityView(own,opponents){
    const wrap=el('div','prep-utility-matrix'),cats=W.utilityRows([]).map(g=>g.title).filter(t=>!category||t===category);
    const t=el('table','prep-utility-table'),head=el('thead'),rows=el('tbody');head.append(append(el('tr'),el('th','','Pokémon'),...cats.map(c=>el('th','',c))));t.append(head,rows);
    for(const [name,mons] of [[left.franchiseName,own],[right.franchiseName,opponents]]){
     const heading=el('th','',name);heading.colSpan=cats.length+1;rows.append(append(el('tr','prep-utility-team'),heading));
     for(const m of mons){const row=el('tr');row.append(append(el('td'),append(el('div','prep-sheet-profile-id'),icon('taken',m.name),el('strong','',m.name))));
      const entries=utility(m);
      for(const c of cats){const cell=el('td'),moves=entries.filter(u=>u.category===c),observed=moves.filter(u=>u.observed).length;
       if(moves.length){const label=observed?observed+' seen'+(moves.length>observed?' / '+(moves.length-observed)+' possible':''):moves.length+' possible';cell.append(btn(label,()=>settingsDialog(m.name+' · '+c,panel=>{for(const u of moves)panel.append(el('p','',u.name+' · '+(u.observed?'Observed':'Catalogue candidate')));}), 'prep-sheet-chip '+(observed?'seen':'possible')));}
       else cell.append(el('span','muted',m.moveEvidenceStatus==='available'&&m.scout?.available?(possible?'None listed':'Not seen'):'Unknown'));row.append(cell);
      }rows.append(row);
     }
    }wrap.append(t);return wrap;
   }
   previewPaint=()=>{
    if(!opened||!permitted())return;const own=project(selectedOrAll()),opponents=project(theirs);sheet.replaceChildren();
    const header=el('header','prep-sheet-header');header.append(append(el('div'),el('h2','',(week?'Week '+String(week).replace(/^week\s*/i,'')+' · ':'')+left.franchiseName+' vs '+right.franchiseName),el('small','muted','Champions Lv 50 · provisional')),el('div','prep-sheet-header-actions'));sheet.append(header);
    const lineups=el('details','prep-sheet-lineups');lineups.append(el('summary','','Recent opponent lineups and leads'));
    const leadStats=SBL.laminaScouting.recordedLeads(evidence,rosterId(right)),leadPanel=el('section','prep-sheet-leads');
    leadPanel.append(el('h3','','Recorded leads'),el('p','small muted',!leadStats.available?'Lead evidence unavailable':!leadStats.battles?'No included battles':leadStats.known+' of '+leadStats.battles+' included battles have recorded leads'+(leadStats.partial?' · partial replay coverage':'')));
    for(const lead of leadStats.rows){const item=el('details','prep-sheet-evidence');item.append(el('summary','',lead.species+' · '+lead.count+' '+(lead.count===1?'battle':'battles')));for(const g of lead.battles)item.append(el('p','small muted','Week '+String(g.week).replace(/^week\\s*/i,'')));leadPanel.append(item);}
    if(leadStats.battles&&!leadStats.known)leadPanel.append(el('p','small muted','Opening Pokémon unknown in the included evidence.'));
    lineups.append(leadPanel,el('h3','','Last five lineups'));
    const games=(evidence?.scoutingGames||[]).filter(g=>g.franchiseIds?.includes(rosterId(right))).slice().sort((a,b)=>String(b.week).localeCompare(String(a.week),undefined,{numeric:true})).slice(0,5);
    for(const g of games){const row=el('div','prep-sheet-lineup');row.append(el('small','',g.week+' · '+(g.teams||[]).join(' vs ')+' · '+(g.winner===right.franchiseName?'Win':g.winner?'Loss':'Unknown result')));const lineup=g.lineups?.find(l=>l.franchiseId===rosterId(right));const sprites=el('div','prep-sheet-lineup-sprites');for(const m of lineup?.records||[]){if(!m.brought&&!m.entered)continue;const tile=el('span',m.entered?'':'benched');tile.title=m.species+(m.entered?' · entered':' · brought');tile.append(icon('taken',m.species));sprites.append(tile);}row.append(sprites,el('small','muted',Array.isArray(lineup?.leads)&&lineup.leads.length?'Lead: '+lineup.leads.map(l=>l.species).join(', '):'Lead unknown'));if(!lineup?.previewComplete)row.append(el('small','muted','Partial lineup'));lineups.append(row);}if(!games.length)lineups.append(el('p','small muted',Array.isArray(evidence?.scoutingGames)?'No recorded lineups':'Lineup evidence unavailable'));lineups.open=true;header.querySelector('.prep-sheet-header-actions').append(btn('More',()=>settingsDialog('Matchup options',(panel)=>{const next=fn=>{panel.closest('dialog')?.close();fn();};panel.append(btn('Change matchup',()=>next(chooseMatchup),'prep-sheet-action'),btn('Recent lineups and leads',()=>next(()=>dialog('Recent opponent lineups and leads',lineups)),'prep-sheet-action'),...(privateAllowed?[btn('Private notes',()=>next(openNotes),'prep-sheet-action')]:[]),btn('View options',()=>next(openView),'prep-sheet-action'),...(measure?[btn('Local diagnostics',()=>next(openDiagnostics),'prep-sheet-action')]:[]));}),'prep-sheet-action'));
    // Only one compact toolbar on the sheet. Settings and the six picker
    // are contextual dialogs, not persistent rows of buttons.
    const actions=el('div','prep-sheet-actions'),nav=el('div','prep-primary-tabs');actions.append(nav);
    const activeMods=mods.some(m=>m.scarf||m.tailwind||m.paralysis||m.stage)||trick;
    if(privateAllowed)actions.append(btn(selected.length?'Team '+selected.length+'/6':'Pick six',openPicks,'prep-sheet-action'));
    for(const [id,label] of [['overview','Overview'],['speed','Speed'],['utility','Utility']])nav.append(toggle(label,primaryView===id,()=>{primaryView=id;previewPaint();}));
    actions.append(toggle('Side by side',layoutMode==='side',()=>{layoutMode='side';saveView();previewPaint();}),toggle('Combined',layoutMode!=='side',()=>{layoutMode='speed';saveView();previewPaint();}));
    if(primaryView==='speed')actions.append(btn(activeMods?'Speed modifiers •':'Speed modifiers',openSpeed,'prep-sheet-action'),choice('Speed display',[['numbers','Numbers'],['bars','Bars']],speedDisplay,v=>{speedDisplay=v;saveView();}));
    if(privateAllowed)actions.append(btn('Notes',openNotes,'prep-sheet-action'));
    sheet.append(actions);
    const filters=el('div','prep-visible-filters'),search=el('input');search.type='search';search.placeholder='Search Pokémon';search.value=searchText;search.setAttribute('aria-label','Search Pokémon');search.addEventListener('input',()=>{searchText=search.value;const pos=search.selectionStart;previewPaint();const next=sheet.querySelector('input[type=search]');next?.focus();try{next?.setSelectionRange(pos,pos);}catch{}});const searchBox=el('div','prep-search-box');searchBox.append(el('span','prep-search-icon','⌕'),search);if(searchText)searchBox.append(btn('×',()=>{searchText='';previewPaint();},'prep-search-clear'));filters.append(searchBox,choice('Team filter',[['both','Both teams'],['you','Your team'],['them','Opponent']],teamFilter,v=>{teamFilter=v;}),...(primaryView==='speed'?[choice('Sort',[['speed','Speed'],['draft','Roster order'],['name','Name']],sortMode,v=>{sortMode=v;saveView();})]:[]),btn('Reset filters',()=>{searchText='';teamFilter='both';category='';possible=true;common=false;saveView();previewPaint();},'prep-sheet-action'));sheet.append(filters);
    const visible=(mons,side)=>teamFilter!=='both'&&teamFilter!==side?[]:mons.filter(m=>m.name.toLowerCase().includes(searchText.trim().toLowerCase()));
    const shownOwn=visible(own,'you'),shownOpp=visible(opponents,'them');
    if(primaryView==='overview'){sheet.append(scoutingOverview(visible(project(ours),'you'),shownOpp));return;}
    if(primaryView==='utility'){const chips=el('div','prep-visible-filters');chips.classList.add('prep-utility-controls');const categories=el('div','prep-utility-categories');for(const c of ['',...W.utilityRows([]).map(g=>g.title)])categories.append(toggle(c||'All categories',category===c,()=>{category=c;previewPaint();}));chips.append(categories);chips.append(toggle('Show possible',possible,()=>{possible=!possible;saveView();previewPaint();}),toggle('Show common',common,()=>{common=!common;saveView();previewPaint();}));sheet.append(chips,el('small','muted','Seen = recorded in battle. Possible = catalogue candidate, legality unverified. Unknown = incomplete evidence.'),utilityView(shownOwn,shownOpp));if(!movesLoaded||movesLoading)sheet.append(el('small','muted','Loading utility…'));if([...ours,...theirs].some(m=>m.moveEvidenceStatus==='request_failed'))sheet.append(btn('Retry failed moves',()=>void loadMoves()));return;}
    if(activeMods){const active=el('div','prep-sheet-active');for(const [i,m] of mods.entries()){const labels=[m.scarf?'Scarf':'',m.tailwind?'Tailwind':'',m.paralysis?'Paralysis':'',m.stage?String(m.stage>0?'+1':'−1'):''].filter(Boolean);if(labels.length)active.append(el('span','',(i?'Them':'You')+': '+labels.join(', ')));}if(trick)active.append(el('span','','Trick Room'));active.append(btn('Reset',()=>{mods[0]={};mods[1]={};trick=false;category='';previewPaint();},'prep-sheet-text-action'));sheet.append(active);}
    const legend=el('div','prep-sheet-legend');legend.append(append(el('span',''),el('i','prep-sheet-side-dot own'),document.createTextNode('You')),append(el('span',''),el('i','prep-sheet-side-dot them'),document.createTextNode('Them')),el('span','muted','Tap a Pokémon for details'));sheet.append(legend);
    const filter=mons=>mons.filter(m=>(isOwn(m)?shownOwn:shownOpp).includes(m));if(speedDisplay==='bars'){if(layoutMode==='side'){const charts=el('div','prep-overview-reports');charts.append(speedLeaderboard(shownOwn,left.franchiseName),speedLeaderboard(shownOpp,right.franchiseName));sheet.append(charts);}else sheet.append(speedLeaderboard(filter([...own,...opponents])));}else{const tables=el('div','prep-sheet-tables');if(extraColumns.size)tables.classList.add('expanded-columns');const merged=table(filter([...own,...opponents]));merged.classList.add('prep-sheet-merged');tables.append(merged);if(layoutMode==='side'){tables.classList.add('side');const sides=el('div','prep-sheet-sides');sides.append(append(el('section'),el('h3','',left.franchiseName),table(filter(own))),append(el('section'),el('h3','',right.franchiseName),table(filter(opponents))));tables.append(sides);}sheet.append(tables);}
    if(!movesLoaded||movesLoading)sheet.append(el('small','muted','Loading utility…'));if([...ours,...theirs].some(m=>m.moveEvidenceStatus==='request_failed'))sheet.append(btn('Retry failed moves',()=>void loadMoves()));
    const typeDetails=el('details','prep-sheet-type-summary');typeDetails.append(el('summary','','Team typing summary'));for(const [name,mons] of [[left.franchiseName,own],[right.franchiseName,opponents]]){const summary=el('div','prep-sheet-summary'),counts=W.typeSummary(mons,M),unknown=counts[0]?.unknown??0,known=counts.filter(x=>x.weak).map(x=>x.type+': '+x.weak+' weak, '+x.resists+' resist, '+x.immune+' immune').join(' · ');summary.append(el('strong','',name),el('span','',known||(unknown?'Weaknesses unknown':'No recorded weaknesses')));if(unknown)summary.append(el('small','muted',unknown+' Pokémon with unknown typing'));typeDetails.append(summary);}sheet.append(typeDetails);
   };
   startSheet();return;
  }
  function matrix(headers,rows){const wrap=el('div','lp-matrix-scroll'),table=el('table','lp-matrix'),head=el('thead'),hr=el('tr');hr.append(el('th','',''));for(const h of headers){const th=el('th');if(typeof h==='string')th.textContent=h;else th.append(icon('taken',h.name),el('span','',h.name));hr.append(th);}head.append(hr);table.append(head);const body=el('tbody');for(const [label,values] of rows){const tr=el('tr'),th=el('th');if(typeof label==='string')th.textContent=label;else th.append(icon('taken',label.name),el('span','',label.name));tr.append(th);for(const val of values){const td=el('td','lp-cell '+(val.tone||''),val.text);if(val.title)td.title=val.title;tr.append(td);}body.append(tr);}table.append(body);wrap.append(table);return wrap;}
  const cell=n=>({text:ratio(n),tone:n===null?'unknown':n===0?'immune':n>1?'weak':n<1?'resist':''});
  const chart=card('Type matchups','Type-only comparisons. Abilities, items, Tera and other battle effects are not assumed.');
  const chartBody=el('div'),chartDetail=el('details','lp-disclosure'),chartMatrix=el('div'),chartSide=el('select');
  chartSide.append(new Option('Your selection / roster','ours'),new Option('Opponent roster','theirs'));chartSide.addEventListener('change',matrixPaint);
  chartDetail.append(el('summary','','Full type chart'),chartSide,chartMatrix);
  const pairTarget=el('select');for(const m of theirs)pairTarget.append(new Option(m.name,m.name));pairTarget.setAttribute('aria-label','Opponent Pokémon to compare');
  const pairBody=el('div');pairTarget.addEventListener('change',pairPaint);
  chart.panel.append(chartBody,chartDetail,el('h4','','Compare against one opponent'),pairTarget,pairBody);set('typechart',chart);
  function pairPaint(){
   const target=theirs.find(m=>m.name===pairTarget.value);pairBody.replaceChildren();if(!target)return;
   pairBody.append(matrix(['Incoming STAB','Outgoing STAB'],selectedOrAll().map(m=>[m,[cell(M.bestStabMultiplier(target.types,m.types)),cell(M.bestStabMultiplier(m.types,target.types))]])));
  }
  function matrixPaint(){
   const first=selectedOrAll(),second=theirs;
   const aa=W.typeSummary(first,M),bb=W.typeSummary(second,M);
   const label=x=>x.weak+' weak · '+x.resists+' resist · '+x.immune+' immune'+(x.unknown?' · '+x.unknown+' unknown':'');
   chartBody.replaceChildren(matrix(['Your '+(selected.length?'selection':'roster'),'Opponent roster'],aa.map((r,i)=>[r.type,[{text:label(r)},{text:label(bb[i])}]])));
   const a=chartSide.value==='ours'?first:second;chartMatrix.replaceChildren(matrix(a,M.types.map(t=>[t,a.map(m=>cell(M.defense(t,m.types)))])));pairPaint();
  }
  const scouting=card('Scouting','Inspect the moves used, items revealed and abilities observed for each Pokémon in recorded battles.');
  const scoutSide=el('select'),scoutMon=el('select'),scoutBody=el('div','analytics-scouting-body');
  scoutSide.append(new Option('Opponent','1'),new Option('Your team','0'));
  const scoutingRoster=()=>scoutSide.value==='1'?theirs:ours;
  function fillScoutMons(){scoutMon.replaceChildren();for(const m of scoutingRoster())scoutMon.append(new Option(m.name,m.name));}
  function scoutingPaint(){
    scoutBody.replaceChildren();const m=scoutingRoster().find(x=>x.name===scoutMon.value);if(!m)return;
    const identity=el('div','analytics-coverage-identity');identity.append(icon('taken',m.name),el('strong','',m.name),typePills(m));scoutBody.append(identity);
    SBL.laminaScouting.render(scoutBody,m.scout,{el,append});
    const sets=SBL.laminaScouting.battleSets(perf,m.franchiseId,m.formId);
    scoutBody.append(el('h3','','Recorded battle sets'),el('p','small muted','Only revealed information is shown. Items and abilities may change during a battle. Unused moves and unrevealed starting items are unknown.'));
    if(!sets.length){scoutBody.append(el('p','small muted','No attributed battle-set evidence available.'));return;}
    const list=el('div','analytics-scouting-sets');
    for(const g of sets){
      const tile=el('article','analytics-scouting-set'),head=el('div','analytics-scouting-set-head');
      head.append(el('strong','',/^week\\b/i.test(String(g.week))?String(g.week):'Week '+g.week),el('small','muted',g.entered?'Entered':g.brought?'Brought, no recorded entry':'Entry unknown'));
      if(perf?.source!=='synthetic-preview'&&/^[a-z0-9-]+$/i.test(g.id))head.append(link('Watch replay','https://replay.pokemonshowdown.com/'+g.id));
      tile.append(head);
      for(const [label,values] of [['Moves used',g.moves],['Items revealed',g.items],['Abilities observed',g.abilities]]){
        const row=el('div','analytics-scouting-set-row'),valuesNode=el('div','analytics-utility-chips');row.append(el('strong','',label),valuesNode);
        if(!g.entered||!Array.isArray(values)||!values.length)valuesNode.append(el('small','muted',!g.entered?'Not revealed':values===null?'Evidence unavailable':'None revealed'));
        else for(const v of values){const chip=el('span','analytics-utility-chip',typeof v==='string'?v:v.name+(v.uses>0?' · '+v.uses+' uses':''));valuesNode.append(chip);}
        tile.append(row);
      }list.append(tile);
    }scoutBody.append(list);
  }
  fillScoutMons();scoutSide.addEventListener('change',()=>{fillScoutMons();scoutingPaint();});scoutMon.addEventListener('change',scoutingPaint);
  scouting.panel.append(append(el('div','lp-toolbar'),select(scoutSide,'Scouting side'),select(scoutMon,'Scouting Pokémon')),scoutBody);set('scouting',scouting);sectionHooks.set('scouting',()=>{if(!scoutBody.children.length)scoutingPaint();});
  const coverage=card('Type Coverage','Offensive scouting for one Pokémon against every opponent. Physical and special options are based on its exact-form damaging move candidates.');
  const covMon=el('select'),covSide=el('select'),covCategory=el('select'),covMode=el('select'),covBody=el('div','analytics-coverage-body'),covStatus=el('p','small muted');
  covSide.append(new Option('Your team','0'),new Option('Opponent','1'));
  covCategory.append(new Option('All attacks','all'),new Option('Physical','physical'),new Option('Special','special'));
  covMode.append(new Option('Catalogue + observed','all'),new Option('Observed only','seen'));
  let covToken=0,covType=null;const auditPanel=el('details','lp-disclosure'),auditOutput=el('textarea');auditPanel.dataset.prepCoverageAudit='true';auditOutput.readOnly=true;auditOutput.rows=12;auditOutput.setAttribute('aria-label','Read-only coverage audit report');const auditCopy=btn('Copy report',async()=>{if(!ui.canAudit?.()||!valid())return;try{await navigator.clipboard.writeText(auditOutput.value);auditCopy.textContent='Copied';}catch{auditOutput.focus();auditOutput.select();auditCopy.textContent='Select and copy the report';}});
  const covTeams=()=>covSide.value==='1'?[theirs,ours]:[ours,theirs];
  function fillCoverageMons(){const [attackers]=covTeams();covMon.replaceChildren();for(const m of attackers)covMon.append(new Option(m.name,m.name));covType=null;}
  fillCoverageMons();
  // These are locally derived diagnostics of the already authorized catalogue and scouting payload.
  // No new privileged endpoint, writes, private notes, selected six or replay URLs.
  function apiCount(start,end){return performance.getEntriesByType('resource').filter(e=>{try{const u=new URL(e.name,location.href);return u.origin===location.origin&&u.pathname.startsWith('/api/pilot/')&&e.startTime>=start&&e.responseEnd<=end;}catch{return false;}}).length;}
  function refreshAudit(){
    if(!measure||!ui.canAudit?.()||!valid()||run!==token)return;
    const [attackers]=covTeams(),mon=attackers.find(x=>x.name===covMon.value),intel=SBL.matchupIntelligence;if(!mon||!intel)return;
    const d=data.prepAudit||{},report=W.coverageAudit(mon,intel,M,{category:covCategory.value,seenOnly:covMode.value==='seen',catalogueVersion:profiles.version});
    auditOutput.value=JSON.stringify({scope:{leagueId,seasonId},...report,measurements:{scoutingReadMs:d.scoutingReadMs??null,decodedScoutingJsonBytes:d.scoutingJsonBytes??null,scoutingGames:d.scoutingGames??null,scoutingSource:d.scoutingSource??null,matchupReady:readyMeasurement,selection:selectionMeasurement,note:'Local timing, not wire bytes. API counts are completed same-origin resource timing entries within the measured windows; cached or concurrent requests may affect counts.'}},null,2);auditCopy.textContent='Copy report';
  }
  if(measure){
   const ownershipOutput=el('textarea');ownershipOutput.readOnly=true;ownershipOutput.rows=10;ownershipOutput.hidden=true;ownershipOutput.setAttribute('aria-label','Read-only roster ownership audit');
   const ownershipStatus=el('p','small muted'),ownershipCheck=btn('Check ownership evidence',async()=>{
    if(!ui.canAudit?.()||!valid()||run!==token)return;
    ownershipCheck.disabled=true;ownershipStatus.textContent='Checking season ownership evidence…';ownershipOutput.hidden=true;
    try{
     const started=performance.now(),result=await ui.request('/api/pilot/replay-facts/'+encodeURIComponent(leagueId)+'?scouting=1&prepIdentity=1');
     if(!valid()||run!==token||!ui.canAudit?.())return;
     if(result.league?.leagueId!==leagueId||result.season?.id!==seasonId||result.prepOwnership?.version!==1)throw Error('Ownership audit scope was not confirmed.');
     const [attackers]=covTeams(),mon=attackers.find(x=>x.name===covMon.value);
     const current=result.prepOwnership.current||[],records=(result.scoutingGames||[]).flatMap(g=>(g.lineups||[]).flatMap(l=>l.records||[]));
     const count=list=>{const out={derived:0,unknown:0,reasons:{}};for(const r of list){if(r.ownership?.status==='derived')out.derived++;else{out.unknown++;const k=r.ownership?.reason||'missing';out.reasons[k]=(out.reasons[k]||0)+1;}}return out;};
     const selected=mon?SBL.laminaScouting.currentEpisode(result,mon.franchiseId,mon.formId):null;
     ownershipOutput.value=JSON.stringify({scope:{leagueId,seasonId},currentSlots:count(current),battleAppearances:count(records),partial:result.prepOwnership.partial===true,selected:mon?{name:mon.name,status:selected?.status,reason:selected?.reason??null,earlier:selected?.earlier??null,unknown:selected?.unknown??null,currentEpisodeBrought:selected?.summary?.brought??null,currentEpisodeEntered:selected?.summary?.entered??null}:null,decodedJsonBytes:new TextEncoder().encode(JSON.stringify(result)).length,readMs:Math.round(performance.now()-started)},null,2);
     ownershipOutput.hidden=false;ownershipStatus.textContent='Ownership audit ready. Unknown means evidence was insufficient, not that the Pokémon was absent.';
    }catch(e){if(valid()&&run===token&&ui.canAudit?.())ownershipStatus.textContent='Ownership audit unavailable. '+e.message;}
    finally{if(valid()&&run===token&&ui.canAudit?.())ownershipCheck.disabled=false;}
   });
   const copyOwnership=btn('Copy ownership report',async()=>{if(!ui.canAudit?.()||!valid()||ownershipOutput.hidden)return;try{await navigator.clipboard.writeText(ownershipOutput.value);copyOwnership.textContent='Copied';}catch{ownershipOutput.focus();ownershipOutput.select();}});
   auditPanel.append(el('summary','','Admin: coverage evidence audit'),el('p','small muted','Read-only report of the selected form and the exact current filters. Copy this report to investigate missing moves.'),auditCopy,auditOutput,el('h4','','Ownership evidence'),ownershipCheck,copyOwnership,ownershipStatus,ownershipOutput);
   auditPanel.addEventListener('toggle',()=>{if(auditPanel.open)refreshAudit();});
  }
  function coveragePaint(){
    const [attackers,targets]=covTeams(),mon=attackers.find(x=>x.name===covMon.value);if(!mon)return;
    const intel=SBL.matchupIntelligence;if(!intel)return;
    const c=W.offensiveCoverage(mon,targets,intel,M,{category:covCategory.value,seenOnly:covMode.value==='seen'});
    covBody.replaceChildren();
    const identity=el('div','analytics-coverage-identity');identity.append(icon('taken',mon.name),el('strong','',mon.name),typePills(mon));covBody.append(identity);
    const meaningful=new Set(c.types.flatMap(t=>t.targets.filter(x=>x.attack.estimatedPercent!==null&&x.attack.estimatedPercent>=20).map(x=>x.mon.name)));
    covBody.append(el('p','small muted',c.moves.length?meaningful.size+' of '+targets.length+' opponents have a super-effective candidate estimated at 20% or more in the original neutral baseline.':'No assessable move candidates in this selection. Unknown is not zero coverage.'));
    if(c.custom)covBody.append(el('p','small muted','Custom Mega-Z: only replay-observed candidates are assessed.'));
    const typeGrid=el('div','analytics-coverage-types');
    for(const t of c.types){const button=btn('',()=>{covType=covType===t.type?null:t.type;coveragePaint();},'analytics-coverage-type');button.disabled=!t.moves.length;button.dataset.coverage=t.meaningful?'meaningful':t.moves.length?'candidate':'unknown';button.setAttribute('aria-pressed',String(covType===t.type));button.append(el('strong','',t.type),el('small','',t.moves.length?t.meaningful+' meaningful · '+t.moves.length+' moves':'No candidates'));typeGrid.append(button);}
    covBody.append(typeGrid);
    if(covType){const t=c.types.find(x=>x.type===covType);if(t){const panel=el('section','analytics-coverage-moves');panel.append(el('h4','',covType+' damaging moves'));for(const m of t.moves.slice().sort((a,b)=>b.power-a.power||a.name.localeCompare(b.name))){const row=el('div','analytics-coverage-move');row.append(el('strong','',m.name),el('span','',m.category+' · '+m.power+' BP'),el('small','muted',m.evidence==='observed'?'Observed':'Catalogue possibility'));panel.append(row);}covBody.append(panel);}}
    const grid=el('div','analytics-coverage-opponents');
    for(const {mon:target,attacks} of c.pairs){const options=attacks.filter(a=>!covType||a.type===covType).sort((a,b)=>(b.estimatedPercent??-1)-(a.estimatedPercent??-1)),best=options.find(a=>a.estimatedPercent!==null),superTypes=[...new Set(options.filter(a=>a.multiplier>=2&&a.estimatedPercent!==null&&a.estimatedPercent>=20).map(a=>a.type))];const tile=el('article','analytics-coverage-target');tile.append(icon('taken',target.name),el('strong','',target.name),typePills(target),el('small','muted',best?best.name+' · '+best.category+' · ~'+best.estimatedPercent+'% baseline':'Damage unassessed'),el('small','',superTypes.length?'Meaningful 2×+ types: '+superTypes.join(', '):'No established meaningful 2×+ candidate'));grid.append(tile);}
    covBody.append(grid);if(measure&&auditPanel.open)refreshAudit();
  }
  async function coverageLoad(){const [attackers]=covTeams(),mon=attackers.find(x=>x.name===covMon.value),n=++covToken;if(!mon)return;covStatus.textContent='Loading exact-form move candidates…';await movesFor(mon,profiles.version);if(n!==covToken||run!==token||!valid())return;covStatus.textContent=mon.moveEvidenceStatus==='available'?'Catalogue candidates, not verified league legality. Neutral uninvested standard baseline; no abilities, items, field effects or conditional moves.':'Exact-form move evidence unavailable. Retry to check again.';coveragePaint();}
  covSide.addEventListener('change',()=>{fillCoverageMons();void coverageLoad();});covMon.addEventListener('change',()=>{covType=null;void coverageLoad();});covCategory.addEventListener('change',()=>{covType=null;coveragePaint();});covMode.addEventListener('change',()=>{covType=null;coveragePaint();});
  coverage.panel.append(append(el('div','lp-toolbar'),select(covSide,'Attacking side'),select(covMon,'Pokémon'),select(covCategory,'Move category'),select(covMode,'Move evidence'),btn('Retry',()=>void coverageLoad())),covStatus,covBody);if(measure)coverage.panel.append(auditPanel);set('coverage',coverage);sectionHooks.set('coverage',()=>{if(!covBody.children.length)void coverageLoad();});
  const utility=card('Utility finder','Find what each roster can do. Observed moves are distinguished from catalogue possibilities.');
  const utilityMode=el('select'),utilityRoster=el('select'),utilityBody=el('div'),utilityStatus=el('p','small muted');
  utilityMode.setAttribute('aria-label','Move evidence filter');utilityMode.append(new Option('Seen + possible','all'),new Option('Seen only','seen'),new Option('Catalogue possibilities only','possible'));utilityRoster.setAttribute('aria-label','Your utility roster');utilityRoster.append(new Option('Full roster','all'),new Option('Selected Pokémon','selected'));
  let utilityRun=0,utilityLoading=false,utilityStarted=false,utilityCategory='Entry hazards';const utilityTabs=el('div','analytics-utility-tabs');
  function utilityPaint(){
    utilityBody.replaceChildren();
    const roster=utilityRoster.value==='selected'?active():ours,options={possible:utilityMode.value!=='seen'};
    const aa=W.utilityRows(roster,options),bb=W.utilityRows(theirs,options);
    utilityTabs.replaceChildren();for(const category of aa){const tab=btn(category.title,()=>{utilityCategory=category.title;utilityPaint();});tab.setAttribute('aria-pressed',String(category.title===utilityCategory));utilityTabs.append(tab);}for(const [i,category] of aa.entries()){if(category.title!==utilityCategory)continue;const group=el('section','analytics-utility-group');group.append(el('h4','',category.title));const cols=el('div','analytics-utility-sides');
      for(const [title,rows] of [[left.franchiseName,category.rows],[right.franchiseName,bb[i].rows]]){const side=el('div','analytics-utility-side');side.append(el('h5','',title));
        const grouped=new Map();for(const r of rows){if(utilityMode.value==='possible'&&r.observed)continue;const list=grouped.get(r.pokemon)||[];list.push(r);grouped.set(r.pokemon,list);}
        for(const [name,moves] of grouped){const row=el('div','analytics-utility-pokemon'),identity=el('div','analytics-utility-identity'),chips=el('div','analytics-utility-chips');identity.append(icon('taken',name),el('strong','',name));for(const r of moves){const chip=el('span','analytics-utility-chip',r.name+(r.observed?' · '+(r.games??'?')+' seen':' · possible'));chip.dataset.evidence=r.observed?'seen':'possible';chips.append(chip);}row.append(identity,chips);side.append(row);}
        if(!grouped.size)side.append(el('p','small muted',utilityLoading?'Checking catalogue options…':'No matching records in available evidence.'));cols.append(side);
      }group.append(cols);utilityBody.append(group);
    }
  }
  async function utilityLoad(){
    if(utilityLoading||run!==token||!valid())return;utilityLoading=true;utilityStarted=true;const n=++utilityRun,pending=[...ours,...theirs];utilityStatus.textContent='Loading exact-form learnsets…';
    for(let i=0;i<pending.length;i+=4){await Promise.all(pending.slice(i,i+4).map(m=>movesFor(m,profiles.version)));if(n!==utilityRun||run!==token||!valid())return;}
    utilityLoading=false;const unavailable=pending.filter(m=>m.moveEvidenceStatus!=='available').length;
    utilityStatus.textContent=unavailable?unavailable+' Pokémon have unavailable or incomplete catalogue evidence.':'Catalogue candidates loaded; legality remains unverified.';
    utilityPaint();
  }
  utilityStatus.textContent='Observed moves shown first. Catalogue possibilities load when you open this tab.';utilityMode.addEventListener('change',()=>{utilityPaint();if(utilityMode.value!=='seen'&&!utilityStarted)void utilityLoad();});utilityRoster.addEventListener('change',utilityPaint);utility.panel.append(append(el('div','lp-toolbar'),utilityMode,utilityRoster,btn('Retry catalogue options',()=>void utilityLoad())),utilityStatus,utilityTabs,utilityBody);set('utility',utility);
  sectionHooks.set('utility',()=>{if(!utilityStarted&&utilityMode.value!=='seen')void utilityLoad();});
  const speed=card('Speed Workbench','Every opponent is shown in the matrix, fastest base Speed first. League-specific turn order has not been verified.');
  const speedSandbox=el('input');speedSandbox.type='checkbox';speedSandbox.setAttribute('aria-label','Use standard Gen 9 Speed sandbox');const speedSandboxLabel=append(el('label','lp-prep-check'),speedSandbox,document.createTextNode('Use standard Gen 9 Speed sandbox (not verified league mechanics)'));
  const speedTools=el('div','lp-speed-controls'),speedBody=el('div'),benchmarkBody=el('div'),benchmarkLevel=el('select'),speedSelection=btn('Select comparison Pokémon',()=>openMonPicker({title:'Speed comparison rows',candidates:ours.map(m=>m.name),selected:speedNames??selectedOrAll().map(m=>m.name),multiple:true,onApply:v=>{speedNames=v;speedPaint();}}));
  let speedNames=null,mods=[{ev:252,nature:1.1},{ev:252,nature:1.1}],trick=false;const speedConfig=new Map();const baseOrder=(a,b)=>(b.stats.spe??-1)-(a.stats.spe??-1)||a.name.localeCompare(b.name);const configFor=(m,i)=>speedConfig.get(i+'|'+m.name)||mods[i];
  for(let i=0;i<2;i++){const group=el('div','lp-speed-side');group.append(el('strong','',i?'Opponent side':'Your side'));for(const [k,label] of [['tailwind','Tailwind'],['paralysis','Paralysis'],['scarf','Choice Scarf'],['webs','Webs']]){const b=btn(label,()=>{mods[i][k]=!mods[i][k];b.setAttribute('aria-pressed',String(!!mods[i][k]));speedPaint();});b.setAttribute('aria-pressed','false');group.append(b);}const stage=el('select');for(let n=-6;n<=6;n++)stage.append(new Option(n>0?'+'+n:String(n),String(n)));stage.value='0';stage.setAttribute('aria-label','Speed stage');stage.addEventListener('change',()=>{mods[i].stage=Number(stage.value);speedPaint();});const ev=el('input');ev.type='number';ev.min='0';ev.max='252';ev.step='4';ev.value='252';ev.setAttribute('aria-label','Speed EVs');ev.addEventListener('input',()=>{if(ev.value!==''&&ev.checkValidity()){mods[i].ev=Number(ev.value);speedPaint();}});const nat=el('select');for(const [v,t] of [[0.9,'Negative nature'],[1,'Neutral nature'],[1.1,'Positive nature']])nat.append(new Option(t,String(v)));nat.value='1.1';nat.addEventListener('change',()=>{mods[i].nature=Number(nat.value);speedPaint();});group.append(stage,select(ev,'Speed EVs'),nat);speedTools.append(group);}
  const tr=btn('Trick Room',()=>{trick=!trick;tr.setAttribute('aria-pressed',String(trick));speedPaint();});
  function speedValue(m,i,ev=configFor(m,i).ev){if(!speedSandbox.checked||!Number.isFinite(m.stats.spe)||m.stats.spe<=0)return null;const cfg=configFor(m,i),ability=m.profile?.abilities?.length===1?m.profile.abilities[0]:null;if(mods[i].webs&&!m.types.includes('Flying')&&!ability&&m.profile?.abilities?.includes('Levitate'))return null;return M.applySpeedModifiers(C.speed(m.stats.spe,{level:Number(benchmarkLevel.value)||100,ev,nature:cfg.nature}),{types:m.types,ability},mods[i]);}
  const solverOwn=el('select'),solverEnemy=el('select'),solverResult=el('div','lp-speed-result');for(const m of ours)solverOwn.append(new Option(m.name,m.name));for(const m of theirs)solverEnemy.append(new Option(m.name,m.name));
  function speedPaint(){
   const level=Number(benchmarkLevel.value)||100;speedAdvanced.hidden=!speedSandbox.checked;speedTools.hidden=!speedSandbox.checked;benchmarkLevel.disabled=!speedSandbox.checked;tr.disabled=!speedSandbox.checked;solverOwn.disabled=!speedSandbox.checked;solverEnemy.disabled=!speedSandbox.checked;
   const list=[...selectedOrAll().map(m=>({m,side:'You'})),...theirs.map(m=>({m,side:'Them'}))].sort((a,b)=>(b.m.stats.spe??-1)-(a.m.stats.spe??-1));
   benchmarkBody.replaceChildren(matrix(['Side','Base','0 EV','252','252+','Scarf 252','Scarf 252+'],list.map(({m,side})=>[m,[{text:side},{text:String(m.stats.spe??'?')},...W.speedBenchmarks(m.stats.spe,level,C).map(n=>({text:String(n??'?')}))]])));
   const a=ours.find(m=>m.name===solverOwn.value),b=theirs.find(m=>m.name===solverEnemy.value),target=b?speedValue(b,1):null,result=a&&Pilot.minimumSpeedEV(ev=>speedValue(a,0,ev),target,trick);
   solverResult.textContent=!speedSandbox.checked?'Enable the hypothetical sandbox to calculate EVs.':!a||!b||target===null||speedValue(a,0,0)===null?'Speed unavailable':result?result.ev+' Speed EVs to move first ('+result.speed+' vs '+target+')':'Cannot move first with 0–252 EVs in this scenario';
   const rows=ours.filter(m=>(speedNames??selectedOrAll().map(x=>x.name)).includes(m.name)).sort(baseOrder),opponents=[...theirs].sort(baseOrder),all=[...rows.map(m=>({m,i:0,v:speedValue(m,0)})),...theirs.map(m=>({m,i:1,v:speedValue(m,1)}))].sort((a,b)=>a.v===null?1:b.v===null?-1:trick?a.v-b.v:b.v-a.v),max=Math.max(1,...all.map(x=>x.v||0)),ladder=el('div','lp-speed-ladder');
   for(const x of all){const bar=el('span','lp-speed-track'),fill=el('span');fill.style.width=(x.v===null?0:x.v/max*100)+'%';bar.append(fill);const row=append(el('div','lp-speed-row'),icon('taken',x.m.name),append(el('div'),el('strong','',x.m.name),el('small','muted',x.i?'Opponent':'Your team')),bar,el('strong','',x.v??'?'));row.dataset.side=String(x.i);ladder.append(row);}
   const wrap=el('div','analytics-speed-matrix-wrap'),tableNode=el('table','analytics-speed-matrix'),thead=el('thead'),head=el('tr'),body=el('tbody');
   head.append(el('th','','Your Pokémon / Opponent'));
   for(const m of opponents){const th=el('th'),v=speedValue(m,1);th.append(speedIdentity(m,1,v));head.append(th);}thead.append(head);
   for(const m of rows){const tr=el('tr'),th=el('th'),a=speedValue(m,0);th.append(speedIdentity(m,0,a));tr.append(th);
     for(const o of opponents){const b=speedValue(o,1),td=el('td'),cell=el('div','analytics-speed-cell'),outcome=a===null||b===null?'Unknown':a===b?'Tie':(trick?a<b:a>b)?'You':'Opp.';cell.dataset.outcome=outcome.toLowerCase().replace('.','');cell.append(el('strong','',outcome),el('small','',a===null||b===null?'Speed unavailable':a+' vs '+b));td.append(cell);tr.append(td);}body.append(tr);
   }
   if(!rows.length){const tr=el('tr'),td=el('td','','Select your Pokémon above.');td.colSpan=opponents.length+1;tr.append(td);body.append(tr);}
   tableNode.append(thead,body);wrap.append(tableNode);wrap.tabIndex=0;wrap.setAttribute('aria-label','Speed comparison matrix, scroll to see all opponents');speedBody.replaceChildren(wrap);
   const extra=el('details','lp-disclosure');extra.append(el('summary','','Effective speed ladder'),ladder);speedBody.append(extra);

  }
  function speedIdentity(m,i,v){const node=el('div','analytics-speed-identity');const edit=btn('',()=>{const cfg=configFor(m,i),d=el('dialog','lamina-mon-picker lp-dossier'),ev=el('input'),nat=el('select');ev.type='number';ev.min='0';ev.max='252';ev.step='4';ev.value=String(cfg.ev);for(const [v,label] of [[0.9,'Negative nature'],[1,'Neutral nature'],[1.1,'Positive nature']])nat.append(new Option(label,String(v)));nat.value=String(cfg.nature);const save=btn('Apply',()=>{if(!ev.checkValidity()||ev.value==='')return;speedConfig.set(i+'|'+m.name,{ev:Number(ev.value),nature:Number(nat.value)});d.close();speedPaint();});d.append(el('h3','',m.name+' Speed'),select(ev,'Speed EVs'),select(nat,'Nature'),append(el('div','lp-toolbar'),save,btn('Use side defaults',()=>{speedConfig.delete(i+'|'+m.name);d.close();speedPaint();}),btn('Cancel',()=>d.close())));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();},'analytics-speed-edit');edit.append(icon('taken',m.name),el('strong','',m.name),el('small','muted',speedSandbox.checked?(v??'?')+' Spe · edit':(m.stats.spe??'?')+' base Spe'));edit.disabled=!speedSandbox.checked;node.append(edit);return node;}
  solverOwn.addEventListener('change',speedPaint);solverEnemy.addEventListener('change',speedPaint);
  benchmarkLevel.append(new Option('Level 100','100'),new Option('Level 50','50'));benchmarkLevel.setAttribute('aria-label','Benchmark level');benchmarkLevel.addEventListener('change',speedPaint);
  const speedAdvanced=el('details','lp-disclosure');speedAdvanced.append(el('summary','','Standard speed benchmarks'),benchmarkBody);speedSandbox.addEventListener('change',speedPaint);
  speed.panel.append(speedSandboxLabel,el('p','small muted','Base Speed is available without the sandbox. Standard scenarios assume 31 IVs; modifier parity and Champions mechanics are not verified. Click a Pokémon header to adjust EVs and nature after enabling the sandbox.'),append(el('div','lp-toolbar'),speedSelection,select(benchmarkLevel,'Level'),tr),speedBody,speedTools,append(el('div','lp-speed-solver'),select(solverOwn,'Your Pokémon'),select(solverEnemy,'Target'),solverResult),speedAdvanced);set('speed',speed);
  const sw=panel('switch','League-specific mechanics are not verified. You can explicitly opt into a standard Gen 9 hypothetical sandbox. It is not a Champions or custom-format calculator.');
  const swControls=el('div','lp-switch-controls'),swBody=el('div','lp-damage-results'),defenders=el('div','lp-defender-settings'),atk=el('select'),mv=el('select');
  let reverse=false,moveRows=[],moveToken=0,calcToken=0,defenderRows=[];
  const labelInput=(name,n)=>append(el('label','txn-label',name),n);
  const selectValues=(values)=>{const n=el('select');for(const [value,label] of values)n.append(new Option(label,value));return n;};
  const number=(v,min,max)=>{const n=el('input');n.type='number';n.min=String(min);n.max=String(max);n.step='1';n.value=String(v);return n;};
  const input=placeholder=>{const n=el('input');n.maxLength=80;n.placeholder=placeholder;return n;};
  const ability=el('select'),item=input('No item'),nature=selectValues(['Serious','Adamant','Modest','Jolly','Timid','Bold','Calm','Impish','Careful','Brave','Quiet','Relaxed','Sassy','Naive','Hasty','Mild','Rash','Naughty','Lonely','Gentle','Lax','Hardy','Docile','Bashful','Quirky'].map(n=>[n,n]));
  const statusOptions=[['','Healthy'],['brn','Burn'],['psn','Poison'],['tox','Bad poison'],['par','Paralysis'],['slp','Sleep'],['frz','Freeze']];
  const attackerStatus=selectValues(statusOptions),off=number(252,0,252),offBoost=number(0,-6,6),level=number(100,1,100),attHP=number(100,1,100),hits=number(1,1,10);hits.value='';hits.placeholder='Auto';
  const weather=selectValues([['','None'],...['Sun','Rain','Sand','Snow','Harsh Sunshine','Heavy Rain','Strong Winds'].map(x=>[x,x])]),terrain=selectValues([['','None'],...['Electric','Grassy','Psychic','Misty'].map(x=>[x,x])]);
  const check=(name)=>{const n=el('input');n.type='checkbox';return {node:n,label:append(el('label','lp-prep-check'),n,document.createTextNode(name))};};
  const sandbox=check('Use standard Gen 9 sandbox (not verified league mechanics)'),reflect=check('Reflect'),screen=check('Light Screen'),veil=check('Aurora Veil'),gravity=check('Gravity'),crit=check('Critical hit'),activeAbility=check('Attacker conditional ability active'),rocks=check('Stealth Rock'),spikes=number(0,0,3);
  const attackMon=()=> (reverse?ours:theirs).find(m=>m.name===atk.value);
  const targets=()=>reverse?theirs:selectedOrAll();
  const fillAbility=(node,m,previous='')=>{node.replaceChildren();for(const a of m?.profile?.abilities||[])node.append(new Option(a,a));if(!node.options.length)node.append(new Option('Ability unavailable',''));if([...node.options].some(x=>x.value===previous))node.value=previous;};
  const resultStatus=el('p','small muted','Choose a move and calculate.'),calculate=btn('Calculate matchup',()=>void runCalculation(),'primary-action');
  function invalidate(){calcToken++;calculate.disabled=!sandbox.node.checked||!mv.value||!profiles.version||!leagueId||!seasonId;swBody.replaceChildren();resultStatus.textContent=!sandbox.node.checked?'League mechanics unverified. Select the sandbox to calculate.':mv.value?'Scenario changed. Calculate to update.':'Choose a supported move.';}
  function buildDefenders(){
   const prior=new Map(defenderRows.map(r=>[r.mon.name,r]));defenderRows=[];defenders.replaceChildren();
   for(const mon of targets().slice(0,12)){
    const prev=prior.get(mon.name),row=el('div','lp-defender-row'),controls=el('div','lp-defender-fields');
    const ab=el('select');fillAbility(ab,mon,prev?.ability.value);const held=input('No item'),nat=selectValues([...nature.options].map(o=>[o.value,o.text])),st=selectValues(statusOptions),de=number(0,0,252),hp=number(0,0,252),boost=number(0,-6,6),currentHP=number(100,1,100),abOn=check('Conditional ability active');
    if(prev){for(const [n,v] of [[held,prev.item],[nat,prev.nature],[st,prev.status],[de,prev.defEV],[hp,prev.hpEV],[boost,prev.boost],[currentHP,prev.currentHP]])n.value=v.value;abOn.node.checked=prev.abilityOn.checked;}
    const detail=el('details');detail.append(append(el('summary',''),icon('taken',mon.name),el('strong','',mon.name),el('small','muted','Edit defender scenario')));
    controls.append(labelInput('Ability',ab),labelInput('Item',held),labelInput('Nature',nat),labelInput('Status',st),labelInput('Defensive EVs',de),labelInput('HP EVs',hp),labelInput('Defensive stage',boost),labelInput('Current HP %',currentHP),abOn.label);
    detail.append(controls);row.append(detail);defenders.append(row);
    defenderRows.push({mon,ability:ab,item:held,nature:nat,status:st,defEV:de,hpEV:hp,boost,currentHP,abilityOn:abOn.node});
   }
   invalidate();
  }
  const swapRole=btn('Swap attacker / defender',()=>{reverse=!reverse;fillAttack();buildDefenders();});
  function fillAttack(){atk.replaceChildren();for(const m of reverse?ours:theirs)atk.append(new Option(m.name,m.name));void loadMoves();}
  async function loadMoves(){
   const n=++moveToken,attacker=attackMon();fillAbility(ability,attacker);mv.replaceChildren(new Option('Loading exact learnset…',''));moveRows=[];invalidate();if(!attacker)return;
   const nextRows=(await movesFor(attacker,profiles.version)).filter(m=>['physical','special'].includes(String(m.category).toLowerCase())&&(!/mega[- ]?z$/i.test(attacker.name)||attacker.observedMoves.some(n=>C.key(n)===C.key(m.name))));
   if(n!==moveToken||run!==token||!valid())return;moveRows=nextRows;mv.replaceChildren(new Option(moveRows.length?'Choose a damaging move':'Exact-form learnset unavailable',''));
   for(const m of moveRows)mv.append(new Option(m.name+' · '+m.type+' · '+(m.power||'Variable')+' BP',m.id));invalidate();
  }
  async function runCalculation(){
   const a=attackMon(),move=moveRows.find(x=>x.id===mv.value);if(!sandbox.node.checked||!leagueId||!seasonId||!a||!move)return;
   const numeric=[off,offBoost,level,attHP,spikes,...defenderRows.flatMap(r=>[r.defEV,r.hpEV,r.boost,r.currentHP])];
   if(numeric.some(n=>n.value===''||!n.checkValidity())||(hits.value!==''&&!hits.checkValidity())){resultStatus.textContent='Check EVs, level and stage inputs.';return;}
   const physical=String(move.category).toLowerCase()==='physical',attackStat=physical?'atk':'spa',defStat=physical?'def':'spd';
   const scenario={generation:9,ruleset:'standard-gen9-singles-sandbox',leagueId,seasonId,catalogueVersion:profiles.version,attacker:{name:a.name,level:Number(level.value),ability:ability.value,item:item.value.trim(),nature:nature.value,status:attackerStatus.value,abilityOn:activeAbility.node.checked,hpPercent:Number(attHP.value),evs:{[attackStat]:Number(off.value)},boosts:{[attackStat]:Number(offBoost.value)}},
    move:{id:move.id,critical:crit.node.checked,...(hits.value!==''?{hits:Number(hits.value)}:{})},
    defenders:defenderRows.map(r=>({name:r.mon.name,level:Number(level.value),ability:r.ability.value,item:r.item.value.trim(),nature:r.nature.value,status:r.status.value,abilityOn:r.abilityOn.checked,hpPercent:Number(r.currentHP.value),evs:{[defStat]:Number(r.defEV.value),hp:Number(r.hpEV.value)},boosts:{[defStat]:Number(r.boost.value)}})),
    field:{weather:weather.value,terrain:terrain.value,gravity:gravity.node.checked,defenderSide:{reflect:reflect.node.checked,lightScreen:screen.node.checked,auroraVeil:veil.node.checked,stealthRock:rocks.node.checked,spikes:Number(spikes.value)}}};
   const n=++calcToken;calculate.disabled=true;resultStatus.textContent='Calculating explicit battle scenarios…';swBody.replaceChildren();
   try{const r=await C.calculateDamage(scenario);if(n!==calcToken||run!==token||!valid())return;if(r.catalogueVersion!==profiles.version)throw Error('Catalogue changed; refresh');if(r.ruleset!==scenario.ruleset||r.leagueMechanicsVerified!==false)throw Error('Calculation scope was not confirmed');
    for(const row of r.rows){const item=el('div','lp-damage-card');item.append(icon('taken',row.defender),el('strong','',row.defender));if(row.available){const bar=el('div','lp-damage-track'),range=el('span');range.style.left=Math.max(0,Math.min(100,row.minPercent))+'%';range.style.width=Math.max(0,Math.min(100,row.maxPercent)-Math.min(100,row.minPercent))+'%';bar.append(range);item.append(el('strong','lp-coverage-value',row.minPercent.toFixed(1)+'–'+row.maxPercent.toFixed(1)+'%'),bar,el('small','muted',row.min+'–'+row.max+' HP'+(row.hits>1?' · '+row.hits+' hits':'')));}else item.append(el('small','muted',row.error));swBody.append(item);}
    resultStatus.textContent='Standard Gen 9 sandbox · '+r.mechanicsVersion+' · '+r.rows.filter(x=>x.available).length+'/'+r.rows.length+' supported defenders';
   }catch(e){if(n===calcToken&&valid())resultStatus.textContent=e.message;}finally{if(n===calcToken&&valid())calculate.disabled=!sandbox.node.checked||!mv.value||!profiles.version;}
  }
  atk.addEventListener('change',()=>void loadMoves());swControls.addEventListener('input',invalidate);swControls.addEventListener('change',invalidate);defenders.addEventListener('input',invalidate);defenders.addEventListener('change',invalidate);
  swControls.append(labelInput('Attacker Pokémon',atk),labelInput('Damaging move',mv),labelInput('Attacker ability',ability),labelInput('Attacker item',item),labelInput('Attacker nature',nature),labelInput('Offensive EVs',off));const advanced=el('details','lp-disclosure'),advancedFields=el('div','lp-switch-controls');advancedFields.append(labelInput('Attacker status',attackerStatus),labelInput('Offensive stage',offBoost),labelInput('Level (both sides)',level),labelInput('Attacker current HP %',attHP),labelInput('Hit count (optional)',hits),labelInput('Weather',weather),labelInput('Terrain',terrain),labelInput('Spikes layers',spikes),activeAbility.label,crit.label,reflect.label,screen.label,veil.label,gravity.label,rocks.label);advanced.append(el('summary','','Advanced battle conditions'),advancedFields);advanced.addEventListener('input',invalidate);advanced.addEventListener('change',invalidate);
  const defenderSetup=el('details','lp-disclosure');defenderSetup.append(el('summary','','Edit individual defender scenarios'),defenders);sandbox.node.addEventListener('change',invalidate);sw.panel.append(sandbox.label,swapRole,swControls,advanced,defenderSetup,calculate,resultStatus,swBody,el('p','small muted','Explicit standard Gen 9 scenarios, 31 IVs by default. Displayed damage excludes entry hazard chip; catalogue move evidence does not guarantee league-format legality. Unsupported custom forms or changed mechanics are not substituted.'));set('switch',sw);
  function swPaint(){buildDefenders();}
  const matches=card('Opponent replays','Attributed current-season replay history for the selected opponent.');
  const games=(perf?.history||[]).filter(g=>g.franchiseIds?.includes(rosterId(right))).slice().sort((a,b)=>String(b.week).localeCompare(String(a.week),undefined,{numeric:true}));
  const lineupByGame=new Map((perf?.scoutingGames||[]).map(g=>[g.id,g.lineups.find(x=>x.franchiseId===rosterId(right))]));
  for(const g of games){const id=g.replayId||g.id;if(!id||!/^[a-z0-9-]+$/i.test(id))continue;const row=el('div','analytics-lineup-row'),lineup=lineupByGame.get(id);row.append(append(el('div','lp-detail-row'),el('span','',g.week+' · '+g.teams.join(' vs ')),el('span','small muted',g.winner?'Winner: '+g.winner:'Winner unverified'),...(perf?.source==='synthetic-preview'?[]:[link('Watch replay','https://replay.pokemonshowdown.com/'+id)])));if(lineup){const sprites=el('div','analytics-lineup-sprites');for(const mon of lineup.records){const tile=el('div','analytics-lineup-mon');tile.append(icon('taken',mon.species),el('small','',mon.species),el('small','muted',mon.entered?'Entered':'Brought, not entered'));sprites.append(tile);}row.append(sprites);if(!lineup.previewComplete)row.append(el('p','small muted','Incomplete lineup evidence.'));}else row.append(el('p','small muted','Lineup evidence unavailable.'));matches.panel.append(row);}
  if(!games.length)matches.panel.append(el('p','small muted','No attributed replay history available.'));const history=el('details','lp-disclosure');history.open=false;history.append(el('summary','','Opponent replay history'),matches.panel);scouting.panel.append(history);
  function updateSelection(){const started=performance.now();state.selections[selectionKey]=[...selected];if(privateAllowed)rememberDraft();if(replacement){previewPaint();if(measure)requestAnimationFrame(()=>{if(!valid()||run!==token||!ui.canAudit?.())return;const end=performance.now();selectionMeasurement={elapsedToNextFrameMs:Math.round(end-started),completedApiRequests:apiCount(started,end)};});return;}plannerPaint();matrixPaint();speedPaint();utilityPaint();swPaint();previewPaint();if(measure)requestAnimationFrame(()=>{if(!valid()||run!==token||!ui.canAudit?.())return;const end=performance.now();selectionMeasurement={elapsedToNextFrameMs:Math.round(end-started),completedApiRequests:apiCount(started,end)};if(auditPanel.open)refreshAudit();});}
  plannerPaint();matrixPaint();speedPaint();utilityPaint();buildDefenders();fillAttack();layoutPaint();
  if(measure)requestAnimationFrame(()=>{if(!valid()||run!==token||!ui.canAudit?.())return;const end=performance.now(),start=data.prepAudit?.startedAt;readyMeasurement={matchupToNextFrameMs:Math.round(end-loadStarted),initialLoadToNextFrameMs:Number.isFinite(start)?Math.round(end-start):null,completedApiRequestsDuringMatchup:apiCount(loadStarted,end),completedApiRequestsSinceInitialRead:Number.isFinite(start)?apiCount(start,end):null};if(auditPanel.open)refreshAudit();});
 }
 your.addEventListener('change',()=>{fill(opp,your.value,opp.value);fillWeeks('');void load();});opp.addEventListener('change',()=>{fillWeeks(state.weeks[seasonId+'|'+opp.value]);void load();});weekSelect.addEventListener('change',()=>void load());layoutPaint();void load();
}
SBL.laminaPrep={render,cleanLayout,cleanPilotLayout};
})();
