import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {noteContext} from './lamina-personal.mjs';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const types=new Set(['task','finding','plan']);
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const legacyKey=name=>name.trim().toLowerCase().replace(/[-_]+/g,' ').replace(/\s+/g,' ');
const projection='id,item_type AS type,content,is_done AS done,source_widget AS sourceWidget,created_at AS createdAt,updated_at AS updatedAt';
const parse=x=>({...x,done:Number(x.done)===1});
async function context(db,userId,email,leagueId,seasonId,opponentId){
 if(!UUID.test(leagueId)||!UUID.test(seasonId)||!UUID.test(opponentId))return res(400,{error:'Invalid preparation scope'});
 const gate=await noteContext(db,userId,email,leagueId);if(gate.status!==200)return gate;
 if(gate.context.seasonId!==seasonId)return res(409,{error:'Active season changed; refresh'});
 const opponent=await db.prepare(`SELECT f.name FROM franchises f WHERE f.league_id=? AND f.id=? AND f.status='active'
 AND EXISTS(SELECT 1 FROM franchise_assignments a JOIN league_members m ON m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active'
 JOIN league_season_memberships sm ON sm.user_id=a.user_id AND sm.league_id=a.league_id AND sm.season_id=? AND sm.status='participating'
 WHERE a.league_id=f.league_id AND a.franchise_id=f.id AND a.status='active')`).bind(leagueId,opponentId,seasonId).first();
 if(!opponent)return res(404,{error:'Participating opponent not found'});
 const old=legacyKey(opponent.name);
 // Legacy records were keyed by normalised team name; only attach them when
 // that name identifies exactly one active franchise.
 const names=(await db.prepare("SELECT name FROM franchises WHERE league_id=? AND status='active' LIMIT 401").bind(leagueId).all()).results||[];
 const legacy=names.length<=400&&names.filter(x=>legacyKey(x.name)===old).length===1?old:null;
 return {status:200,scope:{userId,leagueId,seasonId,opponentId,key:'franchise:'+opponentId,legacy,name:opponent.name}};
}
const where="user_id=? AND league_id=? AND season_id=? AND (opponent_key=? OR opponent_key=?) AND item_type IN ('task','finding','plan')";
const args=s=>[s.userId,s.leagueId,s.seasonId,s.key,s.legacy];
const guard=`EXISTS(SELECT 1 FROM league_seasons s JOIN leagues l ON l.id=s.league_id AND l.status='active'
 JOIN league_members m ON m.league_id=s.league_id AND m.user_id=? AND m.status='active'
 WHERE s.id=? AND s.league_id=? AND s.status='active')`;
const guardArgs=s=>[s.userId,s.seasonId,s.leagueId];
export async function listPrepItems(db,userId,email,leagueId,seasonId,opponentId){
 const c=await context(db,userId,email,leagueId,seasonId,opponentId);if(c.status!==200)return c;
 const rows=(await db.prepare('SELECT '+projection+' FROM match_prep_items WHERE '+where+' ORDER BY created_at DESC,id DESC LIMIT 301').bind(...args(c.scope)).all()).results||[];
 return res(200,{leagueId,seasonId,opponentId,items:rows.slice(0,300).map(parse),partial:rows.length>300});
}
export async function writePrepItem(db,userId,email,leagueId,p){
 if(!p||typeof p!=='object'||Array.isArray(p))return res(400,{error:'Invalid preparation item'});
 const c=await context(db,userId,email,leagueId,p.seasonId,p.opponentId);if(c.status!==200)return c;
 const s=c.scope;
 let statement;
 if(p.action==='add'){
  if(!types.has(p.type)||typeof p.content!=='string'||!p.content.trim()||p.content.length>8000)return res(400,{error:'Enter a preparation item up to 8000 characters'});
  const source=typeof p.sourceWidget==='string'&&/^[a-z0-9-]{1,80}$/.test(p.sourceWidget)?p.sourceWidget:null;
  statement=db.prepare(`INSERT INTO match_prep_items(id,user_id,league_id,season_id,opponent_key,opponent_name,item_type,content,source_widget)
   SELECT ?,?,?,?,?,?,?,?,? WHERE ${guard} AND (SELECT COUNT(*) FROM match_prep_items WHERE ${where})<300 RETURNING ${projection}`).bind(crypto.randomUUID(),s.userId,s.leagueId,s.seasonId,s.key,s.name,p.type,p.content.trim(),source,...guardArgs(s),...args(s));
 }else if(p.action==='update'&&UUID.test(p.id||'')){
  const fields=[],values=[];
  if(Object.hasOwn(p,'content')){if(typeof p.content!=='string'||!p.content.trim()||p.content.length>8000)return res(400,{error:'Invalid item content'});fields.push('content=?');values.push(p.content.trim());}
  if(Object.hasOwn(p,'done')){if(typeof p.done!=='boolean')return res(400,{error:'Invalid completion status'});fields.push('is_done=?');values.push(p.done?1:0);}
  if(!fields.length)return res(400,{error:'Nothing to update'});
  statement=db.prepare('UPDATE match_prep_items SET '+fields.join(',')+',updated_at=CURRENT_TIMESTAMP WHERE id=? AND '+where+' AND '+guard+' RETURNING '+projection).bind(...values,p.id,...args(s),...guardArgs(s));
 }else if(p.action==='delete'&&UUID.test(p.id||'')&&p.confirm===true){
  statement=db.prepare('DELETE FROM match_prep_items WHERE id=? AND '+where+' AND '+guard+' RETURNING '+projection).bind(p.id,...args(s),...guardArgs(s));
 }else return res(400,{error:'Invalid preparation action'});
 const rows=(await statement.all()).results||[];
 return rows.length===1?res(200,{saved:true,leagueId,seasonId:s.seasonId,opponentId:s.opponentId,deleted:p.action==='delete',item:parse(rows[0])}):res(409,{error:'Item, membership or season changed, or item limit reached'});
}
export async function handlePrepItems(req,env,ctx,getSession){
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(req.url),leagueId=url.pathname.split('/').at(-1);
 if(req.method==='POST'&&(req.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
 const session=await getSession(req,env,ctx),u=session?.user;
 if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 let r;if(req.method==='GET')r=await listPrepItems(env.AUTH_DB,u.id,u.email,leagueId,url.searchParams.get('season'),url.searchParams.get('opponent'));
 else{const raw=await req.text();if(raw.length>10000)return reply(413,{error:'Item too large'});let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}r=await writePrepItem(env.AUTH_DB,u.id,u.email,leagueId,p);}
 return reply(r.status,r.body);
 }catch{return reply(503,{error:'Preparation items unavailable'});}
}
