// Local-only; never upload the private replay export or per-replay evidence.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {utilityEvidence} from '../worker/lamina-utility-evidence.mjs';
import {utilityActors} from '../worker/lamina-utility-actors.mjs';
const path=process.argv[2];if(!path)throw Error('Usage: node tools/audit-utility-private-corpus.mjs PRIVATE_EXPORT.json');
const input=JSON.parse(readFileSync(path,'utf8'));
const source=readFileSync(new URL('../public/parser-v2.41.js',import.meta.url),'utf8');const w={SBL:{}};vm.runInNewContext(source,{window:w});
const totals={},hp={},pivots={},seen=new Set(),actorTotals={},actorUnallocated={};let actorChecks=0;const actorMetrics={completedPivots:'completedPivotEntries',ownHazardTypesCleared:'ownHazardTypesClearedByMove',otherHazardTypesCleared:'otherSideHazardTypesClearedByMove',ownClearTurns:'turnsWithOwnHazardClear'};let parsed=0,unknown=0,unmatched=0,transfers=0,unallocated=0,rawPivot=0,rawDrag=0,rawHazards=0,rawScreens=0,rawOwnClear=0,rawOtherClear=0,rawAbsorption=0,rawUnknownClear=0,sourceChecks=0;const records=new Map(input.records.map(x=>[x.replayId,x]));assert.equal(records.size,input.records.length);assert.equal(input.logs.length,records.size);assert.ok(records.size>=148);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6);
for(const l of input.logs){assert.ok(!seen.has(l.replayId));seen.add(l.replayId);assert.equal(createHash('sha256').update(l.raw.log).digest('hex'),l.logSha);assert.equal(records.get(l.replayId).logSha,l.logSha);
 const p=w.SBL.replays.parseLog(l.raw,l.replayId,{auditEvidence:true});const r=utilityEvidence(l.raw,p.hpFlow);assert.ok(r?.hpFlow);parsed++;
 const actors=utilityActors(l.raw);assert.ok(actors);for(const side of ['p1','p2'])for(const [metric,teamMetric] of Object.entries(actorMetrics)){assert.equal(actors.totals[side][metric],r.sides[side][teamMetric]);assert.equal(actors.rows.filter(x=>x.side===side).reduce((n,x)=>n+x[metric],0)+actors.unallocated[side][metric],actors.totals[side][metric]);actorChecks+=2;actorTotals[metric]=(actorTotals[metric]||0)+actors.totals[side][metric];actorUnallocated[metric]=(actorUnallocated[metric]||0)+actors.unallocated[side][metric];}
 const t=(regex)=>[...l.raw.log.matchAll(regex)].length;
 const rp=t(/^\|switch\|p[12]a: [^|]*\|[^|]*\|[^|]*\|\[from\] (?:move: )?(?:U-turn|Volt Switch|Flip Turn|Parting Shot|Teleport|Chilly Reception|Baton Pass|Shed Tail)(?:\||$)/gm);
 const rd=t(/^\|drag\|p[12]a:/gm);const rh=t(/^\|-sidestart\|p[12]: [^|]*\|(?:move: )?(?:Stealth Rock|Spikes|Toxic Spikes|Sticky Web)(?:\||$)/gm);const rs=t(/^\|-sidestart\|p[12]: [^|]*\|(?:move: )?(?:Reflect|Light Screen|Aurora Veil)(?:\||$)/gm);
 rawPivot+=rp;rawDrag+=rd;rawHazards+=rh;rawScreens+=rs;
 assert.equal(r.sides.p1.completedPivotEntries+r.sides.p2.completedPivotEntries,rp);assert.equal(r.sides.p1.forcedEntries+r.sides.p2.forcedEntries,rd);assert.equal(r.sides.p1.hazardPlacementEventsAgainst+r.sides.p2.hazardPlacementEventsAgainst,rh);assert.equal(r.sides.p1.screenPlacementEvents+r.sides.p2.screenPlacementEvents,rs);
 const clearLines=[...l.raw.log.matchAll(/^\|-sideend\|(p[12]): [^|]*\|(?:move: )?(Stealth Rock|Spikes|Toxic Spikes|Sticky Web)(?:\|([^\r\n]*))?$/gm)];let own=0,other=0,absorb=0,unclear=0;for(const [,s,c,tags=''] of clearLines){const a=tags.match(/\[of\] (p[12])a:/)?.[1];const m=tags.match(/\[from\] move: (Defog|Rapid Spin|Mortal Spin|Tidy Up)(?:\||$)/)?.[1];if(a&&m){if(a===s)own++;else other++;}else if(c==='Toxic Spikes'&&a===s&&!tags.includes('[from]'))absorb++;else unclear++;}rawOwnClear+=own;rawOtherClear+=other;rawAbsorption+=absorb;rawUnknownClear+=unclear;
 assert.equal(r.sides.p1.ownHazardTypesClearedByMove+r.sides.p2.ownHazardTypesClearedByMove,own);assert.equal(r.sides.p1.otherSideHazardTypesClearedByMove+r.sides.p2.otherSideHazardTypesClearedByMove,other);assert.equal(r.sides.p1.toxicSpikesAbsorptions+r.sides.p2.toxicSpikesAbsorptions,absorb);assert.equal(r.unallocatedClearEvents,unclear);
 for(const s of ['p1','p2']){for(const [k,v] of Object.entries(r.sides[s]))if(typeof v==='number')totals[k]=(totals[k]||0)+v;for(const [k,v] of Object.entries(r.sides[s].pivotMoves))pivots[k]=(pivots[k]||0)+v;for(const [k,v] of Object.entries(r.hpFlow.sides[s]))hp[k]=(hp[k]||0)+v;
 const a=r.hpFlow.sides[s],o=r.hpFlow.sides[s==='p1'?'p2':'p1'];close(a.hazardDamageTaken,o.opposingHazardDamageCredited+a.uncreditedHazardDamageTaken);
 for(const k of ['opposingHazardDamageCredited','allyHpRestored','opposingStatusDamageCredited']){close(a[k],r.hpFlow.sources.filter(x=>x.side===s).reduce((n,x)=>n+x[k],0));sourceChecks++;}}
 unknown+=r.hpFlow.unknownEvents??0;unmatched+=r.unmatchedConditionEnds;transfers+=r.sideTransfers;unallocated+=r.unallocatedClearEvents;
}
console.log(JSON.stringify({parsed,parserSha:createHash('sha256').update(source).digest('hex'),totals,pivots,hp,unknown,unmatched,transfers,unallocated,rawPivot,rawDrag,rawHazards,rawScreens,rawOwnClear,rawOtherClear,rawAbsorption,rawUnknownClear,sourceChecks,actorChecks,actorTotals,actorUnallocated},null,2));
if(unmatched)process.exitCode=1;
