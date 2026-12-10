// Offline Replay Parser Lab: compare the same raw corpus with immutable parser
// versions; optional human-reviewed expectations supply correctness evidence.
// Usage: node tools/audit-replay-corpus.mjs <directory> [expected.json] [output.json] [baselineVersion] [candidateVersion]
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
import {compareReplay} from '../worker/lamina-parser-audit.mjs';
export {inspectParsed,compareReplay} from '../worker/lamina-parser-audit.mjs';
function readRaw(path){
 const source=readFileSync(path,'utf8');
 if(extname(path)==='.txt')return {log:source};
 const raw=JSON.parse(source);if(typeof raw?.log!=='string')throw Error('Raw Showdown JSON log required');return raw;
}
export function auditDirectory(directory,expected={},base=parserFor('2.9'),candidate=parserFor('2.15')){
 const files=readdirSync(directory).filter(p=>/\.(json|txt)$/.test(p)&&statSync(resolve(directory,p)).isFile()).sort();
 const rows=[];
 for(const name of files){const path=resolve(directory,name),id=basename(name,extname(name));try{rows.push(compareReplay(readRaw(path),id,base,candidate,expected[id]??null));}catch(e){rows.push({id,error:String(e.message||e)});}}
 const errors=rows.filter(r=>r.error||r.candidate?.issues.length||r.checks?.some(c=>!c.pass)).length;
 return {baseline:{version:base.version,sha:base.sha},candidate:{version:candidate.version,sha:candidate.sha},files:files.length,errors,reviewRequired:rows.filter(r=>r.reviewRequired).length,expectedChecks:rows.reduce((n,r)=>n+(r.checks?.length||0),0),rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [directory,expectations,output='replay-audit.json',baseline='2.22',candidate='2.30']=process.argv.slice(2);
 if(!directory)throw Error('Provide a directory of raw .json or .txt replay logs');
 const result=auditDirectory(directory,expectations&&expectations!=='-'?JSON.parse(readFileSync(expectations,'utf8')):{},parserFor(baseline),parserFor(candidate));
 writeFileSync(output,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({files:result.files,errors:result.errors,reviewRequired:result.reviewRequired,expectedChecks:result.expectedChecks,output}));
 if(!result.files||result.errors)process.exitCode=1;
}
