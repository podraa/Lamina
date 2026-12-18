import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {registrationEnabled} from './lamina-registration.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const available="f.status='active' AND f.claim_state='available' AND NOT EXISTS(SELECT 1 FROM franchise_assignments a WHERE a.league_id=f.league_id AND a.franchise_id=f.id AND a.status='active')";
export async function findJoinLeague(db,code){
 const rows=await db.prepare("SELECT id,name FROM leagues WHERE status='active' AND join_code=? LIMIT 2").bind(code).all();
 return rows.results?.length===1?rows.results[0]:null;
}
export async function submitJoin(db,userId,code,franchiseId){
 const league=await findJoinLeague(db,code);
 if(!league)return {status:404,body:{error:'Invalid or unavailable join code'}};
 if(franchiseId!==null&&!uuid(franchiseId))return {status:400,body:{error:'Invalid franchise'}};
 const m=await db.prepare('SELECT status,role FROM league_members WHERE league_id=? AND user_id=?').bind(league.id,userId).first();
 if(m&&!['rejected','cancelled'].includes(m.status))return {status:409,body:{error:'Membership or request already exists'}};
 const f=franchiseId?await db.prepare("SELECT f.id FROM franchises f WHERE f.league_id=? AND f.id=? AND "+available).bind(league.id,franchiseId).first():null;
 if(franchiseId&&!f)return {status:409,body:{error:'Franchise is no longer available'}};
 const memberId=crypto.randomUUID(),requestId=crypto.randomUUID(),requestedAt=new Date().toISOString();
 const member=db.prepare("INSERT INTO league_members(id,league_id,user_id,role,status,member_type,requested_franchise_id,requested_at) SELECT ?,?,?,'player','pending',?,?,? WHERE EXISTS(SELECT 1 FROM leagues WHERE id=? AND status='active' AND join_code=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM franchises f WHERE f.id=? AND f.league_id=? AND "+available+")) AND (? IS NULL OR NOT EXISTS(SELECT 1 FROM franchise_requests WHERE league_id=? AND user_id=? AND status='pending')) ON CONFLICT(league_id,user_id) DO UPDATE SET status='pending',requested_franchise_id=excluded.requested_franchise_id,member_type=excluded.member_type,requested_at=excluded.requested_at,updated_at=CURRENT_TIMESTAMP WHERE league_members.status IN ('rejected','cancelled') AND league_members.role='player' AND league_members.franchise_id IS NULL").bind(memberId,league.id,userId,franchiseId?'player':'spectator',franchiseId,requestedAt,league.id,code,franchiseId,franchiseId,league.id,franchiseId,league.id,userId);
 const cmds=[member],gate="EXISTS(SELECT 1 FROM league_members WHERE league_id=? AND user_id=? AND status='pending' AND requested_franchise_id IS ? AND requested_at=?)",args=[league.id,userId,franchiseId,requestedAt];
 if(franchiseId)cmds.push(db.prepare("INSERT INTO franchise_requests(id,league_id,user_id,franchise_id,status) SELECT ?,?,?,?,'pending' WHERE "+gate+" AND NOT EXISTS(SELECT 1 FROM franchise_requests WHERE league_id=? AND user_id=? AND status='pending')").bind(requestId,league.id,userId,franchiseId,...args,league.id,userId));
 const requestGate=franchiseId?" AND EXISTS(SELECT 1 FROM franchise_requests WHERE id=? AND league_id=? AND user_id=? AND franchise_id=? AND status='pending')":"";
 cmds.push(db.prepare("SELECT CASE WHEN "+gate+requestGate+" THEN 1 ELSE 0 END AS verified").bind(...args,...(franchiseId?[requestId,league.id,userId,franchiseId]:[])));
 const results=await db.batch(cmds);
 if(Number(results.at(-1)?.results?.[0]?.verified)!==1)return {status:409,body:{error:'Request changed; refresh and try again'}};
 return {status:200,body:{saved:true,leagueName:league.name,status:'pending'}};
}
// New leagues begin with a verified owner, no active season, and no franchise assignment.
// Client request ID is an idempotency key, never an authorization credential.
export async function createLeague(db,userId,p){
 const name=typeof p?.name==='string'?p.name.trim().replace(/\s+/g,' '):'';
 const description=typeof p?.description==='string'?p.description.trim():'';
 if(!uuid(p?.requestId)||name.length<2||name.length>80||description.length>300||/[\u0000-\u001f\u007f]/.test(name+description))return {status:400,body:{error:'Enter a league name of 2 to 80 characters and an optional description of up to 300 characters.'}};
 const id=p.requestId.toLowerCase();
 const existing=async()=>db.prepare("SELECT l.id AS leagueId,l.name AS leagueName,l.description,l.join_code AS joinCode FROM leagues l JOIN league_members m ON m.league_id=l.id AND m.user_id=l.created_by AND m.role='owner' AND m.status='active' WHERE l.id=? AND l.created_by=? AND l.status='active'").bind(id,userId).first();
 const success=(row,status)=>({status,body:{saved:true,leagueId:row.leagueId,leagueName:row.leagueName,joinCode:row.joinCode}});
 const prior=await existing();
 if(prior)return prior.leagueName===name&&prior.description===description?success(prior,200):{status:409,body:{error:'This creation request has already been used.'}};
 const owned=await db.prepare("SELECT count(*) AS n FROM leagues WHERE created_by=? AND status='active'").bind(userId).first();
 if(Number(owned?.n)>=10)return {status:409,body:{error:'You have reached the active league limit of 10.'}};
 const code=crypto.randomUUID().replaceAll('-','');
 // D1 batch is atomic. Subsequent statements require a successful prior insert;
 // a concurrent limit check cannot attach an owner to an existing league.
 const league=db.prepare("INSERT INTO leagues(id,name,description,join_code,created_by,status) SELECT ?,?,?,?,?,'active' WHERE (SELECT count(*) FROM leagues WHERE created_by=? AND status='active')<10").bind(id,name,description,code,userId,userId);
 const memberId=crypto.randomUUID(),gate="EXISTS(SELECT 1 FROM leagues l JOIN league_members m ON m.league_id=l.id WHERE l.id=? AND l.join_code=? AND l.created_by=? AND m.id=? AND m.user_id=? AND m.role='owner' AND m.status='active')";
 const owner=db.prepare("INSERT INTO league_members(id,league_id,user_id,role,status,member_type,approved_at) SELECT ?,?,?,'owner','active','spectator',CURRENT_TIMESTAMP WHERE EXISTS(SELECT 1 FROM leagues WHERE id=? AND created_by=? AND join_code=?)").bind(memberId,id,userId,id,userId,code);
 const args=[id,code,userId,memberId,userId];
 const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'league_created','League created',?,? WHERE "+gate).bind(userId,JSON.stringify({memberId}),id,...args);
 const check=db.prepare("SELECT CASE WHEN "+gate+" AND EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.memberId')=?) THEN 1 ELSE 0 END AS verified").bind(...args,id,userId,memberId);
 try{const result=await db.batch([league,owner,audit,check]);if(Number(result.at(-1)?.results?.[0]?.verified)!==1)return {status:409,body:{error:'League creation limit reached or request changed.'}};}catch(e){
  const retry=await existing();if(retry&&retry.leagueName===name&&retry.description===description)return success(retry,200);
  if(await db.prepare('SELECT id FROM leagues WHERE id=?').bind(id).first())return {status:409,body:{error:'Creation request already used. Start a new request.'}};
  throw e;
 }
 return success({leagueId:id,leagueName:name,joinCode:code},201);
}
export async function handleOnboarding(req,env,ctx,getSession){
 if(!registrationEnabled(env)||env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Onboarding unavailable'});
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'Method not allowed'});
 try{
 const session=await getSession(req,env,ctx),user=session?.user;
 if(!session?.session?.id||!await authorizedPilotAccount(env,user))return reply(401,{error:'Sign in first'});
 const db=env.AUTH_DB;
 if(req.method==='GET'){
  const memberships=await db.prepare("SELECT l.name AS leagueName,m.league_id AS leagueId,m.status,m.member_type AS memberType,f.name AS franchiseName FROM league_members m JOIN leagues l ON l.id=m.league_id LEFT JOIN franchises f ON f.id=COALESCE(m.franchise_id,m.requested_franchise_id) AND f.league_id=m.league_id WHERE m.user_id=? AND l.status='active' ORDER BY l.name LIMIT 150").bind(user.id).all();
  return reply(200,{memberships:memberships.results||[]});
 }
 if(req.headers.get('origin')!==new URL(req.url).origin)return reply(403,{error:'Invalid origin'});
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
 const raw=await req.text();if(raw.length>1024)return reply(413,{error:'Request too large'});
 let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
 if(p?.action==='create'){
  // Creation is limited separately from invitation guessing.
  const now=Date.now(),key='lamina-create:'+user.id;
  const rate=await db.prepare('INSERT INTO "rateLimit"(id,key,count,lastRequest) VALUES (?,?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN lastRequest<? THEN 1 ELSE count+1 END,lastRequest=CASE WHEN lastRequest<? THEN excluded.lastRequest ELSE lastRequest END RETURNING count').bind(crypto.randomUUID(),key,now,now-600000,now-600000).first();
  if(!rate||rate.count>8)return reply(429,{error:'Too many creation attempts; try again later'});
  const r=await createLeague(db,user.id,p);return reply(r.status,r.body);
 }
 const code=typeof p?.code==='string'?p.code.trim():'';
 if(code.length<3||code.length>80)return reply(400,{error:'Enter your league join code'});
 // Bound guessing per signed-in user, using a separate namespace in existing rate-limit storage.
 const key='lamina-join:'+user.id,now=Date.now();
 const rate=await db.prepare('INSERT INTO "rateLimit"(id,key,count,lastRequest) VALUES (?,?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN lastRequest<? THEN 1 ELSE count+1 END,lastRequest=CASE WHEN lastRequest<? THEN excluded.lastRequest ELSE lastRequest END RETURNING count').bind(crypto.randomUUID(),key,now,now-600000,now-600000).first();
 if(!rate||rate.count>15)return reply(429,{error:'Too many attempts; try again later'});
 if(p.action==='preview'){
  const league=await findJoinLeague(db,code);if(!league)return reply(404,{error:'Invalid or unavailable join code'});
  const f=await db.prepare("SELECT f.id,f.name FROM franchises f WHERE f.league_id=? AND "+available+" ORDER BY f.name LIMIT 150").bind(league.id).all();
  return reply(200,{leagueName:league.name,franchises:f.results||[]});
 }
 if(p.action==='join'){const r=await submitJoin(db,user.id,code,p.franchiseId??null);return reply(r.status,r.body);}
 return reply(400,{error:'Unknown action'});
 }catch(e){console.warn('[Lamina onboarding]',e?.message||'unknown');return reply(503,{error:'League joining unavailable'});}
}
