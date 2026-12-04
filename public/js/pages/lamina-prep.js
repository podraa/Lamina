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
const meta=new Map(tools.map(([id,title,page,width])=>[id,{id,title,page,width}]));
function cleanLayout(raw){
 const result=[],seen=new Set();
 for(const x of Array.isArray(raw)?raw:tools.map(([id,title,page,width])=>({id,page,width}))){
  const m=meta.get(typeof x==='string'?x:x?.id);if(!m||seen.has(m.id))continue;seen.add(m.id);
  result.push({id:m.id,page:pages.some(p=>p[0]===x.page)?x.page:m.page,width:x.width==='half'?'half':x.width==='full'?'full':m.width});
 }
 return result;
}
function render(root,data,ui){
 const {el,append,card,btn,icon,tag,link,openMonPicker,request,persistPreference,scope,valid,notes,state}=ui;
 const persist=patch=>persistPreference(patch,scope.split('|').at(-1));
 const C=SBL.laminaCatalogue,M=SBL.matchups,I=SBL.matchupIntelligence;
 const teams=(data.rosters?.teams||[]).filter(t=>t.franchise?.participation==='participating'&&t.franchise.franchiseId);
 const rosterId=t=>t.franchise.franchiseId;
 const teamFor=id=>teams.find(t=>rosterId(t)===id);
 const myId=data.team?.activeFranchise?.franchiseId;
 const title=card('Match Prep','Prepare either side of a matchup. Your selected six, scouting evidence and battle tools share the same data.');
 const selects=el('div','lp-match-controls'),your=el('select'),opp=el('select');
 const select=(node,label)=>{node.setAttribute('aria-label',label);return append(el('label','txn-label',label),node);};
 function fill(node,exclude,chosen){node.replaceChildren();for(const t of teams.filter(t=>rosterId(t)!==exclude))node.append(new Option(t.franchiseName,rosterId(t)));if([...node.options].some(x=>x.value===chosen))node.value=chosen;}
 fill(your,null,state.your||myId);fill(opp,your.value,state.opponent);
 const swap=btn('Swap teams',()=>{const a=your.value,b=opp.value;if(!a||!b)return;your.value=b;fill(opp,b,a);void load();});
 const notebook=btn('Notebook',()=>{page='prep';layoutPaint();});
 selects.append(select(your,'Your team'),select(opp,'Opponent'),swap,notebook);title.panel.append(selects);root.append(title.panel);
 if(teams.length<2){root.append(el('p','muted','At least two participating franchises are needed.'));return;}
 let layout=cleanLayout(data.team?.preferences?.prepLayout??null),page=pages.some(p=>p[0]===state.page)?state.page:'overview',editing=false,token=0,dragId=null;
 // Use the saved widget order, page and width.
 const workspace=card('My Match Prep Workspace','Choose and arrange the tools you need. Your layout follows your account.');
 const status=el('span','small muted'),edit=btn('Edit layout',()=>{editing=!editing;layoutPaint();}),tabs=el('nav','lp-pages'),editor=el('div','lp-editor'),grid=el('div','lp-widget-grid'),widgets=new Map();
 workspace.panel.append(append(el('div','lp-toolbar'),status,edit),tabs,editor);root.append(workspace.panel,grid);
 const notePanel=notes();
 let revision=0;
 function saveLayout(){if(!valid())return;const v=++revision,payload=layout.map(x=>({...x}));status.textContent='Saving layout…';persist({prepLayout:payload}).then(()=>{if(valid()&&v===revision)status.textContent='Layout saved';},()=>{if(valid()&&v===revision)status.textContent='Layout not synced';});}
 function changeLayout(next){layout=cleanLayout(next);layoutPaint();saveLayout();}
 function layoutPaint(){
  state.page=page;tabs.replaceChildren();edit.textContent=editing?'Done editing':'Edit layout';edit.setAttribute('aria-pressed',String(editing));
  for(const [id,name] of pages){const b=btn(name+' '+layout.filter(w=>w.page===id).length,()=>{page=id;layoutPaint();},'section-tab');b.setAttribute('aria-pressed',String(page===id));tabs.append(b);}
  editor.hidden=!editing;editor.replaceChildren();
  if(editing){
   const preset=el('select');for(const [id,label] of [['standard','All tools'],['quick','Quick Prep'],['scouting','Scouting'],['planning','Team Planning']])preset.append(new Option(label,id));
   editor.append(append(el('div','lp-toolbar'),preset,btn('Apply preset',()=>{const sets={quick:['overview','speed','switch','notebook','checklist'],scouting:['overview','threats','matches','findings','notebook'],planning:['overview','planner','typechart','coverage','switch','speed','notebook','gameplan','checklist']};if(confirm('Replace the widget arrangement? Notes will not be deleted.'))changeLayout(cleanLayout(null).filter(x=>preset.value==='standard'||sets[preset.value]?.includes(x.id)));})));
   const library=el('div','lp-library');for(const m of meta.values()){const selected=layout.some(w=>w.id===m.id),b=btn((selected?'✓ ':'+ ')+m.title,()=>changeLayout(selected?layout.filter(w=>w.id!==m.id):[...layout,{id:m.id,page,width:m.width}]),'lp-library-tile');b.setAttribute('aria-pressed',String(selected));library.append(b);}editor.append(library);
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
   wrap.append(bar,node);grid.append(wrap);
  }
  if(!grid.children.length)grid.append(el('p','lp-empty','No tools on this page. Use Edit layout to add or move tools.'));
 }
 const perf=data.performance?.season?.id===data.rosters?.season?.id?data.performance:null;
 const evidence=new Map((perf?.pokemon||[]).map(x=>[x.franchiseId+'|'+C.key(x.species),x]));
 const stat=(id,name)=>evidence.get(id+'|'+C.key(name))||{};
 async function movesFor(mon,version){
  const evidence=await C.moveEvidence(mon,version);
  mon.moveEvidenceStatus=evidence.status;
  mon.candidateMoves=evidence.moves;
  return evidence.moves;
 }
 async function load(){
  const run=++token;state.your=your.value;state.opponent=opp.value;status.textContent='Loading matchup…';
  const left=teamFor(your.value),right=teamFor(opp.value);if(!left||!right)return;
  let profiles;try{profiles=await C.profiles([...left.pokemon,...right.pokemon].map(m=>m.name));}catch{profiles={version:null,entries:new Map()};}
  if(run!==token||!valid())return;
  const build=t=>t.pokemon.map(m=>{const profile=profiles.entries.get(C.key(m.name))||null,u=stat(rosterId(t),m.name);return {species:m.name,name:m.name,profile,types:profile?.types||[],stats:profile?.stats||{},usage:{appearances:u.games||0,kills:u.kills||0,gameSets:[]},observedMoves:(u.observedMoves||[]).map(m=>m.name),observations:u.observedMoves||[],candidateMoves:[],record:u};});
  const ours=build(left),theirs=build(right),selectionKey=rosterId(left)+'|'+rosterId(right);
  state.selections??={};let selected=(state.selections[selectionKey]||[]).filter(n=>ours.some(m=>m.name===n)).slice(0,6);
  const active=()=>ours.filter(m=>selected.includes(m.name)),selectedOrAll=()=>selected.length?active():ours;
  const all=[...ours,...theirs];widgets.clear();widgets.set('notebook',notePanel);
  const tracking=SBL.laminaPrepItems.create({leagueId:data.team.league.leagueId,seasonId:data.team.season?.id,opponentId:rosterId(right),opponentName:right.franchiseName,valid:()=>run===token&&valid(),el,append,card,btn,request});
  for(const [id,type] of [['checklist','task'],['findings','finding'],['gameplan','plan']])widgets.set(id,tracking.panel(type));
  void tracking.load();status.textContent=profiles.version?'Catalogue '+profiles.version:'Catalogue unavailable';
  const set=(id,p)=>widgets.set(id,p.panel);
  const panel=(id,desc)=>card(meta.get(id).title,desc);
  const types=m=>m.types.join(' / ')||'Unknown typing';
  const ratio=n=>n===null?'?':n+'×';
  const monButton=(m,action)=>{const b=btn('',action,'lp-mon');b.append(icon('taken',m.name),el('strong','',m.name),el('small','muted',types(m)));return b;};
  function dossier(m){
   const d=el('dialog','lamina-mon-picker lp-dossier'),head=el('div','lp-toolbar'),body=el('div');head.append(el('h3','',m.name),btn('Close',()=>d.close()));body.append(selectedInfo(m));d.append(head,body);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
   const loadBtn=btn('Show catalogued moves',async e=>{const button=e.currentTarget;button.disabled=true;const moves=await movesFor(m,profiles.version);if(!d.open||run!==token||!valid())return;body.append(el('p','small muted',moves.length?'Catalogue candidates, not confirmed current-format legality: '+moves.map(x=>x.name).join(', '):m.moveEvidenceStatus==='request_failed'?'Move request failed. Try again.':'Exact-form learnset unavailable.'));if(m.moveEvidenceStatus==='request_failed')button.disabled=false;});body.append(loadBtn,btn('Save scouting finding',()=>tracking.addFinding(m.name+': '+(m.observations.length?m.observations.map(x=>x.name+' ('+x.games+' games)').join(', '):'No observed moves recorded.'),'overview')));
  }
  function selectedInfo(m){const box=el('div','lp-dossier-info');box.append(icon('taken',m.name),el('strong','',types(m)));if(m.profile){box.append(el('p','small',Object.entries(m.stats).map(([k,v])=>k.toUpperCase()+' '+v).join(' · ')),el('p','small muted',m.profile.abilities.join(', ')));}box.append(el('p','small',m.record.games==null?'No attributed usage data':m.record.games+' brought · '+m.record.kills+' KOs · '+m.record.deaths+' deaths'));const obs=el('div','lp-observations');for(const v of m.observations)obs.append(el('span','lp-chip',v.name+' · '+v.games+' games'));if(!obs.children.length)obs.append(el('span','small muted','No observed moves recorded.'));box.append(obs);return box;}
  const overview=panel('overview','Both teams, with identical compact sprite cards. Click a Pokémon to inspect usage and scouting.');
  const sides=el('div','lp-team-sides');
  for(const [team,mons,side] of [[left,ours,'Your team'],[right,theirs,'Opponent']]){const col=el('section','lp-team-side'),tiles=el('div','lp-sprite-grid');col.append(el('h3','',side+' · '+team.franchiseName));for(const m of mons)tiles.append(monButton(m,()=>dossier(m)));col.append(tiles);sides.append(col);}overview.panel.append(sides);set('overview',overview);
  const planner=panel('planner','Choose up to six Pokémon. The Threat Board and analysis use your selected six, or the full roster if none selected.');
  const picks=el('div','lp-sprite-grid'),pickedCount=el('strong',''),pickReset=btn('Clear selection',()=>{selected=[];updateSelection();});
  function plannerPaint(){picks.replaceChildren();pickedCount.textContent=selected.length+'/6 selected';for(const m of ours){const b=monButton(m,()=>{if(selected.includes(m.name))selected=selected.filter(n=>n!==m.name);else if(selected.length<6)selected.push(m.name);updateSelection();});b.setAttribute('aria-pressed',String(selected.includes(m.name)));b.disabled=selected.length===6&&!selected.includes(m.name);picks.append(b);}}
  planner.panel.append(append(el('div','lp-toolbar'),pickedCount,pickReset),picks);set('planner',planner);
  const threat=panel('threats','Opponent roster and detailed dossier. Scouting frequency is separate from projected offensive pressure.');
  const threatTools=el('div','lp-toolbar'),search=el('input'),sort=el('select'),tiles=el('div','lp-sprite-grid'),detail=el('div','lp-threat-detail');search.type='search';search.placeholder='Find Pokémon or type';search.setAttribute('aria-label','Find opponent');for(const [v,t] of [['pressure','Matchup pressure'],['games','Bring count'],['kos','KOs']])sort.append(new Option(t,v));
  let focus=theirs[0],intel=null,loadedAll=false;
  const loadAll=btn('Analyse all opponent moves',async e=>{const b=e.currentTarget;b.disabled=true;try{await Promise.all(theirs.map(async m=>{await movesFor(m,profiles.version);}));if(run!==token||!valid())return;loadedAll=theirs.every(m=>m.moveEvidenceStatus!=='request_failed');threatPaint();}finally{b.disabled=false;}});
  threatTools.append(search,sort,loadAll);threat.panel.append(threatTools,tiles,detail);set('threats',threat);
  function threatPaint(){
   intel=I.evaluate({your:ours,opponent:theirs,selected:selectedOrAll().map(m=>m.name),games:(perf?.history||[]).filter(g=>g.franchiseIds?.includes(rosterId(right))).length});
   tiles.replaceChildren();const q=search.value.toLowerCase(),rows=intel.threats.filter(x=>(x.enemy.name+' '+types(x.enemy)).toLowerCase().includes(q));rows.sort((a,b)=>sort.value==='games'?(b.enemy.record.games||0)-(a.enemy.record.games||0):sort.value==='kos'?(b.enemy.record.kills||0)-(a.enemy.record.kills||0):(b.score??-1)-(a.score??-1));
   for(const x of rows){const b=monButton(x.enemy,async()=>{focus=x.enemy;threatPaint();if(focus.moveEvidenceStatus!=='available'&&focus.moveEvidenceStatus!=='unavailable'){const m=focus;m.candidateMoves=(await movesFor(m,profiles.version)).map(x=>({...x,evidence:'catalogued'}));if(run===token&&valid())threatPaint();}});b.setAttribute('aria-pressed',String(focus===x.enemy));b.append(el('span','lp-chip',x.score===null?'Unassessed':x.score+'% baseline'),el('small','muted',(x.enemy.record.games||0)+' brought · '+(x.enemy.record.kills||0)+' KOs'));tiles.append(b);}
   detail.replaceChildren();const t=intel.threats.find(x=>x.enemy===focus);if(!t)return;
   detail.append(selectedInfo(t.enemy),el('p','small muted',t.label+' · '+t.evidence+(t.enemy.moveEvidenceStatus==='request_failed'?' · Move request failed; select to retry':t.enemy.moveEvidenceStatus==='unavailable'?' · Exact-form learnset unavailable':loadedAll||t.enemy.moveEvidenceStatus==='available'?'':' · Select a Pokémon to load its moves')),btn('Save threat finding',()=>tracking.addFinding(t.enemy.name+': '+t.label+'; '+t.pairs.filter(x=>x.best).map(x=>x.ally.name+' - '+x.best.name+' ('+x.best.evidence+' baseline)').join('; '),'threats')));
   for(const p of t.pairs){const line=el('div','lp-detail-row');line.append(icon('taken',p.ally.name),el('strong','',p.ally.name),el('span','small',p.best?p.best.name+' · ~'+p.estimatedPercent+'% · '+p.best.evidence:p.maxMultiplier!=null?ratio(p.maxMultiplier)+' typing only':'Unassessed'));detail.append(line);}
  }
  search.addEventListener('input',threatPaint);sort.addEventListener('change',threatPaint);
  function matrix(headers,rows){const wrap=el('div','lp-matrix-scroll'),table=el('table','lp-matrix'),head=el('thead'),hr=el('tr');hr.append(el('th','',''));for(const h of headers){const th=el('th');if(typeof h==='string')th.textContent=h;else th.append(icon('taken',h.name),el('span','',h.name));hr.append(th);}head.append(hr);table.append(head);const body=el('tbody');for(const [label,values] of rows){const tr=el('tr'),th=el('th');if(typeof label==='string')th.textContent=label;else th.append(icon('taken',label.name),el('span','',label.name));tr.append(th);for(const val of values){const td=el('td','lp-cell '+(val.tone||''),val.text);if(val.title)td.title=val.title;tr.append(td);}body.append(tr);}table.append(body);wrap.append(table);return wrap;}
  const cell=n=>({text:ratio(n),tone:n===null?'unknown':n===0?'immune':n>1?'weak':n<1?'resist':''});
  const chart=panel('typechart','Defensive type effectiveness for your selected team. Does not assume abilities or held items.'),chartBody=el('div');chart.panel.append(chartBody);set('typechart',chart);
  const coverage=panel('coverage','Offensive STAB and evidence-based move coverage. Catalogue candidates are not verified current-format legality.'),coverageBody=el('div'),moveCoverageBody=el('div'),coverageStatus=el('p','small muted','Load exact-form moves to assess additional coverage.');
  const loadCoverage=btn('Analyse selected move coverage',async e=>{const b=e.currentTarget;b.disabled=true;try{await Promise.all(selectedOrAll().map(m=>movesFor(m,profiles.version)));if(run===token&&valid())matrixPaint();}finally{b.disabled=false;}});
  coverage.panel.append(coverageBody,loadCoverage,coverageStatus,moveCoverageBody);set('coverage',coverage);
  function matrixPaint(){const a=selectedOrAll();chartBody.replaceChildren(matrix(a,M.types.map(t=>[t,a.map(m=>cell(M.defense(t,m.types)))])));coverageBody.replaceChildren(matrix(theirs,a.map(m=>[m,theirs.map(o=>cell(C.typeOnly(m,o)))])));
   const available=a.filter(m=>m.moveEvidenceStatus==='available').length;
   coverageStatus.textContent=available+'/'+a.length+' selected Pokémon with move evidence. Missing data remains unknown; charge/recharge and unverified custom-form moves are excluded.';
   moveCoverageBody.replaceChildren(matrix(theirs,a.map(m=>[m,theirs.map(o=>{
     if(m.moveEvidenceStatus!=='available')return cell(null);
     const candidates=I.candidateMoves(m);
     const attacks=I.pair(m,o,candidates).attacks.filter(x=>x.name&&['observed','catalogued','possible'].includes(x.evidence)&&x.multiplier!==null);
     if(!attacks.length)return cell(null);
     const best=attacks.reduce((a,b)=>b.multiplier>a.multiplier?b:a);
     return {...cell(best.multiplier),title:best.name+' ('+best.evidence+'; not confirmed legality)'};
   })])));
  }
  const speed=panel('speed','Compare selected Pokémon against every opponent. Positive nature, 252 Speed EVs by default; change the scenario independently for each side.');
  const speedTools=el('div','lp-speed-controls'),speedBody=el('div'),speedSelection=btn('Select comparison Pokémon',()=>openMonPicker({title:'Speed comparison rows',candidates:ours.map(m=>m.name),selected:speedNames,multiple:true,onApply:v=>{speedNames=v;speedPaint();}}));
  let speedNames=ours.map(m=>m.name),mods=[{},{}],trick=false;
  for(let i=0;i<2;i++){const group=el('div','lp-speed-side');group.append(el('strong','',i?'Opponent side':'Your side'));for(const [k,label] of [['tailwind','Tailwind'],['paralysis','Paralysis'],['scarf','Choice Scarf'],['webs','Webs']]){const b=btn(label,()=>{mods[i][k]=!mods[i][k];b.setAttribute('aria-pressed',String(!!mods[i][k]));speedPaint();});b.setAttribute('aria-pressed','false');group.append(b);}const stage=el('select');for(let n=-6;n<=6;n++)stage.append(new Option(n>0?'+'+n:String(n),String(n)));stage.value='0';stage.setAttribute('aria-label','Speed stage');stage.addEventListener('change',()=>{mods[i].stage=Number(stage.value);speedPaint();});group.append(stage);speedTools.append(group);}
  const tr=btn('Trick Room',()=>{trick=!trick;tr.setAttribute('aria-pressed',String(trick));speedPaint();});
  function speedValue(m,i){if(!m.stats.spe)return null;const ability=m.profile?.abilities?.length===1?m.profile.abilities[0]:null;if(mods[i].webs&&!m.types.includes('Flying')&&!ability&&m.profile?.abilities?.includes('Levitate'))return null;return M.applySpeedModifiers(C.speed(m.stats.spe,{ev:252,nature:1.1}),{types:m.types,ability},mods[i]);}
  function speedPaint(){speedBody.replaceChildren(matrix(theirs,ours.filter(m=>speedNames.includes(m.name)).map(m=>[m,theirs.map(o=>{const a=speedValue(m,0),b=speedValue(o,1);return {text:a===null||b===null?'?':a+' / '+b,tone:a===null||b===null?'unknown':a===b?'':(trick?a<b:a>b)?'resist':'weak'};})])));}
  speed.panel.append(append(el('div','lp-toolbar'),speedSelection,tr),speedTools,speedBody,el('p','small muted','Cells show your Speed / opponent Speed. Webs respect Flying and known Levitate; unknown abilities are not assumed.'));set('speed',speed);
  const sw=panel('switch','Standard Gen 9 damage scenarios using the shared Smogon calculation engine and exact D1 catalogue. Select abilities, items and field conditions explicitly.');
  const swControls=el('div','lp-switch-controls'),swBody=el('div'),defenders=el('div','lp-defender-settings'),atk=el('select'),mv=el('select');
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
    for(const row of r.rows){const item=el('div','lp-detail-row');item.append(icon('taken',row.defender),el('strong','',row.defender),el('span','small',row.available?row.min+'–'+row.max+' HP · '+row.minPercent.toFixed(1)+'–'+row.maxPercent.toFixed(1)+'%'+(row.hits>1?' · '+row.hits+' hits':''):row.error));swBody.append(item);}
    resultStatus.textContent='Calculated · '+r.mechanicsVersion+' · '+r.rows.filter(x=>x.available).length+'/'+r.rows.length+' supported defenders';
   }catch(e){if(n===calcToken&&valid())resultStatus.textContent=e.message;}finally{if(n===calcToken&&valid())calculate.disabled=false;}
  }
  atk.addEventListener('change',()=>void loadMoves());swControls.addEventListener('input',invalidate);swControls.addEventListener('change',invalidate);defenders.addEventListener('input',invalidate);defenders.addEventListener('change',invalidate);
  swControls.append(labelInput('Attacker Pokémon',atk),labelInput('Damaging move',mv),labelInput('Attacker ability',ability),labelInput('Attacker item',item),labelInput('Attacker nature',nature),labelInput('Attacker status',attackerStatus),labelInput('Offensive EVs',off),labelInput('Offensive stage',offBoost),labelInput('Level (both sides)',level),labelInput('Attacker current HP %',attHP),labelInput('Hit count (optional)',hits),labelInput('Weather',weather),labelInput('Terrain',terrain),labelInput('Spikes layers',spikes),activeAbility.label,crit.label,reflect.label,screen.label,veil.label,gravity.label,rocks.label);
  sw.panel.append(swapRole,swControls,el('h4','','Defender scenarios'),defenders,calculate,resultStatus,swBody,el('p','small muted','Explicit standard Gen 9 scenarios, 31 IVs by default. Displayed damage excludes entry hazard chip; catalogue move evidence does not guarantee league-format legality. Unsupported custom forms or changed mechanics are not substituted.'));set('switch',sw);
  function swPaint(){buildDefenders();}
  const matches=panel('matches','Attributed current-season replay history for the selected opponent.');
  const games=(perf?.history||[]).filter(g=>g.franchiseIds?.includes(rosterId(right)));
  for(const g of games){const id=g.replayId||g.id;if(id&&/^[a-z0-9-]+$/i.test(id))matches.panel.append(append(el('div','lp-detail-row'),el('span','',g.week+' · '+g.teams.join(' vs ')),el('span','small muted',g.winner?'Winner: '+g.winner:'Winner unverified'),link('Watch replay','https://replay.pokemonshowdown.com/'+id)));}
  if(!games.length)matches.panel.append(el('p','small muted','No attributed replay history available.'));set('matches',matches);
  function updateSelection(){state.selections[selectionKey]=[...selected];plannerPaint();threatPaint();matrixPaint();swPaint();}
  planner.panel.append(btn('Save selected six to game plan',()=>{if(selected.length!==6){status.textContent='Choose six Pokémon before saving your plan.';return;}void tracking.addPlan('Selected six: '+selected.join(', '),'planner');}));
  plannerPaint();threatPaint();matrixPaint();speedPaint();buildDefenders();fillAttack();layoutPaint();
 }
 your.addEventListener('change',()=>{fill(opp,your.value,opp.value);void load();});opp.addEventListener('change',()=>void load());layoutPaint();void load();
}
SBL.laminaPrep={render,cleanLayout};
})();
