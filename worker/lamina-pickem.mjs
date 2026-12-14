import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {loadLadder} from './lamina-ladder.mjs';
import {eloWeek} from './lamina-elo.mjs';
export const PICKEM_SCHEMA="CREATE TABLE IF NOT EXISTS lamina_pickem (\n league_id TEXT NOT NULL, season_id TEXT NOT NULL, user_id TEXT NOT NULL,\n week INTEGER NOT NULL CHECK(week>0), home_team TEXT NOT NULL, away_team TEXT NOT NULL,\n winner TEXT NOT NULL CHECK(winner=home_team OR winner=away_team),\n locks_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,\n PRIMARY KEY(league_id,season_id,user_id,week,home_team,away_team),\n FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,\n FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE,\n FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE\n);";

// One eligibility policy for directory and atomic writes. Site admins must
// still be active members of this league; a role is not a franchise.
export const PICKEM_ADMIN_SQL="(m.role IN ('owner','admin','commissioner','manager') OR EXISTS(SELECT 1 FROM site_admins sa WHERE sa.user_id=m.user_id AND lower(trim(sa.status))='active' AND lower(trim(sa.role)) IN ('admin','super_admin','superadmin')))";
export const PICKEM_ELIGIBLE_SQL=`(${PICKEM_ADMIN_SQL} OR EXISTS(SELECT 1 FROM league_season_memberships sm JOIN franchise_assignments fa ON fa.league_id=sm.league_id AND fa.user_id=sm.user_id AND fa.status='active' JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active' WHERE sm.league_id=m.league_id AND sm.user_id=m.user_id AND sm.season_id=SEASON_REF AND sm.status='participating'))`;
const roundWeek=(r)=>`CAST(trim(replace(lower(CAST(json_extract(${r}.replay_data,'$.week') AS TEXT)),'week','')) AS INTEGER)`;
const completed=(r)=>`${r}.league_id IS NOT NULL AND ${r}.season_id IS NOT NULL AND ${roundWeek(r)}>0 AND length(trim(COALESCE(json_extract(${r}.replay_data,'$.winner'),'')))>0 AND lower(json_extract(${r}.replay_data,'$.winner')) IN (lower(json_extract(${r}.replay_data,'$.players.p1')),lower(json_extract(${r}.replay_data,'$.players.p2')))`;
const cutoff=r=>`MIN(CAST(unixepoch('now') AS INTEGER)*1000,COALESCE(CAST(unixepoch(${r}.created_at) AS INTEGER)*1000,CAST(unixepoch('now') AS INTEGER)*1000),CASE WHEN CAST(json_extract(${r}.replay_data,'$.uploadtime') AS INTEGER)>0 THEN CASE WHEN CAST(json_extract(${r}.replay_data,'$.uploadtime') AS INTEGER)>100000000000 THEN CAST(json_extract(${r}.replay_data,'$.uploadtime') AS INTEGER) ELSE CAST(json_extract(${r}.replay_data,'$.uploadtime') AS INTEGER)*1000 END ELSE CAST(unixepoch('now') AS INTEGER)*1000 END)`;
export const ROUND_LOCK_SCHEMA="CREATE TABLE IF NOT EXISTS lamina_pickem_round_locks(league_id TEXT NOT NULL,season_id TEXT NOT NULL,week INTEGER NOT NULL,locks_at INTEGER NOT NULL,PRIMARY KEY(league_id,season_id,week),FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE)";
const stores=['league_replays','replays'];
export const ROUND_LOCK_TRIGGERS=stores.flatMap(table=>['INSERT','UPDATE OF replay_data,season_id,league_id'].map((event,i)=>`CREATE TRIGGER IF NOT EXISTS lamina_pickem_lock_${table}_${i} AFTER ${event} ON ${table} WHEN ${completed('NEW')} BEGIN INSERT INTO lamina_pickem_round_locks(league_id,season_id,week,locks_at) VALUES(NEW.league_id,NEW.season_id,${roundWeek('NEW')},${cutoff('NEW')}) ON CONFLICT(league_id,season_id,week) DO UPDATE SET locks_at=MIN(locks_at,excluded.locks_at); END`));
export const ROUND_LOCK_BACKFILL=stores.map(table=>`INSERT INTO lamina_pickem_round_locks(league_id,season_id,week,locks_at) SELECT r.league_id,r.season_id,${roundWeek('r')},MIN(${cutoff('r')}) FROM ${table} r WHERE r.league_id=? AND r.season_id=? AND ${completed('r')} GROUP BY r.league_id,r.season_id,${roundWeek('r')} ON CONFLICT(league_id,season_id,week) DO UPDATE SET locks_at=MIN(locks_at,excluded.locks_at)`);

