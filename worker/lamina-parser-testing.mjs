// Site-admin-only parser tests, with a separate test-reference archive. Never call the season import,
// activation, reconciliation or persistence paths.
import {calculateAchievementPreview} from './lamina-achievement-testing.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {parsers,reviewedParsers} from './generated-parsers/index.mjs';
import {compareParsed} from './lamina-parser-audit.mjs';
import {replayId,fetchReplay,activeParser} from './lamina-replay-import.mjs';
import {historicalBattleAction} from './lamina-historical-career.mjs';
import {addHistoricalTestLinks} from './lamina-historical-testing-corpus.mjs';
const MAX_BYTES=512*1024, MAX_ARCHIVE=1500;
const response=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
const bytes=x=>new TextEncoder().encode(x);
const sha=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(x)))).map(x=>x.toString(16).padStart(2,'0')).join('');
export const redactId=x=>String(x||'').replace(/-[a-z0-9]{31}pw$/i,'');
export function testLog(raw){
 const log=raw?.log;
 if(typeof log!=='string'||log.length<20||bytes(log).length>MAX_BYTES||log.split('\n').length>10000||!log.includes('|win|'))return null;
 return {log,format:typeof raw.format==='string'?raw.format.slice(0,100):'',formatid:typeof raw.formatid==='string'?raw.formatid.slice(0,100):''};
}
export async function acquireTestLog(payload,{fetcher=fetch}={}){
 const full=replayId(payload?.replay);
 if(!full)return {status:400,body:{error:'Invalid Showdown replay link or ID',code:'INVALID_ID',retryable:false}};
 let raw;try{raw=testLog(await fetchReplay(full,fetcher));}catch(e){const retryable=e?.retryable===true;return {status:retryable?503:422,body:{error:e?.code?e.message:'Showdown replay unavailable',code:e?.code||'FETCH_ERROR',retryable}};}
 if(!raw)return {status:422,body:{error:'Completed replay log required',code:'INCOMPLETE_LOG',retryable:false}};
 return {status:200,body:{testOnly:true,readOnly:true,replayId:redactId(full),raw,logSha:await sha(raw.log)}};
}
export async function achievementTest(payload,{fetcher=fetch,db=null,loadParser=activeParser}={}){
 const acquired=await acquireTestLog(payload,{fetcher});
 if(acquired.status!==200)return acquired;
 const {raw,replayId,logSha}=acquired.body;
 let audit=null,parserVersion=null;
 if(db)try{const selected=await loadParser(db);if(selected.status==='ready'){audit=selected.parse(raw,replayId,{auditEvidence:true});parserVersion=selected.version;}}catch{/* retain protocol-only preview */}
 return {status:200,body:{testOnly:true,replayId,logSha,parserVersion,...calculateAchievementPreview(raw.log,audit)}};
}
export async function compareTest(payload,{fetcher=fetch,versions=reviewedParsers,implementations=parsers}={}){
 const a=versions.find(x=>x.version===payload?.baselineVersion&&x.sha===payload?.baselineSha),b=versions.find(x=>x.version===payload?.candidateVersion&&x.sha===payload?.candidateSha);
 if(!a||!b||!Object.hasOwn(implementations,a.sha)||!Object.hasOwn(implementations,b.sha))return {status:400,body:{error:'Select two reviewed parser versions and checksums'}};
 if((typeof payload.replay==='string')===(payload.raw!=null))return {status:400,body:{error:'Supply one replay link or one raw log'}};
 let id,raw;
 if(typeof payload.replay==='string'){
   const full=replayId(payload.replay);if(!full)return {status:400,body:{error:'Invalid Showdown replay link or ID'}};
   try{raw=testLog(await fetchReplay(full,fetcher));}catch{return {status:422,body:{error:'Showdown replay unavailable. Check the link or upload the original JSON/log.'}};}
   id=redactId(full);
 }else{
   raw=testLog(payload.raw);id='uploaded-'+(raw?await sha(raw.log):'invalid');
 }
 if(!raw)return {status:422,body:{error:'A completed Showdown battle log within 512 KB and 10,000 lines is required'}};
 const hash=await sha(raw.log);
 try{
   const old=implementations[a.sha]({...raw},id),next=implementations[b.sha]({...raw},id,{auditEvidence:true});
   const comparison=compareParsed(old,next);
   return {status:200,body:{validated:true,readOnly:true,testOnly:true,replayId:id,logSha:hash,baselineVersion:a.version,baselineSha:a.sha,candidateVersion:b.version,candidateSha:b.sha,comparison}};
 }catch{return {status:422,body:{error:'Reviewed parser could not process this log. No stored records changed.'}};}
}
export async function archiveIds(db,league=null){
 const ids=new Map(),sources=[],tables=[['replays',false],['sbl_legacy_replays',true],['lamina_historical_test_replays',true]];
 for(const [table,hasUrl] of tables){
  const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();
  if(!exists){if(table!=='lamina_historical_test_replays')sources.push({table,available:false,count:0});continue;}
  const stmt=db.prepare('SELECT replay_id AS replayId'+(hasUrl?',replay_url AS replayUrl':'')+' FROM '+table+(league?' WHERE league_id=?':'')+' ORDER BY replay_id LIMIT '+(MAX_ARCHIVE+1));
  const rows=(await (league?stmt.bind(league):stmt).all()).results||[];
  sources.push({table,available:true,count:Math.min(rows.length,MAX_ARCHIVE),limited:rows.length>MAX_ARCHIVE});
  for(const row of rows.slice(0,MAX_ARCHIVE)){
   const id=replayId(row.replayId),link=replayId(row.replayUrl);
   if(!id)continue;
   const full=link&&redactId(link)===redactId(id)?link:id,key=redactId(full),old=ids.get(key);
   if(!old||full.length>old.length)ids.set(key,full);
  }
 }
 return {readOnly:true,testOnly:true,ids:[...ids.values()].slice(0,MAX_ARCHIVE),sources,limited:ids.size>MAX_ARCHIVE||sources.some(s=>s.limited)};
}
// Active-season corpus only. Keep full private IDs for fetching, but never
// return parsed records, raw logs or account data. All queries are read-only.
export async function activeTestSeasons(db){
 const rows=(await db.prepare("SELECT l.id AS leagueId,l.name AS leagueName,s.id AS seasonId,s.name AS seasonName FROM league_seasons s JOIN leagues l ON l.id=s.league_id WHERE s.status='active' AND l.status='active' ORDER BY l.name,s.name,s.id LIMIT 501").all()).results||[];
 return {readOnly:true,testOnly:true,seasons:rows.slice(0,500),limited:rows.length>500};
}
export async function currentSeasonIds(db,leagueId=null){
 const ids=new Map(),sources=[];
 for(const table of ['league_replays','replays']){
  const query="SELECT r.replay_id AS replayId FROM "+table+" r JOIN league_seasons s ON s.id=r.season_id AND s.league_id=r.league_id JOIN leagues l ON l.id=s.league_id WHERE s.status='active' AND l.status='active'"+(leagueId?" AND l.id=?":"")+" ORDER BY r.replay_id LIMIT "+(MAX_ARCHIVE+1);
  const stmt=db.prepare(query),rows=(await (leagueId?stmt.bind(leagueId):stmt).all()).results||[];
  sources.push({table,count:Math.min(rows.length,MAX_ARCHIVE),limited:rows.length>MAX_ARCHIVE});
  for(const row of rows.slice(0,MAX_ARCHIVE)){
   const full=replayId(row.replayId);if(!full)continue;
   const key=redactId(full),old=ids.get(key);if(!old||full.length>old.length)ids.set(key,full);
  }
 }
 return {readOnly:true,testOnly:true,ids:[...ids.values()].slice(0,MAX_ARCHIVE),sources,limited:ids.size>MAX_ARCHIVE||sources.some(s=>s.limited)};
}
async function body(req){
 const size=Number(req.headers.get('content-length'));if(size>MAX_BYTES*2)throw Error('too large');
 const reader=req.body?.getReader();if(!reader)throw Error('missing body');
 let total=0,out='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES*2){await reader.cancel();throw Error('too large');}out+=decoder.decode(value,{stream:true});}return JSON.parse(out+decoder.decode());}finally{reader.releaseLock();}
}
export async function handleParserTesting(req,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return response(404,{error:'Not found'});
 if(!['GET','POST'].includes(req.method))return response(405,{error:'Method not allowed'});
 if(req.method==='POST'&&(req.headers.get('origin')!==new URL(req.url).origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return response(403,{error:'Invalid origin or content type'});
 try{
  const session=await getSession(req,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return response(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return response(403,{error:'Site administrator required'});
  if(req.method==='GET'){
   const q=new URL(req.url).searchParams,scope=q.get('scope')||'historical',league=q.get('league');
   if(scope==='seasons'&&!league)return response(200,await activeTestSeasons(env.AUTH_DB));
   if(scope==='current'&&(!league||/^[a-zA-Z0-9_-]{1,128}$/.test(league)))return response(200,await currentSeasonIds(env.AUTH_DB,league||null));
   if(scope==='historical'&&!league)return response(200,await archiveIds(env.AUTH_DB));
   return response(400,{error:'Invalid test corpus selection'});
  }
  let p;try{p=await body(req);}catch{return response(400,{error:'Invalid or oversized JSON request'});}
  const r=['career-archive-status','career-archive-process','career-archive-retry'].includes(p?.action)?await historicalBattleAction(env.AUTH_DB,p,{loadParser:activeParser,fetchRaw:async (url,id)=>{const full=replayId(url);if(!full||redactId(full)!==redactId(id))throw Error('Invalid archived reference');return fetchReplay(full);}}):p?.action==='archive-add'?await addHistoricalTestLinks(env.AUTH_DB,p):p?.action==='achievement-preview'?await achievementTest(p,{db:env.AUTH_DB}):p?.action==='acquire-log'?await acquireTestLog(p):await compareTest(p);return response(r.status,r.body);
 }catch{return response(503,{error:'Parser Testing Hub unavailable'});}
}
