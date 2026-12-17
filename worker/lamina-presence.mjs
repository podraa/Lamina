import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {recordUsageSample,shouldRecordUsage} from './lamina-user-analytics.mjs';
export const PRESENCE_TTL=120000;
export const PRESENCE_SCHEMA="CREATE TABLE IF NOT EXISTS lamina_live_presence(user_id TEXT PRIMARY KEY,league_id TEXT NOT NULL,section TEXT NOT NULL,seen_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE,FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE)";
export const PRESENCE_SECTIONS=Object.freeze({home:'League home','my-team':'My Team',rosters:'Rosters',draft:'Draft','free-agency':'Free Agency',season:'Season',stats:'Statistics',trades:'Trades',prep:'Match Prep',admin:'Admin tools','site-admin':'Admin tools',private:'Private section'});
export const PRESENCE_UPSERT="INSERT INTO lamina_live_presence(user_id,league_id,section,seen_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM league_members m WHERE m.user_id=? AND m.league_id=? AND m.status='active') ON CONFLICT(user_id) DO UPDATE SET league_id=excluded.league_id,section=excluded.section,seen_at=excluded.seen_at WHERE excluded.seen_at>=lamina_live_presence.seen_at";
export const PRESENCE_READ="SELECT COALESCE(NULLIF(trim(p.username),''),'League member') AS name,COALESCE((SELECT f.name FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id WHERE a.user_id=v.user_id AND a.league_id=v.league_id AND a.status='active' AND f.status='active' ORDER BY a.assigned_at DESC LIMIT 1),'') AS franchise,v.section,v.seen_at AS seenAt FROM lamina_live_presence v JOIN league_members m ON m.user_id=v.user_id AND m.league_id=v.league_id AND m.status='active' LEFT JOIN profiles p ON p.id=v.user_id WHERE v.league_id=? AND v.seen_at>? ORDER BY v.seen_at DESC LIMIT 501";
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
async function exists(db){return !!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='lamina_live_presence'").first();}
export async function expirePresence(db,now=Date.now()){if(db&&await exists(db))await db.prepare('DELETE FROM lamina_live_presence WHERE seen_at<=?').bind(now-PRESENCE_TTL).run();}
export function publicPresence(rows,now){return rows.slice(0,500).filter(r=>Object.hasOwn(PRESENCE_SECTIONS,r.section)&&Number.isFinite(r.seenAt)&&r.seenAt>now-PRESENCE_TTL).map(r=>({name:String(r.name).slice(0,160),franchise:String(r.franchise||'').slice(0,160),section:PRESENCE_SECTIONS[r.section],secondsAgo:Math.max(0,Math.floor((now-r.seenAt)/1000))}));}
export async function handlePresence(request,env,ctx,getSession){
 const url=new URL(request.url),match=url.pathname.match(/^\/api\/pilot\/(admin\/)?presence\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i);
 if(!match||env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const admin=!!match[1],league=match[2],db=env.AUTH_DB;
 if(request.method!==(admin?'GET':'POST'))return reply(405,{error:'Method not allowed'});
 if(!db)return reply(503,{error:'Presence unavailable'});
 try{
 const session=await getSession(request,env,ctx),user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,user))return reply(403,{error:'Account access required'});
 if(admin&&!(await siteAdminFor(db,user.id)).isSiteAdmin)return reply(403,{error:'Site admin access required'});
 const access=await loadPilotLeague(db,user.id,user.email,league);if(access.status!==200)return reply(access.status,{error:'League not available'});
 const now=Date.now();
 if(admin){
 if(!await exists(db))return reply(200,{leagueId:league,people:[],partial:false});
 await expirePresence(db,now);
 const rows=(await db.prepare(PRESENCE_READ).bind(league,now-PRESENCE_TTL).all()).results||[];
 if(!(await siteAdminFor(db,user.id)).isSiteAdmin)return reply(403,{error:'Site admin access required'});
 const membership=await db.prepare("SELECT 1 AS active FROM league_members WHERE user_id=? AND league_id=? AND status='active' LIMIT 1").bind(user.id,league).first();
 if(!membership)return reply(404,{error:'League not available'});
 return reply(200,{leagueId:league,people:publicPresence(rows,now),partial:rows.length>500});
 }
 if(request.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(403,{error:'Invalid request origin or type'});
 const raw=await request.text();if(raw.length>512)return reply(413,{error:'Request too large'});
 let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
 if(p?.action==='stop'){
 if(await exists(db))await db.prepare('DELETE FROM lamina_live_presence WHERE user_id=?').bind(user.id).run();
 return reply(200,{saved:true});
 }
 if(p?.action!=='heartbeat'||p.share!==true||typeof p.section!=='string'||!Object.hasOwn(PRESENCE_SECTIONS,p.section))return reply(400,{error:'Invalid presence heartbeat'});
 if(!await exists(db))await db.prepare(PRESENCE_SCHEMA).run();
 await expirePresence(db,now);
 const result=await db.prepare(PRESENCE_UPSERT).bind(user.id,league,p.section,now,user.id,league).run();
 if(Number(result.meta?.changes??result.changes??0)!==1)return reply(409,{error:'Membership changed'});
 if(shouldRecordUsage(p)){try{await recordUsageSample(db,league,user.id,p,now);}catch{/* Optional analytics never break live presence. */}}
 return reply(200,{saved:true});
 }catch{return reply(503,{error:'Presence unavailable'});}
}
