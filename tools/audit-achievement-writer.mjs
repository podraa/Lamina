// Full local parser + award-writer audit. Synthetic coach IDs only; no D1 writes.
// Build the reviewed parser bundle first with node tools/build-replay-parsers.mjs.
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {parsers,reviewedParsers} from '../worker/generated-parsers/index.mjs';
import {BATTLE_ACHIEVEMENTS,deriveVerifiedDurationAwards} from '../worker/lamina-battle-achievements.mjs';
import {calculateAchievementPreview} from '../worker/lamina-achievement-testing.mjs';
const [p,a]=process.argv.slice(2);if(!p||!a)throw Error('Provide private corpus and reviewed audit paths');
const corpus=JSON.parse(readFileSync(p)),records=JSON.parse(readFileSync(a)),idx=new Map(),seen=new Set();
const counts=Object.fromEntries(BATTLE_ACHIEVEMENTS.map(x=>[x.id,{battles:0,p1:0,p2:0,previewMatched:0,confirmationMatched:0}]));
const reasons={},scope={writerEvaluated:0,writerUnresolved:0,ordinaryEligible:0,scopedEligible:0};const versions=new Set();
for(const r of records){if(r.validated!==true||r.candidateVersion!=='2.39')continue;const k=JSON.stringify([r.replayId,r.logSha]);if(idx.has(k))throw Error('Duplicate reviewed record');idx.set(k,r);}
for(const [n,r] of corpus.logs.entries()){
 const key=JSON.stringify([r.replayId,r.logSha]),record=idx.get(key);if(seen.has(key)||!record||createHash('sha256').update(r.raw.log).digest('hex')!==r.logSha)throw Error('Unreviewed or changed replay');
 seen.add(key);const v=reviewedParsers.find(x=>x.version===record.candidateVersion&&x.sha===record.candidateSha);if(!v||!Object.hasOwn(parsers,v.sha))throw Error('Missing exact reviewed parser checksum');
 versions.add(v.sha);const id='gen9-audit-'+(n+1);
 const parsed=parsers[v.sha]({...r.raw},id),audit=parsers[v.sha]({...r.raw},id,{auditEvidence:true});
 if(JSON.stringify(parsed.players)!==JSON.stringify(audit.players)||parsed.winner!==audit.winner||JSON.stringify(parsed.teamRoster)!==JSON.stringify(audit.teamRoster))throw Error('Audit parser identity mismatch');
 const result=deriveVerifiedDurationAwards({leagueId:'local-audit',id,parsed,log:r.raw.log,coaches:{p1:'account:p1',p2:'account:p2'},auditParsed:audit});
 const preview=calculateAchievementPreview(r.raw.log,audit);
 if(new Set(preview.results.map(x=>x.id)).size!==115)throw Error('Preview catalogue coverage changed');
 for(const x of preview.results){const c=counts[x.id];if(!c)throw Error('Unknown preview definition');if(x.status==='matched')c.previewMatched++;if(x.confirmationStatus==='matched')c.confirmationMatched++;}
 if(result.status!=='evaluated'){scope.writerUnresolved++;const why=result.reason||'unresolved';reasons[why]=(reasons[why]||0)+1;continue;}
 scope.writerEvaluated++;if(result.batchStatus==='evaluated')scope.ordinaryEligible++;if(result.batchReason)reasons['batch:'+result.batchReason]=(reasons['batch:'+result.batchReason]||0)+1;
 const keys=new Set(),ids=new Set();for(const x of result.awards){if(!counts[x.achievementId]||!['account:p1','account:p2'].includes(x.coachId)||x.evidence?.side!==x.coachId.slice(8)||keys.has(x.key)||x.replayId!==id)throw Error('Invalid or duplicate award');keys.add(x.key);ids.add(x.achievementId);counts[x.achievementId][x.coachId.slice(8)]++;}
 for(const id of ids)counts[id].battles++;
}
if(!seen.size)throw Error('Empty corpus');
console.log(JSON.stringify({replays:seen.size,parserChecksums:[...versions],ruleCount:Object.keys(counts).length,scope:{writerEvaluated:scope.writerEvaluated,writerUnresolved:scope.writerUnresolved,batchEvaluated:scope.ordinaryEligible},reasons,counts,readOnly:true},null,2));
