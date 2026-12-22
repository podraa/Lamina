import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {spiritPreview,spiritAdminStatus,changeSpiritAdminGrant} from './lamina-spirit-covenant.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {discoveryState,discoveryMarkState,discoveryAction,changeDiscoveryEvent} from './lamina-discovery-state.mjs';

const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
export async function handleDiscoveries(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_DB)return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u.email)return reply(401,{error:'Sign in first'});
  const expected=request.headers.get('x-lamina-expected-account');
  if(expected!==null&&expected!==u.id)return reply(409,{error:'Account changed; refresh the workspace'});
  if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Outside pilot'});
  const db=env.AUTH_DB,admin=new URL(request.url).pathname==='/api/pilot/admin/discoveries';
  const access=admin?await siteAdminFor(db,u.id):null;
  if(admin&&!access.isSiteAdmin)return reply(403,{error:'Site administrator required'});
  if(request.method==='GET'){
   if(!admin&&new URL(request.url).searchParams.get('view')==='marks')return reply(200,await discoveryMarkState(db,u.id));
   return reply(200,await discoveryState(db,u.id,{admin}));
  }
  if(Number(request.headers.get('content-length')||0)>8192)return reply(400,{error:'Request too large'});
  const text=await request.text();if(text.length>8192)return reply(400,{error:'Request too large'});
  let p;try{p=JSON.parse(text);}catch{return reply(400,{error:'Invalid request'});}
  if(text.length>1024&&!(typeof p?.action==='string'&&p.action.startsWith('spirit-')))return reply(400,{error:'Request too large'});
  if(admin&&p?.action==='spirit-preview-status')return reply(200,{...await spiritAdminStatus(db,u.id),canGrant:access.isSuperAdmin});
  if(admin&&['spirit-preview-start','spirit-preview-locate','spirit-preview-answer','spirit-preview-skip'].includes(p?.action)){const r=spiritPreview(p);return reply(r.status,r.body);}
  if(admin&&p?.action==='spirit-admin-grant'){if(!access.isSuperAdmin)return reply(403,{error:'Super administrator required'});const r=await changeSpiritAdminGrant(db,u.id,p);return reply(r.status,r.body);}
  const r=admin?await changeDiscoveryEvent(db,p):await discoveryAction(db,u.id,p);
  return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina discoveries]',e?.message||'unknown');return reply(503,{error:'Discoveries unavailable'});}
}
