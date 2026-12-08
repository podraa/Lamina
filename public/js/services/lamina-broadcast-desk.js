/* Private presentation workspace. All prediction selections and notes are
 * temporary local UI state; no writes, no hidden sets, no base view changes. */
(function(){
'use strict';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const fmt=x=>num(x)===null?'N/A':x.toLocaleString('en-AU',{maximumFractionDigits:1});
const freq=m=>m.bringGames?m.brings+'/'+m.bringGames:'N/A';
const bringLabel=m=>m.bringGames?'Brought '+m.brings+' of '+m.bringGames:'Bring history unavailable';
const lineupNote=t=>!t.recordedGames?'No matches analysed yet':t.completeLineups===t.recordedGames?'Full lineups available for all '+t.recordedGames+' '+(t.recordedGames===1?'match':'matches'):'Full lineups available for '+t.completeLineups+' of '+t.recordedGames+' analysed matches';
const chapters=[['overview','Team overview'],['performance','Key performers'],['history','Recent lineups'],['moves','Revealed moves'],['story','Talking points']];
function leaders(team,key){
 return team.roster.filter(m=>num(m[key])!==null&&m[key]>0).sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name)).slice(0,3);
}
function talkingPoints(a,b){
 const lines=[];
 for(const t of [a,b].filter(Boolean)){
  const sample=t.completeLineups;
  const usual=t.roster.filter(m=>sample>0&&m.brings===sample);
  if(sample>=2&&usual.length)lines.push(t.name+': '+usual.map(m=>m.name).join(', ')+' appeared in all '+sample+' verified lineups. Can that core repeat?');
  else if(sample===1&&usual.length)lines.push(t.name+': one complete lineup so far; '+usual.map(m=>m.name).join(', ')+' were brought. Too early to infer a pattern.');
  const k=leaders(t,'kills')[0],d=leaders(t,'damage')[0],h=leaders(t,'healing')[0];
  if(k)lines.push(t.name+': '+k.name+' has '+fmt(k.kills)+' recorded KOs across '+k.recordedAppearances+' recorded appearances. A player to discuss, not a prediction.');
  if(d&&(!k||d.id!==k.id))lines.push(t.name+': '+d.name+' leads the current roster in recorded damage ('+fmt(d.damage)+'% HP).');
  if(h)lines.push(t.name+': '+h.name+' supplied '+fmt(h.healing)+'% recorded healing. How might the opponent handle recovery?');
  if(sample>=2){
   const unused=t.roster.filter(m=>m.brings===0);
   if(unused.length)lines.push(t.name+': '+unused.map(m=>m.name).join(', ')+' were absent from the '+sample+' verified six-member lineups. Could one make its first observed appearance?');
  }
 }
 if(a&&b&&a.record&&b.record)lines.unshift(a.name+' ('+a.record.wins+'-'+a.record.losses+') meets '+b.name+' ('+b.record.wins+'-'+b.record.losses+'). What is at stake in the standings?');
 return lines;
}
function render(root,data,u){
 const {el,btn,icon,heading,childrenEmpty,valid}=u;
 const desk=el('section','bd-desk');root.append(desk);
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
 const states=new Map();let presentation=false,chapter='overview';
 const key=()=>JSON.stringify([fixture.value,teamA.value,teamB.value]);
 const current=()=>{const k=key();if(!states.has(k))states.set(k,{picks:new Map(),notes:''});return states.get(k);};
 const picked=t=>{const s=current();if(!s.picks.has(t.name))s.picks.set(t.name,new Set());return s.picks.get(t.name);};
 const full=btn('Presentation mode',async()=>{
  if(!valid())return;
  presentation=!presentation;desk.classList.toggle('bd-presenting',presentation);full.textContent=presentation?'Exit presentation':'Presentation mode';paint();
  if(presentation){try{if(desk.requestFullscreen)await desk.requestFullscreen();}catch{/* readable in-page presentation still works */}}
  else if(document.fullscreenElement===desk){try{await document.exitFullscreen();}catch{}}
 },'small-button');
 desk.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&presentation){presentation=false;desk.classList.remove('bd-presenting');full.textContent='Presentation mode';paint();}});
 const copy=btn('Copy video outline',async()=>{
  if(!valid())return;
  const a=teams.find(t=>t.name===teamA.value),b=teams.find(t=>t.name===teamB.value&&t.name!==a?.name);
  const headingText=b?a.name+' vs '+b.name:a.name+' team overview';
  const lines=[headingText,'Current season snapshot; observed evidence only.'];
  for(const t of [a,b].filter(Boolean)){
   lines.push('',t.name+(t.lastRecordedCoach?' · Last recorded coach: '+t.lastRecordedCoach:''),'Record: '+(t.record?t.record.wins+'-'+t.record.losses:'N/A')+' | '+t.completeLineups+' complete lineups of '+t.recordedGames+' recorded matches','Roster usage: '+t.roster.map(m=>m.name+' '+freq(m)).join('; '),'My predicted six: '+([...picked(t)].map(id=>t.roster.find(m=>m.id===id)?.name).filter(Boolean).join(', ')||'Not selected'));
  }
  lines.push('','Talking points',...talkingPoints(a,b).map(s=>'- '+s),'','My notes',current().notes||'');
  try{await navigator.clipboard.writeText(lines.join('\n'));message.textContent='Video outline copied.';}catch{message.textContent='Clipboard unavailable. Select and copy the displayed notes.';}
 },'small-button');
 actions.append(full,copy);desk.append(controls,message);
 const warning=el('p','bd-warning',data.coverage?.partial?'Some match records are incomplete. Bring counts use only games with all six Pokémon identified; performance totals use the available records.':'Bring counts use matches with all six Pokémon identified. Past selections are not predictions.');
 desk.append(warning,stage);
 const nav=el('nav','bd-chapters');nav.setAttribute('aria-label','Broadcast chapters');const navButtons=new Map();
 for(const [id,label] of chapters){const b=btn(label,()=>{chapter=id;paint();},'bd-chapter');navButtons.set(id,b);nav.append(b);}
 desk.insertBefore(nav,stage);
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
  const heading=el('div','bd-team-title');heading.append(el('h3','',t.name),el('p','muted',t.lastRecordedCoach?'Last recorded coach: '+t.lastRecordedCoach:'Coach not recorded'));card.append(heading);
  const metrics=el('div','bd-metrics');metric(metrics,'Record',t.record?t.record.wins+'–'+t.record.losses:'N/A');metric(metrics,'Differential',t.record?(t.record.differential>0?'+':'')+fmt(t.record.differential):'N/A');metric(metrics,'Matches analysed',String(t.recordedGames));card.append(metrics,el('p','bd-coverage muted',lineupNote(t)));parent.append(card);
 }
 function rosterPanel(box,t){
  const picks=picked(t),tools=el('div','bd-roster-tools'),count=el('p','bd-pick-count');
  const clear=btn('Clear',()=>{picks.clear();sync();},'small-button bd-edit');
  tools.append(count,clear);box.append(tools);
  const selection=el('div','bd-selected');box.append(selection);
  const grid=el('div','bd-roster'),buttons=new Map();
  for(const m of t.roster){
   const tile=btn('',()=>{
    if(presentation)return;
    if(picks.has(m.id))picks.delete(m.id);else if(picks.size<6)picks.add(m.id);else{message.textContent='Choose at most six for '+t.name+'.';return;}
    message.textContent='';sync();
   },'bd-mon');
   const top=el('div','bd-mon-top');top.append(icon('taken',m.name),el('strong','',m.name));tile.append(top);
   const usage=el('span','bd-bring',bringLabel(m));tile.append(usage);
   if(m.bringGames){const track=el('span','bd-usage-track'),fill=el('span','bd-usage-fill');fill.style.width=Math.max(0,Math.min(100,100*m.brings/m.bringGames))+'%';track.append(fill);tile.append(track);}
   else tile.append(el('span','bd-usage-empty'));
   const metrics=el('div','bd-mon-stats');
   metrics.append(el('span','',m.kills===null?'KOs: N/A':fmt(m.kills)+' KOs'),el('span','',m.damage===null?'Damage: N/A':fmt(m.damage)+'% damage'));tile.append(metrics);
   buttons.set(m.id,{tile,m});grid.append(tile);
  }
  box.append(grid);
  function sync(){
   count.textContent='My predicted six · '+picks.size+'/6';clear.disabled=!picks.size;
   selection.replaceChildren();
   for(const m of t.roster.filter(m=>picks.has(m.id))){const chip=el('span','bd-chip');chip.append(icon('taken',m.name),el('span','',m.name));selection.append(chip);}
   if(!picks.size)selection.append(el('span','muted',presentation?'No prediction selected':'Select Pokémon below to build your predicted six.'));
   for(const [id,{tile,m}] of buttons){tile.setAttribute('aria-pressed',String(picks.has(id)));tile.setAttribute('aria-label',m.name+'; '+bringLabel(m)+(picks.has(id)?'; selected':''));tile.disabled=presentation;}
  }
  sync();
 }
 function performancePanel(box,t,key,unit){
  const rows=leaders(t,key);
  if(!rows.length){box.append(el('p','muted bd-empty','No positive recorded total.'));return;}
  const list=el('div','bd-leader-list');
  for(const [i,m] of rows.entries()){
   const row=el('div','bd-leader'),identity=el('div','bd-leader-identity');
   identity.append(icon('taken',m.name),el('span','',m.name));
   row.append(el('span','bd-place',String(i+1)),identity,el('strong','bd-leader-value',fmt(m[key])+unit));list.append(row);
  }
  box.append(list);
 }
 function historyPanel(box,t){
  if(!t.recent.length)box.append(el('p','muted bd-empty','No analysed matches yet.'));
  for(const g of t.recent){
   const row=el('div','bd-recent'),head=el('div','bd-recent-head'),result=g.winner==='W'?'Win':g.winner==='L'?'Loss':'Result unavailable';
   head.append(el('strong','','Week '+String(g.week).replace(/^week\s*/i,'')+' · '+g.opponent),el('span','bd-result',result));row.append(head,el('p','bd-small muted',g.complete?'All six identified':'Some Pokémon could not be identified'));
   const mons=el('div','bd-recent-mons');for(const name of g.lineup){const mon=el('span','bd-recent-mon');mon.append(icon('taken',name),el('small','',name));mons.append(mon);}row.append(mons);box.append(row);
  }
 }
 function movesPanel(box,t){
  const observed=t.roster.filter(m=>m.observedMoves.length);
  if(!observed.length)box.append(el('p','muted bd-empty','No recorded moves.'));
  for(const m of observed){const row=el('details','bd-moves'),summary=el('summary',''),identity=el('span','bd-move-identity');identity.append(icon('taken',m.name),el('strong','',m.name));summary.append(identity,el('span','bd-small muted',m.enteredGames+' '+(m.enteredGames===1?'game':'games')+' played'));row.append(summary);const list=el('div','bd-move-list');for(const v of m.observedMoves){const entry=el('div','bd-move-entry');entry.append(el('span','',v.name),el('strong','',v.games+' '+(v.games===1?'game':'games')));list.append(entry);}row.append(list);box.append(row);}
 }
 function paint(){
  if(!valid())return;stage.replaceChildren();
  const a=teams.find(t=>t.name===teamA.value),b=teams.find(t=>t.name===teamB.value&&t.name!==a?.name);
  if(!a)return;const selected=matches[Number(fixture.value)],sides=[a,b].filter(Boolean);
  for(const [id,button] of navButtons)button.setAttribute('aria-pressed',String(chapter===id));
  const top=el('header','bd-match-head');top.append(el('span','bd-small muted',fixture.value!=='custom'&&selected?'Week '+String(selected.week).replace(/^week\s*/i,'')+' · Pre-game':'Current roster snapshot'),el('h2','',b?a.name+' vs '+b.name:a.name+' team overview'));stage.append(top);
  const summary=el('div','bd-comparison'+(b?' bd-two':''));for(const t of sides)teamHeader(summary,t);stage.append(summary);
  if(chapter==='overview')band(stage,'Team overview','Current roster, past selections and your own predicted six. Bring counts are not selection probabilities.',sides,rosterPanel);
  else if(chapter==='performance'){
   for(const [key,label,description,unit] of [['kills','Knockouts','Top three current roster Pokémon by recorded KOs.',''],['damage','Damage dealt','100% equals one full health bar. Totals can exceed 100%.','%'],['healing','Healing provided','HP restored to itself or another Pokémon; only comparable recorded healing totals.','%']])band(stage,label,description,sides,(box,t)=>performancePanel(box,t,key,unit));
  }else if(chapter==='history')band(stage,'Recent lineups','Up to four recorded matches per team, newest first.',sides,historyPanel);
  else if(chapter==='moves')band(stage,'Revealed moves','Moves observed in replays only. Expand a Pokémon to see the number of games in which each move appeared.',sides,movesPanel);
  else if(chapter==='story'){
   const story=el('section','bd-panel bd-story');story.append(el('h3','','Talking points for the video'));const points=talkingPoints(a,b);
   if(!points.length)story.append(el('p','muted','Not enough recorded matches for evidence-based storylines. Discuss roster composition instead.'));
   else{const list=el('ul','bd-story-list');for(const point of points)list.append(el('li','',point));story.append(list);}stage.append(story);
   const notes=el('section','bd-panel bd-private-notes');notes.append(el('h3','','Your commentary notes'));const input=el('textarea');input.placeholder='Opening angle, expected six, possible surprises, key questions…';input.value=current().notes;input.setAttribute('aria-label','Temporary commentary notes');input.addEventListener('input',()=>{current().notes=input.value;});notes.append(input,el('p','muted bd-small','Temporary to this open desk. Copy the outline before leaving or refreshing.'));stage.append(notes);
  }
 }
 fixture.addEventListener('change',()=>{if(fixture.value!=='custom'){const m=matches[Number(fixture.value)];if(m){teamA.value=m.home;teamB.value=m.away;}}paint();});
 for(const select of [teamA,teamB])select.addEventListener('change',()=>{fixture.value='custom';if(teamA.value===teamB.value)teamB.value='';paint();});
 paint();
}
window.LaminaBroadcastDesk={render,talkingPoints,leaders,bringLabel,lineupNote};
})();
