import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {normalizeTradeRules} from './lamina-rules.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(status,body)=>({status,body});
const fail=(status,error)=>reply(status,{error});
const ownerGuard="EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active')";
const noStartedSeason="NOT EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND status<>'draft')";
const changes=r=>Number(r?.meta?.changes??r?.changes??0);
const label=(x,max)=>typeof x==='string'&&x.trim().length>=2&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x)?x.trim().replace(/\s+/g,' '):null;
async function owner(db,league,user){return db.prepare("SELECT l.id,l.name,l.join_code AS joinCode FROM leagues l JOIN league_members m ON m.league_id=l.id WHERE l.id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active'").bind(league,user).first();}
export async function loadSetup(db,league,user){
 const access=await owner(db,league,user);if(!access)return fail(404,'League setup not available');
 const seasons=(await db.prepare("SELECT id,name,status,data FROM league_seasons WHERE league_id=? ORDER BY created_at,id LIMIT 101").bind(league).all()).results||[];
 const draft=seasons.length===1&&seasons[0].status==='draft'?seasons[0]:null;
 const editable=seasons.length===0||!!draft;
 const franchises=(await db.prepare("SELECT id,name,conference FROM franchises WHERE league_id=? AND status='active' ORDER BY name LIMIT 65").bind(league).all()).results||[];
 const rule=draft?await db.prepare('SELECT * FROM league_trade_rules WHERE league_id=? AND season_id=?').bind(league,draft.id).first():null;
 return reply(200,{league:{leagueId:league,leagueName:access.name},joinCode:access.joinCode,editable,franchises,draft:draft?{id:draft.id,name:draft.name,revision:JSON.parse(draft.data||'{}').setupRevision??null,rules:normalizeTradeRules(rule)}:null});
}
export async function mutateSetup(db,league,user,p){
 const access=await owner(db,league,user);if(!access)return fail(404,'League setup not available');
 const started=await db.prepare("SELECT id FROM league_seasons WHERE league_id=? AND status<>'draft' LIMIT 1").bind(league).first();
 if(started)return fail(409,'First-season setup is closed once a competition has started');
 if(p?.action==='add-franchise'){
  const name=label(p.name,80),conference=p.conference==null||p.conference===''?null:label(p.conference,40);
  if(!name||(p.conference&&conference===null))return fail(400,'Enter a valid franchise name and optional conference');
  if(!UUID.test(p.requestId||''))return fail(400,'Invalid request identifier');
  const existing=await db.prepare('SELECT id,name,conference FROM franchises WHERE league_id=? AND id=?').bind(league,p.requestId).first();
  if(existing)return existing.name===name&&existing.conference===conference?reply(200,{saved:true,id:existing.id}):fail(409,'Request already used');
  const insert=db.prepare("INSERT INTO franchises(id,league_id,name,conference,status,claim_state) SELECT ?,?,?,?,'active','available' WHERE "+ownerGuard+" AND "+noStartedSeason+" AND (SELECT count(*) FROM franchises WHERE league_id=?)<64 AND NOT EXISTS(SELECT 1 FROM franchises WHERE league_id=? AND lower(name)=lower(?))").bind(p.requestId,league,name,conference,league,user,league,league,league,name);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,league_id) SELECT ?,'franchise_created','Franchise created',? WHERE changes()=1").bind(user,league);
  const out=await db.batch([insert,audit]);return changes(out[0])===1?reply(201,{saved:true,id:p.requestId}):fail(409,'Franchise name already used, league changed, or franchise limit reached');
 }
 if(p?.action==='save-draft'){
  const name=label(p.name,80);
  if(!name||!UUID.test(p.seasonId||''))return fail(400,'Enter a valid season name');
  let rules;try{
   if(typeof p.salaryCap!=='number'||typeof p.minRosterSize!=='number'||typeof p.maxRosterSize!=='number'||typeof p.teamTradeLimit!=='number'||typeof p.freeAgencyTradeLimit!=='number')throw Error('All rule fields are required');
   rules=normalizeTradeRules({leagueId:league,seasonId:p.seasonId,salaryCap:p.salaryCap,minRosterSize:p.minRosterSize,maxRosterSize:p.maxRosterSize,teamTradeLimit:p.teamTradeLimit,freeAgencyTradeLimit:p.freeAgencyTradeLimit,teamSalaryCaps:{}});
   if(rules.salaryCap<=0||rules.minRosterSize<1||rules.maxRosterSize>24)throw Error('Use a positive budget and roster sizes from 1 to 24');
  }catch(e){return fail(400,e.message);}
  const existing=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND status='draft' LIMIT 1").bind(league).first();
  if(existing&&existing.id!==p.seasonId)return fail(409,'Another draft already exists. Refresh setup.');
  if(existing&&JSON.parse(existing.data||'{}').setupRevision!==p.revision)return fail(409,'Setup changed. Refresh and try again.');
  if(!existing&&p.revision!=null)return fail(409,'Draft no longer available');
  const revision=crypto.randomUUID(),snapshot=existing?JSON.parse(existing.data):{};
  snapshot.setupRevision=revision;
  const write=existing?db.prepare("UPDATE league_seasons SET name=?,data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='draft' AND data=? AND "+ownerGuard+" AND "+noStartedSeason).bind(name,JSON.stringify(snapshot),league,p.seasonId,existing.data,league,user,league):db.prepare("INSERT INTO league_seasons(id,league_id,season_key,name,status,data) SELECT ?,?,'1',?,'draft',? WHERE "+ownerGuard+" AND NOT EXISTS(SELECT 1 FROM league_seasons WHERE league_id=?)").bind(p.seasonId,league,name,JSON.stringify(snapshot),league,user,league);
  const rule=db.prepare("INSERT INTO league_trade_rules(league_id,season_id,salary_cap,min_roster_size,max_roster_size,team_trade_limit,free_agency_trade_limit,updated_by) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='draft' AND json_extract(data,'$.setupRevision')=?) ON CONFLICT(league_id,season_id) DO UPDATE SET salary_cap=excluded.salary_cap,min_roster_size=excluded.min_roster_size,max_roster_size=excluded.max_roster_size,team_trade_limit=excluded.team_trade_limit,free_agency_trade_limit=excluded.free_agency_trade_limit,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").bind(league,p.seasonId,rules.salaryCap,rules.minRosterSize,rules.maxRosterSize,rules.teamTradeLimit,rules.freeAgencyTradeLimit,user,league,p.seasonId,revision);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,league_id) SELECT ?,'season_draft_saved','First-season setup saved',? WHERE changes()=1").bind(user,league);
  const out=await db.batch([write,rule,audit]);return out.every(r=>changes(r)===1)?reply(200,{saved:true,id:p.seasonId,revision}):fail(409,'Setup changed. Refresh and try again.');
 }
 return fail(400,'Unknown setup action');
}
export async function handleLeagueSetup(req,env,ctx,getSession){
 const send=r=>new Response(JSON.stringify(r.body),{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer'}});
 if(env.AUTH_PILOT_ENABLED!=='true')return send(fail(404,'Not found'));
 const league=new URL(req.url).pathname.split('/').at(-1);if(!UUID.test(league))return send(fail(400,'Invalid league'));
 if(!['GET','POST'].includes(req.method))return send(fail(405,'Method not allowed'));
 try{
  const session=await getSession(req,env,ctx),user=session?.user;
  if(!session?.session?.id||!await authorizedPilotAccount(env,user))return send(fail(401,'Sign in first'));
  if(req.method==='GET')return send(await loadSetup(env.AUTH_DB,league,user.id));
  if(req.headers.get('origin')!==new URL(req.url).origin)return send(fail(403,'Invalid origin'));
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return send(fail(415,'JSON required'));
  const raw=await req.text();if(raw.length>2048)return send(fail(413,'Request too large'));
  let p;try{p=JSON.parse(raw);}catch{return send(fail(400,'Invalid JSON'));}
  return send(await mutateSetup(env.AUTH_DB,league,user.id,p));
 }catch(e){console.warn('[Lamina first-season setup]',e?.message||'unknown');return send(fail(503,'League setup unavailable; refresh and try again'));}
}
