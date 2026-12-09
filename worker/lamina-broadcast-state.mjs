import {siteAdminFor} from './lamina-admin.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const STATE_SCHEMA="CREATE TABLE IF NOT EXISTS lamina_broadcast_state(user_id TEXT NOT NULL,league_id TEXT NOT NULL,season_id TEXT NOT NULL,entry_key TEXT NOT NULL,value TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),PRIMARY KEY(user_id,league_id,season_id,entry_key),FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE,FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE)";
const text=(v,max)=>typeof v==='string'&&v.length<=max;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const parse=v=>{try{return JSON.parse(v);}catch{return null;}};
const equalScope=(a,b)=>Array.isArray(a)&&b.every((v,i)=>a[i]===v);
const fixture=v=>{const a=typeof v==='string'&&v.length<=600?parse(v):null;return Array.isArray(a)&&((a.length===4&&a[0]==='fixture'&&text(a[1],60)&&text(a[2],160)&&text(a[3],160))||(a.length===3&&a[0]==='custom'&&text(a[1],160)&&text(a[2],160)));};
const transition=v=>v===undefined||['auto','shutter','push','vertical','zoom','cut'].includes(v);
const cardFields={nickname:50,tagline:100,funFact:220,customLabel:32,customValue:64};
export function validBroadcastEntry(key,value,scope){
 if(!text(key,900))return false;
 const cardPrefix='lamina:broadcast-card:',prepPrefix='lamina:broadcast-prep:'+JSON.stringify(scope)+':';
 if(key.startsWith(cardPrefix)){
  const k=parse(key.slice(cardPrefix.length));if(!equalScope(k,scope)||k.length!==5||!text(k[3],160)||!k[3]||!text(k[4],120)||!k[4])return false;
  return value===null||(obj(value)&&Object.keys(value).every(k=>k==='hideStats'?typeof value[k]==='boolean':Object.hasOwn(cardFields,k)&&text(value[k],cardFields[k])));
 }
 if(!key.startsWith(prepPrefix))return false;
 const suffix=key.slice(prepPrefix.length);
 if(suffix==='last')return fixture(value);
 if(suffix==='motion')return typeof value==='boolean';
 if(!suffix.startsWith('fixture:')||!fixture(suffix.slice(8))||!obj(value))return false;
 const rows=(v,pins)=>Array.isArray(v)&&v.length<=2&&v.every(row=>Array.isArray(row)&&row.length===2&&text(row[0],160)&&Array.isArray(row[1])&&row[1].length<=(pins?5:6)&&row[1].every(id=>pins&&id===null||text(id,120)));
 return Object.keys(value).every(k=>['picks','openingPins','notes','chapter','metric','stories','storyIndex','transition','scoutingPins'].includes(k))&&transition(value.transition)
 &&(value.scoutingPins===undefined||Array.isArray(value.scoutingPins)&&value.scoutingPins.length<=2&&value.scoutingPins.every(row=>Array.isArray(row)&&row.length===2&&text(row[0],160)&&text(row[1],120)))
 &&rows(value.picks,false)&&rows(value.openingPins,true)&&text(value.notes,20000)&&text(value.chapter,60)&&text(value.metric,60)
 &&Number.isInteger(value.storyIndex)&&value.storyIndex>=0&&value.storyIndex<=24
 &&Array.isArray(value.stories)&&value.stories.length<=24&&value.stories.every(s=>obj(s)&&Object.keys(s).every(k=>['type','headline','body','players','metric','tone','movement','transition'].includes(k))&&transition(s.transition)
 &&text(s.type,60)&&text(s.headline,100)&&text(s.body,420)&&text(s.metric,60)&&text(s.tone,60)&&text(s.movement,2000)
 &&Array.isArray(s.players)&&s.players.length<=2&&s.players.every(p=>obj(p)&&Object.keys(p).every(k=>['team','id','name'].includes(k))&&text(p.team,160)&&text(p.id,120)&&text(p.name,120)));
}
export const STATE_WRITE=`INSERT INTO lamina_broadcast_state(user_id,league_id,season_id,entry_key,value,revision)
 SELECT ?,s.league_id,s.id,?,?,?+1 FROM league_seasons s JOIN leagues l ON l.id=s.league_id AND l.status='active'
 WHERE s.league_id=? AND s.id=? AND s.status='active'
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active')
 AND EXISTS(SELECT 1 FROM site_admins a WHERE a.user_id=? AND lower(trim(a.status))='active' AND lower(trim(a.role)) IN ('admin','super_admin','superadmin'))
 AND (?=0 OR EXISTS(SELECT 1 FROM lamina_broadcast_state q WHERE q.user_id=? AND q.league_id=s.league_id AND q.season_id=s.id AND q.entry_key=? AND q.revision=?))
 AND (EXISTS(SELECT 1 FROM lamina_broadcast_state q WHERE q.user_id=? AND q.league_id=s.league_id AND q.season_id=s.id AND q.entry_key=?) OR (SELECT COUNT(*) FROM lamina_broadcast_state q WHERE q.user_id=? AND q.league_id=s.league_id AND q.season_id=s.id)<512)
 ON CONFLICT(user_id,league_id,season_id,entry_key) DO UPDATE SET value=excluded.value,revision=excluded.revision WHERE lamina_broadcast_state.revision=? RETURNING revision`;
