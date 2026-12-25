import {VICTOR_PATHS,victorOwnership} from './lamina-victor-rewards.mjs';
import {championParties,normalParty,SAMPLE_PARTY} from '../public/private-preview/victors-sorrow-engine.js';
import {verifyVictorClear} from '../public/private-preview/victors-sorrow-rewards.js';
const encoder=new TextEncoder(),decoder=new TextDecoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const key=secret=>crypto.subtle.importKey('raw',encoder.encode('lamina-victor-run-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
export async function issueVictorTicket(secret,userId,route,now=Date.now()){
 if(typeof secret!=='string'||secret.length<32||!VICTOR_PATHS.includes(route))throw Error('Run issuance unavailable');
 const payload=b64(encoder.encode(JSON.stringify({v:1,u:userId,r:route,exp:now+86400000,nonce:crypto.randomUUID()})));
 return payload+'.'+b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(payload))));
}
export async function validVictorTicket(secret,ticket,userId,route,now=Date.now()){
 if(typeof secret!=='string'||secret.length<32||typeof ticket!=='string'||ticket.length>1024||!VICTOR_PATHS.includes(route))return false;
 try{const [p,s,...extra]=ticket.split('.');if(!p||!s||extra.length||!await crypto.subtle.verify('HMAC',await key(secret),unb64(s),encoder.encode(p)))return false;const t=JSON.parse(decoder.decode(unb64(p)));return t.v===1&&t.u===userId&&t.r===route&&Number.isFinite(t.exp)&&t.exp>now&&t.exp<=now+86400000;}catch{return false;}
}
export async function questEligibility(db,userId,deps={}){
 const owned=await (deps.victorOwnership||victorOwnership)(db,userId);
 const covenant=!!await db.prepare("SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id='covenant-of-spirit-v2'").bind(userId).first();
 const leagues=((await db.prepare("SELECT DISTINCT league_id AS id FROM league_members WHERE user_id=? AND status='active'").bind(userId).all()).results||[]).map(r=>r.id);
 // Use official frozen and accepted historical honours, never current standings or admin cosmetics.
 const publicChampionships=deps.publicChampionships||(await import('./lamina-career.mjs')).publicChampionships;
 const championLeagues=[];
 for(const id of leagues){const map=await publicChampionships(db,id,[userId]);if(map.get(userId)?.length)championLeagues.push(id);}
 return {eligible:!!(covenant||championLeagues.length||owned.earned.length),covenant,championLeagues,leagues,owned};
}
export function chooseVictorParty(career,allowNonChampion=false){
 const champions=championParties(career);
 for(const c of champions){const names=normalParty(c.names);if(names)return {names,source:'Six most-used companions · '+c.name};}
 if(allowNonChampion&&career?.readOnly===true){
  for(const h of career.history||[]){const used=(career.pokemon||[]).map(p=>({name:p.name,used:p.bySeason?.find(r=>r.seasonId===h.seasonId)?.used||0})).filter(p=>p.used>0).sort((a,b)=>b.used-a.used||a.name.localeCompare(b.name));const names=normalParty(used.slice(0,6).map(p=>p.name));if(names)return {names,source:'Six recorded companions · '+h.name};}
 }
 return null;
}
async function partyFor(db,u,eligibility){
 const {loadCareer}=await import('./lamina-career.mjs');
 const ordered=[...new Set([...eligibility.championLeagues,...(eligibility.covenant?eligibility.leagues:[])])];
 for(const id of ordered){const career=await loadCareer(db,u.id,u.email,id);if(career.status===200){const party=chooseVictorParty(career.body,eligibility.covenant&&!eligibility.championLeagues.length);if(party)return party;}}
 return {names:[...SAMPLE_PARTY],source:'Archive companions · insufficient recorded battle usage for a full party'};
}
const send=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
async function bodyOf(request){
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw Error('Invalid content type');
 const reader=request.body?.getReader();if(!reader)throw Error('Missing body');const chunks=[];let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>400000){await reader.cancel();throw Error('Proof too large');}chunks.push(value);}
 const bytes=new Uint8Array(n);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}return JSON.parse(decoder.decode(bytes));
}
export async function handleVictorsSorrowRelease(request,env,ctx,{getSession,authorizedAccount,eligibilityFor=questEligibility,partyLoader=partyFor,verify=verifyVictorClear}){
 if(env.AUTH_PILOT_ENABLED!=='true')return send(404,{error:'Not found'});
 if(!env.AUTH_DB)return send(503,{error:'Quest unavailable'});
 if(!['GET','POST'].includes(request.method))return send(405,{error:'Method not allowed'});
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return send(401,{error:'Sign in first'});
  if(!await authorizedAccount(env,u))return send(403,{error:'Access denied'});
  const eligibility=await eligibilityFor(env.AUTH_DB,u.id);
  if(!eligibility.eligible)return send(404,{error:'Not found'});
  if(request.method==='GET'){
   if(new URL(request.url).searchParams.get('access')==='1')return send(200,{eligible:true});
   const party=await partyLoader(env.AUTH_DB,u,eligibility);
   const tickets=Object.fromEntries(await Promise.all(VICTOR_PATHS.map(async r=>[r,await issueVictorTicket(env.BETTER_AUTH_SECRET,u.id,r)])));
   return send(200,{eligible:true,party,tickets,earned:eligibility.owned.earned});
  }
  if(request.headers.get('origin')!==new URL(request.url).origin)return send(403,{error:'Invalid origin'});
  let input;try{input=await bodyOf(request);}catch{return send(400,{error:'Invalid or oversized trial record'});}
  const route=input?.proof?.route;
  if(!await validVictorTicket(env.BETTER_AUTH_SECRET,input?.ticket,u.id,route))return send(400,{error:'Invalid or expired run. Re-enter the quest to refresh access.'});
  const result=verify(input.proof);
  if(!result.ok||result.route!==route)return send(400,{error:result.reason||'Trial record not verified'});
  const first=!eligibility.owned.earned.includes(route);
  await env.AUTH_DB.prepare('INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at) VALUES (?,?,?)').bind(u.id,'victor-clear-'+route,Date.now()).run();
  const owned=await victorOwnership(env.AUTH_DB,u.id);
  if(!owned.earned.includes(route))return send(503,{error:'Reward ownership not verified; retry your claim.'});
  return send(200,{saved:true,first,earned:owned.earned});
 }catch{return send(503,{error:'Quest service unavailable. Please retry.'});}
}
