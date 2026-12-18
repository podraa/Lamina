/* Replay-backed scouting selectors. No predicted sets or threat scores. */
(()=>{
'use strict';
const SBL=window.SBL=window.SBL||{};
const key=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
function summarize(performance,franchiseId,formId){
 const result={available:Array.isArray(performance?.scoutingGames),partial:!performance||performance.status==='partial'||!!(performance.partialImport||performance.truncated||performance.scoutingLimited),replays:0,previewCovered:0,brought:0,entered:0,moveCovered:0,itemCovered:0,abilityCovered:0,moves:[],items:[],abilities:[]};
 if(!result.available||!franchiseId||!formId)return {...result,available:false};
 const seen=new Set(),maps={moves:new Map(),items:new Map(),abilities:new Map()};
 for(const game of performance.scoutingGames){
  if(!game?.id||seen.has(game.id))continue;
  const side=(game.lineups||[]).filter(x=>x.franchiseId===franchiseId);
  if(side.length!==1)continue;
  seen.add(game.id);result.replays++;
  const matches=(side[0].records||[]).filter(x=>x.formId===formId);
  if(matches.length>1){result.partial=true;continue;}
  if(side[0].previewComplete===true)result.previewCovered++;
  const row=matches[0];if(!row)continue;
  if(row.brought===true)result.brought++;
  if(!row.entered)continue;
  result.entered++;
  for(const k of ['completedPivots','hazardsSet','allyHealing']){const m=row.utility?.[k];if(!m)continue;result.utility??={};const u=result.utility[k]??(result.utility[k]={value:0,seen:0,covered:0});if(m.known)u.covered++;if(Number.isFinite(m.value)&&m.value>0){u.value+=m.value;u.seen++;}}

  for(const [kind,covered] of [['moves','moveCovered'],['items','itemCovered'],['abilities','abilityCovered']]){
   if(!Array.isArray(row[kind]))continue;result[covered]++;
   const local=new Map();
   for(const v of row[kind]){const name=kind==='moves'?v?.name:v;if(typeof name!=='string'||!key(name))continue;
    const id=key(name),entry=local.get(id)||{name,uses:0};if(kind==='moves'&&Number.isFinite(v.uses)&&v.uses>0)entry.uses+=v.uses;local.set(id,entry);}
   for(const [id,v] of local){const entry=maps[kind].get(id)||{name:v.name,games:0,uses:0,battles:[]};entry.games++;entry.uses+=v.uses;entry.battles.push({id:game.id,week:game.week});maps[kind].set(id,entry);}
  }
 }
 for(const kind of Object.keys(maps))result[kind]=[...maps[kind].values()].sort((a,b)=>b.games-a.games||a.name.localeCompare(b.name));
 return result;
}
function render(root,summary,{el,append}){
 if(!summary.available){root.append(el('p','small muted','Scouting evidence unavailable.'));return;}
 const coverage=summary.previewCovered+' of '+summary.replays+' included replays have complete lineups.';
 root.append(el('p','small muted',summary.brought+' confirmed brought · '+summary.entered+' entered. '+coverage+(summary.partial?' Partial evidence.':'')+' Counts describe included replays, not the entire fixture schedule.'));
 for(const [kind,title,covered] of [['moves','Moves observed','moveCovered'],['items','Items revealed','itemCovered'],['abilities','Abilities observed','abilityCovered']]){
   const section=el('section','analytics-evidence-section');
   section.append(el('h4','',title),el('p','small muted',summary[covered]+' of '+summary.entered+' entered battles have this evidence recorded.'));
   if(!summary[kind].length)section.append(el('p','small muted',summary[covered]?'None revealed in the included evidence.':'Evidence unavailable.'));
   for(const row of summary[kind]){
     const detail=el('details','analytics-evidence-row'),head=el('summary','');
     head.append(el('strong','',row.name),el('span','small muted',row.games+' recorded battle'+(row.games===1?'':'s')));
     detail.append(head,el('p','small muted',row.battles.map(g=>'Week '+String(g.week).replace(/^week\s*/i,'')).join(' · ')));
     section.append(detail);
   }
   if(kind==='items')section.append(el('p','small muted','Revealed items may have changed hands during a battle.'));
   if(kind==='abilities')section.append(el('p','small muted','Observed abilities may include changes during battle.'));
   root.append(section);
 }
}
function battleSets(performance,franchiseId,formId){
 if(!Array.isArray(performance?.scoutingGames)||!franchiseId||!formId)return [];
 const out=[],seen=new Set();
 for(const g of performance.scoutingGames){
  if(!g?.id||seen.has(g.id))continue;
  const sides=(g.lineups||[]).filter(x=>x.franchiseId===franchiseId);if(sides.length!==1)continue;
  const matches=(sides[0].records||[]).filter(r=>r.formId===formId);if(matches.length!==1)continue;
  const r=matches[0];if(r.brought!==true&&r.entered!==true)continue;seen.add(g.id);
  out.push({id:g.id,week:g.week,brought:r.brought===true,entered:r.entered===true,previewComplete:sides[0].previewComplete===true,moves:Array.isArray(r.moves)?r.moves:null,items:Array.isArray(r.items)?r.items:null,abilities:Array.isArray(r.abilities)?r.abilities:null});
 }
 return out.sort((a,b)=>String(b.week).localeCompare(String(a.week),undefined,{numeric:true})||String(b.id).localeCompare(String(a.id)));
}
// A current roster slot may have more than one historical ownership episode.
// Never combine evidence from earlier or unresolved episodes into the current one.
// The historical selector remains available separately and is labelled as such.
function currentEpisode(performance,franchiseId,formId){
 const current=(performance?.prepOwnership?.current||[]).filter(x=>x.franchiseId===franchiseId&&x.formId===formId);
 if(current.length!==1||current[0].ownership?.status!=='derived'||!current[0].ownership.episodeId)return {status:'unknown',reason:current.length===1?current[0].ownership?.reason||'unresolved':'current_identity_unavailable',summary:null,history:[]};
 const ownership=current[0].ownership,expected=ownership.episodeId,start=ownership.startWeek??1;
 const games=[],history=[],seen=new Set();
 let unknown=0,earlier=0,unscoped=0;
 for(const game of performance.scoutingGames||[]){
  if(!game?.id||seen.has(game.id))continue;const side=(game.lineups||[]).filter(x=>x.franchiseId===franchiseId);if(side.length!==1)continue;seen.add(game.id);
  const rows=(side[0].records||[]).filter(x=>x.formId===formId),week=Number(String(game.week??'').replace(/^week\s*/i,''));
  if(rows.length>1){unknown++;continue;}
  const row=rows[0];if(row&&row.ownership?.episodeId!==expected){
   const resolved=row.ownership?.status==='derived'&&!!row.ownership.episodeId;
   history.push({id:game.id,week:game.week,classification:resolved?'earlier_episode':'unknown_episode',record:row});
   if(resolved)earlier++;else unknown++;
  }
  if(!Number.isInteger(week)||week<1){unscoped++;continue;}
  if(week<start)continue;
  const eligible=row?.ownership?.status==='derived'&&row.ownership.episodeId===expected;
  // A complete lineup without this exact form is usable only when no
  // conflicting episode record was observed. Acquisition-week absences
  // are not asserted as evidence of benching.
  if(!eligible&&(row||week===start&&ownership.basis==='dated_acquisition'))continue;
  const lineup={...side[0],records:eligible?[row]:[],previewComplete:side[0].previewComplete===true};
  games.push({...game,lineups:[lineup]});
 }
 const scoped={...performance,scoutingGames:Array.isArray(performance.scoutingGames)?games:null},summary=summarize(scoped,franchiseId,formId);
 summary.partial=summary.partial||unknown>0||unscoped>0||performance.prepOwnership.partial===true;
 return {status:'derived',ownership,summary,history,earlier,unknown,unscoped,battles:battleSets(scoped,franchiseId,formId)};
}
// Franchise-level historical evidence, never merged into a current roster slot.
function recordedLeads(performance,franchiseId){
 const available=Array.isArray(performance?.scoutingGames)&&!!franchiseId;
 const result={available,battles:0,known:0,unknown:0,partial:!available||!!(performance?.partialImport||performance?.scoutingLimited||performance?.truncated||performance?.status==='partial'),rows:[]};
 if(!available)return result;
 const seen=new Set(),forms=new Map();
 for(const game of performance.scoutingGames){
  if(!game?.id||seen.has(game.id)||!game.franchiseIds?.includes(franchiseId))continue;
  seen.add(game.id);result.battles++;
  const sides=(game.lineups||[]).filter(l=>l.franchiseId===franchiseId);
  const leads=sides.length===1?sides[0].leads:null;
  if(!Array.isArray(leads)||!leads.length||leads.some(l=>!l.formId||!l.species)||new Set(leads.map(l=>l.formId)).size!==leads.length){result.unknown++;continue;}
  result.known++;
  for(const l of leads){const v=forms.get(l.formId)||{formId:l.formId,species:l.species,battles:[]};v.battles.push({id:game.id,week:game.week});forms.set(l.formId,v);}
 }
 result.rows=[...forms.values()].map(v=>({...v,count:v.battles.length})).sort((a,b)=>b.count-a.count||a.species.localeCompare(b.species));
 return result;
}
function teamHabits(performance,franchiseId){
 const seen=new Set(),metrics={};let battles=0;
 for(const game of performance?.scoutingGames||[]){if(!game.id||seen.has(game.id))continue;const sides=game.lineups?.filter(l=>l.franchiseId===franchiseId)||[];if(sides.length!==1)continue;seen.add(game.id);battles++;
  for(const k of ['completedPivots','hazardsSet','allyHealing']){const m=sides[0].utility?.[k];if(!m)continue;const x=metrics[k]??(metrics[k]={seen:0,covered:0});if(m.known)x.covered++;if(Number.isFinite(m.value)&&m.value>numericUnallocated(m))x.seen++;}
 }
 return {battles,metrics};
}
const numericUnallocated=m=>Number.isFinite(m.unallocated)?m.unallocated:0;
SBL.laminaScouting={teamHabits,summarize,render,battleSets,currentEpisode,recordedLeads};
})();