export async function handleBroadcastState(req,env,ctx,getSession){
 const url=new URL(req.url),m=url.pathname.match(/^\/api\/pilot\/admin\/broadcast-desk\/([^/]+)\/state$/),league=m?.[1],season=url.searchParams.get('season');
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!['GET','PUT'].includes(req.method))return reply(405,{error:'Method not allowed'});
 if(!UUID.test(league||'')||!UUID.test(season||''))return reply(400,{error:'Invalid scope'});
 if(req.method==='PUT'&&(req.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
 const session=await getSession(req,env,ctx),u=session?.user,db=env.AUTH_DB;
 if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(req.headers.get('x-lamina-expected-account')!==u.id)return reply(409,{error:'Account changed'});
 if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site admin access required'});
 const a=await loadPilotLeague(db,u.id,u.email,league);if(a.status!==200)return reply(a.status,a.body);
 const active=await db.prepare("SELECT id FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(league).first();
 if(active?.id!==season)return reply(409,{error:'Season changed'});
 await db.prepare(STATE_SCHEMA).run();
 if(req.method==='GET'){
  const r=await db.prepare('SELECT entry_key AS key,value,revision FROM lamina_broadcast_state WHERE user_id=? AND league_id=? AND season_id=? ORDER BY entry_key LIMIT 513').bind(u.id,league,season).all();
  if(r.results.length>512)return reply(503,{error:'Saved state limit exceeded'});
  if(!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site admin access required'});
  return reply(200,{entries:r.results.map(x=>({key:x.key,value:parse(x.value),revision:x.revision}))});
 }
 const raw=await req.text();if(raw.length>100000)return reply(413,{error:'Entry too large'});
 const p=parse(raw);if(!obj(p)||!Number.isSafeInteger(p.revision)||p.revision<0||p.revision>=Number.MAX_SAFE_INTEGER||!validBroadcastEntry(p.key,p.value,[u.id,league,season]))return reply(400,{error:'Invalid saved entry'});
 const v=JSON.stringify(p.value);
 const r=await db.prepare(STATE_WRITE).bind(u.id,p.key,v,p.revision,league,season,u.id,u.id,p.revision,u.id,p.key,p.revision,u.id,p.key,u.id,p.revision).all();
 if(r.results?.length!==1)return reply(409,{error:'Saved on another device or access changed; refresh before editing'});
 return reply(200,{saved:true,revision:r.results[0].revision});
 }catch{console.warn('[Lamina broadcast state] REQUEST_FAILED');return reply(503,{error:'Broadcast sync unavailable'});}
}
