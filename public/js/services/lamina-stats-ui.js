/* Original Stats categories, rendered from the scoped D1 detail projection.
 * Each tab owns its controls and DOM; no network calls when changing scope. */
(()=>{
'use strict';
const numeric=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
const ident=x=>String(x||'').toLowerCase().replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/[.:_ ]/g,'-').replace(/-+/g,'-').replace(/^mega-(.+?)(?:-([xyz]))?$/,'$1-mega-$2').replace(/-$/,'').replace(/-mega([xyz])$/,'-mega-$1').replace(/^primal-(kyogre|groudon)$/,'$1-primal');
const base=x=>x.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');
const columns=['games','sentInGames','sentOut','kills','deaths','assists','damageDealt','damageTaken','directDamage','indirectDamage','damageHealed','healingProvided'];
function aggregate(games,byTeam=false){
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
     const key=mode==='game'?g.id:mode==='pokemon'?m.formId:m.team;
     if(!out.has(key))out.set(key,{label,species:mode==='pokemon'?m.species:null,teams:[],games:0,id:mode==='game'?g.id:null,winner:mode==='game'?g.winner:null});
     const row=out.get(key);if(m.team&&!row.teams.includes(m.team))row.teams.push(m.team);
     row.games++;
     for(const [k,v] of Object.entries(m))if(typeof v==='number')row[k]=numeric(row[k])+v;
   }
 }
 return [...out.values()].sort((a,b)=>numeric(b.score)-numeric(a.score)||a.label.localeCompare(b.label));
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
   if(!name)return;const id=isMon?ident(name):name;
   if(!out.has(id))out.set(id,{label:name,value:0,species:isMon?name:null,...extra});
   out.get(id).value+=numeric(value);
 };
 const source=games.filter(g=>g.misc);
 for(const g of source){
   const m=g.misc;
   if(kind==='counter')for(const [name,v] of m.counters[key]||[])add(key==='statusInflicted'?status[name]||name:name,v);
   if(kind==='mon')for(const p of m.pokemon)add(p.species,p[key]);
   if(kind==='event')for(const p of m.events[key]||[])add(p);
   if(kind==='single')add(m.singles[key]?.pokemon);
   if(kind==='game'&&m[key]>0)add(g.id,m[key],{label:g.teams.join(' vs ')+' · '+g.week,id:g.id});
   if(kind==='spam'&&m.singles[key]){const p=m.singles[key];add(g.id,p.count,{label:p.pokemon+' · '+p.move+' · '+g.week,species:p.pokemon,id:g.id});}
   if(kind==='ratio'){const p=m.singles[key];if(p?.pokemon&&p.won!==null){add(p.pokemon,p.won?1:0,{total:0});out.get(ident(p.pokemon)).total++;}}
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
function render(root,data,u){
 const {el,append,heading,btn,link,icon,childrenEmpty,pageTabs,uiState,card}=u;
 root.classList.add('stat-page');
 const p=data.performance,detail=p?.detail,games=detail?.games||[],rosters=data.rosters?.teams||[],state=uiState('stats');
 const diagnostics=()=>p?.diagnosticsAvailable===true&&u.canSiteAdmin?.()===true;
 const colours=new Map(rosters.filter(t=>/^#[0-9a-f]{6}$/i.test(t.colour||'')).map(t=>[t.franchiseName,t.colour]));
 const tint=(node,teams)=>{if(teams?.length===1&&colours.has(teams[0]))node.style.setProperty('--team-color',colours.get(teams[0]));return node;};
 const format=(v,d=0)=>v==null?'N/A':Number(v).toLocaleString('en-AU',{minimumFractionDigits:d,maximumFractionDigits:d});
 const winnerLabel=g=>g.winner?(g.winnerCoach||g.winner)+' won':'Result unknown';
 const coachFor=(g,team)=>g.coaches?.[g.teams.indexOf(team)]||null;
 const sourceIncomplete=!!(!detail||detail.limited||detail.excluded||p?.partialImport||p?.partialSideRosters||p?.truncated);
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
   drawer={d,stack,show};d.addEventListener('close',()=>{d.remove();if(drawer?.d===d)drawer=null;},{once:true});d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});show();d.showModal();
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
   parent.append(el('p','small muted','Moves revealed in '+observed.covered+' of '+observed.eligible+' entered battles. Unrevealed moves are unknown, not absent from a set.'));
   table(parent,['Move','Battles revealed','Uses'],observed.rows.map(x=>[x.name,x.games,x.uses]));
 }
 function flowView(parent,query,selection,direction,role){
   const result=relatedFlow(selection,query,direction,role);
   parent.append(el('p','small muted',result.covered+' matching replays have HP-flow data. Amounts use the affected Pokémon’s maximum HP.'+(result.unknown?' Some HP changes were unmeasurable.':'')));
   bars(parent,result.rows.slice(0,8),x=>x.effect,x=>x.amount,x=>format(x.amount,1)+'%');
   if(result.rows.length>8)reveal(parent,'All recorded sources',b=>table(b,['Effect','Category','HP (%)','Events'],result.rows.map(x=>[x.effect,x.category,format(x.amount,1),x.events])));
 }
 function miniAnalysis(parent,m,selection,key){
   metrics(parent,[['Games',m.games],['Kills',m.kills],['Assists',m.assists],['Damage/game',format(m.dpg,1)+'%']]);
   if(['damageDealt','dpg','directDamage','indirectDamage','healingProvided','damageHealed'].includes(key))flowView(parent,m,selection,key==='healingProvided'||key==='damageHealed'?'healing':'damage',key==='damageHealed'?'target':'source');
   else if(key==='assists'){const targets=new Map();for(const g of selection)for(const e of g.events||[])if(e.kind==='assist'&&e.formId===m.formId&&m.teams.includes(e.team)&&e.victim)targets.set(e.victim,(targets.get(e.victim)||0)+1);bars(parent,[...targets].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,6),x=>x.name,x=>x.count,x=>String(x.count));}
   parent.append(btn('Open Pokémon analysis →',()=>profile(m,selection),'small-button stat-analysis-action'));
 }
 function rankRows(parent,rows,key,selection,showValue){
   if(!rows.length){childrenEmpty(parent,'No statistics for this selection','');return;}
   const list=el('div','stat-ranked-list'),header=el('div','stat-ranked-columns');
   const metricLabel=({diff:'K − D',damageDealt:'Damage',dpg:'Damage / game',directDamage:'Direct',indirectDamage:'Indirect',damageHealed:'Received',healingProvided:'Provided',assists:'Assists'})[key]||'Value';
   for(const [label,cls] of [['#','stat-rank-index'],['Pokémon','stat-rank-copy'],['Games','stat-rank-games'],['K / D / A','stat-rank-kda'],[metricLabel,'stat-rank-value'],['','stat-rank-chevron']])header.append(el('span',cls,label));list.append(header);
   rows.forEach((m,i)=>{const panel=el('details','stat-ranked-row'),head=el('summary','stat-ranked-summary'),copy=el('span','stat-rank-copy'),expanded=el('div','stat-ranked-expanded');
     copy.append(el('strong','',m.species),el('small','muted',m.teams.join(', ')));
     const identity=el('span','stat-rank-identity');identity.append(icon('taken',m.species),copy);
     head.append(el('span','stat-rank-index',String(i+1)),identity,el('span','stat-rank-games',String(m.games)),el('span','stat-rank-kda',m.kills+' / '+m.deaths+' / '+m.assists),el('strong','stat-rank-value',String(showValue(m))),el('span','stat-rank-chevron','⌄'));panel.append(head,expanded);let loaded=false;
     panel.addEventListener('toggle',()=>{if(!panel.open)return;for(const other of list.querySelectorAll('details[open]'))if(other!==panel)other.open=false;if(!loaded){loaded=true;miniAnalysis(expanded,m,selection,key);}});list.append(panel);
   });parent.append(list);
 }
 function profile(m,selectedGames=games){
   dialog(m.species,body=>{
     const group=selectedGames.filter(g=>g.pokemon.some(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName))));
     const row=aggregate(group.map(g=>({...g,pokemon:g.pokemon.filter(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName)))})))[0];
     const hero=el('div','stat-profile-head');hero.append(icon('taken',m.species),el('div','',m.teams?.join(', ')||'Pokémon profile'));body.append(hero);
     if(row){const cards=el('div','stat-profile-metrics');for(const [k,v] of [['Brought',row.games],['Sent in',row.sentInGames],['Entries',row.sentOut],['Kills',row.kills],['Assists',row.assists],['Fallen',row.deaths],['Damage dealt',format(row.damageDealt,1)],['Damage taken',format(row.damageTaken,1)]]){const x=el('div','');x.append(el('small','muted',k),el('strong','',v));cards.append(x);}body.append(cards);}
     if(row){metrics(body,[['Damage / game',format(row.dpg,1)+'%'],['Healing received',row.healingKnown?format(row.damageHealed,1)+'%':'N/A'],['Healing provided',row.healingProvidedKnown?format(row.healingProvided,1)+'%':'N/A']]);}
     const trend=group.map(g=>({label:'Week '+g.week+' · '+g.teams.join(' vs '),damage:aggregate([{...g,pokemon:g.pokemon.filter(x=>matchMon(x,m))}])[0]?.damageDealt||0}));
     reveal(body,'Damage across battles',b=>bars(b,trend,x=>x.label,x=>x.damage,x=>format(x.damage,1)+'%'),true);
     reveal(body,'Observed moves',b=>moveView(b,m,group),true);
     reveal(body,'Damage sources',b=>flowView(b,m,group,'damage','source'));
     reveal(body,'Healing provided',b=>flowView(b,m,group,'healing','source'));
     reveal(body,'Healing received',b=>flowView(b,m,group,'healing','target'));
     reveal(body,'Items and abilities',b=>{const records=group.flatMap(g=>g.pokemon.filter(x=>matchMon(x,m)));const items=[...new Set(records.flatMap(x=>x.observedItems||[]))],abilities=[...new Set(records.flatMap(x=>x.observedAbilities||[]))];b.append(el('p','','Observed items: '+(items.join(', ')||'None recorded')),el('p','','Observed ability IDs: '+(abilities.join(', ')||'None recorded')),el('p','small muted','Includes observed changes during battle, not necessarily a Pokémon’s original ability.'))});
     const history=el('section','stat-profile-section');
     history.append(el('h3','','Match history'),el('p','small muted','Totals for the selected Pokémon in each replay. Damage is the battle total, not the finishing hit.'));
     table(history,['Week','Matchup','Games','Kills','Assists','Fallen','Damage','Analysis','Replay'],group.map(g=>{const r=aggregate([{...g,pokemon:g.pokemon.filter(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName)))}])[0];return [g.week,g.teams.join(' vs '),r.games,r.kills,r.assists,r.deaths,format(r.damageDealt,1),btn('Analyse',()=>summary(g)),replayLink(g,'Replay')];}));reveal(body,'Match history',b=>b.append(history),true);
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
     reveal(body,'Detailed battle events',b=>b.append(audit));
   });
 }
 function summary(g){
   dialog(g.teams.join(' vs '),body=>{
     const matchHeader=el('div','stat-match-meta'),info=el('div');info.append(el('strong','',winnerLabel(g)),el('small','muted',g.week+' · '+(g.misc?.turns==null?'Turns unknown':g.misc.turns+' turns')));matchHeader.append(info,replayLink(g));body.append(matchHeader);
     const teams=el('div','stat-battle-teams');
     for(const team of g.teams){
       const mons=g.pokemon.filter(m=>m.franchiseName===team),tot=k=>mons.reduce((n,m)=>n+numeric(m[k]),0),node=el('section','stat-battle-team');tint(node,[team]);
       const coach=coachFor(g,team);node.append(el('h3','',team),el('small','muted',[coach,g.winner===team?'Winner':g.winner?'Defeated':'Result unknown'].filter(Boolean).join(' · ')));
       metrics(node,[['Kills',tot('kills')],['Fallen',tot('deaths')],['Damage',format(tot('damageDealt'),1)+'%'],['Healing received',mons.length&&mons.every(m=>m.healingKnown)?format(tot('damageHealed'),1)+'%':'N/A']]);
       for(const m of mons){const row=el('div','stat-battle-mon');row.append(monLabel(m,()=>profile({...m,teams:[team]},[g])),el('small','muted',m.kills+'/'+m.deaths+'/'+m.assists+' K/D/A'),el('strong','',format(m.damageDealt,1)+'%'));node.append(row);}teams.append(node);
     }body.append(teams);
     const best=key=>g.pokemon.filter(m=>key!=='healingProvided'||m.healingProvidedKnown).sort((a,b)=>numeric(b[key])-numeric(a[key]))[0];
     const stand=el('div','stat-standouts');
     for(const [label,key] of [['Most KOs','kills'],['Most damage','damageDealt'],['Most healing provided','healingProvided']]){const m=best(key);if(!m||!numeric(m[key]))continue;const item=el('div','stat-standout');item.append(el('small','muted',label),monLabel(m,()=>profile({...m,teams:[m.franchiseName]},[g])),el('strong','',format(m[key],key==='kills'?0:1)+(key==='kills'?'':'%')));stand.append(item);}
     if(stand.childNodes.length){body.append(el('h3','','Standout performances'),stand);}
     reveal(body,'KO and assist timeline',b=>{const rows=(g.events||[]).filter(e=>e.kind!=='death'||!e.killer).sort((a,b)=>(a.turn??Infinity)-(b.turn??Infinity));table(b,['Turn','Pokémon','Event','Target','Cause','HP / contribution'],rows.map(e=>[e.turn,e.species,e.kind==='kill'?'KO':e.kind==='assist'?'Assist':'Fainted',e.kind==='death'?e.species:e.victim,e.cause,format(e.damage,1)]));if(g.eventsLimited)b.append(el('p','small muted','Event list is limited.'));},true);
     reveal(body,'Damage and recovery breakdown',b=>{if(!g.hpFlow){b.append(el('p','muted','HP-flow data unavailable for this replay.'));return;}table(b,['Direction','Effect','Responsible Pokémon','Affected Pokémon','HP (%)','Events'],g.hpFlow.rows.map(x=>[x.direction,x.effect,(x.source||'Unknown')+(x.sourceTeam?' · '+x.sourceTeam:''),x.target+' · '+x.targetTeam,format(x.amount,1),x.events]));});
     reveal(body,'Luck analysis',b=>{b.append(el('p','small muted','Current parser luck scores; opportunity-adjusted scoring is not implemented yet.'));table(b,['Franchise','Luck score','Crits','Dodges','Low-accuracy hits','Full paralysis'],(g.luckTeams||[]).map(x=>[x.team,format(x.score,2),x.crits,x.dodges,x.lowAccuracyHits,x.fullParalysis]));table(b,['Pokémon','Franchise','Luck score'],(g.luckPokemon||[]).map(x=>[monLabel(x,()=>profile({...x,teams:[x.team]},[g])),x.team,format(x.score,2)]));});
     reveal(body,'Observed moves, items and abilities',b=>{for(const m of g.pokemon.filter(x=>x.sentInGames>0)){b.append(el('h4','',m.species+' · '+m.franchiseName));moveView(b,{...m,teams:[m.franchiseName]},[g]);if(m.observedItems?.length)b.append(el('p','small muted','Items: '+m.observedItems.join(', ')));if(m.observedAbilities?.length)b.append(el('p','small muted','Ability IDs: '+m.observedAbilities.join(', ')));}});
     reveal(body,'Battle records',b=>{if(!g.misc){b.append(el('p','muted','No detailed record data.'));return;}metrics(b,[['Turns',g.misc.turns],['Switches',g.misc.switches]]);for(const [name,counters] of Object.entries(g.misc.counters||{}))if(counters.length)reveal(b,name.replace(/([A-Z])/g,' $1'),x=>table(x,['Record','Count'],counters.map(([label,n])=>[label,n])));});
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
   const labels={search:['Pokémon Search','Search league Pokémon and open their individual profiles.'],damage:['Damage Leaderboard','Total, direct and indirect damage, healing received, and attributed healing provided. Healing uses each recipient’s maximum HP and includes both teams; unknown sources are excluded from provided totals.'],assists:['Assist Leaderboard','Ranked by credited assists.'],golden:['Golden Fist','Kills minus deaths, with total kills as the tiebreaker.']};
   const result=section(parent,...labels[mode]);
   const controls=fields(parent,[...(mode==='search'?[['query','Search Pokémon or franchise'],['type','Type',[['all','All types'],...['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'].map(t=>[t,t])]]]:[]),...(mode==='damage'?[['damage','Damage type',[['damageDealt','Total damage'],['dpg','Damage per game'],['directDamage','Direct damage'],['indirectDamage','Indirect damage'],['damageHealed','Healing received'],['healingProvided','Healing provided']]]]:[])],mode);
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
     if(type!=='all'&&!dex){childrenEmpty(result,'Loading type reference data','');return;}
     const luckRanks=new Map(aggregateLuck(selection,'pokemon').map((m,i)=>[ident(m.species),i+1]));
     const name=m=>monLabel(m,()=>profile(m,selection));
     const baseHeaders=['Pokémon','Franchise'];
     let headers,values;
     const dmg=(m,key)=>key==='dpg'?format(m.dpg,1):key==='healingProvided'?m.healingProvidedKnown?format(m[key],1):'N/A':key==='damageHealed'?m.healingKnown?format(m[key],1):'N/A':key!=='damageDealt'&&!m.damageSplitKnown?'N/A':format(m[key],1);
     if(mode==='damage'){headers=['#',...baseHeaders,'Selected damage','Total','Direct','Indirect','Healing received (% HP)','Healing provided (% HP)','Kills','Kills/game','Assists','Fallen','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),dmg(m,sortKey),dmg(m,'damageDealt'),dmg(m,'directDamage'),dmg(m,'indirectDamage'),dmg(m,'damageHealed'),dmg(m,'healingProvided'),m.kills,format(m.kpg,2),m.assists,m.deaths,m.games];}
     else if(mode==='assists'){headers=['#',...baseHeaders,'Assists','Kills','Damage dealt','Damage taken','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),m.assists,m.kills,format(m.damageDealt,1),format(m.damageTaken,1),m.games];}
     else if(mode==='golden'){headers=['#',...baseHeaders,'K − D','Kills','Assists','Fallen','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),(m.diff>0?'+':'')+m.diff,m.kills,m.assists,m.deaths,m.games];}
     else{headers=[...baseHeaders,'Luck rank','Damage dealt','Damage taken','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries','Avg dmg/game'];values=m=>[name(m),m.teams.join(', '),luckRanks.get(m.formId)??'N/A',format(m.damageDealt,1),format(m.damageTaken,1),m.kills,format(m.kpg,2),m.assists,m.deaths,m.games,m.sentInGames,m.sentOut,format(m.dpg,1)];}
     if(mode==='search')table(result,headers,filtered.map(values));else{const valid=filtered.filter(m=>sortKey==='healingProvided'?m.healingProvidedKnown:sortKey==='damageHealed'?m.healingKnown:['directDamage','indirectDamage'].includes(sortKey)?m.damageSplitKnown:true);rankRows(result,valid,sortKey,selection,m=>sortKey==='diff'?((m.diff>0?'+':'')+m.diff):mode==='damage'?dmg(m,sortKey)+'%':m.assists);if(valid.length<filtered.length)result.append(el('p','small muted',(filtered.length-valid.length)+' Pokémon lack complete coverage for this metric. See full table.'));reveal(result,'Full sortable statistics',b=>table(b,headers,filtered.map(values)));}
     if(type!=='all'&&dex&&!dex.dex)result.append(el('p','muted small','Type reference data is unavailable.'));else if(type!=='all'&&rows.some(m=>window.SBL.laminaFaFilters.matches({name:m.species},{type,move:'',ability:'',stat:''},dex)===null))result.append(el('p','muted small','Some Pokémon lack type reference data and are excluded.'));
   });
 }
 function luckBoard(parent){
   const result=section(parent,'Luckiest','Original probability-weighted parser luck scores. Deterministic events do not earn luck.');
   const controls=fields(parent,[['mode','View',[['team','Franchise'],['pokemon','Pokémon'],['game','Battle']]]],'luck');parent.append(result);
   watch(controls,()=>{const rows=aggregateLuck(games,controls.mode.value);result.replaceChildren();
     table(result,['#','Name','Luck','Crits','Dodges','Low-acc hits','Status / secondary','Flinches','Confusion','Protect','Full paras','Sleep','Freeze'],rows.map((m,i)=>[i+1,m.species?monLabel(m,()=>profile({species:m.species,formId:ident(m.species),teams:m.teams},games)):m.id?btn(m.label,()=>{const g=games.find(x=>x.id===m.id);if(g)summary(g);}):btn(m.label,()=>teamPanel(m.label)),format(m.score,2),numeric(m.crits),numeric(m.dodges),numeric(m.lowAccuracyHits),format(numeric(m.statusDodgeLuck)+numeric(m.secondaryLuck)+numeric(m.secondaryDodgeLuck),2),numeric(m.flinches),numeric(m.confusionSelfHits),numeric(m.protectSuccesses),numeric(m.fullParalysis),format(m.sleepDurationLuck,2),format(m.freezeDurationLuck,2)]));
   });
 }
 function miscBoard(parent){
   const result=section(parent,'Misc','Battle records and unusual events from the original parser.');
   const controls=fields(parent,[['stat','Statistic',definitions.map((d,i)=>[String(i),d[0]+' · '+d[1]])],['sort','Order',[['desc','Highest first'],['asc','Lowest first']]]],'misc');parent.append(result);
   watch(controls,()=>{const d=definitions[Number(controls.stat.value)]||definitions[0],rows=rankMisc(games,d);if(controls.sort.value==='asc')rows.reverse();result.replaceChildren();result.append(el('h3','',d[1]),el('p','muted small',d[4]));
     table(result,['#','Record','Value'],rows.map((m,i)=>[i+1,m.id?btn(m.label,()=>{const g=games.find(x=>x.id===m.id);if(g)summary(g);}):m.species?monLabel({species:m.species,teams:m.team?[m.team]:[]},()=>profile({species:m.species,formId:ident(m.species),teams:m.team?[m.team]:[]},games)):m.label,m.display??format(m.value,Number.isInteger(m.value)?0:1)]));
   });
 }
 function flowBoard(parent){
   const result=section(parent,'Damage & Recovery','Actual HP lost or restored, measured as a percentage of each affected Pokémon’s maximum HP. Separate from KO and assist scoring.');
   const categories=[...new Set(games.flatMap(g=>(g.hpFlow?.rows||[]).map(r=>r.category)))].sort();
   const controls=fields(parent,[['direction','View',[['damage','Damage sources'],['healing','Recovery sources']]],['category','Category',[['all','All categories'],...categories.map(c=>[c,c])]],['group','Rank by',[['effect','Effect'],['source','Responsible Pokémon'],['target','Affected Pokémon'],['pair','Effect and Pokémon']]]],'hp-flow');
   parent.append(result);
   watch(controls,()=>{
     const selection=games,covered=selection.filter(g=>g.hpFlow),direction=controls.direction.value,category=controls.category.value,group=controls.group.value;
     const rows=covered.flatMap(g=>g.hpFlow.rows).filter(x=>x.direction===direction&&(category==='all'||x.category===category));
     result.replaceChildren();result.append(el('p','muted small',covered.length+' of '+selection.length+' replays have HP-flow data. Older records are excluded, not counted as zero.'));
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
     table(result,['Category','Effect','Responsible Pokémon','Affected Pokémon','HP (%)','Events'],[...breakdown.values()].sort((a,b)=>b.amount-a.amount).map(x=>[x.category,x.effect,label(x.source,x.sourceTeam),label(x.target,x.targetTeam),format(x.amount,1),x.events]));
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
       // Exact roster forms first. Only associate an evolved form if the
       // roster has a single unambiguous base/form slot.
       const exact=actual.find(r=>r.formId===id);
       const alternatives=actual.filter(r=>base(r.formId)===base(id));
       const candidate=exact||((selected.pokemon.filter(x=>base(ident(x.name))===base(id)).length===1&&alternatives.length===1)?alternatives[0]:null);
       const row=candidate&&!claimed.has(candidate.formId)?candidate:null;if(row)claimed.add(row.formId);
       return {species:mon.name,formId:row?.formId||id,teams:[selected.franchiseName],points:mon.points,stats:row};
     });
     const value=(m,k,d=0)=>m.stats?format(m.stats[k],d):sourceIncomplete?'N/A':format(0,d);
     result.append(el('h3','',selected.franchiseName));
     table(result,['#','Pokémon','Points','Damage dealt','Damage taken','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries'],rows.map((m,i)=>[i+1,monLabel(m,()=>profile(m,selection)),m.points??'N/A',value(m,'damageDealt',1),value(m,'damageTaken',1),value(m,'kills'),value(m,'kpg',2),value(m,'assists'),value(m,'deaths'),value(m,'games'),value(m,'sentInGames'),value(m,'sentOut')]));
     const historical=actual.filter(m=>!claimed.has(m.formId));if(historical.length){result.append(el('h3','','Other recorded Pokémon'));table(result,['Pokémon','Kills','Assists','Fallen','Apps'],historical.map(m=>[monLabel(m,()=>profile(m,selection)),m.kills,m.assists,m.deaths,m.games]));}
     const exportButton=btn('Export CSV',()=>{
       const esc=x=>'"'+String(x??'').replaceAll('"','""')+'"';
       const csv=[['Pokémon','Points','Damage dealt','Damage taken','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries'],...rows.map(m=>[m.species,m.points,value(m,'damageDealt',1),value(m,'damageTaken',1),value(m,'kills'),value(m,'kpg',2),value(m,'assists'),value(m,'deaths'),value(m,'games'),value(m,'sentInGames'),value(m,'sentOut')])].map(r=>r.map(x=>esc(/^[=+@\-\t\r]/.test(String(x??''))?"'"+x:x)).join(',')).join('\n');
       const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='franchise-stats.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
     });result.append(exportButton);
   });
 }
 function replays(parent){
   const result=section(parent,'Replay Browser','Search processed battles and open their summaries.');
   const teams=[...new Set(games.flatMap(g=>g.teams))].sort();
   const controls=fields(parent,[['query','Search Pokémon, franchise or replay ID'],['week','Week',weekOptions],['team','Franchise',[['all','All franchises'],...teams.map(t=>[t,t])]],['result','Result',[['all','All results'],['known','Completed'],['unknown','Unknown']]]],'replays');parent.append(result);
   watch(controls,()=>{const q=controls.query.value.toLowerCase(),rows=scoped(controls.week.value).filter(g=>(controls.team.value==='all'||g.teams.includes(controls.team.value))&&(controls.result.value==='all'||(controls.result.value==='known')===!!g.winner)&&[g.id,g.format,...g.teams,...(g.coaches||[]),...g.pokemon.map(m=>m.species)].join(' ').toLowerCase().includes(q)).reverse();result.replaceChildren();
     table(result,['Week','Matchup','Result','Analysis','Replay'],rows.map(g=>{const match=el('div','stat-match-name');match.append(el('strong','',g.teams.join(' vs ')));if(g.coaches?.some(Boolean))match.append(el('small','muted',g.coaches.map((c,i)=>c||g.teams[i]).join(' vs ')));return [g.week,match,winnerLabel(g),btn('Analyse',()=>summary(g)),replayLink(g)];}));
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
   const cards=el('div','stat-hub-grid');
   const topCard=(title,description,rows,action,value,open)=>{
     const node=el('section','stat-hub-card'),head=el('div','stat-hub-card-head');head.append(el('h3','',title),el('small','muted',description));node.append(head);
     if(!rows.length)node.append(el('p','muted small','No recorded results.'));
     rows.slice(0,3).forEach((m,i)=>{const line=el('div',i===0?'stat-hub-first':'stat-hub-runner');line.append(el('span','small muted',String(i+1)),monLabel(m,()=>open(m)),el('strong','',value(m)));node.append(line);});
     node.append(btn('Full leaderboard →',action,'small-button stat-hub-link'));cards.append(node);
   };
   topCard('Golden Fist','Kill differential',rankedPerformance(games,'diff'),()=>openBoard('golden'),m=>(m.diff>0?'+':'')+m.diff,m=>profile(m,games));
   topCard('Most destructive','Damage dealt',rankedPerformance(games,'damageDealt'),()=>openBoard('damage','damageDealt'),m=>format(m.damageDealt,1)+'%',m=>profile(m,games));
   topCard('Life support','Attributed healing provided',rankedPerformance(games,'healingProvided'),()=>openBoard('damage','healingProvided'),m=>format(m.healingProvided,1)+'%',m=>profile(m,games));
   const lucky=aggregateLuck(games,'pokemon').map(m=>({...m,formId:ident(m.species)}));
   topCard('Fortune’s favourite','Current luck score',lucky,()=>openBoard('luck'),m=>format(m.score,2),m=>profile(m,games));
   parent.append(cards);
   const records=el('section','stat-hub-records');records.append(el('h3','','Season curiosities'));
   for(const title of ['Longest Battle (Turns)','Most Switches in a Battle','Most Spammy Pokémon']){
     const best=rankMisc(games,definitions.find(d=>d[1]===title))[0];if(!best)continue;const row=el('div','stat-hub-record');const g=games.find(x=>x.id===best.id);row.append(el('span','',title),g?btn(best.label,()=>summary(g),'stat-text-action'):el('span','',best.label),el('strong','',String(best.value)));records.append(row);
   }
   const lower=el('div','stat-hub-lower');lower.append(records);
   const recent=el('section','stat-hub-records');recent.append(el('h3','','Recent battles'));
   for(const g of [...games].sort((a,b)=>b.week.localeCompare(a.week,undefined,{numeric:true})||b.uploadtime-a.uploadtime||b.id.localeCompare(a.id)).slice(0,5)){const row=el('div','stat-hub-record');row.append(el('span','small muted',g.week),btn(g.teams.join(' vs '),()=>summary(g),'stat-text-action'),el('span','small muted',winnerLabel(g)));recent.append(row);}recent.append(btn('All battles →',()=>root.querySelector('[data-section="replays"]')?.click(),'small-button stat-hub-link'));lower.append(recent);parent.append(lower);
 }
 function leaderboardHub(parent){
   const controls=fields(parent,[['board','Leaderboard',boardOptions]],'leaderboard-hub');controls.board.dataset.statBoardPicker='true';
   const content=el('div','stat-board-content');parent.append(content);
   watch(controls,()=>{content.replaceChildren();const k=controls.board.value;if(['golden','damage','assists','search'].includes(k))performance(content,k);else if(k==='luck')luckBoard(content);else if(k==='misc')miscBoard(content);else if(k==='hp-flow')flowBoard(content);else if(k==='overview')overview(content);else franchise(content);});
 }
 root.append(heading('Stats',p?.season?.name||data.rosters?.season?.name||''));
 if(p?.excludedNonFixtureReplays||p?.excludedLegacyOnlyReplays)root.append(el('p','small muted',(p.excludedNonFixtureReplays||0)+' non-fixture or ambiguous replay(s) excluded; '+(p.excludedLegacyOnlyReplays||0)+' legacy-only replay(s) await reconciliation.'));
 if(sourceIncomplete){const info=el('details','stat-coverage');info.append(el('summary','','Partial statistics · '+games.length+' attributed games shown'),el('p','small muted',!detail?'Detailed replay data could not be loaded.':games.length+' attributed games shown; '+detail.excluded+' excluded due to unreadable or unresolved records.'+(detail.limited?' Detailed views are limited to '+detail.limit+' games.':'')+(p.partialSideRosters?' Some submitted rosters are missing.':'')));root.append(info);}
 const tabs=[['hub','Highlights'],['leaderboards','Leaderboards'],['replays','Battle history']];
 const previous=state.tab;let initial=previous;
 if(boardOptions.some(x=>x[0]===previous)){state.controls=state.controls||{};state.controls['leaderboard-hub']={board:previous};initial='leaderboards';}
 pageTabs(root,tabs,initial,(body,key)=>{if(key==='hub')hub(body);else if(key==='leaderboards')leaderboardHub(body);else replays(body);});
 root.addEventListener('click',e=>{if(!e.target.closest('.section-tab,.stat-hub-link'))return;const bar=root.querySelector('.section-tabs');if(bar&&bar.getBoundingClientRect().top<140)bar.scrollIntoView({block:'start',behavior:'instant'});});
}
window.LaminaStatsUI={render,aggregate,aggregateLuck,rankMisc,definitions,observedMoves,relatedFlow,rankedPerformance};
})();
