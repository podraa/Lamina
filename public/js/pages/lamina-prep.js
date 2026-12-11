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
 const C=SBL.laminaCatalogue,M=SBL.matchups,I=SBL.matchupIntelligence;
 const shell=el('div','lp-pilot');root.append(shell);
 const teams=(data.rosters?.teams||[]).filter(t=>t.franchise?.participation==='participating'&&t.franchise.franchiseId);
 const rosterId=t=>t.franchise.franchiseId;
 const teamFor=id=>teams.find(t=>rosterId(t)===id);
 const myId=data.team?.activeFranchise?.franchiseId;
 const title=card('Match Prep',null);title.panel.classList.add('lp-match-header');
 const selects=el('div','lp-match-controls'),your=el('select'),opp=el('select');
 const select=(node,label)=>{node.setAttribute('aria-label',label);return append(el('label','txn-label',label),node);};
 function fill(node,exclude,chosen){node.replaceChildren();for(const t of teams.filter(t=>rosterId(t)!==exclude))node.append(new Option(t.franchiseName,rosterId(t)));if([...node.options].some(x=>x.value===chosen))node.value=chosen;}
 fill(your,null,state.your||myId);fill(opp,your.value,state.opponent);
 const swap=btn('Swap teams',()=>{const a=your.value,b=opp.value;if(!a||!b)return;your.value=b;fill(opp,b,a);void load();});
 const notebook=btn('Notebook',()=>{page='prep';layoutPaint();});
 selects.append(select(your,'Your team'),select(opp,'Opponent'),swap,notebook);title.panel.append(selects);shell.append(title.panel);
 if(teams.length<2){root.append(el('p','muted','At least two participating franchises are needed.'));return;}
 let layout=cleanPilotLayout(data.team?.preferences?.prepPilotLayout??state.pilotLayout??null),page=pages.some(p=>p[0]===state.page)?state.page:'overview',editing=false,token=0,dragId=null;
 // Use the saved widget order, page and width.
 const workspace=card('Your workspace',null);workspace.panel.classList.add('lp-workspace');
 const status=el('span','small muted'),edit=btn('Edit layout',()=>{editing=!editing;layoutPaint();}),tabs=el('nav','lp-pages'),editor=el('div','lp-editor'),grid=el('div','lp-widget-grid'),widgets=new Map();
 workspace.panel.append(append(el('div','lp-toolbar'),status,edit),tabs,editor);shell.append(workspace.panel,grid);
 const notePanel=notes();
 let revision=0;
 function saveLayout(){if(!valid())return;const v=++revision,payload=layout.map(x=>({...x}));status.textContent='Saving layout…';persist({prepPilotLayout:payload}).then(()=>{if(valid()&&v===revision)status.textContent='Layout saved';},()=>{if(valid()&&v===revision)status.textContent='Layout not synced';});}
 function changeLayout(next){layout=cleanPilotLayout(next);state.pilotLayout=layout;layoutPaint();saveLayout();}
 function layoutPaint(){
  state.page=page;tabs.replaceChildren();edit.textContent=editing?'Done editing':'Edit layout';edit.setAttribute('aria-pressed',String(editing));
  for(const [id,name] of pages){const b=btn(name,()=>{page=id;layoutPaint();},'section-tab');b.setAttribute('aria-pressed',String(page===id));tabs.append(b);}
  editor.hidden=!editing;editor.replaceChildren();
  if(editing){
   const preset=el('select');for(const [id,label] of [['standard','All tools'],['quick','Quick Prep'],['scouting','Scouting'],['planning','Team Planning']])preset.append(new Option(label,id));
   editor.append(append(el('div','lp-toolbar'),preset,btn('Apply preset',()=>{const sets={quick:['overview','speed','switch','notebook','checklist'],scouting:['overview','threats','matches','findings','notebook'],planning:['overview','planner','typechart','coverage','switch','speed','notebook','gameplan','checklist']};if(confirm('Replace the widget arrangement? Notes will not be deleted.'))changeLayout(cleanPilotLayout(null).filter(x=>preset.value==='standard'||sets[preset.value]?.includes(x.id)));})));
   const library=el('div','lp-library');for(const m of [...meta.values()].filter(m=>Pilot.ids.includes(m.id))){const selected=layout.some(w=>w.id===m.id),b=btn((selected?'✓ ':'+ ')+m.title,()=>changeLayout(selected?layout.filter(w=>w.id!==m.id):[...layout,{id:m.id,page,width:m.width}]),'lp-library-tile');b.setAttribute('aria-pressed',String(selected));library.append(b);}editor.append(library);
  }
  // Move existing widget nodes, preserving input values and event listeners.
  grid.replaceChildren();
  for(const w of layout.filter(x=>x.page===page)){
   const node=widgets.get(w.id);if(!node)continue;
   const wrap=el('section','lp-widget '+(w.width==='half'?'lp-half':'lp-full')),bar=el('div','lp-widget-bar');wrap.dataset.widget=w.id;
   const grip=el('span','lp-grip','⠿');grip.draggable=editing;grip.addEventListener('dragstart',e=>{dragId=w.id;e.dataTransfer.setData('text/plain',w.id);});
   wrap.addEventListener('dragover',e=>{if(editing&&dragId)e.preventDefault();});wrap.addEventListener('drop',e=>{if(!editing||!dragId)return;e.preventDefault();const from=layout.findIndex(x=>x.id===dragId),to=layout.findIndex(x=>x.id===w.id),next=[...layout];if(from>=0&&to>=0){next.splice(to,0,next.splice(from,1)[0]);changeLayout(next);}dragId=null;});
   bar.append(grip,el('strong','',meta.get(w.id).title));
   if(editing){
    const controls=el('div','lp-widget-actions'),p=el('select');for(const [id,name] of pages)p.append(new Option(name,id));p.value=w.page;p.setAttribute('aria-label','Move '+meta.get(w.id).title+' to page');
    p.addEventListener('change',()=>changeLayout(layout.map(x=>x.id===w.id?{...x,page:p.value}:x)));
    const move=n=>{const i=layout.findIndex(x=>x.id===w.id),j=i+n;if(j<0||j>=layout.length)return;const next=[...layout];[next[i],next[j]]=[next[j],next[i]];changeLayout(next);};
    controls.append(p,btn(w.width==='half'?'Full width':'Half width',()=>changeLayout(layout.map(x=>x.id===w.id?{...x,width:x.width==='half'?'full':'half'}:x))),btn('↑',()=>move(-1)),btn('↓',()=>move(1)),btn('Remove',()=>changeLayout(layout.filter(x=>x.id!==w.id))));bar.append(controls);
   }
   if(editing)wrap.append(bar);wrap.append(node);grid.append(wrap);
  }
  if(!grid.children.length)grid.append(el('p','lp-empty','No tools on this page. Use Edit layout to add or move tools.'));
 }
 const perf=data.performance?.season?.id===data.rosters?.season?.id?data.performance:null;
 const evidence=new Map((perf?.pokemon||[]).map(x=>[x.franchiseId+'|'+C.key(x.species),x]));
 const stat=(id,name)=>evidence.get(id+'|'+C.key(name))||{};
 const scoutFor=(id,formId)=>SBL.laminaScouting.summarize(perf,id,formId);
 async function movesFor(mon,version){
  if(mon.moveEvidenceStatus==='available'||mon.moveEvidenceStatus==='unavailable')return mon.candidateMoves;
  if(mon.movePending)return mon.movePending;
  mon.movePending=C.moveEvidence(mon,version).then(evidence=>{mon.moveEvidenceStatus=evidence.status;mon.candidateMoves=evidence.moves;return evidence.moves;}).finally(()=>{mon.movePending=null;});
  return mon.movePending;
 }
 async function load(){
  const run=++token;document.querySelectorAll('dialog.lp-dossier[open]').forEach(d=>d.close());state.your=your.value;state.opponent=opp.value;status.textContent='Loading matchup…';widgets.clear();grid.replaceChildren(el('p','lp-empty','Loading matchup…'));
  const left=teamFor(your.value),right=teamFor(opp.value);if(!left||!right)return;
  let profiles;try{profiles=await C.profiles([...left.pokemon,...right.pokemon].map(m=>m.name));}catch{profiles={version:null,entries:new Map()};}
  if(run!==token||!valid())return;
  const build=t=>t.pokemon.map(m=>{const profile=profiles.entries.get(C.key(m.name))||null,u=stat(rosterId(t),m.name);return {species:m.name,name:m.name,profile,scout:scoutFor(rosterId(t),u.formId||null),types:profile?.types||[],stats:profile?.stats||{},usage:{appearances:u.games||0,kills:u.kills||0,gameSets:[]},observedMoves:(u.observedMoves||[]).map(m=>m.name),observations:u.observedMoves||[],candidateMoves:[],record:u};});
  const ours=build(left),theirs=build(right),selectionKey=rosterId(left)+'|'+rosterId(right);
  state.selections??={};let selected=(state.selections[selectionKey]||[]).filter(n=>ours.some(m=>m.name===n)).slice(0,6);
  const active=()=>ours.filter(m=>selected.includes(m.name)),selectedOrAll=()=>selected.length?active():ours;
  widgets.clear();
  const tracking=SBL.laminaPrepItems.create({leagueId:data.team.league.leagueId,seasonId:data.team.season?.id,opponentId:rosterId(right),opponentName:right.franchiseName,valid:()=>run===token&&valid(),el,append,card,btn,request});
  const personal=card('Prep Notebook','Private notes, matchup tasks, findings and game plan.');personal.panel.append(notePanel);for(const [id,type] of [['checklist','task'],['findings','finding'],['gameplan','plan']]){const box=el('details','lp-disclosure');box.append(el('summary','',meta.get(id).title),tracking.panel(type));personal.panel.append(box);}widgets.set('notebook',personal.panel);
  void tracking.load();status.textContent=profiles.version?'Catalogue '+profiles.version:'Catalogue unavailable';
  const set=(id,p)=>widgets.set(id,p.panel);
  const panel=(id,desc)=>card(meta.get(id).title,desc);
  const types=m=>m.types.join(' / ')||'Unknown typing';
  const typePills=m=>{const node=el('span','lp-types');for(const t of m.types){const pill=el('span','lp-type',t);pill.dataset.type=t.toLowerCase();node.append(pill);}if(!node.children.length)node.append(el('small','muted','Unknown'));return node;};
  const ratio=n=>n===null?'?':n+'×';
  const monButton=(m,action)=>{const b=btn('',action,'lp-mon');b.append(icon('taken',m.name),el('strong','',m.name),typePills(m));return b;};
  function dossier(m){
   const d=el('dialog','lamina-mon-picker lp-dossier'),head=el('div','lp-toolbar'),body=el('div');head.append(el('h3','',m.name),btn('Close',()=>d.close()));body.append(selectedInfo(m));d.append(head,body);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
   const loadBtn=btn('Show catalogued moves',async e=>{const button=e.currentTarget;button.disabled=true;const moves=await movesFor(m,profiles.version);if(!d.open||run!==token||!valid())return;body.append(el('p','small muted',moves.length?'Catalogue candidates, not confirmed current-format legality: '+moves.map(x=>x.name).join(', '):m.moveEvidenceStatus==='request_failed'?'Move request failed. Try again.':'Exact-form learnset unavailable.'));if(m.moveEvidenceStatus==='request_failed')button.disabled=false;});body.append(loadBtn,btn('Save scouting finding',()=>tracking.addFinding(m.name+': '+(m.observations.length?m.observations.map(x=>x.name+' ('+x.games+' games)').join(', '):'No observed moves recorded.'),'overview')));
  }
  function selectedInfo(m){
   const box=el('div','lp-dossier-info'),hero=el('div','lp-dossier-hero');hero.append(icon('taken',m.name),append(el('div'),el('h3','',m.name),typePills(m),el('p','small muted',m.profile?.abilities?.length?'Possible catalogue abilities: '+m.profile.abilities.join(' · '):'Catalogue abilities unavailable')));box.append(hero);
   const metrics=el('div','lp-usage-metrics');for(const [label,value] of [['Brought',m.record.games],['KOs',m.record.kills],['Deaths',m.record.deaths]])metrics.append(append(el('div'),el('strong','',value??'Unknown'),el('small','muted',label)));box.append(metrics);
   if(m.profile){const stats=el('div','lp-stat-bars');for(const [key,label] of [['hp','HP'],['atk','Attack'],['def','Defense'],['spa','Sp. Atk'],['spd','Sp. Def'],['spe','Speed']]){const value=m.stats[key],bar=el('span','lp-stat-track'),fill=el('span');fill.style.width=Math.min(100,Math.max(0,(value||0)/200*100))+'%';bar.append(fill);stats.append(append(el('div','lp-stat-row'),el('span','',label),bar,el('strong','',value??'?')));}box.append(stats);}
   const obs=el('div','lp-observations');for(const v of m.observations)obs.append(el('span','lp-chip',v.name+' · '+v.games+' games'));if(!obs.children.length)obs.append(el('span','small muted','No observed moves recorded.'));if(m.scout.available)SBL.laminaScouting.render(box,m.scout,{el,append});else box.append(el('h4','','Observed moves'),obs);return box;
  }
  const overview=panel('overview','Choose your six directly on the roster. Open a Pokémon for scouting details.');
  const sides=el('div','lp-team-sides'),selectionStrip=el('div','lp-selection-strip'),pickedCount=el('strong',''),picks=el('div','lp-sprite-grid'),enemyTiles=el('div','lp-sprite-grid');
  const pickReset=btn('Clear',()=>{selected=[];updateSelection();});
  function plannerPaint(){
   pickedCount.textContent=selected.length+'/6 selected';selectionStrip.replaceChildren();
   for(let i=0;i<6;i++){const m=ours.find(x=>x.name===selected[i]),slot=el('div','lp-selection-slot');if(m){slot.append(icon('taken',m.name),el('small','',m.name));}else slot.append(el('span','',String(i+1)),el('small','muted','Empty'));selectionStrip.append(slot);}
   picks.replaceChildren();for(const m of ours){const wrap=el('div','lp-roster-tile'),b=monButton(m,()=>{if(selected.includes(m.name))selected=selected.filter(n=>n!==m.name);else if(selected.length<6)selected.push(m.name);updateSelection();});b.setAttribute('aria-pressed',String(selected.includes(m.name)));b.disabled=selected.length===6&&!selected.includes(m.name);wrap.append(b,btn('Details',()=>dossier(m),'lp-detail-link'));picks.append(wrap);}
  }
  for(const m of theirs)enemyTiles.append(monButton(m,()=>dossier(m)));
  const yours=el('section','lp-team-side'),enemy=el('section','lp-team-side');
  yours.append(append(el('div','lp-side-head'),el('h3','',left.franchiseName),pickedCount),picks);
  enemy.append(append(el('div','lp-side-head'),el('h3','',right.franchiseName),el('small','muted',theirs.length+' Pokémon')),enemyTiles);
  sides.append(yours,enemy);
  const saveSix=btn('Save six to game plan',()=>{if(selected.length!==6){status.textContent='Choose six Pokémon before saving your plan.';return;}void tracking.addPlan('Selected six: '+selected.join(', '),'planner');});
  overview.panel.append(selectionStrip,append(el('div','lp-toolbar'),el('small','muted','Analysis uses your selection, or the full roster until you choose.'),pickReset,saveSix),sides);set('overview',overview);
  const threat=panel('threats','Threats are assessed against your current selection. Speed, counterplay and damage breadth matter; usage is separate.');
  const threatTools=el('div','lp-toolbar'),search=el('input'),sort=el('select'),tiles=el('div','lp-sprite-grid'),detail=el('div','lp-threat-detail');search.type='search';search.placeholder='Find Pokémon or type';search.setAttribute('aria-label','Find opponent');for(const [v,t] of [['pressure','Matchup pressure'],['games','Bring count'],['kos','KOs']])sort.append(new Option(t,v));
  let focus=null,intel=null,loadedAll=false;
  const loadAll=btn('Assess all threats',async e=>{const b=e.currentTarget;b.disabled=true;try{const pending=[...theirs,...selectedOrAll()];for(let i=0;i<pending.length;i+=4){await Promise.all(pending.slice(i,i+4).map(m=>movesFor(m,profiles.version)));if(run!==token||!valid())return;}if(run!==token||!valid())return;loadedAll=theirs.every(m=>m.moveEvidenceStatus!=='request_failed');threatPaint();}finally{b.disabled=false;}});
  threatTools.append(search,sort,loadAll);threat.panel.append(threatTools,tiles,detail);set('threats',threat);
  function threatPaint(){
   intel=I.evaluate({your:ours,opponent:theirs,selected:selectedOrAll().map(m=>m.name),games:(perf?.history||[]).filter(g=>g.franchiseIds?.includes(rosterId(right))).length});
   tiles.replaceChildren();const q=search.value.toLowerCase(),rows=intel.threats.filter(x=>(x.enemy.name+' '+types(x.enemy)).toLowerCase().includes(q));rows.sort((a,b)=>sort.value==='games'?(b.enemy.record.games||0)-(a.enemy.record.games||0):sort.value==='kos'?(b.enemy.record.kills||0)-(a.enemy.record.kills||0):(b.assessment.score??-1)-(a.assessment.score??-1));
   for(const x of rows){const b=monButton(x.enemy,async()=>{focus=x.enemy;threatPaint();const m=focus;await movesFor(m,profiles.version);const pending=selectedOrAll().filter(a=>!['available','unavailable'].includes(a.moveEvidenceStatus));for(let i=0;i<pending.length;i+=4){await Promise.all(pending.slice(i,i+4).map(a=>movesFor(a,profiles.version)));if(run!==token||!valid())return;}if(run===token&&valid())threatPaint();});b.setAttribute('aria-pressed',String(focus===x.enemy));const a=x.assessment,m=a.metrics;b.dataset.pressure=a.level;b.append(el('span','lp-pressure',a.level==='high'?'High threat':a.level==='medium'?'Moderate':a.level==='low'?'Limited pressure':'Unassessed'));const counts=el('div','lp-threat-counts');for(const [label,n,known] of [['At risk',m.threatened,m.incomingKnown],['Faster',m.outspeeds,m.speedKnown],['Answers',m.answers,a.score===null?null:m.total]])counts.append(append(el('span'),el('strong','',known===m.total&&m.total?n+'/'+m.total:'?'),el('small','muted',label)));b.append(counts);const other=a.roles.filter(role=>role.kind!=='Offensive');if(other.length)b.append(el('small','lp-threat-role',other.map(r=>r.kind+(r.moves.length&&!r.observed.length?'?':'')).join(' · ')));tiles.append(b);}
   detail.replaceChildren();const t=intel.threats.find(x=>x.enemy===focus);if(!t){detail.append(el('p','lp-empty','Select an opponent to reveal its scouting dossier and matchup options.'));return;}
   const a=t.assessment,m=a.metrics,assessment=el('section','lp-threat-assessment');assessment.dataset.pressure=a.level;
   assessment.append(el('h3','',a.label),el('p','small muted',a.reason),el('p','small muted',m.total+' Pokémon assessed against a neutral level-100 baseline (31 IV, 0 EV, no items, abilities, boosts or priority assumed). Threat estimates are hypothetical, not verified sets or safe switches.'));
   if(a.components){const bars=el('div','lp-threat-factors');for(const [key,label,weight] of [['damage','Mean incoming damage',30],['breadth','Matchup breadth',25],['counterplay','Limited counterplay',25],['speed','Speed advantage',20]]){const track=el('span','lp-stat-track'),fill=el('span');fill.style.width=a.components[key]+'%';track.append(fill);bars.append(append(el('div','lp-threat-factor'),el('span','',label+' ('+weight+'%)'),track,el('strong','',String(a.components[key]))));}assessment.append(bars,el('p','small muted',m.direct+' low-incoming / meaningful-outgoing options; '+m.revenge+' faster strong-hit options (may overlap). Faster hits are not guaranteed revenge kills. High requires at least half the team threatened and at most one third with a potential answer.'));}
   const roles=el('div','lp-threat-roles');for(const role of a.roles){const text=role.moves.length?(role.observed.length?'Observed: '+role.observed.join(', '):'Catalogue possibilities only')+(role.moves.some(x=>!role.observed.includes(x))?'; candidates: '+role.moves.filter(x=>!role.observed.includes(x)).join(', '):''):role.kind==='Defensive'?'At least two thirds of assessed Pokémon have limited baseline damage against it.':role.kind==='Speed'?'Faster than at least two thirds at equal investment.':'Meaningful damage against at least half of the team.';roles.append(append(el('div'),el('strong','',role.kind),el('p','small muted',text)));}if(roles.children.length)assessment.append(el('h4','','Threat profiles'),roles);
   assessment.append(el('p','small muted',t.scouting.games?t.scouting.confidence+' · '+t.scouting.games+' replay(s) · '+t.confirmed.length+' threatening matchups with observed moves':'No replay sample. Scouting confidence does not change threat score.'));
   if(t.enemy.moveEvidenceStatus==='request_failed')assessment.append(el('p','small muted','Move request failed; select to retry.'));
   detail.append(selectedInfo(t.enemy),assessment,btn('Save threat finding',()=>tracking.addFinding(t.enemy.name+': '+a.label+'; '+a.reason+'; '+t.pairs.filter(x=>x.best).map(x=>x.ally.name+' - '+x.best.name+' ('+x.best.evidence+' baseline)').join('; '),'threats')));
   const answers=el('div','lp-answer-grid');for(const p of t.pairs){const option=a.options.find(x=>x.ally===p.ally),own=option?.own??I.pair(p.ally,t.enemy),comparison=I.assessOptions(own,p),line=el('div','lp-answer-card');line.dataset.tone=comparison.tone;line.append(icon('taken',p.ally.name),el('strong','',p.ally.name),el('span','lp-pressure',comparison.label),el('small','muted',p.best?p.best.name+' · ~'+p.estimatedPercent+'% incoming · '+p.best.evidence:p.maxMultiplier!=null?ratio(p.maxMultiplier)+' typing only':'Incoming unassessed'),el('small','muted',own.best?own.best.name+' · ~'+own.estimatedPercent+'% outgoing':'Outgoing unassessed'));if(option?.direct)line.append(el('small','lp-threat-role','Potential direct answer'));if(option?.revenge)line.append(el('small','lp-threat-role','Faster strong-hit option'));answers.append(line);}detail.append(el('h4','','Matchup options'),answers);
  }
  search.addEventListener('input',threatPaint);sort.addEventListener('change',threatPaint);
  function matrix(headers,rows){const wrap=el('div','lp-matrix-scroll'),table=el('table','lp-matrix'),head=el('thead'),hr=el('tr');hr.append(el('th','',''));for(const h of headers){const th=el('th');if(typeof h==='string')th.textContent=h;else th.append(icon('taken',h.name),el('span','',h.name));hr.append(th);}head.append(hr);table.append(head);const body=el('tbody');for(const [label,values] of rows){const tr=el('tr'),th=el('th');if(typeof label==='string')th.textContent=label;else th.append(icon('taken',label.name),el('span','',label.name));tr.append(th);for(const val of values){const td=el('td','lp-cell '+(val.tone||''),val.text);if(val.title)td.title=val.title;tr.append(td);}body.append(tr);}table.append(body);wrap.append(table);return wrap;}
  const cell=n=>({text:ratio(n),tone:n===null?'unknown':n===0?'immune':n>1?'weak':n<1?'resist':''});
  const chart=panel('typechart','Choose a side to see weaknesses, resistances and immunities.'),chartBody=el('div'),chartSide=el('select');
  chartSide.append(new Option('Your selection','ours'),new Option('Opponent roster','theirs'));chartSide.addEventListener('change',matrixPaint);chart.panel.append(chartSide,chartBody);set('typechart',chart);
  const coverage=panel('coverage','Choose one attacker. Explore its meaningful damage options across the opposing roster.'),coverageBody=el('div'),coverageStatus=el('p','small muted','Choose an attacker to assess coverage.'),coverageMon=el('select');
  const covControls=el('div','lp-toolbar'),coverageSide=el('select');coverageSide.append(new Option('Your team','ours'),new Option('Opponent','theirs'));covControls.append(select(coverageSide,'Attacking side'),select(coverageMon,'Pokémon'));
  let coverageRun=0;
  function fillCoverage(){const prior=coverageMon.value;coverageMon.replaceChildren();for(const m of coverageSide.value==='ours'?selectedOrAll():theirs)coverageMon.append(new Option(m.name,m.name));if([...coverageMon.options].some(x=>x.value===prior))coverageMon.value=prior;}
  function coveragePaint(){const a=(coverageSide.value==='ours'?ours:theirs).find(m=>m.name===coverageMon.value),targets=coverageSide.value==='ours'?theirs:selectedOrAll();coverageBody.replaceChildren();if(!a)return;
   if(a.moveEvidenceStatus!=='available'){coverageStatus.textContent=a.moveEvidenceStatus==='request_failed'?'Move request failed. Retry.':'Select Analyse coverage to load moves.';return;}
   const model=Pilot.coverage(a,targets,I,M.types);coverageStatus.textContent='Neutral uninvested baseline, not confirmed move legality or set. Conditional and unsupported options are not scored.';
   const summary=el('div','lp-coverage-summary');summary.append(icon('taken',a.name),append(el('div'),el('h3','',a.name),typePills(a)),append(el('div'),el('strong','',model.count+'/'+targets.length),el('small','muted','Opponents with meaningful 2×+ coverage')),append(el('div'),el('small','muted','Up to four attacking types'),el('strong','',model.best.map(x=>x.type).join(' · ')||'None established')));coverageBody.append(summary);
   const map=el('div','lp-coverage-map'),typeGrid=el('div','lp-type-grid'),targetGrid=el('div','lp-coverage-targets');
   for(const row of model.rows){const b=btn('',()=>{const d=el('dialog','lamina-mon-picker lp-dossier'),h=append(el('div','lp-toolbar'),el('h3','',row.type+' moves'),btn('Close',()=>d.close()));d.append(h);for(const m of row.moves)d.append(append(el('div','lp-detail-row'),el('strong','',m.name),el('small','muted',m.category+' · '+(m.power||'Variable')+' BP · '+(m.evidence||'Catalogue candidate'))));if(!row.moves.length)d.append(el('p','muted','No screened damaging candidate.'));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();},'lp-coverage-type');b.dataset.tone=row.hits.length?'edge':row.advantage||row.moves.length?'caution':'unknown';b.append(el('strong','',row.type),el('small','',row.hits.length?row.hits.length+' meaningful':row.advantage?row.advantage+' type edges':row.moves.length?'Candidate':'No candidate'));typeGrid.append(b);}
   for(const p of model.pairs){const b=monButton(p.mon,()=>dossier(p.mon));b.dataset.pressure=p.estimatedPercent===null?'unknown':p.estimatedPercent>=45?'low':p.estimatedPercent>=20?'medium':'high';b.append(el('strong','lp-coverage-value',p.estimatedPercent===null?'?':'~'+p.estimatedPercent+'%'),el('small','muted',p.best?p.best.name+' · '+p.best.evidence:'Damage unassessed'));targetGrid.append(b);}
   map.append(append(el('section'),el('h4','','Attacking type map'),typeGrid),append(el('section'),el('h4','','Opponent pressure'),targetGrid));coverageBody.append(map);
  }
  const loadCoverage=btn('Analyse coverage',()=>void analyseCoverage());
  async function analyseCoverage(){const b=loadCoverage,n=++coverageRun,a=(coverageSide.value==='ours'?ours:theirs).find(m=>m.name===coverageMon.value);if(!a)return;b.disabled=true;coverageStatus.textContent='Loading move evidence…';try{await movesFor(a,profiles.version);if(run===token&&valid()&&n===coverageRun)coveragePaint();}finally{if(n===coverageRun)b.disabled=false;}}
  coverageSide.addEventListener('change',()=>{fillCoverage();coveragePaint();void analyseCoverage();});coverageMon.addEventListener('change',()=>{coveragePaint();void analyseCoverage();});
  coverage.panel.append(covControls,loadCoverage,coverageStatus,coverageBody);set('coverage',coverage);
  function matrixPaint(){const a=chartSide.value==='ours'?selectedOrAll():theirs;chartBody.replaceChildren(matrix(a,M.types.map(t=>[t,a.map(m=>cell(M.defense(t,m.types)))])));fillCoverage();coveragePaint();}
  const speed=panel('speed','Compare selected Pokémon against every opponent. Positive nature, 252 Speed EVs by default; change the scenario independently for each side.');
  const speedTools=el('div','lp-speed-controls'),speedBody=el('div'),speedSelection=btn('Select comparison Pokémon',()=>openMonPicker({title:'Speed comparison rows',candidates:ours.map(m=>m.name),selected:speedNames??selectedOrAll().map(m=>m.name),multiple:true,onApply:v=>{speedNames=v;speedPaint();}}));
  let speedNames=null,mods=[{ev:252,nature:1.1},{ev:252,nature:1.1}],trick=false;
  for(let i=0;i<2;i++){const group=el('div','lp-speed-side');group.append(el('strong','',i?'Opponent side':'Your side'));for(const [k,label] of [['tailwind','Tailwind'],['paralysis','Paralysis'],['scarf','Choice Scarf'],['webs','Webs']]){const b=btn(label,()=>{mods[i][k]=!mods[i][k];b.setAttribute('aria-pressed',String(!!mods[i][k]));speedPaint();});b.setAttribute('aria-pressed','false');group.append(b);}const stage=el('select');for(let n=-6;n<=6;n++)stage.append(new Option(n>0?'+'+n:String(n),String(n)));stage.value='0';stage.setAttribute('aria-label','Speed stage');stage.addEventListener('change',()=>{mods[i].stage=Number(stage.value);speedPaint();});const ev=el('input');ev.type='number';ev.min='0';ev.max='252';ev.step='4';ev.value='252';ev.setAttribute('aria-label','Speed EVs');ev.addEventListener('input',()=>{if(ev.value!==''&&ev.checkValidity()){mods[i].ev=Number(ev.value);speedPaint();}});const nat=el('select');for(const [v,t] of [[0.9,'Negative nature'],[1,'Neutral nature'],[1.1,'Positive nature']])nat.append(new Option(t,String(v)));nat.value='1.1';nat.addEventListener('change',()=>{mods[i].nature=Number(nat.value);speedPaint();});group.append(stage,select(ev,'Speed EVs'),nat);speedTools.append(group);}
  const tr=btn('Trick Room',()=>{trick=!trick;tr.setAttribute('aria-pressed',String(trick));speedPaint();});
  function speedValue(m,i,ev=mods[i].ev){if(!m.stats.spe)return null;const ability=m.profile?.abilities?.length===1?m.profile.abilities[0]:null;if(mods[i].webs&&!m.types.includes('Flying')&&!ability&&m.profile?.abilities?.includes('Levitate'))return null;return M.applySpeedModifiers(C.speed(m.stats.spe,{ev,nature:mods[i].nature}),{types:m.types,ability},mods[i]);}
  const solverOwn=el('select'),solverEnemy=el('select'),solverResult=el('div','lp-speed-result');for(const m of ours)solverOwn.append(new Option(m.name,m.name));for(const m of theirs)solverEnemy.append(new Option(m.name,m.name));
  function speedPaint(){
   const a=ours.find(m=>m.name===solverOwn.value),b=theirs.find(m=>m.name===solverEnemy.value),target=b?speedValue(b,1):null,result=a&&Pilot.minimumSpeedEV(ev=>speedValue(a,0,ev),target,trick);
   solverResult.textContent=!a||!b||target===null?'Speed unavailable':result?result.ev+' Speed EVs to move first ('+result.speed+' vs '+target+')':'Cannot move first with 0–252 EVs in this scenario';
   const rows=ours.filter(m=>(speedNames??selectedOrAll().map(x=>x.name)).includes(m.name)),all=[...rows.map(m=>({m,i:0,v:speedValue(m,0)})),...theirs.map(m=>({m,i:1,v:speedValue(m,1)}))].sort((a,b)=>a.v===null?1:b.v===null?-1:trick?a.v-b.v:b.v-a.v),max=Math.max(1,...all.map(x=>x.v||0)),ladder=el('div','lp-speed-ladder');
   for(const x of all){const bar=el('span','lp-speed-track'),fill=el('span');fill.style.width=(x.v===null?0:x.v/max*100)+'%';bar.append(fill);const row=append(el('div','lp-speed-row'),icon('taken',x.m.name),append(el('div'),el('strong','',x.m.name),el('small','muted',x.i?'Opponent':'Your team')),bar,el('strong','',x.v??'?'));row.dataset.side=String(x.i);ladder.append(row);}
   const detail=el('details','lp-disclosure');detail.append(el('summary','','Compare every pair'),matrix(theirs,rows.map(m=>[m,theirs.map(o=>{const a=speedValue(m,0),b=speedValue(o,1);return {text:a===null||b===null?'?':a+' / '+b,tone:a===null||b===null?'unknown':a===b?'':(trick?a<b:a>b)?'resist':'weak'};})])));speedBody.replaceChildren(ladder,detail);
  }
  solverOwn.addEventListener('change',speedPaint);solverEnemy.addEventListener('change',speedPaint);
  speed.panel.append(append(el('div','lp-toolbar'),speedSelection,tr),speedTools,append(el('div','lp-speed-solver'),select(solverOwn,'Your Pokémon'),select(solverEnemy,'Target'),solverResult),speedBody,el('p','small muted','Level 100, 31 IVs. Explicit speed modifiers only; unknown Levitate choice under Webs remains unassessed.'));set('speed',speed);
  const sw=panel('switch','Standard Gen 9 damage scenarios using the shared Smogon calculation engine and exact D1 catalogue. Select abilities, items and field conditions explicitly.');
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
  const reflect=check('Reflect'),screen=check('Light Screen'),veil=check('Aurora Veil'),gravity=check('Gravity'),crit=check('Critical hit'),activeAbility=check('Attacker conditional ability active'),rocks=check('Stealth Rock'),spikes=number(0,0,3);
  const attackMon=()=> (reverse?ours:theirs).find(m=>m.name===atk.value);
  const targets=()=>reverse?theirs:selectedOrAll();
  const fillAbility=(node,m,previous='')=>{node.replaceChildren();for(const a of m?.profile?.abilities||[])node.append(new Option(a,a));if(!node.options.length)node.append(new Option('Ability unavailable',''));if([...node.options].some(x=>x.value===previous))node.value=previous;};
  const resultStatus=el('p','small muted','Choose a move and calculate.'),calculate=btn('Calculate matchup',()=>void runCalculation(),'primary-action');
  function invalidate(){calcToken++;calculate.disabled=!mv.value||!profiles.version;swBody.replaceChildren();resultStatus.textContent=mv.value?'Scenario changed. Calculate to update.':'Choose a supported move.';}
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
   const nextRows=(await movesFor(attacker,profiles.version)).filter(m=>['physical','special'].includes(String(m.category).toLowerCase())&&(!/mega[- ]?z$/i.test(attacker.name)||attacker.observedMoves.some(n=>I.id(n)===I.id(m.name))));
   if(n!==moveToken||run!==token||!valid())return;moveRows=nextRows;mv.replaceChildren(new Option(moveRows.length?'Choose a damaging move':'Exact-form learnset unavailable',''));
   for(const m of moveRows)mv.append(new Option(m.name+' · '+m.type+' · '+(m.power||'Variable')+' BP',m.id));invalidate();
  }
  async function runCalculation(){
   const a=attackMon(),move=moveRows.find(x=>x.id===mv.value);if(!a||!move)return;
   const numeric=[off,offBoost,level,attHP,spikes,...defenderRows.flatMap(r=>[r.defEV,r.hpEV,r.boost,r.currentHP])];
   if(numeric.some(n=>n.value===''||!n.checkValidity())||(hits.value!==''&&!hits.checkValidity())){resultStatus.textContent='Check EVs, level and stage inputs.';return;}
   const physical=String(move.category).toLowerCase()==='physical',attackStat=physical?'atk':'spa',defStat=physical?'def':'spd';
   const scenario={generation:9,catalogueVersion:profiles.version,attacker:{name:a.name,level:Number(level.value),ability:ability.value,item:item.value.trim(),nature:nature.value,status:attackerStatus.value,abilityOn:activeAbility.node.checked,hpPercent:Number(attHP.value),evs:{[attackStat]:Number(off.value)},boosts:{[attackStat]:Number(offBoost.value)}},
    move:{id:move.id,critical:crit.node.checked,...(hits.value!==''?{hits:Number(hits.value)}:{})},
    defenders:defenderRows.map(r=>({name:r.mon.name,level:Number(level.value),ability:r.ability.value,item:r.item.value.trim(),nature:r.nature.value,status:r.status.value,abilityOn:r.abilityOn.checked,hpPercent:Number(r.currentHP.value),evs:{[defStat]:Number(r.defEV.value),hp:Number(r.hpEV.value)},boosts:{[defStat]:Number(r.boost.value)}})),
    field:{weather:weather.value,terrain:terrain.value,gravity:gravity.node.checked,defenderSide:{reflect:reflect.node.checked,lightScreen:screen.node.checked,auroraVeil:veil.node.checked,stealthRock:rocks.node.checked,spikes:Number(spikes.value)}}};
   const n=++calcToken;calculate.disabled=true;resultStatus.textContent='Calculating explicit battle scenarios…';swBody.replaceChildren();
   try{const r=await C.calculateDamage(scenario);if(n!==calcToken||run!==token||!valid())return;if(r.catalogueVersion!==profiles.version)throw Error('Catalogue changed; refresh');
    for(const row of r.rows){const item=el('div','lp-damage-card');item.append(icon('taken',row.defender),el('strong','',row.defender));if(row.available){const bar=el('div','lp-damage-track'),range=el('span');range.style.left=Math.max(0,Math.min(100,row.minPercent))+'%';range.style.width=Math.max(0,Math.min(100,row.maxPercent)-Math.min(100,row.minPercent))+'%';bar.append(range);item.dataset.pressure=row.maxPercent>=100?'high':row.maxPercent>=50?'medium':'low';item.append(el('strong','lp-coverage-value',row.minPercent.toFixed(1)+'–'+row.maxPercent.toFixed(1)+'%'),bar,el('small','muted',row.min+'–'+row.max+' HP'+(row.hits>1?' · '+row.hits+' hits':'')));}else item.append(el('small','muted',row.error));swBody.append(item);}
    resultStatus.textContent='Calculated · '+r.mechanicsVersion+' · '+r.rows.filter(x=>x.available).length+'/'+r.rows.length+' supported defenders';
   }catch(e){if(n===calcToken&&valid())resultStatus.textContent=e.message;}finally{if(n===calcToken&&valid())calculate.disabled=false;}
  }
  atk.addEventListener('change',()=>void loadMoves());swControls.addEventListener('input',invalidate);swControls.addEventListener('change',invalidate);defenders.addEventListener('input',invalidate);defenders.addEventListener('change',invalidate);
  swControls.append(labelInput('Attacker Pokémon',atk),labelInput('Damaging move',mv),labelInput('Attacker ability',ability),labelInput('Attacker item',item),labelInput('Attacker nature',nature),labelInput('Offensive EVs',off));const advanced=el('details','lp-disclosure'),advancedFields=el('div','lp-switch-controls');advancedFields.append(labelInput('Attacker status',attackerStatus),labelInput('Offensive stage',offBoost),labelInput('Level (both sides)',level),labelInput('Attacker current HP %',attHP),labelInput('Hit count (optional)',hits),labelInput('Weather',weather),labelInput('Terrain',terrain),labelInput('Spikes layers',spikes),activeAbility.label,crit.label,reflect.label,screen.label,veil.label,gravity.label,rocks.label);advanced.append(el('summary','','Advanced battle conditions'),advancedFields);advanced.addEventListener('input',invalidate);advanced.addEventListener('change',invalidate);
  const defenderSetup=el('details','lp-disclosure');defenderSetup.append(el('summary','','Edit individual defender scenarios'),defenders);sw.panel.append(swapRole,swControls,advanced,defenderSetup,calculate,resultStatus,swBody,el('p','small muted','Explicit standard Gen 9 scenarios, 31 IVs by default. Displayed damage excludes entry hazard chip; catalogue move evidence does not guarantee league-format legality. Unsupported custom forms or changed mechanics are not substituted.'));set('switch',sw);
  function swPaint(){buildDefenders();}
  const matches=card('Opponent replays','Attributed current-season replay history for the selected opponent.');
  const games=(perf?.history||[]).filter(g=>g.franchiseIds?.includes(rosterId(right))).slice().sort((a,b)=>String(b.week).localeCompare(String(a.week),undefined,{numeric:true}));
  const lineupByGame=new Map((perf?.scoutingGames||[]).map(g=>[g.id,g.lineups.find(x=>x.franchiseId===rosterId(right))]));
  for(const g of games){const id=g.replayId||g.id;if(!id||!/^[a-z0-9-]+$/i.test(id))continue;const row=el('div','analytics-lineup-row'),lineup=lineupByGame.get(id);row.append(append(el('div','lp-detail-row'),el('span','',g.week+' · '+g.teams.join(' vs ')),el('span','small muted',g.winner?'Winner: '+g.winner:'Winner unverified'),link('Watch replay','https://replay.pokemonshowdown.com/'+id)));if(lineup){const sprites=el('div','analytics-lineup-sprites');for(const mon of lineup.records){const tile=el('div','analytics-lineup-mon');tile.append(icon('taken',mon.species),el('small','',mon.species),el('small','muted',mon.entered?'Entered':'Brought, not entered'));sprites.append(tile);}row.append(sprites);if(!lineup.previewComplete)row.append(el('p','small muted','Incomplete lineup evidence.'));}else row.append(el('p','small muted','Lineup evidence unavailable.'));matches.panel.append(row);}
  if(!games.length)matches.panel.append(el('p','small muted','No attributed replay history available.'));const history=el('details','lp-disclosure');history.append(el('summary','','Opponent replay history'),matches.panel);overview.panel.append(history);
  function updateSelection(){state.selections[selectionKey]=[...selected];plannerPaint();threatPaint();matrixPaint();speedPaint();swPaint();}
  plannerPaint();threatPaint();matrixPaint();speedPaint();buildDefenders();fillAttack();layoutPaint();
 }
 your.addEventListener('change',()=>{fill(opp,your.value,opp.value);void load();});opp.addEventListener('change',()=>void load());layoutPaint();void load();
}
SBL.laminaPrep={render,cleanLayout,cleanPilotLayout};
})();
