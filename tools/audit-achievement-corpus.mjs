// Offline, read-only validation. Usage: node tools/audit-achievement-corpus.mjs corpus.json parser-audit.json
// Only aggregate rule counts leave this process; no replay IDs, logs or identities.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {calculateAchievementPreview} from '../worker/lamina-achievement-testing.mjs';
import {BATTLE_ACHIEVEMENTS} from '../worker/lamina-battle-achievements.mjs';
const [corpusPath,auditPath]=process.argv.slice(2);
if(!corpusPath||!auditPath)throw Error('Supply the private corpus and reviewed parser audit locally');
const corpus=JSON.parse(readFileSync(corpusPath,'utf8')),audits=JSON.parse(readFileSync(auditPath,'utf8'));
const index=new Map(),seen=new Set(),totals=new Map(),enabled=new Set(BATTLE_ACHIEVEMENTS.map(x=>x.id));
for(const a of audits){if(a.validated!==true||a.candidateVersion!=='2.39')continue;const k=JSON.stringify([a.replayId,a.logSha]);if(index.has(k))throw Error('Duplicate parser audit key');index.set(k,a);}
for(const r of corpus.logs){
 const log=r.raw.log,key=JSON.stringify([r.replayId,r.logSha]);
 if(seen.has(key)||createHash('sha256').update(log).digest('hex')!==r.logSha||!index.has(key))throw Error('Duplicate, changed or unmatched replay evidence');
 seen.add(key);
 const a=index.get(key),e=a.comparison.evidence;
 const teamRoster={p1:[],p2:[]};
 for(const l of log.split(/\r?\n/)){const p=l.split('|');if(p[1]==='poke'&&Object.hasOwn(teamRoster,p[2]))teamRoster[p[2]].push(p[3].split(',')[0]);}
 const audit={teamRoster,hpFlow:e.hpFlow,auditEvidence:{faintTrace:e.faintTrace,faintTraceCount:e.faintTraceCount},attribution:a.comparison.candidate.attribution,luckOpportunities:e.luckOpportunities};
 const result=calculateAchievementPreview(log,audit);
 if(new Set(result.results.map(x=>x.id)).size!==result.results.length)throw Error('Duplicate rule in preview');
 for(const rule of result.results){
  if(!totals.has(rule.id))totals.set(rule.id,{id:rule.id,awardEnabled:enabled.has(rule.id),matched:0,'not-matched':0,unresolved:0,recipientP1:0,recipientP2:0,unknownRecipient:0});
  const t=totals.get(rule.id);t[rule.status]++;
  if(rule.status==='matched'){
   const evidence=Array.isArray(rule.evidence)?rule.evidence:[];
   const sides=new Set([rule.side,...evidence.map(e=>e?.side)].filter(s=>s==='p1'||s==='p2'));
   if(sides.has('p1'))t.recipientP1++;
   if(sides.has('p2'))t.recipientP2++;
   if(!sides.size)t.unknownRecipient++;
  }
 }
}
if(!seen.size)throw Error('Empty corpus');
console.log(JSON.stringify({replays:seen.size,parser:'2.39',ruleCount:totals.size,readOnly:true,counts:[...totals.values()].sort((a,b)=>a.id.localeCompare(b.id))},null,2));
