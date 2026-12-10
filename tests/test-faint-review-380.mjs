import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewFaintAttribution} from '../worker/lamina-parser-audit.mjs';
import {parserFor,compareReplay} from '../tools/audit-replay-corpus.mjs';
const row={pokemon:'p1|Regieleki',turn:3,killer:null,cause:'Unattributed faint'};
const trace={targetSide:'p1',target:'Regieleki',turn:3,credited:false,hp:56,hpUnknown:false,lastDamageSource:'Lopunny-Mega',lastDamageCause:'Fake Out',lastDamageTurn:1,lastDamageLethal:false,lastMove:'Explosion',lastMoveSource:'Regieleki',lastMoveTurn:3};
const compare=(rows,traces,reported=rows.length,traceCount=traces.length)=>({candidate:{attribution:{unattributedFaints:reported},totals:{deaths:reported,kills:0}},evidence:{uncreditedFaints:rows,uncreditedFaintCount:reported,faintTrace:traces,faintTraceCount:traceCount}});
test('stale nonlethal Fake Out and own Explosion evidence are not an opposing KO',()=>{
 const r=reviewFaintAttribution(compare([row],[trace]));assert.equal(r.counts.possibleSacrifices,1);assert.equal(r.counts.possibleMissedCredit,0);
});
test('lethal Life Orb self-faint is distinct from missing opposing attribution',()=>{
 const r=reviewFaintAttribution(compare([{...row,cause:'item: Life Orb'}],[{...trace,hp:0,lastDamageSource:null,lastDamageCause:'item: Life Orb',lastDamageTurn:3,lastDamageLethal:true}]));
 assert.equal(r.counts.supportedSelfFaints,1);assert.deepEqual(r.issues,[]);
 const other=reviewFaintAttribution(compare([row],[{...trace,hp:0,lastDamageTurn:3,lastDamageLethal:true}]));
 assert.equal(other.counts.possibleMissedCredit,1);
});
test('truncation and ambiguous same-turn repeated faints do not silently pass',()=>{
 const r=reviewFaintAttribution(compare([row],[trace],2,3));assert.equal(r.unreviewed,1);assert.equal(r.traceComplete,false);assert.ok(r.issues.includes('Uncredited faint rows incomplete'));
 const dup=reviewFaintAttribution(compare([row,row],[trace,trace]));assert.equal(dup.counts.needsReview,2);
});
test('v2.30 preserves self-sacrifice after a stale hit, without changing official scoring',()=>{
 const raw={log:['|gen|9','|gametype|singles','|player|p1|A','|player|p2|B','|poke|p1|Regieleki','|poke|p2|Lopunny','|start','|switch|p1a: Regieleki|Regieleki|100/100','|switch|p2a: Lopunny|Lopunny|100/100','|turn|1','|move|p2a: Lopunny|Fake Out|p1a: Regieleki','|-damage|p1a: Regieleki|56/100','|turn|2','|turn|3','|move|p1a: Regieleki|Explosion|p2a: Lopunny','|-damage|p2a: Lopunny|20/100','|faint|p1a: Regieleki','|win|B'].join('\n')};
 const result=compareReplay(raw,'test',parserFor('2.30'),parserFor('2.30'));assert.equal(result.candidate.totals.kills,0);assert.equal(result.candidate.totals.deaths,1);assert.equal(result.evidence.faintReview.counts.supportedSelfFaints,1);assert.equal(result.changes.length,0);
});
