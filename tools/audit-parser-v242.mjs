// Local-only acceptance; never commit logs or per-replay evidence.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const path=process.argv[2];if(!path)throw Error('Usage: node tools/audit-parser-v242.mjs PRIVATE_EXPORT.json');
const load=v=>{const s=readFileSync(new URL('../public/parser-v'+v+'.js',import.meta.url),'utf8'),window={SBL:{}};vm.runInNewContext(s,{window});return {sha:createHash('sha256').update(s).digest('hex'),parse:window.SBL.replays.parseLog};};
const old=load('2.41'),next=load('2.42'),data=JSON.parse(readFileSync(path,'utf8')),records=new Map(data.records.map(r=>[r.replayId,r])),seen=new Set();
assert.ok(records.size>=148);assert.equal(records.size,data.records.length);assert.equal(records.size,data.logs.length);
const fields=['mons','misc','winner','players','teamRoster','hpFlow','attribution','luck','luckPokemon','luckOpportunities','missImpact','damageCalcCases','abilityEvents'];
const out={baselineSha:old.sha,candidateSha:next.sha,parsed:0,changed:{},rareMoves:{batonPass:0,revivalBlessing:0}};
for(const l of data.logs){assert.ok(!seen.has(l.replayId));seen.add(l.replayId);assert.equal(createHash('sha256').update(l.raw.log).digest('hex'),l.logSha);assert.equal(records.get(l.replayId).logSha,l.logSha);
 const a=old.parse(l.raw,l.replayId,{auditEvidence:true}),b=next.parse(l.raw,l.replayId,{auditEvidence:true});assert.equal(b.parserRelease,'2.42');out.parsed++;
 for(const k of fields)if(JSON.stringify(a[k])!==JSON.stringify(b[k]))out.changed[k]=(out.changed[k]||0)+1;
 for(const [k,move] of [['batonPass','Baton Pass'],['revivalBlessing','Revival Blessing']])out.rareMoves[k]+=[...l.raw.log.matchAll(new RegExp('^\\|move\\|[^|]+\\|'+move+'\\|','gm'))].length;
}
console.log(JSON.stringify(out,null,2));if(Object.keys(out.changed).length)process.exitCode=1;
