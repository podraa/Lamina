import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina: commissioner franchise claim decisions.
 * Disabled by default. Every D1 mutation is auth-gated, league-scoped, and
 * batched transactionally. NOT enabled until Supabase write freeze/cutover.
 */
import {loadLeagueAdminOverview} from './lamina-admin.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-robots-tag':'noindex, nofollow'
}});
const lower=x=>String(x||'').trim().toLowerCase();
const step=(db,sql,...args)=>db.prepare(sql).bind(...args);
const updateChange=result=>Number(result?.meta?.changes??result?.changes??0);
function batchSupported(db){return db&&typeof db.prepare==='function'&&typeof db.batch==='function';}
async function claimRecord(db,leagueId,requestId){
 return db.prepare(`SELECT r.id AS requestId,r.user_id AS userId,
 r.franchise_id AS franchiseId,r.status AS status,m.status AS memberStatus
 FROM franchise_requests r
 JOIN league_members m ON m.league_id=r.league_id AND m.user_id=r.user_id
 WHERE r.league_id=? AND r.id=? LIMIT 1`).bind(leagueId,requestId).first();
}
function approveBatch(db,{leagueId,requestId,adminId,newAssignmentId,newHistoryId,newSeasonMember='participating'}){
 // D1 batch is transactional: all statements commit together or roll back.
 // First update guards both target franchise and requester from duplicate
 // active assignments. Later statements depend on that successful update.
 const approvedWhere=`r.league_id=? AND r.id=? AND r.status='approving' AND r.resolved_by=?`;
 const approved=`SELECT 1 FROM franchise_requests r WHERE ${approvedWhere}`;
 const validated=`r.league_id=? AND r.id=? AND r.status='pending'
 AND EXISTS (SELECT 1 FROM league_members m
   WHERE m.league_id=r.league_id AND m.user_id=r.user_id
   AND m.status IN ('active','pending'))
 AND EXISTS (SELECT 1 FROM franchises f
   WHERE f.league_id=r.league_id AND f.id=r.franchise_id AND f.status='active' AND f.claim_state='available')
 AND NOT EXISTS(SELECT 1 FROM franchise_assignments a
   WHERE a.league_id=r.league_id AND a.status='active'
     AND (a.user_id=r.user_id OR a.franchise_id=r.franchise_id))`;
 return [
   step(db,`UPDATE franchise_requests AS r SET status='approving',
     resolved_by=?,resolved_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
     WHERE ${validated}`,adminId,leagueId,requestId),
   step(db,`UPDATE league_members SET status='active',
     franchise_id=(SELECT r.franchise_id FROM franchise_requests r
       WHERE r.league_id=league_members.league_id AND r.user_id=league_members.user_id
       AND r.id=? AND r.status='approving' AND r.resolved_by=?),
     approved_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
     WHERE league_id=? AND user_id=(SELECT user_id FROM franchise_requests
       WHERE league_id=? AND id=?)
     AND EXISTS (${approved})`,
       requestId,adminId,leagueId,leagueId,requestId,leagueId,requestId,adminId),
   step(db,`INSERT INTO franchise_assignments(id,league_id,franchise_id,user_id,status)
     SELECT ?,r.league_id,r.franchise_id,r.user_id,'active'
     FROM franchise_requests r
     WHERE ${approvedWhere}
       AND EXISTS(SELECT 1 FROM league_members m
         WHERE m.league_id=r.league_id AND m.user_id=r.user_id AND m.status='active')
       AND NOT EXISTS(SELECT 1 FROM franchise_assignments a
         WHERE a.league_id=r.league_id AND a.status='active'
           AND (a.user_id=r.user_id OR a.franchise_id=r.franchise_id))`,
       newAssignmentId,leagueId,requestId,adminId),
   step(db,`UPDATE franchises SET claim_state='claimed',updated_at=CURRENT_TIMESTAMP
     WHERE league_id=? AND id=(SELECT franchise_id FROM franchise_requests
       WHERE league_id=? AND id=? AND status='approving' AND resolved_by=?)
       AND EXISTS(SELECT 1 FROM franchise_assignments a
         WHERE a.league_id=? AND a.franchise_id=franchises.id
           AND a.status='active')`,
       leagueId,leagueId,requestId,adminId,leagueId),
   step(db,`INSERT INTO league_season_memberships
       (league_id,season_id,user_id,status)
     SELECT r.league_id,s.id,r.user_id,?
     FROM franchise_requests r
     JOIN league_seasons s ON s.league_id=r.league_id AND s.status='active'
     WHERE ${approvedWhere}
       AND EXISTS(SELECT 1 FROM franchise_assignments a
         WHERE a.league_id=r.league_id AND a.franchise_id=r.franchise_id
           AND a.user_id=r.user_id AND a.status='active')
     ON CONFLICT(league_id,season_id,user_id) DO NOTHING`,
       newSeasonMember,leagueId,requestId,adminId),
   step(db,`INSERT INTO franchise_claim_history
     (id,league_id,user_id,franchise_id,from_status,to_status,
       changed_by,request_id,event_type,metadata)
     SELECT ?,r.league_id,r.user_id,r.franchise_id,'pending','approved',
       ?,r.id,'approval','{}'
     FROM franchise_requests r
     WHERE ${approvedWhere}
       AND EXISTS(SELECT 1 FROM franchise_assignments a
         WHERE a.league_id=r.league_id AND a.franchise_id=r.franchise_id
         AND a.user_id=r.user_id AND a.status='active')`,
       newHistoryId,adminId,leagueId,requestId,adminId),
   step(db,`UPDATE franchise_requests SET status='approved',updated_at=CURRENT_TIMESTAMP
     WHERE league_id=? AND id=? AND status='approving' AND resolved_by=?
       AND EXISTS(SELECT 1 FROM franchise_assignments a
         WHERE a.league_id=franchise_requests.league_id AND a.franchise_id=franchise_requests.franchise_id
           AND a.user_id=franchise_requests.user_id AND a.status='active')`,
       leagueId,requestId,adminId)
 ];
}
function rejectBatch(db,{leagueId,requestId,adminId,reason,newHistoryId}){
 const approvedWhere=`r.league_id=? AND r.id=? AND r.status='rejecting' AND r.resolved_by=?`;
 const approved=`SELECT 1 FROM franchise_requests r WHERE ${approvedWhere}`;
 return [
   step(db,`UPDATE franchise_requests SET status='rejecting',
     rejection_reason=?,resolved_by=?,resolved_at=CURRENT_TIMESTAMP,
     updated_at=CURRENT_TIMESTAMP
     WHERE league_id=? AND id=? AND status='pending'`,
       reason,adminId,leagueId,requestId),
   step(db,`UPDATE league_members SET status='rejected',requested_franchise_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND status='pending' AND user_id=(SELECT r.user_id FROM franchise_requests r WHERE ${approvedWhere})`,leagueId,leagueId,requestId,adminId),
   step(db,`INSERT INTO franchise_claim_history
     (id,league_id,user_id,franchise_id,from_status,to_status,
       changed_by,request_id,event_type,reason,metadata)
     SELECT ?,r.league_id,r.user_id,r.franchise_id,'pending','rejected',
       ?,r.id,'rejection',?,'{}'
     FROM franchise_requests r WHERE ${approvedWhere}`,
       newHistoryId,adminId,reason,leagueId,requestId,adminId),
   step(db,`UPDATE franchise_requests SET status='rejected',updated_at=CURRENT_TIMESTAMP
     WHERE league_id=? AND id=? AND status='rejecting' AND resolved_by=?`,
       leagueId,requestId,adminId)
 ];
}
export async function decideClaim(db,adminId,leagueId,{requestId,decision,reason='' },{onboarding=false}={}){
 if(!batchSupported(db))throw Error('Transactional batch unavailable');
 if(!UUID.test(requestId)||!['approve','reject'].includes(decision))return {status:400,body:{error:'Invalid claim request'}};
 if(typeof reason!=='string'||reason.length>250)return {status:400,body:{error:'Invalid rejection reason'}};
 const claim=await claimRecord(db,leagueId,requestId);
 if(!claim)return {status:404,body:{error:'Pending claim not found'}};
 if(claim.status!=='pending')return {status:409,body:{error:'Claim has already been resolved'}};
 const data={leagueId,requestId,adminId,reason:reason.trim(),newAssignmentId:crypto.randomUUID(),newHistoryId:crypto.randomUUID(),newSeasonMember:onboarding?'sitting_out':'participating'};
 const commands=decision==='approve'?approveBatch(db,data):rejectBatch(db,data);
 const executed=await db.batch(commands);
 // If another commissioner raced the claim, all later statements depend
 // on a successfully resolved request and remain no-ops.
 if(updateChange(executed[0])!==1)return {status:409,body:{error:'Claim conflict or franchise no longer available'}};
 // Required changes MUST happen atomically; unexpected partial writes are
 // errors to be reconciled, not represented as success.
 const expected=decision==='approve'?[1,2,3,5,6]:[2,3];
 if(expected.some(i=>updateChange(executed[i])!==1))
   return {status:503,body:{error:'Claim transaction requires reconciliation'}};
 return {status:200,body:{requestId,status:decision==='approve'?'approved':'rejected',
   leagueId,source:'cloudflare-d1',committed:true}};
}
export async function handlePilotClaimDecision(request,env,ctx,getSession){
 if(request.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 // Separate, explicit opt-in for a confirmed post-cutover staging DB only.
 const onboarding=env.LAMINA_REGISTRATION_ENABLED==='true'&&env.LAMINA_MULTI_ACCOUNT_ENABLED==='true';
 if(env.LAMINA_WRITE_PILOT_ENABLED!=='true'&&!onboarding)
   return reply(423,{error:'D1 claim writes remain disabled until the Supabase write cutover'});
 if(!batchSupported(env.AUTH_DB)||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')
   return reply(503,{error:'Claim administration unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/admin\/claim-decision\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session verification unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in to the pilot first'});
 if (!(await authorizedPilotAccount(env,user)))return reply(403,{error:'Outside pilot'});
 let payload;
 try{
  const raw=await request.text();
  if(raw.length>1500)return reply(413,{error:'Request too large'});
  payload=JSON.parse(raw);
 }catch{return reply(400,{error:'Invalid JSON'});}
 if(!payload||typeof payload!=='object'||Array.isArray(payload))
   return reply(400,{error:'Invalid payload'});
 try{
  const permission=await loadLeagueAdminOverview(env.AUTH_DB,user.id,user.email,match[1]);
  if(permission.status!==200)return reply(permission.status,permission.body);
  if(onboarding&&request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
  const result=payload.kind==='membership'&&onboarding?await decideMembership(env.AUTH_DB,user.id,match[1],payload):await decideClaim(env.AUTH_DB,user.id,match[1],payload,{onboarding});
  return reply(result.status,result.body);
 }catch(e){
  console.warn('[Lamina claims] Claim transaction failed:',e?.message||'unknown');
  return reply(503,{error:'Claim decision unavailable'});
 }
}

export async function decideMembership(db,adminId,leagueId,{requestId,decision}){
 if(!UUID.test(requestId)||!['approve','reject'].includes(decision))return {status:400,body:{error:'Invalid membership decision'}};
 const status=decision==='approve'?'active':'rejected';
 const update=db.prepare("UPDATE league_members SET status=?,approved_at=CASE WHEN ?='active' THEN CURRENT_TIMESTAMP ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND league_id=? AND role='player' AND status='pending' AND requested_franchise_id IS NULL AND franchise_id IS NULL AND EXISTS(SELECT 1 FROM league_members a WHERE a.league_id=? AND a.user_id=? AND a.status='active' AND a.role IN ('owner','admin','commissioner','manager'))").bind(status,status,requestId,leagueId,leagueId,adminId);
 const log=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'membership_decision','League membership reviewed',?,? WHERE changes()=1").bind(adminId,JSON.stringify({requestId,decision}),leagueId);
 const r=await db.batch([update,log]);
 return r.every(x=>updateChange(x)===1)?{status:200,body:{committed:true,leagueId,status:decision==='approve'?'approved':'rejected'}}:{status:409,body:{error:'Pending membership unavailable'}};
}
