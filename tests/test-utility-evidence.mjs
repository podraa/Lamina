import test from 'node:test';
import assert from 'node:assert/strict';
import {utilityEvidence} from '../worker/lamina-utility-evidence.mjs';
const raw=lines=>({log:['|gen|9','|gametype|singles',...lines].join('\n')});
test('hazard placements, entries and explicit own/other clears remain distinct',()=>{
 const r=utilityEvidence(raw(['|turn|1','|-sidestart|p2: B|move: Spikes','|-sidestart|p2: B|Spikes','|switch|p2a: B|Mew|100/100','|drag|p2a: B|Pikachu|100/100','|-sideend|p2: B|Spikes|[from] move: Defog|[of] p1a: A','|switch|p2a: B|Mew|100/100']));
 assert.equal(r.sides.p2.hazardPlacementEventsAgainst,2);
 assert.equal(r.sides.p2.entriesWithHazardsPresent,2);
 assert.equal(r.sides.p2.forcedEntriesWithHazardsPresent,1);
 assert.equal(r.sides.p1.otherSideHazardTypesClearedByMove,1);
 assert.equal(r.sides.p2.ownHazardTypesClearedByMove,0);
 assert.equal(r.hpFlow,null);
});
test('Court Change transfers active conditions; count screen coverage once per observed turn',()=>{
 const r=utilityEvidence(raw(['|-sidestart|p2: B|Stealth Rock','|-sidestart|p1: A|Reflect','|turn|1','|-swapsideconditions','|turn|2','|switch|p1a: A|Mew|100/100','|-sideend|p1: A|Stealth Rock|[from] move: Rapid Spin|[of] p1a: A','|-sideend|p1: A|Stealth Rock|[from] move: Rapid Spin|[of] p1a: A']));
 assert.equal(r.sideTransfers,1);assert.equal(r.sides.p1.turnStartsWithScreen,1);assert.equal(r.sides.p2.turnStartsWithScreen,1);
 assert.equal(r.sides.p1.entriesWithHazardsPresent,1);assert.equal(r.sides.p1.ownHazardTypesClearedByMove,1);assert.equal(r.unmatchedConditionEnds,1);
});
test('HP flow credits only known supported opposing sources and distinct ally healing',()=>{
 const r=utilityEvidence(raw([]),{version:1,unit:'max-hp-percent',unknownEvents:1,rows:[
 {direction:'damage',category:'Entry hazard',source:'Mew',sourceSide:'p1',target:'Pikachu',targetSide:'p2',amount:12},
 {direction:'damage',category:'Entry hazard',targetSide:'p2',amount:6},
 {direction:'healing',category:'Team support',source:'Mew',sourceSide:'p1',target:'Slowbro',targetSide:'p1',amount:40},
 {direction:'healing',category:'Team support',source:'Mew',sourceSide:'p1',target:'Mew',targetSide:'p1',amount:20}]});
 assert.equal(r.hpFlow.sides.p1.opposingHazardDamageCredited,12);assert.equal(r.hpFlow.sides.p2.hazardDamageTaken,18);
 assert.equal(r.hpFlow.sides.p2.uncreditedHazardDamageTaken,6);assert.equal(r.hpFlow.sides.p1.allyHpRestored,40);
 assert.equal(r.hpFlow.sources.length,1);assert.equal(r.hpFlow.unknownEvents,1);
});
test('unsupported format and invalid HP flow fail closed',()=>{
 assert.equal(utilityEvidence({log:'|gen|9\n|gametype|doubles'}),null);
 assert.equal(utilityEvidence(raw([]),{version:1,unit:'max-hp-percent',rows:[{direction:'damage',category:'Entry hazard',amount:-1,targetSide:'p2'}]}).hpFlow,null);
});

test('count tagged completed pivots, not move attempts, and count clearance turns separately from types',()=>{
 const r=utilityEvidence(raw(['|turn|1','|move|p1a: A|U-turn|p2a: B','|-fail|p1a: A','|turn|2','|move|p1a: A|Volt Switch|p2a: B','|switch|p1a: C|Mew|100/100|[from] Volt Switch','|drag|p2a: D|Pikachu|100/100','|-sidestart|p1: A|Stealth Rock','|-sidestart|p1: A|Spikes','|-sideend|p1: A|Stealth Rock|[from] move: Defog|[of] p1a: C','|-sideend|p1: A|Spikes|[from] move: Defog|[of] p1a: C']));
 assert.equal(r.sides.p1.completedPivotEntries,1);
 assert.deepEqual(r.sides.p1.pivotMoves,{'Volt Switch':1});
 assert.equal(r.sides.p2.forcedEntries,1);
 assert.equal(r.sides.p1.ownHazardTypesClearedByMove,2);
 assert.equal(r.sides.p1.turnsWithOwnHazardClear,1);
});
test('status pressure and actual ally healing preserve source and distinguish self/unknown recovery',()=>{
 const r=utilityEvidence(raw([]),{version:1,unit:'max-hp-percent',rows:[
 {direction:'damage',category:'Status',effect:'Burn',source:'Mew',sourceSide:'p1',target:'Pikachu',targetSide:'p2',amount:12},
 {direction:'damage',category:'Status',effect:'Poison',source:'Pikachu',sourceSide:'p2',target:'Pikachu',targetSide:'p2',amount:6},
 {direction:'damage',category:'Status',effect:'Confusion',targetSide:'p2',amount:10},
 {direction:'healing',category:'Team support',source:'Mew',sourceSide:'p1',target:'Slowbro',targetSide:'p1',amount:40},
 {direction:'healing',category:'Team support',source:'Mew',sourceSide:'p1',target:'Mew',targetSide:'p1',amount:20},
 {direction:'healing',category:'Team support',target:'Slowbro',targetSide:'p1',amount:5}]});
 assert.equal(r.hpFlow.sides.p1.opposingStatusDamageCredited,12);
 assert.equal(r.hpFlow.sides.p2.statusDamageTaken,18);
 assert.equal(r.hpFlow.sides.p1.teamSupportHealingReceived,65);
 assert.equal(r.hpFlow.sides.p1.allyHpRestored,40);
 assert.equal(r.hpFlow.sides.p1.unallocatedTeamSupportHealing,5);
 assert.equal(r.hpFlow.sources[0].opposingStatusDamageCredited,12);
});
