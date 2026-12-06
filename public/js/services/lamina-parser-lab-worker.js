// Read-only module worker. Reviewed sources are verified before execution.
// Each parser gets its own window shim, matching the server build.
import {compareParsed} from './lamina-parser-audit.mjs?v=CP4.285';
let loaded=null;
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
export async function loadReviewed(v,fetcher=fetch,importer=async source=>{
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 try{return await import(url);}finally{URL.revokeObjectURL(url);}
}){
 if(!/^2\.\d+$/.test(v?.version)||!/^[a-f0-9]{64}$/.test(v?.sha))throw Error('Invalid reviewed parser selection');
 const r=await fetcher('/parser-v'+v.version+'.js',{cache:'force-cache',credentials:'omit'});
 if(!r.ok)throw Error('Parser asset unavailable (HTTP '+r.status+')');
 const bytes=await r.arrayBuffer();if(await digest(bytes)!==v.sha)throw Error('Parser asset checksum mismatch; refresh the site');
 const module=await importer('const window={SBL:{}};\n'+new TextDecoder().decode(bytes)+'\nexport const parseLog=window.SBL.replays.parseLog;\n');
 if(typeof module.parseLog!=='function')throw Error('Parser entry point missing');return module.parseLog;
}
export async function compareLocal(data,loader=loadReviewed){
 const {a,b,raw,id,expectedSha}=data;
 if(!raw||typeof raw.log!=='string'||raw.log.length<20||new TextEncoder().encode(raw.log).length>512*1024||raw.log.split('\n').length>10000||!raw.log.includes('|win|'))throw Error('A completed bounded battle log is required');
 const logSha=await digest(new TextEncoder().encode(raw.log));if(expectedSha&&logSha!==expectedSha)throw Error('Replay log checksum mismatch');
 const key=a.sha+'|'+b.sha;
 if(loaded?.key!==key){const old=await loader(a),next=await loader(b);loaded={key,old,next};}
 const replayId=id||'uploaded-'+logSha,comparison=compareParsed(loaded.old({...raw},replayId),loaded.next({...raw},replayId,{auditEvidence:true}));
 return {validated:true,readOnly:true,testOnly:true,execution:'browser',replayId,logSha,baselineVersion:a.version,baselineSha:a.sha,candidateVersion:b.version,candidateSha:b.sha,comparison};
}
if(typeof self!=='undefined')self.onmessage=async ({data})=>{
 try{self.postMessage(await compareLocal(data));}
 catch(e){self.postMessage({error:String(e?.message||'Local parser error').slice(0,200),code:'LOCAL_PARSER_ERROR'});}
};
