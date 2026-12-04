/** League-visible confirmed manual trades only. No actor IDs, reasons,
 * private negotiations, Free Agency changes or admin corrections. */
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {ownershipKey} from './lamina-ownership.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const text=(x,max)=>typeof x==='string'&&x.trim()&&x.trim().length<=max?x.trim():null;
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
export function projectTradeHistory(rows){
 const trades=[];let invalid=0;
 for(const row of rows){
   let ops;try{ops=typeof row.operations==='string'?JSON.parse(row.operations):row.operations;}catch{invalid++;continue;}
   if(!Array.isArray(ops)||ops.length!==2){invalid++;continue;}
   const projected=ops.map(o=>({franchise:text(o?.franchise,160),sent:Array.isArray(o?.remove)?o.remove.map(x=>text(x,120)):null,received:Array.isArray(o?.add)?o.add.map(x=>text(x,120)):null}));
   if(projected.some(o=>!o.franchise||!o.sent?.length||!o.received?.length||o.sent.length>80||o.received.length>80||[...o.sent,...o.received].some(x=>!x))||projected[0].franchise===projected[1].franchise){invalid++;continue;}
   const same=(a,b)=>JSON.stringify(a.map(ownershipKey).sort())===JSON.stringify(b.map(ownershipKey).sort());
   if(!same(projected[0].sent,projected[1].received)||!same(projected[1].sent,projected[0].received)){invalid++;continue;}
   trades.push({seasonName:text(row.seasonName,160)||'Historical season',recordedAt:text(row.createdAt,80),franchises:projected});
 }
 return {trades,invalidRecords:invalid};
}
export async function loadTradeHistory(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 const rows=(await db.prepare("SELECT season_name AS seasonName,created_at AS createdAt,operations FROM admin_roster_transactions WHERE league_id=? AND transaction_type='manual_trade' ORDER BY created_at DESC,id DESC LIMIT 201").bind(leagueId).all()).results||[];
 return {status:200,body:{league:{leagueId,leagueName:access.body.league.leagueName},...projectTradeHistory(rows.slice(0,200)),partial:rows.length>200,readOnly:true}};
}
export async function handleTradeHistory(request,env,ctx,getSession){
 if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const m=new URL(request.url).pathname.match(/^\/api\/pilot\/trade-history\/([^/]+)$/);
 if(!m||!UUID.test(m[1]))return reply(400,{error:'Invalid league'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 if(!session?.session?.id||!session?.user?.id||!session?.user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,session.user))return reply(403,{error:'Outside pilot'});
 try{const r=await loadTradeHistory(env.AUTH_DB,session.user.id,session.user.email,m[1]);return reply(r.status,r.body);}catch{return reply(503,{error:'Trade history unavailable'});}
}
