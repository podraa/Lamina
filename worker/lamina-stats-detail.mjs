import {projectUtility} from './lamina-utility-projection.mjs';
import {projectReferenceStatus} from './lamina-luck-public.mjs';
/** Public, league-scoped statistical projections only. No raw replay records,
 * usernames, battle chat, private notes, parser code, or account identifiers.
 * Calculations retain the original Stats luck and miscellaneous definitions. */
const str=(x,max=160)=>typeof x==='string'?x.trim().slice(0,max):'';
const num=x=>Number.isFinite(Number(x))&&Math.abs(Number(x))<=1e9?Number(x):0;
// Optional event measurements are not totals: absent is distinct from zero.
const optionalNum=x=>((typeof x==='number'||typeof x==='string'&&x.trim()!=='')&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=1e9)?Number(x):null;
export function projectAuditEvent(kind,m,e,team,formId){
 const species=str(m.species),sourceLog=kind==='kill'?'killLog':kind==='death'?'deathLog':'assistLog';
 // The containing mon is the actor for a KO/assist and the victim for a death.
 // An assist log's killer is the other Pokémon credited with the KO.
 const killer=kind==='kill'?species:str(e?.killer)||null;
 const victim=kind==='death'?species:str(e?.victim)||null;
 const damageFields=kind==='assist'?['damage','damageAtRemoval','damageContribution','damageDealt']:['damage','damageDealt'];
 const field=damageFields.find(k=>optionalNum(e?.[k])!==null);
 return {kind,species,formId:formId(species),team,turn:optionalNum(e?.turn??e?.turnNumber),
  victim,killer,cause:str(e?.cause??e?.type)||null,damage:field?optionalNum(e[field]):null,
  damageField:field||null,damageMeaning:kind==='assist'?'assist_contribution':'event_amount',
  percent:kind==='assist'?optionalNum(e?.percent??e?.share??e?.damagePercent):null,sourceLog};
}
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
const arr=x=>Array.isArray(x)?x:[];
const norm=x=>str(x).toLowerCase().replace(/[^a-z0-9]/g,'');
const fields=['crits','critLuck','dodges','moveDodgeLuck','lowAccuracyHits','lowAccuracyHitLuck','lowAccuracyDodges','statusDodgeLuck','secondaryProcs','secondaryLuck','secondaryDodges','secondaryDodgeLuck','flinches','flinchLuck','confusionSelfHits','confusionLuck','protectSuccesses','protectLuck','fullParalysis','paralysisDodgeLuck','paralysisDodges','sleepTurns','sleepEvents','sleepDurationLuck','freezeTurns','freezeEvents','freezeDurationLuck'];
const weighted=fields.filter(k=>k.endsWith('Luck'));
export const luckScore=l=>weighted.reduce((n,k)=>n+num(l?.[k]),0);
function luck(l){return {...Object.fromEntries(fields.map(k=>[k,num(l[k])])),score:luckScore(l)};}
const counterFields=['moveUses','misses','itemConsumed','itemKnockedOff','itemRemoved','statusInflicted'];
const eventFields=['closers','revengeKOs','trades','sacrifices'];
const oneFields=['firstBlood','firstFallen','lastFallen','firstBloodWon','mostSpammy'];
function misc(r,teams,identity){
 if(!r.misc||typeof r.misc!=='object')return null;
 const m=obj(r.misc),counters={},events={},singles={};
 for(const k of counterFields)if(m[k]&&typeof m[k]==='object')counters[k]=Object.entries(obj(m[k])).slice(0,300).map(([name,v])=>[str(name),num(v)]).filter(x=>x[0]);
 // Older logs may omit a side; only recover it if exactly one projected
 // participant matches. Never combine same-species opponents.
 const subject=x=>{
  if(!x?.pokemon)return null;
  const sides=teams[x.side]?[x.side]:['p1','p2'];
  const matches=sides.flatMap(side=>{const p=identity(side,x.pokemon);return p?[{pokemon:p.species,formId:p.formId,team:teams[side]}]:[];});
  return matches.length===1?matches[0]:null;
 };
 for(const k of eventFields)if(Array.isArray(m[k]))events[k]=arr(m[k]).slice(0,100).map(subject).filter(Boolean);
 for(const k of oneFields){const x=m[k],p=subject(x);if(p)singles[k]={...p,won:typeof x.won==='boolean'?x.won:null,move:str(x.move),count:num(x.count)};}
 const pokemon=Object.entries(obj(m.pokemon)).slice(0,48).flatMap(([k,x])=>{
   if(!x?.species)return [];
   const side=k.split('|')[0],team=teams[side],resolved=identity(side,x.species);
   if(!team||!resolved)return [];
   const fallback=Object.entries(obj(r.luckPokemon)).filter(([key,v])=>key.split('|')[0]===side&&v?.species===x.species).reduce((n,[,v])=>n+num(v.flinches),0);
   return [{species:resolved.species,formId:resolved.formId,team,crits:num(x.crits),flinches:num(x.flinches)||fallback,downs:num(x.downs),fallen:num(x.fallen)}];
 });
 return {counters,events,singles,pokemon,turns:m.longestBattle==null?null:num(m.longestBattle),switches:m.mostSwitchesInBattle?.count==null?null:num(m.mostSwitchesInBattle.count),
   comebacks:arr(m.comebackSides).map(x=>teams[x?.side]).filter(Boolean)};
}
// Opaque response-local comparison groups preserve parser-release privacy.
export function publicStatsDetail(detail,diagnostics=false){
 // Legacy points use historical assumptions, so do not compare formats even
 // when the parser release is identical. Missing format remains unranked.
 const modelKey=g=>g.luckTeams?.length&&g.parserRelease&&typeof g.format==='string'&&g.format.trim()?JSON.stringify([g.parserRelease,g.format.trim().toLowerCase()]):null;
 const releases=[...new Set(detail.games.map(modelKey).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const groups=new Map(releases.map((r,i)=>[r,'method-'+(i+1)]));
 const games=detail.games.map(g=>({...g,luckModel:groups.get(modelKey(g))||null}));
 if(diagnostics===true)return {...detail,games};
 const sanitize=({parserRelease,parserVersion,rosterDiagnostics,events,battleView,...game})=>({...game,events:events.map(({sourceLog,damageField,damageMeaning,...event})=>event),...(battleView?{battleView:sanitize({...battleView,luckModel:game.luckModel})}:{})});
 return {...detail,games:games.map(sanitize)};
}
export function luckEvidenceSummary(ledger){
 if(![1,2,3,4].includes(ledger?.version)||ledger.enabled!==true||!Array.isArray(ledger.rows))return null;
 const counts={};for(const k of ['accuracy','critical','secondary','paralysis','confusion','protect','sleep','freeze','multihit']){
  const value=ledger.counts?.[k];if(Number.isSafeInteger(value)&&value>=0&&value<=100000)counts[k]=value;
 }
 return {counts,limited:ledger.limited===true,recorded:Object.values(counts).reduce((a,b)=>a+b,0)};
}
export function buildStatsDetail(rows,aliases,project,resolve,formId,{battleObserved=false}={}){
 const map=resolve(aliases),games=[],seen=new Set();let excluded=0,limited=false;
 // A bounded detailed view protects Worker response size. The existing
 // lightweight season totals are independent and retain their own limits.
 for(const raw of rows){
   const id=str(raw.replayId,180);
   if(seen.has(id))continue;seen.add(id);if(!/^[a-z0-9-]{5,180}$/i.test(id)){excluded++;continue;}
   let r;try{r=typeof raw.replayData==='string'?JSON.parse(raw.replayData):raw.replayData;}catch{excluded++;continue;}
   const a=map.get(norm(r?.players?.p1)),b=map.get(norm(r?.players?.p2));
   if(!a||!b||a.franchiseId===b.franchiseId||!r?.mons){excluded++;continue;}
   if(games.length>=300){limited=true;continue;}
   const projected=project([raw],aliases,{scouting:true,includeIdentityMap:true,battleObserved}),teams={p1:a.franchiseName,p2:b.franchiseName};
   if(!projected.replaysAttributed){excluded++;continue;}
   const winnerSide=['p1','p2'].find(side=>norm(r.winner)&&norm(r.winner)===norm(r.players?.[side]));
   const pokemon=projected.pokemon.map(({franchiseId,...p})=>p);
   // Per-game observed moves reuse the same identity resolution as scouting.
   // Only actual logged moves are exposed; no predicted sets or private notes.
   const identity=(side,species)=>{const id=formId(species);if(projected.identityMap?.[side]){const exact=projected.identityMap[side][id];return exact?pokemon.find(p=>p.franchiseName===teams[side]&&p.formId===exact.id)||null:null;}const base=x=>x.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');const candidates=pokemon.filter(p=>p.franchiseName===teams[side]&&base(p.formId)===base(id));return candidates.find(p=>p.formId===id)|| (candidates.length===1?candidates[0]:null);};
   // Do not represent legacy unmeasured healing as zero. Coverage is tracked
   // separately for each Pokémon and direction, not a whole-battle roster flag.
   const family=id=>id.replace(/-mega(?:-[xyz])?$/,'').replace(/^(kyogre|groudon)-primal$/,'$1');
   const potential=(p,side,species)=>(!teams[side]||teams[side]===p.franchiseName)&&(!species||family(formId(species))===family(p.formId));
   const flowKnown=r.hpFlow?.version===1&&r.hpFlow.unit==='max-hp-percent'&&Array.isArray(r.hpFlow.rows);
   const hpFlow=flowKnown?{unknownEvents:num(r.hpFlow.unknownEvents),limited:r.hpFlow.rows.length>1500,rows:r.hpFlow.rows.slice(0,1500).flatMap(x=>{
     if(!['damage','healing'].includes(x.direction)||!teams[x.targetSide]||optionalNum(x.amount)===null||x.amount<=0)return [];
     const target=identity(x.targetSide,str(x.target)),source=teams[x.sourceSide]?identity(x.sourceSide,str(x.source)):null;
     // Observed HP change survives even if one endpoint cannot be matched.
     // Explicit form IDs alone authorize season profile/leaderboard credit.
     return [{direction:x.direction,category:str(x.category,80),effect:str(x.effect,100),amount:num(x.amount),events:num(x.events),source:source?.species||str(x.source)||null,sourceTeam:teams[x.sourceSide]||null,sourceFormId:source?.formId||null,target:target?.species||str(x.target)||null,targetTeam:teams[x.targetSide],targetFormId:target?.formId||null}];
   })}:null;
   if(hpFlow&&Array.isArray(r.hpFlow.substituteHits))hpFlow.substituteHits=r.hpFlow.substituteHits.slice(0,1500).flatMap(x=>{
     if(!teams[x.sourceSide]||!teams[x.targetSide]||!str(x.move)||!str(x.target)||!str(x.source)||!(num(x.hits)>0))return [];
     const source=identity(x.sourceSide,str(x.source)),target=identity(x.targetSide,str(x.target));if(projected.identityMap?.[x.sourceSide]&&!source||projected.identityMap?.[x.targetSide]&&!target)return [];
     return [{move:str(x.move),source:source?.species||str(x.source),sourceTeam:teams[x.sourceSide],target:target?.species||str(x.target),targetTeam:teams[x.targetSide],hits:num(x.hits),breaks:num(x.breaks)}];
   });
   const healingRows=flowKnown?r.hpFlow.rows.filter(x=>x?.direction==='healing'&&x.category!=='HP redistribution'): [];
   const incompleteHealing=healingRows.some(x=>optionalNum(x.amount)===null||!teams[x.targetSide]||!str(x.target));
   const completeFlow=!!hpFlow&&Number.isSafeInteger(r.hpFlow.unknownEvents)&&r.hpFlow.unknownEvents===0&&!hpFlow.limited&&!incompleteHealing;
   // Source and target are independently attributable. A known healer
   // retains credit for a measured heal even when its recipient is unresolved.
   // Unknown source/target identities cannot be guessed from observed labels.
   const lostHealing=healingRows.filter(x=>optionalNum(x.amount)>0).map(x=>({x,target:identity(x.targetSide,str(x.target)),source:teams[x.sourceSide]?identity(x.sourceSide,str(x.source)):null}));
   for(const p of pokemon){
     p.observedMoves=Array.isArray(p.observedMoves)?p.observedMoves.slice(0,80).map(x=>({name:str(x.name,100),uses:num(x.uses)})).filter(x=>x.name&&x.uses>0):null;
     const side=p.franchiseName===teams.p1?'p1':'p2',matching=Object.values(obj(r.mons)).filter(m=>m?.side===side&&identity(side,m.species)?.formId===p.formId);
     p.observedItems=[...new Set(matching.flatMap(m=>Object.keys(obj(m.confirmedItems))).map(x=>str(x,100)).filter(Boolean))].slice(0,30);
     p.observedAbilities=Array.isArray(r.abilityEvidence?.events)?[...new Set(r.abilityEvidence.events.filter(e=>e?.side===side&&identity(side,e.pokemon)?.formId===p.formId&&['revealed','activated','effect','changed'].includes(e.kind)).map(e=>str(e.ability,80)).filter(Boolean))].slice(0,30):null;
     p.damageHealed=hpFlow?hpFlow.rows.filter(x=>x.direction==='healing'&&x.category!=='HP redistribution'&&x.targetTeam===p.franchiseName&&x.targetFormId===p.formId).reduce((n,x)=>n+x.amount,0):null;
     p.healingKnown=completeFlow&&!lostHealing.some(({x,target})=>!target&&potential(p,x.targetSide,str(x.target)));
     p.healingProvided=hpFlow?hpFlow.rows.filter(x=>x.direction==='healing'&&x.category!=='HP redistribution'&&x.sourceTeam===p.franchiseName&&x.sourceFormId===p.formId).reduce((n,x)=>n+x.amount,0):null;
     // Provided totals count only attributed recovery. Unknown sources are not assigned to recipients.
     p.healingProvidedKnown=completeFlow&&!lostHealing.some(({x,source})=>!source&&potential(p,x.sourceSide,str(x.source)));
   }
   const utility=projectUtility(r,pokemon,teams,identity,hpFlow,{battleObserved});
   const luckTeams=['p1','p2'].flatMap(side=>r.luck?.[side]&&typeof r.luck[side]==='object'?[{team:teams[side],...luck(r.luck[side])}]:[]);
   const luckPokemon=Object.entries(obj(r.luckPokemon)).slice(0,48).flatMap(([k,l])=>{
     const side=k.split('|')[0],species=str(l?.species||k.split('|')[1]);
     const resolved=identity(side,species);return teams[side]&&species&&(!projected.identityMap?.[side]||resolved)?[{species:resolved?.species||species,formId:resolved?.formId||formId(species),team:teams[side],...luck(l)}]:[];
   });
   const events=[];let eventsLimited=false;
   for(const m of Object.values(obj(r.mons))){
     if(!m?.species||!teams[m.side])continue;
     for(const [kind,log] of [['kill',m.killLog],['death',m.deathLog],['assist',m.assistLog]]){
       for(const e of arr(log)){
         if(events.length>=100){eventsLimited=true;break;}
         const event=projectAuditEvent(kind,m,e,teams[m.side],formId),resolved=identity(m.side,m.species);if(projected.identityMap?.[m.side]&&!resolved)continue;if(resolved){event.species=resolved.species;event.formId=resolved.formId;if(kind==='kill')event.killer=resolved.species;if(kind==='death')event.victim=resolved.species;}events.push(event);
       }
     }
   }
   // Preview completeness is side-specific. Six distinct resolved entries
   // establish a full lineup; an opponent's missing preview is irrelevant.
   const previewCoverage=Object.fromEntries(['p1','p2'].map(side=>{
     const preview=r.teamRoster?.[side];
     const ids=Array.isArray(preview)?preview.map(item=>identity(side,typeof item==='string'?item:item?.species||item?.name)?.formId||null):[];
     return [teams[side],ids.length===6&&ids.every(Boolean)&&new Set(ids).size===6];
   }));
   const battleView=!battleObserved&&projected.unresolvedRosterForms?buildStatsDetail([raw],aliases,project,resolve,formId,{battleObserved:true}).games[0]:null;
   games.push({id,parserRelease:/^\d+(?:\.\d+){0,3}$/.test(str(r.parserRelease,20))?str(r.parserRelease,20):null,parserVersion:optionalNum(r.parserVersion),week:String(r.week??r.round??'Unassigned').slice(0,80),format:str(r.format,100),uploadtime:num(r.uploadtime),teams:[a.franchiseName,b.franchiseName],coaches:[str(a.coachName,80)||null,str(b.coachName,80)||null],winner:winnerSide?teams[winnerSide]:null,winnerCoach:winnerSide?str((winnerSide==='p1'?a:b).coachName,80)||null:null,
     pokemon,utility,previewCoverage,scoutingLineups:projected.scoutingGames?.[0]?.lineups?.flatMap(l=>l.franchiseId===a.franchiseId?[{...l,franchiseName:a.franchiseName}]:l.franchiseId===b.franchiseId?[{...l,franchiseName:b.franchiseName}]:[])||null,hpFlow,luckTeams,luckPokemon,luckEvidence:luckEvidenceSummary(r.luckOpportunities),luckReference:projectReferenceStatus(r.luckOpportunities,teams,identity,r.parserRelease),misc:misc(r,teams,identity),events,eventsLimited,unresolvedRosterForms:projected.unresolvedRosterForms||0,observedTimingRecoveries:projected.observedTimingRecoveries||0,partialSideRosters:projected.partialSideRosters,...(projected.unresolvedDetails?.length?{rosterDiagnostics:projected.unresolvedDetails}:{}),...(battleView?{battleView}: {})});
 }
 games.sort((a,b)=>a.week.localeCompare(b.week,undefined,{numeric:true})||a.uploadtime-b.uploadtime||a.id.localeCompare(b.id));
 return {games,excluded,limited,limit:300};
}
