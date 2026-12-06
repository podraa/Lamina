// Offline Replay Parser Lab: compare the same raw corpus with immutable parser
// versions; optional human-reviewed expectations supply correctness evidence.
// Usage: node tools/audit-replay-corpus.mjs <directory> [expected.json] [output.json]
// No network, no database writes, no raw battle log or player names in report.
import {readFileSync,readdirSync,writeFileSync,statSync} from 'node:fs';
import {resolve,basename,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
export const parserFor=version=>{
 if(!/^\d+\.\d+$/.test(version))throw Error('Invalid parser version');
 const source=readFileSync(new URL('../public/parser-v'+version+'.js',import.meta.url),'utf8'),window={SBL:{}};
 vm.runInNewContext(source,{window},{timeout:5000});
 return {version,sha:createHash('sha256').update(source).digest('hex'),parse:window.SBL.replays.parseLog};
};
const metrics=['appearances','sentOut','leads','switches','kills','deaths','assists','damageDealt','damageTaken','directDamage','indirectDamage'];
const n=x=>Number.isFinite(x)?x:0;
export function inspectParsed(r){
 const issues=[],mons=Object.values(r?.mons||{}),sum=k=>mons.reduce((a,m)=>a+n(m[k]),0),eq=(a,b)=>Math.abs(a-b)<1e-7;
 if(!r?.winner||!r?.players?.p1||!r?.players?.p2||!mons.length)issues.push('Incomplete completed battle');
 for(const m of mons){
  const k=m.side+' '+m.species;
  for(const field of metrics)if(!Number.isFinite(m[field])||m[field]<0)issues.push(k+': invalid '+field);
  if(!eq(n(m.damageDealt),n(m.directDamage)+n(m.indirectDamage)))issues.push(k+': damage split mismatch');
  for(const [field,log] of [['kills','killLog'],['deaths','deathLog'],['assists','assistLog']])if(n(m[field])!==(m[log]||[]).length)issues.push(k+': '+field+' and log disagree');
 }
 const a=r?.attribution;
 if(a){
  if(!eq(a.observedDamage,a.creditedDirect+a.creditedIndirect+a.unattributedDamage))issues.push('Damage attribution does not reconcile');
  if(!eq(sum('damageTaken'),a.observedDamage))issues.push('Received damage does not reconcile');
  if(!eq(sum('damageDealt'),a.creditedDirect+a.creditedIndirect))issues.push('Credited damage does not reconcile');
  if(sum('kills')+a.unattributedFaints!==sum('deaths'))issues.push('Faint attribution does not reconcile');
 }
 if(sum('kills')>sum('deaths'))issues.push('More credited KOs than actual faints');
 return {issues,totals:Object.fromEntries(metrics.map(k=>[k,sum(k)])),attribution:a??null,warnings:(r.parseWarnings||[]).map(w=>({turn:w.turn,code:w.code}))};
}
const labels=r=>Object.fromEntries(Object.values(r.mons||{}).map(m=>[m.side+'|'+m.species,Object.fromEntries(metrics.map(k=>[k,m[k]??null]))]));
export function compareReplay(raw,id,base,candidate,expected=null){
 const b=base.parse(raw,id),c=candidate.parse(raw,id),old=labels(b),next=labels(c),checks=[];
 const changes=[];
 for(const k of new Set([...Object.keys(old),...Object.keys(next)])){
  for(const metric of metrics){const before=old[k]?.[metric]??null,after=next[k]?.[metric]??null;if(before!==after)changes.push({pokemon:k,metric,before,after});}
 }
 for(const [key,values] of Object.entries(expected?.pokemon||{}))for(const [metric,value] of Object.entries(values)){
  if(!metrics.includes(metric))throw Error('Unknown expected metric: '+metric);
  checks.push({pokemon:key,metric,expected:value,actual:next[key]?.[metric]??null,pass:next[key]?.[metric]===value});
 }
 if(expected&&Object.hasOwn(expected,'winnerSide')){const actual=c.winner===c.players?.p1?'p1':c.winner===c.players?.p2?'p2':null;checks.push({metric:'winnerSide',expected:expected.winnerSide,actual,pass:expected.winnerSide===actual});}
 return {id,baseline:inspectParsed(b),candidate:inspectParsed(c),changes,checks,reviewRequired:changes.length>0||!!c.attribution?.invalidHpEvents||!!c.attribution?.unattributedFaints};
}
function readRaw(path){
 const source=readFileSync(path,'utf8');
 if(extname(path)==='.txt')return {log:source};
 const raw=JSON.parse(source);if(typeof raw?.log!=='string')throw Error('Raw Showdown JSON log required');return raw;
}
export function auditDirectory(directory,expected={},base=parserFor('2.9'),candidate=parserFor('2.10')){
 const files=readdirSync(directory).filter(p=>/\.(json|txt)$/.test(p)&&statSync(resolve(directory,p)).isFile()).sort();
 const rows=[];
 for(const name of files){const path=resolve(directory,name),id=basename(name,extname(name));try{rows.push(compareReplay(readRaw(path),id,base,candidate,expected[id]??null));}catch(e){rows.push({id,error:String(e.message||e)});}}
 const errors=rows.filter(r=>r.error||r.candidate?.issues.length||r.checks?.some(c=>!c.pass)).length;
 return {baseline:{version:base.version,sha:base.sha},candidate:{version:candidate.version,sha:candidate.sha},files:files.length,errors,reviewRequired:rows.filter(r=>r.reviewRequired).length,expectedChecks:rows.reduce((n,r)=>n+(r.checks?.length||0),0),rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [directory,expectations,output='replay-audit.json']=process.argv.slice(2);
 if(!directory)throw Error('Provide a directory of raw .json or .txt replay logs');
 const result=auditDirectory(directory,expectations?JSON.parse(readFileSync(expectations,'utf8')):{});
 writeFileSync(output,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({files:result.files,errors:result.errors,reviewRequired:result.reviewRequired,expectedChecks:result.expectedChecks,output}));
 if(!result.files||result.errors)process.exitCode=1;
}
