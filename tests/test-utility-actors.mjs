import test from 'node:test';
import assert from 'node:assert/strict';
import {utilityActors} from '../worker/lamina-utility-actors.mjs';
import {utilityEvidence} from '../worker/lamina-utility-evidence.mjs';
const raw=lines=>({log:['|gen|9','|gametype|singles',...lines].join('\n')});
const setup=['|poke|p1|Mew','|poke|p1|Corviknight','|poke|p2|Pikachu','|switch|p1a: A|Mew|100/100','|switch|p2a: B|Pikachu|100/100'];
test('pivot source is departing actor, not incoming mon; failed attempt receives nothing',()=>{
 const r=utilityActors(raw([...setup,'|turn|1','|move|p1a: A|U-turn|p2a: B','|-fail|p1a: A','|turn|2','|move|p1a: A|U-turn|p2a: B','|switch|p1a: C|Corviknight|100/100|[from] U-turn']));
 assert.equal(r.rows[0].species,'Mew');assert.equal(r.rows[0].completedPivots,1);assert.equal(r.totals.p1.completedPivots,1);assert.equal(r.unallocated.p1.completedPivots,0);
});
test('stale or missing move context is kept at team level',()=>{
 const r=utilityActors(raw([...setup,'|turn|1','|move|p1a: A|U-turn|p2a: B','|turn|2','|switch|p1a: C|Corviknight|100/100|[from] U-turn']));
 assert.equal(r.unallocated.p1.completedPivots,1);assert.equal(r.rows.length,0);
});
test('explicit hazard clearance attributes actual actor and does not double count a turn',()=>{
 const input=raw([...setup,'|turn|1','|-sidestart|p1: A|Spikes','|-sidestart|p1: A|Stealth Rock','|-sideend|p1: A|Spikes|[from] move: Defog|[of] p1a: A','|-sideend|p1: A|Stealth Rock|[from] move: Defog|[of] p1a: A']);
 const r=utilityActors(input),e=utilityEvidence(input);
 assert.equal(r.rows[0].ownHazardTypesCleared,2);assert.equal(r.rows[0].ownClearTurns,1);
 assert.equal(r.totals.p1.ownHazardTypesCleared,e.sides.p1.ownHazardTypesClearedByMove);
});
test('unrevealed potential Illusion stays unallocated; revealed stint resolves earlier clearance',()=>{
 const prefix=['|poke|p1|Zoroark','|poke|p1|Mew','|poke|p2|Pikachu','|switch|p1a: A|Mew|100/100','|turn|1','|-sidestart|p1: A|Spikes','|-sideend|p1: A|Spikes|[from] move: Defog|[of] p1a: A'];
 const a=utilityActors(raw(prefix));assert.equal(a.unallocated.p1.ownHazardTypesCleared,1);
 const b=utilityActors(raw([...prefix,'|replace|p1a: Z|Zoroark']));
 assert.equal(b.rows[0].species,'Zoroark');assert.equal(b.rows[0].ownHazardTypesCleared,1);
});
test('transformed or changed battle form does not replace entry identity',()=>{
 const r=utilityActors(raw([...setup,'|-transform|p1a: A|p2a: B','|detailschange|p1a: A|Mew-Mega','|turn|1','|-sidestart|p1: A|Spikes','|-sideend|p1: A|Spikes|[from] move: Rapid Spin|[of] p1a: A']));
 assert.equal(r.rows[0].species,'Mew');
});
