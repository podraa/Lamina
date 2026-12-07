// Private offline corpus bundle audit and lossless protocol-event staging.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {inspectLog} from './research-corpus-audit.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
export function stageEvents(log,battleKey){
 let turn=null;
 return log.split(/\r?\n/).flatMap((line,index)=>{
  if(!line.startsWith('|'))return [];
  const [,type,...fields]=line.split('|');
  if(!type)return [];
  if(type==='turn')turn=/^[1-9][0-9]*$/.test(fields[0])?Number(fields[0]):null;
  return [{battleKey,index,turn,type,fields,actorId:null,targetId:null,evidence:'observed-protocol',resolution:'unresolved',sourceIndices:[index],before:null,after:null}];
 });
}
export function auditBundle(bundle){
 if(bundle?.version!==1||!Array.isArray(bundle.records)||!bundle.inventory)throw Error('Invalid bundle');
 const seen=new Set(),hashes=new Map(),rows=[],ledger=[];
 for(const r of bundle.records){
  if(typeof r.battleId!=='string'||!/^[a-z0-9][a-z0-9-]{4,179}$/i.test(r.battleId)||/-[a-z0-9]{31}pw$/i.test(r.battleId)||seen.has(r.battleId))throw Error('Invalid or duplicate battle identity');
  seen.add(r.battleId);
  if(!Array.isArray(r.scopes)||!r.scopes.length||r.scopes.some(s=>!['historical','current'].includes(s)))throw Error('Invalid scope');
  const battleKey=sha(r.battleId),row={battleKey,scopes:r.scopes,acquisition:r.status};
  rows.push(row);
  if(r.status!=='retrieved'){row.status='unavailable';continue;}
  if(typeof r.raw?.log!=='string'||sha(r.raw.log)!==r.hubSha){row.status='integrity-failed';continue;}
  Object.assign(row,inspectLog(r.raw));
  if(!row.logSha)continue;
  const prior=hashes.get(row.logSha);
  if(prior){prior.status='identity-conflict';row.status='identity-conflict';continue;}
  hashes.set(row.logSha,row);
  if(row.status==='candidate')ledger.push(...stageEvents(r.raw.log,battleKey));
 }
 const counts={};for(const r of rows)counts[r.status]=(counts[r.status]||0)+1;
 const scoped={};for(const s of ['historical','current']){
  const listed=rows.filter(r=>r.scopes.includes(s)).length;
  scoped[s]={listed,reported:bundle.inventory[s]?.count??null,limited:bundle.inventory[s]?.limited??null,reconciled:listed===bundle.inventory[s]?.count&&bundle.inventory[s]?.limited===false};
 }
 const eligible=new Set(rows.filter(r=>r.status==='candidate').map(r=>r.battleKey));
 return {version:1,counts,scoped,rows,ledger:ledger.filter(e=>eligible.has(e.battleKey)),limitations:['No ruleset or simulator approvals applied; compatible count is zero.','Hub scope is not a complete historical database census; league/season membership unavailable.','Event staging preserves raw protocol fields privately, not reconstructed state or stable individual identities.','Hidden sets, rounded HP, identity changes and incomplete action boundaries require separate reconstruction.','No features, scores or attribution computed.']};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('Usage: node tools/research-corpus-bundle.mjs <private-bundle.json> <private-audit.json>');
 const report=auditBundle(JSON.parse(readFileSync(input,'utf8')));
 writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify({counts:report.counts,scoped:report.scoped,stagedEvents:report.ledger.length}));
}
