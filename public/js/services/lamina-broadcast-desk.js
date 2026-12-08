/* Private presentation workspace. Preparation and player cards are saved
 * locally by account/league/season; no server writes or hidden sets. */
(function(){
'use strict';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const fmt=x=>num(x)===null?'N/A':x.toLocaleString('en-AU',{maximumFractionDigits:1});
const bringCount=m=>m.observedBrings??m.brings??0;
const bringLabel=m=>{const count=bringCount(m),reviewed=m.reviewedGames??m.bringGames??0,exact=m.bringExact??!!m.bringGames;if(!reviewed)return 'No games yet';if(!count)return exact?'Not brought yet':'Not confirmed yet';return 'Brought '+(exact?'':'at least ')+count+' '+(count===1?'time':'times');};
const freq=m=>bringLabel(m);
const lineupNote=t=>!t.recordedGames?'No games yet':t.partialLineups>0||t.completeLineups<t.recordedGames?'Some past lineups are incomplete. Confirmed appearances still count.':'';
const chapters=[['opening','Highlight Match'],['overview','Team overview'],['prediction','Predicted six'],['performance','Key performers'],['history','Recent lineups'],['moves','Revealed moves'],['story','Storylines']];
const metricsList=[['kills','Knockouts','Season KOs',''],['damage','Damage dealt','100% = one health bar','%'],['healing','Healing provided','100% = one health bar','%']];
function leaders(team,key){
 return team.roster.filter(m=>num(m[key])!==null&&m[key]>0).sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name)).slice(0,3);
}
function talkingPoints(a,b){
 const lines=[];
 for(const t of [a,b].filter(Boolean)){
  const sample=t.completeLineups;
  const usual=t.roster.filter(m=>sample>0&&m.brings===sample);
  if(sample>=2&&sample===t.recordedGames&&usual.length)lines.push(t.name+': '+usual.map(m=>m.name).join(', ')+' appeared in all '+sample+' verified lineups. Can that core repeat?');
  else if(sample===1&&usual.length)lines.push(t.name+': one complete lineup so far; '+usual.map(m=>m.name).join(', ')+' were brought. Too early to infer a pattern.');
  const k=leaders(t,'kills')[0],d=leaders(t,'damage')[0],h=leaders(t,'healing')[0];
  if(k)lines.push(t.name+': '+k.name+' has '+fmt(k.kills)+' recorded KOs across '+k.recordedAppearances+' recorded appearances. A player to discuss, not a prediction.');
  if(d&&(!k||d.id!==k.id))lines.push(t.name+': '+d.name+' leads the current roster in recorded damage ('+fmt(d.damage)+'% HP).');
  if(h)lines.push(t.name+': '+h.name+' supplied '+fmt(h.healing)+'% recorded healing. How might the opponent handle recovery?');
  if(sample>=2&&sample===t.recordedGames){
   const unused=t.roster.filter(m=>bringCount(m)===0);
   if(unused.length)lines.push(t.name+': '+unused.map(m=>m.name).join(', ')+' were absent from the '+sample+' verified six-member lineups. Could one make its first observed appearance?');
  }
 }
 if(a&&b&&a.record&&b.record)lines.unshift(a.name+' ('+a.record.wins+'-'+a.record.losses+') meets '+b.name+' ('+b.record.wins+'-'+b.record.losses+'). What is at stake in the standings?');
 return lines;
}
// Card customisations are entertainment/editorial material, never parser facts.
const cardFields={nickname:50,tagline:100,funFact:220,customLabel:32,customValue:64};
function cleanCard(value){
 const out={};for(const [key,max] of Object.entries(cardFields))out[key]=typeof value?.[key]==='string'?value[key].trim().slice(0,max):'';
 out.hideStats=value?.hideStats===true;return out;
}
const cardKey=(account,league,season,team,id)=>'lamina:broadcast-card:'+JSON.stringify([account,league,season,team,id]);
function cardStore(storage,scope){
 const memory=new Map();
 return {get(team,id){const k=cardKey(...scope,team,id);if(memory.has(k))return cleanCard(memory.get(k));try{return cleanCard(JSON.parse(storage?.getItem(k)||'null'));}catch{return cleanCard(null);}},
 save(team,id,value){const k=cardKey(...scope,team,id),clean=cleanCard(value);memory.set(k,clean);try{if(!storage)throw Error('unavailable');storage.setItem(k,JSON.stringify(clean));return true;}catch{return false;}},
 reset(team,id){const k=cardKey(...scope,team,id);memory.set(k,cleanCard(null));try{if(!storage)throw Error('unavailable');storage.removeItem(k);return true;}catch{return false;}}};
}
function playerTrivia(saved,el){
 const hasStat=!!(saved.customLabel&&saved.customValue),hasFact=!!saved.funFact;
 if(!hasStat&&!hasFact)return null;
 const section=el('section','bd-spot-editorial');
 const header=el('header','bd-spot-editorial-head');header.append(el('span','bd-eyebrow','PLAYER TRIVIA'),el('span','bd-spot-editorial-rule'));section.append(header);
 const content=el('div','bd-spot-editorial-content'+(hasStat&&hasFact?' bd-spot-editorial-pair':''));
 if(hasStat){
  const stat=el('div','bd-spot-editorial-stat');
  stat.append(el('strong','bd-spot-editorial-value',saved.customValue),el('span','bd-spot-editorial-label',saved.customLabel));
  content.append(stat);
 }
 if(hasFact){
  const fact=el('div','bd-spot-editorial-fact');
  fact.append(el('span','bd-spot-editorial-kicker','FUN FACT'),el('p','bd-spot-editorial-text',saved.funFact));
  content.append(fact);
 }
 section.append(content);return section;
}
// A scene deck is ordered by visible player triggers, with duplicate
// appearances removed by franchise and form (never species alone).
const playerKey=(team,id)=>JSON.stringify([team,id]);
function nextPlayer(deck,current,delta){
 const unique=[...new Map(deck.map(x=>[playerKey(x.t.name,x.m.id),x])).values()];
 if(!unique.length)return null;
 const index=unique.findIndex(x=>playerKey(x.t.name,x.m.id)===playerKey(current.t.name,current.m.id));
 if(index<0)return unique[delta<0?unique.length-1:0];
 return unique[(index+delta+unique.length)%unique.length];
}
function presentationCommand(event,modal){
 if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing||event.target?.isContentEditable||/^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName||''))return null;
 if(event.key==='ArrowRight'||event.key==='ArrowLeft')return {kind:modal?'player':'scene',delta:event.key==='ArrowRight'?1:-1};
 if(event.key.toLowerCase()==='h')return {kind:'chrome'};
 if(event.key.toLowerCase()==='q')return {kind:'exit'};
 if(!modal&&(event.key==='ArrowUp'||event.key==='ArrowDown'))return {kind:'metric',delta:event.key==='ArrowDown'?1:-1};
 return null;
}
// Capture at window level only during an active presentation. Focus can
// move to the document body when fullscreen/dialog contents are replaced.
function bindPresentationKeys(target,handler){
 target.addEventListener('keydown',handler,true);
 return ()=>target.removeEventListener('keydown',handler,true);
}
// Persist a stable fixture identity, not the index in the upcoming-match
// list (which changes when a completed game disappears).
const weekKey=w=>String(w??'').trim().toLowerCase().replace(/^week\s*/,'');
function briefingKey(match,a,b){return JSON.stringify(match?['fixture',weekKey(match.week),match.home,match.away]:['custom',a,b||'']);}
const prepMemory=new Map();
function cleanBriefing(value,teams=[]){
 const picks=new Map(),allowed=new Map(teams.map(t=>[t.name,new Set(t.roster.map(m=>m.id))]));
 for(const entry of Array.isArray(value?.picks)?value.picks:[]){
  if(!Array.isArray(entry)||entry.length!==2||!allowed.has(entry[0])||!Array.isArray(entry[1]))continue;
  picks.set(entry[0],new Set([...new Set(entry[1].filter(id=>allowed.get(entry[0]).has(id)))].slice(0,6)));
 }
 return {picks,notes:typeof value?.notes==='string'?value.notes.slice(0,20000):'',chapter:chapters.some(c=>c[0]===value?.chapter)?value.chapter:'overview',metric:metricsList.some(m=>m[0]===value?.metric)?value.metric:'kills'};
}
function briefingStore(storage,scope){
 const enabled=scope.length===3&&scope.every(x=>typeof x==='string'&&x.length>0);
 const prefix='lamina:broadcast-prep:'+JSON.stringify(scope)+':';
 const memory=enabled?prepMemory:new Map();
 const read=key=>{
  const k=prefix+key;if(memory.has(k))return memory.get(k);
  if(!enabled)return null;
  try{return JSON.parse(storage?.getItem(k)||'null');}catch{return null;}
 };
 const write=(key,value)=>{
  const k=prefix+key;
  memory.set(k,value);while(memory.size>256)memory.delete(memory.keys().next().value);
  try{if(!enabled||!storage)throw Error('unavailable');storage.setItem(k,JSON.stringify(value));memory.delete(k);return true;}catch{return false;}
 };
 return {last:()=>read('last'),select:key=>write('last',key),
 get:(key,teams)=>cleanBriefing(read('fixture:'+key),teams),
 save:(key,state)=>write('fixture:'+key,{picks:[...state.picks].map(([t,ids])=>[t,[...ids]]),notes:state.notes.slice(0,20000),chapter:state.chapter,metric:state.metric})};
}
function restoreSelection(saved,matches,teams){
 if(typeof saved!=='string')return null;
 const index=matches.findIndex(m=>briefingKey(m)===saved);
 if(index>=0)return {fixture:String(index),a:matches[index].home,b:matches[index].away};
 try{const v=JSON.parse(saved);if(v.length===3&&v[0]==='custom'&&teams.some(t=>t.name===v[1])&&(!v[2]||teams.some(t=>t.name===v[2]))&&v[1]!==v[2])return {fixture:'custom',a:v[1],b:v[2]||''};}catch{}
 return null;
}
function render(root,data,u){
 const {el,btn,icon,heading,childrenEmpty,valid,accountId}=u;
 const desk=el('section','bd-desk');desk.tabIndex=-1;root.append(desk);
 const teams=data.teams||[],matches=data.matches||[];
 if(!teams.length){childrenEmpty(desk,'No published team overviews','Select a league with an active season and published rosters.');return;}
 const title=heading('Broadcast Desk',data.season?.name+' · Private, read-only pre-game briefing');desk.append(title);
 const controls=el('div','bd-controls'),stage=el('div','bd-stage'),message=el('p','bd-status');
 message.setAttribute('role','status');
 const makeSelect=(label,items,initial)=>{const field=el('label','filter-field',label),node=el('select');for(const [key,text] of items)node.append(new Option(text,key));node.value=initial;field.append(node);controls.append(field);return node;};
 const fixture=makeSelect('Fixture',[['custom','Custom team comparison'],...matches.map((m,i)=>[String(i),'Week '+String(m.week).replace(/^week\s*/i,'')+' · '+m.home+' vs '+m.away])],matches.length?'0':'custom');
 const teamA=makeSelect('Team A',teams.map(t=>[t.name,t.name]),matches[0]?.home||teams[0].name);
 const teamB=makeSelect('Team B',[['','Team overview only'],...teams.map(t=>[t.name,t.name])],matches[0]?.away||'');
 const actions=el('div','bd-actions');controls.append(actions);
 const states=new Map();let presentation=false,cleanRecording=false,chapter='overview',metricKey='kills',editChapter='overview',releaseKeys=null,lifeObserver=null;
 function stopKeys(){releaseKeys?.();releaseKeys=null;lifeObserver?.disconnect();lifeObserver=null;}
 function startKeys(){stopKeys();releaseKeys=bindPresentationKeys(window,onPresentationKey);lifeObserver=new MutationObserver(()=>{if(!desk.isConnected||!valid()){stopKeys();}});lifeObserver.observe(document.body,{childList:true,subtree:true});}
 let storage=null;try{if(accountId&&data.league?.leagueId&&data.season?.id)storage=window.localStorage;}catch{}
 const cards=cardStore(storage,[accountId||'session',data.league?.leagueId||'',data.season?.id||'']);
 const prep=briefingStore(storage,[accountId||'',data.league?.leagueId||'',data.season?.id||'']);
 const savedSelection=restoreSelection(prep.last(),matches,teams);
 if(savedSelection){fixture.value=savedSelection.fixture;teamA.value=savedSelection.a;teamB.value=savedSelection.b;}
 const spotlight=el('dialog','bd-spotlight-dialog');spotlight.setAttribute('aria-label','Player spotlight');desk.append(spotlight);
 let activeSpotlight=null,returnFocus=null;
 spotlight.addEventListener('close',()=>{if(spotlight.open)return;activeSpotlight=null;spotlight.replaceChildren();if(valid()){const target=returnFocus?.isConnected&&returnFocus.getClientRects().length?returnFocus:desk;target.focus({preventScroll:true});}returnFocus=null;});
 spotlight.addEventListener('click',e=>{if(e.target===spotlight)spotlight.close();});
 function closeSpotlight(){if(spotlight.open)spotlight.close();}
 function openSpotlight(t,m,edit=false){
  if(!valid()||!m||!t)return;
  if(!spotlight.open)returnFocus=document.activeElement;
  activeSpotlight={t,m};renderSpotlight(t,m,edit&&!presentation);
  if(!spotlight.open){try{spotlight.showModal();}catch{activeSpotlight=null;message.textContent='Unable to open the player card.';return;}}
  if(presentation)spotlight.firstElementChild?.focus({preventScroll:true});
  spotlight.scrollTop=0;
 }
 function markPlayer(button,t,m){button.dataset.bdPlayer=playerKey(t.name,m.id);return button;}
 function scenePlayers(){
  const players=new Map(teams.flatMap(t=>t.roster.map(m=>[playerKey(t.name,m.id),{t,m}])));
  return [...stage.querySelectorAll('[data-bd-player]')].filter(button=>button.getClientRects().length>0).map(button=>players.get(button.dataset.bdPlayer)).filter(Boolean);
 }
 function cyclePlayer(delta){
  if(!activeSpotlight)return;
  const deck=scenePlayers(),current=activeSpotlight;
  const candidate=nextPlayer(deck.length?deck:current.t.roster.map(m=>({t:current.t,m})),current,delta);
  if(candidate&&playerKey(candidate.t.name,candidate.m.id)!==playerKey(current.t.name,current.m.id))openSpotlight(candidate.t,candidate.m);
 }
 function spotlightButton(t,m,child,cls='bd-spot-trigger'){
  const button=btn('',()=>openSpotlight(t,m),cls);button.setAttribute('aria-label','Player spotlight: '+m.name);if(child)button.append(child);return markPlayer(button,t,m);
 }
 function renderSpotlight(t,m,edit){
  spotlight.replaceChildren();
  const saved=cards.get(t.name,m.id),shell=tint(el('article','bd-spotlight'),t);shell.tabIndex=-1;
  const toolbar=el('div','bd-spot-toolbar');toolbar.append(el('span','bd-eyebrow','LAMINA · PLAYER SPOTLIGHT'));
  const close=btn('Close ×',()=>closeSpotlight(),'bd-spot-control');close.setAttribute('aria-label','Close player spotlight');
  const spotActions=el('div','bd-spot-actions');
  if(presentation){spotActions.append(btn('‹',()=>cyclePlayer(-1),'bd-spot-control'),btn('›',()=>cyclePlayer(1),'bd-spot-control'));spotActions.children[0].setAttribute('aria-label','Previous player');spotActions.children[1].setAttribute('aria-label','Next player');}
  spotActions.append(close);toolbar.append(spotActions);shell.append(toolbar);
  const hero=el('div','bd-spot-hero'),art=el('div','bd-spot-art'),identity=el('div','bd-spot-identity');
  art.append(el('span','bd-spot-number',m.points==null?'':String(m.points)),icon('taken',m.name));
  identity.append(el('span','bd-eyebrow',t.name),el('h2','',m.name));
  if(saved.nickname)identity.append(el('p','bd-spot-nickname','“'+saved.nickname+'”'));
  if(saved.tagline)identity.append(el('p','bd-spot-tagline',saved.tagline));
  if(t.lastRecordedCoach)identity.append(el('p','bd-spot-coach',t.lastRecordedCoach));
  hero.append(art,identity);shell.append(hero);
  if(!saved.hideStats){
   const facts=el('div','bd-spot-facts');
   const entries=[['Brought',m.reviewedGames>0?(m.bringExact?'':'≥')+bringCount(m):'N/A'],['KOs',fmt(m.kills)],['Damage',m.damage==null?'N/A':fmt(m.damage)+'%'],['Healing',m.healing==null?'N/A':fmt(m.healing)+'%']];
   for(const [label,value] of entries){const item=el('div','bd-spot-fact');item.append(el('span','',label),el('strong','',value));facts.append(item);}shell.append(facts);
   shell.append(el('p','bd-spot-source',m.performancePartial?'Recorded performance is incomplete; unresolved matches are excluded.':m.rosterTimingUnverified?'Recorded fixture performance; exact roster transaction timing unverified.':'Recorded season statistics'));
  }
  const editorial=playerTrivia(saved,el);if(editorial)shell.append(editorial);
  if(edit){
   const form=el('form','bd-spot-form'),fields={};
   const labels={nickname:'Nickname',tagline:'Tagline / introduction',funFact:'Fun fact',customLabel:'Custom stat label',customValue:'Custom stat value'};
   for(const [key,max] of Object.entries(cardFields)){const label=el('label','filter-field',labels[key]),input=el(key==='funFact'?'textarea':'input');if(key!=='funFact')input.type='text';input.maxLength=max;input.value=saved[key];input.placeholder=key==='nickname'?'e.g. The Swiss Army Mouse':key==='customLabel'?'e.g. Cheese stolen':key==='customValue'?'e.g. 47 wheels':'';label.append(input);form.append(label);fields[key]=input;}
   const toggle=el('label','bd-spot-toggle'),check=el('input');check.type='checkbox';check.checked=saved.hideStats;toggle.append(check,el('span','','Hide recorded stats on this card'));form.append(toggle);
   const buttons=el('div','bd-spot-buttons'),save=el('button','bd-spot-control bd-spot-save','Save card');save.type='submit';
   const cancel=btn('Cancel',()=>renderSpotlight(t,m,false),'bd-spot-control');cancel.type='button';
   const reset=btn('Reset custom text',()=>{const ok=cards.reset(t.name,m.id);renderSpotlight(t,m,false);if(!ok)message.textContent='Reset for this session only.';},'bd-spot-control');reset.type='button';
   buttons.append(save,cancel,reset);form.append(buttons,el('p','bd-spot-source','Custom text stays on this browser, scoped to your account, league, season and Pokémon. It is not an official statistic.'));
   form.addEventListener('submit',e=>{e.preventDefault();if(!valid()||presentation)return;const value=Object.fromEntries(Object.entries(fields).map(([k,input])=>[k,input.value]));value.hideStats=check.checked;const ok=cards.save(t.name,m.id,value);renderSpotlight(t,m,false);if(!ok)spotlight.firstElementChild?.append(el('p','bd-spot-source','Browser storage unavailable; changes last for this session.'));});
   shell.append(form);
  }else if(!presentation){const editButton=btn('Edit spotlight',()=>renderSpotlight(t,m,true),'bd-spot-control');shell.append(editButton);}
  spotlight.append(shell);
 }

 const key=()=>briefingKey(fixture.value==='custom'?null:matches[Number(fixture.value)],teamA.value,teamB.value);
 const selectedTeams=()=>teams.filter(t=>t.name===teamA.value||t.name===teamB.value);
 const current=()=>{const k=key();if(!states.has(k))states.set(k,prep.get(k,selectedTeams()));return states.get(k);};
 const picked=t=>{const s=current();if(!s.picks.has(t.name))s.picks.set(t.name,new Set());return s.picks.get(t.name);};
 const saveStatus=el('p','bd-save-status muted');saveStatus.setAttribute('role','status');
 function savePreparation(){
  if(!valid()||presentation)return;
  const state=current();state.chapter=chapter;state.metric=metricKey;
  const saved=prep.save(key(),state),selected=prep.select(key());
  saveStatus.textContent=saved&&selected?'Preparation saved on this browser.':'Browser storage unavailable. Preparation may not survive a refresh.';
 }
 function restorePreparation(){const state=current();chapter=state.chapter;metricKey=state.metric;}
 restorePreparation();
 saveStatus.textContent=savedSelection?'Saved preparation restored.':'Preparation saves automatically on this browser.';
 const full=btn('Presentation mode',async()=>{
  if(!valid())return;
  closeSpotlight();if(!presentation)savePreparation();presentation=!presentation;if(presentation){editChapter=chapter;chapter='opening';startKeys();}else{restorePreparation();stopKeys();}desk.classList.toggle('bd-presenting',presentation);setClean(false);full.textContent=presentation?'Exit presentation':'Presentation mode';paint();desk.focus({preventScroll:true});
  if(presentation){try{if(desk.requestFullscreen)await desk.requestFullscreen();}catch{/* readable in-page presentation still works */}if(presentation&&valid()&&!spotlight.open)desk.focus({preventScroll:true});}
  else if(document.fullscreenElement===desk){try{await document.exitFullscreen();}catch{}}
 },'small-button');
 desk.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&presentation){closeSpotlight();presentation=false;stopKeys();chapter=editChapter;restorePreparation();desk.classList.remove('bd-presenting');setClean(false);full.textContent='Presentation mode';paint();}});
 const copy=btn('Copy video outline',async()=>{
  if(!valid())return;
  const a=teams.find(t=>t.name===teamA.value),b=teams.find(t=>t.name===teamB.value&&t.name!==a?.name);
  const headingText=b?a.name+' vs '+b.name:a.name+' team overview';
  const lines=[headingText,'Current season snapshot; observed evidence only.'];
  for(const t of [a,b].filter(Boolean)){
   lines.push('',t.name+(t.lastRecordedCoach?' · '+t.lastRecordedCoach:''),'Record: '+(t.record?t.record.wins+'-'+t.record.losses:'N/A')+' | '+t.completeLineups+' complete lineups of '+t.recordedGames+' recorded matches','Roster usage: '+t.roster.map(m=>m.name+' '+freq(m)).join('; '),'My predicted six: '+([...picked(t)].map(id=>t.roster.find(m=>m.id===id)?.name).filter(Boolean).join(', ')||'Not selected'));
  }
  lines.push('','Talking points',...talkingPoints(a,b).map(s=>'- '+s),'','My notes',current().notes||'');
  try{await navigator.clipboard.writeText(lines.join('\n'));message.textContent='Video outline copied.';}catch{message.textContent='Clipboard unavailable. Select and copy the displayed notes.';}
 },'small-button');
 const clean=btn('Hide controls (H)',()=>setClean(!cleanRecording),'small-button bd-clean-toggle');
 clean.setAttribute('aria-keyshortcuts','H');
 function setClean(value){cleanRecording=!!value&&presentation;desk.classList.toggle('bd-clean-recording',cleanRecording);clean.textContent=cleanRecording?'Show controls (H)':'Hide controls (H)';clean.setAttribute('aria-pressed',String(cleanRecording));if(presentation&&!spotlight.open)desk.focus({preventScroll:true});}
 actions.append(full,clean,copy);desk.append(controls,saveStatus,message);
 desk.append(el('p','bd-recording-help muted','Presentation: ← / → change scenes or players; ↑ / ↓ change performance metric; H hides or restores controls; Q exits.'));
 const warning=el('p','bd-warning',data.coverage?.partial?'Some historical roster records still need review. Unresolved performance is excluded.':data.coverage?.observedTimingRecoveries?'Recorded fixture performance includes documented roster identities with unverified transaction timing.':'Past selections are recorded history, not predictions.');
 desk.append(warning);
 if(data.rosterReview?.length){
  const review=el('details','bd-roster-review');review.append(el('summary','','Roster review · '+data.rosterReview.length+' unresolved records'));
  review.append(el('p','muted','Private diagnostic list for all teams. This does not change historical ownership or official statistics.'));
  const lines=data.rosterReview.map(d=>'Week '+String(d.week).replace(/^week\s*/i,'')+' · '+d.team+' · '+d.observed+' · '+d.reason+(d.candidates?.length?' · roster candidates: '+d.candidates.join(', '):'')+(d.movementEvidence?.length?' · movements: '+d.movementEvidence.map(m=>m.kind+(m.week!==null?' Week '+m.week:' (no effective week)')+(m.effectiveAt?' '+m.effectiveAt:'')).join('; '):''));
  const output=el('div','bd-review-lines');for(const line of lines)output.append(el('p','',line));
  review.append(btn('Copy roster review',async()=>{try{await navigator.clipboard.writeText(lines.join('\n'));message.textContent='Roster review copied.';}catch{message.textContent='Select and copy the review text.';}},'small-button'),output);desk.append(review);
 }
 desk.append(stage);
 const nav=el('nav','bd-chapters');nav.setAttribute('aria-label','Broadcast chapters');const navButtons=new Map(),navStrip=el('div','bd-nav-strip'),navStep=el('span','bd-nav-step');
 const go=id=>{if(spotlight.open||!chapters.some(c=>c[0]===id))return;chapter=id;savePreparation();paint();};
 const step=delta=>{const index=chapters.findIndex(c=>c[0]===chapter)+delta;if(chapters[index])go(chapters[index][0]);};
 const prev=btn('‹ Back',()=>step(-1),'bd-nav-arrow'),next=btn('Next ›',()=>step(1),'bd-nav-arrow');
 for(const [id,label] of chapters){const b=btn(label,()=>go(id),'bd-chapter');navButtons.set(id,b);navStrip.append(b);}
 nav.append(prev,navStrip,navStep,next);desk.insertBefore(nav,stage);
 function onPresentationKey(e){
  if(!presentation||!valid()||!desk.isConnected){stopKeys();return;}
  if(e.defaultPrevented)return;
  if(e.key==='Escape'){if(spotlight.open){e.preventDefault();closeSpotlight();}else if(!document.fullscreenElement){e.preventDefault();full.click();}return;}
  const command=presentationCommand(e,spotlight.open);if(!command)return;
  if(command.kind==='metric'&&chapter!=='performance')return;
  e.preventDefault();e.stopPropagation();
  if(command.kind==='player')cyclePlayer(command.delta);
  else if(command.kind==='scene'){step(command.delta);desk.focus({preventScroll:true});}
  else if(command.kind==='chrome'){if(!e.repeat)setClean(!cleanRecording);}
  else if(command.kind==='exit'){if(!e.repeat)full.click();}
  else if(command.kind==='metric'){const index=metricsList.findIndex(m=>m[0]===metricKey);metricKey=metricsList[(index+command.delta+metricsList.length)%metricsList.length][0];paint();desk.focus({preventScroll:true});}
 }
 function metric(parent,label,value){const box=el('div','bd-metric');box.append(el('span','',label),el('strong','',value));parent.append(box);}
 function tint(node,t){if(t.colour)node.style.setProperty('--bd-team',t.colour);return node;}
 function panel(parent,t){
  const box=tint(el('section','bd-panel bd-side-panel'),t);
  box.append(el('h3','bd-side-name',t.name));parent.append(box);return box;
 }
 // Every category owns one common row. Different roster lengths, history or
 // performer counts can never shift the other team's next section vertically.
 function band(parent,title,description,selected,renderSide){
  const section=el('section','bd-band'),head=el('header','bd-band-head');head.append(el('h3','',title));if(description)head.append(el('p','muted',description));section.append(head);
  const row=el('div','bd-comparison'+(selected.length===2?' bd-two':''));for(const t of selected)renderSide(panel(row,t),t);
  section.append(row);parent.append(section);return section;
 }
 function teamHeader(parent,t){
  const card=tint(el('article','bd-team-head'),t);
  const heading=el('div','bd-team-title');heading.append(el('h3','',t.name),el('p','muted',t.lastRecordedCoach||'Coach not listed'));card.append(heading);
  const metrics=el('div','bd-metrics');metric(metrics,'Record',t.record?t.record.wins+'–'+t.record.losses:'N/A');metric(metrics,'Differential',t.record?(t.record.differential>0?'+':'')+fmt(t.record.differential):'N/A');metric(metrics,'Matches analysed',String(t.recordedGames));card.append(metrics);if(lineupNote(t))card.append(el('p','bd-coverage muted',lineupNote(t)));parent.append(card);
 }
 function rosterPanel(box,t){
  const picks=picked(t),tools=el('div','bd-roster-tools'),count=el('p','bd-pick-count');
  const clear=btn('Clear',()=>{picks.clear();savePreparation();sync();},'small-button bd-edit');
  tools.append(count,clear);box.append(tools);
  const selection=el('div','bd-selected');box.append(selection);
  const grid=el('div','bd-roster'),buttons=new Map();
  for(const m of t.roster){
   const tile=btn('',()=>{
    if(presentation){openSpotlight(t,m);return;}
    if(picks.has(m.id))picks.delete(m.id);else if(picks.size<6)picks.add(m.id);else{message.textContent='Choose at most six for '+t.name+'.';return;}
    message.textContent='';sync();savePreparation();
   },'bd-mon');
   const top=el('div','bd-mon-top');top.append(icon('taken',m.name),el('strong','',m.name));tile.append(top);
   const usage=el('span','bd-bring',bringLabel(m));tile.append(usage);if(!presentation&&(m.replayOnlyBrings>0||m.rosterTimingUnverified)){const evidence=el('span','bd-replay-note','Replay confirmed');evidence.title=m.replayOnlyBrings>0?'Selection observed in replay; some season performance remains unresolved.':'Fixture performance credited; exact roster transaction timing unverified.';tile.append(evidence);}
   if((m.reviewedGames??m.bringGames)>0){const track=el('span','bd-usage-track'),fill=el('span','bd-usage-fill');fill.style.width=Math.max(0,Math.min(100,100*bringCount(m)/(m.reviewedGames??m.bringGames)))+'%';track.append(fill);tile.append(track);}
   else tile.append(el('span','bd-usage-empty'));
   const metrics=el('div','bd-mon-stats');
   if(m.kills===null&&m.damage===null)metrics.append(el('span','',bringCount(m)>0?'Performance not attributed':m.bringExact?'No games played':'No verified performance'));else metrics.append(el('span','',m.kills===null?'KOs: N/A':fmt(m.kills)+(m.kills===1?' KO':' KOs')),el('span','',m.damage===null?'Damage: N/A':fmt(m.damage)+'% damage'));if(m.performancePartial&&m.kills!==null)metrics.append(el('span','bd-partial-label','Partial totals'));tile.append(metrics);
   const cell=el('div','bd-mon-cell');cell.append(tile);
   if(!presentation){const cardBtn=btn('↗',()=>openSpotlight(t,m),'bd-card-edit');cardBtn.title='Player card';cardBtn.setAttribute('aria-label','Open player card for '+m.name);cell.append(cardBtn);}
   markPlayer(tile,t,m);buttons.set(m.id,{tile,m});grid.append(cell);
  }
  box.append(grid);
  function sync(){
   count.textContent='My predicted six · '+picks.size+'/6';clear.disabled=!picks.size;
   selection.replaceChildren();
   drawSix(selection,t,false);
   for(const [id,{tile,m}] of buttons){tile.setAttribute('aria-pressed',String(picks.has(id)));tile.setAttribute('aria-label',m.name+'; '+bringLabel(m)+(picks.has(id)?'; selected':''));tile.disabled=false;if(presentation){tile.removeAttribute('aria-pressed');tile.setAttribute('aria-label','Player spotlight: '+m.name);}}
  }
  sync();
 }
 function drawSix(parent,t,showcase){
  const selected=[...picked(t)].map(id=>t.roster.find(m=>m.id===id)).filter(Boolean);
  parent.classList.add('bd-six');if(showcase)parent.classList.add('bd-six-show');
  for(let i=0;i<6;i++){
   const m=selected[i],slot=m?spotlightButton(t,m,null,'bd-six-slot bd-six-filled'):el('div','bd-six-slot');slot.style.setProperty('--bd-index',String(i));
   slot.append(el('span','bd-slot-number',String(i+1).padStart(2,'0')));
   if(m){slot.append(icon('taken',m.name),el('strong','',m.name));if(showcase)slot.append(el('small','',bringLabel(m)));}
   else slot.append(el('span','bd-slot-empty','?'),el('small','','Open slot'));
   parent.append(slot);
  }
 }
 function predictionPanel(box,t){
  const title=el('div','bd-prediction-title');title.append(el('span','bd-eyebrow','MY PREDICTION'),el('strong','',picked(t).size+' / 6'));box.append(title);
  const six=el('div','bd-six');drawSix(six,t,true);box.append(six);
  if(!presentation)box.append(btn('Edit predicted six',()=>go('overview'),'small-button bd-edit'));
 }
 function performancePanel(box,t,key,unit,max){
  const rows=leaders(t,key);
  if(!rows.length){box.append(el('p','muted bd-empty','No positive recorded total.'));return;}
  const list=el('div','bd-leader-list');
  for(const [i,m] of rows.entries()){
   const row=spotlightButton(t,m,null,'bd-leader'+(i===0?' bd-leader-feature':'')),identity=el('div','bd-leader-identity');
   identity.append(icon('taken',m.name),el('span','',m.name));
   row.append(el('span','bd-place',String(i+1)),identity,el('strong','bd-leader-value',fmt(m[key])+unit+(m.performancePartial?'*':'')));
   const track=el('div','bd-perf-track'),fill=el('span','bd-perf-fill');fill.style.width=(max>0?100*m[key]/max:0)+'%';track.append(fill);row.append(track);list.append(row);
  }
  box.append(list);if(rows.some(m=>m.performancePartial))box.append(el('p','bd-small muted','* Recorded subtotal; some performance is not attributed.'));
 }
 function historyPanel(box,t){
  if(!t.recent.length)box.append(el('p','muted bd-empty','No analysed matches yet.'));
  for(const g of t.recent){
   const row=el('div','bd-recent'),head=el('div','bd-recent-head'),result=g.winner==='W'?'Win':g.winner==='L'?'Loss':'Result unavailable';
   head.append(el('strong','','Week '+String(g.week).replace(/^week\s*/i,'')+' · '+g.opponent),el('span','bd-result',result));row.append(head,el('p','bd-small muted',g.complete?'':g.lineupSource==='observed'?'Replay lineup · roster match incomplete':'Some lineup slots unknown'));
   const mons=el('div','bd-recent-mons');for(const name of g.lineup){const matched=t.roster.find(m=>m.name===name||m.id===name.toLowerCase().replace(/\s+/g,'-'));const mon=matched?spotlightButton(t,matched,null,'bd-recent-mon'):el('span','bd-recent-mon');mon.append(icon('taken',name),el('small','',name));mons.append(mon);}for(let i=g.lineup.length;i<6;i++){const unknown=el('span','bd-recent-mon bd-recent-unknown');unknown.append(el('span','bd-slot-empty','?'),el('small','','Unknown'));mons.append(unknown);}row.append(mons);box.append(row);
  }
 }
 function movesPanel(box,t){
  const observed=t.roster.filter(m=>m.observedMoves.length);
  if(!observed.length)box.append(el('p','muted bd-empty','No recorded moves.'));
  for(const m of observed){const row=el('details','bd-moves'),summary=el('summary',''),identity=el('span','bd-move-identity');identity.append(icon('taken',m.name),el('strong','',m.name));summary.append(identity,el('span','bd-small muted','Seen in '+m.enteredGames+' '+(m.enteredGames===1?'game':'games')));row.append(summary);const list=el('div','bd-move-list');for(const v of m.observedMoves){const entry=el('div','bd-move-entry');entry.append(el('span','',v.name),el('strong','',v.games+' '+(v.games===1?'game':'games')));list.append(entry);}row.append(list);box.append(row);}
 }
 function matchupOpening(parent,sides){
  const hero=el('div','bd-opening'+(sides.length===2?' bd-opening-two':''));
  for(const [i,t] of sides.entries()){
   if(i===1)hero.append(el('div','bd-versus','VS'));
   const side=tint(el('article','bd-opening-side'),t),name=el('div','bd-opening-name');
   name.append(el('h2','',t.name));if(t.lastRecordedCoach)name.append(el('p','',t.lastRecordedCoach));side.append(name);
   const stars=el('div','bd-opening-stars');for(const m of t.roster.slice(0,3))stars.append(spotlightButton(t,m,icon('taken',m.name),'bd-star-trigger'));side.append(stars);
   const foot=el('div','bd-opening-foot');
   metric(foot,'Season record',t.record?t.record.wins+'–'+t.record.losses:'N/A');
   metric(foot,'Differential',t.record?(t.record.differential>0?'+':'')+fmt(t.record.differential):'N/A');
   metric(foot,'Games analysed',String(t.recordedGames));side.append(foot);hero.append(side);
  }
  parent.append(hero);
 }
 function storyPanel(box,t){
  const highlights=[['Main threat','kills','KOs','Can the opponent keep this threat in check?'],['Damage threat','damage','% damage','How can the opponent limit its damage?'],['Recovery engine','healing','% healing','What answers does the opponent have to recovery?']];
  let count=0;
  for(const [label,key,unit,prompt] of highlights){
   const mon=leaders(t,key)[0];if(!mon)continue;
   const card=spotlightButton(t,mon,null,'bd-story-card'),art=el('div','bd-story-art'),copy=el('div','bd-story-copy');art.append(icon('taken',mon.name));copy.append(el('span','bd-eyebrow',label),el('strong','',mon.name),el('p','bd-story-value',fmt(mon[key])+(unit.startsWith('%')?'':' ')+unit+(mon.performancePartial?' recorded (partial)':'')),el('p','bd-story-question',prompt));card.append(art,copy);box.append(card);count++;
  }
  const regulars=t.roster.filter(m=>t.recordedGames>=2&&bringCount(m)===t.recordedGames);
  if(regulars.length){const core=el('article','bd-core-story'),icons=el('div','bd-core-icons');for(const mon of regulars.slice(0,6))icons.append(spotlightButton(t,mon,icon('taken',mon.name),'bd-spot-trigger'));core.append(el('span','bd-eyebrow','THE REGULARS'),icons,el('strong','','Seen in every analysed game'),el('p','bd-story-question','Will the coach stick with the same core?'));box.append(core);count++;}
  if(!count)box.append(el('p','muted bd-empty','Not enough recorded performance to highlight a player yet.'));
 }
 function paint(){
  if(!valid())return;stage.replaceChildren();stage.scrollTop=0;
  const a=teams.find(t=>t.name===teamA.value),b=teams.find(t=>t.name===teamB.value&&t.name!==a?.name);
  if(!a)return;const selected=matches[Number(fixture.value)],sides=[a,b].filter(Boolean),index=chapters.findIndex(c=>c[0]===chapter);
  for(const [id,button] of navButtons)button.setAttribute('aria-pressed',String(chapter===id));
  navStep.textContent=(index+1)+' / '+chapters.length;prev.disabled=index===0;next.disabled=index===chapters.length-1;
  const scene=el('div','bd-scene');scene.dataset.chapter=chapter;
  const top=el('header','bd-match-head'),kicker=el('span','bd-eyebrow',fixture.value!=='custom'&&selected?'WEEK '+String(selected.week).replace(/^week\s*/i,'')+' · PRE-GAME':'MATCHUP PREVIEW');
  top.append(kicker,el('h2','',chapter==='opening'?'Highlight Match':chapters[index]?.[1]||'Team overview'));
  if(chapter!=='opening'){const context=el('div','bd-match-context');for(const [i,t] of sides.entries()){if(i)context.append(el('span','bd-context-vs','vs'));const tag=tint(el('span','bd-context-team'),t);tag.append(el('span','bd-team-dot'),el('strong','',t.name),el('span','',t.record?t.record.wins+'–'+t.record.losses:'N/A'));context.append(tag);}top.append(context);}
  scene.append(top);
  if(chapter==='opening')matchupOpening(scene,sides);
  else if(chapter==='overview'){
   if(!presentation){const summary=el('div','bd-comparison'+(b?' bd-two':''));for(const t of sides)teamHeader(summary,t);scene.append(summary);}
   band(scene,'The rosters',presentation?'Click a Pokémon for its player spotlight.':'Click a Pokémon to select your predicted six, or open its player card.',sides,rosterPanel);
  }else if(chapter==='prediction')band(scene,'My predicted lineups','My picks, not confirmed teams.',sides,predictionPanel);
  else if(chapter==='performance'){
   const picker=el('div','bd-metric-switch');for(const [key,label] of metricsList){const btnMetric=btn(label,()=>{metricKey=key;savePreparation();paint();},'bd-chapter');btnMetric.setAttribute('aria-pressed',String(metricKey===key));picker.append(btnMetric);}scene.append(picker);
   const [key,label,description,unit]=metricsList.find(m=>m[0]===metricKey)||metricsList[0],max=Math.max(0,...sides.flatMap(t=>leaders(t,key).map(m=>m[key])));
   band(scene,label,description+' · Same scale for both teams',sides,(box,t)=>performancePanel(box,t,key,unit,max));
  }else if(chapter==='history')band(scene,'Last four games','Recorded lineups, newest first.',sides,historyPanel);
  else if(chapter==='moves')band(scene,'What they have shown','Moves actually used in recorded games.',sides,movesPanel);
  else if(chapter==='story'){
   band(scene,'What to watch','A few questions to guide the discussion.',sides,storyPanel);
   const notes=el('section','bd-panel bd-private-notes');notes.append(el('h3','','Your commentary notes'));const input=el('textarea');input.placeholder='Opening angle, expected six, possible surprises, key questions…';input.value=current().notes;input.maxLength=20000;input.setAttribute('aria-label','Saved commentary notes');input.addEventListener('input',()=>{if(!valid()||presentation)return;current().notes=input.value;savePreparation();});notes.append(input,el('p','muted bd-small','Notes save automatically with this fixture on this browser.'));scene.append(notes);
  }
  stage.append(scene);
  // Mouse metric switches also replace the focused element. Keep keyboard
  // navigation available after every on-air redraw, not just arrow presses.
  if(presentation&&!spotlight.open)desk.focus({preventScroll:true});
 }
 fixture.addEventListener('change',()=>{if(!valid()||presentation)return;if(fixture.value!=='custom'){const m=matches[Number(fixture.value)];if(m){teamA.value=m.home;teamB.value=m.away;}}restorePreparation();savePreparation();paint();});
 for(const select of [teamA,teamB])select.addEventListener('change',()=>{if(!valid()||presentation)return;fixture.value='custom';if(teamA.value===teamB.value)teamB.value='';restorePreparation();savePreparation();paint();});
 if(!savedSelection)savePreparation();
 paint();
}
window.LaminaBroadcastDesk={render,talkingPoints,leaders,bringLabel,lineupNote,cleanCard,cardKey,cardStore,playerTrivia,nextPlayer,presentationCommand,bindPresentationKeys,briefingKey,briefingStore,restoreSelection,cleanBriefing};
})();
