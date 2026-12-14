import {replayId,fetchReplay} from './lamina-replay-import.mjs';
import {getPilotSession} from './lamina-auth.mjs';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
export async function handleAnalysisReplay(request,env,ctx){
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 const session=await getPilotSession(request,env,ctx);
 if(!session)return reply({error:'Sign in to Lamina first.'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Invalid origin'},403);
 let id;try{const raw=await request.text();if(raw.length>1024)return reply({error:'Invalid replay link'},400);id=replayId(JSON.parse(raw).id);}catch{return reply({error:'Invalid replay link'},400);}
 if(!id)return reply({error:'Invalid replay link'},400);
 try{const raw=await fetchReplay(id);return reply({log:raw.log});}catch(e){return reply({error:e.code==='HTTP_ERROR'?'Showdown could not load this replay. Check the complete private link or try again.':'Unable to load replay. Check the link and retry.'},502);}
}