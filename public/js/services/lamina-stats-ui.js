/* Original Stats categories, rendered from the scoped D1 detail projection.
 * Each tab owns its controls and DOM; no network calls when changing scope. */
(()=>{
'use strict';
const numeric=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
const ident=x=>String(x||'').toLowerCase().replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/[.:_ ]/g,'-').replace(/-+/g,'-').replace(/^mega-(.+?)(?:-([xyz]))?$/,'$1-mega-$2').replace(/-$/,'').replace(/-mega([xyz])$/,'-mega-$1').replace(/^primal-(kyogre|groudon)$/,'$1-primal');
const base=x=>x.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');
const columns=['games','sentInGames','sentOut','kills','deaths','assists','damageDealt','damageTaken','directDamage','indirectDamage','damageHealed','healingProvided'];
function aggregate(games,byTeam=true){
 const out=new Map();
 for(const g of games)for(const m of g.pokemon||[]){
   const id=m.formId||ident(m.species),key=JSON.stringify([byTeam?m.franchiseName:null,id]);
   if(!out.has(key))out.set(key,{formId:id,species:m.species,teams:[],games:0,sentInGames:0,sentOut:0,kills:0,deaths:0,assists:0,damageDealt:0,damageTaken:0,directDamage:0,indirectDamage:0,damageHealed:0,healingProvided:0,healingKnown:true,healingProvidedKnown:true,damageSplitKnown:true});
   const row=out.get(key);
   if(!row.teams.includes(m.franchiseName))row.teams.push(m.franchiseName);
   for(const c of columns)row[c]+=numeric(m[c]);
   if(m.damageSplitKnown===false)row.damageSplitKnown=false;
   if(m.healingKnown!==true)row.healingKnown=false;
   if(m.healingProvidedKnown!==true)row.healingProvidedKnown=false;
 }
 return [...out.values()].map(r=>({...r,diff:r.kills-r.deaths,kpg:r.games?r.kills/r.games:0,dpg:r.games?r.damageDealt/r.games:0}));
}
// Pure selectors used by the landing cards, ranking rows and analysis panels.
function matchMon(m,query){return m.formId===query.formId&&(!query.teams?.length||query.teams.includes(m.franchiseName));}
function observedMoves(games,query){
 const out=new Map();let eligible=0,covered=0;
 for(const g of games){
   const mons=(g.pokemon||[]).filter(m=>matchMon(m,query)&&numeric(m.sentInGames)>0);
   if(!mons.length)continue;eligible++;
   if(!mons.some(m=>Array.isArray(m.observedMoves)))continue;covered++;
   const perGame=new Map();
   for(const m of mons)for(const x of m.observedMoves||[]){const id=ident(x.name),row=perGame.get(id)||{name:x.name,uses:0};row.uses+=numeric(x.uses);perGame.set(id,row);}
   for(const [id,x] of perGame){const row=out.get(id)||{name:x.name,uses:0,games:0};row.games++;row.uses+=x.uses;out.set(id,row);}
 }
 return {eligible,covered,rows:[...out.values()].sort((a,b)=>b.games-a.games||b.uses-a.uses||a.name.localeCompare(b.name))};
}
function relatedFlow(games,query,direction='damage',role='source'){
 const out=new Map();let covered=0,unknown=false;
 for(const g of games){
   const relevant=(g.pokemon||[]).some(m=>matchMon(m,query));if(!relevant)continue;
   if(!g.hpFlow)continue;covered++;if(g.hpFlow.unknownEvents)unknown=true;
   for(const x of g.hpFlow.rows||[]){
     if(x.direction!==direction||x.category==='HP redistribution'||ident(x[role])!==query.formId||query.teams?.length&&!query.teams.includes(x[role+'Team']))continue;
     const key=JSON.stringify([x.category,x.effect]),r=out.get(key)||{category:x.category,effect:x.effect,amount:0,events:0};
     r.amount+=numeric(x.amount);r.events+=numeric(x.events);out.set(key,r);
   }
 }
 return {covered,unknown,rows:[...out.values()].sort((a,b)=>b.amount-a.amount||a.effect.localeCompare(b.effect))};
}
// Split recorded healing by recipient/source relationship, within each battle.
function healingBreakdown(games,query){
 const caused={self:0,teammates:0,opponents:0,unknown:0},regained={self:0,teammates:0,opponents:0,unknown:0};
 let battles=0,covered=0,partial=false;
 const matches=(x,role)=>ident(x[role])===query.formId&&(!query.teams?.length||query.teams.includes(x[role+'Team']));
 const relation=x=>!x.source||!x.target||!x.sourceTeam||!x.targetTeam?'unknown':x.sourceTeam!==x.targetTeam?'opponents':ident(x.source)===ident(x.target)?'self':'teammates';
 for(const g of games){
   const mons=(g.pokemon||[]).filter(m=>matchMon(m,query));if(!mons.length)continue;battles++;
   if(!g.hpFlow){partial=true;continue;}covered++;
   if(g.hpFlow.unknownEvents||mons.some(m=>m.healingKnown!==true||m.healingProvidedKnown!==true))partial=true;
   for(const x of g.hpFlow.rows||[]){if(x.direction!=='healing'||x.category==='HP redistribution')continue;
     const k=relation(x);if(matches(x,'source'))caused[k]+=numeric(x.amount);if(matches(x,'target'))regained[k]+=numeric(x.amount);
   }
 }
 return {caused,regained,battles,covered,partial};
}
function rankedPerformance(games,key){
 const known=m=>key==='healingProvided'?m.healingProvidedKnown:key==='damageHealed'?m.healingKnown:['directDamage','indirectDamage'].includes(key)?m.damageSplitKnown:true;
 return aggregate(games).filter(m=>known(m)).sort((a,b)=>numeric(b[key])-numeric(a[key])||b.kills-a.kills||a.species.localeCompare(b.species));
}
function aggregateLuck(games,mode){
 const out=new Map();
 for(const g of games){
   const source=mode==='pokemon'?g.luckPokemon:g.luckTeams;
   if(!source?.length)continue;
   for(const m of source){
     const label=mode==='game'?g.teams.join(' vs '):mode==='pokemon'?m.species:m.team;
     const key=mode==='game'?g.id:mode==='pokemon'?JSON.stringify([m.team,m.formId]):m.team;
     if(!out.has(key))out.set(key,{label,species:mode==='pokemon'?m.species:null,formId:mode==='pokemon'?m.formId:null,teams:[],games:0,id:mode==='game'?g.id:null,winner:mode==='game'?g.winner:null});
     const row=out.get(key);if(m.team&&!row.teams.includes(m.team))row.teams.push(m.team);
     row.games++;
     for(const [k,v] of Object.entries(m))if(typeof v==='number')row[k]=numeric(row[k])+v;
   }
 }
 return [...out.values()].sort((a,b)=>numeric(b.score)-numeric(a.score)||a.label.localeCompare(b.label));
}
// A scoring method is opaque and only comparable inside one response.
function luckGroups(games){
 const by=new Map();let unknown=0;
 for(const g of games){
  if(!g.luckTeams?.length&&!g.luckPokemon?.length)continue;
  if(!/^method-[1-9][0-9]*$/.test(g.luckModel||'')){unknown++;continue;}
  const group=by.get(g.luckModel)||[];group.push(g);by.set(g.luckModel,group);
 }
 return {groups:[...by].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([id,games])=>({id,games,label:'Scoring method '+id.split('-')[1]})),unknown};
}
function comparableSeasonLuck(games,mode){
 const {groups,unknown}=luckGroups(games);
 return groups.length===1&&!unknown&&groups[0].games.length===games.length?aggregateLuck(groups[0].games,mode):[];
}
function luckBattleSides(games){
 const rows=[];
 for(const g of games)for(const m of g.luckTeams||[])rows.push({...m,label:m.team+' · '+g.teams.join(' vs '),id:g.id,team:m.team,teams:[m.team],games:1});
 return rows.sort((a,b)=>numeric(b.score)-numeric(a.score)||a.label.localeCompare(b.label));
}
const definitions=[
 ['Move Usage','Most Used Move','counter','moveUses','Number of times a move was used.'],
 ['Move Usage','Most Missed Move','counter','misses','Raw number of misses, not miss rate.'],
 ['Move Usage','Most Spammy Pokémon','spam','mostSpammy','Largest number of uses of one move by one Pokémon in a battle.'],
 ['Items & Switching','Most Consumed Item','counter','itemConsumed','Held items consumed by their users.'],
 ['Items & Switching','Most Knocked Off Item','counter','itemKnockedOff','Items removed by Knock Off.'],
 ['Items & Switching','Most Removed Item','counter','itemRemoved','Items removed by any tracked removal effect.'],
 ['Items & Switching','Most Switches in a Battle','game','switches','Combined non-opening entries by both players, including forced replacements and forced switches. Not a count of turns spent switching.'],
 ['Combat','Most Statuses Inflicted','counter','statusInflicted','Successfully inflicted status conditions.'],
 ['Combat','Most Critical Hits by Pokémon','mon','crits','Critical hits landed by each Pokémon.'],
 ['Combat','Most Flinches by Pokémon','mon','flinches','Flinches caused by each Pokémon.'],
 ['Battle Records','Longest Battle (Turns)','game','turns','Final logged battle turn.'],
 ['Battle Records','First Blood','single','firstBlood','First KO in a battle.'],
 ['Battle Records','First Blood → Win','ratio','firstBloodWon','Wins after first blood divided by first-blood games.'],
 ['Battle Records','Most Comeback Wins','comeback','','Won after spending more than half the battle behind in remaining Pokémon.'],
 ['Momentum','Kill Streak','streak','','Cross-match KO streak, ending when the Pokémon falls.'],
 ['Momentum','Most Closers','event','closers','Final KO of the opposing roster.'],
 ['Momentum','Most Revenge KOs','event','revengeKOs','KO answering a teammate’s recent KO within two turns.'],
 ['Momentum','Most Trade KOs','event','trades','Rapid opposing KO exchanges.'],
 ['Momentum','Sacrifices','event','sacrifices','Entered after a teammate fell, fainted within two active turns, no KO.'],
 ['Faints','Most First to Fall','single','firstFallen','First Pokémon KOed in a battle.'],
 ['Faints','Most Last to Fall','single','lastFallen','Final Pokémon KOed on the losing side.']
];
function rankMisc(games,def){
 const [, ,kind,key]=def,out=new Map(),streaks=new Map(),best=new Map();
 const status={tox:'Toxic',psn:'Poison',brn:'Burn',par:'Paralysis',slp:'Sleep',frz:'Freeze'};
 const isMon=['mon','single','ratio','event'].includes(kind);
 const add=(name,value=1,extra={})=>{
   if(!name)return;const id=isMon?JSON.stringify([extra.team||null,extra.formId||ident(name)]):name;
   if(!out.has(id))out.set(id,{label:name,value:0,species:isMon?name:null,...extra});
   out.get(id).value+=numeric(value);return out.get(id);
 };
 const source=games.filter(g=>g.misc);
 for(const g of source){
   const m=g.misc;
   if(kind==='counter')for(const [name,v] of m.counters[key]||[])add(key==='statusInflicted'?status[name]||name:name,v);
   if(kind==='mon')for(const p of m.pokemon)add(p.species,p[key],{team:p.team,formId:p.formId});
   if(kind==='event')for(const p of m.events[key]||[])if(p?.team)add(p.pokemon,1,{team:p.team,formId:p.formId});
   if(kind==='single'){const p=m.singles[key];if(p?.team)add(p.pokemon,1,{team:p.team,formId:p.formId});}
   if(kind==='game'&&m[key]>0)add(g.id,m[key],{label:g.teams.join(' vs ')+' · '+g.week,id:g.id});
   if(kind==='spam'&&m.singles[key]){const p=m.singles[key];add(g.id,p.count,{label:p.pokemon+' · '+p.move+' · '+g.week,species:p.pokemon,id:g.id});}
   if(kind==='ratio'){const p=m.singles[key];if(p?.pokemon&&p.won!==null){const entry=add(p.pokemon,p.won?1:0,{total:0,team:p.team,formId:p.formId});if(entry)entry.total++;}}
   if(kind==='comeback')for(const team of m.comebacks)add(team);
 }
 if(kind==='streak'){
   for(const g of [...source].sort((a,b)=>a.uploadtime-b.uploadtime||a.id.localeCompare(b.id))){
     for(const p of g.misc.pokemon){
       const k=JSON.stringify([p.team,ident(p.species)]),s=streaks.get(k)||{label:p.species,species:p.species,team:p.team,value:0,matches:0};
       if(p.downs>0){s.value+=p.downs;s.matches++;}
       const old=best.get(k);if(s.value>0&&(!old||s.value>old.value||s.value===old.value&&s.matches>old.matches))best.set(k,{...s});
       if(p.fallen>0){s.value=0;s.matches=0;}streaks.set(k,s);
     }
   }
   return [...best.values()].sort((a,b)=>b.value-a.value||b.matches-a.matches||a.label.localeCompare(b.label));
 }
 return [...out.values()].map(r=>kind==='ratio'?{...r,display:r.value+'/'+r.total+' ('+(100*r.value/r.total).toFixed(1)+'%)',value:100*r.value/r.total}:r).sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label));
}
// Resolve a completed fixture only by its exact week and unordered franchise pair.
function fixtureGame(games,week,home,away){
 const wk=x=>String(x??'').trim().replace(/^week\s+/i,'').toLowerCase();
 const rows=(games||[]).filter(g=>wk(g.week)===wk(week)&&Array.isArray(g.teams)&&g.teams.length===2&&g.teams.includes(home)&&g.teams.includes(away)&&home!==away);
 return rows.length===1?rows[0]:null;
}
// Entertainment-only, season-scoped Elo baseline. No wagers, payouts or
// roster-strength assumptions. Use verified previous fixture rounds only.
// Updates within a round use frozen ratings so fixture ordering is irrelevant.
function fixtureOdds(ladder,week,home,away){
 const number=x=>{const m=String(x??'').trim().match(/^(?:week\s*)?(\d+)$/i);return m&&Number.isSafeInteger(Number(m[1]))&&Number(m[1])>0?Number(m[1]):null;};
 const target=number(week),groups=ladder?.groups;
 if(target===null||home===away||ladder?.status!=='verified_fixture_based'||ladder.partialReplayIndex||!Array.isArray(groups)||!Array.isArray(ladder.matchResults))return null;
 const teams=new Set(groups.flatMap(g=>(g.standings||[]).map(t=>t.team)));
 if(!teams.has(home)||!teams.has(away))return null;
 const rating=new Map([...teams].map(t=>[t,1500])),played=new Map([...teams].map(t=>[t,0])),rounds=new Map(),seen=new Set();
 const chance=(a,b)=>1/(1+10**((b-a)/400));
 let count=0;
 for(const r of ladder.matchResults){
  const w=number(r?.week);
  if(w===null||w>=target)continue;
  if(!teams.has(r.home)||!teams.has(r.away)||r.home===r.away||![r.home,r.away].includes(r.winner))return null;
  const key=JSON.stringify([w,...[r.home,r.away].sort()]);if(seen.has(key))return null;seen.add(key);
  if(!rounds.has(w))rounds.set(w,[]);rounds.get(w).push(r);
 }
 for(const [,rows] of [...rounds].sort(([a],[b])=>a-b)){
  const delta=new Map();for(const r of rows){
   const d=32*((r.winner===r.home?1:0)-chance(rating.get(r.home),rating.get(r.away)));
   delta.set(r.home,(delta.get(r.home)||0)+d);delta.set(r.away,(delta.get(r.away)||0)-d);
   for(const t of [r.home,r.away])played.set(t,played.get(t)+1);count++;
  }
  for(const [t,d] of delta)rating.set(t,rating.get(t)+d);
 }
 const raw=chance(rating.get(home),rating.get(away));
 const homePercent=Math.max(1,Math.min(99,Math.round(raw*100))),awayPercent=100-homePercent;
 return {homePercent,awayPercent,homeOdds:100/homePercent,awayOdds:100/awayPercent,homeGames:played.get(home),awayGames:played.get(away),matches:count,early:Math.min(played.get(home),played.get(away))<5,partial:!!(ladder.unverifiedMatches||ladder.unreadableReplayCount),model:'elo-season-v1'};
}
function crestNames(team){
 const names=(team?.pokemon||[]).filter(m=>typeof m?.name==='string'&&m.name.trim()).slice().sort((a,b)=>(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name)).map(m=>m.name);
 const signature=names.find(n=>ident(n)===ident(team?.signaturePokemon));
 return [...new Set([...(signature?[signature]:[]),...names])];
}
function render(root,data,u,{analysisOnly=false}={}){
 const {el,append,heading,btn,link,icon,childrenEmpty,pageTabs,uiState,card}=u;
 if(!analysisOnly)root.classList.add('stat-page');
 const p=data.performance,detail=p?.detail,games=detail?.games||[],rosters=data.rosters?.teams||[],state=uiState('stats');
 const diagnostics=()=>p?.diagnosticsAvailable===true&&u.canSiteAdmin?.()===true;
 const colours=new Map(rosters.filter(t=>/^#[0-9a-f]{6}$/i.test(t.colour||'')).map(t=>[t.franchiseName,t.colour]));
 const tint=(node,teams)=>{if(teams?.length===1&&colours.has(teams[0]))node.style.setProperty('--team-color',colours.get(teams[0]));else node.style.removeProperty('--team-color');return node;};
 const format=(v,d=0)=>v==null?'N/A':Number(v).toLocaleString('en-AU',{minimumFractionDigits:d,maximumFractionDigits:d});
 const weekName=w=>/^(?:week\b|unassigned)/i.test(String(w))?String(w):'Week '+w;
 const winnerLabel=g=>g.winner?(g.winnerCoach||g.winner)+' won':'Result unknown';
 const coachFor=(g,team)=>g.coaches?.[g.teams.indexOf(team)]||null;
 const unresolvedForms=p?.unresolvedRosterForms||0;
 const sourceIncomplete=!!(!detail||detail.limited||detail.excluded||p?.partialImport||p?.partialSideRosters||p?.truncated||unresolvedForms);
 const weeks=[...new Set(games.map(g=>g.week))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const weekOptions=[['all','All weeks'],...weeks.map(w=>[w,/^week\b/i.test(w)||w==='Unassigned'?w:'Week '+w])];
 const fields=(parent,items,key)=>{
   const box=el('div','stat-controls'),nodes={};state.controls=state.controls||{};
   const values=state.controls[key]||(state.controls[key]={});
   for(const [id,title,options,initial] of items){
     const label=el('label','filter-field',title),node=el(options?'select':'input');
     if(options)for(const [v,t] of options)node.append(new Option(t,v));else{node.type='search';node.placeholder=title;}
     node.value=values[id]??initial??(options?options[0][0]:'');
     if(options&&node.selectedIndex<0)node.selectedIndex=0;
     node.setAttribute('aria-label',title);label.append(node);box.append(label);nodes[id]=node;
     node.addEventListener(options?'change':'input',()=>{values[id]=node.value;});
   }if(items.length)parent.append(box);return nodes;
 };
 const watch=(controls,paint)=>{for(const node of Object.values(controls))node.addEventListener(node.tagName==='SELECT'?'change':'input',paint);paint();};
 const scoped=week=>week==='all'?games:games.filter(g=>g.week===week);
 const monLabel=(m,action)=>{const b=tint(btn('',action,'stat-mon'),m.teams||[m.franchiseName]);b.append(icon('taken',m.species),el('span','',m.species));return b;};
 function table(parent,headers,rows){
   if(!rows.length){childrenEmpty(parent,'No statistics for this selection','');return;}
   const wrap=el('div','stats-scroll'),t=el('table','stats-table lamina-stat-table'),thead=el('thead'),tr=el('tr');
   const body=el('tbody'),buttons=[],key=JSON.stringify(headers);state.sorts=state.sorts||{};
   const value=x=>x instanceof Node?x.textContent.trim():x;
   const missing=x=>x==null||x==='N/A'||x==='';
   const number=x=>typeof x==='number'?x:typeof x==='string'&&/^[+-]?[\d,]+(?:\.\d+)?%?$/.test(x.trim())?Number(x.replace(/[,％%]/g,'')):null;
   function paint(){const chosen=state.sorts[key],ordered=rows.map((cells,i)=>({cells,i}));
    if(chosen)ordered.sort((a,b)=>{const x=value(a.cells[chosen.index]),y=value(b.cells[chosen.index]);if(missing(x)||missing(y))return Number(missing(x))-Number(missing(y))||a.i-b.i;const nx=number(x),ny=number(y),cmp=nx!==null&&ny!==null?nx-ny:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'});return (chosen.desc?-cmp:cmp)||a.i-b.i;});
    for(const [i,b] of buttons){const selected=chosen?.index===i;b.textContent=headers[i]+' '+(selected?(chosen.desc?'↓':'↑'):'↕');b.parentElement.setAttribute('aria-sort',selected?(chosen.desc?'descending':'ascending'):'none');}
    body.replaceChildren();
    for(const [index,{cells}] of ordered.entries()){const row=el('tr'),teamIndex=headers.indexOf('Franchise');if(teamIndex>=0&&typeof cells[teamIndex]==='string')tint(row,[cells[teamIndex]]);for(const [i,x] of cells.entries()){const td=el('td');if(i===0&&headers[0]==='#')td.textContent=String(index+1);else if(x instanceof Node)td.append(x);else td.textContent=x==null?'N/A':String(x);row.append(td);}body.append(row);}
   }
   for(const [i,h] of headers.entries()){const th=el('th');if(h==='#'||h==='Replay')th.textContent=h;else{const b=btn(h,()=>{const old=state.sorts[key],sample=rows.map(r=>value(r[i])).find(v=>!missing(v));state.sorts[key]={index:i,desc:old?.index===i?!old.desc:number(sample)!==null};paint();},'stat-sort-header');b.type='button';b.setAttribute('aria-label','Sort by '+h);b.style.cssText='background:none;border:0;color:inherit;font:inherit;cursor:pointer;white-space:nowrap;padding:0';th.append(b);buttons.push([i,b]);}tr.append(th);}
   thead.append(tr);t.append(thead,body);wrap.append(t);parent.append(wrap);paint();
 }
 function replayLink(g,label='View replay'){const a=link(label,'https://replay.pokemonshowdown.com/'+encodeURIComponent(g.id));a.target='_blank';a.rel='noopener noreferrer';return a;}
 // Reuse a single responsive analysis drawer and preserve navigation context.
 let drawer=null;
 function dialog(title,paint){
   if(drawer?.d.open){drawer.stack.push({title,paint});drawer.show();return;}
   const d=el('dialog','stat-dialog stat-analysis-drawer'),header=el('div','stat-dialog-head'),body=el('div','stat-dialog-body');
   const name=el('h2'),actions=el('div','stat-drawer-actions'),stack=[{title,paint}];
   const back=btn('Back',()=>{if(stack.length>1){stack.pop();drawer.show();}});
   actions.append(back,btn('Close',()=>d.close()));header.append(name,actions);body.tabIndex=0;body.setAttribute('aria-label','Statistics detail');d.append(header,body);document.body.append(d);
   const show=()=>{const entry=stack[stack.length-1];name.textContent=entry.title;d.setAttribute('aria-label',entry.title);back.hidden=stack.length===1;body.replaceChildren();entry.paint(body);body.scrollTop=0;};
   drawer={d,stack,show};d.addEventListener('close',()=>{d.remove();if(drawer?.d===d)drawer=null;},{once:true});d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});show();d.showModal();actions.querySelector('button:last-child')?.focus({preventScroll:true});body.scrollTop=0;
 }
 function reveal(parent,title,paint,open=false){
   const panel=el('details','stat-reveal'),body=el('div','stat-reveal-content');
   panel.append(el('summary','',title),body);panel.open=open;
   let loaded=false;const load=()=>{if(panel.open&&!loaded){loaded=true;paint(body);}};panel.addEventListener('toggle',load);load();parent.append(panel);return panel;
 }
 function metrics(parent,entries){
   const grid=el('div','stat-profile-metrics stat-compact-metrics');
   for(const [label,value] of entries){const x=el('div');x.append(el('small','muted',label),el('strong','',String(value??'N/A')));grid.append(x);}parent.append(grid);
 }
 function bars(parent,rows,label,value,display){
   if(!rows.length){parent.append(el('p','small muted','No recorded observations for this selection.'));return;}
   const max=Math.max(1,...rows.map(value)),box=el('div','stat-bar-list');
   for(const row of rows){const line=el('div','stat-bar-line'),head=el('div','stat-bar-head'),track=el('div','stat-bar-track'),fill=el('div','stat-bar-fill');head.append(el('span','',label(row)),el('strong','',display(row)));fill.style.width=Math.max(0,Math.min(100,100*value(row)/max))+'%';track.append(fill);line.append(head,track);box.append(line);}parent.append(box);
 }
 function moveView(parent,query,selection){
   const observed=observedMoves(selection,query);
   parent.append(el('p','small muted','Move records from '+observed.covered+' of '+observed.eligible+' battles in which this Pokémon entered. A move that was never used may still have been on its set.'));
   table(parent,['Move','Battles revealed','Uses'],observed.rows.map(x=>[x.name,x.games,x.uses]));
 }
 function flowView(parent,query,selection,direction,role){
   const result=relatedFlow(selection,query,direction,role);
   const count=selection.filter(g=>(g.pokemon||[]).some(m=>matchMon(m,query))).length;
   parent.append(el('p','small muted',result.covered===0?'No detailed health records for these battles.':'Recorded in '+result.covered+' of '+count+' battles.'+(result.unknown?' Some health changes could not be measured.':'')));
   bars(parent,result.rows.slice(0,8),x=>x.effect,x=>x.amount,x=>format(x.amount,1)+'%');
   if(result.rows.length>8)reveal(parent,'All recorded sources',b=>table(b,['Effect','Category','HP (%)','Events'],result.rows.map(x=>[x.effect,x.category,format(x.amount,1),x.events])));
 }
 function healthNote(parent){parent.append(el('p','small muted','100% is one full health bar. Losing or regaining 25% four times adds up to 100%. Only actual health changes count, not unused healing or overkill.'));}
 function analysisTabs(parent,items,initial){
   const nav=el('div','stat-analysis-tabs'),content=el('div','stat-analysis-view');const buttons=new Map();
   const select=key=>{const item=items.find(x=>x[0]===key);if(!item)return;for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===key));content.replaceChildren();item[2](content);const scroll=parent.closest('.stat-dialog-body');if(scroll)scroll.scrollTop=0;};
   for(const [key,label] of items){const b=btn(label,()=>select(key),'stat-analysis-tab');b.type='button';buttons.set(key,b);nav.append(b);}parent.append(nav,content);select(items.some(x=>x[0]===initial)?initial:items[0][0]);return select;
 }
 function rankRows(parent,rows,key,selection,showValue){
   if(!rows.length){childrenEmpty(parent,'No statistics for this selection','');return;}
   const list=el('div','stat-ranked-list stat-direct-ranks'),header=el('div','stat-ranked-columns');
   const metricLabel=({diff:'K − D',damageDealt:'Damage',dpg:'Damage / game',directDamage:'Direct',indirectDamage:'Indirect',damageHealed:'Own HP restored',healingProvided:'Healing caused',assists:'Assists'})[key]||'Value';
   for(const [label,cls] of [['#','stat-rank-index'],['Pokémon / franchise','stat-rank-copy'],['Games','stat-rank-games'],['K / D / A','stat-rank-kda'],[metricLabel,'stat-rank-value'],['','stat-rank-chevron']])header.append(el('span',cls,label));list.append(header);
   const max=Math.max(0,...rows.map(m=>numeric(m[key])));
   rows.forEach((m,i)=>{const head=tint(btn('',()=>profile(m,selection),'stat-ranked-summary stat-ranked-row stat-rank-direct'),m.teams),copy=el('span','stat-rank-copy'),identity=el('span','stat-rank-identity'),metric=el('span','stat-rank-metric');
     head.type='button';head.setAttribute('aria-label','Analyse '+m.species+' · '+m.teams.join(', '));if(i<3)head.dataset.podium=String(i+1);
     copy.append(el('strong','',m.species),el('small','stat-rank-team',m.teams.join(', ')));identity.append(icon('taken',m.species),copy);
     metric.append(el('strong','stat-rank-value',String(showValue(m))));
     if(max>0){const track=el('span','stat-rank-meter'),fill=el('span','stat-rank-meter-fill');fill.style.width=Math.max(0,Math.min(100,100*numeric(m[key])/max))+'%';track.append(fill);metric.append(track);}
     copy.append(el('small','stat-phone-rank-meta',m.games+' games · '+m.kills+'/'+m.deaths+'/'+m.assists+' K/D/A'));
     head.append(el('span','stat-rank-index',String(i+1)),identity,el('span','stat-rank-games',String(m.games)),el('span','stat-rank-kda',m.kills+' / '+m.deaths+' / '+m.assists),metric,el('span','stat-rank-chevron','›'));list.append(head);
   });parent.append(list);
 }
 function profile(m,selectedGames=games){
   dialog(m.species,body=>{
     const group=selectedGames.filter(g=>g.pokemon.some(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName))));
     const row=aggregate(group.map(g=>({...g,pokemon:g.pokemon.filter(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName)))})))[0];
     const hero=tint(el('div','stat-mon-hero'),m.teams),copy=el('div','stat-mon-hero-copy');
     copy.append(el('small','muted',group.length===1?'Battle profile':'Season profile'),el('h3','',m.species),el('span','stat-rank-team',m.teams?.join(', ')||'Pokémon'));if(m.points!=null)copy.append(el('small','muted',m.points+' draft points'));
     hero.append(icon('taken',m.species),copy);
     if(row){const record=el('div','stat-mon-hero-record');record.append(el('strong','',row.kills+' / '+row.deaths+' / '+row.assists),el('small','muted','Kills / deaths / assists'));hero.append(record);}body.append(hero);
     const trend=group.map(g=>({label:weekName(g.week)+' · '+g.teams.join(' vs '),damage:aggregate([{...g,pokemon:g.pokemon.filter(x=>matchMon(x,m))}])[0]?.damageDealt||0}));
     const moveData=observedMoves(group,m),records=group.flatMap(g=>g.pokemon.filter(x=>matchMon(x,m)));
     const hp=(value,known=true)=>known?format(value,1)+'%':'N/A';
     const headingFor=(parent,title)=>parent.append(el('h3','stat-analysis-heading',title));
     let choose;
     const jump=(text,key)=>btn(text,()=>choose(key),'stat-text-action');
     choose=analysisTabs(body,[
       ['overview','Overview',b=>{
         if(!row){childrenEmpty(b,'No recorded performance',detail?'No verified battle statistics for this exact roster form and franchise.':'Detailed statistics unavailable.');return;}
         metrics(b,[['Battles brought',row.games],['Battles entered',row.sentInGames],['Damage inflicted',hp(row.damageDealt)],['Own HP lost',hp(row.damageTaken)]]);
         const grid=el('div','stat-profile-overview-grid'),moves=el('section','stat-insight-card'),recovery=el('section','stat-insight-card');
         headingFor(moves,'Most seen moves');if(moveData.rows.length)bars(moves,moveData.rows.slice(0,3),x=>x.name,x=>x.games,x=>x.games+' / '+moveData.eligible+' battles');else moves.append(el('p','small muted','No moves recorded.'));
         moves.append(jump('All observed moves →','moves'));
         headingFor(recovery,'Healing');metrics(recovery,[['Own HP restored',hp(row.damageHealed,row.healingKnown)],['Healing caused (self + others)',hp(row.healingProvided,row.healingProvidedKnown)]]);recovery.append(el('p','small muted','Own HP restored is health regained by this Pokémon. Healing caused is health it restored to anyone, including itself. These can overlap.'),jump('Healing breakdown →','recovery'));grid.append(moves,recovery);b.append(grid);
         const last=[...group].reverse()[0];if(last){const card=el('section','stat-insight-card stat-latest-battle');headingFor(card,'Latest recorded battle');const r=aggregate([{...last,pokemon:last.pokemon.filter(x=>matchMon(x,m))}])[0];card.append(el('small','muted',weekName(last.week)+' · '+winnerLabel(last)),el('strong','',last.teams.join(' vs ')),el('p','small muted',r.kills+' KOs · '+r.assists+' assists · '+hp(r.damageDealt)+' damage'),btn('Analyse battle →',()=>summary(last),'small-button stat-analysis-action'));b.append(card);}
       }],
       ['moves','Moves & set',b=>{headingFor(b,'Observed moves');moveView(b,m,group);const items=[...new Set(records.flatMap(x=>x.observedItems||[]))],abilities=[...new Set(records.flatMap(x=>x.observedAbilities||[]))];headingFor(b,'Items & abilities');b.append(el('p','','Items: '+(items.join(', ')||'None recorded')),el('p','','Abilities observed: '+(abilities.join(', ')||'None recorded')),el('p','small muted','Ability changes during a battle are included. These are observations, not a confirmed four-move set.'));}],
       ['damage','Damage',b=>{if(row)metrics(b,[['Total dealt',hp(row.damageDealt)],['Direct',hp(row.directDamage,row.damageSplitKnown)],['Indirect',hp(row.indirectDamage,row.damageSplitKnown)],['Per game',hp(row.dpg)]]);healthNote(b);b.append(el('p','small muted','Damage inflicted is damage credited to this Pokémon. Direct damage comes from attacks; indirect damage includes effects such as hazards and poison. Own HP lost includes damage from any recorded source, including self-inflicted losses.'));headingFor(b,'Damage caused by this Pokémon');flowView(b,m,group,'damage','source');headingFor(b,'Health lost by this Pokémon');flowView(b,m,group,'damage','target');headingFor(b,'Damage by battle');bars(b,trend,x=>x.label,x=>x.damage,x=>hp(x.damage));}],
       ['recovery','Recovery',b=>{
         healthNote(b);const split=healingBreakdown(group,m);
         if(row)metrics(b,[['Own HP restored',hp(row.damageHealed,row.healingKnown)],['Healing caused (self + others)',hp(row.healingProvided,row.healingProvidedKnown)]]);
         b.append(el('p','small muted','Example: Umbreon heals itself for 50% and a teammate for 40%. It caused 90% healing and regained 50% itself. The same self-heal counts in both totals.'));
         if(split.covered){const grid=el('div','stat-profile-overview-grid'),a=el('section','stat-insight-card'),c=el('section','stat-insight-card');
           headingFor(a,'Who did it heal?');metrics(a,[['Itself',hp(split.caused.self)],['Teammates',hp(split.caused.teammates)],['Opponents',hp(split.caused.opponents)],...(split.caused.unknown?[['Unknown recipient',hp(split.caused.unknown)]]:[])]);
           headingFor(c,'Who healed it?');metrics(c,[['Itself',hp(split.regained.self)],['Teammates',hp(split.regained.teammates)],['Opponents',hp(split.regained.opponents)],['Unknown source',hp(split.regained.unknown)]]);grid.append(a,c);b.append(grid);
           if(split.partial)b.append(el('p','small muted','Recorded healing only. Some battles or health changes are missing; these amounts may be incomplete.'));
         }
         reveal(b,'What caused the healing it gave?',x=>flowView(x,m,group,'healing','source'));
         reveal(b,'What restored its own health?',x=>flowView(x,m,group,'healing','target'));
       }],
       ['battles','Battles',b=>{headingFor(b,'Match history');table(b,['Week','Matchup','Kills','Assists','Fallen','Damage','Analysis','Replay'],group.map(g=>{const r=aggregate([{...g,pokemon:g.pokemon.filter(x=>matchMon(x,m))}])[0];return [weekName(g.week),g.teams.join(' vs '),r.kills,r.assists,r.deaths,hp(r.damageDealt),btn('Analyse',()=>summary(g)),replayLink(g,'Replay')];}));if(row)metrics(b,[['Total entries',row.sentOut],['Battles brought',row.games],['Battles entered',row.sentInGames]]);}],
       ['events','Events',b=>{
     const audit=el('section','stat-profile-section stat-audit');
     audit.append(el('h3','','Battle events'),el('p','small muted','Events are grouped by battle and ordered by turn. Assist damage is the credited contribution against that Pokémon, not necessarily damage on the listed turn.'));
     const weekLabel=w=>/^(?:week\b|unassigned)/i.test(w)?w:'Week '+w;
     let count=0;
     for(const g of group){
       const events=g.events.filter(e=>e.formId===m.formId&&(!m.teams?.length||m.teams.includes(e.team))).sort((a,b)=>(a.turn??Infinity)-(b.turn??Infinity));
       if(!events.length&&!g.eventsLimited)continue;
       count+=events.length;
       const battle=el('article','stat-audit-battle'),header=el('div','stat-audit-battle-head'),copy=el('div');
       copy.append(el('small','muted',weekLabel(g.week)),el('strong','',g.teams.join(' vs ')));
       header.append(copy,replayLink(g,'View replay'));battle.append(header);
       const list=el('div','stat-audit-events');
       const diagnosticRows=diagnostics()?el('details','stat-audit-diagnostics'):null;
       if(diagnosticRows)diagnosticRows.append(el('summary','small muted','Parser diagnostics'),el('p','small muted',g.parserRelease?'Parser '+g.parserRelease:g.parserVersion!=null?'Parser schema '+g.parserVersion:'Parser version unavailable'));
       for(const e of events){
         const row=el('div','stat-audit-event'),meta=el('div','stat-audit-meta'),badge=el('span','stat-event-tag '+e.kind,e.kind==='kill'?'KO':e.kind==='death'?'Fainted':'Assist');
         meta.append(el('span','small muted',e.turn==null?'Turn unknown':'Turn '+e.turn),badge);
         const attribution=el('div','stat-audit-attribution');
         const text=e.kind==='kill'?(e.killer||e.species)+' KOed '+(e.victim||'unknown target'):e.kind==='death'?(e.victim||e.species)+' fainted'+(e.killer?' to '+e.killer:' (no credited opponent)'):(e.species||m.species)+' assisted against '+(e.victim||'unknown target');
         attribution.append(el('strong','',text),el('span','small muted','Cause: '+(e.cause||'Not recorded')+(e.kind==='assist'&&e.killer?' · KO credit: '+e.killer:'')));
         const damage=el('div','stat-audit-damage');
         if(e.damage!=null)damage.append(el('strong','',format(e.damage,1)),el('span','small muted',e.kind==='assist'?'Assist contribution':'Event damage'));
         if(e.kind==='assist'&&e.percent!=null)damage.append(el('span','small muted',format(e.percent,1)+'% of victim HP pool'));
         row.append(meta,attribution);if(damage.childNodes.length)row.append(damage);list.append(row);
         if(diagnosticRows)diagnosticRows.append(el('p','small muted',(e.turn==null?'Turn unknown':'Turn '+e.turn)+' · '+e.kind+' · '+(e.sourceLog||'event log')+(e.damageField?' · '+e.damageField:' · damage not recorded')));
       }
       battle.append(list);if(diagnosticRows)battle.append(diagnosticRows);if(g.eventsLimited)battle.append(el('p','small muted','Some event records exceeded the audit limit for this replay.'));audit.append(battle);
     }
     if(!count)audit.append(el('p','small muted','No event logs available in the imported replay records.'));

         b.append(audit);
       }],
       ['luck','Luck',b=>{headingFor(b,'Recorded luck');const rows=group.flatMap(g=>(g.luckPokemon||[]).filter(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.team))).map(x=>({g,x})));if(!rows.length){childrenEmpty(b,'No luck records','');return;}
         metrics(b,[['Critical hits landed',rows.reduce((n,r)=>n+numeric(r.x.crits),0)],['Attacks dodged',rows.reduce((n,r)=>n+numeric(r.x.dodges),0)],['Turns lost to paralysis',rows.reduce((n,r)=>n+numeric(r.x.fullParalysis),0)]]);
         b.append(el('p','small muted','Recorded counts are not measures of luck by themselves. Scores from different methods cannot be added together. Adjusted luck is not yet available.'));
         const methods=luckGroups(group);
         for(const model of methods.groups){const subset=rows.filter(r=>r.g.luckModel===model.id);if(!subset.length)continue;headingFor(b,model.label+' · '+subset.length+' battle records');metrics(b,[['Recorded luck points',format(subset.reduce((n,r)=>n+numeric(r.x.score),0),2)]]);}
         table(b,['Week','Matchup','Scoring method','Recorded points','Crits','Dodges','Full paralysis'],rows.map(({g,x})=>[weekName(g.week),g.teams.join(' vs '),g.luckModel?'Method '+g.luckModel.split('-')[1]:'Unknown',format(x.score,2),x.crits,x.dodges,x.fullParalysis]));}]
     ],'overview');
   });
 }
 function summary(g){
   dialog(g.teams.join(' vs '),body=>{
     const matchHeader=el('div','stat-match-meta'),info=el('div');info.append(el('strong','',winnerLabel(g)),el('small','muted',g.week+' · '+(g.misc?.turns==null?'Turns unknown':g.misc.turns+' turns')));matchHeader.append(info,replayLink(g));body.append(matchHeader);
     analysisTabs(body,[['overview','Overview',b=>{
     const teams=el('div','stat-battle-teams');
     for(const team of g.teams){
       const mons=g.pokemon.filter(m=>m.franchiseName===team),tot=k=>mons.reduce((n,m)=>n+numeric(m[k]),0),node=el('section','stat-battle-team');tint(node,[team]);
       const coach=coachFor(g,team);node.append(el('h3','',team),el('small','muted',[coach,g.winner===team?'Winner':g.winner?'Defeated':'Result unknown'].filter(Boolean).join(' · ')));
       metrics(node,[['Kills',tot('kills')],['Fallen',tot('deaths')],['Damage',format(tot('damageDealt'),1)+'%'],['Own HP restored',mons.length&&mons.every(m=>m.healingKnown)?format(tot('damageHealed'),1)+'%':'N/A']]);
       for(const m of mons){const row=el('div','stat-battle-mon');row.append(monLabel(m,()=>profile({...m,teams:[team]},[g])),el('small','muted',m.kills+'/'+m.deaths+'/'+m.assists+' K/D/A'),el('strong','',format(m.damageDealt,1)+'%'));node.append(row);}teams.append(node);
     }b.append(teams);
     const best=key=>g.pokemon.filter(m=>key!=='healingProvided'||m.healingProvidedKnown).sort((a,b)=>numeric(b[key])-numeric(a[key]))[0];
     const stand=el('div','stat-standouts');
     for(const [label,key] of [['Most KOs','kills'],['Most damage','damageDealt'],['Most healing caused','healingProvided']]){const m=best(key);if(!m||!numeric(m[key]))continue;const item=el('div','stat-standout');item.append(el('small','muted',label),monLabel(m,()=>profile({...m,teams:[m.franchiseName]},[g])),el('strong','',format(m[key],key==='kills'?0:1)+(key==='kills'?'':'%')));stand.append(item);}
     if(stand.childNodes.length){b.append(el('h3','','Standout performances'),stand);}
     }],['timeline','Timeline',b=>{const rows=(g.events||[]).filter(e=>e.kind!=='death'||!e.killer).sort((a,b)=>(a.turn??Infinity)-(b.turn??Infinity));table(b,['Turn','Pokémon','Event','Target','Cause','HP / contribution'],rows.map(e=>[e.turn,e.species,e.kind==='kill'?'KO':e.kind==='assist'?'Assist':'Fainted',e.kind==='death'?e.species:e.victim,e.cause,format(e.damage,1)]));if(g.eventsLimited)b.append(el('p','small muted','Event list is limited.'));}],
['damage','Damage & recovery',b=>{if(!g.hpFlow){b.append(el('p','muted','Detailed health records are unavailable for this battle.'));return;}healthNote(b);table(b,['Change','Cause','Who caused it','Whose HP changed','HP (%)','Times'],g.hpFlow.rows.map(x=>[x.direction==='healing'?'Restored':'Lost',x.effect,(x.source||'Unknown')+(x.sourceTeam?' · '+x.sourceTeam:''),x.target+' · '+x.targetTeam,format(x.amount,1),x.events]));}],
['luck','Luck',b=>{b.append(el('p','small muted','Recorded luck points use '+(g.luckModel?'scoring method '+g.luckModel.split('-')[1]:'an unknown scoring method')+'. They are not opportunity-adjusted. Do not compare them with points from a different method.'));for(const x of g.luckTeams||[]){const card=el('section','stat-insight-card');card.append(el('h3','',x.team));metrics(card,[['Recorded luck points',format(x.score,2)],['Critical hits landed',x.crits],['Attacks dodged',x.dodges],['Turns lost to paralysis',x.fullParalysis]]);b.append(card);}table(b,['Pokémon','Franchise','Recorded points'],(g.luckPokemon||[]).map(x=>[monLabel(x,()=>profile({...x,teams:[x.team]},[g])),x.team,format(x.score,2)]));if(g.luckEvidence){b.append(el('h3','','Random-event observations'),el('p','small muted','These are candidate events, not verified probabilities or a luck score.'+(g.luckEvidence.limited?' Detailed evidence was capped.':'')));metrics(b,[['Accuracy attempts',g.luckEvidence.counts.accuracy??'N/A'],['Critical-hit observations',g.luckEvidence.counts.critical??'N/A'],['Secondary observations',g.luckEvidence.counts.secondary??'N/A'],['Paralysis observations',g.luckEvidence.counts.paralysis??'N/A']]);}}],
['sets','Moves & sets',b=>{for(const m of g.pokemon.filter(x=>x.sentInGames>0)){b.append(el('h4','',m.species+' · '+m.franchiseName));moveView(b,{...m,teams:[m.franchiseName]},[g]);if(m.observedItems?.length)b.append(el('p','small muted','Items: '+m.observedItems.join(', ')));if(m.observedAbilities?.length)b.append(el('p','small muted','Ability IDs: '+m.observedAbilities.join(', ')));}}],
['records','Records',b=>{if(!g.misc){b.append(el('p','muted','No detailed record data.'));return;}metrics(b,[['Turns',g.misc.turns],['Switches',g.misc.switches]]);for(const [name,counters] of Object.entries(g.misc.counters||{}))if(counters.length)reveal(b,name.replace(/([A-Z])/g,' $1'),x=>table(x,['Record','Count'],counters.map(([label,n])=>[label,n])));}]],'overview');
     if(diagnostics())reveal(body,'Parser diagnostics',b=>b.append(el('p','small muted',g.parserRelease?'Parser '+g.parserRelease:'Parser version unavailable')));
   });
 }
 const section=(parent,title,description)=>{parent.append(heading(title,description));const result=el('div','stat-results');return result;};
 function overview(parent){
 const rows=(data.ladder?.groups||[]).flatMap(g=>g.standings.map(t=>({...t,conference:g.name})));
 const stats=aggregate(games,true),teams=new Map(rosters.map(t=>[t.franchiseName,t]));
 const list=rows.length?rows:rosters.map(t=>({team:t.franchiseName,conference:t.franchise?.conference,games:null,wins:null,losses:null}));
 const groups=new Map();for(const t of list){const name=t.conference||'Franchises';if(!groups.has(name))groups.set(name,[]);groups.get(name).push(t);}
 parent.append(heading('League Overview','Most brought counts team-preview appearances, not active turns. Sent in counts battles actually entered. Entries count all send-outs.'));
 for(const [name,entries] of groups){const section=el('section','overview-conference'),grid=el('div','stat-overview-grid');section.append(el('h3','overview-conference-title',name==='a'?'Conference A':name==='b'?'Conference B':name),grid);
 for(const t of entries){
 const roster=teams.get(t.team),mons=stats.filter(m=>m.teams.includes(t.team)&&m.games>0).sort((a,b)=>b.games-a.games||b.sentInGames-a.sentInGames||b.damageDealt-a.damageDealt);
 const top=mons[0],featured=top?.species||roster?.pokemon?.slice().sort((a,b)=>(b.points??-1)-(a.points??-1))[0]?.name;
 const node=btn('',()=>teamPanel(t.team),'stat-team-card overview-franchise');tint(node,[t.team]);
 const header=el('div','overview-franchise-head'),copy=el('div');copy.append(el('small','muted',t.games>0?'Rank '+t.rank:'Franchise'),el('h3','',t.team),el('strong','stat-record',t.games>0?t.wins+' – '+t.losses:'No results'));header.append(copy);if(featured)header.append(icon('taken',featured));node.append(header);
 const strip=el('div','overview-roster-strip');for(const mon of (roster?.pokemon||[]).slice().sort((a,b)=>(b.points??-1)-(a.points??-1)).slice(0,5))strip.append(icon('taken',mon.name));node.append(strip);
 const foot=el('div','overview-card-foot');foot.append(el('span','',top?'Most brought: '+top.species:roster?roster.pokemonCount+' Pokémon · '+roster.knownPoints+' pts':'No recorded roster'),el('span','','›'));node.append(foot);grid.append(node);
 }parent.append(section);}
 if(!list.length)childrenEmpty(parent,'No franchise data available','');
 }
 function performance(parent,mode){
   const labels={search:['Pokémon Search','Search league Pokémon and open their individual profiles.'],damage:['Damage Leaderboard','Compare damage and healing. 100% represents one full health bar; totals can exceed 100%.'],assists:['Assist Leaderboard','Ranked by credited assists.'],golden:['Golden Fist','Kills minus deaths, with total kills as the tiebreaker.']};
   const result=section(parent,...labels[mode]);
   const controls=fields(parent,[...(mode==='search'?[['query','Search Pokémon or franchise'],['type','Type',[['all','All types'],...['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'].map(t=>[t,t])]]]:[]),...(mode==='damage'?[['damage','Rank by',[['damageDealt','Total damage'],['dpg','Damage per game'],['directDamage','Direct damage'],['indirectDamage','Indirect damage'],['damageHealed','Own HP restored'],['healingProvided','Healing caused (self + others)']]]]:[])],mode);
   parent.append(result);let dex=null,loading=false;
   watch(controls,()=>{
     const selection=games,all=aggregate(selection);
     const rows=all.slice(),q=controls.query?.value.toLowerCase()||'',type=controls.type?.value||'all';
     let filtered=rows.filter(r=>!q||[r.species,...r.teams].join(' ').toLowerCase().includes(q));
     if(type!=='all'){
       if(!dex&&!loading){loading=true;window.SBL?.laminaFaFilters?.load().then(v=>{dex=v;controls.type.dispatchEvent(new Event('change'));}).catch(()=>{dex={};controls.type.dispatchEvent(new Event('change'));});}
       filtered=filtered.filter(m=>window.SBL?.laminaFaFilters?.matches({name:m.species},{type,move:'',ability:'',stat:''},dex)===true);
     }
     const sortKey=mode==='damage'?controls.damage.value:mode==='assists'?'assists':mode==='golden'?'diff':null;
     filtered.sort((a,b)=>(sortKey?(sortKey==='healingProvided'?Number(b.healingProvidedKnown)-Number(a.healingProvidedKnown):sortKey==='damageHealed'?Number(b.healingKnown)-Number(a.healingKnown):sortKey!=='damageDealt'&&sortKey.endsWith('Damage')?Number(b.damageSplitKnown)-Number(a.damageSplitKnown):0)||numeric(b[sortKey])-numeric(a[sortKey])||b.kills-a.kills:0)||a.species.localeCompare(b.species));
     result.replaceChildren();
     if(mode==='damage'){const meanings={damageDealt:'Damage credited to the Pokémon, from attacks and other effects.',dpg:'Average damage inflicted per battle brought.',directDamage:'Damage credited to attacks.',indirectDamage:'Damage credited to effects such as hazards or poison.',damageHealed:'Health regained by the Pokémon, no matter who or what healed it.',healingProvided:'Health this Pokémon restored to itself, teammates or opponents. This overlaps with own HP restored when it heals itself.'};result.append(el('p','small muted',meanings[sortKey]+' 100% = one full health bar.'));}
     if(type!=='all'&&!dex){childrenEmpty(result,'Loading type reference data','');return;}
     const luckRanks=new Map(comparableSeasonLuck(selection,'pokemon').map((m,i)=>[JSON.stringify([m.teams[0],m.formId||ident(m.species)]),i+1]));
     const name=m=>monLabel(m,()=>profile(m,selection));
     const baseHeaders=['Pokémon','Franchise'];
     let headers,values;
     const dmg=(m,key)=>key==='dpg'?format(m.dpg,1):key==='healingProvided'?m.healingProvidedKnown?format(m[key],1):'N/A':key==='damageHealed'?m.healingKnown?format(m[key],1):'N/A':key!=='damageDealt'&&!m.damageSplitKnown?'N/A':format(m[key],1);
     if(mode==='damage'){headers=['#',...baseHeaders,'Selected stat','Total','Direct','Indirect','Own HP restored (%)','Healing caused (%)','Kills','Kills/game','Assists','Fallen','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),dmg(m,sortKey),dmg(m,'damageDealt'),dmg(m,'directDamage'),dmg(m,'indirectDamage'),dmg(m,'damageHealed'),dmg(m,'healingProvided'),m.kills,format(m.kpg,2),m.assists,m.deaths,m.games];}
     else if(mode==='assists'){headers=['#',...baseHeaders,'Assists','Kills','Damage inflicted','Own HP lost','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),m.assists,m.kills,format(m.damageDealt,1),format(m.damageTaken,1),m.games];}
     else if(mode==='golden'){headers=['#',...baseHeaders,'K − D','Kills','Assists','Fallen','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),(m.diff>0?'+':'')+m.diff,m.kills,m.assists,m.deaths,m.games];}
     else{headers=[...baseHeaders,'Luck rank','Damage inflicted','Own HP lost','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries','Avg dmg/game'];values=m=>[name(m),m.teams.join(', '),luckRanks.get(JSON.stringify([m.teams[0],m.formId]))??'N/A',format(m.damageDealt,1),format(m.damageTaken,1),m.kills,format(m.kpg,2),m.assists,m.deaths,m.games,m.sentInGames,m.sentOut,format(m.dpg,1)];}
     if(mode==='search')table(result,headers,filtered.map(values));else{const valid=filtered.filter(m=>sortKey==='healingProvided'?m.healingProvidedKnown:sortKey==='damageHealed'?m.healingKnown:['directDamage','indirectDamage'].includes(sortKey)?m.damageSplitKnown:true);result.append(el('p','stat-rank-hint','Select any Pokémon to open its analysis. Bars compare positive scores with the leader.'));rankRows(result,valid,sortKey,selection,m=>sortKey==='diff'?((m.diff>0?'+':'')+m.diff):mode==='damage'?dmg(m,sortKey)+'%':m.assists);if(valid.length<filtered.length)result.append(el('p','small muted',(filtered.length-valid.length)+' Pokémon lack complete coverage for this metric. See full table.'));reveal(result,'Full sortable statistics',b=>table(b,headers,filtered.map(values)));}
     if(type!=='all'&&dex&&!dex.dex)result.append(el('p','muted small','Type reference data is unavailable.'));else if(type!=='all'&&rows.some(m=>window.SBL.laminaFaFilters.matches({name:m.species},{type,move:'',ability:'',stat:''},dex)===null))result.append(el('p','muted small','Some Pokémon lack type reference data and are excluded.'));
   });
 }
 function luckBoard(parent){
   const result=section(parent,'Luckiest','Recorded luck points are not yet adjusted for opportunities. Different scoring methods are kept separate.');
   const models=luckGroups(games);
   const controls=fields(parent,[['mode','View',[['team','Franchise'],['pokemon','Pokémon'],['game','Battle side']]],['model','Comparable scoring method',models.groups.length?models.groups.map(x=>[x.id,x.label+' ('+x.games.length+' battles)']):[['none','No comparable records']]],['order','Order',[['desc','Most favourable'],['asc','Least favourable']]]],'luck');parent.append(result);
   watch(controls,()=>{result.replaceChildren();const model=models.groups.find(x=>x.id===controls.model.value);
     if(models.unknown)result.append(el('p','small muted',models.unknown+' battles have an unknown scoring method and are excluded from rankings. Their individual battle records remain available.'));
     if(!model){childrenEmpty(result,'No comparable luck records','A consistent recorded scoring method is required for a ranking.');return;}
     const mode=controls.mode.value,rows=mode==='game'?luckBattleSides(model.games):aggregateLuck(model.games,mode);
     if(controls.order.value==='asc')rows.reverse();
     result.append(el('p','small muted',model.label+' · '+model.games.length+' of '+games.length+' battles. Recorded points only; no opportunity adjustment. Battle sides are ranked individually, not added together.'));
     const name=m=>m.species?append(monLabel(m,()=>profile({species:m.species,formId:m.formId||ident(m.species),teams:m.teams},model.games)),el('small','muted',' · '+m.teams.join(', '))):m.id?btn(m.label,()=>{const g=model.games.find(x=>x.id===m.id);if(g)summary(g);}):btn(m.label,()=>teamPanel(m.label));
     table(result,['#','Name','Recorded points','Crits landed','Attacks dodged','Battles'],rows.map((m,i)=>[i+1,name(m),format(m.score,2),numeric(m.crits),numeric(m.dodges),m.games]));
     reveal(result,'More recorded event counts',b=>table(b,['Name','Low-accuracy hits','Flinches caused','Confusion self-hits','Consecutive Protect','Full paralysis','Sleep turns','Freeze turns'],rows.map(m=>[name(m),numeric(m.lowAccuracyHits),numeric(m.flinches),numeric(m.confusionSelfHits),numeric(m.protectSuccesses),numeric(m.fullParalysis),numeric(m.sleepTurns),numeric(m.freezeTurns)])));
   });
 }
 function miscBoard(parent){
   const result=section(parent,'Misc','Battle records and unusual events from the original parser.');
   const controls=fields(parent,[['stat','Statistic',definitions.map((d,i)=>[String(i),d[0]+' · '+d[1]])],['sort','Order',[['desc','Highest first'],['asc','Lowest first']]]],'misc');parent.append(result);
   watch(controls,()=>{const d=definitions[Number(controls.stat.value)]||definitions[0],rows=rankMisc(games,d);if(controls.sort.value==='asc')rows.reverse();result.replaceChildren();result.append(el('h3','',d[1]),el('p','muted small',d[4]));
     table(result,['#','Record','Value'],rows.map((m,i)=>[i+1,m.id?btn(m.label,()=>{const g=games.find(x=>x.id===m.id);if(g)summary(g);}):m.species?append(monLabel({species:m.species,teams:m.team?[m.team]:[]},()=>profile({species:m.species,formId:m.formId||ident(m.species),teams:m.team?[m.team]:[]},games)),el('small','muted',m.team?' · '+m.team:'')):m.label,m.display??format(m.value,Number.isInteger(m.value)?0:1)]));
   });
 }
 function flowBoard(parent){
   const result=section(parent,'Damage & Recovery','How much health Pokémon lost or regained, and what caused it. One full health bar is 100%. These totals are separate from KOs and assists.');
   const categories=[...new Set(games.flatMap(g=>(g.hpFlow?.rows||[]).map(r=>r.category)))].sort();
   const controls=fields(parent,[['direction','View',[['damage','Damage sources'],['healing','Recovery sources']]],['category','Category',[['all','All categories'],...categories.map(c=>[c,c])]],['group','Rank by',[['effect','Effect'],['source','Who caused it'],['target','Whose HP changed'],['pair','Effect and Pokémon']]]],'hp-flow');
   parent.append(result);
   watch(controls,()=>{
     const selection=games,covered=selection.filter(g=>g.hpFlow),direction=controls.direction.value,category=controls.category.value,group=controls.group.value;
     const rows=covered.flatMap(g=>g.hpFlow.rows).filter(x=>x.direction===direction&&(category==='all'||x.category===category));
     result.replaceChildren();result.append(el('p','muted small','Health changes recorded in '+covered.length+' of '+selection.length+' battles. Missing records are not counted as zero. '+(direction==='healing'?'Who caused it shows the healer; whose HP changed shows who regained health. A Pokémon can be both.':'Who caused it shows the damage source; whose HP changed shows who lost health.')));healthNote(result);
     if(covered.some(g=>g.hpFlow.unknownEvents>0))result.append(el('p','muted small','Some HP changes could not be measured. Totals may be incomplete.'));
     const totals=new Map();
     for(const x of rows){
       const source=x.source||'Unknown source',target=x.target||'Unknown target';
       const label=group==='source'?source+(x.sourceTeam?' · '+x.sourceTeam:''):group==='target'?target+' · '+x.targetTeam:group==='pair'?x.effect+' · '+source+' → '+target:x.category+' · '+x.effect;
       const row=totals.get(label)||{label,amount:0,events:0};row.amount+=x.amount;row.events+=x.events;totals.set(label,row);
     }
     table(result,['#','Record','HP '+(direction==='damage'?'lost':'restored')+' (%)','Events'],[...totals.values()].sort((a,b)=>b.amount-a.amount||a.label.localeCompare(b.label)).map((x,i)=>[i+1,x.label,format(x.amount,1),x.events]));
     result.append(el('h3','','Pokémon breakdown'));
     const breakdown=new Map();
     for(const x of rows){const key=JSON.stringify([x.category,x.effect,x.source,x.sourceTeam,x.target,x.targetTeam]);const r=breakdown.get(key)||{...x,amount:0,events:0};r.amount+=x.amount;r.events+=x.events;breakdown.set(key,r);}
     const label=(species,team)=>species?append(el('span','mon-name'),icon('taken',species),el('span','',species+(team?' · '+team:''))):'Unknown';
     table(result,['Category','Effect','Who caused it','Whose HP changed','HP (%)','Events'],[...breakdown.values()].sort((a,b)=>b.amount-a.amount).map(x=>[x.category,x.effect,label(x.source,x.sourceTeam),label(x.target,x.targetTeam),format(x.amount,1),x.events]));
     if(direction==='damage'&&(category==='all'||category==='HP expenditure')){
       const measured=covered.filter(g=>Array.isArray(g.hpFlow.substituteHits)),hits=new Map();
       for(const g of measured)for(const x of g.hpFlow.substituteHits){const k=JSON.stringify([x.move,x.source,x.sourceTeam,x.target,x.targetTeam]),r=hits.get(k)||{...x,hits:0,breaks:0};r.hits+=x.hits;r.breaks+=x.breaks;hits.set(k,r);}
       result.append(el('h3','','Substitute hits'),el('p','muted small',measured.length+' of '+selection.length+' replays contain substitute-hit tracking. Counts only; the log does not reliably reveal HP absorbed. Not included in damage totals.'));
       table(result,['Move','Attacker','Substitute owner','Hits','Breaks'],[...hits.values()].sort((a,b)=>b.hits-a.hits).map(x=>[x.move,label(x.source,x.sourceTeam),label(x.target,x.targetTeam),x.hits,x.breaks]));
     }
   });
 }
 function franchise(parent){
   const result=section(parent,'Franchise Stats','Current published roster, including Pokémon with no recorded appearances.');
   const controls=fields(parent,[['team','Franchise',rosters.map(t=>[t.franchiseName,t.franchiseName])]],'franchise');parent.append(result);
   watch(controls,()=>{
     const selected=rosters.find(t=>t.franchiseName===controls.team.value),selection=games;result.replaceChildren();
     if(!selected){childrenEmpty(result,'No published roster available','');return;}
     const actual=aggregate(selection,true).filter(m=>m.teams.includes(selected.franchiseName)),claimed=new Set();
     const rows=[...selected.pokemon].sort((a,b)=>(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name)).map(mon=>{
       const id=ident(mon.name);
       // The server has already reconciled battle-time ownership. Current
       // roster entries must never absorb a different historical form.
       const candidate=actual.find(r=>r.formId===id);
       const row=candidate&&!claimed.has(candidate.formId)?candidate:null;if(row)claimed.add(row.formId);
       return {species:mon.name,formId:row?.formId||id,teams:[selected.franchiseName],points:mon.points,stats:row};
     });
     const value=(m,k,d=0)=>m.stats?format(m.stats[k],d):sourceIncomplete?'N/A':format(0,d);
     result.append(el('h3','',selected.franchiseName));
     table(result,['#','Pokémon','Points','Damage inflicted','Own HP lost','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries'],rows.map((m,i)=>[i+1,monLabel(m,()=>profile(m,selection)),m.points??'N/A',value(m,'damageDealt',1),value(m,'damageTaken',1),value(m,'kills'),value(m,'kpg',2),value(m,'assists'),value(m,'deaths'),value(m,'games'),value(m,'sentInGames'),value(m,'sentOut')]));
     const historical=actual.filter(m=>!claimed.has(m.formId));if(historical.length){result.append(el('h3','','Other recorded Pokémon'));table(result,['Pokémon','Kills','Assists','Fallen','Apps'],historical.map(m=>[monLabel(m,()=>profile(m,selection)),m.kills,m.assists,m.deaths,m.games]));}
     const exportButton=btn('Export CSV',()=>{
       const esc=x=>'"'+String(x??'').replaceAll('"','""')+'"';
       const csv=[['Pokémon','Points','Damage inflicted','Own HP lost','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries'],...rows.map(m=>[m.species,m.points,value(m,'damageDealt',1),value(m,'damageTaken',1),value(m,'kills'),value(m,'kpg',2),value(m,'assists'),value(m,'deaths'),value(m,'games'),value(m,'sentInGames'),value(m,'sentOut')])].map(r=>r.map(x=>esc(/^[=+@\-\t\r]/.test(String(x??''))?"'"+x:x)).join(',')).join('\n');
       const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='franchise-stats.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
     });result.append(exportButton);
   });
 }
 function replays(parent){
   const result=section(parent,'Replay Browser','Search processed battles and open their summaries.');
   const teams=[...new Set(games.flatMap(g=>g.teams))].sort();
   const controls=fields(parent,[['query','Search Pokémon, franchise or replay ID'],['week','Week',weekOptions],['team','Franchise',[['all','All franchises'],...teams.map(t=>[t,t])]],['result','Result',[['all','All results'],['known','Completed'],['unknown','Unknown']]]],'replays');parent.append(result);
   watch(controls,()=>{const q=controls.query.value.toLowerCase(),rows=scoped(controls.week.value).filter(g=>(controls.team.value==='all'||g.teams.includes(controls.team.value))&&(controls.result.value==='all'||(controls.result.value==='known')===!!g.winner)&&[g.id,g.format,...g.teams,...(g.coaches||[]),...g.pokemon.map(m=>m.species)].join(' ').toLowerCase().includes(q)).reverse();result.replaceChildren();
     const desktop=el('div','stat-replay-desktop'),mobile=el('div','stat-replay-mobile');
     table(desktop,['Week','Matchup','Result','Analysis','Replay'],rows.map(g=>{const match=el('div','stat-match-name');match.append(el('strong','',g.teams.join(' vs ')));if(g.coaches?.some(Boolean))match.append(el('small','muted',g.coaches.map((c,i)=>c||g.teams[i]).join(' vs ')));return [g.week,match,winnerLabel(g),btn('Analyse',()=>summary(g)),replayLink(g)];}));
     for(const g of rows){
       const item=el('article','stat-phone-match'),top=el('div','stat-phone-match-top'),pair=el('div','stat-phone-match-pair'),actions=el('div','stat-phone-match-actions');
       top.append(el('small','muted',weekName(g.week)),el('strong','',winnerLabel(g)));
       for(const team of g.teams){const line=tint(el('div','stat-phone-match-team'),[team]);line.append(el('strong','',team));const coach=coachFor(g,team);if(coach)line.append(el('small','muted',coach));pair.append(line);}
       actions.append(btn('Analyse battle',()=>summary(g),'small-button stat-phone-analysis'),replayLink(g,'Replay'));item.append(top,pair,actions);mobile.append(item);
     }if(!rows.length)childrenEmpty(mobile,'No battles for this selection','');result.append(desktop,mobile);
   });
 }
 function teamPanel(team){
   dialog(team,body=>{
     const selected=games.filter(g=>g.teams.includes(team)),mons=aggregate(selected,true).filter(m=>m.teams.includes(team));
     metrics(body,[['Battles',selected.length],['Wins',selected.filter(g=>g.winner===team).length],['Kills',mons.reduce((n,m)=>n+m.kills,0)],['Damage',format(mons.reduce((n,m)=>n+m.damageDealt,0),1)+'%']]);
     const roster=rosters.find(r=>r.franchiseName===team);
     const list=[...mons].sort((a,b)=>b.damageDealt-a.damageDealt);
     body.append(el('h3','','Pokémon performance'));
     rankRows(body,list,'damageDealt',selected,m=>format(m.damageDealt,1)+'%');
     if(roster)reveal(body,'Current roster',b=>table(b,['Pokémon','Points'],roster.pokemon.map(m=>[monLabel({species:m.name,teams:[team]},()=>profile({species:m.name,formId:ident(m.name),teams:[team]},selected)),m.points??'N/A'])));
     reveal(body,'Battle history',b=>table(b,['Week','Matchup','Result','Analysis'],selected.map(g=>[g.week,g.teams.join(' vs '),winnerLabel(g),btn('Analyse',()=>summary(g))])),true);
   });
 }
 const boardOptions=[['golden','Golden Fist'],['damage','Damage Leaderboard'],['assists','Assist Leaderboard'],['luck','Luckiest'],['misc','Misc'],['hp-flow','Damage & Recovery'],['search','Pokémon Search'],['overview','League Overview'],['franchise','Franchise Stats']];
 function openBoard(key,metric){
   state.controls=state.controls||{};state.controls['leaderboard-hub']={...(state.controls['leaderboard-hub']||{}),board:key};
   if(metric)state.controls.damage={...(state.controls.damage||{}),damage:metric};
   const select=root.querySelector('[data-stat-board-picker]');if(select){select.value=key;select.dispatchEvent(new Event('change'));}
   root.querySelector('[data-section="leaderboards"]')?.click();
 }
 function hub(parent){
   const awards=[
     {title:'Golden Fist',description:'Kill differential',rows:rankedPerformance(games,'diff'),key:'golden',value:m=>(m.diff>0?'+':'')+m.diff},
     {title:'Most destructive',description:'Damage inflicted',rows:rankedPerformance(games,'damageDealt'),key:'damage',metric:'damageDealt',value:m=>format(m.damageDealt,1)+'%'},
     {title:'Life support',description:'Healing caused (self + others)',rows:rankedPerformance(games,'healingProvided'),key:'damage',metric:'healingProvided',value:m=>format(m.healingProvided,1)+'%'},
     {title:'Fortune’s favourite',description:'Comparable recorded luck only',rows:comparableSeasonLuck(games,'pokemon'),key:'luck',value:m=>format(m.score,2)}
   ];
   const header=el('div','stat-season-heading'),title=el('div');title.append(el('small','muted','SEASON PULSE'),el('h2','','The league in numbers'));header.append(title,el('span','small muted',games.length+' recorded battles · '+aggregate(games).length+' Pokémon'));parent.append(header);
   const deck=el('div','stat-award-deck'),feature=el('section','stat-award-feature'),rail=el('div','stat-award-rail'),content=el('div','stat-award-content');
   const profileFor=m=>profile({...m,formId:m.formId||ident(m.species)},games);
   const choose=i=>{const a=awards[i],m=a.rows[0];feature.replaceChildren();for(const [j,b] of [...rail.children].entries())b.setAttribute('aria-pressed',String(j===i));if(!m){feature.append(el('h3','',a.title),el('p','muted','No recorded results.'));return;}tint(feature,m.teams);const banner=el('div','stat-award-banner'),label=el('div');label.append(el('small','muted',a.description),el('h3','',a.title));banner.append(label,el('span','stat-award-rank','01'));feature.append(banner);const hero=el('div','stat-award-hero'),mon=el('div','stat-award-mon'),value=el('div','stat-award-number');mon.append(el('strong','',m.species),el('small','stat-rank-team',m.teams.join(', ')));value.append(el('strong','',a.value(m)),el('small','muted','Season leader'));hero.append(icon('taken',m.species),mon,value);feature.append(hero,btn('View Pokémon →',()=>profileFor(m),'small-button stat-analysis-action'));
     const runners=el('div','stat-award-runners');a.rows.slice(1,4).forEach((r,j)=>{const line=tint(btn('',()=>profileFor(r),'stat-award-runner'),r.teams);line.append(el('small','muted',String(j+2).padStart(2,'0')),icon('taken',r.species),el('span','',r.species+' · '+r.teams.join(', ')),el('strong','',a.value(r)));runners.append(line);});feature.append(runners,btn('Full leaderboard →',()=>openBoard(a.key,a.metric),'small-button stat-hub-link'));
   };
   awards.forEach((a,i)=>{const m=a.rows[0],b=tint(btn('',()=>choose(i),'stat-award-select'),m?.teams||[]),text=el('span','stat-award-select-copy');text.append(el('strong','',a.title),el('small','muted',m?.species||'No results'));b.append(text,el('strong','',m?a.value(m):'N/A'));rail.append(b);});
   content.append(feature);deck.append(content,rail);parent.append(deck);choose(0);
   const lower=el('div','stat-hub-lower'),records=el('section','stat-hub-records');records.append(el('h3','','Season curiosities'));
   for(const [name,label,unit] of [['Longest Battle (Turns)','Marathon','turns'],['Most Switches in a Battle','Switch frenzy','switches'],['Most Spammy Pokémon','On repeat','uses']]){const best=rankMisc(games,definitions.find(d=>d[1]===name))[0];if(!best)continue;const g=games.find(x=>x.id===best.id),row=el('div','stat-pulse-record'),copy=el('div');copy.append(el('small','muted',label),g?btn(best.label,()=>summary(g),'stat-text-action'):el('strong','',best.label));const value=el('div');value.append(el('strong','',String(best.value)),el('small','muted',unit));row.append(copy,value);records.append(row);}lower.append(records);
   const recent=el('section','stat-hub-records');recent.append(el('h3','','Recent battles'));for(const g of [...games].sort((a,b)=>b.week.localeCompare(a.week,undefined,{numeric:true})||b.uploadtime-a.uploadtime||b.id.localeCompare(a.id)).slice(0,4)){const row=el('div','stat-pulse-record'),copy=el('div');copy.append(el('small','muted',weekName(g.week)),btn(g.teams.join(' vs '),()=>summary(g),'stat-text-action'));row.append(copy,el('small','muted',winnerLabel(g)));recent.append(row);}recent.append(btn('All battles →',()=>root.querySelector('[data-section="replays"]')?.click(),'small-button stat-hub-link'));lower.append(recent);parent.append(lower);
 }
 function leaderboardHub(parent){
   const controls=fields(parent,[['board','Leaderboard',boardOptions]],'leaderboard-hub');controls.board.dataset.statBoardPicker='true';
   const content=el('div','stat-board-content');parent.append(content);
   watch(controls,()=>{content.replaceChildren();const k=controls.board.value;if(['golden','damage','assists','search'].includes(k))performance(content,k);else if(k==='luck')luckBoard(content);else if(k==='misc')miscBoard(content);else if(k==='hp-flow')flowBoard(content);else if(k==='overview')overview(content);else franchise(content);});
 }
 function fixture(match){
   const {home,away,week,result,inter,resultsKnown}=match;
   const battle=result?fixtureGame(games,week,home,away):null;
   dialog(home+' vs '+away,body=>{
     const top=el('div','fixture-detail-hero'),left=el('div','fixture-detail-side'),right=el('div','fixture-detail-side');
     for(const [name,node] of [[home,left],[away,right]]){
       const roster=rosters.find(t=>t.franchiseName===name);const mon=crestNames(roster)[0];
       tint(node,[name]);if(mon)node.append(icon('taken',mon));node.append(el('strong','',name));
       const coach=battle?coachFor(battle,name):null;if(coach)node.append(el('small','muted',coach));
     }
     const center=el('div','fixture-detail-score');center.append(el('small','muted',weekName(week)),el('strong','',result?result.homeScore+' : '+result.awayScore:'VS'),el('small','muted',result?'Final':resultsKnown?'Awaiting result':'Result not verified'));
     top.append(left,center,right);body.append(top);
     if(inter)body.append(el('p','small muted','Interconference matchup'));
     if(result?.winner)body.append(el('p','fixture-detail-winner',result.winner+' won'));
     // Never present a retroactive estimate as previously published odds.
     if(!result&&resultsKnown){
       const odds=fixtureOdds(data.ladder,week,home,away),panel=el('section','fixture-odds');
       panel.append(el('h3','','Match odds'));
       if(odds){
         const pair=el('div','fixture-odds-pair');
         for(const [team,percent,decimal] of [[home,odds.homePercent,odds.homeOdds],[away,odds.awayPercent,odds.awayOdds]]){
           const tile=tint(el('div','fixture-odds-side'),[team]);tile.append(el('small','muted',team),el('strong','fixture-odds-price',decimal.toFixed(2)),el('span','fixture-odds-probability',percent+'% estimated win chance'));pair.append(tile);
         }
         const track=el('div','fixture-odds-track');for(const [team,percent] of [[home,odds.homePercent],[away,odds.awayPercent]]){const fill=tint(el('span','fixture-odds-fill'),[team]);fill.style.width=percent+'%';track.append(fill);}
         panel.append(pair,track,el('p','small muted',(odds.early?'Early-season estimate · ':'')+odds.homeGames+' vs '+odds.awayGames+' prior games per franchise'+(odds.partial?' · Some results are unverified':'')+'.'));
         const about=el('details','fixture-odds-about');about.append(el('summary','small muted','How are these calculated?'),el('p','small muted','A simple Elo model starts every franchise equally and adjusts for verified wins, losses and opponent strength in earlier fixture weeks. Decimal odds are the inverse of the displayed estimated win chance, with no bookmaker margin. Not calibrated, not a roster matchup prediction, and no real betting.'));panel.append(about);
       }else panel.append(el('p','small muted','Insufficient verified fixture information for an estimate.'));
       body.append(panel);
     }
     if(battle){const actions=el('div','fixture-detail-actions');actions.append(btn('Full battle analysis',()=>summary(battle),'primary-action'),replayLink(battle));body.append(actions);}
     else if(result)body.append(el('p','small muted','The fixture result is verified, but matching detailed replay statistics are unavailable.'));
     const standings=(data.ladder?.groups||[]).flatMap(g=>g.standings||[]);
     const grid=el('div','fixture-detail-grid');
     for(const name of [home,away]){
       const roster=rosters.find(t=>t.franchiseName===name),standing=standings.find(t=>t.team===name),card=el('section','stat-insight-card');
       tint(card,[name]);card.append(el('h3','',name),el('small','muted','Current season standings'));
       if(standing)metrics(card,[['Record',standing.wins+'–'+standing.losses],['Differential',(standing.differential>0?'+':'')+format(standing.differential)],['Win rate',standing.winPercent==null?'N/A':format(standing.winPercent,1)+'%']]);
       else card.append(el('p','small muted','Standings unavailable.'));
       card.append(el('h4','','Current published roster'));
       const mons=el('div','fixture-detail-roster');
       for(const mon of roster?.pokemon||[]){const tile=btn('',()=>profile({species:mon.name,formId:ident(mon.name),teams:[name],points:mon.points}),'fixture-detail-mon');tile.append(icon('taken',mon.name),el('span','',mon.name));mons.append(tile);}
       if(mons.children.length)card.append(mons);else card.append(el('p','small muted','Roster unavailable.'));
       grid.append(card);
     }body.append(grid);
     if(!result)body.append(el('p','small muted','These are current rosters, not a prediction of which Pokémon will be brought.'));
     else body.append(el('p','small muted','Current rosters and standings may differ from the date of this match.'));
   });
 }
 if(analysisOnly)return {profile:(mon,team)=>profile({species:mon.name,formId:ident(mon.name),teams:[team],points:mon.points}),fixture,summary};
 root.append(heading('Stats',p?.season?.name||data.rosters?.season?.name||''));
 if(p?.excludedNonFixtureReplays||p?.excludedLegacyOnlyReplays)root.append(el('p','small muted',(p.excludedNonFixtureReplays||0)+' non-fixture or ambiguous replay(s) excluded; '+(p.excludedLegacyOnlyReplays||0)+' legacy-only replay(s) await reconciliation.'));
 if(unresolvedForms)root.append(el('p','small muted',unresolvedForms+' roster-form observations could not be verified for their fixture week and are excluded.'));
 if(sourceIncomplete){const info=el('details','stat-coverage');info.append(el('summary','','Partial statistics · '+games.length+' attributed games shown'),el('p','small muted',!detail?'Detailed replay data could not be loaded.':games.length+' attributed games shown; '+detail.excluded+' excluded due to unreadable or unresolved records.'+(detail.limited?' Detailed views are limited to '+detail.limit+' games.':'')+(p.partialSideRosters?' Some submitted rosters are missing.':'')));root.append(info);}
 const tabs=[['hub','Highlights'],['leaderboards','Leaderboards'],['replays','Battle history']];
 const previous=state.tab;let initial=previous;
 if(boardOptions.some(x=>x[0]===previous)){state.controls=state.controls||{};state.controls['leaderboard-hub']={board:previous};initial='leaderboards';}
 pageTabs(root,tabs,initial,(body,key)=>{if(key==='hub')hub(body);else if(key==='leaderboards')leaderboardHub(body);else replays(body);});
 root.addEventListener('click',e=>{if(!e.target.closest('.section-tab,.stat-hub-link'))return;const bar=root.querySelector('.section-tabs');if(bar&&bar.getBoundingClientRect().top<140)bar.scrollIntoView({block:'start',behavior:'instant'});});
}
window.LaminaStatsUI={render,aggregate,aggregateLuck,rankMisc,definitions,observedMoves,relatedFlow,rankedPerformance,healingBreakdown,luckGroups,comparableSeasonLuck,luckBattleSides,fixtureGame,crestNames,fixtureOdds,createAnalysis:(data,u)=>render(null,data,u,{analysisOnly:true})};
})();
