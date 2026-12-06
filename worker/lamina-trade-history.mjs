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
   let ops,meta;try{ops=typeof row.operations==='string'?JSON.parse(row.operations):row.operations;meta=typeof row.metadata==='string'?JSON.parse(row.metadata):row.metadata;}catch{invalid++;continue;}
   const kind=row.transactionType==='roster_edit'?(meta?.kind==='free_agency'?'free_agency':null):row.transactionType==='manual_trade'||row.transactionType==null?'manual_trade':null;
   if(!kind||meta?.status==='cancelled')continue;
   if(!Array.isArray(ops)||ops.length!==(kind==='manual_trade'?2:1)){invalid++;continue;}
   const projected=ops.map(o=>({franchise:text(o?.franchise,160),sent:Array.isArray(o?.remove)?o.remove.map(x=>text(x,120)):null,received:Array.isArray(o?.add)?o.add.map(x=>text(x,120)):null}));
   if(projected.some(o=>!o.franchise||!o.sent||!o.received||o.sent.length>80||o.received.length>80||[...o.sent,...o.received].some(x=>!x))){invalid++;continue;}
   const same=(a,b)=>JSON.stringify(a.map(ownershipKey).sort())===JSON.stringify(b.map(ownershipKey).sort());
   if(kind==='manual_trade'&&(!projected[0].sent.length||!projected[1].sent.length||projected[0].franchise===projected[1].franchise||!same(projected[0].sent,projected[1].received)||!same(projected[1].sent,projected[0].received))){invalid++;continue;}
   if(kind==='free_agency'&&!projected[0].received.length&&!projected[0].sent.length){invalid++;continue;}
   trades.push({kind,seasonName:text(row.seasonName,160)||'Historical season',recordedAt:text(row.createdAt,80),...(meta?.status==='queued'||meta?.status==='effective'?{status:meta.status,effectiveAt:text(meta.effectiveAt,80),effectiveWeek:Number.isInteger(meta.effectiveWeek)?meta.effectiveWeek:null,appliedAt:text(meta.appliedAt,80),...(meta.appliedManually===true?{appliedManually:true,scheduledEffectiveAt:text(meta.scheduledEffectiveAt,80),scheduledEffectiveWeek:Number.isInteger(meta.scheduledEffectiveWeek)?meta.scheduledEffectiveWeek:null}:{})}:{}),franchises:projected});
 }
 return {trades,invalidRecords:invalid};
}
export async function loadTradeHistory(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 const rows=(await db.prepare("SELECT season_name AS seasonName,created_at AS createdAt,transaction_type AS transactionType,operations,metadata FROM admin_roster_transactions WHERE league_id=? AND (transaction_type='manual_trade' OR (transaction_type='roster_edit' AND CASE WHEN json_valid(metadata) THEN json_extract(metadata,'$.kind')='free_agency' ELSE 0 END)) ORDER BY created_at DESC,id DESC LIMIT 201").bind(leagueId).all()).results||[];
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
