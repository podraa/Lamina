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
 const notePanel=notes();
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
  const run=++token,measure=ui.canAudit?.()===true,loadStarted=performance.now();let readyMeasurement=null,selectionMeasurement=null;document.querySelectorAll('dialog.lp-dossier[open]').forEach(d=>d.close());state.your=your.value;state.opponent=opp.value;status.textContent='Loading matchup…';widgets.clear();sectionHooks.clear();grid.replaceChildren(el('p','lp-empty','Loading matchup…'));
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
  // Explicit site-admin-only preview; the existing worksheet and private
  // save paths remain intact until live evidence validation is complete.
  let previewPaint=()=>{};
  if(measure){
   const preview=el('section','prep-replacement-preview'),previewBody=el('div','prep-replacement-body'),previewStatus=el('p','small muted');
   let evidence=null,previewLoading=false,previewStarted=false,previewTarget=theirs[0]?.name??null,previewMoveLoading=false,previewMoveReady=false;
   const episodeCache=new Map();
   const speedScenario={mode:'off',level:50,ours:32,theirs:32,ourNature:1.1,theirNature:1.1,ourMods:{},theirMods:{},trick:false};
   const damageScenario={enabled:false,mode:'champions',level:50,direction:'out',mon:null,type:'',category:'physical',power:80,attackPoints:32,defensePoints:0,hpPoints:0,attackNature:1,defenseNature:1,attackStage:0,defenseStage:0,critical:false,burn:false};
   const permitted=()=>valid()&&run===token&&ui.canAudit?.();
   const openPreview=btn('Open opponent-first worksheet preview',async()=>{
    if(!permitted()||previewLoading)return;
    if(previewStarted){previewBody.hidden=!previewBody.hidden;openPreview.setAttribute('aria-expanded',String(!previewBody.hidden));return;}
    previewLoading=true;openPreview.disabled=true;previewStatus.textContent='Checking exact-form ownership and scouting evidence…';
    try{
     const result=await ui.request('/api/pilot/replay-facts/'+encodeURIComponent(leagueId)+'?scouting=1&prepIdentity=1');
     if(!permitted())return;
     if(result.league?.leagueId!==leagueId||result.season?.id!==seasonId||result.prepOwnership?.version!==1)throw Error('Ownership projection not confirmed for this season.');
     evidence=result;previewStarted=true;previewBody.hidden=false;openPreview.setAttribute('aria-expanded','true');
     previewStatus.textContent='Admin preview · '+(result.prepOwnership.partial?'Partial ownership evidence.':'Ownership projection received.')+' Recorded season evidence, not a pre-fixture cutoff.';
     previewPaint();
    }catch(e){if(permitted())previewStatus.textContent='Preview unavailable: '+(e?.message||'Try again.');}
    finally{previewLoading=false;if(permitted())openPreview.disabled=false;}
   },'primary-action');
   openPreview.setAttribute('aria-expanded','false');previewBody.hidden=true;
   preview.append(el('h3','','Opponent-first worksheet · Admin preview'),el('p','small muted','Current ownership episode evidence only. Type comparisons do not predict safe switches, damage or format legality.'),openPreview,previewStatus,previewBody);
   overview.panel.prepend(preview);
   const loadCoverage=async()=>{
    if(!permitted()||previewMoveLoading)return;
    previewMoveLoading=true;previewPaint();
    try{for(let i=0;i<ours.length;i+=4){await Promise.all(ours.slice(i,i+4).map(m=>movesFor(m,profiles.version)));if(!permitted())return;}previewMoveReady=true;}
    finally{previewMoveLoading=false;if(permitted())previewPaint();}
   };
   previewPaint=()=>{
    if(!evidence||!permitted())return;
    const project=mons=>W.worksheetEvidence(evidence,mons,SBL.laminaScouting,episodeCache);
    const own=project(selectedOrAll()),opponents=project(theirs);
    const target=opponents.find(m=>m.name===previewTarget)||opponents[0];if(!target)return;
    previewBody.replaceChildren();
    const header=el('div','prep-preview-roster');
    for(const m of opponents){
     const b=btn('',()=>{previewTarget=m.name;previewPaint();},'prep-preview-target');b.setAttribute('aria-pressed',String(m===target));b.setAttribute('aria-label','Prepare for '+m.name);
     b.append(icon('taken',m.name),el('strong','',m.name),typePills(m),el('small','muted',m.scout.available?m.scout.brought+' brought in current episode':'Ownership or scouting unknown'));header.append(b);
    }
    previewBody.append(header);
    const summary=el('div','prep-preview-summary'),identity=el('div','prep-preview-heading');
    identity.append(icon('taken',target.name),append(el('div'),el('h3','',target.name),typePills(target),el('small','muted','Base Speed: '+(target.stats.spe??'Unknown'))));
    summary.append(identity);
    if(target.scout.available){
     summary.append(el('p','small muted',target.scout.brought+' confirmed brought · '+target.scout.entered+' entered · '+target.scout.previewCovered+' complete lineups'+(target.scout.partial?' · Partial evidence':'')));
     for(const [kind,label] of [['moves','Observed moves'],['items','Revealed items'],['abilities','Observed abilities']]){
      const list=el('div','analytics-utility-chips');for(const v of target.scout[kind])list.append(el('span','analytics-utility-chip',v.name+' · '+v.games+' battles'));
      summary.append(el('h4','',label),list);if(!list.children.length)list.append(el('small','muted','None revealed in available evidence.'));
     }
     if(target.episode.earlier||target.episode.unknown||target.episode.unscoped)summary.append(el('p','small muted',(target.episode.earlier||0)+' earlier-episode · '+(target.episode.unknown||0)+' unresolved · '+(target.episode.unscoped||0)+' unscoped records; excluded from current evidence.'));
    }else summary.append(el('p','small muted','Current ownership episode unavailable. No previous episode has been substituted.'));
    const responses=el('section','prep-preview-responses');responses.append(el('h4','',selected.length?'Your selected responses':'Your roster responses'),el('p','small muted','Incoming / outgoing best STAB type multiplier only. Abilities, items, coverage moves and actual damage are not included.'));
    for(const r of W.defensiveOptions(own,target,M)){
     const row=el('div','prep-preview-response');row.append(icon('taken',r.mon.name),el('strong','',r.mon.name),el('span','',r.incoming===null?'?':r.incoming+'× in'),el('span','',r.outgoing===null?'?':r.outgoing+'× out'));responses.append(row);
    }
    const coverage=el('section','prep-preview-coverage');coverage.append(el('h4','','Super-effective attacking options'),el('p','small muted','Observed current-episode moves and catalogue possibilities are distinguished. No arbitrary damage cutoff. Conditional effects and format legality are unverified.'));
    if(!previewMoveReady){
     const load=btn(previewMoveLoading?'Loading exact-form moves…':'Load roster move coverage',()=>void loadCoverage());load.disabled=previewMoveLoading;coverage.append(load);
    }else{
     const intel=SBL.matchupIntelligence,model=W.matchupCoverage(own,[target],intel,M),match=model.targets[0];
     if(!match.groups.length)coverage.append(el('p','small muted',match.status==='unknown'?'Insufficient move or typing evidence.':'No super-effective option among catalogued moves.'));
     for(const g of match.groups){const group=el('div','prep-preview-attack-group'),chips=el('div','analytics-utility-chips');group.append(el('strong','',g.pokemon),chips);
      for(const m of g.moves){const label=m.name+' · '+m.multiplier+'× · '+m.evidence+(m.conditions.length?' · conditional':'');const usable=Number.isInteger(m.basePower)&&m.basePower>0&&m.basePower<=250&&!m.conditions.length;const chip=usable?btn(label,()=>{Object.assign(damageScenario,{enabled:true,direction:'out',mon:g.pokemon,type:m.type,category:m.category,power:m.basePower});previewPaint();previewBody.querySelector('[data-prep-damage-scenario]')?.scrollIntoView({block:'start'});},'analytics-utility-chip prep-preview-calc-link'):el('span','analytics-utility-chip',label);chip.dataset.evidence=m.evidence;if(usable)chip.setAttribute('aria-label','Model '+g.pokemon+' '+m.name+' as fixed power');chips.append(chip);}coverage.append(group);
     }
     const special=model.sources.flatMap(x=>x.special.map(m=>x.mon.name+' · '+m.name+' — '+(m.reason||'Type unavailable')));
     if(special.length||match.unknown.length){const d=el('details','lp-disclosure');d.append(el('summary','','Conditional or unavailable evidence'));for(const reason of [...special,...match.unknown])d.append(el('p','small muted',reason));coverage.append(d);}
     if(ours.some(m=>m.moveEvidenceStatus==='request_failed'))coverage.append(btn('Retry failed move requests',()=>void loadCoverage()));
    }
    if(target.episode?.history?.length){
     const historical=el('details','lp-disclosure');historical.append(el('summary','','Earlier or unresolved ownership records'));
     for(const g of target.episode.history){const item=el('div','prep-preview-attack-group'),moves=(g.record?.moves||[]).map(m=>m.name).join(', ');
      item.append(el('strong','',String(g.week)+' · '+(g.classification==='earlier_episode'?'Earlier ownership episode':'Ownership unresolved')),el('small','muted',moves||'No moves revealed'));historical.append(item);
     }
     summary.append(historical);
    }
    const speedSection=el('section','prep-preview-coverage');speedSection.append(el('h4','','Speed scenarios'),el('p','small muted','Explicit hypothetical stat points, not predicted sets. Equal move priority only. League-specific mechanics and custom base stats remain unverified.'));
    const speedControls=el('div','prep-preview-controls'),mode=el('select');mode.append(new Option('Base Speed only','off'),new Option('Champions SP · fixed level 50','champions'),new Option('Champions SP · Level Clause Mod','champions-level'));mode.value=speedScenario.mode;mode.addEventListener('change',()=>{speedScenario.mode=mode.value;previewPaint();});speedControls.append(select(mode,'Stat model'));
    if(speedScenario.mode!=='off'){
     if(speedScenario.mode==='champions-level'){const lv=el('select');lv.append(new Option('Level 50','50'),new Option('Level 100','100'));lv.value=String(speedScenario.level);lv.addEventListener('change',()=>{speedScenario.level=Number(lv.value);previewPaint();});speedControls.append(select(lv,'Scenario level'));}
     for(const [side,pointKey,natureKey,modKey] of [['Your team','ours','ourNature','ourMods'],['Opponent','theirs','theirNature','theirMods']]){
      const group=el('div','prep-preview-speed-side'),points=el('input'),nature=el('select');points.type='number';points.min='0';points.max='32';points.step='1';points.value=String(speedScenario[pointKey]);
      points.addEventListener('change',()=>{if(points.value!==''&&points.checkValidity()){speedScenario[pointKey]=Number(points.value);previewPaint();}else points.value=String(speedScenario[pointKey]);});
      for(const [value,label] of [[0.9,'Negative'],[1,'Neutral'],[1.1,'Positive']])nature.append(new Option(label,String(value)));nature.value=String(speedScenario[natureKey]);nature.addEventListener('change',()=>{speedScenario[natureKey]=Number(nature.value);previewPaint();});
      group.append(el('strong','',side),select(points,side+' Speed SP'),select(nature,side+' nature'));
      const modifiers=el('div','lp-toolbar');
      for(const [key,label] of [['scarf','Choice Scarf'],['tailwind','Tailwind'],['paralysis','Paralysis'],['webs','Webs landed']]){const toggle=btn(label,()=>{speedScenario[modKey][key]=!speedScenario[modKey][key];previewPaint();});toggle.setAttribute('aria-pressed',String(!!speedScenario[modKey][key]));modifiers.append(toggle);}
      const stage=el('select');for(let n=-6;n<=6;n++)stage.append(new Option(String(n),String(n)));stage.value=String(speedScenario[modKey].stage||0);stage.addEventListener('change',()=>{speedScenario[modKey].stage=Number(stage.value);previewPaint();});group.append(select(stage,side+' initial Speed stage'),modifiers);speedControls.append(group);
     }
     const trick=btn('Trick Room',()=>{speedScenario.trick=!speedScenario.trick;previewPaint();});trick.setAttribute('aria-pressed',String(speedScenario.trick));speedControls.append(trick);
    }
    speedSection.append(speedControls);
    const calc=(mon,side,points=speedScenario[side?'theirs':'ours'])=>{
     if(speedScenario.mode==='off')return null;
     const levelClause=speedScenario.mode==='champions-level',base=W.championsSpeed(mon.stats.spe,{points,nature:speedScenario[side?'theirNature':'ourNature'],level:levelClause?speedScenario.level:50,levelClause});
     return W.scenarioSpeed(base,{types:mon.types,abilities:mon.profile?.abilities||[]},{...speedScenario[side?'theirMods':'ourMods'],assumeWebs:true},M);
    };
    const opponentSpeed=calc(target,1);
    for(const m of own){
     const value=calc(m,0),row=el('div','prep-preview-response prep-preview-speed-row');let outcome='Base '+(m.stats.spe??'?')+' vs '+(target.stats.spe??'?'),minimum='';
     if(speedScenario.mode!=='off'){
      outcome=value===null||opponentSpeed===null?'Scenario unavailable':value===opponentSpeed?'Speed tie':(speedScenario.trick?value<opponentSpeed:value>opponentSpeed)?'Moves first':'Moves second';
      if(value!==null&&opponentSpeed!==null){const solved=W.minimumInvestment(sp=>calc(m,0,sp),opponentSpeed,{max:32,step:1,trick:speedScenario.trick});minimum=solved?solved.amount+' SP minimum':'No strict win at 0–32 SP';}
     }
     row.append(icon('taken',m.name),el('strong','',m.name),el('span','',speedScenario.mode==='off'?outcome:(value??'?')+' vs '+(opponentSpeed??'?')),el('span','',speedScenario.mode==='off'?'':outcome));if(minimum)row.append(el('small','muted prep-preview-minimum',minimum));speedSection.append(row);
    }
    if(speedScenario.mode!=='off')speedSection.append(el('p','small muted','Webs are treated as one successful Speed-stage drop unless Flying or an uncertain ability prevents assessment. Other ability and item modifiers are not modelled; minimum SP is Speed-only, not a full legal set.'));
    const utilitySection=el('section','prep-preview-coverage');utilitySection.append(el('h4','','Your utility options'),el('p','small muted',previewMoveReady?'Current-episode observations and exact-form catalogue candidates; legality not guaranteed.':'Current-episode observations only. Load coverage to include catalogue candidates.'));
    for(const group of W.utilityRows(own,{possible:previewMoveReady})){
     if(!group.rows.length)continue;const disclosure=el('details','lp-disclosure'),list=el('div','analytics-utility-chips');disclosure.append(el('summary','',group.title+' · '+group.rows.length+' options'),list);
     for(const r of group.rows){const chip=el('span','analytics-utility-chip',r.pokemon+' · '+r.name+' · '+(r.observed?'seen':'possible'));chip.dataset.evidence=r.observed?'seen':'possible';list.append(chip);}utilitySection.append(disclosure);
    }
    if(!utilitySection.querySelector('details'))utilitySection.append(el('p','small muted','No verified utility options in the available evidence.'));
    const planning=el('section','prep-preview-coverage');planning.append(el('h4','','Your planned six'),el('p','small muted',selected.length+'/6 selected · '+(selected.length?'Comparisons use your selected Pokémon.':'Comparisons currently use the full roster.')));
    const planRoster=el('div','prep-preview-roster');for(const m of ours){
     const picked=selected.includes(m.name),b=btn('',()=>{if(picked)selected=selected.filter(n=>n!==m.name);else if(selected.length<6)selected.push(m.name);updateSelection();},'prep-preview-target');
     b.setAttribute('aria-label',(picked?'Remove ':'Select ')+m.name+' for plan');b.setAttribute('aria-pressed',String(picked));b.disabled=!picked&&selected.length>=6;b.append(icon('taken',m.name),el('strong','',m.name));planRoster.append(b);
    }planning.append(planRoster);
    if(privateAllowed)planning.append(btn('Go to private notes and save',()=>{worksheetNotes.scrollIntoView({block:'center'});worksheetNotes.focus({preventScroll:true});}));
    else planning.append(el('small','muted','Comparison only. No private worksheet writes for another franchise.'));
    const damage=el('section','prep-preview-coverage');damage.dataset.prepDamageScenario='true';damage.append(el('h4','','Damage scenarios'),el('p','small muted','Champions stat-point, neutral single-hit baseline only. Enter an explicit fixed-power attack; No ability, item, field, variable-power, multi-hit or move-specific effects. Critical hits ignore negative attacking stages and positive defending stages. Not a league-validated damage calculator.'));
    const launch=btn(damageScenario.enabled?'Hide baseline':'Open fixed-power baseline',()=>{damageScenario.enabled=!damageScenario.enabled;previewPaint();});launch.setAttribute('aria-expanded',String(damageScenario.enabled));damage.append(launch);
    if(damageScenario.enabled){
     const controls=el('div','prep-preview-controls'),choose=(label,entries,value,change)=>{const n=el('select');for(const [v,t] of entries)n.append(new Option(t,String(v)));n.value=String(value);n.addEventListener('change',()=>{change(n.value);previewPaint();});controls.append(select(n,label));return n;};
     const number=(label,key,min,max)=>{const n=el('input');n.type='number';n.min=String(min);n.max=String(max);n.step='1';n.value=String(damageScenario[key]);n.addEventListener('change',()=>{if(n.value!==''&&n.checkValidity()){damageScenario[key]=Number(n.value);previewPaint();}else n.value=String(damageScenario[key]);});controls.append(select(n,label));};
     if(!own.some(m=>m.name===damageScenario.mon))damageScenario.mon=own[0]?.name??null;
     const oursMon=own.find(m=>m.name===damageScenario.mon),inbound=damageScenario.direction==='in',attacker=inbound?target:oursMon,defender=inbound?oursMon:target;
     choose('Damage direction',[['out','Your attack'],['in','Opponent attack']],damageScenario.direction,v=>{damageScenario.direction=v;damageScenario.type='';});
     choose('Your comparison Pokémon',own.map(m=>[m.name,m.name]),damageScenario.mon,v=>{damageScenario.mon=v;damageScenario.type='';});
     choose('Damage stat model',[['champions','Champions fixed 50'],['champions-level','Champions Level Clause Mod']],damageScenario.mode,v=>damageScenario.mode=v);
     if(damageScenario.mode==='champions-level')choose('Damage level',[[50,'50'],[100,'100']],damageScenario.level,v=>damageScenario.level=Number(v));
     if(!M.types.includes(damageScenario.type))damageScenario.type=M.normalizedTypes(attacker?.types)[0]||'Normal';
     choose('Attack type',M.types.map(t=>[t,t]),damageScenario.type,v=>damageScenario.type=v);
     choose('Attack category',[['physical','Physical'],['special','Special']],damageScenario.category,v=>damageScenario.category=v);
     number('Fixed base power','power',1,250);number('Attack SP','attackPoints',0,32);number('Defense SP','defensePoints',0,32);number('Defender HP SP','hpPoints',0,32);
     const natures=[[0.9,'Negative'],[1,'Neutral'],[1.1,'Positive']];
     choose('Attack nature',natures,damageScenario.attackNature,v=>damageScenario.attackNature=Number(v));
     choose('Defense nature',natures,damageScenario.defenseNature,v=>damageScenario.defenseNature=Number(v));
     const stages=Array.from({length:13},(_,i)=>[i-6,String(i-6)]);
     choose('Attack stage',stages,damageScenario.attackStage,v=>damageScenario.attackStage=Number(v));
     choose('Defense stage',stages,damageScenario.defenseStage,v=>damageScenario.defenseStage=Number(v));
     for(const [key,label] of [['critical','Critical hit'],['burn','Attacker burned']]){const b=btn(label,()=>{damageScenario[key]=!damageScenario[key];previewPaint();});b.setAttribute('aria-pressed',String(damageScenario[key]));controls.append(b);}
     damage.append(controls);
     const levelClause=damageScenario.mode==='champions-level',out=W.championsDamage({...damageScenario,attacker,defender,level:levelClause?damageScenario.level:50,levelClause},M);
     const result=el('div','prep-preview-damage-result');result.setAttribute('aria-live','polite');
     if(!out)result.append(el('p','small muted','Scenario unavailable: exact typing or required base stats are missing.'));
     else{
      result.append(el('strong','',attacker.name+' → '+defender.name),el('span','',out.min+'–'+out.max+' HP ('+out.minPercent.toFixed(1)+'–'+out.maxPercent.toFixed(1)+'%)'),el('small','muted',out.attack+' attack · '+out.defense+' defense · '+out.hp+' max HP · '+(out.stab?'STAB · ':'')+out.effectiveness+'× typing'),el('small','muted',out.koRolls+'/16 rolls reach full HP before unmodelled effects.'));
      const rolls=el('div','analytics-utility-chips');for(const r of out.rolls)rolls.append(el('span','analytics-utility-chip',String(r)));result.append(rolls);
     }damage.append(result);
    }
    const standard=btn('Open detailed standard Gen 9 sandbox',()=>activateSection('switch'));standard.disabled=!layout.some(x=>x.id==='switch'&&x.visible);damage.append(standard);
    previewBody.append(planning,summary,responses,coverage,speedSection,damage,utilitySection);
   };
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
  function updateSelection(){const started=performance.now();state.selections[selectionKey]=[...selected];if(privateAllowed)rememberDraft();plannerPaint();matrixPaint();speedPaint();utilityPaint();swPaint();previewPaint();if(measure)requestAnimationFrame(()=>{if(!valid()||run!==token||!ui.canAudit?.())return;const end=performance.now();selectionMeasurement={elapsedToNextFrameMs:Math.round(end-started),completedApiRequests:apiCount(started,end)};if(auditPanel.open)refreshAudit();});}
  plannerPaint();matrixPaint();speedPaint();utilityPaint();buildDefenders();fillAttack();layoutPaint();
  if(measure)requestAnimationFrame(()=>{if(!valid()||run!==token||!ui.canAudit?.())return;const end=performance.now(),start=data.prepAudit?.startedAt;readyMeasurement={matchupToNextFrameMs:Math.round(end-loadStarted),initialLoadToNextFrameMs:Number.isFinite(start)?Math.round(end-start):null,completedApiRequestsDuringMatchup:apiCount(loadStarted,end),completedApiRequestsSinceInitialRead:Number.isFinite(start)?apiCount(start,end):null};if(auditPanel.open)refreshAudit();});
 }
 your.addEventListener('change',()=>{fill(opp,your.value,opp.value);fillWeeks('');void load();});opp.addEventListener('change',()=>{fillWeeks(state.weeks[seasonId+'|'+opp.value]);void load();});weekSelect.addEventListener('change',()=>void load());layoutPaint();void load();
}
SBL.laminaPrep={render,cleanLayout,cleanPilotLayout};
})();
