// Read-only utility evidence; never alters parser attribution or assigns speculative value.
const hazards=new Set(['Stealth Rock','Spikes','Toxic Spikes','Sticky Web']);
const screens=new Set(['Reflect','Light Screen','Aurora Veil']);
const clearMoves=new Set(['Defog','Rapid Spin','Mortal Spin','Tidy Up']);
const side=x=>/^(p[12])(?:[a-z])?(?::|$)/.exec(String(x||''))?.[1]??null;
const condition=x=>String(x||'').replace(/^move: /,'');
const fresh=()=>({hazardPlacementEventsAgainst:0,ownHazardTypesClearedByMove:0,otherSideHazardTypesClearedByMove:0,toxicSpikesAbsorptions:0,entriesWithHazardsPresent:0,forcedEntriesWithHazardsPresent:0,forcedEntries:0,screenPlacementEvents:0,turnStartsWithScreen:0});
export function utilityEvidence(raw,flow){
 if(typeof raw?.log!=='string')return null;
 const lines=raw.log.split(/\r?\n/),header=(op,val)=>{const a=lines.filter(x=>x.startsWith('|'+op+'|'));return a.length===1&&a[0].split('|')[2]===val;};
 if(!header('gen','9')||!header('gametype','singles'))return null;
 const result={version:1,sides:{p1:fresh(),p2:fresh()},unallocatedClearEvents:0,unmatchedConditionEnds:0,sideTransfers:0,hpFlow:null};
 const state={p1:new Set(),p2:new Set()};let turn=0;
 for(const line of lines){
  const p=line.split('|'),op=p[1],s=side(p[2]),c=condition(p[3]);
  if(op==='-sidestart'&&s&&(hazards.has(c)||screens.has(c))){
   state[s].add(c);const b=result.sides[s];
   if(hazards.has(c))b.hazardPlacementEventsAgainst++;else b.screenPlacementEvents++;
  }else if(op==='-sideend'&&s&&(hazards.has(c)||screens.has(c))){
   if(!state[s].delete(c)){result.unmatchedConditionEnds++;continue;}
   if(!hazards.has(c))continue;
   const from=p.slice(4).find(x=>x.startsWith('[from] move: '))?.slice(13);
   const actor=side(p.slice(4).find(x=>x.startsWith('[of] '))?.slice(5));
   if(clearMoves.has(from)&&actor){
    const b=result.sides[actor];b[actor===s?'ownHazardTypesClearedByMove':'otherSideHazardTypesClearedByMove']++;
   }else if(c==='Toxic Spikes'&&actor===s&&!p.slice(4).some(x=>x.startsWith('[from]')))result.sides[s].toxicSpikesAbsorptions++;
   else result.unallocatedClearEvents++;
  }else if(op==='-swapsideconditions'){
   [state.p1,state.p2]=[state.p2,state.p1];result.sideTransfers++;
  }else if((op==='switch'||op==='drag')&&s){
   const b=result.sides[s];if(op==='drag')b.forcedEntries++;
   if([...state[s]].some(x=>hazards.has(x))){b.entriesWithHazardsPresent++;if(op==='drag')b.forcedEntriesWithHazardsPresent++;}
  }else if(op==='turn'){
   const n=Number(p[2]);if(!Number.isSafeInteger(n)||n<=turn)continue;turn=n;
   for(const s of ['p1','p2'])if([...state[s]].some(x=>screens.has(x)))result.sides[s].turnStartsWithScreen++;
  }
 }
 // HP percentages refer to each recipient's own maximum, not raw damage.
 // Use the existing ledger only; do not infer a setter from the opposing side.
 if(flow?.version!==1||flow.unit!=='max-hp-percent'||!Array.isArray(flow.rows))return result;
 const hp={unknownEvents:flow.unknownEvents??null,sides:{p1:{hazardDamageTaken:0,opposingHazardDamageCredited:0,uncreditedHazardDamageTaken:0,allyHpRestored:0},p2:{hazardDamageTaken:0,opposingHazardDamageCredited:0,uncreditedHazardDamageTaken:0,allyHpRestored:0}},sources:[]};
 const sourceRows=new Map();
 function add(r,metric){
  const key=JSON.stringify([r.sourceSide,r.source]),b=sourceRows.get(key)??{side:r.sourceSide,species:r.source,opposingHazardDamageCredited:0,allyHpRestored:0};
  b[metric]+=r.amount;sourceRows.set(key,b);
 }
 for(const r of flow.rows){
  const hazard=r.direction==='damage'&&r.category==='Entry hazard',support=r.direction==='healing'&&r.category==='Team support';
  if(!hazard&&!support)continue;
  if(!Number.isFinite(r.amount)||r.amount<0||!['p1','p2'].includes(r.targetSide))return result;
  const known=['p1','p2'].includes(r.sourceSide)&&typeof r.source==='string'&&r.source.trim();
  if(hazard){
   hp.sides[r.targetSide].hazardDamageTaken+=r.amount;
   if(known&&r.sourceSide!==r.targetSide){hp.sides[r.sourceSide].opposingHazardDamageCredited+=r.amount;add(r,'opposingHazardDamageCredited');}
   else hp.sides[r.targetSide].uncreditedHazardDamageTaken+=r.amount;
  }
  if(support&&known&&r.sourceSide===r.targetSide&&typeof r.target==='string'&&r.target.trim()&&r.target!==r.source){
   hp.sides[r.sourceSide].allyHpRestored+=r.amount;add(r,'allyHpRestored');
  }
 }
 hp.sources=[...sourceRows.values()];result.hpFlow=hp;return result;
}
