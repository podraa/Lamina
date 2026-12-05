// Read-only, site-admin-only inspection. No email, account ID, token or hash returned.
import {siteAdminFor} from './lamina-admin.mjs';
import {allowedLoginEmail,authorizedPilotAccount} from './lamina-account-access.mjs';
import {existingRecoveryEligibilitySQL} from './lamina-existing-recovery.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
export async function inspectRecovery(env,email){
 const db=env.AUTH_DB;
 const all=async(q,...args)=>(await db.prepare(q).bind(...args).all()).results||[];
 const legacy=await all('SELECT id,email FROM legacy_auth_users WHERE lower(trim(email))=? LIMIT 3',email);
 const users=await all('SELECT id,email,emailVerified FROM "user" WHERE lower(trim(email))=? LIMIT 3',email);
 const result={multiAccountEnabled:env.LAMINA_MULTI_ACCOUNT_ENABLED==='true',selfServiceEnabled:env.LAMINA_EXISTING_MEMBER_RECOVERY_ENABLED!=='false',emailEnabled:env.AUTH_EMAIL_ENABLED==='true',provider:env.AUTH_EMAIL_PROVIDER||'resend',legacyMatches:legacy.length,authEmailMatches:users.length,allowed:await allowedLoginEmail(env,email)};
 if(legacy.length!==1)return {...result,reason:legacy.length?'DUPLICATE_IMPORTED_EMAIL':'NO_IMPORTED_IDENTITY'};
 const l=legacy[0];
 const [profiles,members,grants,identity,creds,eligible]=await Promise.all([
 all('SELECT status,lower(trim(email))=? AS emailMatches FROM profiles WHERE id=? LIMIT 2',email,l.id),
 all("SELECT m.status,q.status AS leagueStatus FROM league_members m JOIN leagues q ON q.id=m.league_id WHERE m.user_id=? LIMIT 201",l.id),
 all('SELECT status FROM lamina_account_access WHERE user_id=? LIMIT 2',l.id),
 all('SELECT email,emailVerified FROM "user" WHERE id=? LIMIT 2',l.id),
 all("SELECT \"accountId\"=? AS identityMatches,password IS NOT NULL AS passwordSet FROM \"account\" WHERE \"userId\"=? AND \"providerId\"='credential' LIMIT 3",l.id,l.id),
 all(existingRecoveryEligibilitySQL+' LIMIT 2',email)
 ]);
 const details={...result,legacyEmailCanonical:l.email===email,profileStatus:profiles[0]?.status??null,profileEmailMatches:!!profiles[0]?.emailMatches,activeLeagueMemberships:members.filter(m=>m.status==='active'&&m.leagueStatus==='active').length,grantStatus:grants[0]?.status??'missing',authIdentityPresent:identity.length===1,authEmailCanonical:identity.length===1&&identity[0].email===email,credentialCount:creds.length,credentialIdentityMatches:creds.length===1&&!!creds[0].identityMatches,passwordSet:creds.some(c=>!!c.passwordSet),eligibleForProvision:eligible.length===1};
 let reason='REVIEW_IDENTITY';
 if(!result.multiAccountEnabled)reason='MULTI_ACCOUNT_DISABLED';
 else if(details.grantStatus==='revoked')reason='ACCESS_REVOKED';
 else if(users.some(u=>u.id!==l.id)||identity.some(u=>String(u.email).trim().toLowerCase()!==email))reason='AUTH_IDENTITY_CONFLICT';
 else if(result.allowed&&!details.authEmailCanonical)reason='AUTH_EMAIL_NOT_CANONICAL';
 else if(result.allowed)reason='ACCOUNT_ELIGIBLE_CHECK_RESET_LOGS';
 else if(!result.selfServiceEnabled)reason='SELF_SERVICE_DISABLED';
 else if(details.eligibleForProvision)reason='ELIGIBLE_FOR_SELF_SERVICE';
 else if(!details.legacyEmailCanonical&&l.email.toLowerCase()!==email)reason='IMPORTED_EMAIL_WHITESPACE';
 else if(details.grantStatus==='missing'&&(!['approved','pending'].includes(details.profileStatus)||!details.profileEmailMatches))reason='PROFILE_STATUS_BLOCKED_OR_EMAIL_MISMATCH';
 else if(details.grantStatus==='missing'&&!details.activeLeagueMemberships)reason='NO_ACTIVE_LEAGUE_MEMBERSHIP';
 else if(creds.length>1||creds.some(c=>!c.identityMatches))reason='CREDENTIAL_CONFLICT';
 else if(details.passwordSet&&details.grantStatus==='missing')reason='EXISTING_PASSWORD_WITHOUT_GRANT';
 return {...details,reason};
}
export async function handleRecoveryInspection(req,env,ctx,getSession){
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(req.headers.get('origin')!==new URL(req.url).origin)return reply(403,{error:'Invalid origin'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 try{
  const session=await getSession(req,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return reply(403,{error:'Site admin required'});
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:'Request too large'});
  let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
  const email=typeof p.email==='string'?p.email.trim().toLowerCase():'';
  if(email.length>254||!/^([^\s@]+)@([^\s@]+\.[^\s@]+)$/.test(email))return reply(400,{error:'Enter the original account email'});
  return reply(200,await inspectRecovery(env,email));
 }catch{return reply(503,{error:'Recovery inspection unavailable'});}
}
