import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {achievementReleasePublished} from './lamina-release-spotlight.mjs';
import {readCelebrationEligibility} from './lamina-battle-achievements.mjs';
import {consumeCelebrations} from './lamina-celebration-state.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
export async function handleAchievementCelebrations(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_DB)return reply(404,{error:'Not found'});
 if(request.method!=='POST')return reply(405,{error:'Method not allowed'});
 const url=new URL(request.url),leagueId=url.pathname.split('/').at(-1);
 if(!uuid.test(leagueId))return reply(400,{error:'Invalid league'});
 if(request.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(403,{error:'Invalid origin or content type'});
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Outside pilot'});
  const db=env.AUTH_DB,access=await loadPilotLeague(db,u.id,u.email,leagueId);
  if(access.status!==200)return reply(access.status,access.body);
  if(Number(request.headers.get('content-length')||0)>256)return reply(400,{error:'Request too large'});
  const text=await request.text();if(text.length>256)return reply(400,{error:'Request too large'});
  let body;try{body=JSON.parse(text);}catch{return reply(400,{error:'Invalid request'});}
  if(body?.action!=='check'||Object.keys(body).length!==1)return reply(400,{error:'Invalid celebration check'});
  if(!await achievementReleasePublished(db))return reply(200,{leagueId,ready:false,notifications:[]});
  const records=await readCelebrationEligibility(db,leagueId,u.id);
  return reply(200,{leagueId,...await consumeCelebrations(db,u.id,leagueId,records)});
 }catch(e){console.warn('[Lamina achievement celebrations]',e?.message||'unknown');return reply(503,{error:'Achievement celebrations unavailable'});}
}