// Store the authenticated administrator and actual lock time privately.
// A trigger writes the same durable round lock used by automatic replay
// locks, so a stale pick request cannot win a race after this commits.
export const MANUAL_LOCK_SCHEMA="CREATE TABLE IF NOT EXISTS lamina_pickem_manual_locks(league_id TEXT NOT NULL,season_id TEXT NOT NULL,week INTEGER NOT NULL CHECK(week>0),locks_at INTEGER NOT NULL,actor_id TEXT NOT NULL,PRIMARY KEY(league_id,season_id,week),FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE)";
export const MANUAL_LOCK_TRIGGER="CREATE TRIGGER IF NOT EXISTS lamina_pickem_lock_manual AFTER INSERT ON lamina_pickem_manual_locks BEGIN INSERT INTO lamina_pickem_round_locks(league_id,season_id,week,locks_at) VALUES(NEW.league_id,NEW.season_id,NEW.week,NEW.locks_at) ON CONFLICT(league_id,season_id,week) DO UPDATE SET locks_at=MIN(locks_at,excluded.locks_at); END";
export const MANUAL_LOCK_SQL=`INSERT INTO lamina_pickem_manual_locks(league_id,season_id,week,locks_at,actor_id)
 SELECT s.league_id,s.id,?,MAX(CAST((julianday('now')-2440587.5)*86400000 AS INTEGER),CAST(unixepoch('now') AS INTEGER)*1000+1),?
 FROM league_seasons s
 WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=?
 AND CAST(unixepoch('now') AS INTEGER)*1000<?
 AND NOT EXISTS(SELECT 1 FROM lamina_pickem_round_locks q WHERE q.league_id=s.league_id AND q.season_id=s.id AND q.week=?)
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active' AND ${PICKEM_ADMIN_SQL})
 ON CONFLICT(league_id,season_id,week) DO NOTHING`;

// Preserve replay-derived locks independently of the earliest combined lock.
// Otherwise a manual lock preceding a result could hide that result forever.
export const RESULT_LOCK_SCHEMA=ROUND_LOCK_SCHEMA.replace('lamina_pickem_round_locks','lamina_pickem_result_locks');
export const RESULT_LOCK_TRIGGERS=ROUND_LOCK_TRIGGERS.map(sql=>sql.replace('lamina_pickem_lock_','lamina_pickem_result_lock_').replaceAll('lamina_pickem_round_locks','lamina_pickem_result_locks'));
export const RESULT_LOCK_BACKFILL=ROUND_LOCK_BACKFILL.map(sql=>sql.replaceAll('lamina_pickem_round_locks','lamina_pickem_result_locks'));
export const MANUAL_UNLOCK_TRIGGER="CREATE TRIGGER IF NOT EXISTS lamina_pickem_unlock_manual AFTER DELETE ON lamina_pickem_manual_locks BEGIN DELETE FROM lamina_pickem_round_locks WHERE league_id=OLD.league_id AND season_id=OLD.season_id AND week=OLD.week AND locks_at=OLD.locks_at AND NOT EXISTS(SELECT 1 FROM lamina_pickem_result_locks r WHERE r.league_id=OLD.league_id AND r.season_id=OLD.season_id AND r.week=OLD.week); END";
export const MANUAL_UNLOCK_SQL=`DELETE FROM lamina_pickem_manual_locks AS l
 WHERE l.league_id=? AND l.season_id=? AND l.week=?
 AND CAST(unixepoch('now') AS INTEGER)*1000<?
 AND EXISTS(SELECT 1 FROM league_seasons s WHERE s.league_id=l.league_id AND s.id=l.season_id AND s.status='active' AND s.data=?)
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=l.league_id AND m.user_id=? AND m.status='active' AND ${PICKEM_ADMIN_SQL})
 AND EXISTS(SELECT 1 FROM lamina_pickem_round_locks q WHERE q.league_id=l.league_id AND q.season_id=l.season_id AND q.week=l.week AND q.locks_at=l.locks_at)
 AND NOT EXISTS(SELECT 1 FROM lamina_pickem_result_locks r WHERE r.league_id=l.league_id AND r.season_id=l.season_id AND r.week=l.week)`;

