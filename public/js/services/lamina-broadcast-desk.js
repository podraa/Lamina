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
const chapters=[['opening','Highlight Match'],['overview','Team overview'],['history','Recent lineups'],['prediction','Predicted six'],['moves','Scouting Report'],['story','Storylines']];
const metricsList=[['kills','Knockouts','Season KOs',''],['damage','Damage dealt','100% = one health bar','%'],['healing','Healing provided','100% = one health bar','%']];
function leaders(team,key){
 return team.roster.filter(m=>num(m[key])!==null&&m[key]>0).sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name)).slice(0,3);
}
// Only recurring selection evidence belongs here. Do not manufacture tactical
// advice, predict selections, or repeat the performance leaderboards.
function lineupStory(t){
 const games=t.recordedGames||0;
 const reviewed=m=>(m.reviewedGames??t.completeLineups)===games;
 const regulars=games>=2?t.roster.filter(m=>reviewed(m)&&bringCount(m)===games):[];
 // Absence requires complete previews. Current roster members may have
 // joined mid-season, so describe observed appearances, not career debuts.
 const unseen=games>=2&&t.completeLineups===games?t.roster.filter(m=>reviewed(m)&&m.bringExact===true&&bringCount(m)===0):[];
 return {games,regulars,unseen};
}
function talkingPoints(a,b){
 const lines=[];
 for(const t of [a,b].filter(Boolean)){
  const {games,regulars,unseen}=lineupStory(t);
  if(regulars.length)lines.push(t.name+' · The Regulars ('+games+'/'+games+'): '+regulars.map(m=>m.name).join(', '));
  if(unseen.length)lines.push(t.name+' · Not seen in reviewed games: '+unseen.map(m=>m.name).join(', '));
 }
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
 if(!modal&&event.key.toLowerCase()==='r')return {kind:'replayIntro'};
 if(!modal&&event.key.toLowerCase()==='f')return {kind:'lockHold'};
 if(!modal&&(event.key===' '||event.key==='Enter')&&!/^(BUTTON|A)$/.test(event.target?.tagName||''))return {kind:'skipIntro'};
 if(event.key.toLowerCase()==='q')return {kind:'exit'};
 if(!modal&&(event.key==='ArrowUp'||event.key==='ArrowDown'))return {kind:'scroll',delta:event.key==='ArrowDown'?1:-1};
 return null;
}
// Capture at window level only during an active presentation. Focus can
// move to the document body when fullscreen/dialog contents are replaced.
// Fit content without clipping information. Keep a readability floor; exceptionally
// dense or portrait scenes may scroll rather than become tiny.
function fitScale(availableHeight,naturalHeight,min=.72){
 if(!(availableHeight>0)||!(naturalHeight>0))return 1;
 return Math.min(1,Math.max(min,availableHeight/naturalHeight));
}
function fitSceneToStage(stage,scene){
 const width=stage.clientWidth,height=stage.clientHeight;
 if(width<1||height<1||!scene)return null;
 // Give the children a stable budget from the actual stage, not outer viewport.
 scene.style.setProperty?.('--bd-stage-height',height+'px');
 const min=width<700?.88:.72;
 let scale=1;
 // Reflow to the logical width at each scale, instead of shrinking a
 // fixed-size desktop screenshot. CSS zoom affects both layout and hit targets.
 scene.style.zoom='1';scene.style.minHeight='0px';scene.style.maxWidth='none';scene.style.margin='0 auto';
 for(let i=0;i<4;i++){
  scene.style.width=Math.floor(width/scale)+'px';
  const natural=scene.scrollHeight;
  const next=Math.max(min,Math.min(scale,fitScale(height,natural,min)));
  if(Math.abs(next-scale)<.015)break;
  scale=next;
 }
 scene.style.width=Math.floor(width/scale)+'px';
 const natural=scene.scrollHeight;
 scene.style.minHeight=Math.max(natural,Math.floor(height/scale))+'px';
 scene.style.zoom=String(scale);
 return {scale,overflow:natural*scale>height+2};
}
function bindPresentationKeys(target,handler){
 target.addEventListener('keydown',handler,true);
 return ()=>target.removeEventListener('keydown',handler,true);
}
// Persist a stable fixture identity, not the index in the upcoming-match
// list (which changes when a completed game disappears).
const weekKey=w=>String(w??'').trim().toLowerCase().replace(/^week\s*/,'');
function recentWeekWindow(teams,fixtureWeek=null){
 const number=w=>{const key=weekKey(w);return /^\d+$/.test(key)&&Number(key)>0?Number(key):null;};
 const cutoff=number(fixtureWeek),weeks=[...new Set(teams.flatMap(t=>(t.recent||[]).map(g=>number(g.week)).filter(w=>w!==null&&(cutoff===null||w<cutoff))))].sort((a,b)=>b-a).slice(0,4);
 const allowed=new Set(weeks);
 return {weeks,heading:weeks.length?'Past '+weeks.length+' '+(weeks.length===1?'week':'weeks'):'No previous lineups',forTeam:t=>(t.recent||[]).filter(g=>allowed.has(number(g.week)))};
}
function fittedNameSize(base,width,measured){
 if(!(base>0)||!(width>0)||!(measured>width))return base;
 return Math.max(8,Math.min(base,Math.floor(base*(width-1)/measured*10)/10));
}
function fitPlayerNames(root){
 // Measure all labels at the original size first. Use one size per comparable
 // collection, rather than making short names large and long names tiny.
 const groups=['.bd-mon-top strong','.bd-six-slot strong','.bd-recent-mon small','.bd-core-player span:not(.mon-glyph)','.bd-transfer-player strong','.bd-move-identity strong','.bd-editorial-identity h4','.bs-player-name','.bs-regular-name','.bd-bring','.bd-six-slot small:not(.bd-slot-empty)'];
 for(const selector of groups){
  const nodes=[...root.querySelectorAll(selector)].filter(node=>!node.closest('.mon-glyph'));
  for(const node of nodes){node.classList.add('bd-fit-name');node.title=node.textContent;node.style.removeProperty('font-size');}
  const measurements=nodes.map(node=>({node,base:parseFloat(getComputedStyle(node).fontSize),width:node.clientWidth,measured:node.scrollWidth})).filter(x=>x.width>0&&x.base>0);
  if(!measurements.length)continue;
  const ratio=Math.min(1,...measurements.map(x=>fittedNameSize(x.base,x.width,x.measured)/x.base));
  for(const {node,base} of measurements){if(ratio<1)node.style.fontSize=Math.max(8,Math.floor(base*ratio*10)/10)+'px';}
  // Account for rounding and font hinting while preserving group consistency.
  for(let attempt=0;attempt<3&&measurements.some(x=>x.node.scrollWidth>x.node.clientWidth&&parseFloat(getComputedStyle(x.node).fontSize)>8);attempt++)for(const {node} of measurements)node.style.fontSize=Math.max(8,parseFloat(getComputedStyle(node).fontSize)-.5)+'px';
 }
}
function briefingKey(match,a,b){return JSON.stringify(match?['fixture',weekKey(match.week),match.home,match.away]:['custom',a,b||'']);}
const storyTypes={regulars:'The Regulars',versus:'Head-to-head',feature:'Spotlight',question:'Big question',movement:'Roster moves',custom:'Custom graphic'};
const transitionOptions={auto:'Weekly mix',shutter:'Diagonal shutter',push:'Side push',vertical:'Vertical reveal',zoom:'Camera push',cut:'Clean cut'};
const cleanTransition=v=>typeof v==='string'&&Object.hasOwn(transitionOptions,v)?v:'auto';
function resolveTransition(preference,week,index,override='auto'){
 const chosen=cleanTransition(override);if(chosen!=='auto')return chosen;
 const base=cleanTransition(preference);if(base!=='auto')return base;
 const w=Number(String(week??'').replace(/^week\s*/i,''));const n=Number.isFinite(w)?Math.max(0,Math.floor(w)):0;
 const styles=['shutter','push','vertical','zoom'];return styles[(n+Math.max(0,index||0))%styles.length];
}
const storyMetrics={none:'No statistic',kills:'KOs',damage:'Damage dealt',healing:'Healing provided',assists:'Assists',deaths:'Deaths',brings:'Brought'};
const storyText=(x,max)=>typeof x==='string'?x.slice(0,max):'';
function cleanStories(value){
 const source=Array.isArray(value)?value:[{type:'regulars',headline:'The Regulars'}];
 return source.slice(0,24).filter(x=>x&&Object.hasOwn(storyTypes,x.type)).map(x=>({type:x.type,headline:storyText(x.headline,100),body:storyText(x.body,420),players:(Array.isArray(x.players)?x.players:[]).slice(0,2).map(p=>({team:storyText(p?.team,160),id:storyText(p?.id,120),name:storyText(p?.name,120)})),metric:Object.hasOwn(storyMetrics,x.metric)?x.metric:'none',tone:['team','neutral','light','dark'].includes(x.tone)?x.tone:'team',movement:storyText(x.movement,2000),transition:cleanTransition(x.transition)}));
}
function storyStat(m,key){
 if(!m||key==='none')return null;
 if(key==='brings')return m.reviewedGames>0?{value:(m.bringExact?'':'≥')+bringCount(m),label:'Brought · '+m.reviewedGames+' reviewed games'}:null;
 if(num(m[key])===null)return null;
 return {value:fmt(m[key])+(['damage','healing'].includes(key)?'%':''),label:storyMetrics[key]+(m.performancePartial?' · recorded subtotal':'')};
}
function storySuggestions(teams,movements){
 const out=[];
 for(const t of teams)for(const m of t.roster){
  if(m.performancePartial||m.rosterTimingUnverified||!Number.isInteger(m.kills)||m.kills<3)continue;
  const target=(Math.floor(m.kills/5)+1)*5,remaining=target-m.kills;
  if(remaining<=2)out.push({type:'feature',headline:target+' KOs in sight',body:'',players:[{team:t.name,id:m.id,name:m.name}],metric:'kills'});
 }
 for(const movement of movements.slice(0,8))out.push({type:'movement',headline:'Roster changes',movement:movement.key});
 return cleanStories(out);
}
// Optional preparation prompts, not automatic conclusions or changes to the saved deck.
function editorialStarters(sides,deck=[]){
 const teams=sides.slice(0,2);
 const eligible=t=>(t?.roster||[]).filter(m=>!m.performancePartial&&!m.rosterTimingUnverified&&Number.isInteger(m.kills)&&m.kills>0).sort((a,b)=>b.kills-a.kills||a.name.localeCompare(b.name));
 const chosen=teams.map(t=>({t,m:eligible(t)[0]})).filter(x=>x.m);
 const player=x=>({team:x.t.name,id:x.m.id,name:x.m.name});
 const pair=chosen.length===2?chosen.map(player):[];
 const lead=[...chosen].sort((a,b)=>b.m.kills-a.m.kills||a.m.name.localeCompare(b.m.name))[0];
 const compare=pair.length===2?{type:'versus',headline:chosen[0].m.name+' vs '+chosen[1].m.name,body:'Recorded knockouts so far. Who will make the bigger impact in this matchup?',players:pair,metric:'kills'}:{type:'versus',headline:'The head-to-head',players:[],metric:'none'};
 const feature={type:'feature',headline:lead?'A player to watch: '+lead.m.name:'A player to watch',body:lead?'Can '+lead.m.name+' convert its recorded knockout output into another strong performance?':'',players:lead?[player(lead)]:[],metric:lead?'kills':'none'};
 const regulars=teams.map(t=>({t,...lineupStory(t)}));
 // Ask about an actual revealed move when available. A revealed move is evidence
 // of past usage, never a prediction of the next set or a tactical conclusion.
 const knownMoves=teams.flatMap(t=>t.roster.filter(m=>!m.rosterTimingUnverified).flatMap(m=>(m.observedMoves||[]).filter(v=>typeof v.name==='string'&&v.name&&Number.isInteger(v.games)&&v.games>0).map(v=>({t,m,v}))));
 knownMoves.sort((a,b)=>b.v.games-a.v.games||a.m.name.localeCompare(b.m.name)||a.v.name.localeCompare(b.v.name));
 const move=knownMoves.find(x=>!lead||x.m.id!==lead.m.id||x.t.name!==lead.t.name)||knownMoves[0];
 const core=regulars.find(x=>x.regulars.length>0);
 let question={type:'question',headline:'What will decide this matchup?',players:[],metric:'none'};
 if(move){
  question={type:'question',headline:'Will '+move.m.name+' reveal something new?',body:move.v.name+' has been observed in '+move.v.games+' recorded '+(move.v.games===1?'game':'games')+'. Will the same approach return, or will the set change?',players:[player(move)],metric:'none'};
 }else if(core){
  const m=core.regulars[0];
  question={type:'question',headline:'Stick with '+m.name+', or change the plan?',body:m.name+' appeared in all '+core.games+' recorded games. Will '+core.t.name+' keep its regular selection?',players:[player({t:core.t,m})],metric:'none'};
 }
 const candidates=[compare,feature,question,{type:'regulars',headline:'The Regulars'}];
 const seen=new Set(deck.map(s=>s.type));
 return cleanStories(candidates.filter(s=>(s.type!=='versus'||teams.length===2)&&!seen.has(s.type)));
}
function storyStep(index,count,delta){const next=index+delta;return next>=0&&next<count?next:null;}
const prepMemory=new Map();
function featuredPlayers(team,pins=[],predicted=[]){
 const roster=team.roster||[],byId=new Map(roster.map(m=>[m.id,m])),slots=Array(Math.min(5,roster.length)).fill(null),seen=new Set();
 for(let i=0;i<slots.length;i++)if(byId.has(pins[i])&&!seen.has(pins[i])){slots[i]=byId.get(pins[i]);seen.add(pins[i]);}
 const ranked=[...roster].sort((a,b)=>Number(predicted.includes(b.id))-Number(predicted.includes(a.id))||bringCount(b)-bringCount(a)||(num(b.kills)??-1)-(num(a.kills)??-1));
 for(let i=0;i<slots.length;i++)if(!slots[i]){const m=ranked.find(x=>!seen.has(x.id));if(m){slots[i]=m;seen.add(m.id);}}
 return slots.filter(Boolean);
}
// Poster uses at most two wings. Migrate older five-slot choices in
// priority order without changing the stored preferences until edited.
function posterPins(pins=[]){const result=[pins[0]||null,pins[1]||null,pins[2]||null];for(const id of pins.slice(3)){if(!id||result.includes(id))continue;const i=result.findIndex((v,k)=>k>0&&!v);if(i>0)result[i]=id;}return result;}
function scoutingCandidates(team){
 return (team?.roster||[]).filter(m=>Array.isArray(m.observedMoves)&&m.observedMoves.length>0);
}
function scoutingPlayer(team,preset){
 const candidates=scoutingCandidates(team);return candidates.find(m=>m.id===preset)||candidates[0]||null;
}
function cleanBriefing(value,teams=[]){
 const picks=new Map(),allowed=new Map(teams.map(t=>[t.name,new Set(t.roster.map(m=>m.id))]));
 for(const entry of Array.isArray(value?.picks)?value.picks:[]){
  if(!Array.isArray(entry)||entry.length!==2||!allowed.has(entry[0])||!Array.isArray(entry[1]))continue;
  picks.set(entry[0],new Set([...new Set(entry[1].filter(id=>allowed.get(entry[0]).has(id)))].slice(0,6)));
 }
 const openingPins=new Map();for(const entry of Array.isArray(value?.openingPins)?value.openingPins:[]){if(Array.isArray(entry)&&allowed.has(entry[0])&&Array.isArray(entry[1]))openingPins.set(entry[0],entry[1].slice(0,5).map(id=>allowed.get(entry[0]).has(id)?id:null));}
 const scoutingPins=new Map();for(const row of Array.isArray(value?.scoutingPins)?value.scoutingPins:[]){if(Array.isArray(row)&&row.length===2&&allowed.get(row[0])?.has(row[1]))scoutingPins.set(row[0],row[1]);}
 const stories=cleanStories(value?.stories);
 return {picks,openingPins,scoutingPins,stories,transition:cleanTransition(value?.transition),storyIndex:Math.max(0,Math.min(stories.length-1,Number.isInteger(value?.storyIndex)?value.storyIndex:0)),notes:typeof value?.notes==='string'?value.notes.slice(0,20000):'',chapter:chapters.some(c=>c[0]===value?.chapter)?value.chapter:'overview',metric:metricsList.some(m=>m[0]===value?.metric)?value.metric:'kills'};
}
function briefingStore(storage,scope){
 const enabled=scope.length===3&&scope.every(x=>typeof x==='string'&&x.length>0);
 const prefix='lamina:broadcast-prep:'+JSON.stringify(scope)+':';
 const memory=enabled&&!storage?.cloud?prepMemory:new Map();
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
 save:(key,state)=>write('fixture:'+key,{picks:[...state.picks].map(([t,ids])=>[t,[...ids]]),openingPins:[...(state.openingPins||new Map())],scoutingPins:[...(state.scoutingPins||new Map())],notes:state.notes.slice(0,20000),chapter:state.chapter,metric:state.metric,stories:cleanStories(state.stories),transition:cleanTransition(state.transition),storyIndex:state.storyIndex})};
}
function restoreSelection(saved,matches,teams){
 if(typeof saved!=='string')return null;
 const index=matches.findIndex(m=>briefingKey(m)===saved);
 if(index>=0)return {fixture:String(index),a:matches[index].home,b:matches[index].away};
 try{const v=JSON.parse(saved);if(v.length===3&&v[0]==='custom'&&teams.some(t=>t.name===v[1])&&(!v[2]||teams.some(t=>t.name===v[2]))&&v[1]!==v[2])return {fixture:'custom',a:v[1],b:v[2]||''};}catch{}
 return null;
}
function render(root,data,u){
 const {el,btn,icon:workspaceIcon,heading,childrenEmpty,valid,accountId,sync}=u;
 const icon=(availability,name)=>workspaceIcon(availability,name,'broadcast');
 const haloPalette={normal:'#b4b8bf',fire:'#ff8a43',water:'#56aaff',electric:'#ffda59',grass:'#83ce6e',ice:'#9de8f7',fighting:'#e77b68',poison:'#bd83e9',ground:'#d2ac75',flying:'#9abdf7',psychic:'#f986b3',bug:'#a8c85b',rock:'#c9b574',ghost:'#a293e9',dragon:'#8f9aff',dark:'#9a849f',steel:'#a8c7d8',fairy:'#efa3d4'};
 function halo(node,name){const types=window.SBL?.pokemonTypes?.lookupTypes(name)||[];node.style.setProperty('--bd-halo',haloPalette[types[0]]||'#a7b9d0');node.classList.add('bd-type-halo');return node;}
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
 const states=new Map();let storyIndex=0,presentation=false,cleanRecording=false,chapter='overview',metricKey='kills',editChapter='overview',releaseKeys=null,lifeObserver=null;
 let fitObserver=null,fitFrame=0,leaving=null,leaveTimer=0,fitStamp=null,introGeneration=0,slideDirection=1,grid=null;
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
 let motionEnabled=true;
 const motionOn=()=>presentation&&motionEnabled&&!reduced();
 function disposeGrid(){if(grid){grid.dispose();grid=null;delete window.__broadcast;}}
 function removeLeaving(){if(leaveTimer)clearTimeout(leaveTimer);leaveTimer=0;leaving?.remove();leaving=null;stage.firstElementChild?.classList.remove('bd-scene-arrive');stage.classList.remove('bd-stage-transitioning');}
 function departScene(transition){
  for(const slot of ['scout-0','scout-1','story-0','story-1'])window.LaminaHdMotion?.stop(slot);
  removeLeaving();const previous=stage.firstElementChild;disposeGrid();
  if(!motionOn()||transition==='cut'||!previous||previous.dataset.onAir!=='true')return null;
  // Preserve the actual outgoing frame without interactive/focusable copies.
  // The new scene remains the first child, so fitting and player navigation
  // never target the fading frame. No layout or scroll geometry is animated.
  const overlay=el('div','bd-motion-outgoing');overlay.inert=true;overlay.setAttribute('aria-hidden','true');overlay.dataset.transition=transition;overlay.dataset.direction=slideDirection<0?'back':'next';
  overlay.style.height=stage.clientHeight+'px';overlay.style.top='0px';
  previous.classList.remove('bd-scene-arrive');previous.style.marginTop=(-stage.scrollTop/(Number(previous.style.zoom)||1))+'px';overlay.append(previous);return overlay;
 }
 function finishSwap(scene,outgoing){
  if(!outgoing)return;
  leaving=outgoing;stage.classList.add('bd-stage-transitioning');stage.append(outgoing);
  outgoing.addEventListener('animationend',e=>{if(e.target===outgoing&&leaving===outgoing)removeLeaving();});
  leaveTimer=setTimeout(()=>{if(leaving===outgoing)removeLeaving();},700);
 }
 function waitForIntro(scene){
  if(grid)return;
  const generation=++introGeneration;
  if(!motionOn())return;
  const images=[...scene.querySelectorAll('.bd-matchday-model img')];
  // Decode already requested assets before the reveal; never wait forever on
  // a remote sprite. A late asset can still appear using the existing fallback.
  const ready=Promise.allSettled(images.map(img=>img.decode?.()));
  Promise.race([ready,new Promise(resolve=>setTimeout(resolve,850))]).then(()=>{
   if(generation!==introGeneration||!valid()||stage.firstElementChild!==scene)return;
   scene.classList.remove('bd-intro-wait');if(motionOn())scene.classList.add('bd-intro-run');
  });
 }
 function replayIntro(){
  if(!presentation||spotlight.open)return;
  if(grid&&chapter==='opening'){if(motionOn())grid.play();else grid.skipToHold();return;}
  chapter='opening';slideDirection=1;paint();
 }
 function fitNow(force=false){
  if(!presentation||!valid())return;
  const scene=stage.firstElementChild;if(!scene)return;
  const w=stage.clientWidth,h=stage.clientHeight;if(w<1||h<1)return;
  if(!force&&fitStamp?.scene===scene&&fitStamp.w===w&&fitStamp.h===h)return;
  fitStamp={scene,w,h};
  if(scene.classList.contains('bd-grid-active')){scene.style.setProperty('--bd-stage-height',h+'px');scene.style.width='100%';scene.style.height=h+'px';scene.style.minHeight='0px';scene.style.zoom='1';}else fitSceneToStage(stage,scene);
 }
 function queueFit(force=false){if(!presentation||!valid())return;if(fitFrame)cancelAnimationFrame(fitFrame);fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitNow(force===true);queueNames();});}
 let nameFrame=0;
 function queueNames(){if(nameFrame)cancelAnimationFrame(nameFrame);nameFrame=requestAnimationFrame(()=>{nameFrame=0;if(valid()&&desk.isConnected)fitPlayerNames(stage.firstElementChild||stage);});}
 // Observe the stage in both preparation and presentation, including zoom.
 if(typeof ResizeObserver==='function'){
  let lastWidth=-1;
  const nameObserver=new ResizeObserver(()=>{if(!desk.isConnected||!valid()){nameObserver.disconnect();return;}if(stage.clientWidth!==lastWidth){lastWidth=stage.clientWidth;queueNames();}});
  nameObserver.observe(stage);
 }
 document.fonts?.ready?.then(()=>{if(desk.isConnected&&valid()){queueNames();queueFit();}});
 function stopKeys(preserveWarm=false){introGeneration++;if(preserveWarm){for(const slot of ['spotlight','scout-0','scout-1','story-0','story-1','highlight-0','highlight-1'])window.LaminaHdMotion?.stop(slot);}else window.LaminaHdMotion?.stop();clearTimeout(sceneWarmTimer);clearTimeout(warmTimer);disposeGrid();removeLeaving();releaseKeys?.();releaseKeys=null;lifeObserver?.disconnect();lifeObserver=null;fitObserver?.disconnect();fitObserver=null;if(fitFrame)cancelAnimationFrame(fitFrame);fitFrame=0;window.removeEventListener('resize',queueFit);}
 // Artwork has reserved dimensions; late loads must not rescale a whole on-air scene.
 function startKeys(){stopKeys(true);releaseKeys=bindPresentationKeys(window,onPresentationKey);lifeObserver=new MutationObserver(()=>{if(!desk.isConnected||!valid()){stopKeys();}});lifeObserver.observe(document.body,{childList:true,subtree:true});if(typeof ResizeObserver==='function'){fitObserver=new ResizeObserver(queueFit);fitObserver.observe(stage);}window.addEventListener('resize',queueFit);}
 let storage=sync||null;try{if(!storage&&accountId&&data.league?.leagueId&&data.season?.id)storage=window.localStorage;}catch{}
 const motionKey='lamina:broadcast-prep:'+JSON.stringify([accountId||'',data.league?.leagueId||'',data.season?.id||''])+':motion';
 try{motionEnabled=storage?.getItem(motionKey)!=='false';}catch{}desk.classList.toggle('bd-motion-off',!motionEnabled);
 const cards=cardStore(storage,[accountId||'session',data.league?.leagueId||'',data.season?.id||'']);
 const prep=briefingStore(storage,[accountId||'',data.league?.leagueId||'',data.season?.id||'']);
 const savedSelection=restoreSelection(prep.last(),matches,teams);
 if(savedSelection){fixture.value=savedSelection.fixture;teamA.value=savedSelection.a;teamB.value=savedSelection.b;}
 const spotlight=el('dialog','bd-spotlight-dialog');spotlight.setAttribute('aria-label','Player spotlight');desk.append(spotlight);
 let activeSpotlight=null,returnFocus=null,spotlightDeck=[],suspendedGrid=null;const portraitCache=new Map(),PORTRAIT_LIMIT=8;let warmTimer=0,sceneWarmTimer=0;
 spotlight.addEventListener('close',()=>{if(spotlight.open)return;activeSpotlight=null;window.LaminaHdMotion?.stop('spotlight');clearTimeout(warmTimer);warmTimer=0;spotlightDeck=[];spotlight.replaceChildren();if(suspendedGrid===grid)grid?.resume();suspendedGrid=null;if(valid()){if(presentation){activateScouts(stage.firstElementChild);activateStory(stage.firstElementChild);}const target=returnFocus?.isConnected&&returnFocus.getClientRects().length?returnFocus:desk;target.focus({preventScroll:true});}returnFocus=null;});
 spotlight.addEventListener('click',e=>{if(e.target===spotlight)closeSpotlight();});
 function closeSpotlight(){if(!spotlight.open)return;window.LaminaHdMotion?.stop('spotlight');spotlight.close();if(suspendedGrid===grid)grid?.resume();suspendedGrid=null;}
 function openSpotlight(t,m,edit=false){
  if(!valid()||!m||!t)return;
  const switching=spotlight.open;if(!switching){returnFocus=document.activeElement;spotlightDeck=scenePlayers();suspendedGrid=grid;grid?.suspend();window.LaminaHdMotion?.stopScene();}
  activeSpotlight={t,m};renderSpotlight(t,m,edit&&!presentation);
  if(!spotlight.open){try{spotlight.showModal();}catch{activeSpotlight=null;if(suspendedGrid===grid)grid?.resume();suspendedGrid=null;message.textContent='Unable to open the player card.';return;}}
  if(presentation)spotlight.firstElementChild?.focus({preventScroll:true});
  spotlight.scrollTop=0;queuePortraitWarmup(t,m);
 }
 function portrait(name){if(portraitCache.has(name)){const node=portraitCache.get(name);portraitCache.delete(name);portraitCache.set(name,node);return node;}const node=workspaceIcon('taken',name,'broadcast'),img=node.querySelector('img');if(img)img.loading='eager';portraitCache.set(name,node);while(portraitCache.size>PORTRAIT_LIMIT)portraitCache.delete(portraitCache.keys().next().value);return node;}
 function queuePortraitWarmup(t,m){clearTimeout(warmTimer);clearTimeout(sceneWarmTimer);const deck=spotlightDeck.length?spotlightDeck:t.roster.map(m=>({t,m}));warmTimer=setTimeout(()=>{if(!spotlight.open||!valid()||!activeSpotlight||!desk.isConnected)return;const names=[];for(const delta of [1,-1]){const p=nextPlayer(deck,{t,m},delta);if(p){portrait(p.m.name);names.push(p.m.name);}}window.LaminaHdMotion?.warm(names,{motion:motionEnabled&&!reduced(),recording:presentation});},180);}
 function warmScene(sides){
  clearTimeout(sceneWarmTimer);sceneWarmTimer=setTimeout(()=>{
   if(!valid()||!desk.isConnected||spotlight.open||!motionEnabled||reduced())return;
   const state=current(),scouts=sides.map(t=>scoutingPlayer(t,state.scoutingPins.get(t.name))).filter(Boolean).map(m=>m.name);
   const visible=[...stage.firstElementChild?.querySelectorAll('[data-scout-motion]')||[]].map(n=>n.dataset.scoutMotion);
   const featured=sides.flatMap(t=>featuredPlayers(t,posterPins(state.openingPins.get(t.name)||[]),[...(state.picks.get(t.name)||[])]).map(m=>m.name));
   const nextScouts=visible.flatMap(name=>{const t=sides.find(t=>t.roster.some(m=>m.name===name));const roster=scoutingCandidates(t),i=roster.findIndex(m=>m.name===name);return roster.length>1?[roster[(i+1)%roster.length].name]:[];});
   const aces=sides.flatMap(t=>featuredPlayers(t,posterPins(state.openingPins.get(t.name)||[]),[...(state.picks.get(t.name)||[])]).slice(0,1).map(m=>m.name));
   const upcoming=state.stories.slice(chapter==='story'?storyIndex+1:0).find(s=>['feature','versus','question','custom'].includes(s.type));
   const storyNames=(upcoming?.players||[]).map(p=>sides.find(t=>t.name===p.team)?.roster.find(m=>m.id===p.id)?.name).filter(Boolean);
   const names=chapter==='opening'?[...aces,...scouts]:chapter==='moves'?[...nextScouts,...storyNames,...scouts]:chapter==='story'?[...storyNames,...featured]:chapter==='prediction'?[...scouts,...storyNames,...aces]:[...aces,...scouts,...storyNames];
   if(presentation&&chapter==='opening')return;window.LaminaHdMotion?.warm(names,{motion:true,recording:presentation});
  },350);
 }
 function activateScouts(root){for(const art of root?.querySelectorAll('[data-scout-motion]')||[]){window.LaminaHdMotion?.attach(art.querySelector('.mon-glyph'),art.dataset.scoutMotion,{slot:art.dataset.scoutSlot,motion:motionEnabled&&!reduced()});}}
 function activateStory(root){if(!presentation)return;for(const [i,art] of [...root?.querySelectorAll('[data-story-motion]')||[]].slice(0,2).entries()){window.LaminaHdMotion?.attach(art.querySelector('.mon-glyph'),art.dataset.storyMotion,{slot:'story-'+i,motion:motionEnabled&&!reduced()});}}
 function markPlayer(button,t,m){button.dataset.bdPlayer=playerKey(t.name,m.id);return button;}
 function scenePlayers(){
  const players=new Map(teams.flatMap(t=>t.roster.map(m=>[playerKey(t.name,m.id),{t,m}])));
  return [...(stage.firstElementChild||stage).querySelectorAll('[data-bd-player]')].filter(button=>button.getClientRects().length>0).map(button=>players.get(button.dataset.bdPlayer)).filter(Boolean);
 }
 function cyclePlayer(delta){
  if(!activeSpotlight)return;
  const deck=spotlightDeck,current=activeSpotlight;
  const candidate=nextPlayer(deck.length?deck:current.t.roster.map(m=>({t:current.t,m})),current,delta);
  if(candidate&&playerKey(candidate.t.name,candidate.m.id)!==playerKey(current.t.name,current.m.id))openSpotlight(candidate.t,candidate.m);
 }
 function spotlightButton(t,m,child,cls='bd-spot-trigger'){
  const button=btn('',()=>openSpotlight(t,m),cls);button.setAttribute('aria-label','Player spotlight: '+m.name);if(child)button.append(child);return markPlayer(button,t,m);
 }
 function renderSpotlight(t,m,edit){
  window.LaminaHdMotion?.stop('spotlight');
  const switching=spotlight.open;
  const saved=cards.get(t.name,m.id),shell=tint(el('article','bd-spotlight'+(switching?' bd-spot-switch':'')),t);shell.tabIndex=-1;
  const toolbar=el('div','bd-spot-toolbar');toolbar.append(el('span','bd-eyebrow','LAMINA · PLAYER SPOTLIGHT'));
  const close=btn('Close ×',()=>closeSpotlight(),'bd-spot-control');close.setAttribute('aria-label','Close player spotlight');
  const spotActions=el('div','bd-spot-actions');
  if(presentation){spotActions.append(btn('‹',()=>cyclePlayer(-1),'bd-spot-control'),btn('›',()=>cyclePlayer(1),'bd-spot-control'));spotActions.children[0].setAttribute('aria-label','Previous player');spotActions.children[1].setAttribute('aria-label','Next player');}
  spotActions.append(close);toolbar.append(spotActions);shell.append(toolbar);
  const hero=el('div','bd-spot-hero'),art=el('div','bd-spot-art'),identity=el('div','bd-spot-identity');
  art.append(el('span','bd-spot-number',m.points==null?'':String(m.points)),portrait(m.name));halo(art,m.name);art.classList.add('bd-spot-atomic');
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
   const reset=btn('Reset custom text',()=>{const ok=cards.reset(t.name,m.id);renderSpotlight(t,m,false);if(!ok)message.textContent='Reset could not be saved; check your sync status.';},'bd-spot-control');reset.type='button';
   buttons.append(save,cancel,reset);form.append(buttons,el('p','bd-spot-source','Custom text is private to your account, league, season and Pokémon. It is not an official statistic.'));
   form.addEventListener('submit',e=>{e.preventDefault();if(!valid()||presentation)return;const value=Object.fromEntries(Object.entries(fields).map(([k,input])=>[k,input.value]));value.hideStats=check.checked;const ok=cards.save(t.name,m.id,value);renderSpotlight(t,m,false);if(!ok)spotlight.firstElementChild?.append(el('p','bd-spot-source','Save unavailable; check your sync status.'));});
   shell.append(form);
  }else if(!presentation){const editButton=btn('Edit spotlight',()=>renderSpotlight(t,m,true),'bd-spot-control');shell.append(editButton);}
  spotlight.replaceChildren(shell);if(!edit)window.LaminaHdMotion?.attach(art.querySelector('.mon-glyph'),m.name,{motion:motionEnabled&&!reduced()});
 }

 const key=()=>briefingKey(fixture.value==='custom'?null:matches[Number(fixture.value)],teamA.value,teamB.value);
 const selectedTeams=()=>teams.filter(t=>t.name===teamA.value||t.name===teamB.value);
 const current=()=>{const k=key();if(!states.has(k))states.set(k,prep.get(k,selectedTeams()));return states.get(k);};
 const picked=t=>{const s=current();if(!s.picks.has(t.name))s.picks.set(t.name,new Set());return s.picks.get(t.name);};
 const saveStatus=el('p','bd-save-status muted');saveStatus.setAttribute('role','status');
 function savePreparation(){
  if(!valid()||presentation)return;
  const state=current();state.chapter=chapter;state.metric=metricKey;state.storyIndex=storyIndex;
  const saved=prep.save(key(),state),selected=prep.select(key());
  if(!sync)saveStatus.textContent=saved&&selected?'Saved locally only. Cloud sync unavailable.':'Browser storage unavailable. Preparation may not survive a refresh.';
 }
 function restorePreparation(){const state=current();chapter=state.chapter;metricKey=state.metric;storyIndex=state.storyIndex;}
 restorePreparation();
 saveStatus.textContent=savedSelection?'Saved preparation restored locally.':'Local storage only; cloud sync unavailable.';
 if(sync){const retry=btn('Retry sync',()=>sync.retry(),'small-button'),recover=btn('Copy unsynced changes',async()=>{try{await navigator.clipboard.writeText(sync.recovery());message.textContent='Unsynced changes copied for recovery.';}catch{message.textContent='Unable to copy recovery data.';}},'small-button');
 const syncActions=el('div','bd-sync-actions');syncActions.append(retry,recover);sync.subscribe(value=>{if(!valid())return;saveStatus.textContent=value;syncActions.hidden=!sync.pendingCount;retry.hidden=!!sync.conflictCount||!sync.ready;recover.hidden=!sync.pendingCount;});desk.append(syncActions);}
 const full=btn('Presentation mode',async()=>{
  if(!valid())return;
  closeSpotlight();if(!presentation)savePreparation();presentation=!presentation;if(presentation){editChapter=chapter;chapter='opening';startKeys();}else{restorePreparation();stopKeys();}desk.classList.toggle('bd-presenting',presentation);desk.classList.toggle('bd-motion-off',!motionEnabled);setClean(false);full.textContent=presentation?'Exit presentation':'Presentation mode';paint();desk.focus({preventScroll:true});
  if(presentation){/* Use F11 / OBS for native screen capture without the browser fullscreen toast. */if(valid()&&!spotlight.open)desk.focus({preventScroll:true});}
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
  lines.push('','Storylines',...current().stories.map(s=>[s.headline||storyTypes[s.type],s.body].filter(Boolean).join(': ')).map(s=>'- '+s),'','My notes',current().notes||'');
  try{await navigator.clipboard.writeText(lines.join('\n'));message.textContent='Video outline copied.';}catch{message.textContent='Clipboard unavailable. Select and copy the displayed notes.';}
 },'small-button');
 const clean=btn('Hide controls (H)',()=>setClean(!cleanRecording),'small-button bd-clean-toggle');
 clean.setAttribute('aria-keyshortcuts','H');
 function setClean(value){cleanRecording=!!value&&presentation;desk.classList.toggle('bd-clean-recording',cleanRecording);clean.textContent=cleanRecording?'Show controls (H)':'Hide controls (H)';clean.setAttribute('aria-pressed',String(cleanRecording));queueFit();if(presentation&&!spotlight.open)desk.focus({preventScroll:true});}
 const replay=btn('Replay intro (R)',replayIntro,'small-button bd-motion-replay');replay.setAttribute('aria-keyshortcuts','R');
 const motion=btn(motionEnabled?'Motion: On':'Motion: Off',()=>{motionEnabled=!motionEnabled;try{storage?.setItem(motionKey,JSON.stringify(motionEnabled));}catch{}desk.classList.toggle('bd-motion-off',!motionEnabled);motion.textContent=motionEnabled?'Motion: On':'Motion: Off';motion.setAttribute('aria-pressed',String(motionEnabled));if(!motionEnabled){window.LaminaHdMotion?.stop();introGeneration++;removeLeaving();grid?.skipToHold();stage.firstElementChild?.classList.remove('bd-intro-wait','bd-intro-run','bd-scene-arrive');}else{grid?.setHoldMode('ambient');activateScouts(stage.firstElementChild);activateStory(stage.firstElementChild);warmScene(selectedTeams());}},'small-button bd-motion-toggle');motion.setAttribute('aria-pressed',String(motionEnabled));
 const thumbnailDialog=el('dialog','bd-thumbnail-dialog');thumbnailDialog.setAttribute('aria-label','YouTube thumbnail creator');desk.append(thumbnailDialog);
 thumbnailDialog.addEventListener('click',e=>{if(e.target===thumbnailDialog)thumbnailDialog.close();});
 const thumbnail=btn('Create thumbnail',()=>{
  if(!valid()||presentation)return;
  const [a,b]=[teams.find(t=>t.name===teamA.value),teams.find(t=>t.name===teamB.value)];
  if(!a||!b||a.name===b.name){message.textContent='Select two different teams first.';return;}
  const api=window.LaminaThumbnail;if(!api){message.textContent='Thumbnail creator unavailable; refresh the page.';return;}
  const selected=fixture.value==='custom'?null:matches[Number(fixture.value)];
  thumbnailDialog.replaceChildren();
  const shell=el('div','bd-thumbnail-shell'),bar=el('div','bd-thumbnail-head'),canvas=el('canvas','bd-thumbnail-canvas'),settings=el('div','bd-thumbnail-settings'),status=el('p','muted small','1280 × 720 · PNG · 16:9');
  canvas.setAttribute('aria-label',a.name+' versus '+b.name+' thumbnail preview');
  bar.append(el('h3','','YouTube thumbnail'),btn('Close ×',()=>thumbnailDialog.close(),'small-button'));
  const subtitle=el('input');subtitle.type='text';subtitle.maxLength=60;subtitle.value='Pre-game';subtitle.setAttribute('aria-label','Thumbnail subtitle');
  const field=el('label','filter-field','Subtitle');field.append(subtitle);
  const check=(name,on)=>{const label=el('label','bd-thumbnail-check'),input=el('input');input.type='checkbox';input.checked=on;label.append(input,el('span','',name));settings.append(label);return input;};
  settings.append(field);const showSubtitle=check('Show subtitle',true),showWeek=check('Show fixture week',!!selected);showWeek.disabled=!selected;
  let currentModel=null;
  function draw(){currentModel=api.model(a,b,data.league?.leagueName,selected?.week,{subtitle:subtitle.value,showSubtitle:showSubtitle.checked,showWeek:showWeek.checked});if(!api.paint(canvas,currentModel))status.textContent='Unable to render the thumbnail.';}
  for(const input of [subtitle,showSubtitle,showWeek])input.addEventListener('input',draw);
  const download=btn('Export PNG',()=>{if(!valid()||!thumbnailDialog.open||!currentModel)return;const file=api.filename(currentModel);canvas.toBlob(blob=>{if(!blob||!valid()||!thumbnailDialog.open){status.textContent='Export unavailable.';return;}const url=URL.createObjectURL(blob),link=el('a');link.href=url;link.download=file;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');},'primary-action');
  shell.append(bar,canvas,settings,download,status);thumbnailDialog.append(shell);draw();thumbnailDialog.showModal();
 },'small-button bd-edit');
 actions.append(full,clean,replay,motion,thumbnail,copy);desk.append(controls,saveStatus,message);
 desk.append(el('p','bd-recording-help muted','Presentation: ← / → change scenes or players; ↑ / ↓ scroll if needed; H hides or restores controls; Q exits.'));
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
 const go=(id,lastStory=false)=>{if(spotlight.open||!chapters.some(c=>c[0]===id)||id===chapter)return;slideDirection=chapters.findIndex(c=>c[0]===id)>=chapters.findIndex(c=>c[0]===chapter)?1:-1;chapter=id;if(presentation&&id==='story')storyIndex=lastStory?Math.max(0,current().stories.length-1):0;savePreparation();paint();};
 const step=delta=>{
 slideDirection=delta;
 if(chapter==='story'&&presentation){const i=storyStep(storyIndex,current().stories.length,delta);if(i!==null){storyIndex=i;paint();return;}}
 const index=chapters.findIndex(c=>c[0]===chapter)+delta;if(chapters[index])go(chapters[index][0],delta<0);
 };
 const prev=btn('‹ Back',()=>step(-1),'bd-nav-arrow'),next=btn('Next ›',()=>step(1),'bd-nav-arrow');
 for(const [id,label] of chapters){const b=btn(label,()=>go(id),'bd-chapter');navButtons.set(id,b);navStrip.append(b);}
 nav.append(prev,navStrip,navStep,next);desk.insertBefore(nav,stage);
 function onPresentationKey(e){
  if(!presentation||!valid()||!desk.isConnected){stopKeys();return;}
  if(e.defaultPrevented)return;
  if(e.key==='Escape'){if(spotlight.open){e.preventDefault();closeSpotlight();}else if(!document.fullscreenElement){e.preventDefault();full.click();}return;}
  const command=presentationCommand(e,spotlight.open);if(!command)return;if((command.kind==='skipIntro'||command.kind==='lockHold')&&(!grid||chapter!=='opening'))return;
  e.preventDefault();e.stopPropagation();
  if(command.kind==='player')cyclePlayer(command.delta);
  else if(command.kind==='scene'){step(command.delta);desk.focus({preventScroll:true});}
  else if(command.kind==='chrome'){if(!e.repeat)setClean(!cleanRecording);}
  else if(command.kind==='replayIntro'){if(!e.repeat)replayIntro();}
  else if(command.kind==='skipIntro'){if(grid&&chapter==='opening')grid.skipToHold();}
  else if(command.kind==='lockHold'){if(grid&&chapter==='opening'&&!e.repeat)grid.setHoldMode(grid.holdMode==='locked'&&motionOn()?'ambient':'locked');}
  else if(command.kind==='exit'){if(!e.repeat)full.click();}
  else if(command.kind==='scroll'){stage.scrollBy({top:command.delta*120,behavior:'instant'});}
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
  const section=el('section','bd-band'),head=el('header','bd-band-head');head.append(el('h3','',title));if(description&&!presentation)head.append(el('p','muted',description));section.append(head);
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
 function historyPanel(box,t,recent=t.recent){
  if(!recent.length){box.append(el('p','muted bd-empty','No analysed matches yet.'));return;}
  const history=el('div','bd-history-grid');history.style.setProperty('--bd-games',String(recent.length));box.append(history);
  for(const g of recent){
   const row=el('div','bd-recent'),head=el('div','bd-recent-head'),result=g.winner==='W'?'Win':g.winner==='L'?'Loss':'Result unavailable';
   head.append(el('strong','','Week '+String(g.week).replace(/^week\s*/i,'')+' · '+g.opponent),el('span','bd-result'+(g.winner==='W'?' bd-win':g.winner==='L'?' bd-loss':''),result));row.append(head);if(!g.complete)row.append(el('p','bd-small muted',g.lineupSource==='observed'?'Replay lineup · roster match incomplete':'Some lineup slots unknown'));
   const mons=el('div','bd-recent-mons');for(const name of g.lineup){const matched=t.roster.find(m=>m.name===name||m.id===name.toLowerCase().replace(/\s+/g,'-'));const mon=matched?spotlightButton(t,matched,null,'bd-recent-mon'):el('span','bd-recent-mon');mon.append(icon('taken',name),el('small','',name));mons.append(mon);}for(let i=g.lineup.length;i<6;i++){const unknown=el('span','bd-recent-mon bd-recent-unknown');unknown.append(el('span','bd-slot-empty','?'),el('small','','Unknown'));mons.append(unknown);}row.append(mons);history.append(row);
  }
 }
 function movesPanel(box,t,sideIndex=0){
  const candidates=scoutingCandidates(t),state=current(),pins=state.scoutingPins;
  const select=el('select','bd-scout-select'),label=el('label','filter-field','Starting Pokémon');
  select.setAttribute('aria-label','Starting Pokémon for '+t.name);
  label.append(select);
  const auto=new Option('Automatic (first recorded player)','');select.append(auto);
  for(const m of candidates)select.append(new Option(m.name,m.id));
  select.value=candidates.some(m=>m.id===pins.get(t.name))?pins.get(t.name):'';
  if(!presentation){box.append(label,el('p','muted bd-small','Choose the player shown first when recording. Changes save with this fixture.'));}
  const body=el('div','bd-scout-body'),rail=el('div','bd-scout-rail'),sheet=el('section','bd-scout-sheet');
  rail.setAttribute('aria-label','Scouted Pokémon for '+t.name);body.append(rail,sheet);box.append(body);
  if(!candidates.length){sheet.append(el('p','bd-empty muted','No recorded moves.'));select.disabled=true;return;}
  let active=scoutingPlayer(t,pins.get(t.name));
  const buttons=new Map();
  for(const m of candidates){
   const choose=btn('',()=>{if(active===m)return;active=m;if(!presentation){pins.set(t.name,m.id);select.value=m.id;savePreparation();}draw();},'bd-scout-choice');
   choose.append(icon('taken',m.name),el('span','',m.name));choose.setAttribute('aria-label','Scout '+m.name);buttons.set(m.id,choose);rail.append(choose);
  }
  select.addEventListener('change',()=>{if(!valid()||presentation)return;if(select.value)pins.set(t.name,select.value);else pins.delete(t.name);active=scoutingPlayer(t,select.value);savePreparation();draw();});
  function draw(){
   for(const [id,button] of buttons)button.setAttribute('aria-pressed',String(id===active.id));
   const header=el('div','bd-scout-header'),art=spotlightButton(t,active,icon('taken',active.name),'bd-scout-art'),info=el('div','bd-scout-info');art.classList.add('bd-spot-atomic');art.dataset.scoutMotion=active.name;art.dataset.scoutSlot='scout-'+sideIndex;
   info.append(el('span','bd-eyebrow','Observed moves'),el('h4','',active.name),el('span','bd-small muted','Seen in '+active.enteredGames+' '+(active.enteredGames===1?'game':'games')));header.append(art,info);
   const list=el('div','bd-scout-moves');
   for(let i=0;i<8;i++){const move=active.observedMoves[i],row=el('div','bd-scout-move'+(move?'':' bd-scout-empty'));row.append(el('span','',move?.name||''),el('strong','',move?move.games+' '+(move.games===1?'game':'games'):''));if(!move)row.setAttribute('aria-hidden','true');list.append(row);}
   sheet.replaceChildren(header,list,el('p','bd-scout-source','Observed in recorded battles; unrevealed moves are not inferred.'));if(sheet.isConnected){activateScouts(sheet);warmScene(selectedTeams());}const selected=buttons.get(active.id);if(selected){const left=selected.offsetLeft-rail.offsetLeft;if(left<rail.scrollLeft)rail.scrollLeft=left;else if(left+selected.offsetWidth>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=left+selected.offsetWidth-rail.clientWidth;}
  }
  draw();
 }
 function mountGrid(scene,legacy,sides){
  const factory=window.LaminaHighlightMatch?.createHighlightMatchStage;
  const mount=el('div','lg-stage');mount.setAttribute('aria-label','Lamina Grid match introduction');scene.insertBefore(mount,legacy);
  const fallback=error=>{mount.remove();legacy.hidden=false;scene.classList.remove('bd-grid-active','bd-intro-wait','bd-intro-run');const flag=el('p','lg-fallback','Grid renderer unavailable. Legacy layout.');legacy.before(flag);if(error)console.warn('Lamina Grid fallback',error);queueFit();};
  if(!factory){fallback();return;}
  const state=current(),selected=fixture.value==='custom'?null:matches[Number(fixture.value)],lookup=new Map();
  const sidesData=sides.map(t=>{
   const pins=posterPins(state.openingPins.get(t.name)||[]),predicted=[...picked(t)],roster=t.roster||[],ranked=[...roster].sort((a,b)=>Number(predicted.includes(b.id))-Number(predicted.includes(a.id))||bringCount(b)-bringCount(a)||(num(b.kills)??-1)-(num(a.kills)??-1));
   const selected=featuredPlayers(t,pins,predicted);
   // Preserve the existing competitive ace, and any user-selected positions.
   const pinKeys=Array.from({length:3},(_,i)=>pins[i]?playerKey(t.name,pins[i]):null);
   if(!pinKeys[0]&&selected[0])pinKeys[0]=playerKey(t.name,selected[0].id);
   const candidates=[...new Map([...selected,...ranked].map(m=>[m.id,m])).values()].map(m=>{
    const key=playerKey(t.name,m.id);lookup.set(key,{t,m});const iconNode=[...legacy.querySelectorAll('[data-bd-player]')].find(node=>node.dataset.bdPlayer===key)?.querySelector('img')||icon('taken',m.name)?.querySelector('img');
    const urls=[...(window.SBL?.pokemon?.spriteUrlCandidates?.(m.name,'broadcast')||[]),iconNode?.getAttribute('src')].filter(Boolean);
    return {key,species:m.name,form:m.id,urls,predicted:predicted.includes(m.id)};
   });
   return {name:t.name,manager:t.lastRecordedCoach||'',color:t.colour,record:t.record?t.record.wins+'–'+t.record.losses:'N/A',differential:t.record?(t.record.differential>0?'+':'')+fmt(t.record.differential):'N/A',featured:candidates,pins:pinKeys};
  });
  // Start with a clean loading frame, never a flash of the old poster.
  legacy.hidden=true;scene.classList.add('bd-grid-active');scene.classList.remove('bd-intro-wait','bd-intro-run');
  const config={container:mount,data:{kicker:selected?'WEEK '+String(selected.week).replace(/^week\s*/i,'')+' · PRE-GAME':'MATCHUP PREVIEW',title:'Highlight Match',home:sidesData[0],away:sidesData[1]},autoplay:motionOn(),quality:new URLSearchParams(location.search).get('quality')==='ultra'?'ultra':'live',onPick:key=>{const p=lookup.get(key);if(p&&valid())openSpotlight(p.t,p.m);},onReady:api=>{if(!valid()||grid!==api)return;if(presentation)window.LaminaHdMotion?.recordingReady();queueFit();if(new URLSearchParams(location.search).has('markers')||new URLSearchParams(location.search).has('perf')||new URLSearchParams(location.search).has('gridtest'))window.__broadcast={seek:t=>api.seek(t),previewFrame:t=>api.previewFrame(t),setHoldMode:mode=>api.setHoldMode(mode),get holdMode(){return api.holdMode;},get time(){return api.time;},markers:api.markers,metrics:api.metrics};},onFailure:e=>{if(!scene.isConnected)return;disposeGrid();fallback(e);}};
  try{grid=factory(config);}catch(e){fallback(e);}
 }
 function matchupOpening(parent,sides){
  const hero=el('div','bd-matchday bd-cinema'+(sides.length===2?' bd-matchday-pair':'')),state=current();
  if(sides[0]?.colour)hero.style.setProperty('--cin-left',sides[0].colour);if(sides[1]?.colour)hero.style.setProperty('--cin-right',sides[1].colour);
  for(const [i,t] of sides.entries()){
   const side=tint(el('article','bd-matchday-team bd-matchday-'+(i===0?'left':'right')),t),names=el('header','bd-matchday-name');
   names.append(el('h3','',t.name));if(t.lastRecordedCoach)names.append(el('p','bd-matchday-coach',t.lastRecordedCoach));side.append(names);
   const players=featuredPlayers(t,posterPins(state.openingPins.get(t.name)||[]),[...picked(t)]).slice(0,3),composition=el('div','bd-matchday-players');
   for(const [slot,m] of players.entries()){const node=spotlightButton(t,m,icon('taken',m.name),'bd-matchday-model bd-matchday-slot-'+slot);node.title=m.name;node.style.setProperty('--bd-reveal',String(slot===0?0:slot<=2?1:2));composition.append(node);}
   if(!players.length)composition.append(el('p','muted','No roster available'));
   side.append(composition);
   const score=el('footer','bd-matchday-score');metric(score,'Season record',t.record?t.record.wins+'–'+t.record.losses:'N/A');metric(score,'Differential',t.record?(t.record.differential>0?'+':'')+fmt(t.record.differential):'N/A');side.append(score);hero.append(side);
  }
  if(sides.length===2){const centre=el('div','bd-cinema-centre');centre.setAttribute('aria-hidden','true');centre.append(el('span','bd-matchday-vs','VS'));hero.append(centre);}
  parent.append(hero);
  mountGrid(parent,hero,sides);
  if(!presentation){
   const editor=el('section','bd-opening-editor bd-panel');editor.append(el('h3','','Featured players'),el('p','muted','One centrepiece and up to two background silhouettes. The poster may omit a wing that cannot fit gracefully. Automatic picks balance recent usage and visual fit.'));
   const columns=el('div','bd-opening-editor-columns');
   for(const t of sides){
    const group=el('div','bd-opening-pins');group.append(el('h4','',t.name));
    const pins=posterPins(state.openingPins.get(t.name)||[]),players=featuredPlayers(t,pins,[...picked(t)]);
    for(let i=0;i<Math.min(3,t.roster.length);i++){
     const label=el('label','filter-field',i===0?'Centrepiece':'Supporting player '+i),select=el('select');
     select.append(new Option(i===0?'Auto: '+(players[i]?.name||''):'Auto: visual fit',''));
     for(const m of t.roster){const option=new Option(m.name,m.id);option.disabled=pins.some((id,k)=>id===m.id&&k!==i);select.append(option);}
     select.value=pins[i]||'';select.addEventListener('change',()=>{if(!valid()||presentation)return;const next=Array.from({length:3},(_,k)=>pins[k]||null);next[i]=select.value||null;state.openingPins.set(t.name,next);savePreparation();paint();});label.append(select);group.append(label);
    }
    group.append(btn('Reset automatic selection',()=>{if(!valid()||presentation)return;state.openingPins.delete(t.name);savePreparation();paint();},'small-button'));columns.append(group);
   }editor.append(columns);parent.append(editor);
  }
 }
 function storyPanel(box,t){
  const {games,regulars,unseen}=lineupStory(t);
  const group=(label,detail,players)=>{
   const section=el('section','bd-core-story'+(label==='The Regulars'?' bd-regulars-group':' bd-unseen-group')),head=el('div','bd-story-group-head');
   head.append(el('h4','',label),el('span','bd-story-sample',detail));section.append(head);
   const grid=el('div','bd-core-icons');
   for(const mon of players){
    const item=spotlightButton(t,mon,null,'bd-core-player');item.append(icon('taken',mon.name),el('span','',mon.name));grid.append(item);
   }
   section.append(grid);box.append(section);
  };
  if(regulars.length)group('The Regulars',games+' / '+games+' games',regulars);
  if(unseen.length)group('Not seen yet','In '+games+' reviewed games',unseen);
  if(!regulars.length&&!unseen.length)box.append(el('p','muted bd-empty',games<2?'Not enough games yet.':'No clear selection pattern yet.'));
 }
 function fixtureMovements(sides){
 const selected=fixture.value==='custom'?null:matches[Number(fixture.value)],max=Number(weekKey(selected?.week)),names=new Set(sides.map(t=>t.name));
 return (data.movements||[]).filter(m=>m.franchises.some(f=>names.has(f.franchise))&&(!selected||Number.isFinite(max)&&m.week<=max)).slice(0,30);
 }
 function renderStoryGraphic(parent,story,sides){
 if(!story){parent.append(el('p','bd-empty muted','No storylines selected.'));return;}
 const graphic=el('article','bs-slide bs-'+story.type+' bs-motion-stage');graphic.dataset.tone=story.tone||'team';
 for(const [i,t] of sides.entries())if(t.colour)graphic.style.setProperty(i===0?'--bs-left':'--bs-right',t.colour);
  const folio=el('div','bs-editorial-folio');folio.append(el('span','','LAMINA / MATCH PREVIEW'),el('span','',storyTypes[story.type]));graphic.append(folio);
 const resolved=story.players.filter(p=>p.team&&p.id).map(p=>{const team=sides.find(t=>t.name===p.team);return {p,team,mon:team?.roster.find(m=>m.id===p.id)};});
 const playerArt=(team,mon,cls)=>{const node=tint(spotlightButton(team,mon,icon('taken',mon.name),cls),team);if(cls!=='bs-regular-art'){node.dataset.storyMotion=mon.name;if(presentation)node.classList.add('bd-spot-atomic');}return node;};
 const art=(entry,cls)=>entry?.mon?playerArt(entry.team,entry.mon,cls):el('div',cls+' bs-missing',entry?.p?.name?'Player no longer on roster':'Select a player');
 const name=(entry)=>entry?.mon?.name||entry?.p?.name||'Player not selected';
 const headline=()=>el('h3','bs-headline',story.headline||storyTypes[story.type]);
 const copy=()=>el('p','bs-copy',story.body);
 const stat=(entry)=>{const data=storyStat(entry?.mon,story.metric);if(!data)return null;const node=el('div','bs-stat');node.append(el('strong','',data.value),el('span','',data.label));return node;};
 const identity=(entry)=>{const node=el('div','bs-identity');node.append(el('span','bs-kicker',entry?.team?.name||entry?.p?.team||''),el('h4','bs-player-name',name(entry)));const value=stat(entry);if(value)node.append(value);return node;};
 if(story.type==='movement'){
  // The transfer format is intentionally retained, not converted to a player comparison.
  graphic.append(headline());
 const movement=fixtureMovements(sides).find(m=>m.key===story.movement);
 if(!movement)graphic.append(el('p','muted','Recorded movement unavailable.'));
 else{
 const source=el('p','bd-transfer-source','Week '+movement.week+' · '+(movement.kind==='manual_trade'?'Trade':'Free Agency'));graphic.append(source);
 const row=el('div','bd-transfer-board');
 for(const f of movement.franchises){
  const team=sides.find(t=>t.name===f.franchise)||teams.find(t=>t.name===f.franchise);
  const panel=el('section','bd-transfer-team');if(team)tint(panel,team);
  panel.append(el('h4','',f.franchise));
  const lanes=el('div','bd-transfer-lanes');
  for(const [label,items,cls,arrow] of [['Arrivals',f.received,'in','↓'],['Departures',f.sent,'out','↑']]){
   const lane=el('section','bd-transfer-lane bd-transfer-'+cls),heading=el('div','bd-transfer-label');
   heading.append(el('span','bd-transfer-arrow',arrow),el('span','',label));lane.append(heading);
   const players=el('div','bd-transfer-players');
   for(const name of items||[]){const mon=team?.roster.find(m=>m.name===name),item=mon?spotlightButton(team,mon,null,'bd-transfer-player'):el('div','bd-transfer-player');item.append(icon('taken',name),el('strong','',name));players.append(item);}
   if(!items?.length)players.append(el('p','bd-transfer-empty','None'));
   lane.append(players);lanes.append(lane);
  }panel.append(lanes);row.append(panel);
 }graphic.append(row);
 }
  if(story.body)graphic.append(copy());
 }else if(story.type==='versus'){
  // Independent face-off layout. Keep saved player positions even with an empty slot.
  const entries=[0,1].map(i=>{const p=story.players[i];return resolved.find(x=>x.p===p);});
  const top=el('header','bs-face-head');top.append(headline());graphic.append(top);
  const field=el('div','bs-face-field');for(const [i,entry] of entries.entries()){const side=el('section','bs-face-side bs-face-'+i);if(entry?.team)tint(side,entry.team);side.append(art(entry,'bs-face-art'),identity(entry));field.append(side);}field.append(el('span','bs-face-vs','VS'));graphic.append(field);
  if(story.body)graphic.append(copy());
 }else if(story.type==='feature'){
  const entry=resolved[0],portrait=el('div','bs-feature-portrait');if(entry?.team){tint(portrait,entry.team);if(entry.team.colour)graphic.style.setProperty('--bs-left',entry.team.colour);}portrait.append(art(entry,'bs-feature-art'));
  const editorial=el('div','bs-feature-editorial');editorial.append(el('span','bs-kicker',entry?.team?.name||entry?.p?.team||'Player spotlight'),headline(),el('h4','bs-player-name',name(entry)));const value=stat(entry);if(value)editorial.append(value);if(story.body)editorial.append(copy());graphic.append(portrait,editorial);
 }else if(story.type==='question'){
  const text=el('div','bs-question-text');text.append(el('span','bs-kicker','The big question'),headline());if(story.body)text.append(copy());graphic.append(text);
  if(resolved.length){const row=el('div','bs-question-strip');for(const entry of resolved){const item=el('div','bs-question-player');item.append(art(entry,'bs-question-art'),identity(entry));row.append(item);}graphic.append(row);}
 }else if(story.type==='regulars'){
  graphic.append(headline());const field=el('div','bs-regular-field');
  for(const t of sides){const {games,regulars,unseen}=lineupStory(t),side=tint(el('section','bs-regular-team'),t);side.append(el('h4','bs-regular-team-name',t.name));
   const group=(label,players,cls)=>{const row=el('section','bs-regular-group '+cls);row.append(el('span','bs-kicker',label));const strip=el('div','bs-regular-strip');for(const m of players){const item=el('div','bs-regular-player');item.append(playerArt(t,m,'bs-regular-art'),el('span','bs-regular-name',m.name));strip.append(item);}row.append(strip);side.append(row);};
   if(regulars.length)group('Every recorded game · '+games+'/'+games,regulars,'bs-regular-main');
   if(unseen.length)group('Not seen in '+games+' reviewed games',unseen,'bs-regular-secondary');
   if(!regulars.length&&!unseen.length)side.append(el('p','bs-copy',games<2?'Too early to tell.':'No clear selection pattern yet.'));
   field.append(side);
  }graphic.append(field);if(story.body)graphic.append(copy());
 }else{
  // Custom editorial uses a headline-led spread, not the face-off component.
  const text=el('div','bs-custom-text');text.append(headline());if(story.body)text.append(copy());graphic.append(text);
  if(resolved.length){const visual=el('div','bs-custom-visual');for(const entry of resolved){const item=el('section','bs-custom-player');item.append(art(entry,'bs-custom-art'),identity(entry));visual.append(item);}graphic.append(visual);}else graphic.classList.add('bs-custom-textonly');
 }
 parent.append(graphic);
 }
 function renderStoryEditor(scene,sides){
 const state=current(),deck=state.stories;storyIndex=Math.max(0,Math.min(deck.length-1,storyIndex));
 if(presentation){renderStoryGraphic(scene,deck[storyIndex],sides);return;}
 const controls=el('section','bd-panel bd-editorial-editor'),bar=el('div','bd-editorial-bar'),select=el('select');
 select.setAttribute('aria-label','New storyline layout');for(const [type,label] of Object.entries(storyTypes))select.append(new Option(label,type));
 function commit(){if(!valid()||presentation)return;savePreparation();paint();}
 function add(story){if(!valid()||presentation||deck.length>=24)return;deck.push(cleanStories([story])[0]);storyIndex=deck.length-1;commit();}
 const addButton=btn('Add graphic',()=>add({type:select.value,headline:storyTypes[select.value],metric:select.value==='feature'||select.value==='versus'?'kills':'none'}),'small-button');addButton.disabled=deck.length>=24;
 bar.append(select,addButton);const transitions=el('label','filter-field','Fixture transitions'),preset=el('select');for(const [v,label] of Object.entries(transitionOptions))preset.append(new Option(label,v));preset.value=state.transition;preset.addEventListener('change',()=>{state.transition=cleanTransition(preset.value);commit();});transitions.append(preset);bar.append(transitions);controls.append(el('h3','','Storyline editor'),el('p','muted bs-editorial-help','Build a short editorial segment: a comparison, a featured player, a question for the match, and The Regulars. Headlines and commentary are yours; the selected statistics are recorded data.'),bar);
  const starters=editorialStarters(sides,deck);
  if(starters.length){
   const prompts=el('div','bs-editorial-starters');
   prompts.append(el('span','bd-eyebrow','Start with a story'));
   for(const suggestion of starters){const label=storyTypes[suggestion.type];prompts.append(btn('+ '+label,()=>add(suggestion),'small-button'));}
   const fill=btn('Add missing story formats',()=>{if(!valid()||presentation)return;const additions=editorialStarters(sides,deck).slice(0,24-deck.length);if(!additions.length)return;const first=deck.length;deck.push(...additions);storyIndex=first;commit();},'small-button');fill.disabled=deck.length>=24;prompts.append(fill);controls.append(prompts);
  }
 const movements=fixtureMovements(sides),suggestions=storySuggestions(sides,movements).slice(0,12);
 if(suggestions.length){const group=el('div','bd-editorial-suggestions');group.append(el('span','bd-eyebrow','Suggestions'));for(const suggestion of suggestions){const move=movements.find(m=>m.key===suggestion.movement);const label=suggestion.type==='movement'?'Week '+move?.week+' · '+move?.franchises.map(f=>f.franchise).join(' / '):suggestion.headline+' · '+suggestion.players[0].name;group.append(btn('+ '+label,()=>add(suggestion),'small-button'));}controls.append(group);}
 const strip=el('div','bd-editorial-strip');for(const [i,s] of deck.entries()){const b=btn((i+1)+'. '+(s.headline||storyTypes[s.type]),()=>{storyIndex=i;commit();},'bd-chapter');b.setAttribute('aria-pressed',String(i===storyIndex));strip.append(b);}controls.append(strip);
 const story=deck[storyIndex],preview=el('div','bd-editorial-preview');
 if(story){
 const form=el('div','bd-editorial-fields'),tools=el('div','bd-editorial-bar');
 function move(delta){if(!valid()||presentation)return;const i=storyStep(storyIndex,deck.length,delta);if(i===null)return;[deck[i],deck[storyIndex]]=[deck[storyIndex],deck[i]];storyIndex=i;commit();}
 const earlier=btn('Move earlier',()=>move(-1),'small-button'),later=btn('Move later',()=>move(1),'small-button');earlier.disabled=storyIndex===0;later.disabled=storyIndex===deck.length-1;
 tools.append(earlier,later,btn('Remove graphic',()=>{if(!valid()||presentation)return;deck.splice(storyIndex,1);storyIndex=Math.max(0,Math.min(deck.length-1,storyIndex));commit();},'small-button'));controls.append(tools);
 const update=()=>{if(!valid()||presentation)return;savePreparation();preview.replaceChildren();renderStoryGraphic(preview,story,sides);queueNames();if(strip.children[storyIndex])strip.children[storyIndex].textContent=(storyIndex+1)+'. '+(story.headline||storyTypes[story.type]);};
 function field(label,node){const wrap=el('label','filter-field',label);wrap.append(node);form.append(wrap);}
 const headline=el('input');headline.type='text';headline.maxLength=100;headline.value=story.headline;headline.addEventListener('input',()=>{story.headline=headline.value;update();});field('Headline',headline);
 const body=el('textarea');body.maxLength=420;body.rows=3;body.value=story.body;body.placeholder='Optional on-air text';body.addEventListener('input',()=>{story.body=body.value;update();});field('Supporting line (optional)',body);
 const tone=el('select');for(const [v,label] of [['team','Team colours'],['neutral','Neutral'],['light','Light'],['dark','Dark']])tone.append(new Option(label,v));tone.value=story.tone||'team';tone.addEventListener('change',()=>{story.tone=tone.value;update();});field('Graphic tone',tone);const effect=el('select');for(const [v,label] of Object.entries(transitionOptions))effect.append(new Option(v==='auto'?'Use fixture setting':label,v));effect.value=story.transition||'auto';effect.addEventListener('change',()=>{story.transition=cleanTransition(effect.value);update();});field('Slide transition',effect);
 if(['versus','feature','custom','question'].includes(story.type)){
 const count=story.type==='feature'?1:2;
 for(let i=0;i<count;i++){
 const pick=el('select'),options=new Map(),available=story.type==='versus'?[sides[i]].filter(Boolean):sides;pick.append(new Option('Select player',''));
 for(const team of available)for(const mon of team.roster){const value=playerKey(team.name,mon.id);options.set(value,{team:team.name,id:mon.id,name:mon.name});pick.append(new Option(team.name+' · '+mon.name,value));}
 const prior=story.players[i],value=prior?.id?playerKey(prior.team,prior.id):'';if(value&&!options.has(value))pick.append(new Option((prior.name||'Player')+' · unavailable',value));pick.value=value;
 pick.addEventListener('change',()=>{while(story.players.length<=i)story.players.push({team:'',id:'',name:''});story.players[i]=options.get(pick.value)||{team:'',id:'',name:''};update();});field('Player '+(i+1),pick);
 }
 const stat=el('select');for(const [key,label] of Object.entries(storyMetrics))stat.append(new Option(label,key));stat.value=story.metric;stat.addEventListener('change',()=>{story.metric=stat.value;update();});field('Supporting statistic',stat);
 }else if(story.type==='movement'){
 const choice=el('select');choice.append(new Option('Select recorded movement',''));for(const m of movements)choice.append(new Option('Week '+m.week+' · '+m.franchises.map(f=>f.franchise+': '+f.received.join(', ')).join(' / '),m.key));
 if(story.movement&&!movements.some(m=>m.key===story.movement))choice.append(new Option('Movement unavailable',story.movement));choice.value=story.movement;choice.addEventListener('change',()=>{story.movement=choice.value;update();});field('Recorded movement',choice);
 }
 controls.append(form);
 }else controls.append(el('p','muted','Add a graphic to begin. No storylines are required.'));
 scene.append(controls,preview);renderStoryGraphic(preview,story,sides);
 }
 function paint(){
  if(!valid())return;introGeneration++;const match=fixture.value==='custom'?null:matches[Number(fixture.value)],chapterIndex=chapters.findIndex(c=>c[0]===chapter);const transition=chapter==='opening'?'shutter':resolveTransition(current().transition,match?.week,chapterIndex+(chapter==='story'?storyIndex:0),chapter==='story'?current().stories[storyIndex]?.transition:'auto');const outgoing=departScene(transition);stage.replaceChildren();stage.scrollTop=0;
  const a=teams.find(t=>t.name===teamA.value),b=teams.find(t=>t.name===teamB.value&&t.name!==a?.name);
  if(!a)return;const selected=matches[Number(fixture.value)],sides=[a,b].filter(Boolean),index=chapters.findIndex(c=>c[0]===chapter);
  for(const [id,button] of navButtons)button.setAttribute('aria-pressed',String(chapter===id));
  navStep.textContent=(index+1)+' / '+chapters.length+(presentation&&chapter==='story'&&current().stories.length?' · '+(storyIndex+1)+'/'+current().stories.length:'');prev.disabled=index===0;next.disabled=index===chapters.length-1&&!(presentation&&chapter==='story'&&storyIndex<current().stories.length-1);
  const scene=el('div','bd-scene');scene.dataset.chapter=chapter;scene.dataset.onAir=String(presentation);scene.dataset.direction=slideDirection<0?'back':'next';scene.dataset.transition=transition;if(motionOn()&&chapter==='opening')scene.classList.add('bd-intro-wait');const rosterRows=Math.max(1,...sides.map(t=>Math.ceil(t.roster.length/4)));scene.style.setProperty('--bd-roster-rows',String(rosterRows));
  const top=el('header','bd-match-head'),kicker=el('span','bd-eyebrow',fixture.value!=='custom'&&selected?'WEEK '+String(selected.week).replace(/^week\s*/i,'')+' · PRE-GAME':'MATCHUP PREVIEW');
  top.append(kicker,el('h2','',chapter==='opening'?'Highlight Match':chapters[index]?.[1]||'Team overview'));if(presentation&&chapter==='story')top.classList.add('bd-story-on-air-head');
  if(chapter!=='opening'){const context=el('div','bd-match-context');for(const [i,t] of sides.entries()){if(i)context.append(el('span','bd-context-vs','vs'));const tag=tint(el('span','bd-context-team'),t);tag.append(el('span','bd-team-dot'),el('strong','',t.name),el('span','',t.record?t.record.wins+'–'+t.record.losses:'N/A'));context.append(tag);}top.append(context);}
  scene.append(top);
  if(chapter==='opening')matchupOpening(scene,sides);
  else if(chapter==='overview'){
   if(!presentation){const summary=el('div','bd-comparison'+(b?' bd-two':''));for(const t of sides)teamHeader(summary,t);scene.append(summary);}
   const rosterBand=band(scene,'The rosters','Click a Pokémon to select your predicted six, or open its player card.',sides,rosterPanel);if(presentation){rosterBand.classList.add('bs-roster-spread');for(const [i,t] of sides.entries())if(t.colour)rosterBand.style.setProperty(i===0?'--bs-left':'--bs-right',t.colour);}
  }else if(chapter==='prediction')band(scene,'My predicted lineups','My picks, not confirmed teams.',sides,predictionPanel);
  else if(chapter==='history'){const window=recentWeekWindow(sides,fixture.value==='custom'?null:selected?.week);band(scene,window.heading,'Recorded lineups, newest first.',sides,(box,t)=>historyPanel(box,t,window.forTeam(t)));}
  else if(chapter==='moves'){const scouting=band(scene,'What they have shown','Select a starting Pokémon for each side before recording.',sides,(box,t)=>movesPanel(box,t,sides.indexOf(t)));scouting.classList.add('bd-scouting-spread');}
  else if(chapter==='story'){
   renderStoryEditor(scene,sides);
   const notes=el('section','bd-panel bd-private-notes');notes.append(el('h3','','Your commentary notes'));const input=el('textarea');input.placeholder='Opening angle, expected six, possible surprises, key questions…';input.value=current().notes;input.maxLength=20000;input.setAttribute('aria-label','Saved commentary notes');input.addEventListener('input',()=>{if(!valid()||presentation)return;current().notes=input.value;savePreparation();});notes.append(input,el('p','muted bd-small','Notes save automatically with this fixture to your account when sync is available.'));scene.append(notes);
  }
  stage.append(scene);fitNow(true);fitPlayerNames(scene);activateScouts(scene);activateStory(scene);warmScene(sides);if(motionOn()&&outgoing&&chapter!=='opening')scene.classList.add('bd-scene-arrive');finishSwap(scene,outgoing);if(chapter==='opening')waitForIntro(scene);
  // Scene redraws replace the focused element. Keep keyboard
  // navigation available after every on-air redraw, not just arrow presses.
  if(presentation&&!spotlight.open)desk.focus({preventScroll:true});
 }
 fixture.addEventListener('change',()=>{if(!valid()||presentation)return;if(fixture.value!=='custom'){const m=matches[Number(fixture.value)];if(m){teamA.value=m.home;teamB.value=m.away;}}restorePreparation();savePreparation();paint();});
 for(const select of [teamA,teamB])select.addEventListener('change',()=>{if(!valid()||presentation)return;fixture.value='custom';if(teamA.value===teamB.value)teamB.value='';restorePreparation();savePreparation();paint();});
 if(!savedSelection)savePreparation();
 paint();
}
window.LaminaBroadcastDesk={render,recentWeekWindow,fittedNameSize,featuredPlayers,fitScale,fitSceneToStage,talkingPoints,lineupStory,cleanStories,storyStat,storySuggestions,editorialStarters,cleanTransition,resolveTransition,scoutingCandidates,scoutingPlayer,storyStep,leaders,bringLabel,lineupNote,cleanCard,cardKey,cardStore,playerTrivia,nextPlayer,presentationCommand,bindPresentationKeys,briefingKey,briefingStore,restoreSelection,cleanBriefing};
})();
