/* Original Stats categories, rendered from the scoped D1 detail projection.
 * Each tab owns its controls and DOM; no network calls when changing scope. */
(()=>{
'use strict';
const numeric=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
const ident=x=>{let id=String(x??'').trim().toLowerCase().replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/[.:_]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');const regional=id.match(/^(alolan|galarian|hisuian)-(.+)$/);if(regional){const suffix={alolan:'alola',galarian:'galar',hisuian:'hisui'}[regional[1]];if(!regional[2].endsWith('-'+suffix))id=regional[2]+'-'+suffix;}if(/^(?:squawkabilly-?b|squawkabilly-?blue(?:-?plumage)?)$/.test(id))return 'squawkabilly-blue';if(/^squawkabilly-?(?:green)(?:-?plumage)?$/.test(id))return 'squawkabilly';const plumage=id.match(/^squawkabilly-?(yellow|white)(?:-?plumage)?$/);if(plumage)return 'squawkabilly-'+plumage[1];if(/^maushold-(?:four|three)$/.test(id))return 'maushold';if(/^dudunsparce-(?:two|three)-segment$/.test(id))return 'dudunsparce';return id.replace(/^mega-(.+?)(?:-([xyz]))?$/,'$1-mega-$2').replace(/-$/,'').replace(/-mega([xyz])$/,'-mega-$1').replace(/^primal-(kyogre|groudon)$/,'$1-primal');};
const base=x=>x.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');
const columns=['games','sentInGames','sentOut','kills','deaths','assists','damageDealt','damageTaken','directDamage','indirectDamage','damageHealed','healingProvided'];
// Season overview: compare recorded health changes without mixing source and recipient credit.
function healthOverview(games){
 const covered=games.filter(g=>g.hpFlow),partial=covered.length!==games.length||covered.some(g=>g.hpFlow.unknownEvents>0||g.hpFlow.limited||g.unresolvedRosterForms);
 const all=covered.flatMap(g=>g.hpFlow.rows||[]),redistributed=all.filter(x=>x.category==='HP redistribution').reduce((n,x)=>n+numeric(x.amount),0);
 function summarize(direction,role){
   const rows=all.filter(x=>x.direction===direction&&x.category!=='HP redistribution'),categories=new Map(),ranks=new Map();
   let total=0,unassigned=0;
   for(const x of rows){
     const amount=numeric(x.amount);total+=amount;
     const c=categories.get(x.category)||{label:x.category,amount:0};c.amount+=amount;categories.set(x.category,c);
     const formId=x[role+'FormId'],team=x[role+'Team'],species=x[role];
     if(!formId||!team||!species){unassigned+=amount;continue;}
     const key=JSON.stringify([formId,team]),r=ranks.get(key)||{formId,species,teams:[team],amount:0};r.amount+=amount;ranks.set(key,r);
   }
   return {total,unassigned,categories:[...categories.values()].sort((a,b)=>b.amount-a.amount||a.label.localeCompare(b.label)),ranked:[...ranks.values()].filter(x=>x.amount>0).sort((a,b)=>b.amount-a.amount||a.species.localeCompare(b.species)||a.teams[0].localeCompare(b.teams[0]))};
 }
 return {covered:covered.length,selected:games.length,partial,redistributed,damage:summarize('damage','source'),recovery:summarize('healing','target')};
}
function aggregate(games,byTeam=true){
 const out=new Map();
 for(const g of games)for(const m of g.pokemon||[]){
   const id=m.formId||ident(m.species),key=JSON.stringify([byTeam?m.franchiseName:null,id]);
   if(!out.has(key))out.set(key,{formId:id,species:m.species,teams:[],games:0,sentInGames:0,sentOut:0,kills:0,deaths:0,assists:0,damageDealt:0,damageTaken:0,directDamage:0,indirectDamage:0,damageHealed:0,healingProvided:0,healingKnown:true,healingProvidedKnown:true,damageSplitKnown:true,healingRecordedGames:0,healingProvidedRecordedGames:0});
   const row=out.get(key);
   if(!row.teams.includes(m.franchiseName))row.teams.push(m.franchiseName);
   for(const c of columns)row[c]+=numeric(m[c]);
   if(m.damageSplitKnown===false)row.damageSplitKnown=false;
   if(m.healingKnown!==true)row.healingKnown=false;
   if(m.healingProvidedKnown!==true)row.healingProvidedKnown=false;
   if(typeof m.damageHealed==='number'&&Number.isFinite(m.damageHealed))row.healingRecordedGames++;
   if(typeof m.healingProvided==='number'&&Number.isFinite(m.healingProvided))row.healingProvidedRecordedGames++;
 }
 return [...out.values()].map(r=>({...r,diff:r.kills-r.deaths,kpg:r.games?r.kills/r.games:0,dpg:r.games?r.damageDealt/r.games:0}));
}
// Pure selectors used by the landing cards, ranking rows and analysis panels.
function matchMon(m,query){return m.formId===query.formId&&(!query.teams?.length||query.teams.includes(m.franchiseName));}
function profileHistory(games,query){
 if(query.teams?.length!==1)return [];
 return games.flatMap(game=>{const rows=(game.pokemon||[]).filter(m=>matchMon(m,query));return rows.length===1?[{game,record:rows[0]}]:[];})
 .sort((a,b)=>String(b.game.week).localeCompare(String(a.game.week),undefined,{numeric:true})||(b.game.uploadtime||0)-(a.game.uploadtime||0)||String(b.game.id).localeCompare(String(a.game.id)));
}
function profileScouting(games,query){
 if(query.teams?.length!==1)return null;
 const team=query.teams[0],included=games.filter(g=>g.teams?.includes(team));
 const ids=[...new Set(included.flatMap(g=>Array.isArray(g.scoutingLineups)?g.scoutingLineups.filter(l=>l.franchiseName===team).map(l=>l.franchiseId):[]).filter(Boolean))];
 if(ids.length!==1)return null;
 return {franchiseId:ids[0],performance:{status:included.some(g=>!Array.isArray(g.scoutingLineups)||g.unresolvedRosterForms)?'partial':'projected',scoutingGames:included.filter(g=>Array.isArray(g.scoutingLineups)).map(g=>({id:g.id,week:g.week,lineups:g.scoutingLineups}))}};
}
// Counts refer to the included franchise's replay sample, not roster tenure.
function rosterUtilisation(games,roster){
 const id=roster?.franchise?.franchiseId||roster?.franchiseId,team=roster?.franchiseName;
 const seen=new Set(),lineups=[],records=new Map();
 if(id&&team)for(const game of games){
   if(!game.id||seen.has(game.id))continue;
   const matches=(game.scoutingLineups||[]).filter(l=>l.franchiseId===id&&l.franchiseName===team);
   if(matches.length!==1)continue;
   seen.add(game.id);lineups.push(matches[0]);
   const grouped=new Map();
   for(const r of matches[0].records||[]){const list=grouped.get(r.formId)||[];list.push(r);grouped.set(r.formId,list);}
   for(const [form,list] of grouped){if(list.length!==1)continue;const r=list[0],v=records.get(form)||{brought:0,entered:0,noEntry:0};if(r.brought===true)v.brought++;if(r.entered===true)v.entered++;else if(r.brought===true&&matches[0].previewComplete===true)v.noEntry++;records.set(form,v);}
 }
 const current=(roster?.pokemon||[]).map(m=>({species:m.name,formId:ident(m.name),points:m.points}));
 const counts=new Map();for(const m of current)counts.set(m.formId,(counts.get(m.formId)||0)+1);
 const rows=current.map(m=>({...m,ambiguous:counts.get(m.formId)!==1,record:counts.get(m.formId)===1?records.get(m.formId)||null:null}));
 return {included:lineups.length,complete:lineups.filter(l=>l.previewComplete===true).length,teamBattles:games.filter(g=>g.teams?.includes(team)).length,rows};
}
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
// Older cached projections lacked explicit endpoint form IDs; newer
// projections distinguish observed labels from verified season identities.
function flowForm(row,role){const field=role+'FormId';return Object.prototype.hasOwnProperty.call(row,field)?row[field]:ident(row[role]);}
function flowName(row,role){const name=row[role];return name?(name+(Object.prototype.hasOwnProperty.call(row,role+'FormId')&&!row[role+'FormId']?' (roster unverified)':'')):'Unknown '+role;}
function relatedFlow(games,query,direction='damage',role='source'){
 const out=new Map();let covered=0,unknown=false;
 for(const g of games){
   const relevant=(g.pokemon||[]).some(m=>matchMon(m,query));if(!relevant)continue;
   if(!g.hpFlow)continue;covered++;if(g.hpFlow.unknownEvents||g.hpFlow.limited||(direction==='healing'?(g.pokemon||[]).some(m=>matchMon(m,query)&&(role==='source'?m.healingProvidedKnown!==true:m.healingKnown!==true)):g.unresolvedRosterForms))unknown=true;
   for(const x of g.hpFlow.rows||[]){
     if(x.direction!==direction||x.category==='HP redistribution'||flowForm(x,role)!==query.formId||query.teams?.length&&!query.teams.includes(x[role+'Team']))continue;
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
 const matches=(x,role)=>flowForm(x,role)===query.formId&&(!query.teams?.length||query.teams.includes(x[role+'Team']));
 const relation=x=>!x.source||!x.target||!x.sourceTeam||!x.targetTeam?'unknown':x.sourceTeam!==x.targetTeam?'opponents':ident(x.source)===ident(x.target)?'self':'teammates';
 for(const g of games){
   const mons=(g.pokemon||[]).filter(m=>matchMon(m,query));if(!mons.length)continue;battles++;
   if(!g.hpFlow){partial=true;continue;}covered++;
   if(g.hpFlow.unknownEvents||g.hpFlow.limited||mons.some(m=>m.healingKnown!==true||m.healingProvidedKnown!==true))partial=true;
   for(const x of g.hpFlow.rows||[]){if(x.direction!=='healing'||x.category==='HP redistribution')continue;
     const k=relation(x);if(matches(x,'source'))caused[k]+=numeric(x.amount);if(matches(x,'target'))regained[k]+=numeric(x.amount);
   }
 }
 return {caused,regained,battles,covered,partial};
}
// Presentation selectors: no inferred events or guessed health changes.
function timelineTurns(events){
 const rows=(events||[]).filter(e=>['kill','death','assist'].includes(e.kind)),turns=new Map();
 for(const e of rows){
  if(e.kind==='death'&&e.killer&&e.turn!=null&&rows.some(k=>k.kind==='kill'&&k.turn===e.turn&&k.team!==e.team&&ident(k.species)===ident(e.killer)&&ident(k.victim)===ident(e.species)))continue;
  const turn=Number.isFinite(e.turn)?e.turn:null,group=turns.get(turn)||[];group.push(e);turns.set(turn,group);
 }
 return [...turns].sort(([a],[b])=>(a??Infinity)-(b??Infinity)).map(([turn,events])=>{
  const entries=events.filter(e=>e.kind!=='assist').map(event=>({event,assists:[]}));
  for(const e of events.filter(e=>e.kind==='assist')){
   const matches=entries.filter(x=>x.event.kind==='kill'&&x.event.team===e.team&&e.killer&&e.victim&&ident(x.event.victim)===ident(e.victim)&&ident(x.event.species)===ident(e.killer));
   if(turn!==null&&matches.length===1)matches[0].assists.push(e);else entries.push({event:e,assists:[]});
  }return {turn,entries};
 });
}
// Group observed changes by verified source identity without crediting
// unassigned effects or folding opposite-side copies of one species together.
function battleSourceGroups(flow,direction,team){
 const groups=new Map();
 for(const row of flow?.rows||[]){
   if(row.direction!==direction||row.sourceTeam!==team||row.category==='HP redistribution'||!row.sourceFormId)continue;
   const key=row.sourceFormId,group=groups.get(key)||{source:row.source||'Unknown source',formId:key,team,amount:0,rows:[]};
   group.amount+=numeric(row.amount);group.rows.push(row);groups.set(key,group);
 }
 return [...groups.values()].sort((a,b)=>b.amount-a.amount||a.source.localeCompare(b.source)).map(x=>({...x,rows:x.rows.slice().sort((a,b)=>b.amount-a.amount)}));
}
function battleHealthGroups(flow,direction,team){
 const groups=new Map();
 for(const row of flow?.rows||[]){
  if(row.direction!==direction||row.targetTeam!==team||row.category==='HP redistribution')continue;
  const key=JSON.stringify([flowForm(row,'target'),ident(row.target)]),group=groups.get(key)||{target:row.target||'Unknown target',targetLabel:flowName(row,'target'),team,amount:0,rows:[]};
  group.amount+=numeric(row.amount);group.rows.push(row);groups.set(key,group);
 }
 return [...groups.values()].sort((a,b)=>b.amount-a.amount||a.target.localeCompare(b.target)).map(x=>({...x,rows:x.rows.slice().sort((a,b)=>b.amount-a.amount)}));
}
function observedRecovery(games,query){
 const x=healingBreakdown(games,query),sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
 return {...x,own:sum(x.regained),causedTotal:sum(x.caused)};
}

function metricKnown(m,key){return key==='healingProvided'?m.healingProvidedKnown:key==='damageHealed'?m.healingKnown:['directDamage','indirectDamage'].includes(key)?m.damageSplitKnown:true;}
function metricRecorded(m,key){return key==='healingProvided'?m.healingProvidedRecordedGames>0:key==='damageHealed'?m.healingRecordedGames>0:false;}
function rankedPerformance(games,key){
 return aggregate(games).filter(m=>metricKnown(m,key)).sort((a,b)=>numeric(b[key])-numeric(a[key])||b.kills-a.kills||a.species.localeCompare(b.species));
}
function incompletePerformance(rows,key){return rows.filter(m=>!metricKnown(m,key)).sort((a,b)=>Number(metricRecorded(b,key))-Number(metricRecorded(a,key))||numeric(b[key])-numeric(a[key])||a.species.localeCompare(b.species));}
// Exact components of the existing legacy score, not adjusted probabilities.
const luckWeights=[['critLuck','Critical hits'],['moveDodgeLuck','Attack misses/dodges'],['lowAccuracyHitLuck','Low-accuracy hits'],['statusDodgeLuck','Status misses/dodges'],['secondaryLuck','Secondary effects'],['secondaryDodgeLuck','Secondary effects avoided'],['flinchLuck','Flinches'],['confusionLuck','Confusion'],['protectLuck','Protect'],['paralysisDodgeLuck','Paralysis'],['sleepDurationLuck','Sleep duration'],['freezeDurationLuck','Freeze duration']];
function luckComponents(row){return luckWeights.map(([key,label])=>({key,label,value:numeric(row[key])})).filter(x=>x.value!==0);}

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
 const wk=x=>String(x??'').trim().replace(/^week\s*/i,'').toLowerCase();
 const rows=(games||[]).filter(g=>wk(g.week)===wk(week)&&Array.isArray(g.teams)&&g.teams.length===2&&g.teams.includes(home)&&g.teams.includes(away)&&home!==away);
 return rows.length===1?rows[0]:null;
}
// Entertainment-only, season-scoped Elo baseline. No wagers, payouts or
// roster-strength assumptions. Use verified previous fixture rounds only.
// Updates within a round use frozen ratings so fixture ordering is irrelevant.
function fixtureOdds(ladder,week,home,away){
 const wk=x=>String(x??'').trim().replace(/^week\s*/i,'');
 if(ladder?.partialReplayIndex||!Array.isArray(ladder?.fixtureOdds))return null;
 const rows=ladder.fixtureOdds.filter(r=>wk(r.week)===wk(week)&&r.home===home&&r.away===away&&['elo-coach-v1','elo-season-v1'].includes(r.model));
 return rows.length===1?rows[0]:null;
}
function crestNames(team){
 const names=(team?.pokemon||[]).filter(m=>typeof m?.name==='string'&&m.name.trim()).slice().sort((a,b)=>(b.points??-1)-(a.points??-1)||a.name.localeCompare(b.name)).map(m=>m.name);
 const signature=names.find(n=>ident(n)===ident(team?.signaturePokemon));
 return [...new Set([...(signature?[signature]:[]),...names])];
}
function render(root,data,u,{analysisOnly=false}={}){
 const {el,append,heading,btn,link,icon,childrenEmpty,pageTabs,uiState,card}=u;
 if(!analysisOnly)root.classList.add('stat-page','stat-readable');
 const p=data.performance,detail=p?.detail,games=detail?.games||[],rosters=data.rosters?.teams||[],state=uiState('stats');
 const diagnostics=()=>p?.diagnosticsAvailable===true&&u.canSiteAdmin?.()===true;
 const colours=new Map(rosters.filter(t=>/^#[0-9a-f]{6}$/i.test(t.colour||'')).map(t=>[t.franchiseName,t.colour]));
 const tint=(node,teams)=>{if(teams?.length===1&&colours.has(teams[0]))node.style.setProperty('--team-color',colours.get(teams[0]));else node.style.removeProperty('--team-color');return node;};
 const format=(v,d=0)=>v==null?'N/A':Number(v).toLocaleString('en-AU',{minimumFractionDigits:d,maximumFractionDigits:d});
 const pointsDetail=row=>{const d=el('details','stat-luck-components');d.append(el('summary','','Explain total'));const parts=luckComponents(row);for(const p of parts)d.append(el('p','small muted',p.label+': '+(p.value>0?'+':'')+format(p.value,2)));if(!parts.length)d.append(el('p','small muted','No nonzero recorded components.'));return d;};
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
   wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Statistics table, scroll for more columns');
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
   for(const [i,h] of headers.entries()){const th=el('th');th.scope='col';if(h==='#'||h==='Replay')th.textContent=h;else{const b=btn(h,()=>{const old=state.sorts[key],sample=rows.map(r=>value(r[i])).find(v=>!missing(v));state.sorts[key]={index:i,desc:old?.index===i?!old.desc:number(sample)!==null};paint();},'stat-sort-header');b.type='button';b.setAttribute('aria-label','Sort by '+h);b.style.cssText='background:none;border:0;color:inherit;font:inherit;cursor:pointer;white-space:normal;padding:0';th.append(b);buttons.push([i,b]);}tr.append(th);}
   thead.append(tr);t.append(thead,body);wrap.append(t);parent.append(wrap);paint();
 }
 function replayLink(g,label='View replay'){const a=link(label,'https://replay.pokemonshowdown.com/'+encodeURIComponent(g.id));a.target='_blank';a.rel='noopener noreferrer';return a;}
 // Reuse a single responsive analysis drawer and preserve navigation context.
 let drawer=null;
 function dialog(title,paint){
   if(drawer?.d.open){drawer.stack.push({title,paint});drawer.show();return;}
   const d=el('dialog','stat-dialog stat-analysis-drawer stat-readable'),header=el('div','stat-dialog-head'),body=el('div','stat-dialog-body');
   const name=el('h2'),actions=el('div','stat-drawer-actions'),stack=[{title,paint}];
   const back=btn('Back',()=>{if(stack.length>1){stack.pop();drawer.show();}});
   actions.append(back,btn('Close',()=>d.close()));header.append(name,actions);body.tabIndex=0;body.setAttribute('aria-label','Statistics detail');d.append(header,body);document.body.append(d);
   const show=()=>{const entry=stack[stack.length-1];name.textContent=entry.title;d.setAttribute('aria-label',entry.title);back.hidden=stack.length===1;body.replaceChildren();body.classList.remove('stat-player-body');entry.paint(body);body.scrollTop=0;};
   drawer={d,stack,show};d.addEventListener('close',()=>{d.remove();if(drawer?.d===d)drawer=null;},{once:true});d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});show();d.showModal();actions.querySelector('button:last-child')?.focus({preventScroll:true});body.scrollTop=0;
 }
 function reveal(parent,title,paint,open=false){
   const panel=el('details','stat-reveal'),body=el('div','stat-reveal-content');
   panel.append(el('summary','',title),body);panel.open=open;
   let loaded=false;const load=()=>{if(panel.open&&!loaded){loaded=true;paint(body);}};panel.addEventListener('toggle',load);load();parent.append(panel);return panel;
 }
 function metrics(parent,entries){
   const grid=el('div','stat-profile-metrics stat-compact-metrics');
   for(const [label,value] of entries){const x=el('div','stat-metric-tile');x.append(el('small','muted stat-metric-label',label),el('strong','stat-metric-value',String(value??'N/A')));grid.append(x);}parent.append(grid);
 }
 function bars(parent,rows,label,value,display){
   if(!rows.length){parent.append(el('p','small muted','No recorded observations for this selection.'));return;}
   const max=Math.max(1,...rows.map(value)),box=el('div','stat-bar-list');
   for(const row of rows){const line=el('div','stat-bar-line'),head=el('div','stat-bar-head'),track=el('div','stat-bar-track'),fill=el('div','stat-bar-fill');head.append(el('span','',label(row)),el('strong','',display(row)));fill.style.width=Math.max(0,Math.min(100,100*value(row)/max))+'%';track.append(fill);line.append(head,track);box.append(line);}parent.append(box);
 }
 function recoveryList(parent,values,unknownLabel){
 const list=el('div','stat-recovery-list');for(const [label,key] of [['Itself','self'],['Teammates','teammates'],['Opponents','opponents'],[unknownLabel,'unknown']]){if(key==='unknown'&&!values[key])continue;const row=el('div','stat-recovery-row');row.append(el('span','',label),el('strong','',format(values[key],1)+'%'));list.append(row);}parent.append(list);
 }
 function moveView(parent,query,selection){
   const observed=observedMoves(selection,query);
   parent.append(el('p','small muted','Move records from '+observed.covered+' of '+observed.eligible+' battles in which this Pokémon entered. A move that was never used may still have been on its set.'));
   const list=el('div','stat-move-list');for(const x of observed.rows){const row=el('div','stat-move-row'),copy=el('div');copy.append(el('strong','',x.name),el('small','muted','Seen in '+x.games+' of '+observed.eligible+' battles'));row.append(copy,el('strong','stat-move-uses',x.uses+' uses'));list.append(row);}if(list.children.length)parent.append(list);else parent.append(el('p','muted','No moves recorded.'));
 }
 function flowView(parent,query,selection,direction,role){
   const result=relatedFlow(selection,query,direction,role);
   const count=selection.filter(g=>(g.pokemon||[]).some(m=>matchMon(m,query))).length;
   parent.append(el('p','small muted',result.covered===0?'No detailed health records for these battles.':'Recorded in '+result.covered+' of '+count+' battles.'+(result.unknown?' Some health changes could not be measured.':'')));
   bars(parent,result.rows.slice(0,8),x=>x.effect,x=>x.amount,x=>format(x.amount,1)+'%');
   if(result.rows.length>8)reveal(parent,'All recorded sources',b=>table(b,['Effect','Category','HP (%)','Events'],result.rows.map(x=>[x.effect,x.category,format(x.amount,1),x.events])));
 }
 function readingNote(parent,title,summary,details=[]){const note=el('details','stat-reading-note');note.append(el('summary','',title),el('p','stat-reading-copy',summary));for(const text of details)note.append(el('p','stat-reading-copy',text));parent.append(note);}
 function healthNote(parent){readingNote(parent,'How HP percentages work','100% is one full health bar. Losing or regaining 25% four times adds up to 100%.',['Only actual health changes count, not unused healing or overkill.']);}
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
   // A profile represents one exact form for one franchise. Never take the
   // first aggregate across several franchises (including a traded Pokémon).
   const requested=[...new Set((m.teams||[]).filter(x=>typeof x==='string'&&x.trim()))];
   if(requested.length!==1){
     const candidates=[...new Set(selectedGames.flatMap(g=>(g.pokemon||[]).filter(x=>x.formId===m.formId&&(!requested.length||requested.includes(x.franchiseName))).map(x=>x.franchiseName)).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
     dialog(m.species,body=>{body.append(el('h3','','Choose a franchise'),el('p','small muted','Performance is recorded separately for each franchise.'));for(const team of candidates)body.append(btn(team,()=>profile({...m,teams:[team]},selectedGames)));if(!candidates.length)childrenEmpty(body,'Franchise unavailable','This record cannot be safely attributed to one team.');});
     return;
   }
   m={...m,teams:requested};
   dialog(m.species,body=>{body.classList.add('stat-player-body');
     const group=selectedGames.filter(g=>g.pokemon.some(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName))));
     const row=aggregate(group.map(g=>({...g,pokemon:g.pokemon.filter(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.franchiseName)))})))[0];
     const hero=tint(el('div','stat-mon-hero'),m.teams),copy=el('div','stat-mon-hero-copy');
     copy.append(el('small','muted',selectedGames===games?(sourceIncomplete?'Recorded season sample':'Season profile'):'Battle / selected games'),el('h3','',m.species),el('span','stat-rank-team',m.teams?.join(', ')||'Pokémon'));if(m.points!=null)copy.append(el('small','muted',m.points+' draft points'));
     const catalogue=el('div','analytics-profile-catalogue');copy.append(catalogue);hero.append(icon('taken',m.species,'broadcast'),copy);
     if(row){const record=el('div','stat-mon-hero-record');record.append(el('strong','',row.kills+' / '+row.deaths+' / '+row.assists),el('small','muted','Kills / deaths / assists'));hero.append(record);}body.append(hero);
     if(sourceIncomplete)body.append(el('p','stat-status-note','Statistics cover available attributed battles only. Missing or unresolved replay evidence is not a zero result.'));
     const C=window.SBL?.laminaCatalogue;
     if(C&&C.key(m.species)===C.key(m.formId)){
       catalogue.append(el('small','muted','Loading exact-form catalogue…'));
       void C.profiles([m.species]).then(result=>{
         if(!catalogue.isConnected)return;
         catalogue.replaceChildren();const p=result.entries.get(C.key(m.species));
         if(!p){catalogue.append(el('small','muted','Catalogue profile unavailable.'));return;}
         const types=el('div','analytics-profile-types');for(const t of p.types||[]){const pill=el('span','lp-type',t);pill.dataset.type=t.toLowerCase();types.append(pill);}
         const stats=el('div','analytics-profile-base-stats');
         for(const [key,label] of [['hp','HP'],['atk','Atk'],['def','Def'],['spa','SpA'],['spd','SpD'],['spe','Spe']]){const cell=el('span','');cell.append(el('small','muted',label),el('strong','',p.stats?.[key]??'?'));stats.append(cell);}
         catalogue.append(types,stats,el('small','muted','Catalogue base stats, not observed battle stats.'));
       }).catch(()=>{if(catalogue.isConnected)catalogue.replaceChildren(el('small','muted','Catalogue profile unavailable.'));});
     }else catalogue.append(el('small','muted','Exact-form catalogue profile unavailable.'));

     const trend=group.map(g=>({label:weekName(g.week)+' · '+g.teams.join(' vs '),damage:aggregate([{...g,pokemon:g.pokemon.filter(x=>matchMon(x,m))}])[0]?.damageDealt||0}));
     const moveData=observedMoves(group,m),records=group.flatMap(g=>g.pokemon.filter(x=>matchMon(x,m))),recoveryData=observedRecovery(group,m);
     const hp=(value,known=true)=>known?format(value,1)+'%':'N/A';
     const recoveryValue=(value,known,observed)=>known?hp(value):recoveryData.covered?hp(observed)+' recorded':'N/A';
     const headingFor=(parent,title)=>parent.append(el('h3','stat-analysis-heading',title));
     const history=profileHistory(group,m),scouting=profileScouting(selectedGames,m);
     const battleHistory=(parent,limit=Infinity)=>{
       headingFor(parent,'Battle history');
       parent.append(el('p','small muted',history.length+' recorded battles for this franchise and form. Missing replay evidence is not counted as an absence.'));
       if(!history.length){childrenEmpty(parent,'No attributed battle history','');return;}
       const list=el('div','analytics-profile-history');
       for(const {game:g,record:r} of history.slice(0,limit)){
         const item=el('article','analytics-profile-battle'),head=el('div','analytics-profile-battle-head'),copy=el('div');
         copy.append(el('small','muted',weekName(g.week)),el('strong','','vs '+(g.teams.find(t=>t!==m.teams[0])||'Unknown opponent')));
         const result=el('span','analytics-battle-result',!g.winner?'Unknown':g.winner===m.teams[0]?'Win':'Loss');
         result.dataset.result=!g.winner?'unknown':g.winner===m.teams[0]?'win':'loss';head.append(copy,result);item.append(head);
         if(r.sentInGames>0){
           const vals=el('div','analytics-battle-metrics');
           const health=(value,known)=>value==null?'N/A':known?hp(value):hp(value)+' recorded';
           for(const [label,value] of [['K / D / A',r.kills+' / '+r.deaths+' / '+r.assists],['Damage',hp(r.damageDealt)],['HP lost',hp(r.damageTaken)],['HP restored',health(r.damageHealed,r.healingKnown)],['Healing caused',health(r.healingProvided,r.healingProvidedKnown)]]){
             const cell=el('div');cell.append(el('small','muted',label),el('strong','',value));vals.append(cell);
           }item.append(vals);
         }else item.append(el('p','small muted',r.games>0?'Brought, did not enter':'No verified entry recorded'));
         item.append(btn('Analyse battle →',()=>summary(g),'small-button stat-analysis-action'));list.append(item);
       }parent.append(list);
     };
     let choose;
     const jump=(text,key)=>btn(text,()=>choose(key),'stat-text-action');
     choose=analysisTabs(body,[
       ['overview','Overview',b=>{
         if(!row){childrenEmpty(b,'No recorded performance',detail?'No verified battle statistics for this Pokémon and franchise.':'Detailed statistics unavailable.');return;}
         const strip=el('div','stat-player-strip');for(const [label,value] of [['Brought',row.games],['Entered',row.sentInGames],['Entries',row.sentOut],['KOs',row.kills],['Faints',row.deaths],['Assists',row.assists]]){const cell=el('div');cell.append(el('strong','',String(value)),el('small','muted',label));strip.append(cell);}b.append(strip);
         const lanes=el('div','analytics-contribution-lanes');
         for(const [title,entries] of [
           ['Damage',[['Credited damage',hp(row.damageDealt)],['Direct',hp(row.directDamage,row.damageSplitKnown)],['Indirect',hp(row.indirectDamage,row.damageSplitKnown)]]],
           ['Survival',[['HP lost',hp(row.damageTaken)],['HP regained',recoveryValue(row.damageHealed,row.healingKnown,recoveryData.own)]]],
           ['Support',[['Assists',String(row.assists)],['Healing caused',recoveryValue(row.healingProvided,row.healingProvidedKnown,recoveryData.causedTotal)],['Healing to teammates',recoveryData.covered?hp(recoveryData.caused.teammates)+(recoveryData.partial?' recorded':''):'N/A']]]
         ]){const lane=el('section','analytics-contribution-lane');lane.append(el('h4','',title));for(const [label,value] of entries){const entry=el('div','analytics-contribution-row');entry.append(el('span','muted',label),el('strong','',value));lane.append(entry);}lanes.append(lane);}
         b.append(lanes,el('p','small muted','HP totals are measured in full health bar equivalents (100% = one full bar). No composite performance score.'));
         const grid=el('div','stat-profile-overview-grid'),moves=el('section','stat-insight-card'),recovery=el('section','stat-insight-card');
         headingFor(moves,'Most seen moves');if(moveData.rows.length){for(const x of moveData.rows.slice(0,4)){const r=el('div','stat-move-row');r.append(el('strong','',x.name),el('small','muted',x.uses+' uses · '+x.games+' battles'));moves.append(r);}}else moves.append(el('p','small muted','No moves recorded.'));
         moves.append(jump('All observed moves →','moves'));
         headingFor(recovery,'Recovery');const rlist=el('div','stat-recovery-list');for(const [label,value] of [['HP regained',recoveryValue(row.damageHealed,row.healingKnown,recoveryData.own)],['Healing given',recoveryValue(row.healingProvided,row.healingProvidedKnown,recoveryData.causedTotal)]]){const line=el('div','stat-recovery-row');line.append(el('span','',label),el('strong','',value));rlist.append(line);}recovery.append(rlist);if(recoveryData.partial)recovery.append(el('p','stat-status-note','Recorded healing only; some health changes are missing.'));readingNote(recovery,'What is the difference?','Own HP restored is health regained by this Pokémon. Healing caused is health it restored to anyone, including itself. These can overlap.');recovery.append(jump('Healing breakdown →','recovery'));grid.append(moves,recovery);b.append(grid);
         battleHistory(b,5);if(history.length>5)b.append(jump('All recorded battles →','battles'));
       }],
       ['moves','Moves & set',b=>{const S=window.SBL?.laminaScouting;if(S&&scouting){S.render(b,S.summarize(scouting.performance,scouting.franchiseId,m.formId),{el,append});return;}headingFor(b,'Observed moves');moveView(b,m,group);const items=[...new Set(records.flatMap(x=>x.observedItems||[]))],abilities=[...new Set(records.flatMap(x=>x.observedAbilities||[]))];headingFor(b,'Items & abilities');const set=el('dl','stat-definition-list');for(const [label,values] of [['Items',items],['Abilities observed',abilities]]){const entry=el('div');entry.append(el('dt','',label),el('dd','',values.join(', ')||'None recorded'));set.append(entry);}b.append(set,el('p','stat-reading-copy','Ability changes during a battle are included. These are observations, not a confirmed four-move set.'));}],
       ['damage','Damage',b=>{if(row)metrics(b,[['Total dealt',hp(row.damageDealt)],['Direct',hp(row.directDamage,row.damageSplitKnown)],['Indirect',hp(row.indirectDamage,row.damageSplitKnown)],['Per game',hp(row.dpg)]]);healthNote(b);readingNote(b,'What counts as damage?','Damage inflicted is damage credited to this Pokémon.',['Direct damage comes from attacks. Indirect damage includes effects such as hazards and poison.','Own HP lost includes damage from any recorded source, including self-inflicted losses.']);const grid=el('div','stat-player-detail-grid'),a=el('section','stat-insight-card'),c=el('section','stat-insight-card');headingFor(a,'Damage inflicted');flowView(a,m,group,'damage','source');headingFor(c,'HP lost');flowView(c,m,group,'damage','target');grid.append(a,c);b.append(grid);if(trend.length>1)reveal(b,'Damage by battle',p=>bars(p,trend,x=>x.label,x=>x.damage,x=>hp(x.damage)));}],
       ['recovery','Recovery',b=>{
         healthNote(b);const split=recoveryData;
         if(row)metrics(b,[['HP regained',recoveryValue(row.damageHealed,row.healingKnown,split.own)],['Healing given (self + others)',recoveryValue(row.healingProvided,row.healingProvidedKnown,split.causedTotal)]]);
         readingNote(b,'See a healing example','Umbreon heals itself for 50% and a teammate for 40%. It caused 90% healing and regained 50% itself.',['The same self-heal counts in both totals.']);
         if(split.covered){const grid=el('div','stat-profile-overview-grid'),a=el('section','stat-insight-card'),c=el('section','stat-insight-card');
           headingFor(a,'Healing it gave');recoveryList(a,split.caused,'Unknown recipient');
           headingFor(c,'Health it regained');recoveryList(c,split.regained,'Unknown source');grid.append(a,c);b.append(grid);
           if(split.partial)b.append(el('p','small muted','Recorded healing only. Some battles or health changes are missing; these amounts may be incomplete.'));
         }
         const causes=el('div','stat-player-detail-grid'),given=el('section','stat-insight-card'),regained=el('section','stat-insight-card');headingFor(given,'Healing effects');flowView(given,m,group,'healing','source');headingFor(regained,'Recovery sources');flowView(regained,m,group,'healing','target');causes.append(given,regained);b.append(causes);
       }],
       ['battles','Battles',b=>battleHistory(b)],
       ['events','Events',b=>{
     const audit=el('section','stat-profile-section stat-audit');
     audit.append(el('h3','','Battle events'));readingNote(audit,'How to read battle events','Events are grouped by battle and ordered by turn.',['Assist damage is the credited contribution against that Pokémon, not necessarily damage on the listed turn.']);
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
         b.append(el('p','stat-status-note','Adjusted luck is not yet available.'));readingNote(b,'About recorded luck','Recorded counts are not measures of luck by themselves. Scores from different methods cannot be added together.');
         const methods=luckGroups(group);
         for(const model of methods.groups){const subset=rows.filter(r=>r.g.luckModel===model.id);if(!subset.length)continue;headingFor(b,model.label+' · '+subset.length+' battle records');metrics(b,[['Recorded luck points',format(subset.reduce((n,r)=>n+numeric(r.x.score),0),2)]]);}
         table(b,['Week','Matchup','Scoring method','Recorded points','Crits','Dodges','Full paralysis','Point contributions'],rows.map(({g,x})=>[weekName(g.week),g.teams.join(' vs '),g.luckModel?'Method '+g.luckModel.split('-')[1]:'Unknown',format(x.score,2),x.crits,x.dodges,x.fullParalysis,pointsDetail(x)]));b.append(el('p','small muted','Legacy contributions can include effects on either side. Zero crits or dodges does not imply zero luck points. Component rounding may differ slightly from the total.'));}]
     ],'overview');
   });
 }
 function battleTimeline(parent,g){
 parent.append(el('h3','','Battle timeline'),el('p','muted','Recorded KOs, faints and assists, grouped by turn. Not a full move-by-move replay.'));
 const turns=timelineTurns(g.events),nav=el('div','stat-story-controls'),list=el('div','stat-story-list');let filter='all';const buttons=[];
 function describe(e,assist=false){
  const row=tint(el('div','stat-story-event'+(assist?' stat-story-assist':'')),[e.team]),copy=el('div','stat-story-copy'),head=el('div','stat-story-title');
  if(!assist)row.append(icon('taken',e.species));head.append(el('strong','',e.species),el('span','stat-event-tag '+e.kind,e.kind==='kill'?'KO':e.kind==='assist'?'Assist':'Fainted'));
  const text=e.kind==='kill'?'KOed '+(e.victim||'an unknown target'):e.kind==='assist'?'Helped KO '+(e.victim||'an unknown target'):e.killer?'Fainted to '+e.killer:'Fainted without a credited opponent';
  copy.append(head,el('span','',text),el('small','muted',[e.team,e.cause&&e.cause!=='damage'?'Cause: '+e.cause:null].filter(Boolean).join(' · ')));row.append(copy);
  if(e.damage!=null){const val=el('div','stat-story-value');val.append(el('strong','',format(e.damage,1)+'%'),el('small','muted',e.kind==='assist'?'Contribution':'Recorded damage'));row.append(val);}return row;
 }
 function paint(){
  list.replaceChildren();for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
  for(const t of turns){const entries=t.entries.flatMap(x=>filter==='assists'?[...(x.event.kind==='assist'?[{event:x.event,assists:[]}]:[]),...x.assists.map(event=>({event,assists:[]}))]:filter==='ko'?x.event.kind==='assist'?[]:[{...x,assists:[]}]:[x]);if(!entries.length)continue;
   const group=el('section','stat-story-turn'),events=el('div','stat-story-events');group.append(el('h4','stat-story-turn-label',t.turn==null?'Turn unknown':'Turn '+t.turn));
   for(const entry of entries){const card=el('article','stat-story-card');card.append(describe(entry.event));for(const a of entry.assists)card.append(describe(a,true));events.append(card);}group.append(events);list.append(group);}
  if(!list.children.length)childrenEmpty(list,'No recorded events for this filter','');
 }
 for(const [key,label] of [['all','All events'],['ko','KOs & faints'],['assists','Assists']]){const b=btn(label,()=>{filter=key;paint();},'stat-story-filter');b.dataset.filter=key;buttons.push(b);nav.append(b);}parent.append(nav,list);paint();
 if(g.eventsLimited||g.unresolvedRosterForms)parent.append(el('p','stat-status-note','Some events are missing or could not be matched to a Pokémon.'));
 readingNote(parent,'How assists are shown','Assist damage is credited contribution, not necessarily damage on the listed turn. Assists are grouped under a KO only when turn, target and credited killer agree.');
 reveal(parent,'Raw event table',b=>table(b,['Turn','Pokémon','Franchise','Event','Target','Cause','HP / contribution'],(g.events||[]).slice().sort((a,b)=>(a.turn??Infinity)-(b.turn??Infinity)).map(e=>[e.turn,e.species,e.team,e.kind,e.victim,e.cause,format(e.damage,1)])));
 }
 function battleHealth(parent,g){
 parent.append(el('h3','','Health changes'),el('p','muted','Explore measured HP changes by the Pokémon that received them or the verified Pokémon that caused them.'));
 if(!g.hpFlow){childrenEmpty(parent,'Health details unavailable','This replay does not contain detailed health records.');return;}
 healthNote(parent);if(g.hpFlow.unknownEvents||g.hpFlow.limited||g.unresolvedRosterForms)parent.append(el('p','stat-status-note','Partial records: these are recorded amounts, not necessarily complete battle totals.'));
 const nav=el('div','stat-story-controls'),roleNav=el('div','stat-story-controls'),content=el('div','stat-health-content');
 let direction='damage',role='target';const buttons=[],roles=[];
 function paint(){
  content.replaceChildren();for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.direction===direction));for(const b of roles)b.setAttribute('aria-pressed',String(b.dataset.role===role));
  const source=role==='source',title=direction==='damage'?(source?'Damage caused':'HP lost'):(source?'Healing caused':'HP restored'),groups=team=>source?battleSourceGroups(g.hpFlow,direction,team):battleHealthGroups(g.hpFlow,direction,team),comparison=el('div','stat-health-summary');
  for(const team of g.teams){const total=groups(team).reduce((n,x)=>n+x.amount,0),card=tint(el('div','stat-health-total'),[team]);card.append(el('small','muted',team),el('strong','',format(total,1)+'%'),el('span','muted',title+' recorded'));comparison.append(card);}content.append(comparison);
  if(source){
    const unassigned=(g.hpFlow.rows||[]).filter(x=>x.direction===direction&&x.category!=='HP redistribution'&&(!x.sourceFormId||!g.teams.includes(x.sourceTeam)));
    const amount=unassigned.reduce((n,x)=>n+numeric(x.amount),0);
    content.append(el('p','small muted','Only measured changes with a verified Pokémon source appear in these totals. Self-inflicted damage is included; these are not kill or opponent-damage credits.'));
    if(unassigned.length)reveal(content,'Unassigned sources · '+format(amount,1)+'% recorded',b=>table(b,['Effect','Recorded source','Recipient','HP (%)'],unassigned.map(x=>[x.effect,flowName(x,'source'),flowName(x,'target')+' · '+x.targetTeam,format(x.amount,1)])));
  }
  for(const team of g.teams){const list=groups(team),section=tint(el('section','stat-health-team'),[team]);section.append(el('h4','',team));if(!list.length)section.append(el('p','muted','No recorded entries.'));
   for(const group of list){const box=el('details','stat-health-mon'),head=el('summary'),copy=el('span','stat-health-mon-copy'),val=el('span','stat-health-mon-value'),name=source?group.source:group.target;
    copy.append(el('strong','',source?name:group.targetLabel||name),el('small','muted',group.rows.length+' effect groups · '+group.rows.reduce((n,r)=>n+numeric(r.events),0)+' recorded events'));val.append(el('strong','',format(group.amount,1)+'%'),el('small','muted',title));head.append(icon('taken',name),copy,val);box.append(head);
    const lines=el('div','stat-health-source-list');for(const r of group.rows){const line=el('div','stat-health-source'),words=el('div','stat-health-source-copy'),other=source?'target':'source';words.append(el('strong','',r.effect||'Unspecified effect'),el('small','muted',(source?'To ':'From ')+flowName(r,other)+(r[other+'Team']&&r[other+'Team']!==team?' · '+r[other+'Team']:'')+(r.events>0?' · '+r.events+(r.events===1?' occurrence':' occurrences'):'')+' · total'));line.append(words,el('strong','',format(r.amount,1)+'%'));lines.append(line);}box.append(lines);section.append(box);}content.append(section);}
  const redistribution=(g.hpFlow.rows||[]).filter(x=>x.category==='HP redistribution');if(redistribution.length)reveal(content,'HP redistribution (separate from damage and recovery)',b=>table(b,['Change','Effect','Pokémon','HP (%)'],redistribution.map(x=>[x.direction,x.effect,x.target,format(x.amount,1)])));
  reveal(content,'Full '+(direction==='damage'?'damage':'recovery')+' records',b=>table(b,['Effect','Source','Recipient','HP (%)','Times'],g.hpFlow.rows.filter(x=>x.direction===direction&&x.category!=='HP redistribution').map(x=>[x.effect,flowName(x,'source')+(x.sourceTeam?' · '+x.sourceTeam:''),flowName(x,'target')+' · '+x.targetTeam,format(x.amount,1),x.events])));
 }
 for(const [key,label] of [['damage','Damage'],['healing','Recovery']]){const b=btn(label,()=>{direction=key;paint();},'stat-story-filter');b.dataset.direction=key;buttons.push(b);nav.append(b);}
 for(const [key,label] of [['target','By recipient'],['source','By verified source']]){const b=btn(label,()=>{role=key;paint();},'stat-story-filter');b.dataset.role=key;roles.push(b);roleNav.append(b);}
 parent.append(nav,roleNav,content);paint();
 readingNote(parent,'Why these totals differ from damage inflicted','These totals count actual recorded health changes, including self-inflicted damage. They are not KO credit or opponent damage credit. Entries are grouped totals, not a chronological timeline.');
 }
 function battleLuck(parent,g){
 parent.append(el('h3','','Random events'),el('p','muted','Compare what happened to both sides. Counts alone do not establish which side was luckier.'));
 const teams=g.teams||[],byTeam=new Map((g.luckTeams||[]).map(x=>[x.team,x]));if(!byTeam.size){childrenEmpty(parent,'No luck records','');return;}
 const compare=el('div','stat-luck-comparison'),head=el('div','stat-luck-compare-head');head.append(el('strong','',teams[0]),el('small','muted','Recorded events'),el('strong','',teams[1]));compare.append(head);
 for(const [label,key] of [['Critical hits landed','crits'],['Attacks dodged','dodges'],['Low-accuracy hits landed','lowAccuracyHits'],['Turns lost to paralysis','fullParalysis'],['Flinches caused','flinches']]){const line=el('div','stat-luck-compare-row'),a=byTeam.get(teams[0]),b=byTeam.get(teams[1]);line.append(el('strong','',a&&Number.isFinite(a[key])?a[key]:'N/A'),el('span','',label),el('strong','',b&&Number.isFinite(b[key])?b[key]:'N/A'));compare.append(line);}parent.append(compare);
 parent.append(el('p','stat-status-note','Adjusted luck is not yet available. A critical hit or miss is not automatically lucky or unlucky without its probability and opportunity count.'));
 const grid=el('div','stat-luck-mon-grid');for(const team of teams){const box=tint(el('section','stat-insight-card'),[team]);box.append(el('h4','',team));const mons=(g.luckPokemon||[]).filter(x=>x.team===team);if(!mons.length)box.append(el('p','muted','No Pokémon-level records.'));for(const m of mons){const row=el('div','stat-luck-mon-row');row.append(monLabel(m,()=>profile({...m,teams:[team]},[g])),el('small','muted',numeric(m.crits)+' crits · '+numeric(m.dodges)+' dodges · '+numeric(m.fullParalysis)+' paralysis stops'));box.append(row);}grid.append(box);}parent.append(grid);
 if(g.luckEvidence)reveal(parent,'Random-event evidence and coverage',b=>{b.append(el('p','muted','Candidate observations only, not verified probabilities.'+(g.luckEvidence.limited?' Evidence is capped.':'')));metrics(b,[['Accuracy attempts',g.luckEvidence.counts.accuracy??'N/A'],['Critical-hit observations',g.luckEvidence.counts.critical??'N/A'],['Secondary observations',g.luckEvidence.counts.secondary??'N/A'],['Paralysis observations',g.luckEvidence.counts.paralysis??'N/A']]);});
 reveal(parent,'Legacy luck points',b=>{b.append(el('p','muted','Scoring method '+(g.luckModel?.split('-')[1]||'unknown')+'. Not opportunity-adjusted. Do not compare across scoring methods.'));metrics(b,teams.map(team=>[team,byTeam.has(team)?format(byTeam.get(team).score,2):'N/A']));table(b,['Pokémon','Franchise','Recorded points','Point contributions'],(g.luckPokemon||[]).map(x=>[monLabel(x,()=>profile({...x,teams:[x.team]},[g])),x.team,format(x.score,2),pointsDetail(x)]));});
 }
 function summary(g){
   const original=g,unverified=!!g.battleView;
   if(unverified)g={...g.battleView,luckModel:g.luckModel,parserRelease:g.parserRelease,parserVersion:g.parserVersion};
   dialog(g.teams.join(' vs '),body=>{
     const matchHeader=el('div','stat-match-meta stat-match-hero analytics-match-hero'),info=el('div','analytics-match-result');
     info.append(el('small','muted',weekName(g.week)),el('strong','',winnerLabel(g)),el('small','muted',g.misc?.turns==null?'Turns unknown':g.misc.turns+' turns'),replayLink(g));
     for(const [i,team] of g.teams.entries()){
       const side=tint(el('div','analytics-match-side'),[team]),coach=coachFor(g,team);side.append(el('strong','',team));if(coach)side.append(el('small','muted',coach));
       const lineup=el('div','analytics-match-sprites');
       for(const m of g.pokemon.filter(x=>x.franchiseName===team)){const tile=btn('',()=>profile({...m,teams:[team]},[g]),'analytics-match-sprite');tile.setAttribute('aria-label','Profile: '+m.species);tile.append(icon('taken',m.species));if(m.sentInGames===0)tile.dataset.bench='true';lineup.append(tile);}
       side.append(lineup,el('small','muted',g.previewCoverage?.[team]?'Complete recorded team preview':'Incomplete team preview'));
       matchHeader.append(side);if(i===0)matchHeader.append(info);
     }body.append(matchHeader);
     if(unverified){body.append(el('p','stat-coverage-inline','Showing the full recorded battle lineup. Some Pokémon could not be matched to the historical roster and are excluded from season leaderboards.'));if(diagnostics()&&original.rosterDiagnostics?.length)reveal(body,'Roster matching details',b=>table(b,['Franchise','Observed Pokémon','Roster candidates','Reason'],original.rosterDiagnostics.map(x=>[x.team,x.observed,x.candidates.join(', ')||'None',x.reason])));}
     let choose;const jump=(label,key)=>btn(label,()=>choose(key),'stat-text-action');
     choose=analysisTabs(body,[['overview','Overview',b=>{
     const stand=el('div','stat-featured-grid');
     for(const [label,key,suffix] of [['Most KOs','kills',' KOs'],['Most damage','damageDealt','%'],['Most assists','assists',' assists'],['Most healing caused','healingProvided','%']]){const ranked=g.pokemon.filter(m=>metricKnown(m,key)&&numeric(m[key])>0).sort((a,b)=>numeric(b[key])-numeric(a[key])),m=ranked[0];if(!m)continue;const ties=ranked.filter(x=>numeric(x[key])===numeric(m[key]));const item=tint(el('article','stat-featured-player'),[m.franchiseName]);item.append(el('small','muted',label));const head=el('div','stat-featured-player-head');head.append(monLabel(m,()=>profile({...m,teams:[m.franchiseName]},[g])),el('strong','stat-featured-value',format(m[key],suffix==='%'?1:0)+suffix));item.append(head,el('small','muted',ties.length>1?'Tied with '+ties.slice(1).map(x=>x.species).join(', '):m.franchiseName));stand.append(item);}
     if(stand.children.length)b.append(el('h3','stat-summary-heading','Standout performances'),stand);
     const comparison=el('section','stat-match-comparison');comparison.append(el('h3','stat-summary-heading','Match at a glance'));
     const h=el('div','stat-match-compare-head');for(const team of g.teams){const box=tint(el('div','stat-match-compare-team'),[team]);box.append(el('strong','',team),el('small','muted',g.winner===team?'Winner':g.winner?'Defeated':'Result unknown'));h.append(box);}comparison.append(h);
     const total=(team,key)=>g.pokemon.filter(m=>m.franchiseName===team).reduce((n,m)=>n+numeric(m[key]),0);
     for(const [label,key,suffix] of [['KOs','kills',''],['Faints','deaths',''],['Damage inflicted','damageDealt','%'],['Assists','assists','']]){const row=el('div','stat-match-compare-row');row.append(el('strong','',format(total(g.teams[0],key),suffix?1:0)+suffix),el('span','muted',label),el('strong','',format(total(g.teams[1],key),suffix?1:0)+suffix));comparison.append(row);}
     for(const [label,direction,role] of [['HP lost (recorded)','damage','target'],['HP regained (recorded)','healing','target'],['Healing caused (verified sources)','healing','source']]){
       const row=el('div','stat-match-compare-row'),v=team=>g.hpFlow?format((role==='source'?battleSourceGroups: battleHealthGroups)(g.hpFlow,direction,team).reduce((n,x)=>n+x.amount,0),1)+'%':'N/A';row.append(el('strong','',v(g.teams[0])),el('span','muted',label),el('strong','',v(g.teams[1])));comparison.append(row);
     }
     const links=el('div','stat-summary-links');links.append(jump('Damage & recovery','damage'),jump('Full timeline','timeline'),jump('Observed moves & sets','sets'));comparison.append(links);b.append(comparison);
     const kos=timelineTurns(g.events).flatMap(t=>t.entries.map(x=>x.event)).filter(e=>(e.kind==='kill'||e.kind==='death')&&e.turn!=null);
     if(kos.length){const keyEvents=[kos[0],...(kos.length>1?[kos[kos.length-1]]:[])],panel=el('section','stat-key-events');panel.append(el('h3','stat-summary-heading','First and last recorded faint'));for(const e of keyEvents){const item=el('div','stat-key-event');item.append(el('small','muted','Turn '+e.turn),el('strong','',e.kind==='kill'?e.species+' KOed '+(e.victim||'unknown target'):e.species+' fainted'+(e.killer?' to '+e.killer:'')),el('span','muted',e.cause||''));panel.append(item);}panel.append(jump('Full battle timeline','timeline'));b.append(panel);}
     b.append(el('h3','stat-summary-heading','Battle lineups'));
     const teams=el('div','stat-battle-teams stat-battle-lineups');
     for(const team of g.teams){
       const mons=g.pokemon.filter(m=>m.franchiseName===team),tot=k=>mons.reduce((n,m)=>n+numeric(m[k]),0),node=el('section','stat-battle-team');tint(node,[team]);
       const coach=coachFor(g,team);node.append(el('h3','',team),el('small','muted',[coach,g.winner===team?'Winner':g.winner?'Defeated':'Result unknown'].filter(Boolean).join(' · ')));
       node.append(el('p','stat-lineup-caption',mons.length+' recorded Pokémon · '+tot('kills')+' KOs · '+format(tot('damageDealt'),1)+'% damage'));
       for(const m of mons){const row=el('div','analytics-match-mon'),top=el('div','analytics-match-mon-top');
         top.append(monLabel(m,()=>profile({...m,teams:[team]},[g])),el('small','muted',m.sentInGames>0?'Entered · '+m.sentOut+' send-outs':g.previewCoverage?.[team]&&m.games>0?'Brought, did not enter':'No recorded entry'));row.append(top);
         if(m.sentInGames>0){const numbers=el('div','analytics-match-mon-metrics'),health=(key,known)=>m[key]==null||!Number.isFinite(m[key])?'N/A':format(m[key],1)+'%'+(known?'':' recorded');
           for(const [label,value] of [['K / D / A',m.kills+' / '+m.deaths+' / '+m.assists],['Damage',format(m.damageDealt,1)+'%'],['HP lost',format(m.damageTaken,1)+'%'],['HP restored',health('damageHealed',m.healingKnown)],['Healing caused',health('healingProvided',m.healingProvidedKnown)]]){const cell=el('div','');cell.append(el('small','muted',label),el('strong','',value));numbers.append(cell);}row.append(numbers);
         }node.append(row);
       }teams.append(node);
     }b.append(teams);
     }],['timeline','Timeline',b=>battleTimeline(b,g)],['damage','Damage & recovery',b=>battleHealth(b,g)],
['sets','Moves & sets',b=>{for(const m of g.pokemon.filter(x=>x.sentInGames>0)){const set=el('section','stat-set-section');set.append(el('h4','',m.species),el('p','stat-set-team',m.franchiseName));moveView(set,{...m,teams:[m.franchiseName]},[g]);const list=el('dl','stat-definition-list');for(const [label,values] of [['Items',m.observedItems],['Abilities observed',m.observedAbilities]])if(values?.length){const entry=el('div');entry.append(el('dt','',label),el('dd','',values.join(', ')));list.append(entry);}if(list.children.length)set.append(list);b.append(set);}}],
['luck','Luck',b=>battleLuck(b,g)],['records','Records',b=>{if(!g.misc){b.append(el('p','muted','No detailed record data.'));return;}metrics(b,[['Turns',g.misc.turns],['Switches',g.misc.switches]]);for(const [name,counters] of Object.entries(g.misc.counters||{}))if(counters.length)reveal(b,name.replace(/([A-Z])/g,' $1'),x=>table(x,['Record','Count'],counters.map(([label,n])=>[label,n])));}]],'overview');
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
     const rows=all.slice();
     if(mode==='search'){
       // Show published roster entries even if they have no replay facts.
       // Existing historical entries remain separate by franchise and form.
       const identities=new Set(all.map(m=>JSON.stringify([m.teams[0],m.formId])));
       for(const t of rosters)for(const mon of t.pokemon||[]){
         const formId=ident(mon.name),key=JSON.stringify([t.franchiseName,formId]);
         if(!identities.has(key)){identities.add(key);rows.push({species:mon.name,formId,teams:[t.franchiseName],points:mon.points,unrecorded:true});}
       }
     }
     const q=controls.query?.value.toLowerCase()||'',type=controls.type?.value||'all';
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
     const dmg=(m,key)=>key==='dpg'?format(m.dpg,1):metricKnown(m,key)?format(m[key],1):metricRecorded(m,key)?format(m[key],1)+' recorded (partial)':'N/A';
     if(mode==='damage'){headers=['#',...baseHeaders,'Selected stat','Total','Direct','Indirect','Own HP restored (%)','Healing caused (%)','Kills','Kills/game','Assists','Fallen','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),dmg(m,sortKey),dmg(m,'damageDealt'),dmg(m,'directDamage'),dmg(m,'indirectDamage'),dmg(m,'damageHealed'),dmg(m,'healingProvided'),m.kills,format(m.kpg,2),m.assists,m.deaths,m.games];}
     else if(mode==='assists'){headers=['#',...baseHeaders,'Assists','Kills','Damage inflicted','Own HP lost','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),m.assists,m.kills,format(m.damageDealt,1),format(m.damageTaken,1),m.games];}
     else if(mode==='golden'){headers=['#',...baseHeaders,'K − D','Kills','Assists','Fallen','Games'];values=(m,i)=>[i+1,name(m),m.teams.join(', '),(m.diff>0?'+':'')+m.diff,m.kills,m.assists,m.deaths,m.games];}
     else{headers=[...baseHeaders,'Luck rank','Damage inflicted','Own HP lost','Kills','Kills/game','Assists','Fallen','Apps','Sent in','Entries','Avg dmg/game'];values=m=>[name(m),m.teams.join(', '),...(m.unrecorded?Array(11).fill('N/A'):[luckRanks.get(JSON.stringify([m.teams[0],m.formId]))??'N/A',format(m.damageDealt,1),format(m.damageTaken,1),m.kills,format(m.kpg,2),m.assists,m.deaths,m.games,m.sentInGames,m.sentOut,format(m.dpg,1)])];}
     if(mode==='search'){
       result.append(el('p','small muted','Published roster entries without recorded performance remain searchable. N/A is not a zero result.'));
       const directory=el('div','analytics-pokemon-directory');
       for(const m of filtered){const tile=tint(btn('',()=>profile(m,selection),'analytics-directory-card'),m.teams),copy=el('div');
         copy.append(el('strong','',m.species),el('small','muted',m.teams.join(', ')),el('small','muted',m.unrecorded?'No recorded performance':m.games+' brought · '+m.sentInGames+' entered'));
         tile.append(icon('taken',m.species),copy);if(!m.unrecorded)tile.append(el('strong','analytics-directory-kda',m.kills+' / '+m.deaths+' / '+m.assists));directory.append(tile);
       }
       if(!filtered.length)childrenEmpty(directory,'No matching Pokémon','');result.append(directory);reveal(result,'Full sortable statistics',b=>table(b,headers,filtered.map(values)));
     }else{const valid=filtered.filter(m=>metricKnown(m,sortKey)),partial=incompletePerformance(filtered,sortKey);result.append(el('p','stat-rank-hint','Select any Pokémon to open its analysis. Bars compare positive scores with the leader.'));rankRows(result,valid,sortKey,selection,m=>sortKey==='diff'?((m.diff>0?'+':'')+m.diff):mode==='damage'?dmg(m,sortKey)+'%':m.assists);if(partial.length){result.append(el('h3','','Incomplete records (not ranked)'),el('p','stat-status-note','These Pokémon remain visible. Recorded subtotals are not complete season totals and are not ranked against complete records. N/A means no comparable total is available.'));table(result,['Pokémon','Franchise','Games','Recorded subtotal','Coverage'],partial.map(m=>[name(m),m.teams.join(', '),m.games,metricRecorded(m,sortKey)?format(m[sortKey],1)+'%':'N/A','Partial or unavailable']));}reveal(result,'Full sortable statistics',b=>table(b,headers,filtered.map(values)));}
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
     table(result,['#','Name','Recorded points','Crits landed','Attacks dodged','Battles','Point contributions'],rows.map((m,i)=>[i+1,name(m),format(m.score,2),numeric(m.crits),numeric(m.dodges),m.games,pointsDetail(m)]));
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
   const result=section(parent,'Damage & Recovery','How HP was lost and restored across the selected battles.');
   const model=healthOverview(games),overview=el('div','health-overview');
   const hp=x=>format(x/100,1);
   const coverage=el('p','small muted health-overview-coverage',model.covered+' of '+model.selected+' replays have health tracking'+(model.partial?' · Incomplete records':'')+' · Values in full HP bars (100% = one bar).');
   result.append(coverage);
   const column=(key,title,subtitle,rankTitle,rankHint,summary)=>{
     const panel=el('section','health-overview-column');panel.dataset.healthOverview=key;
     const head=el('div','health-overview-head'),total=el('div','health-overview-total');
     head.append(el('h3','',title),el('p','small muted',subtitle));
     total.append(el('strong','',model.covered?hp(summary.total):'—'),el('small','muted','HP bars'));
     panel.append(head,total);
     const breakdown=el('div','health-overview-breakdown');
     breakdown.append(el('h4','','How it happened'));
     if(!summary.categories.length)breakdown.append(el('p','small muted','No recorded changes.'));
     for(const c of summary.categories){
       const row=el('div','health-overview-category'),label=el('div','health-overview-category-label'),track=el('div','health-overview-track'),fill=el('span');
       const share=summary.total>0?c.amount/summary.total*100:0;
       label.append(el('span','',c.label),el('strong','',hp(c.amount)),el('small','muted',format(share)+'%'));
       fill.style.width=Math.max(0,Math.min(100,share))+'%';track.append(fill);row.append(label,track);breakdown.append(row);
     }
     panel.append(breakdown);
     const ranks=el('div','health-overview-leaders');
     ranks.append(el('h4','',rankTitle),el('p','small muted',rankHint));
     if(!summary.ranked.length)ranks.append(el('p','small muted','No verified Pokémon to rank.'));
     for(const [i,m] of summary.ranked.slice(0,5).entries()){
       const row=el('div','health-overview-leader'),identity=el('div','health-overview-identity');
       identity.append(monLabel(m,()=>profile(m,games)),el('small','muted',m.teams[0]));
       row.append(el('small','muted',String(i+1)),identity,el('strong','',hp(m.amount)));ranks.append(row);
     }
     if(summary.unassigned>0)ranks.append(el('p','small muted health-overview-unassigned',hp(summary.unassigned)+' HP bars with unverified '+(key==='damage'?'source':'recipient')+' identity; not ranked.'));
     panel.append(ranks);overview.append(panel);
   };
   column('damage','Damage','Total actual HP lost','Largest recorded damage sources','Includes verified self-inflicted losses; not KO credit.',model.damage);
   column('recovery','Recovery','Total actual HP restored','Most HP recovered','Ranked by the Pokémon receiving healing.',model.recovery);
   result.append(overview);
   if(model.redistributed>0)result.append(el('p','small muted health-overview-coverage',hp(model.redistributed)+' HP bars of absolute redistribution changes are recorded separately, not counted as damage or recovery.'));
   const explorer=reveal(result,'Explore individual effects, Pokémon and interactions',body=>flowExplorer(body));
   explorer.classList.add('health-overview-explorer');explorer.dataset.healthExplorer='true';
   parent.append(result);
 }
 function flowExplorer(parent){
   const result=section(parent,'Health change explorer','Inspect effects, source and recipient attribution, and individual interactions.');
   state.controls=state.controls||{};
   const saved=state.controls['hp-flow-v2']||(state.controls['hp-flow-v2']={direction:'damage',category:'all',group:'effect'});
   const tabs=el('div','stat-story-controls health-flow-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Health change');
   const options=[['damage','Damage'],['healing','Recovery'],['redistribution','HP redistribution']];
   for(const [key,label] of options){const b=btn(label,()=>{saved.direction=key;saved.category='all';paint();},'stat-story-filter');b.dataset.healthDirection=key;tabs.append(b);}
   parent.append(tabs,result);
   function paint(){
     const selection=games,covered=selection.filter(g=>g.hpFlow),direction=saved.direction,group=saved.group;
     const allRows=covered.flatMap(g=>g.hpFlow.rows||[]).filter(x=>direction==='redistribution'?x.category==='HP redistribution':x.direction===direction&&x.category!=='HP redistribution');
     const available=new Set(allRows.map(x=>x.category));
     if(saved.category!=='all'&&!available.has(saved.category))saved.category='all';
     const category=saved.category,rows=allRows.filter(x=>category==='all'||x.category===category);
     for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.healthDirection===direction));
     const partial=covered.length!==selection.length||covered.some(g=>g.hpFlow.unknownEvents>0||g.hpFlow.limited||g.unresolvedRosterForms);
     const unit=direction==='redistribution'?'HP redistributed (absolute changes)':direction==='damage'?'HP lost':'HP restored';
     const total=rows.reduce((n,x)=>n+numeric(x.amount),0),events=rows.reduce((n,x)=>n+numeric(x.events),0),allTotal=allRows.reduce((n,x)=>n+numeric(x.amount),0);
     const hp=x=>format(x,1)+'%';
     result.replaceChildren();
     const summary=el('div','analytics-flow-summary');
     for(const [label,value,hint] of [[unit,covered.length?hp(total):'N/A','Recorded total'],['Unassigned source',covered.length?hp(rows.filter(x=>!x.sourceFormId||!x.sourceTeam).reduce((n,x)=>n+numeric(x.amount),0)):'N/A','Source not verified'],['Recorded events',covered.length?format(events):'N/A','Number of health changes'],['Replay coverage',covered.length+' / '+selection.length,partial?'Incomplete records':'Replays with health tracking']]){
       const tile=el('div','analytics-flow-metric');tile.append(el('small','muted',label),el('strong','',value),el('small','muted',hint));summary.append(tile);
     }
     result.append(summary,el('p','small muted',partial?'Showing recorded amounts only; some health changes or replays are missing. Missing records are not counted as zero.':'Showing recorded amounts. These are actual HP changes, not KO or assist credit.'));
     const info=el('details','analytics-flow-info');info.append(el('summary','','About these statistics'),el('p','small muted','100% is one full health bar. Totals combine actual changes across multiple Pokémon and battles, not a single Pokémon’s maximum HP. Unused healing and overkill are not counted. HP redistribution is separate: gains and losses are absolute recorded changes, not damage or healing.'));result.append(info);
     const breakdown=new Map(),totals=new Map(),categoryTotals=new Map();
     for(const x of rows){
       const source=flowName(x,'source'),target=flowName(x,'target');
       const verified=!!x.sourceFormId&&!!x.sourceTeam;
       const label=group==='source'?(verified?source+' · '+x.sourceTeam:'Unassigned source'):group==='target'?target+(x.targetTeam?' · '+x.targetTeam:''):x.effect+(direction==='redistribution'?' · '+(x.direction==='healing'?'HP gained':'HP lost'):'');
       const rankKey=JSON.stringify(group==='source'?(verified?[x.sourceFormId,x.sourceTeam]:['unassigned']):group==='target'?[flowForm(x,'target'),x.targetTeam,x.target]:[x.category,x.effect,direction==='redistribution'?x.direction:null]);
       const k=JSON.stringify([x.direction,x.category,x.effect,x.source,x.sourceTeam,flowForm(x,'source'),x.target,x.targetTeam,flowForm(x,'target')]);const r=breakdown.get(k)||{...x,amount:0,events:0,rankLabel:label,rankKey};r.amount+=numeric(x.amount);r.events+=numeric(x.events);breakdown.set(k,r);
       const row=totals.get(rankKey)||{key:rankKey,label,amount:0,events:0};row.amount+=numeric(x.amount);row.events+=numeric(x.events);totals.set(rankKey,row);
     }
     for(const x of allRows){const c=categoryTotals.get(x.category)||{label:x.category,amount:0,events:0};c.amount+=numeric(x.amount);c.events+=numeric(x.events);categoryTotals.set(x.category,c);}
     const ranked=[...totals.values()].sort((a,b)=>b.amount-a.amount||a.label.localeCompare(b.label)),details=[...breakdown.values()].sort((a,b)=>b.amount-a.amount);
     const dashboard=el('div','analytics-flow-dashboard'),categoriesPanel=el('section','analytics-flow-panel'),ranking=el('section','analytics-flow-panel');
     categoriesPanel.append(el('h3','','Breakdown'),el('p','small muted','Select a category to narrow the ranking. Shares always refer to the full selected health-change type.'));
     const all=btn('All categories',()=>{saved.category='all';paint();},'stat-story-filter health-flow-all');all.setAttribute('aria-pressed',String(category==='all'));categoriesPanel.append(all);
     const categoryRows=[...categoryTotals.values()].sort((a,b)=>b.amount-a.amount||a.label.localeCompare(b.label));
     for(const c of categoryRows){
       const button=btn('',()=>{saved.category=category===c.label?'all':c.label;paint();},'analytics-flow-category');button.setAttribute('aria-pressed',String(category===c.label));
       const top=el('div','analytics-flow-row-label'),bar=el('div','analytics-flow-track'),fill=el('span');fill.style.width=(allTotal>0?Math.min(100,c.amount/allTotal*100):0)+'%';bar.append(fill);
       top.append(el('strong','',c.label),el('strong','',allTotal>0?format(c.amount/allTotal*100,1)+'%':'0%'));button.append(top,bar,el('small','muted',hp(c.amount)+' · '+format(c.events)+' events'));categoriesPanel.append(button);
     }
     if(!categoryRows.length)childrenEmpty(categoriesPanel,'No recorded health changes','');
     ranking.append(el('h3','',category==='all'?'Rankings':category+' rankings'));
     const grouping=el('div','stat-story-controls health-flow-group');grouping.setAttribute('role','group');grouping.setAttribute('aria-label','Rank by');
     for(const [key,label] of [['effect','Effect'],['source','Source Pokémon'],['target','Recipient Pokémon']]){const b=btn(label,()=>{saved.group=key;paint();},'stat-story-filter');b.setAttribute('aria-pressed',String(group===key));grouping.append(b);}
     ranking.append(grouping,el('p','small muted',group==='source'?'Only verified Pokémon are named as sources; other changes remain unassigned.':'Select a row to see the recorded interactions.'));
     const drill=el('div','analytics-flow-drill'),rankList=el('div','analytics-flow-rank-list');
     let active=null;
     const showDetail=key=>{
       active=key;for(const b of rankList.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.flowKey===key));
       drill.replaceChildren();if(key===null){drill.hidden=true;return;}drill.hidden=false;
       const matches=details.filter(x=>x.rankKey===key),head=el('div','analytics-flow-drill-head');head.append(el('h4','',ranked.find(x=>x.key===key)?.label||'Recorded interactions'),btn('Close',()=>showDetail(null),'small-button'));drill.append(head);
       for(const x of matches.slice(0,10)){const item=el('div','analytics-flow-interaction'),source=el('div'),target=el('div'),value=el('div');
         if(x.source)source.append(icon('taken',x.source));source.append(el('strong','',flowName(x,'source')),el('small','muted',x.sourceTeam||'Unassigned'));
         if(x.target)target.append(icon('taken',x.target));target.append(el('strong','',flowName(x,'target')),el('small','muted',x.targetTeam||'Unassigned'));
         value.append(el('strong','',hp(x.amount)),el('small','muted',x.effect+(direction==='redistribution'?' · '+(x.direction==='healing'?'HP gained':'HP lost'):'')+' · '+format(x.events)+' events'));item.append(source,el('span','muted','→'),target,value);drill.append(item);
       }
       if(matches.length>10)reveal(drill,'All '+matches.length+' interactions',b=>detailTable(b,matches));
     };
     for(const [i,x] of ranked.slice(0,10).entries()){
       const b=btn('',()=>showDetail(active===x.key?null:x.key),'analytics-flow-rank');b.dataset.flowKey=x.key;b.setAttribute('aria-pressed','false');
       const top=el('div','analytics-flow-row-label'),bar=el('div','analytics-flow-track'),fill=el('span');fill.style.width=(ranked[0]?.amount>0?Math.min(100,x.amount/ranked[0].amount*100):0)+'%';bar.append(fill);
       const label=el('span','analytics-flow-rank-name');label.append(el('small','muted',String(i+1)),el('strong','',x.label));top.append(label,el('strong','',hp(x.amount)));b.append(top,bar,el('small','muted',format(x.events)+' events · '+(x.events>0?hp(x.amount/x.events)+' per event':'No event count')));rankList.append(b);
     }
     ranking.append(rankList);if(!ranked.length)childrenEmpty(ranking,'No recorded results','');dashboard.append(categoriesPanel,ranking);result.append(dashboard,drill);drill.hidden=true;
     function detailTable(parent,items){table(parent,['Category','Effect','Source','Recipient','HP (%)','Events'],items.map(x=>[x.category,x.effect+(direction==='redistribution'?' · '+(x.direction==='healing'?'HP gained':'HP lost'):''),flowName(x,'source')+(x.sourceTeam?' · '+x.sourceTeam:''),flowName(x,'target')+(x.targetTeam?' · '+x.targetTeam:''),format(x.amount,1),x.events]));}
     reveal(result,'Full ranking · '+ranked.length+' records',b=>table(b,['#','Record',unit+' (%)','Events'],ranked.map((x,i)=>[i+1,x.label,format(x.amount,1),x.events])));
     reveal(result,'Full Pokémon breakdown · '+details.length+' interactions',b=>{const search=el('input'),list=el('div');search.type='search';search.placeholder='Filter Pokémon, effect or franchise';search.setAttribute('aria-label','Filter Pokémon health breakdown');const paint=()=>{const q=search.value.trim().toLowerCase();list.replaceChildren();detailTable(list,details.filter(x=>[x.category,x.effect,x.source,x.sourceTeam,x.target,x.targetTeam].join(' ').toLowerCase().includes(q)));};search.addEventListener('input',paint);b.append(search,list);paint();});
     if(direction==='damage'&&(category==='all'||category==='HP expenditure')){
       const measured=covered.filter(g=>Array.isArray(g.hpFlow.substituteHits)),hits=new Map();
       for(const g of measured)for(const x of g.hpFlow.substituteHits){const k=JSON.stringify([x.move,x.source,x.sourceTeam,x.target,x.targetTeam]),r=hits.get(k)||{...x,hits:0,breaks:0};r.hits+=x.hits;r.breaks+=x.breaks;hits.set(k,r);}
       reveal(result,'Substitute hits',b=>{b.append(el('p','muted small',measured.length+' of '+selection.length+' replays contain substitute-hit tracking. Counts only; the log does not reliably reveal HP absorbed. Not included in damage totals.'));
       const label=(species,team)=>species?append(el('span','mon-name'),icon('taken',species),el('span','',species+(team?' · '+team:''))):'Unknown';
       table(b,['Move','Attacker','Substitute owner','Hits','Breaks'],[...hits.values()].sort((a,b)=>b.hits-a.hits).map(x=>[x.move,label(x.source,x.sourceTeam),label(x.target,x.targetTeam),x.hits,x.breaks]));});
     }
   }
   paint();
 }
 function utilisation(parent,roster,selection){
   const u=rosterUtilisation(selection,roster),section=el('section','analytics-utilisation');
   section.append(el('h3','','Roster utilisation'),el('p','small muted',u.included+' of '+u.teamBattles+' recorded franchise battles have scoped lineup evidence; '+u.complete+' complete team previews. Current roster compared with historical franchise appearances. Ownership at every fixture is not established, so no season-wide bring rate is assumed.'));
   const list=el('div','analytics-utilisation-grid');
   for(const m of u.rows){
     const tile=el('article','analytics-utilisation-card'),identity=monLabel({...m,teams:[roster.franchiseName]},()=>profile({...m,teams:[roster.franchiseName]},selection));tile.append(identity);
     if(m.ambiguous)tile.append(el('p','small muted','Ambiguous roster form; attribution unavailable.'));
     else if(!m.record)tile.append(el('p','small muted',u.included?'No attributed appearance in the included sample.':'Lineup evidence unavailable.'));
     else{const line=el('div','analytics-utilisation-metrics');for(const [label,value] of [['Brought',m.record.brought],['Entered',m.record.entered],['Brought, no recorded entry',m.record.noEntry]]){const cell=el('div');cell.append(el('strong','',String(value)),el('small','muted',label));line.append(cell);}tile.append(line);}
     list.append(tile);
   }
   section.append(list);parent.append(section);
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
     const value=(m,k,d=0)=>m.stats?format(m.stats[k],d):'N/A';
     result.append(el('h3','',selected.franchiseName));utilisation(result,selected,selection);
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
   const result=section(parent,'Battle history','Browse completed games and open the match summary.');
   const teams=[...new Set(games.flatMap(g=>g.teams))].sort();
   const controls=fields(parent,[['query','Search battles'],['week','Week',weekOptions],['team','Franchise',[['all','All franchises'],...teams.map(t=>[t,t])]],['result','Result',[['all','All results'],['known','Completed'],['unknown','Unknown']]]],'replays');parent.append(result);
   watch(controls,()=>{const q=controls.query.value.toLowerCase(),rows=scoped(controls.week.value).filter(g=>(controls.team.value==='all'||g.teams.includes(controls.team.value))&&(controls.result.value==='all'||(controls.result.value==='known')===!!g.winner)&&[g.id,g.format,...g.teams,...(g.coaches||[]),...(g.battleView?.pokemon||g.pokemon).map(m=>m.species)].join(' ').toLowerCase().includes(q)).reverse();result.replaceChildren();
     const desktop=el('div','stat-replay-desktop'),mobile=el('div','stat-replay-mobile');
     table(desktop,['Week','Matchup','Result','Analysis','Replay'],rows.map(g=>{const match=el('div','stat-match-name');match.append(el('strong','',g.teams.join(' vs ')));if(g.coaches?.some(Boolean))match.append(el('small','muted',g.coaches.map((c,i)=>c||g.teams[i]).join(' vs ')));return [weekName(g.week),match,winnerLabel(g),btn('Analyse',()=>summary(g)),replayLink(g)];}));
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
     if(roster)utilisation(body,roster,selected);
     if(roster)reveal(body,'Current roster',b=>table(b,['Pokémon','Points'],roster.pokemon.map(m=>[monLabel({species:m.name,teams:[team]},()=>profile({species:m.name,formId:ident(m.name),teams:[team]},selected)),m.points??'N/A'])));
     reveal(body,'Battle history',b=>table(b,['Week','Matchup','Result','Analysis'],selected.map(g=>[g.week,g.teams.join(' vs '),winnerLabel(g),btn('Analyse',()=>summary(g))])),true);
   });
 }
 const boardOptions=[['golden','Golden Fist'],['damage','Damage Leaderboard'],['assists','Assist Leaderboard'],['luck','Luckiest'],['misc','Misc'],['hp-flow','Damage & Recovery'],['search','Pokémon Search'],['overview','League Overview'],['franchise','Franchise Stats']];
 const boardGroups={leaderboards:['search','golden','damage','assists','hp-flow'],teams:['overview','franchise'],records:['misc','luck']};
 const boardRoute=key=>Object.keys(boardGroups).find(k=>boardGroups[k].includes(key))||'leaderboards';
 function openBoard(key,metric){
   const route=boardRoute(key);state.controls=state.controls||{};state.controls['boards-'+route]={board:key};
   if(metric)state.controls.damage={...(state.controls.damage||{}),damage:metric};
   root.querySelector('[data-stat-board="'+key+'"]')?.click();
   root.querySelector('[data-section="'+route+'"]')?.click();
 }
 function hub(parent){
   const header=el('div','stat-season-heading'),title=el('div');title.append(el('small','muted','SEASON OVERVIEW'),el('h2','','The league in numbers'));header.append(title);parent.append(header);
   const controls=fields(parent,[['week','Show',weekOptions]],'analytics-overview');
   const body=el('div','analytics-overview-body');parent.append(body);
   watch(controls,()=>{
     const selection=scoped(controls.week.value),all=aggregate(selection),isSeason=controls.week.value==='all';
     body.replaceChildren();
     const counts=el('div','analytics-overview-metrics');
     const scopeLabel=isSeason?'Recorded season':'Recorded '+weekName(controls.week.value).toLowerCase();
     const total=key=>all.reduce((n,m)=>n+m[key],0),hasRecovery=all.some(m=>m.healingRecordedGames>0);
     for(const [label,value,hp,known] of [['Total damage',total('damageDealt'),true,true],['Total assists',total('assists'),false,true],['Total recovery',total('damageHealed'),true,hasRecovery||selection.length===0],['Total kills',total('kills'),false,true]]){
       const tile=el('div','analytics-overview-metric');tile.append(el('small','muted',label),el('strong','',detail&&known?format(value,hp?1:0)+(hp?'%':''):'N/A'));counts.append(tile);
     }
     body.append(counts,el('p','small muted',scopeLabel+' totals · '+selection.length+' battles. Damage is credited damage; recovery is HP actually regained.'+(sourceIncomplete||all.some(m=>!m.healingKnown)?' Some records are incomplete.':'')));
     const awards=[
       {title:'Golden Fist',description:'Kill differential',rows:rankedPerformance(selection,'diff'),key:'golden',value:m=>(m.diff>0?'+':'')+m.diff},
       {title:'Damage leader',description:'Credited damage',rows:rankedPerformance(selection,'damageDealt'),key:'damage',metric:'damageDealt',value:m=>format(m.damageDealt,1)+'%'},
       {title:'Recovery leader',description:'Healing caused (self + others)',rows:rankedPerformance(selection,'healingProvided'),key:'damage',metric:'healingProvided',value:m=>format(m.healingProvided,1)+'%'},
       {title:'Assist leader',description:'Credited assists',rows:rankedPerformance(selection,'assists'),key:'assists',value:m=>format(m.assists)}
     ];
     const live=el('section','dv-scope dv-live'),deck=el('div','analytics-leader-grid dv-grid');live.append(el('h3','dv-page-title',isSeason?'Season leaders':weekName(controls.week.value)+' leaders'),deck);body.append(live);
     const component=window.SBL?.laminaDesignComponents;
     for(const a of awards){
       const rows=a.rows.slice(0,3).map(m=>[m.species,m.teams.join(', '),a.value(m),m.games+' brought · '+m.sentInGames+' entered',m]);
       const group={title:a.title,description:a.description,signed:a.key==='golden',rows};
       if(!component){deck.append(el('p','muted','Leaderboard display unavailable. Refresh the page.'));break;}
       deck.append(component.leaderboard(group,null,{
         onProfile:row=>profile(row[4],selection),
         onLeaderboard:()=>openBoard(a.key,a.metric),
         teamColor:team=>colours.get(team),
         spriteFor:(name,cls='')=>{const node=el('span','dv-sprite '+cls);node.append(icon('taken',name));return node;},
         linkLabel:'Full season leaderboard'
       }));
     }
     const lower=el('div','stat-hub-lower'),recent=el('section','stat-hub-records');recent.append(el('h3','','Recent battles'));
     for(const g of [...selection].sort((a,b)=>b.week.localeCompare(a.week,undefined,{numeric:true})||b.uploadtime-a.uploadtime||b.id.localeCompare(a.id)).slice(0,6)){
       const row=el('div','stat-pulse-record'),copy=el('div');copy.append(el('small','muted',weekName(g.week)),btn(g.teams.join(' vs '),()=>summary(g),'stat-text-action'));row.append(copy,el('small','muted',winnerLabel(g)));recent.append(row);
     }
     if(!selection.length)recent.append(el('p','small muted','No attributed battles in this sample.'));
     recent.append(btn('All battles →',()=>root.querySelector('[data-section="replays"]')?.click(),'small-button stat-hub-link'));lower.append(recent);
     const records=el('section','stat-hub-records');records.append(el('h3','','Recorded highlights'));
     for(const [name,label,unit] of [['Longest Battle (Turns)','Longest battle','turns'],['Most Switches in a Battle','Most switches','switches'],['Most Spammy Pokémon','Most repeated move','uses']]){
       const best=rankMisc(selection,definitions.find(d=>d[1]===name))[0];if(!best)continue;
       const g=selection.find(x=>x.id===best.id),row=el('div','stat-pulse-record'),copy=el('div'),value=el('div');copy.append(el('small','muted',label),g?btn(best.label,()=>summary(g),'stat-text-action'):el('strong','',best.label));value.append(el('strong','',String(best.value)),el('small','muted',unit));row.append(copy,value);records.append(row);
     }
     if(records.children.length===1)records.append(el('p','small muted','No highlights recorded in this sample.'));
     records.append(btn('More season records →',()=>openBoard('misc'),'small-button stat-hub-link'));lower.append(records);body.append(lower);
   });
 }
 function leaderboardHub(parent,route){
   parent.classList.add('stat-board-shell');
   const allowed=boardGroups[route],nav=el('nav','analytics-board-tabs'),content=el('div','stat-board-content'),buttons=new Map();
   nav.setAttribute('aria-label','Statistics views');
   state.controls=state.controls||{};const key='boards-'+route;
   function choose(k){
     if(!allowed.includes(k))return;
     state.controls[key]={board:k};
     for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===k));
     content.replaceChildren();
     if(['golden','damage','assists','search'].includes(k))performance(content,k);else if(k==='luck')luckBoard(content);else if(k==='misc')miscBoard(content);else if(k==='hp-flow')flowBoard(content);else if(k==='overview')overview(content);else franchise(content);
   }
   for(const id of allowed){const label=boardOptions.find(x=>x[0]===id)[1],button=btn(label,()=>choose(id),'section-tab');button.dataset.statBoard=id;buttons.set(id,button);nav.append(button);}
   parent.append(nav,content);choose(allowed.includes(state.controls[key]?.board)?state.controls[key].board:allowed[0]);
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
         panel.append(pair,track,el('p','small muted',(odds.early?'Early-season estimate · ':'')+odds.homeGames+' vs '+odds.awayGames+' prior '+(odds.model==='elo-coach-v1'?'coach games':'franchise games')+(odds.partial?' · Some results are unverified':'')+'.'));
         const about=el('details','fixture-odds-about');about.append(el('summary','small muted','How are these calculated?'),el('p','small muted',(odds.model==='elo-coach-v1'?'Ratings follow the current coaches, using approved historical games and verified earlier fixture results.':'Ratings follow franchises using verified earlier fixture results.')+' Decimal odds are the inverse of the displayed estimated win chance. Not calibrated, not a roster matchup prediction, and no real betting.'));panel.append(about);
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
 if(sourceIncomplete)root.append(el('p','stat-coverage-inline','Some statistics are based on incomplete replay records.'));
 if(diagnostics()&&(sourceIncomplete||p?.excludedNonFixtureReplays||p?.excludedLegacyOnlyReplays||p?.observedTimingRecoveries)){
   const info=el('details','stat-coverage analytics-coverage-compact');info.append(el('summary','','Admin: replay and roster diagnostics'));
   if(p?.excludedNonFixtureReplays||p?.excludedLegacyOnlyReplays)info.append(el('p','small muted',(p.excludedNonFixtureReplays||0)+' non-fixture or ambiguous replays excluded; '+(p.excludedLegacyOnlyReplays||0)+' legacy-only replays await reconciliation.'));
   if(p?.observedTimingRecoveries)info.append(el('p','small muted',p.observedTimingRecoveries+' player appearances credited from verified fixture replays and documented roster identities; exact transaction timing remains unverified.'));
   if(unresolvedForms)info.append(el('p','small muted','Some Pokémon statistics could not be matched to the historical roster. Full recorded lineups remain available in battle analysis.'));
   if(sourceIncomplete)info.append(el('p','small muted',!detail?'Detailed replay data is unavailable.':games.length+' attributed battles; '+detail.excluded+' excluded due to unreadable or unresolved records.'+(detail.limited?' Detailed views limited to '+detail.limit+' games.':'')+(p.partialSideRosters?' Some submitted rosters are missing.':'')));
   root.append(info);
 }
 const tabs=[['hub','Overview'],['leaderboards','Pokémon'],['teams','Teams'],['replays','Battles'],['records','Records']];
 const previous=state.tab;let initial=previous;
 if(boardOptions.some(x=>x[0]===previous)){initial=boardRoute(previous);state.controls=state.controls||{};state.controls['boards-'+initial]={board:previous};}
 if(!state.controls?.['boards-leaderboards']&&state.controls?.['leaderboard-hub']?.board){const k=state.controls['leaderboard-hub'].board;if(boardOptions.some(x=>x[0]===k))state.controls['boards-'+boardRoute(k)]={board:k};}
 pageTabs(root,tabs,initial,(body,key)=>{if(key==='hub')hub(body);else if(key==='replays')replays(body);else leaderboardHub(body,key);});
 root.addEventListener('click',e=>{if(!e.target.closest('.section-tab,.stat-hub-link'))return;const bar=root.querySelector('.section-tabs');if(bar&&bar.getBoundingClientRect().top<140)bar.scrollIntoView({block:'start',behavior:'instant'});});
}
window.LaminaStatsUI={healthOverview,render,profileHistory,profileScouting,battleSourceGroups,rosterUtilisation,aggregate,aggregateLuck,rankMisc,definitions,observedMoves,relatedFlow,rankedPerformance,incompletePerformance,metricKnown,metricRecorded,luckComponents,healingBreakdown,luckGroups,comparableSeasonLuck,luckBattleSides,fixtureGame,crestNames,fixtureOdds,timelineTurns,battleHealthGroups,observedRecovery,createAnalysis:(data,u)=>render(null,data,u,{analysisOnly:true})};
})();