export const PERSONAL_LOCK_SCHEMA="CREATE TABLE IF NOT EXISTS lamina_pickem_personal_locks(league_id TEXT NOT NULL,season_id TEXT NOT NULL,user_id TEXT NOT NULL,week INTEGER NOT NULL CHECK(week>0),locked_at INTEGER NOT NULL,PRIMARY KEY(league_id,season_id,user_id,week),FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE,FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE)";
export const PERSONAL_LOCK_SQL=`INSERT INTO lamina_pickem_personal_locks(league_id,season_id,user_id,week,locked_at)
 SELECT s.league_id,s.id,?,?,CAST(unixepoch('now') AS INTEGER)*1000 FROM league_seasons s
 WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=? AND CAST(unixepoch('now') AS INTEGER)*1000<?
 AND NOT EXISTS(SELECT 1 FROM lamina_pickem_round_locks q WHERE q.league_id=s.league_id AND q.season_id=s.id AND q.week=?)
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active' AND ${PICKEM_ELIGIBLE_SQL.replace('SEASON_REF','s.id')})
 AND EXISTS(SELECT 1 FROM lamina_pickem p WHERE p.league_id=s.league_id AND p.season_id=s.id AND p.user_id=? AND p.week=?)
 ON CONFLICT(league_id,season_id,user_id,week) DO NOTHING`;
export const PERSONAL_UNLOCK_SQL=`DELETE FROM lamina_pickem_personal_locks AS l WHERE l.league_id=? AND l.season_id=? AND l.user_id=? AND l.week=? AND CAST(unixepoch('now') AS INTEGER)*1000<?
 AND EXISTS(SELECT 1 FROM league_seasons s WHERE s.league_id=l.league_id AND s.id=l.season_id AND s.status='active' AND s.data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=l.user_id AND m.status='active' AND ${PICKEM_ELIGIBLE_SQL.replace('SEASON_REF','s.id')}))
 AND NOT EXISTS(SELECT 1 FROM lamina_pickem_round_locks q WHERE q.league_id=l.league_id AND q.season_id=l.season_id AND q.week=l.week)`;
export const PERSONAL_PICK_GUARD="AND NOT EXISTS(SELECT 1 FROM lamina_pickem_personal_locks l WHERE l.league_id=s.league_id AND l.season_id=s.id AND l.user_id=? AND l.week=?)";
async function ensureRoundLocks(db,league,season){
 const found=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('lamina_pickem_round_locks','lamina_pickem_lock_league_replays_0','lamina_pickem_lock_league_replays_1','lamina_pickem_lock_replays_0','lamina_pickem_lock_replays_1','lamina_pickem_manual_locks','lamina_pickem_lock_manual','lamina_pickem_result_locks','lamina_pickem_result_lock_league_replays_0','lamina_pickem_result_lock_league_replays_1','lamina_pickem_result_lock_replays_0','lamina_pickem_result_lock_replays_1','lamina_pickem_unlock_manual','lamina_pickem_personal_locks')").first();
 if(Number(found?.n)!==14)await db.batch([db.prepare(ROUND_LOCK_SCHEMA),...ROUND_LOCK_TRIGGERS.map(sql=>db.prepare(sql)),db.prepare(MANUAL_LOCK_SCHEMA),db.prepare(MANUAL_LOCK_TRIGGER),db.prepare(RESULT_LOCK_SCHEMA),...RESULT_LOCK_TRIGGERS.map(sql=>db.prepare(sql)),db.prepare(MANUAL_UNLOCK_TRIGGER),db.prepare(PERSONAL_LOCK_SCHEMA)]);
 // Backfill existing imports before evaluating eligibility. The triggers
 // persist new locks atomically, even if a replay is subsequently deleted.
 await db.batch([...ROUND_LOCK_BACKFILL,...RESULT_LOCK_BACKFILL].map(sql=>db.prepare(sql).bind(league,season)));
 return (await db.prepare("SELECT r.week,r.locks_at AS locksAt,CASE WHEN m.locks_at=r.locks_at AND NOT EXISTS(SELECT 1 FROM lamina_pickem_result_locks a WHERE a.league_id=r.league_id AND a.season_id=r.season_id AND a.week=r.week) THEN 'manual' ELSE 'first-result' END AS reason FROM lamina_pickem_round_locks r LEFT JOIN lamina_pickem_manual_locks m ON m.league_id=r.league_id AND m.season_id=r.season_id AND m.week=r.week WHERE r.league_id=? AND r.season_id=?").bind(league,season).all()).results||[];
}

