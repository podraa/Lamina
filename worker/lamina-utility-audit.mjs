// Independent team-protocol reconciliation of the additive actor sidecar.
// Neither extractor reads or modifies official scoring or the parser registry.
import {captureUtility} from './lamina-utility-projection.mjs';
import {utilityEvidence} from './lamina-utility-evidence.mjs';
const sides=['p1','p2'];
const opposite=s=>s==='p1'?'p2':'p1';
const fields={completedPivots:'completedPivotEntries',ownHazardTypesCleared:'ownHazardTypesClearedByMove',otherHazardTypesCleared:'otherSideHazardTypesClearedByMove',ownClearTurns:'turnsWithOwnHazardClear',hazardsSet:'hazardPlacementEventsAgainst'};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
// Replay JSON logs may have reconnect player lines. Repetition of the same
// normalized name is fine; ambiguous/missing headers or outcome fail closed.
const name=x=>typeof x==='string'?x.trim().toLowerCase().replace(/[^a-z0-9]/g,''):'';
export function utilityParticipants(raw){
 const names={p1:new Set(),p2:new Set()},wins=[];
 if(typeof raw?.log!=='string')return null;
 for(const line of raw.log.split(/\r?\n/)){
  const p=line.split('|');
  if(p[1]==='player'&&names[p[2]]&&name(p[3]))names[p[2]].add(name(p[3]));
  if(p[1]==='win')wins.push(name(p[2]));
 }
 if(sides.some(s=>names[s].size!==1)||wins.length!==1)return null;
 const [p1]=names.p1,[p2]=names.p2,winner=wins[0];
 return p1!==p2&&[p1,p2].includes(winner)?{p1,p2,winner}:null;
}
export function matchesUtilityParticipants(raw,record){
 const p=utilityParticipants(raw);
 return !!p&&p.p1===name(record?.players?.p1)&&p.p2===name(record?.players?.p2)&&p.winner===name(record?.winner);
}
export function auditUtility(raw){
 const evidence=captureUtility(raw),reference=utilityEvidence(raw,null);
 if(!evidence||!reference)return {ok:false,reason:'unsupported_format_or_evidence_limit'};
 if(reference.unmatchedConditionEnds)return {ok:false,reason:'unmatched_condition_ends'};
 // A third, direct protocol count catches failures shared by stateful
 // implementations. It does not guess untagged attempts, reflections or clears.
 const lines=raw.log.split(/\r?\n/);
 const rawHazards=lines.filter(l=>/^\|-sidestart\|p[12](?:a)?: [^|]*\|(?:move: )?(?:Stealth Rock|Spikes|Toxic Spikes|Sticky Web)(?:\||$)/.test(l)).length;
 const rawPivots=lines.filter(l=>/^\|switch\|p[12]a: [^|]*\|[^|]*\|[^|]*\|.*\[from\] (?:move: )?(?:U-turn|Volt Switch|Flip Turn|Parting Shot|Teleport|Chilly Reception|Baton Pass|Shed Tail)(?:\||$)/.test(l)).length;
 const counts={},unallocated={},checks={value:0};
 if(!Array.isArray(evidence.rows)||evidence.rows.length>100)return {ok:false,reason:'invalid_actor_rows'};
 const seen=new Set();
 for(const row of evidence.rows){
  if(!sides.includes(row.side)||typeof row.species!=='string'||!row.species||row.species.length>100)return {ok:false,reason:'invalid_actor_identity'};
  const key=JSON.stringify([row.side,row.species]);if(seen.has(key))return {ok:false,reason:'duplicate_actor_identity'};seen.add(key);
  for(const metric of Object.keys(fields)){
   const entries=Object.entries(row.moves?.[metric]||{});
   if(!integer(row[metric])||entries.some(([move,n])=>!move||move.length>100||!integer(n))||entries.reduce((n,[,x])=>n+x,0)!==row[metric])return {ok:false,reason:'actor_move_balance'};
   checks.value++;
  }
 }
 for(const [metric,ref] of Object.entries(fields)){
  counts[metric]=0;unallocated[metric]=0;
  for(const side of sides){
   const total=evidence.totals[side][metric],unknown=evidence.unallocated[side][metric];
   const expected=reference.sides[metric==='hazardsSet'?opposite(side):side][ref];
   if(!integer(total)||!integer(unknown)||total!==expected||evidence.rows.filter(x=>x.side===side).reduce((n,r)=>n+r[metric],unknown)!==total)return {ok:false,reason:'team_actor_balance'};
   counts[metric]+=total;unallocated[metric]+=unknown;checks.value+=2;
  }
 }
 if(counts.hazardsSet!==rawHazards||counts.completedPivots!==rawPivots)return {ok:false,reason:'raw_protocol_balance'};
 checks.value+=2;
 return {ok:true,evidence,counts,unallocated,checks:checks.value};
}
