// Read-only local parser sandbox; only checksum-verified first-party assets.
let loaded=null;
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
async function load(v){
 if(!/^2\.\d+$/.test(v?.version)||!/^[a-f0-9]{64}$/.test(v?.sha))throw Error('Invalid reviewed parser selection');
 const r=await fetch('/parser-v'+v.version+'.js',{cache:'force-cache',credentials:'omit'});
 if(!r.ok)throw Error('Parser asset unavailable (HTTP '+r.status+')');
 const bytes=await r.arrayBuffer();if(await digest(bytes)!==v.sha)throw Error('Parser asset checksum mismatch; refresh the site');
 const url=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}));
 try{self.window={SBL:{}};importScripts(url);const parse=self.window.SBL.replays.parseLog;if(typeof parse!=='function')throw Error('Parser entry point missing');return parse;}finally{URL.revokeObjectURL(url);}
}
self.onmessage=async ({data})=>{
 try{
  const {a,b,raw,id,expectedSha}=data;
  if(!raw||typeof raw.log!=='string'||raw.log.length<20||new TextEncoder().encode(raw.log).length>512*1024||raw.log.split('\n').length>10000||!raw.log.includes('|win|'))throw Error('A completed bounded battle log is required');
  const logSha=await digest(new TextEncoder().encode(raw.log));if(expectedSha&&logSha!==expectedSha)throw Error('Replay log checksum mismatch');
  const key=a.sha+'|'+b.sha;
  if(loaded?.key!==key){const old=await load(a),next=await load(b);loaded={key,old,next};}
  const {compareParsed}=await import('/js/services/lamina-parser-audit.mjs?v=CP4.285');
  const replayId=id||'uploaded-'+logSha,comparison=compareParsed(loaded.old({...raw},replayId),loaded.next({...raw},replayId,{auditEvidence:true}));
  self.postMessage({validated:true,readOnly:true,testOnly:true,execution:'browser',replayId,logSha,baselineVersion:a.version,baselineSha:a.sha,candidateVersion:b.version,candidateSha:b.sha,comparison});
 }catch(e){self.postMessage({error:String(e?.message||'Local parser error').slice(0,200),code:'LOCAL_PARSER_ERROR'});}
};