const WEEK=604800000;
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const key=(w,h,a)=>JSON.stringify([w,h,a]);
export function projectPickem(snapshot,fixture,ladder,rows,coaches,userId,now=Date.now(),roundLocks=[],{admin=false,personalLocks=[]}={}){
 const raw=snapshot?.settings?.seasonStartDate;
 const start=typeof raw==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw)?Date.parse(raw+'T00:00:00Z'):NaN;
 const calendar=Number.isFinite(start)&&new Date(start).toISOString().slice(0,10)===raw;
 const verified=ladder?.status==='verified_fixture_based'&&!ladder.partialReplayIndex&&Array.isArray(ladder.matchResults);
 const directory=new Map(coaches.map(x=>[x.userId,x.franchise])),myLocks=new Set(personalLocks.map(x=>x.week));
 const fixtures=new Map(),results=new Map(),duplicates=new Set(),closedWeeks=new Set(),resultWeeks=new Set(),deadlines=new Map();
 for(const round of fixture.rounds||[]){const week=eloWeek(round.week);if(week===null)continue;for(const m of round.matches){const k=key(week,m.home,m.away);if(fixtures.has(k))duplicates.add(k);fixtures.set(k,{week,home:m.home,away:m.away});}}
 if(verified)for(const r of ladder.matchResults){const week=eloWeek(r.week);if(week===null)continue;closedWeeks.add(week);resultWeeks.add(week);const k=key(week,r.home,r.away);if(results.has(k))duplicates.add(k);else if([r.home,r.away].includes(r.winner))results.set(k,r.winner);}
 for(const r of rows){if(Number.isSafeInteger(r.locksAt))deadlines.set(r.week,Math.min(deadlines.get(r.week)??Infinity,r.locksAt));}
 const recordedLocks=new Map(roundLocks.map(r=>[r.week,r.locksAt])),lockReasons=new Map(roundLocks.map(r=>[r.week,r.reason==='manual'?'manual':'first-result']));for(const week of recordedLocks.keys())closedWeeks.add(week);
 const mine=new Map(),mineCounted=new Map(),board=new Map(),predictions=new Map();
 for(const r of rows){const k=key(r.week,r.home,r.away),m=fixtures.get(k);if(!m||duplicates.has(k)||![m.home,m.away].includes(r.winner)||!directory.has(r.userId))continue;
  const winner=results.get(k)||null;
  const timely=Number.isFinite(r.updatedAt)&&r.updatedAt<Math.min(r.locksAt,recordedLocks.get(r.week)??Infinity);
  if(r.userId===userId){mine.set(k,r.winner);mineCounted.set(k,timely);}
  const list=predictions.get(k)||[];list.push({participant:directory.get(r.userId),pick:r.winner,status:!timely?'late':winner?(winner===r.winner?'correct':'incorrect'):'pending'});predictions.set(k,list);
  if(winner&&timely){const t=board.get(r.userId)||{franchise:directory.get(r.userId),points:0,settled:0};t.settled++;t.points+=Number(winner===r.winner);board.set(r.userId,t);}
 }
 const settledWeeks=new Set();for(const week of new Set([...fixtures.values()].map(m=>m.week))){const keys=[...fixtures].filter(([,m])=>m.week===week).map(([k])=>k);if(verified&&keys.length&&keys.every(k=>!duplicates.has(k)&&results.has(k)))settledWeeks.add(week);}
 const rounds=[...fixtures.entries()].filter(([k])=>!duplicates.has(k)).map(([k,m])=>{
  const begins=calendar?start+(m.week-1)*WEEK:null;
  // Old v1 picks stored the round start as their deadline. Explicit policy
  // change extends only that exact legacy deadline, not arbitrary older locks.
  const stored=deadlines.get(m.week)??Infinity,legacy=stored===begins;
  const naturalDeadline=calendar?Math.min(begins+WEEK,legacy?Infinity:stored):null;
  const deadline=calendar?Math.min(naturalDeadline,recordedLocks.get(m.week)??Infinity):null;
  const started=closedWeeks.has(m.week),roundOpen=!!(calendar&&verified&&directory.has(userId)&&now<deadline&&!started),personalLocked=myLocks.has(m.week);
  const showAll=admin===true,showCorrect=settledWeeks.has(m.week);const visible=(predictions.get(k)||[]).filter(x=>showAll||showCorrect&&x.status==='correct').sort((a,b)=>a.participant.localeCompare(b.participant));
  return {...m,opensAt:begins,locksAt:deadline,open:roundOpen&&!personalLocked,roundOpen,personalLocked,lockReason:started?(resultWeeks.has(m.week)?'first-result':lockReasons.get(m.week)||'first-result'):deadline!==null&&now>=deadline?'week-ended':null,canUnlock:!!(calendar&&verified&&lockReasons.get(m.week)==='manual'&&!resultWeeks.has(m.week)&&now<naturalDeadline),naturalDeadline,pick:mine.get(k)||null,pickCounted:mineCounted.get(k)??null,winner:results.get(k)||null,...(showAll||showCorrect?{revealedPicks:visible,revealMode:showAll?'site-admin':'settled-correct',roundSettled:showCorrect}:{})};
 });
 return {calendar,verified,eligible:directory.has(userId),matches:rounds,leaderboard:[...board.values()].sort((a,b)=>b.points-a.points||b.settled-a.settled||a.franchise.localeCompare(b.franchise))};
}
async function ready(db){return !!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='lamina_pickem'").first();}
async function context(db,user,league){
 const access=await loadPilotLeague(db,user.id,user.email,league);if(access.status!==200)return access;
 const season=await db.prepare("SELECT id AS id,name AS name,data AS snapshot FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(league).first();
 const scope={league:{leagueId:league,leagueName:access.body.league.leagueName},season:season?{id:season.id,name:season.name}:null};
 if(!await ready(db))return {status:200,body:{...scope,ready:false,readOnly:true}};
 if(!season)return {status:200,body:{...scope,ready:true,readOnly:true,matches:[],leaderboard:[]}};
 const snapshot=JSON.parse(season.snapshot),fixture=projectPublishedFixtures(snapshot);
 const ladder=await loadLadder(db,user.id,user.email,league);
 if(ladder.status!==200||ladder.body.season?.id!==season.id)return {status:409,body:{error:'Season changed or results unavailable'}};
 const coaches=(await db.prepare("SELECT DISTINCT m.user_id AS userId,f.name AS franchise FROM league_members m JOIN league_season_memberships sm ON sm.league_id=m.league_id AND sm.user_id=m.user_id AND sm.season_id=? AND sm.status='participating' JOIN franchise_assignments fa ON fa.league_id=m.league_id AND fa.user_id=m.user_id AND fa.status='active' JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active' WHERE m.league_id=? AND m.status='active' LIMIT 401").bind(season.id,league).all()).results||[];
 if(coaches.length>400||new Set(coaches.map(x=>x.userId)).size!==coaches.length||new Set(coaches.map(x=>x.franchise)).size!==coaches.length)return {status:409,body:{error:'Coach directory requires reconciliation'}};
 const administrators=(await db.prepare("SELECT m.user_id AS userId,COALESCE(NULLIF(trim(p.username),''),'League admin') AS label FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id WHERE m.league_id=? AND m.status='active' AND "+PICKEM_ADMIN_SQL+" ORDER BY m.user_id LIMIT 401").bind(league).all()).results||[];
 if(administrators.length>400)return {status:409,body:{error:'Admin directory exceeds limit'}};
 const assigned=new Set(coaches.map(c=>c.userId));
 const participants=[...coaches,...administrators.filter(a=>!assigned.has(a.userId)).map((a,i)=>({userId:a.userId,franchise:a.label==='League admin'?'League admin '+(i+1):a.label+' (admin)'}))];
 const roundLocks=await ensureRoundLocks(db,league,season.id);
 const rows=(await db.prepare("SELECT user_id AS userId,week,home_team AS home,away_team AS away,winner,locks_at AS locksAt,updated_at AS updatedAt FROM lamina_pickem WHERE league_id=? AND season_id=? LIMIT 50001").bind(league,season.id).all()).results||[];
 if(rows.length>50000)return {status:503,body:{error:'Pick’em data limit exceeded'}};
 const personalLocks=(await db.prepare('SELECT week FROM lamina_pickem_personal_locks WHERE league_id=? AND season_id=? AND user_id=?').bind(league,season.id,user.id).all()).results||[];
 const siteAdmin=administrators.some(a=>a.userId===user.id)&&(await siteAdminFor(db,user.id)).isSiteAdmin===true;
 return {status:200,body:{...scope,ready:true,readOnly:true,canLockRound:administrators.some(a=>a.userId===user.id),...projectPickem(snapshot,fixture,ladder.body,rows,participants,user.id,Date.now(),roundLocks,{admin:siteAdmin,personalLocks})},season};
}
export async function handlePickem(request,env,ctx,getSession){
 const url=new URL(request.url),league=url.pathname.match(/^\/api\/pilot\/pickem\/([a-f0-9-]{36})$/i)?.[1];
 if(env.AUTH_PILOT_ENABLED!=='true'||!league)return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(!env.AUTH_DB)return reply(503,{error:'Unavailable'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 const user=session?.user;if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,user))return reply(403,{error:'Outside pilot'});
 try{
  if(request.method==='GET'){const x=await context(env.AUTH_DB,user,league);return reply(x.status,x.body);}
  if(request.headers.get('origin')!==url.origin)return reply(403,{error:'Invalid origin'});
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
  const raw=await request.text();if(raw.length>4096)return reply(413,{error:'Request too large'});let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
  if(p?.action==='setup'){
   if(!(await siteAdminFor(env.AUTH_DB,user.id)).isSiteAdmin||p.confirm!==true)return reply(403,{error:'Site admin confirmation required'});
   const a=await loadPilotLeague(env.AUTH_DB,user.id,user.email,league);if(a.status!==200)return reply(a.status,a.body);
   await env.AUTH_DB.prepare(PICKEM_SCHEMA).run();return reply(200,{saved:true});
  }
  if(p?.action==='lock-round'){
   if(p.confirm!==true||!Number.isSafeInteger(p.week)||p.week<1||typeof p.seasonId!=='string')return reply(400,{error:'Confirm a published fixture week'});
   const x=await context(env.AUTH_DB,user,league);if(x.status!==200)return reply(x.status,x.body);
   if(!x.body.canLockRound)return reply(403,{error:'League administrator access required'});
   if(!x.body.ready||p.seasonId!==x.season?.id)return reply(409,{error:'Season changed or Pick’em unavailable'});
   const match=x.body.matches.find(m=>m.week===p.week&&m.roundOpen);
   if(!match)return reply(409,{error:'Round is already locked or unavailable'});
   const write=await env.AUTH_DB.prepare(MANUAL_LOCK_SQL).bind(p.week,user.id,league,x.season.id,x.season.snapshot,match.locksAt,p.week,user.id).run();
   if(write.meta?.changes!==1)return reply(409,{error:'Round, season or administrator access changed'});
   return reply(200,{saved:true});
  }
  if(p?.action==='unlock-round'){
   if(p.confirm!==true||!Number.isSafeInteger(p.week)||p.week<1||typeof p.seasonId!=='string')return reply(400,{error:'Confirm a published fixture week'});
   const x=await context(env.AUTH_DB,user,league);if(x.status!==200)return reply(x.status,x.body);
   if(!x.body.canLockRound)return reply(403,{error:'League administrator access required'});
   if(!x.body.ready||p.seasonId!==x.season?.id)return reply(409,{error:'Season changed or Pick’em unavailable'});
   const match=x.body.matches.find(m=>m.week===p.week&&m.canUnlock);
   if(!match)return reply(409,{error:'Only a manually locked round with no recorded result and an unexpired deadline can be reopened'});
   const write=await env.AUTH_DB.prepare(MANUAL_UNLOCK_SQL).bind(league,x.season.id,p.week,match.naturalDeadline,x.season.snapshot,user.id).run();
   if(write.meta?.changes!==1)return reply(409,{error:'Round, season, result or administrator access changed'});
   return reply(200,{saved:true});
  }
  if(p?.action==='lock-mine'||p?.action==='unlock-mine'){
   if(p.confirm!==true||!Number.isSafeInteger(p.week)||p.week<1||typeof p.seasonId!=='string')return reply(400,{error:'Confirm a published fixture week'});
   const x=await context(env.AUTH_DB,user,league);if(x.status!==200)return reply(x.status,x.body);
   if(!x.body.ready||!x.body.eligible||p.seasonId!==x.season?.id)return reply(409,{error:'Season changed or Pick’em unavailable'});
   const m=x.body.matches.find(m=>m.week===p.week&&m.roundOpen);if(!m)return reply(409,{error:'Round is closed'});
   const unlocking=p.action==='unlock-mine';if(unlocking!==m.personalLocked)return reply(409,{error:'Your lock state changed'});
   if(!unlocking&&!x.body.matches.some(m=>m.week===p.week&&m.pick))return reply(409,{error:'Save at least one pick first'});
   const write=unlocking?await env.AUTH_DB.prepare(PERSONAL_UNLOCK_SQL).bind(league,x.season.id,user.id,p.week,m.locksAt,x.season.snapshot).run():await env.AUTH_DB.prepare(PERSONAL_LOCK_SQL).bind(user.id,p.week,league,x.season.id,x.season.snapshot,m.locksAt,p.week,user.id,user.id,p.week).run();
   if(write.meta?.changes!==1)return reply(409,{error:'Round or personal lock state changed'});
   return reply(200,{saved:true});
  }
  if(p?.action!=='pick'||!Number.isSafeInteger(p.week)||typeof p.home!=='string'||typeof p.away!=='string'||![p.home,p.away].includes(p.winner))return reply(400,{error:'Choose a published fixture winner'});
  const x=await context(env.AUTH_DB,user,league);if(x.status!==200)return reply(x.status,x.body);
  const m=x.body.matches?.find(m=>m.week===p.week&&m.home===p.home&&m.away===p.away);
  if(!x.body.ready||!x.body.eligible||p.seasonId!==x.season?.id||!m?.open)return reply(409,{error:'Picks are locked or unavailable'});
  // Atomic clock, snapshot, membership and earliest recorded round deadline
  // checks prevent a stale client or an imported result from reopening picks.
  const sql=`INSERT INTO lamina_pickem(league_id,season_id,user_id,week,home_team,away_team,winner,locks_at,updated_at) SELECT s.league_id,s.id,?,?,?,?,?,?,CAST(unixepoch('now') AS INTEGER)*1000 FROM league_seasons s WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=? AND CAST(unixepoch('now') AS INTEGER)*1000<? AND NOT EXISTS(SELECT 1 FROM lamina_pickem_round_locks q WHERE q.league_id=s.league_id AND q.season_id=s.id AND q.week=?) ${PERSONAL_PICK_GUARD} AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active' AND ${PICKEM_ELIGIBLE_SQL.replace('SEASON_REF','s.id')}) ON CONFLICT(league_id,season_id,user_id,week,home_team,away_team) DO UPDATE SET winner=excluded.winner,locks_at=excluded.locks_at,updated_at=excluded.updated_at`;
  const write=await env.AUTH_DB.prepare(sql).bind(user.id,m.week,m.home,m.away,p.winner,m.locksAt,league,x.season.id,x.season.snapshot,m.locksAt,m.week,user.id,m.week,user.id).run();
  if(write.meta?.changes!==1)return reply(409,{error:'Pick deadline or season changed'});
  return reply(200,{saved:true});
 }catch(e){console.warn('[Lamina pickem]',e?.message||'unknown');return reply(503,{error:'Pick’em unavailable'});}
}
