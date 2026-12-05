/* Self-service recovery for already-approved imported members.
 * No new league membership, role, franchise or password is assigned.
 * Explicit revocations, duplicate identities and mismatched credentials fail closed.
 */
import {allowedLoginEmail} from './lamina-account-access.mjs';
export const existingRecoveryEligibilitySQL=String.raw`SELECT l.id,lower(trim(l.email)) AS email,COALESCE(NULLIF(trim(p.username),''),'Lamina member') AS name
 FROM legacy_auth_users l LEFT JOIN profiles p ON p.id=l.id
 WHERE lower(l.email)=?
 AND (SELECT COUNT(*) FROM legacy_auth_users x WHERE lower(x.email)=lower(l.email))=1
 AND NOT EXISTS(SELECT 1 FROM lamina_account_access g WHERE g.user_id=l.id AND g.status<>'active')
 AND (EXISTS(SELECT 1 FROM lamina_account_access g WHERE g.user_id=l.id AND g.status='active')
 OR (p.status IN ('approved','pending') AND lower(p.email)=lower(l.email)
 AND EXISTS(SELECT 1 FROM league_members m JOIN leagues q ON q.id=m.league_id AND q.status='active' WHERE m.user_id=l.id AND m.status='active')))
 AND NOT EXISTS(SELECT 1 FROM "user" u WHERE (u.id=l.id OR lower(u.email)=lower(l.email)) AND NOT(u.id=l.id AND lower(u.email)=lower(l.email)))
 AND NOT EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential' AND a."accountId"<>l.id)
 AND (SELECT COUNT(*) FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential')<=1
 AND (EXISTS(SELECT 1 FROM lamina_account_access g WHERE g.user_id=l.id AND g.status='active') OR NOT EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential' AND a.password IS NOT NULL))`;
export async function prepareExistingRecovery(env,email){
 if(env.LAMINA_MULTI_ACCOUNT_ENABLED!=='true'||env.LAMINA_EXISTING_MEMBER_RECOVERY_ENABLED==='false')return false;
 if(typeof email!=='string'||email.length>254||!/^([^\s@]+)@([^\s@]+\.[^\s@]+)$/.test(email))return false;
 const db=env.AUTH_DB;
 try{
  const matches=(await db.prepare(existingRecoveryEligibilitySQL+' LIMIT 2').bind(email).all()).results||[];
  if(matches.length!==1)return false;
  const date=new Date().toISOString();
  const createUser=db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) SELECT e.id,e.name,e.email,0,?,? FROM ('+existingRecoveryEligibilitySQL+') e WHERE 1 ON CONFLICT DO NOTHING').bind(date,date,email);
  const createCredential=db.prepare('INSERT INTO "account"(id,"accountId","providerId","userId",password,"createdAt","updatedAt") SELECT e.id||\':credential\',e.id,\'credential\',e.id,NULL,?,? FROM ('+existingRecoveryEligibilitySQL+') e JOIN "user" u ON u.id=e.id AND lower(u.email)=e.email WHERE NOT EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=e.id AND a."providerId"=\'credential\') ON CONFLICT DO NOTHING').bind(date,date,email);
  const grant=db.prepare('INSERT INTO lamina_account_access(user_id,status) SELECT e.id,\'active\' FROM ('+existingRecoveryEligibilitySQL+') e JOIN "user" u ON u.id=e.id AND lower(u.email)=e.email WHERE EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=e.id AND a."providerId"=\'credential\' AND a."accountId"=e.id) ON CONFLICT(user_id) DO NOTHING').bind(email);
  await db.batch([createUser,createCredential,grant]);
  return await allowedLoginEmail(env,email);
 }catch{console.warn('[Lamina auth] EXISTING_RECOVERY_PROVISION_FAILED');return false;}
}

// Bound the additional pre-auth database work separately from Better Auth's
// own reset-token and email rate limit. Cloudflare supplies the trusted IP.
export async function recoveryProvisionAllowed(env,request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return false;
 const ip=request.headers.get('cf-connecting-ip');
 if(!ip||ip.length>64)return false;
 try{
  const now=Date.now(),key='lamina-existing-recovery:'+ip;
  const r=await env.AUTH_DB.prepare('INSERT INTO "rateLimit"(id,key,count,lastRequest) VALUES (?,?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN lastRequest<? THEN 1 ELSE count+1 END,lastRequest=CASE WHEN lastRequest<? THEN excluded.lastRequest ELSE lastRequest END RETURNING count').bind(crypto.randomUUID(),key,now,now-900000,now-900000).first();
  return !!r&&Number(r.count)<=6;
 }catch{return false;}
}
