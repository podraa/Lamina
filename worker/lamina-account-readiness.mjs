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
export async function accountReadiness(db){
 const eligible=existingRecoveryEligibilitySQL.replace('WHERE lower(l.email)=?','WHERE 1=1');
 const sql='WITH eligible AS ('+eligible+') '+`SELECT l.email,g.status AS grantStatus,
 EXISTS(SELECT 1 FROM "user" u JOIN "account" a ON a."userId"=u.id AND a."providerId"='credential' AND a."accountId"=u.id WHERE g.status='active' AND u.id=l.id AND lower(u.email)=lower(l.email)) AS usable,
 EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=l.id AND a."providerId"='credential' AND a."accountId"=l.id AND a.password IS NOT NULL AND a.password<>'') AS passwordSet,
 EXISTS(SELECT 1 FROM eligible e WHERE e.id=l.id) AS eligible
 FROM legacy_auth_users l LEFT JOIN lamina_account_access g ON g.user_id=l.id
 WHERE EXISTS(SELECT 1 FROM league_members m JOIN leagues q ON q.id=m.league_id AND q.status='active' WHERE m.user_id=l.id AND m.status='active') LIMIT 1001`;
 const rows=(await db.prepare(sql).all()).results||[];
 if(rows.length>1000)throw Error('Account audit limit');
 const out={ready:0,awaiting_password:0,self_service:0,revoked:0,manual_review:0};
 for(const r of rows)out[classifyAccount(r)]++;
 return out;
}
