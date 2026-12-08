/* Private presentation workspace. All prediction selections and notes are
 * temporary local UI state; no writes, no hidden sets, no base view changes. */
(function(){
'use strict';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const fmt=x=>num(x)===null?'N/A':x.toLocaleString('en-AU',{maximumFractionDigits:1});
const freq=m=>m.bringGames?m.brings+'/'+m.bringGames:'N/A';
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
 const states=new Map();let presentation=false;
 const key=()=>JSON.stringify([fixture.value,teamA.value,teamB.value]);
 const current=()=>{const k=key();if(!states.has(k))states.set(k,{picks:new Map(),notes:''});return states.get(k);};
 const picked=t=>{const s=current();if(!s.picks.has(t.name))s.picks.set(t.name,new Set());return s.picks.get(t.name);};
 const full=btn('Presentation mode',async()=>{
  if(!valid())return;
  presentation=!presentation;desk.classList.toggle('bd-presenting',presentation);full.textContent=presentation?'Exit presentation':'Presentation mode';
  if(presentation){try{if(desk.requestFullscreen)await desk.requestFullscreen();}catch{/* readable in-page presentation still works */}}
  else if(document.fullscreenElement===desk){try{await document.exitFullscreen();}catch{}}
 },'small-button');
 desk.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&presentation){presentation=false;desk.classList.remove('bd-presenting');full.textContent='Presentation mode';}});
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
 const warning=el('p','bd-warning',data.coverage?.partial?'Some records or roster identities are incomplete. Bring frequencies use only verified six-member lineups; performance figures are recorded subtotals.':'Bring frequencies use verified six-member lineups. Small samples are descriptive, not probabilities.');
 desk.append(warning,stage);
 function metric(parent,label,value){const box=el('div','bd-metric');box.append(el('span','',label),el('strong','',value));parent.append(box);}
 function section(parent,name){const box=el('section','bd-panel');box.append(el('h3','',name));parent.append(box);return box;}
 function teamCard(parent,t){
  const card=el('article','bd-team');if(t.colour)card.style.setProperty('--bd-team',t.colour);
  const head=el('header','bd-team-head');head.append(el('h2','',t.name),el('p','muted',t.lastRecordedCoach?'Last recorded coach: '+t.lastRecordedCoach:'Coach not recorded'));card.append(head);
  const metrics=el('div','bd-metrics');metric(metrics,'W-L',t.record?t.record.wins+'-'+t.record.losses:'N/A');metric(metrics,'Differential',t.record?(t.record.differential>0?'+':'')+fmt(t.record.differential):'N/A');metric(metrics,'Lineup coverage',t.completeLineups+'/'+t.recordedGames);card.append(metrics);
  const roster=section(card,'Team overview'),picks=picked(t),count=el('p','bd-pick-count','Your predicted lineup · '+picks.size+'/6');
  roster.append(count,el('p','muted bd-small','Sorted by verified bring count, then recorded appearances and damage. Select up to six Pokémon for your own prediction.'));
  const grid=el('div','bd-roster');
  for(const m of t.roster){
   const tile=btn('',()=>{if(picks.has(m.id))picks.delete(m.id);else if(picks.size<6)picks.add(m.id);else{message.textContent='Choose at most six for '+t.name+'.';return;}paint();},'bd-mon');
   tile.setAttribute('aria-pressed',String(picks.has(m.id)));tile.setAttribute('aria-label',m.name+'; bring count '+freq(m)+(picks.has(m.id)?'; selected':''));
   const top=el('div','bd-mon-top');top.append(icon('taken',m.name),el('strong','',m.name));tile.append(top,el('span','bd-bring',freq(m)+' brought'),el('span','bd-small',m.kills===null?'No attributed performance':fmt(m.kills)+' K · '+fmt(m.damage)+'% damage'));
   grid.append(tile);
  }
  roster.append(grid);
  const selection=el('div','bd-selected');for(const m of t.roster.filter(m=>picks.has(m.id)))selection.append(el('span','bd-chip',m.name));
  if(!picks.size)selection.append(el('span','muted','No personal predictions selected.'));roster.append(selection);
  const clear=btn('Clear prediction',()=>{picks.clear();paint();},'small-button bd-edit');roster.append(clear);
  const perf=section(card,'Key performers');
  for(const [key,label,unit] of [['kills','Most recorded KOs',''],['damage','Most recorded damage','%'],['healing','Most recorded healing','%']]){
   const group=el('div','bd-leaders');group.append(el('h4','',label));const rows=leaders(t,key);
   if(!rows.length)group.append(el('p','muted bd-small','No positive comparable record.'));
   for(const m of rows){const row=el('div','bd-leader');row.append(icon('taken',m.name),el('span','',m.name),el('strong','',fmt(m[key])+unit));group.append(row);}perf.append(group);
  }
  const history=section(card,'Recent lineups');
  if(!t.recent.length)history.append(el('p','muted','No attributed matches yet.'));
  for(const g of t.recent){const row=el('div','bd-recent');row.append(el('strong','','Week '+String(g.week).replace(/^week\s*/i,'')+' · '+g.opponent+' · '+g.winner),el('span','bd-small muted',g.complete?'Verified six':'Partial lineup'));const mons=el('div','bd-recent-mons');for(const name of g.lineup){const mon=el('span','bd-recent-mon');mon.append(icon('taken',name),el('small','',name));mons.append(mon);}row.append(mons);history.append(row);}
  const moves=section(card,'Observed moves');
  moves.append(el('p','muted bd-small','Recorded use only. Unseen moves, items and abilities are not inferred.'));
  const observed=t.roster.filter(m=>m.observedMoves.length);
  if(!observed.length)moves.append(el('p','muted','No recorded moves.'));
  for(const m of observed){const row=el('details','bd-moves'),summary=el('summary','',m.name+' · '+m.enteredGames+' entered games');row.append(summary);const list=el('div','bd-move-list');for(const v of m.observedMoves)list.append(el('span','bd-chip',v.name+' · '+v.games+' games'));row.append(list);moves.append(row);}
  parent.append(card);
 }
 function paint(){
  if(!valid())return;stage.replaceChildren();
  const a=teams.find(t=>t.name===teamA.value),b=teams.find(t=>t.name===teamB.value&&t.name!==a?.name);
  if(!a)return;const selected=matches[Number(fixture.value)];
  const top=el('header','bd-match-head');top.append(el('span','bd-small muted',fixture.value!=='custom'&&selected?'Week '+String(selected.week).replace(/^week\s*/i,'')+' · no verified result recorded':'Current roster snapshot'),el('h2','',b?a.name+' vs '+b.name:a.name+' team overview'));stage.append(top);
  const comparison=el('div','bd-comparison'+(b?' bd-two':''));teamCard(comparison,a);if(b)teamCard(comparison,b);stage.append(comparison);
  const story=section(stage,'Talking points for the video');const points=talkingPoints(a,b);
  if(!points.length)story.append(el('p','muted','Not enough recorded matches for evidence-based storylines. Discuss roster composition instead.'));
  else{const list=el('ul','bd-story-list');for(const point of points)list.append(el('li','',point));story.append(list);}
  const notes=section(stage,'Your commentary notes');notes.classList.add('bd-private-notes');const input=el('textarea');input.placeholder='Opening angle, expected six, possible surprises, key questions…';input.value=current().notes;input.setAttribute('aria-label','Temporary commentary notes');input.addEventListener('input',()=>{current().notes=input.value;});notes.append(input,el('p','muted bd-small','Temporary to this open desk. Copy the outline before leaving or refreshing.'));
 }
 fixture.addEventListener('change',()=>{if(fixture.value!=='custom'){const m=matches[Number(fixture.value)];if(m){teamA.value=m.home;teamB.value=m.away;}}paint();});
 for(const select of [teamA,teamB])select.addEventListener('change',()=>{fixture.value='custom';if(teamA.value===teamB.value)teamB.value='';paint();});
 paint();
}
window.LaminaBroadcastDesk={render,talkingPoints,leaders};
})();
