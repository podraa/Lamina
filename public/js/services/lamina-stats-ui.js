/* Original Stats categories, rendered from the scoped D1 detail projection.
 * Each tab owns its controls and DOM; no network calls when changing scope. */
(()=>{
'use strict';
const numeric=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
// Keep in sync with worker/lamina-form-identity.mjs (parity tested).
// Exact, explicitly supported spelling aliases shared by league ownership,
// replay facts and Discord. No fuzzy matching or learnset-based equivalence.
const normalizeForm=x=>String(x??'').trim().normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
function exactFormId(name){
 let id=normalizeForm(name).replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m')
   .replace(/[.:_]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
 const regional=id.match(/^(alolan|galarian|hisuian|paldean)-(.+)$/);
 if(regional){const suffix={alolan:'alola',galarian:'galar',hisuian:'hisui',paldean:'paldea'}[regional[1]];if(!regional[2].endsWith('-'+suffix))id=regional[2]+'-'+suffix;}
 const pre=id.match(/^mega-(.+?)(?:-([xyz]))?$/);
 if(pre)id=pre[1]+'-mega'+(pre[2]?'-'+pre[2]:'');
 const primal=id.match(/^primal-(kyogre|groudon)$/);
 if(primal)id=primal[1]+'-primal';
 const ending=id.match(/^(.+)-mega([xyz])$/);
 if(ending)id=ending[1]+'-mega-'+ending[2];
 // Whitelisted regional shorthand only, not arbitrary one-letter form names.
 id=id.replace(/^(darmanitan|slowbro|slowking|weezing|rapidash|moltres|articuno|zapdos|corsola|farfetchd|meowth|stunfisk|yamask|mr-?mime|zigzagoon|linoone|darumaka|ponyta)-g$/,'$1-galar')
 .replace(/^(qwilfish|samurott|typhlosion|decidueye|zoroark|zorua|braviary|lilligant|avalugg|goodra|sliggoo|growlithe|arcanine|voltorb|electrode|sneasel)-h$/,'$1-hisui')
 .replace(/^(raichu|ninetales|vulpix|sandslash|sandshrew|muk|grimer|marowak|exeggutor|persian|meowth|geodude|graveler|golem|rattata|raticate|diglett|dugtrio)-a$/,'$1-alola');
 if(/^(?:squawkabilly-?b|squawkabilly-?blue(?:-?plumage)?)$/.test(id))return 'squawkabilly-blue';
 if(/^squawkabilly-?green(?:-?plumage)?$/.test(id))return 'squawkabilly';
 const plumage=id.match(/^squawkabilly-?(yellow|white)(?:-?plumage)?$/);if(plumage)return 'squawkabilly-'+plumage[1];
 return id;
}
function ident(name){
 const id=exactFormId(name);
 // Existing stats-only cosmetic grouping; retain distinct catalogue rows
 // for the draft/FA board, and never merge competitive forms or Megas.
 if(/^maushold-(?:four|three)$/.test(id))return 'maushold';
 if(/^dudunsparce-(?:two|three)-segment$/.test(id))return 'dudunsparce';
 return id;
}
const base=x=>x.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');
const columns=['games','sentInGames','sentOut','kills','deaths','assists','damageDealt','damageTaken','directDamage','indirectDamage','damageHealed','healingProvided'];
// Use only recorded actual HP changes. Source and recipient rankings are
// alternative views of the same rows, never added together.
function healthOverview(games){
 const covered=games.filter(g=>g.hpFlow),partial=covered.length!==games.length||covered.some(g=>g.hpFlow.unknownEvents>0||g.hpFlow.limited||g.unresolvedRosterForms);
 const rows=covered.flatMap(g=>g.hpFlow.rows||[]).filter(x=>numeric(x.amount)>0);
 const sum=xs=>xs.reduce((n,x)=>n+numeric(x.amount),0);
 const identity=(x,role)=>x[role+'FormId']&&x[role+'Team']&&x[role]?{formId:x[role+'FormId'],species:x[role],teams:[x[role+'Team']]}:null;
 function groups(xs,keyFor,metaFor){
   const map=new Map();for(const x of xs){const key=keyFor(x),r=map.get(key)||{key,...metaFor(x),amount:0,events:0,rows:[]};r.amount+=numeric(x.amount);r.events+=numeric(x.events);r.rows.push(x);map.set(key,r);}
   return [...map.values()].sort((a,b)=>b.amount-a.amount||String(a.label||a.species).localeCompare(String(b.label||b.species))||a.key.localeCompare(b.key));
 }
 function ranks(xs,role,opposingOnly=false){
   const qualifies=x=>!!identity(x,role)&&(!opposingOnly||(x.sourceTeam&&x.targetTeam&&x.sourceTeam!==x.targetTeam));
   const valid=xs.filter(qualifies),excluded=xs.filter(x=>!qualifies(x));
   return {rows:groups(valid,x=>JSON.stringify([x[role+'FormId'],x[role+'Team']]),x=>identity(x,role)),unranked:sum(excluded),unrankedRows:excluded};
 }
 function summarize(direction){
   const xs=rows.filter(x=>x.direction===direction&&x.category!=='HP redistribution');
   return {total:sum(xs),rows:xs,categories:groups(xs,x=>String(x.category||'Unclassified'),x=>({label:x.category||'Unclassified'})),effects:groups(xs,x=>JSON.stringify([x.category,x.effect]),x=>({label:x.effect||'Unknown effect',category:x.category||'Unclassified'})),source:ranks(xs,'source',direction==='damage'),target:ranks(xs,'target')};
 }
 const redistribution=rows.filter(x=>x.category==='HP redistribution');
 return {covered:covered.length,selected:games.length,partial,redistribution,redistributed:sum(redistribution),damage:summarize('damage'),recovery:summarize('healing')};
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
// Each measure has its own coverage. Only entered battles belong to the sample.
const utilityDefinitions={
 completedPivots:{label:'Completed pivots',unit:'',description:'Switches completed by a recorded pivot move.'},
 hazardsSet:{label:'Hazards set',unit:'',description:'Recorded hazard placements on the opposing side, including added layers.'},
 ownHazardTypesCleared:{label:'Hazards removed',unit:'',description:'Own-side hazard types removed by a recorded move, not layers or attempts.'},
 allyHealing:{label:'Ally healing',unit:'%',description:'Actual HP restored to a distinct teammate, in recipient HP percentages.'},
 hazardDamage:{label:'Hazard damage',unit:'%',description:'Recorded opposing HP loss attributed to entry hazards.'},
 statusDamage:{label:'Burn & poison damage',unit:'%',description:'Recorded opposing HP loss attributed to burn or poison.'},
 otherDamage:{label:'Other indirect damage',unit:'%',description:'Recorded opposing HP loss from other attributed indirect effects.'},
 selfHealing:{label:'Self-healing',unit:'%',description:'Actual recovery credited to the same Pokémon as source and recipient.'}
};
function utilitySummary(games,query,key){
 const records=games.flatMap(game=>(game.pokemon||[]).filter(m=>matchMon(m,query)&&m.sentInGames>0).map(m=>({game,metric:m.utility?.[key]})));
 const result={entered:records.length,covered:0,recorded:0,value:0,moves:{},battles:[]};
 for(const {game,metric} of records){if(!metric)continue;if(metric.known)result.covered++;if(metric.known||numeric(metric.value)>0)result.recorded++;
   result.value+=numeric(metric.value);
   if(numeric(metric.value)>0){result.battles.push({game,value:metric.value});for(const [name,value] of Object.entries(metric.moves||{}))result.moves[name]=(result.moves[name]||0)+numeric(value);}
 }
 result.known=result.entered>0&&result.covered===result.entered;return result;
}
function utilityRanks(games,key,min=1){
 return aggregate(games).map(m=>({...m,measurement:utilitySummary(games,m,key)})).filter(m=>m.measurement.known&&m.measurement.entered>=min&&m.measurement.value>0).sort((a,b)=>b.measurement.value-a.measurement.value||a.species.localeCompare(b.species));
}
function teamUtility(games,team,key){
 const records=games.filter(g=>g.teams.includes(team)).map(g=>g.utility?.teams?.find(t=>t.team===team)?.metrics?.[key]);
 return {battles:records.length,covered:records.filter(x=>x?.known).length,value:records.reduce((n,x)=>n+numeric(x?.value),0),unallocated:records.reduce((n,x)=>n+numeric(x?.unallocated),0)};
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
// Cumulative battle records need evidence of an appearance, not a sample-size cutoff.
const hasBattleRecord=m=>m.games>0||m.sentInGames>0;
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
// Keep formats and categories separate; never rank these conditional observations.
function referenceStatusRows(games,mode='team',query=null){
 const result=new Map();
 for(const g of games){
  const ref=g.luckReference;if(ref?.version!==1||ref.verified!==false||ref.rankable!==false||!['standard-gen9','champions-gen9'].includes(ref.profile))continue;
  for(const kind of ['paralysis','confusion']){
   const c=ref.categories?.[kind];if(!c)continue;
   for(const row of (mode==='pokemon'?c.pokemon:c.teams)||[]){
    if(!Number.isSafeInteger(row.checks)||row.checks<=0||!Number.isSafeInteger(row.stopped)||row.stopped<0||row.stopped>row.checks||!Number.isFinite(row.expectedStopped)||row.expectedStopped<0||row.expectedStopped>row.checks)continue;
    if(query&&(row.formId!==query.formId||query.teams?.length&&!query.teams.includes(row.team)))continue;
    const key=JSON.stringify([ref.profile,kind,row.team,mode==='pokemon'?row.formId:null]);
    if(!result.has(key))result.set(key,{profile:ref.profile,kind,team:row.team,formId:row.formId,species:row.species,battles:0,checks:0,stopped:0,expectedStopped:0});
    const v=result.get(key);v.battles++;v.checks+=row.checks;v.stopped+=row.stopped;v.expectedStopped+=row.expectedStopped;
   }
  }
 }
 return [...result.values()].sort((a,b)=>a.profile.localeCompare(b.profile)||a.kind.localeCompare(b.kind)||a.team.localeCompare(b.team)||(a.species||'').localeCompare(b.species||''));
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
 const spiritMark=(node,team)=>window.LaminaSpiritUI?.appendMark(node,rosters.find(t=>t.franchiseName===team)?.spirit)||node;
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
 function analysisTabs(parent,items,initial,primary=null){
   const nav=el('div','stat-analysis-tabs'),content=el('div','stat-analysis-view');const buttons=new Map();
   const select=key=>{const item=items.find(x=>x[0]===key);if(!item)return;for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===key));content.replaceChildren();item[2](content);const scroll=parent.closest('.stat-dialog-body');if(scroll)scroll.scrollTop=0;};
   for(const [key,label] of items){if(primary&&!primary.includes(key))continue;const b=btn(label,()=>select(key),'stat-analysis-tab');b.type='button';buttons.set(key,b);nav.append(b);}parent.append(nav,content);select(items.some(x=>x[0]===initial)?initial:items[0][0]);return select;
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
     const hero=tint(el('div','stat-mon-hero stat-profile-identity'),m.teams),copy=el('div','stat-mon-hero-copy');
     copy.append(el('small','muted',selectedGames===games?(sourceIncomplete?'Recorded season sample':'Season profile'):'Battle / selected games'),el('h3','',m.species),el('span','stat-rank-team',m.teams?.join(', ')||'Pokémon'));if(m.points!=null)copy.append(el('small','muted',m.points+' draft points'));
     const catalogue=el('div','analytics-profile-catalogue');hero.append(icon('taken',m.species),copy,catalogue);body.append(hero);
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
         const base=el('details','stat-profile-base');base.append(el('summary','','Base stats'),stats,el('small','muted','Catalogue base stats, not observed battle stats.'));catalogue.append(types,base);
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
         const strip=el('div','stat-player-strip');for(const [label,value] of [['Brought',row.games],['Entered',row.sentInGames],['KOs',row.kills],['Faints',row.deaths],['Assists',row.assists]]){const cell=el('div');cell.append(el('strong','',String(value)),el('small','muted',label));strip.append(cell);}b.append(strip);
         if(selectedGames===games){
          const chips=el('div','stat-profile-rank-chips'),ranks=[['Damage',rankedPerformance(selectedGames,'damageDealt').filter(x=>x.games>=3&&x.damageDealt>0)],['Assists',rankedPerformance(selectedGames,'assists').filter(x=>x.games>=3&&x.assists>0)],...['completedPivots','hazardsSet','allyHealing'].map(k=>[utilityDefinitions[k].label,utilityRanks(selectedGames,k,3)])];
          for(const [label,rows] of ranks){const rank=rows.findIndex(x=>x.formId===m.formId&&x.teams.includes(m.teams[0]));if(rank>=0&&rank<5&&chips.children.length<3)chips.append(el('span','stat-rank-chip',label+' #'+(rank+1)));}
          if(chips.children.length)b.append(chips);
         }
         const lanes=tint(el('div','analytics-contribution-lanes stat-profile-contributions'),m.teams);
         const damage=hp(row.damageDealt),regained=recoveryValue(row.damageHealed,row.healingKnown,recoveryData.own);
         for(const [title,key,primaryLabel,primaryValue,entries,actionLabel,actionKey] of [
           ['Damage','damage','Credited damage',damage,[['Direct',hp(row.directDamage,row.damageSplitKnown)],['Indirect',hp(row.indirectDamage,row.damageSplitKnown)]],'Damage breakdown','damage'],
           ['Utility','utility','Completed pivots',utilityValue(group,m,'completedPivots'),[['Hazards set',utilityValue(group,m,'hazardsSet')],['Hazards removed',utilityValue(group,m,'ownHazardTypesCleared')]],'Utility evidence','utility'],
           ['Survival','survival','HP regained',regained,[['HP lost',hp(row.damageTaken)],['Self-healing',utilityValue(group,m,'selfHealing')]],'Recovery breakdown','recovery'],
           ['Support','support','Healing to teammates',utilityValue(group,m,'allyHealing'),[['Total healing given',recoveryValue(row.healingProvided,row.healingProvidedKnown,recoveryData.causedTotal)]],'Healing breakdown','recovery']
         ]){
          const lane=el('section','analytics-contribution-lane stat-profile-contribution');lane.dataset.lane=key;
          const head=el('h4','',title),main=el('div','stat-profile-contribution-primary');main.append(el('strong','',primaryValue),el('span','muted',primaryLabel));lane.append(head,main);
          const sub=el('div','stat-profile-contribution-secondary');for(const [label,value] of entries){const entry=el('div','analytics-contribution-row');entry.append(el('small','muted',label),el('strong','',value));sub.append(entry);}lane.append(sub);
          lane.append(btn(actionLabel,()=>{if(actionKey==='utility'){const evidence=b.querySelector('.stat-profile-utility-evidence details, .stat-profile-utility-evidence');if(evidence){if(evidence.tagName==='DETAILS')evidence.open=true;else{const d=evidence.querySelector('details');if(d)d.open=true;}evidence.scrollIntoView({block:'nearest',behavior:'smooth'});}}else choose(actionKey);},'stat-text-action stat-profile-contribution-link'));lanes.append(lane);
         }
         b.append(lanes);
         const evidence=el('div','stat-profile-utility-evidence');reveal(evidence,'Utility evidence',panel=>{for(const key of ['completedPivots','hazardsSet','ownHazardTypesCleared','allyHealing']){panel.append(el('h4','',utilityDefinitions[key].label));utilityEvidencePanel(panel,group,m,key);}});b.append(evidence,el('p','small muted','HP totals use full health bar equivalents (100% = one full bar).'));
         const moves=el('section','stat-insight-card stat-profile-observed-moves');headingFor(moves,'Most seen moves');if(moveData.rows.length){for(const x of moveData.rows.slice(0,4)){const r=el('div','stat-move-row');r.append(el('strong','',x.name),el('small','muted',x.uses+' uses · '+x.games+' battles'));moves.append(r);}}else moves.append(el('p','small muted','No moves recorded.'));moves.append(jump('All observed moves →','moves'));b.append(moves);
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
       ['luck','Luck',b=>{paintReferenceStatus(b,group,'pokemon',m);headingFor(b,'Recorded luck');const rows=group.flatMap(g=>(g.luckPokemon||[]).filter(x=>x.formId===m.formId&&(!m.teams?.length||m.teams.includes(x.team))).map(x=>({g,x})));if(!rows.length){childrenEmpty(b,'No luck records','');return;}
         metrics(b,[['Critical hits landed',rows.reduce((n,r)=>n+numeric(r.x.crits),0)],['Attacks dodged',rows.reduce((n,r)=>n+numeric(r.x.dodges),0)],['Turns lost to paralysis',rows.reduce((n,r)=>n+numeric(r.x.fullParalysis),0)]]);
         b.append(el('p','stat-status-note','Adjusted luck is not yet available.'));readingNote(b,'About recorded luck','Recorded counts are not measures of luck by themselves. Scores from different methods cannot be added together.');
         const methods=luckGroups(group);
         for(const model of methods.groups){const subset=rows.filter(r=>r.g.luckModel===model.id);if(!subset.length)continue;headingFor(b,model.label+' · '+subset.length+' battle records');metrics(b,[['Recorded luck points',format(subset.reduce((n,r)=>n+numeric(r.x.score),0),2)]]);}
         table(b,['Week','Matchup','Scoring method','Recorded points','Crits','Dodges','Full paralysis','Point contributions'],rows.map(({g,x})=>[weekName(g.week),g.teams.join(' vs '),g.luckModel?'Method '+g.luckModel.split('-')[1]:'Unknown',format(x.score,2),x.crits,x.dodges,x.fullParalysis,pointsDetail(x)]));b.append(el('p','small muted','Legacy contributions can include effects on either side. Zero crits or dodges does not imply zero luck points. Component rounding may differ slightly from the total.'));}]
     ],'overview');
   });
 }
 function battleTimeline(parent,g){
 parent.dataset.covenantAnchor='battle-timeline';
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
 function paintReferenceStatus(parent,selection,mode='team',query=null){
  parent.append(el('h3','','Status luck: observed vs expected'),el('p','small muted','Reference estimates for recorded paralysis and confusion checks only. Not a complete luck score or ranking.'));
  const rows=referenceStatusRows(selection,mode,query),coverage=selection.filter(g=>g.luckReference?.version===1).length;
  parent.append(el('p','small muted',coverage+' of '+selection.length+' battles have compatible status evidence.'));
  if(!rows.length){childrenEmpty(parent,'No eligible recorded status checks','Older replays need a compatible parser. No checks is not a zero luck score.');return;}
  const label=p=>p==='champions-gen9'?'Champions':'Standard Gen 9';
  table(parent,[mode==='pokemon'?'Pokémon / team':'Franchise','Format','Status','Checks','Times stopped','Expected stops','Difference'],rows.map(x=>[mode==='pokemon'?x.species+' / '+x.team:x.team,label(x.profile),x.kind==='paralysis'?'Paralysis':'Confusion',x.checks,x.stopped,format(x.expectedStopped,2),format(x.stopped-x.expectedStopped,2)]));
  parent.append(el('p','small muted','Positive difference means more stops than expected; negative means fewer. Unrevealed mechanics, missing checks and historical simulator uncertainty are not resolved by these estimates.'));
 }
 function battleLuck(parent,g){
 paintReferenceStatus(parent,[g]);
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
     choose=analysisTabs(body,[['overview','Summary',b=>{
     const stand=el('div','stat-featured-grid');
     for(const [label,key,suffix] of [['Most KOs','kills',' KOs'],['Most damage','damageDealt','%'],['Most assists','assists',' assists']]){const ranked=g.pokemon.filter(m=>metricKnown(m,key)&&numeric(m[key])>0).sort((a,b)=>numeric(b[key])-numeric(a[key])),m=ranked[0];if(!m)continue;const ties=ranked.filter(x=>numeric(x[key])===numeric(m[key]));const item=tint(el('article','stat-featured-player'),[m.franchiseName]);item.append(el('small','muted',label));const head=el('div','stat-featured-player-head');head.append(monLabel(m,()=>profile({...m,teams:[m.franchiseName]},[g])),el('strong','stat-featured-value',format(m[key],suffix==='%'?1:0)+suffix));item.append(head,el('small','muted',ties.length>1?'Tied with '+ties.slice(1).map(x=>x.species).join(', '):m.franchiseName));stand.append(item);}
     if(stand.children.length)b.append(el('h3','stat-summary-heading','Standout performances'),stand);
     const comparison=el('section','stat-match-comparison');comparison.append(el('h3','stat-summary-heading','Match at a glance'));
     const h=el('div','stat-match-compare-head');for(const team of g.teams){const box=tint(el('div','stat-match-compare-team'),[team]);box.append(el('strong','',team),el('small','muted',g.winner===team?'Winner':g.winner?'Defeated':'Result unknown'));h.append(box);}comparison.append(h);
     const total=(team,key)=>g.pokemon.filter(m=>m.franchiseName===team).reduce((n,m)=>n+numeric(m[key]),0);
     for(const [label,key,suffix] of [['KOs','kills',''],['Faints','deaths',''],['Damage inflicted','damageDealt','%'],['Assists','assists','']]){const row=el('div','stat-match-compare-row');row.append(el('strong','',format(total(g.teams[0],key),suffix?1:0)+suffix),el('span','muted',label),el('strong','',format(total(g.teams[1],key),suffix?1:0)+suffix));comparison.append(row);}
     for(const [label,direction,role] of [['HP lost (recorded)','damage','target'],['HP regained (recorded)','healing','target'],['Healing caused (verified sources)','healing','source']]){
       const row=el('div','stat-match-compare-row'),v=team=>g.hpFlow?format((role==='source'?battleSourceGroups: battleHealthGroups)(g.hpFlow,direction,team).reduce((n,x)=>n+x.amount,0),1)+'%':'N/A';row.append(el('strong','',v(g.teams[0])),el('span','muted',label),el('strong','',v(g.teams[1])));comparison.append(row);
     }
     const links=el('div','stat-summary-links');links.append(jump('Damage & recovery','damage'),jump('Full timeline','timeline'),jump('Observed moves & sets','sets'),jump('Observed luck','luck'),jump('Battle records','records'));comparison.append(links);b.append(comparison);reveal(b,'Utility evidence',panel=>{for(const team of original.teams){panel.append(el('h4','',team));teamUtilityPanel(panel,[original],team);}});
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
     }],['timeline','Timeline',b=>battleTimeline(b,g)],['damage','HP flow',b=>battleHealth(b,g)],
['sets','Moves & sets',b=>{for(const m of g.pokemon.filter(x=>x.sentInGames>0)){const set=el('section','stat-set-section');set.append(el('h4','',m.species),el('p','stat-set-team',m.franchiseName));moveView(set,{...m,teams:[m.franchiseName]},[g]);const list=el('dl','stat-definition-list');for(const [label,values] of [['Items',m.observedItems],['Abilities observed',m.observedAbilities]])if(values?.length){const entry=el('div');entry.append(el('dt','',label),el('dd','',values.join(', ')));list.append(entry);}if(list.children.length)set.append(list);b.append(set);}}],
['luck','Luck',b=>battleLuck(b,g)],['records','Records',b=>{if(!g.misc){b.append(el('p','muted','No detailed record data.'));return;}metrics(b,[['Turns',g.misc.turns],['Switches',g.misc.switches]]);for(const [name,counters] of Object.entries(g.misc.counters||{}))if(counters.length)reveal(b,name.replace(/([A-Z])/g,' $1'),x=>table(x,['Record','Count'],counters.map(([label,n])=>[label,n])));}]],'overview',['overview','timeline','damage']);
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
 const header=el('div','overview-franchise-head'),copy=el('div');copy.append(el('small','muted',t.games>0?'Rank '+t.rank:'Franchise'),spiritMark(el('h3','',t.team),t.team),el('strong','stat-record',t.games>0?t.wins+' – '+t.losses:'No results'));header.append(copy);if(featured)header.append(icon('taken',featured));node.append(header);
 const strip=el('div','overview-roster-strip');for(const mon of (roster?.pokemon||[]).slice().sort((a,b)=>(b.points??-1)-(a.points??-1)).slice(0,5))strip.append(icon('taken',mon.name));node.append(strip);
 const foot=el('div','overview-card-foot');foot.append(el('span','',top?'Most brought: '+top.species:roster?roster.pokemonCount+' Pokémon · '+roster.knownPoints+' pts':'No recorded roster'),el('span','','›'));node.append(foot);grid.append(node);
 }parent.append(section);}
 if(!list.length)childrenEmpty(parent,'No franchise data available','');
 }
 const utilityFormat=(key,value)=>format(value,utilityDefinitions[key].unit?1:0)+utilityDefinitions[key].unit;
 const utilityValue=(games,m,key)=>{const x=utilitySummary(games,m,key);return x.known?utilityFormat(key,x.value):x.recorded?utilityFormat(key,x.value)+' recorded':'N/A';};
 function utilityEvidencePanel(parent,selection,m,key){
   const d=utilityDefinitions[key],x=utilitySummary(selection,m,key);
   parent.append(el('p','small muted',d.description+' '+x.covered+' of '+x.entered+' entered battles fully measured.'));
   if(Object.keys(x.moves).length)table(parent,['Move or effect','Recorded'],Object.entries(x.moves).sort((a,b)=>b[1]-a[1]).map(([move,n])=>[move,utilityFormat(key,n)]));
   if(x.battles.length)table(parent,['Battle','Recorded'],x.battles.map(({game,value})=>[btn(weekName(game.week)+' · '+game.teams.join(' vs '),()=>summary(game),'stat-text-action'),utilityFormat(key,value)]));
 }
 function teamUtilityPanel(parent,selection,team){
   const rows=['completedPivots','hazardsSet','ownHazardTypesCleared','allyHealing'].map(key=>{const x=teamUtility(selection,team,key);return [utilityDefinitions[key].label,x.covered||x.value?utilityFormat(key,x.value):'N/A',x.unallocated>0?utilityFormat(key,x.unallocated):'None recorded',x.covered+' / '+x.battles];});
   table(parent,['Metric','Observed','Unallocated','Measured battles'],rows);
   parent.append(el('p','small muted','Unallocated evidence is retained at team level, not credited to an individual. An incomplete sample is not a zero.'));
 }
 function compactPokemon(parent,mode){
   const controls=fields(parent,[['query','Search Pokémon or franchise'],['week','Week',weekOptions],...(mode==='golden'?[]:[['min','Minimum appearances',[['auto','Automatic'],['1','1'],['3','3'],['5','5'],['10','10']]]]),...(mode==='damage'?[['measure','Measure',[['total','Total'],['per','Per game']]],['source','Source',[['damageDealt','All credited damage'],['directDamage','Direct'],['hazardDamage','Hazards'],['statusDamage','Burn & poison'],['otherDamage','Other indirect']]]]:mode==='utility'?[['metric','Metric',['completedPivots','hazardsSet','allyHealing','ownHazardTypesCleared'].map(k=>[k,utilityDefinitions[k].label])]]:[])],'compact-'+mode);
   const result=el('div','stat-results');parent.append(result);
   watch(controls,()=>{
    result.replaceChildren();
    const selection=scoped(controls.week.value),min=controls.min?(controls.min.value==='auto'?(controls.week.value==='all'?3:1):Number(controls.min.value)):null,q=controls.query.value.trim().toLowerCase();
    const matches=m=>!q||[m.species,...m.teams].join(' ').toLowerCase().includes(q);
    const all=aggregate(selection).filter(matches),eligible=mode==='golden'?all.filter(hasBattleRecord):all.filter(m=>(mode==='utility'?m.sentInGames:m.games)>=min);
    const name=m=>monLabel(m,()=>profile(m,selection));
    if(mode==='golden'){
     const rows=eligible.sort((a,b)=>b.diff-a.diff||b.kills-a.kills||a.species.localeCompare(b.species));
     table(result,['#','Pokémon','Franchise','KOs','Faints','K − D','Assists','Brought','Entered'],rows.map((m,i)=>[i+1,name(m),m.teams[0],m.kills,m.deaths,(m.diff>0?'+':'')+m.diff,m.assists,m.games,m.sentInGames]));
     // Keep unplayed roster profiles discoverable without
     // crowding the ranking table. The same search filters both sections.
     {
      const seen=new Set(rows.map(m=>JSON.stringify([m.teams[0],m.formId]))),other=[];
      for(const m of all)if(!seen.has(JSON.stringify([m.teams[0],m.formId])))other.push(m);
      const recorded=new Set(all.map(m=>JSON.stringify([m.teams[0],m.formId])));
      for(const t of rosters)for(const mon of t.pokemon||[]){const m={species:mon.name,formId:ident(mon.name),teams:[t.franchiseName],points:mon.points,unrecorded:true};if(matches(m)&&!recorded.has(JSON.stringify([t.franchiseName,m.formId])))other.push(m);}
      if(other.length)reveal(result,'Other Pokémon ('+other.length+')',b=>{
       const directory=el('div','analytics-pokemon-directory');
       for(const m of other){const tile=tint(btn('',()=>profile(m,selection),'analytics-directory-card'),m.teams),copy=el('div');copy.append(el('strong','',m.species),el('small','muted',m.teams[0]),el('small','muted',m.unrecorded?'No recorded performance':'No recorded appearance'));tile.append(icon('taken',m.species),copy);directory.append(tile);}b.append(directory);
      },!!q);
     }return;
    }
    if(mode==='utility'){
     const key=controls.metric.value,def=utilityDefinitions[key],ranked=utilityRanks(selection,key,min).filter(matches);
     result.append(el('p','small muted',def.description+' Minimum '+min+' entered battles; only fully measured samples rank.'));
     table(result,['#','Pokémon','Franchise',def.label,'Entered','Evidence'],ranked.map((m,i)=>[i+1,name(m),m.teams[0],utilityFormat(key,m.measurement.value),m.measurement.entered,btn('View',()=>dialog(def.label+' · '+m.species,b=>utilityEvidencePanel(b,selection,m,key)),'small-button stat-text-action')]));
     const partial=eligible.map(m=>({...m,measurement:utilitySummary(selection,m,key)})).filter(m=>!m.measurement.known);
     if(partial.length)reveal(result,'Incomplete evidence ('+partial.length+')',b=>table(b,['Pokémon','Franchise','Recorded','Measured / entered'],partial.map(m=>[name(m),m.teams[0],m.measurement.recorded?utilityFormat(key,m.measurement.value):'N/A',m.measurement.covered+' / '+m.measurement.entered])));
     reveal(result,'Team-level evidence',b=>table(b,['Franchise','Observed','Unallocated','Measured battles'],[...new Set(selection.flatMap(g=>g.teams))].map(team=>{const x=teamUtility(selection,team,key);return [team,x.covered||x.value?utilityFormat(key,x.value):'N/A',x.unallocated?utilityFormat(key,x.unallocated):'None recorded',x.covered+' / '+x.battles];})));
     return;
    }
    const key=controls.source.value,per=controls.measure.value==='per';
    function sample(m){
     if(key==='damageDealt'||key==='directDamage')return {value:m[key],known:metricKnown(m,key)};
     return utilitySummary(selection,m,key);
    }
    const rows=eligible.map(m=>{const x=sample(m);return {...m,value:per?x.value/Math.max(1,m.games):x.value,known:x.known};});
    rows.sort((a,b)=>Number(b.known)-Number(a.known)||b.value-a.value||a.species.localeCompare(b.species));
    result.append(el('p','small muted','100% = one full health bar. Per game uses appearances brought. All and direct use parser credit; indirect source filters use verified HP-flow evidence. Missing or incomplete source evidence is not ranked.'));
    table(result,['#','Pokémon','Franchise',per?'Damage / game':'Damage','Brought','Entered'],rows.filter(m=>m.known).map((m,i)=>[i+1,name(m),m.teams[0],format(m.value,1)+'%',m.games,m.sentInGames]));
    if(rows.some(m=>!m.known))reveal(result,'Incomplete source evidence',b=>table(b,['Pokémon','Franchise','Brought'],rows.filter(m=>!m.known).map(m=>[name(m),m.teams[0],m.games])));
   });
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
   const reference=section(parent,'Status luck','A limited, reference-based view of observed random status checks.');parent.append(reference);paintReferenceStatus(reference,games);reveal(reference,'Pokémon status checks',b=>paintReferenceStatus(b,games,'pokemon'));
   const result=section(parent,'Legacy luck points','Historical recorded-point rankings only. These are not calibrated luck rankings. Different methods are kept separate.');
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
   watch(controls,()=>{const d=definitions[Number(controls.stat.value)]||definitions[0],rows=rankMisc(games,d);if(d[1]==='Longest Battle (Turns)')result.dataset.covenantAnchor='record-longest';else delete result.dataset.covenantAnchor;if(controls.sort.value==='asc')rows.reverse();result.replaceChildren();result.append(el('h3','',d[1]),el('p','muted small',d[4]));
     table(result,['#','Record','Value'],rows.map((m,i)=>[i+1,m.id?btn(m.label,()=>{const g=games.find(x=>x.id===m.id);if(g)summary(g);}):m.species?append(monLabel({species:m.species,teams:m.team?[m.team]:[]},()=>profile({species:m.species,formId:m.formId||ident(m.species),teams:m.team?[m.team]:[]},games)),el('small','muted',m.team?' · '+m.team:'')):m.label,m.display??format(m.value,Number.isInteger(m.value)?0:1)]));
   });
 }
 function flowBoard(parent){
   const result=section(parent,'Damage & Recovery','Recorded health changes across the selected battles.');
   const model=healthOverview(games),overview=el('div','health-overview'),hp=x=>format(x/100,2);
   const coverage=el('p','small muted health-overview-coverage',model.covered+' of '+model.selected+' replays have health tracking'+(model.partial?' · Incomplete records':'')+' · 1 HP bar = 100% of one Pokémon’s maximum HP.');
   result.append(coverage);
   if(model.partial)result.append(el('p','small muted','Missing records are not counted as zero. Rankings describe recorded changes only.'));
   function detailTable(body,items){
     const grouped=new Map();
     for(const x of items){const k=JSON.stringify([x.direction,x.category,x.effect,x.source,x.sourceFormId,x.sourceTeam,x.target,x.targetFormId,x.targetTeam]),r=grouped.get(k)||{...x,amount:0,events:0};r.amount+=numeric(x.amount);r.events+=numeric(x.events);grouped.set(k,r);}
     const data=[...grouped.values()].sort((a,b)=>b.amount-a.amount),search=el('input'),list=el('div');search.type='search';search.placeholder='Filter Pokémon, effect or franchise';search.setAttribute('aria-label','Filter Pokémon health breakdown');
     const name=(x,role)=>flowName(x,role)+(x[role+'Team']?' · '+x[role+'Team']:'')+(!x[role+'FormId']||!x[role+'Team']?' · unverified identity':'');
     const paint=()=>{const q=search.value.trim().toLowerCase();list.replaceChildren();table(list,['Category / effect','Source','Recipient','HP bars','Events'],data.filter(x=>[x.category,x.effect,x.source,x.sourceTeam,x.target,x.targetTeam].join(' ').toLowerCase().includes(q)).map(x=>[x.category+' · '+x.effect+(x.category==='HP redistribution'?' · '+(x.direction==='healing'?'HP gained':'HP lost'):''),name(x,'source'),name(x,'target'),hp(x.amount),format(x.events)]));};
     search.addEventListener('input',paint);body.append(search,list);paint();
   }
   function detail(title,items,mon){
     dialog(title,body=>{const amount=items.reduce((n,x)=>n+numeric(x.amount),0),events=items.reduce((n,x)=>n+numeric(x.events),0);
       body.append(el('p','small muted',hp(amount)+' HP bars · '+format(events)+' recorded events. Same recorded changes as the overview, not additional totals.'));
       if(mon)body.append(btn('Open Pokémon profile',()=>profile(mon,games),'small-button'));
       detailTable(body,items);
     });
   }
   function categoryRows(panel,summary){
     const section=el('section','health-overview-breakdown');section.append(el('h4','','How it happened'),el('p','small muted','Share of recorded '+(summary===model.damage?'HP lost':'HP restored')+'. Select a category for details.'));
     if(!summary.categories.length)section.append(el('p','small muted','No recorded changes.'));
     for(const c of summary.categories){
       const row=btn('',()=>detail(c.label,c.rows),'health-overview-category'),label=el('span','health-overview-category-label'),track=el('span','health-overview-track'),fill=el('span');
       const share=summary.total>0?c.amount/summary.total*100:0;label.append(el('span','',c.label),el('strong','',hp(c.amount)),el('small','muted',format(share,1)+'%'));fill.style.width=Math.max(0,Math.min(100,share))+'%';track.append(fill);row.append(label,track);section.append(row);
     }panel.append(section);
   }
   function ranking(panel,title,hint,items,kind,unranked=null){
     const ranks=el('section','health-overview-leaders');ranks.dataset.healthRanking=kind;
     ranks.append(el('h4','',title),el('p','small muted',hint));
     function row(m,i){
       const b=tint(btn('',()=>detail(m.species?m.species+' · '+title:m.label,m.rows,m.species?m:null),'health-overview-leader'),m.teams),identity=el('span','health-overview-identity'),copy=el('span','health-overview-copy');
       if(m.species)identity.append(icon('taken',m.species));
       copy.append(el('strong','',m.species||m.label),el('small','muted',m.species?m.teams[0]:m.category));identity.append(copy);
       b.append(el('small','muted',String(i+1)),identity,el('strong','',hp(m.amount)));return b;
     }
     if(!items.length)ranks.append(el('p','small muted','No qualifying recorded results.'));
     items.slice(0,5).forEach((m,i)=>ranks.append(row(m,i)));
     if(items.length>5)reveal(ranks,'Show all '+items.length,b=>items.slice(5).forEach((m,i)=>b.append(row(m,i+5))));
     if(unranked?.unranked>0)ranks.append(btn(hp(unranked.unranked)+' HP bars excluded from this ranking · View why',()=>detail('Unranked changes — '+title,unranked.unrankedRows),'health-overview-unassigned small-button'));
     panel.append(ranks);
   }
   function column(key,title,subtitle,summary,rankings){
     const panel=el('section','health-overview-column');panel.dataset.healthOverview=key;
     const head=el('div','health-overview-head'),total=el('div','health-overview-total');
     head.append(el('h3','',title),el('p','small muted',subtitle));total.append(el('strong','',model.covered?hp(summary.total):'—'),el('small','muted','HP bars'));panel.append(head,total);
     categoryRows(panel,summary);
     for(const [label,hint,r,kind] of rankings)ranking(panel,label,hint,r.rows,kind,r);
     ranking(panel,key==='damage'?'Leading damage effects':'Leading recovery effects','Exact recorded effect and category. Select any row to inspect interactions.',summary.effects,key+'-effects');
     overview.append(panel);
   }
   column('damage','Damage','Total actual HP lost, including self-inflicted losses.',model.damage,[['Damage dealt','Verified opposing-side damage only; self or unknown side excluded.',model.damage.source,'damage-dealt'],['Damage received','All recorded own HP loss, including recoil and expenditure.',model.damage.target,'damage-received']]);
   column('recovery','Recovery','Total actual HP restored; unused healing excluded.',model.recovery,[['HP recovered','Ranked by the verified recipient.',model.recovery.target,'hp-recovered'],['Healing provided','Ranked by verified source, including self-healing.',model.recovery.source,'healing-provided']]);
   result.append(overview,el('p','small muted','Damage dealt and received, or healing provided and recovered, are different views of the same changes. Do not add them together.'));
   const records=reveal(result,'Detailed health records',body=>{
     const tabs=el('div','stat-story-controls health-flow-tabs'),list=el('div');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Health change records');
     const options=[['damage','Damage',model.damage.rows],['healing','Recovery',model.recovery.rows],['redistribution','HP redistribution',model.redistribution]];
     function select(key){for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.healthDirection===key));list.replaceChildren();const chosen=options.find(x=>x[0]===key);if(key==='redistribution')list.append(el('p','small muted','Absolute gains and losses from redistribution are not ordinary damage or recovery. '+hp(model.redistributed)+' HP bars recorded.'));detailTable(list,chosen[2]);}
     for(const [key,label] of options){const b=btn(label,()=>select(key),'stat-story-filter');b.dataset.healthDirection=key;tabs.append(b);}body.append(tabs,list);select('damage');
   });records.dataset.healthExplorer='true';
   const measured=games.filter(g=>Array.isArray(g.hpFlow?.substituteHits)),hits=new Map();
   for(const g of measured)for(const x of g.hpFlow.substituteHits){const k=JSON.stringify([x.move,x.source,x.sourceTeam,x.target,x.targetTeam]),r=hits.get(k)||{...x,hits:0,breaks:0};r.hits+=numeric(x.hits);r.breaks+=numeric(x.breaks);hits.set(k,r);}
   reveal(result,'Substitute hits',b=>{b.append(el('p','muted small',measured.length+' of '+games.length+' replays contain substitute-hit tracking. Counts only; the log does not reliably reveal HP absorbed. Not included in damage totals.'));table(b,['Move','Attacker','Substitute owner','Hits','Breaks'],[...hits.values()].sort((a,b)=>b.hits-a.hits).map(x=>[x.move,(x.source||'Unknown')+(x.sourceTeam?' · '+x.sourceTeam:''),(x.target||'Unknown')+(x.targetTeam?' · '+x.targetTeam:''),x.hits,x.breaks]));});
   parent.append(result);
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
 function franchise(parent,initialTeam){
   const result=section(parent,'Franchise Stats','Current published roster, including Pokémon with no recorded appearances.');
   const controls=fields(parent,[['team','Franchise',rosters.map(t=>[t.franchiseName,t.franchiseName]),initialTeam]],'franchise');if(initialTeam)controls.team.value=initialTeam;parent.append(result);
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
     result.append(spiritMark(el('h3','',selected.franchiseName),selected.franchiseName));utilisation(result,selected,selection);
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
   const result=section(parent,'Battle history','Browse completed games and open the match summary.');if(!games.length)result.dataset.covenantAnchor='battle-timeline';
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
     if(roster?.spirit?.banner){const banner=window.LaminaSpiritUI?.banner(team,roster.spirit);if(banner)body.prepend(banner);}
     const list=[...mons].sort((a,b)=>b.damageDealt-a.damageDealt);
     body.append(el('h3','','Pokémon performance'));
     rankRows(body,list,'damageDealt',selected,m=>format(m.damageDealt,1)+'%');
     reveal(body,'Team utility',b=>teamUtilityPanel(b,selected,team),true);
     if(roster)utilisation(body,roster,selected);
     if(roster)reveal(body,'Detailed franchise statistics and export',b=>franchise(b,team));
     if(roster)reveal(body,'Current roster',b=>table(b,['Pokémon','Points'],roster.pokemon.map(m=>[monLabel({species:m.name,teams:[team]},()=>profile({species:m.name,formId:ident(m.name),teams:[team]},selected)),m.points??'N/A'])));
     reveal(body,'Battle history',b=>table(b,['Week','Matchup','Result','Analysis'],selected.map(g=>[g.week,g.teams.join(' vs '),winnerLabel(g),btn('Analyse',()=>summary(g))])),true);
   });
 }
 const boardOptions=[['golden','Battle record'],['damage','Damage'],['utility','Utility'],['overview','League overview'],['misc','Battle records'],['season-records','Season records'],['luck','Observed luck'],['hp-flow','HP flow']];
 const boardGroups={leaderboards:['golden','damage','utility'],teams:['overview'],records:['misc','season-records','luck','hp-flow']};
 const legacyBoard=key=>({search:'golden',assists:'golden',franchise:'overview'}[key]||key);
 const boardRoute=key=>Object.keys(boardGroups).find(k=>boardGroups[k].includes(legacyBoard(key)))||'leaderboards';
 function openBoard(key,metric,week){
   key=legacyBoard(key);const route=boardRoute(key);state.controls=state.controls||{};state.controls['boards-'+route]={board:key};
   if(key==='golden')state.sorts={...(state.sorts||{}),[JSON.stringify(['#','Pokémon','Franchise','KOs','Faints','K − D','Assists','Brought','Entered'])]:{index:metric==='assists'?6:5,desc:true}};
   if(week!=null)state.controls['compact-'+key]={...(state.controls['compact-'+key]||{}),week};
   if(metric&&key==='utility')state.controls['compact-utility']={...(state.controls['compact-utility']||{}),metric};
   root.querySelector('[data-section="'+route+'"]')?.click();
   root.querySelector('[data-stat-board="'+key+'"]')?.click();
 }
 function seasonRecords(parent){
   const model=healthOverview(games),all=aggregate(games),total=k=>all.reduce((n,m)=>n+numeric(m[k]),0);
   metrics(parent,[['Recorded battles',games.length],['Total KOs',total('kills')],['Total assists',total('assists')],['Credited damage',format(total('damageDealt'),1)+'%'],['Recorded HP regained',model.covered?format(model.recovery.total,1)+'%':'N/A']]);
   parent.append(el('p','small muted',model.covered+' / '+games.length+' battles contain HP flow. Totals describe recorded evidence only.'));
   miscBoard(parent);
 }
 function hub(parent){
   const controls=fields(parent,[['week','Show',weekOptions]],'analytics-overview');
   const body=el('div','analytics-overview-body');parent.append(body);
   watch(controls,()=>{
     const selection=scoped(controls.week.value),isSeason=controls.week.value==='all',min=isSeason?3:1;
     body.replaceChildren();
     body.append(el('p','small muted',selection.length+' recorded battles · Golden Fist has no minimum appearances. Other leader cards require '+min+' appearances (entered battles for utility).'));
     const rank=k=>rankedPerformance(selection,k).filter(m=>k==='diff'?hasBattleRecord(m):m.games>=min&&m[k]>0);
     const awards=[
       {title:'Golden Fist',description:'Kill differential',rows:rank('diff'),key:'golden',value:m=>(m.diff>0?'+':'')+m.diff},
       {title:'Damage leader',description:'Credited damage',rows:rank('damageDealt'),key:'damage',value:m=>format(m.damageDealt,1)+'%'},
       {title:'Assist leader',description:'Credited assists',rows:rank('assists'),key:'golden',metric:'assists',value:m=>format(m.assists)},
       ...['completedPivots','hazardsSet','allyHealing'].map(k=>({title:utilityDefinitions[k].label,description:'Verified entered-battle sample',rows:utilityRanks(selection,k,min),key:'utility',metric:k,value:m=>utilityFormat(k,m.measurement.value)}))
     ];
     const live=el('section','dv-scope dv-live'),deck=el('div','analytics-leader-grid dv-grid');live.append(el('h3','dv-page-title',isSeason?'Season leaders':weekName(controls.week.value)+' leaders'),deck);body.append(live);
     const component=window.SBL?.laminaDesignComponents;
     for(const a of awards){
       const rows=a.rows.slice(0,3).map(m=>[m.species,m.teams.join(', '),a.value(m),m.games+' brought · '+m.sentInGames+' entered',m]);
       const group={title:a.title,description:a.description,signed:a.title==='Golden Fist',rows};
       if(!component){deck.append(el('p','muted','Leaderboard display unavailable. Refresh the page.'));break;}
       deck.append(component.leaderboard(group,null,{
         onProfile:row=>profile(row[4],selection),
         onLeaderboard:()=>openBoard(a.key,a.metric,controls.week.value),
         teamColor:team=>colours.get(team),
         spriteFor:(name,cls='')=>{const node=el('span','dv-sprite '+cls);node.append(icon('taken',name));return node;},
         linkLabel:'Full leaderboard'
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
     if(['golden','damage','utility'].includes(k))compactPokemon(content,k);else if(k==='season-records')seasonRecords(content);else if(k==='luck')luckBoard(content);else if(k==='misc')miscBoard(content);else if(k==='hp-flow')flowBoard(content);else if(k==='overview')overview(content);else franchise(content);
   }
   for(const id of allowed){const label=boardOptions.find(x=>x[0]===id)[1],button=btn(label,()=>choose(id),'section-tab');button.dataset.statBoard=id;buttons.set(id,button);nav.append(button);}
   if(allowed.length>1)parent.append(nav);parent.append(content);const saved=legacyBoard(state.controls[key]?.board);choose(allowed.includes(saved)?saved:allowed[0]);
 }
 function fixture(match){
   const {home,away,week,result,inter,resultsKnown}=match;
   const battle=result?fixtureGame(games,week,home,away):null;
   dialog(home+' vs '+away,body=>{
     const top=el('div','fixture-detail-hero'),left=el('div','fixture-detail-side'),right=el('div','fixture-detail-side');
     for(const [name,node] of [[home,left],[away,right]]){
       const roster=rosters.find(t=>t.franchiseName===name);const mon=crestNames(roster)[0];
       tint(node,[name]);if(mon)node.append(icon('taken',mon));node.append(spiritMark(el('strong','',name),name));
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
 if(boardOptions.some(x=>x[0]===legacyBoard(previous))){initial=boardRoute(previous);state.controls=state.controls||{};state.controls['boards-'+initial]={board:legacyBoard(previous)};}
 if(!state.controls?.['boards-leaderboards']&&state.controls?.['leaderboard-hub']?.board){const k=state.controls['leaderboard-hub'].board;if(boardOptions.some(x=>x[0]===k))state.controls['boards-'+boardRoute(k)]={board:k};}
 pageTabs(root,tabs,initial,(body,key)=>{if(key==='hub')hub(body);else if(key==='replays')replays(body);else leaderboardHub(body,key);});
 root.addEventListener('click',e=>{if(!e.target.closest('.section-tab,.stat-hub-link'))return;const bar=root.querySelector('.section-tabs');if(bar&&bar.getBoundingClientRect().top<140)bar.scrollIntoView({block:'start',behavior:'instant'});});
}
window.LaminaStatsUI={formId:ident,utilitySummary,utilityRanks,teamUtility,utilityDefinitions,referenceStatusRows,healthOverview,render,profileHistory,profileScouting,battleSourceGroups,rosterUtilisation,aggregate,aggregateLuck,rankMisc,definitions,observedMoves,relatedFlow,rankedPerformance,incompletePerformance,metricKnown,metricRecorded,luckComponents,healingBreakdown,luckGroups,comparableSeasonLuck,luckBattleSides,fixtureGame,crestNames,fixtureOdds,timelineTurns,battleHealthGroups,observedRecovery,createAnalysis:(data,u)=>render(null,data,u,{analysisOnly:true})};
})();

