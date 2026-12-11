import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {formatEvidence,referenceParalysis,auditRawActionChecks,profileFromReplayId} from '../worker/lamina-luck-format.mjs';
import {reviewLuckOpportunities} from '../worker/lamina-luck-review.mjs';
const w={SBL:{}};vm.runInNewContext(readFileSync(new URL('../public/parser-v2.36.js',import.meta.url),'utf8'),{window:w});
const parse=(profile,lines)=>{const champions=profile==='champions-gen9',formatid=champions?'gen9championsnatdexdraft':'gen9natdexdraft';const raw={formatid,log:['|gen|9','|gametype|singles','|tier|'+(champions?'[Gen 9 Champions] NatDex Draft':'[Gen 9] NatDex Draft'),'|player|p1|A','|player|p2|B','|poke|p1|Mew','|poke|p2|Pikachu','|switch|p1a: Mew|Mew|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|turn|1','|-status|p1a: Mew|par',...lines,'|win|A'].join('\n')};return {raw,ledger:w.SBL.replays.parseLog(raw,'gen9-test',{auditEvidence:true}).luckOpportunities};};
test('Champions profile has different paralysis reference, never standard scoring approval',()=>{
 const {raw,ledger}=parse('champions-gen9',['|cant|p1a: Mew|par','|turn|2','|move|p1a: Mew|Tackle|p2a: Pikachu','|-damage|p2a: Pikachu|90/100']);
 assert.equal(formatEvidence(raw).profile,'champions-gen9');assert.equal(ledger.referenceProfile,'champions-gen9');
 const p=ledger.rows.filter(r=>r.kind==='paralysis');assert.equal(p.length,2);assert.ok(p.every(r=>r.probability===.875));
 const fingerprint='a'.repeat(64),r=reviewLuckOpportunities(ledger,{rulesetFingerprint:fingerprint,approvedRulesets:[fingerprint]});
 assert.equal(r.verifiedCandidates,0);assert.ok(r.rows.filter(x=>x.kind==='paralysis').every(x=>x.probability===.875));
 assert.equal(referenceParalysis('unknown'),null);assert.equal(formatEvidence({...raw,formatid:'gen9natdexdraft'}).profile,'unknown');assert.equal(profileFromReplayId('gen9championsnatdexdraft-123'),'champions-gen9');
});
test('still-tagged ordinary moves are successful paralysis checks; called moves excluded',()=>{
 const {raw,ledger}=parse('standard-gen9',['|move|p1a: Mew|Sucker Punch||[still]','|-fail|p1a: Mew','|turn|2','|move|p1a: Mew|Meteor Beam||[still]','|-prepare|p1a: Mew|Meteor Beam','|turn|3','|move|p1a: Mew|Tackle|p2a: Pikachu|[from] move: Sleep Talk']);
 const rows=ledger.rows.filter(x=>x.kind==='paralysis');assert.equal(rows.length,2);assert.ok(rows.every(x=>x.outcome==='acted'&&x.probability===.75));
 const a=auditRawActionChecks(raw.log,ledger.rows);assert.equal(a.issues.length,0);assert.equal(a.counts.paralysis.rawSuccess,2);
 assert.equal(auditRawActionChecks(raw.log,ledger.rows.filter(r=>r.turn!==1)).counts.paralysis.missing,1);
});
test('confusion can be passed even if subsequent paralysis prevents move',()=>{
 const {raw,ledger}=parse('standard-gen9',['|-start|p1a: Mew|confusion','|-activate|p1a: Mew|confusion','|cant|p1a: Mew|par']);
 assert.ok(ledger.rows.some(r=>r.kind==='confusion'&&r.outcome==='acted-observed'));
 assert.equal(auditRawActionChecks(raw.log,ledger.rows).issues.length,0);
});
test('unknown and Champions profiles never inherit standard freeze or accuracy probabilities',()=>{
 for(const profile of ['unknown','champions-gen9']){
 const actor={side:'p1',pokemon:'Mew'},target={side:'p2',pokemon:'Pikachu'},rows=[{kind:'accuracy',actor,target,turn:1,move:'Focus Blast',outcome:'hit',context:{stageGravityProbability:.7}},{kind:'freeze',actor,target:null,turn:2,outcome:'blocked-action-observed',context:{checkEvidence:'explicit-freeze-cant'}}];
 const r=reviewLuckOpportunities({version:4,enabled:true,referenceProfile:profile,rows,counts:{accuracy:1,freeze:1}});
 assert.ok(r.rows.every(x=>x.probability===null));assert.equal(r.verifiedCandidates,0);
 }
});
