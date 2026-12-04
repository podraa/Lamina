/** Public, league-scoped statistical projections only. No raw replay records,
 * usernames, battle chat, private notes, parser code, or account identifiers.
 * Calculations retain the original Stats luck and miscellaneous definitions. */
const str=(x,max=160)=>typeof x==='string'?x.trim().slice(0,max):'';
const num=x=>Number.isFinite(Number(x))&&Math.abs(Number(x))<=1e9?Number(x):0;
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
function misc(r,teams){
 if(!r.misc||typeof r.misc!=='object')return null;
 const m=obj(r.misc),counters={},events={},singles={};
 for(const k of counterFields)if(m[k]&&typeof m[k]==='object')counters[k]=Object.entries(obj(m[k])).slice(0,300).map(([name,v])=>[str(name),num(v)]).filter(x=>x[0]);
 for(const k of eventFields)if(Array.isArray(m[k]))events[k]=arr(m[k]).slice(0,100).map(x=>str(x?.pokemon)).filter(Boolean);
 for(const k of oneFields){const x=m[k];if(x?.pokemon)singles[k]={pokemon:str(x.pokemon),won:typeof x.won==='boolean'?x.won:null,move:str(x.move),count:num(x.count)};}
 const pokemon=Object.entries(obj(m.pokemon)).slice(0,48).flatMap(([k,x])=>{
   if(!x?.species)return [];
   const side=k.split('|')[0],team=teams[side];
   if(!team)return [];
   const fallback=Object.entries(obj(r.luckPokemon)).filter(([key,v])=>key.split('|')[0]===side&&v?.species===x.species).reduce((n,[,v])=>n+num(v.flinches),0);
   return [{species:str(x.species),team,crits:num(x.crits),flinches:num(x.flinches)||fallback,downs:num(x.downs),fallen:num(x.fallen)}];
 });
 return {counters,events,singles,pokemon,turns:m.longestBattle==null?null:num(m.longestBattle),switches:m.mostSwitchesInBattle?.count==null?null:num(m.mostSwitchesInBattle.count),
   comebacks:arr(m.comebackSides).map(x=>teams[x?.side]).filter(Boolean)};
}
export function buildStatsDetail(rows,aliases,project,resolve,formId){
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
   const projected=project([raw],aliases),teams={p1:a.franchiseName,p2:b.franchiseName};
   if(!projected.replaysAttributed){excluded++;continue;}
   const winnerSide=['p1','p2'].find(side=>norm(r.winner)&&norm(r.winner)===norm(r.players?.[side]));
   const pokemon=projected.pokemon.map(({franchiseId,...p})=>p);
   const luckTeams=['p1','p2'].flatMap(side=>r.luck?.[side]&&typeof r.luck[side]==='object'?[{team:teams[side],...luck(r.luck[side])}]:[]);
   const luckPokemon=Object.entries(obj(r.luckPokemon)).slice(0,48).flatMap(([k,l])=>{
     const side=k.split('|')[0],species=str(l?.species||k.split('|')[1]);
     return teams[side]&&species?[{species,formId:formId(species),team:teams[side],...luck(l)}]:[];
   });
   const events=[];let eventsLimited=false;
   for(const m of Object.values(obj(r.mons))){
     if(!m?.species||!teams[m.side])continue;
     for(const [kind,log] of [['kill',m.killLog],['death',m.deathLog],['assist',m.assistLog]]){
       for(const e of arr(log)){
         if(events.length>=100){eventsLimited=true;break;}
         events.push({kind,species:str(m.species),formId:formId(m.species),team:teams[m.side],turn:num(e?.turn??e?.turnNumber),victim:str(e?.victim),killer:str(e?.killer),cause:str(e?.cause??e?.type),damage:num(e?.damage??e?.damageAtRemoval??e?.damageContribution??e?.damageDealt),percent:num(e?.percent??e?.share??e?.damagePercent)});
       }
     }
   }
   games.push({id,week:String(r.week??r.round??'Unassigned').slice(0,80),format:str(r.format,100),uploadtime:num(r.uploadtime),teams:[a.franchiseName,b.franchiseName],winner:winnerSide?teams[winnerSide]:null,
     pokemon,luckTeams,luckPokemon,misc:misc(r,teams),events,eventsLimited,partialSideRosters:projected.partialSideRosters});
 }
 games.sort((a,b)=>a.week.localeCompare(b.week,undefined,{numeric:true})||a.uploadtime-b.uploadtime||a.id.localeCompare(b.id));
 return {games,excluded,limited,limit:300};
}
