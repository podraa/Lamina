import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
export const USAGE_SECTIONS=Object.freeze({home:'League home','my-team':'My Team',rosters:'Rosters',draft:'Draft','free-agency':'Free Agency',season:'Season',stats:'Statistics',trades:'Trades',prep:'Match Prep'});
export const RETENTION_DAYS=90;
const DAY=86400000,dayAt=t=>new Date(t).toISOString().slice(0,10);
const missing=e=>/no such table: lamina_usage_(daily|cursor)/i.test(String(e?.message));
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
export function shouldRecordUsage(p){return p?.action==='heartbeat'&&p.share===true&&p.usage===true&&Object.hasOwn(USAGE_SECTIONS,p.section);}
// Bound sampling on the server, even with multiple tabs or devices. Time is
// only credited for consecutive samples in the same section, on the same day,
// with an explicit visible-continuity hint and at most 60 seconds of gap.
// One atomic batch: a stale/duplicate heartbeat cannot inflate totals.
export async function recordUsageSample(db,league,user,p,now=Date.now()){
 if(!shouldRecordUsage(p))return false;
 const day=dayAt(now),section=p.section,continuous=p.continuous===true?1:0;
 const membership="EXISTS(SELECT 1 FROM league_members m WHERE m.user_id=? AND m.league_id=? AND m.status='active')";
 const accept="(c.user_id IS NULL OR (? > c.seen_at AND (? - c.seen_at)>=CASE WHEN c.league_id=? AND c.section=? THEN 20000 ELSE 5000 END))";
 const aggregate=db.prepare(`INSERT INTO lamina_usage_daily(league_id,user_id,day,section,samples,entries,seconds)
 SELECT ?,?,?,?,1,
 CASE WHEN c.user_id IS NULL OR c.league_id<>? OR c.section<>? OR c.day<>? OR ?=0 OR ?-c.seen_at>60000 THEN 1 ELSE 0 END,
 CASE WHEN c.league_id=? AND c.section=? AND c.day=? AND ?=1 AND ?-c.seen_at BETWEEN 20000 AND 60000 THEN CAST((?-c.seen_at)/1000 AS INTEGER) ELSE 0 END
 FROM (SELECT 1) x LEFT JOIN lamina_usage_cursor c ON c.user_id=?
 WHERE ${membership} AND ${accept}
 ON CONFLICT(league_id,user_id,day,section) DO UPDATE SET samples=samples+1,entries=entries+excluded.entries,seconds=seconds+excluded.seconds`).bind(league,user,day,section,league,section,day,continuous,now,league,section,day,continuous,now,now,user,user,league,now,now,league,section);
 const cursor=db.prepare(`INSERT INTO lamina_usage_cursor(user_id,league_id,section,day,seen_at)
 SELECT ?,?,?,?,? WHERE ${membership}
 ON CONFLICT(user_id) DO UPDATE SET league_id=excluded.league_id,section=excluded.section,day=excluded.day,seen_at=excluded.seen_at
 WHERE excluded.seen_at>lamina_usage_cursor.seen_at AND excluded.seen_at-lamina_usage_cursor.seen_at>=CASE WHEN excluded.league_id=lamina_usage_cursor.league_id AND excluded.section=lamina_usage_cursor.section THEN 20000 ELSE 5000 END`).bind(user,league,section,day,now,user,league);
 try{const r=await db.batch([aggregate,cursor]);return Number(r[0]?.meta?.changes??r[0]?.changes??0)>0;}catch(e){if(missing(e))return false;throw e;}
}
export async function expireUsage(db,now=Date.now()){
 if(!db)return;
 try{await db.batch([db.prepare('DELETE FROM lamina_usage_daily WHERE day<?').bind(dayAt(now-(RETENTION_DAYS-1)*DAY)),db.prepare('DELETE FROM lamina_usage_cursor WHERE seen_at<?').bind(now-2*DAY)]);}catch(e){if(!missing(e))throw e;}
}
export async function readUserAnalytics(db,league,days=30,now=Date.now()){
 days=days===7?7:30;const today=dayAt(now),start=dayAt(now-(days-1)*DAY),month=dayAt(now-29*DAY);
 const scope="d.league_id=? AND d.day>=? AND d.day<=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.user_id=d.user_id AND m.league_id=d.league_id AND m.status='active')";
 const sum="COALESCE(SUM(d.entries),0) AS entries,COALESCE(SUM(d.seconds),0) AS seconds";
 try{
  const [summary,daily,pages,coaches,memberSections]=await db.batch([
   db.prepare(`SELECT COUNT(DISTINCT CASE WHEN d.day=? THEN d.user_id END) AS dau,COUNT(DISTINCT d.user_id) AS mau,COUNT(DISTINCT CASE WHEN d.day>=? THEN d.user_id END) AS activeUsers,COALESCE(SUM(CASE WHEN d.day>=? THEN d.entries ELSE 0 END),0) AS entries,COALESCE(SUM(CASE WHEN d.day>=? THEN d.seconds ELSE 0 END),0) AS seconds FROM lamina_usage_daily d WHERE ${scope}`).bind(today,start,start,start,league,month,today),
   db.prepare(`SELECT d.day,COUNT(DISTINCT d.user_id) AS users,${sum} FROM lamina_usage_daily d WHERE ${scope} GROUP BY d.day ORDER BY d.day`).bind(league,start,today),
   db.prepare(`SELECT d.section,COUNT(DISTINCT d.user_id) AS users,${sum} FROM lamina_usage_daily d WHERE ${scope} GROUP BY d.section ORDER BY entries DESC,d.section`).bind(league,start,today),
   db.prepare(`SELECT d.user_id,COALESCE(NULLIF(trim(p.username),''),'League member') AS name,COUNT(DISTINCT d.day) AS days,${sum} FROM lamina_usage_daily d LEFT JOIN profiles p ON p.id=d.user_id WHERE ${scope} GROUP BY d.user_id ORDER BY seconds DESC,entries DESC,d.user_id LIMIT 201`).bind(league,start,today),
   // Limit breakdowns to the displayed members, using the same active league, period and ordering.
   db.prepare(`SELECT d.user_id,d.section,COUNT(DISTINCT d.day) AS days,${sum} FROM lamina_usage_daily d WHERE ${scope} AND d.user_id IN (SELECT d.user_id FROM lamina_usage_daily d WHERE ${scope} GROUP BY d.user_id ORDER BY SUM(d.seconds) DESC,SUM(d.entries) DESC,d.user_id LIMIT 200) GROUP BY d.user_id,d.section ORDER BY d.user_id,seconds DESC,entries DESC,d.section`).bind(league,start,today,league,start,today)
  ]);
  const totals=summary.results?.[0]||{},byDay=new Map((daily.results||[]).map(r=>[r.day,r]));
  const trend=Array.from({length:days},(_,i)=>{const day=dayAt(now-(days-1-i)*DAY);return byDay.get(day)||{day,users:0,entries:0,seconds:0};});
  const sectionsByUser=new Map();
  for(const {user_id,section,days,entries,seconds} of memberSections.results||[]){if(!Object.hasOwn(USAGE_SECTIONS,section))continue;if(!sectionsByUser.has(user_id))sectionsByUser.set(user_id,[]);sectionsByUser.get(user_id).push({section,label:USAGE_SECTIONS[section],days,entries,seconds});}
  return {leagueId:league,ready:true,days,start,today,timezone:'UTC',retentionDays:RETENTION_DAYS,summary:totals,trend,pages:(pages.results||[]).filter(r=>Object.hasOwn(USAGE_SECTIONS,r.section)).map(r=>({...r,label:USAGE_SECTIONS[r.section]})),coaches:(coaches.results||[]).slice(0,200).map(({user_id,...member})=>({...member,sections:sectionsByUser.get(user_id)||[]})),partial:(coaches.results||[]).length>200};
 }catch(e){if(missing(e))return {leagueId:league,ready:false,days};throw e;}
}
export async function handleUserAnalytics(request,env,ctx,getSession){
 const url=new URL(request.url),match=url.pathname.match(/^\/api\/pilot\/admin\/user-analytics\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i);
 if(!match||env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
 const db=env.AUTH_DB;if(!db)return reply(503,{error:'Analytics unavailable'});
 try{const session=await getSession(request,env,ctx),u=session?.user;if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site admin access required'});
 const league=match[1],access=await loadPilotLeague(db,u.id,u.email,league);if(access.status!==200)return reply(access.status,{error:'League not available'});
 const result=await readUserAnalytics(db,league,url.searchParams.get('days')==='7'?7:30);
 if(!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site admin access required'});
 if(!await db.prepare("SELECT 1 AS active FROM league_members WHERE user_id=? AND league_id=? AND status='active' LIMIT 1").bind(u.id,league).first())return reply(404,{error:'League not available'});
 return reply(200,result);
 }catch{return reply(503,{error:'Analytics unavailable'});}
}
