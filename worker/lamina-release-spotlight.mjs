import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {siteAdminFor} from './lamina-admin.mjs';

const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const missing=e=>/no such table: (lamina_release_spotlight(?:_seen)?|battle_achievement_evaluations)/i.test(String(e?.message));
export const SPOTLIGHT=Object.freeze({feature:'achievements',title:'Achievements have arrived',description:'Your battles now contribute to a coach achievement history. Explore the first verified battle awards in My Team, including speedruns and marathon battles. More achievements and historical records will be added as they are verified.',actionLabel:'Explore achievements'});
const generationOk=n=>Number.isSafeInteger(n)&&n>=0;

// Once publicly launched, stopping the announcement does not hide the gallery.
export async function achievementReleasePublished(db){
 try{const r=await db.prepare('SELECT generation FROM lamina_release_spotlight WHERE singleton=1').bind().first();return Number(r?.generation)>0;}
 catch(e){if(missing(e))return false;throw e;}
}

export async function spotlightState(db,userId,{admin=false}={}){
 try{
  const row=await db.prepare(`SELECT s.generation,s.active,s.published_at AS publishedAt,
  EXISTS(SELECT 1 FROM lamina_release_spotlight_seen v WHERE v.generation=s.generation AND v.user_id=?) AS seen
  FROM lamina_release_spotlight s WHERE singleton=1`).bind(userId).first();
  if(!row)return {ready:false,pending:false};
  const active=row.active===1;
  const result={ready:true,active,generation:row.generation,pending:active&&!row.seen,spotlight:SPOTLIGHT};
  if(admin){
   const n=await db.prepare('SELECT COUNT(*) AS count FROM lamina_release_spotlight_seen WHERE generation=?').bind(row.generation).first();
   return {...result,publishedAt:row.publishedAt,acknowledged:n?.count||0};
  }
  return result;
 }catch(e){if(missing(e))return {ready:false,pending:false};throw e;}
}

export async function changeSpotlight(db,action,expectedGeneration){
 if(!generationOk(expectedGeneration)||!['publish','stop'].includes(action))return {status:400,body:{error:'Invalid launch action'}};
 try{
  // The announcement cannot launch before the achievement table exists.
  if(action==='publish')await db.prepare('SELECT 1 AS ready FROM battle_achievement_evaluations LIMIT 1').bind().first();
  const sql=action==='publish'
   ?'UPDATE lamina_release_spotlight SET generation=generation+1,active=1,published_at=CURRENT_TIMESTAMP WHERE singleton=1 AND generation=?'
   :'UPDATE lamina_release_spotlight SET active=0 WHERE singleton=1 AND generation=?';
  const result=await db.prepare(sql).bind(expectedGeneration).run();
  return Number(result?.meta?.changes)===1?{status:200,body:{saved:true}}:{status:409,body:{error:'Spotlight changed; refresh before retrying'}};
 }catch(e){if(missing(e))return {status:503,body:{error:'Achievement and spotlight storage must be installed before launch'}};throw e;}
}
export async function acknowledgeSpotlight(db,userId,generation){
 if(!generationOk(generation)||generation<1)return {status:400,body:{error:'Invalid release generation'}};
 try{
  await db.prepare(`INSERT OR IGNORE INTO lamina_release_spotlight_seen(generation,user_id)
   SELECT generation,? FROM lamina_release_spotlight WHERE singleton=1 AND generation=? AND active=1`).bind(userId,generation).run();
  const row=await db.prepare('SELECT 1 AS seen FROM lamina_release_spotlight_seen WHERE generation=? AND user_id=?').bind(generation,userId).first();
  return row?{status:200,body:{saved:true}}:{status:409,body:{error:'This spotlight is no longer active'}};
 }catch(e){if(missing(e))return {status:503,body:{error:'Spotlight storage unavailable'}};throw e;}
}

export async function handleReleaseSpotlight(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_DB)return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Outside pilot'});
  const db=env.AUTH_DB,admin=new URL(request.url).pathname==='/api/pilot/admin/release-spotlight';
  if(admin&&!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site administrator required'});
  if(request.method==='GET')return reply(200,await spotlightState(db,u.id,{admin}));
  if(Number(request.headers.get('content-length')||0)>2048)return reply(400,{error:'Request too large'});
  const text=await request.text();if(text.length>2048)return reply(400,{error:'Request too large'});
  let p;try{p=JSON.parse(text);}catch{return reply(400,{error:'Invalid request'});}
  const result=admin?(p?.confirm===true?await changeSpotlight(db,p.action,p.generation):{status:400,body:{error:'Explicit confirmation required'}}):p?.action==='acknowledge'?await acknowledgeSpotlight(db,u.id,p.generation):{status:400,body:{error:'Invalid action'}};
  return reply(result.status,result.body);
 }catch(e){console.warn('[Lamina release spotlight]',e?.message||'unknown');return reply(503,{error:'Release spotlight unavailable'});}
}
