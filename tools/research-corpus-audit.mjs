// Offline research inventory. No network or DB writes; never emits raw logs, links or names.
import {readFileSync,readdirSync,writeFileSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const target='gen9championsnatdexdraft';
const maxBytes=512*1024,maxLines=10000;
const unique=xs=>[...new Set(xs.filter(Boolean))].sort();
export function inspectLog(raw,approved=[]){
 if(typeof raw?.log!=='string'||Buffer.byteLength(raw.log)>maxBytes) return {status:'invalid',reason:'missing-or-oversized-log'};
 const lines=raw.log.split(/\r?\n/);
 if(lines.length>maxLines)return {status:'invalid',reason:'line-limit'};
 const rows=lines.map(x=>x.split('|')).filter(x=>x[0]===''&&x[1]);
 const values=k=>unique(rows.filter(x=>x[1]===k).map(x=>norm(x[2])));
 const formats=unique([norm(raw.formatid),norm(raw.format),...values('tier')]);
 const gens=values('gen'),types=values('gametype');
 const rules=unique(rows.filter(x=>x[1]==='rule').map(x=>String(x[2]||'').trim()));
 const rulesFingerprint=sha(JSON.stringify(rules));
 const winner=rows.filter(x=>x[1]==='win'&&x[2]);
 const tie=rows.some(x=>x[1]==='tie');
 const players=unique(rows.filter(x=>x[1]==='player'&&x[2]&&x[3]).map(x=>x[2]));
 const turns=rows.filter(x=>x[1]==='turn').map(x=>Number(x[2]));
 const events={};for(const x of rows){const key=x[1];if(/^-?[a-z][a-z0-9]*$/i.test(key))events[key]=(events[key]||0)+1;}
 const signals={turns:turns.length,preview:!!events.poke,health:!!(events['-damage']||events['-heal']||events.switch),weather:!!events['-weather'],sideConditions:!!(events['-sidestart']||events['-sideend']),items:!!(events['-item']||events['-enditem']),abilities:!!(events['-ability']||events['-endability']),identityChanges:!!(events.replace||events.detailschange||events['-formechange']||events['-transform'])};
 const base={logSha:sha(raw.log.replace(/\r\n/g,'\n')),rulesFingerprint,ruleCount:rules.length,signals,events};
 if(winner.length!==1||tie||!turns.length||turns.some((n,i)=>!Number.isInteger(n)||n<1||(i&&n<=turns[i-1]))||!players.includes('p1')||!players.includes('p2'))return {...base,status:'invalid',reason:'incomplete-or-invalid-battle'};
 if(formats.some(x=>x!==target)||gens.some(x=>x!=='9')||types.some(x=>x!=='singles')||players.some(x=>!['p1','p2'].includes(x)))return {...base,status:'incompatible',reason:'format-generation-or-game-type-mismatch'};
 if(!formats.length||gens.length!==1||types.length!==1)return {...base,status:'unknown',reason:'missing-format-generation-or-game-type'};
 if(!rules.length||!approved.includes(rulesFingerprint))return {...base,status:'candidate',reason:'ruleset-not-approved'};
 return {...base,status:'compatible',reason:'observed-rules-approved'};
}
export function auditDirectory(directory,approved=[]){
 if(!Array.isArray(approved)||approved.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x)))throw Error('Ruleset approvals must be SHA-256 strings');
 const files=readdirSync(directory).filter(p=>/\.(json|txt|log)$/i.test(p)&&statSync(resolve(directory,p)).isFile()).sort();
 const rows=[],seen=new Map(),counts={compatible:0,candidate:0,incompatible:0,unknown:0,invalid:0,duplicate:0,conflicting:0};
 for(const name of files){
  let row;
  try{
   const p=resolve(directory,name);
   if(statSync(p).size>maxBytes*3)throw Error('size');
   const source=readFileSync(p,'utf8'),raw=extname(name).toLowerCase()==='.json'?JSON.parse(source):{log:source};
   row=inspectLog(raw,approved);
  }catch{row={status:'invalid',reason:'unreadable-or-invalid-file'};}
  if(row.logSha&&seen.has(row.logSha)){
   const prior=seen.get(row.logSha);
   if(prior.status!==row.status&&prior.status!=='conflicting'){counts[prior.status]--;prior.status='conflicting';prior.reason='duplicate-log-metadata-conflict';counts.conflicting++;}
   counts.duplicate++;continue;
  }
  if(row.logSha)seen.set(row.logSha,row);
  rows.push(row);counts[row.status]++;
 }
 const rulesets={};for(const r of rows){if(r.rulesFingerprint){const x=rulesets[r.rulesFingerprint]??={ruleCount:r.ruleCount,compatible:0,candidate:0,incompatible:0,unknown:0,invalid:0,conflicting:0};x[r.status]++;}}
 return {version:1,scope:'local supplied logs only; not live database',target,files:files.length,uniqueRecords:rows.length,counts,rulesets,rows,limitations:['Approval requires independent rules and simulator review; fingerprint is only visible rule declarations.','Exact log deduplication only; identity/version conflicts require a private manifest review.','Signals indicate protocol events, not validated state reconstruction or field absence.','Unknown, candidate and conflicting records are not compatible.','Missing downloads cannot be counted from this directory; reconcile against authorised inventory.']};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [dir,out,approvals]=process.argv.slice(2);
 if(!dir||!out)throw Error('Usage: node tools/research-corpus-audit.mjs <private-log-directory> <private-report.json> [approved-rule-fingerprints.json]');
 const report=auditDirectory(dir,approvals?JSON.parse(readFileSync(approvals,'utf8')):[]);
 writeFileSync(out,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({files:report.files,counts:report.counts,scope:report.scope}));
}
