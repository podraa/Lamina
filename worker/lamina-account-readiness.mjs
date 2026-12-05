// Classify imported active members using the same eligibility rule as recovery.
// Aggregate only; never expose emails, password hashes, or account identifiers.
import {existingRecoveryEligibilitySQL} from './lamina-existing-recovery.mjs';
export function classifyAccount(row){
 if(row.grantStatus&&row.grantStatus!=='active')return 'revoked';
 if(row.usable&&row.passwordSet)return 'ready';
 if(row.usable)return 'awaiting_password';
 if(row.eligible&&typeof row.email==='string'&&row.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email))return 'self_service';
 return 'manual_review';
}
export function exceptionReasons(row){
 const reasons=[];
 if(typeof row.email!=='string'||row.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email))reasons.push('Imported email is missing, malformed or contains whitespace');
 if(row.duplicateEmail)reasons.push('Duplicate imported email');
 if(row.grantStatus!=='active'){
  if(!['approved','pending'].includes(row.profileStatus))reasons.push('Profile missing or status not eligible: '+(row.profileStatus||'missing'));
  if(!row.profileEmailMatches)reasons.push('Profile email does not match imported identity');
 }
 if(row.authConflict)reasons.push('Authentication identity conflicts with imported identity');
 if(row.credentialConflict)reasons.push('Duplicate or mismatched credential');
 if(row.passwordSet&&!row.grantStatus)reasons.push('Existing password without active grant');
 return reasons.length?reasons:['Recovery eligibility requires further review'];
}
export async function accountReadiness(db,{includeExceptions=false}={}){
 const eligible=existingRecoveryEligibilitySQL.replace('WHERE lower(l.email)=?','WHERE 1=1');
 const sql='WITH eligible AS ('+eligible+') '+`SELECT l.email,g.status AS grantStatus,p.username,p.status AS profileStatus,
 COALESCE(lower(p.email)=lower(l.email),0) AS profileEmailMatches,
 (SELECT COUNT(*) FROM legacy_auth_users x WHERE lower(x.email)=lower(l.email))>1 AS duplicateEmail,
 EXISTS(SELECT 1 FROM "user" u WHERE (u.id=l.id OR lower(u.email)=lower(l.email)) AND NOT(u.id=l.id AND lower(u.email)=lower(l.email))) AS authConflict,
 ((SELECT COUNT(*) FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential')>1 OR EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential' AND a."accountId"<>l.id)) AS credentialConflict,
 EXISTS(SELECT 1 FROM "user" u JOIN "account" a ON a."userId"=u.id AND a."providerId"='credential' AND a."accountId"=u.id WHERE g.status='active' AND u.id=l.id AND lower(u.email)=lower(l.email)) AS usable,
 EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential' AND a."accountId"=l.id AND a.password IS NOT NULL AND a.password<>'') AS passwordSet,
 EXISTS(SELECT 1 FROM eligible e WHERE e.id=l.id) AS eligible
 FROM legacy_auth_users l LEFT JOIN lamina_account_access g ON g.user_id=l.id LEFT JOIN profiles p ON p.id=l.id
 WHERE EXISTS(SELECT 1 FROM league_members m JOIN leagues q ON q.id=m.league_id AND q.status='active' WHERE m.user_id=l.id AND m.status='active') LIMIT 1001`;
 const rows=(await db.prepare(sql).all()).results||[];
 if(rows.length>1000)throw Error('Account audit limit');
 const out={ready:0,awaiting_password:0,self_service:0,revoked:0,manual_review:0};
 const exceptions=[];
 for(const r of rows){const state=classifyAccount(r);out[state]++;if(includeExceptions&&state==='manual_review')exceptions.push({username:typeof r.username==='string'&&r.username.trim()?r.username.trim().slice(0,120):'Unnamed imported account',reasons:exceptionReasons(r)});}
 if(includeExceptions)out.exceptions=exceptions.sort((a,b)=>a.username.localeCompare(b.username));
 return out;
}
