// Native registrations only: retain the identity directory used by all existing league APIs.
import {allowedLoginEmail} from './lamina-account-access.mjs';
export const registrationEnabled=env=>env.LAMINA_REGISTRATION_ENABLED==='true'&&env.LAMINA_MULTI_ACCOUNT_ENABLED==='true';
export const validEmail=e=>typeof e==='string'&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const validUsername=n=>typeof n==='string'&&/^[A-Za-z0-9_-]{2,24}$/.test(n);
export async function registrationConflict(db,email,name){
 const existing=await db.prepare('SELECT id FROM legacy_auth_users WHERE lower(email)=? LIMIT 1').bind(email).first();
 if(existing)return true;
 const username=await db.prepare('SELECT id FROM profiles WHERE lower(username)=lower(?) LIMIT 1').bind(name).first();
 return !!username;
}
export async function pendingNativeUser(db,email){
 const user=await db.prepare('SELECT u.id,u.email,u.name,u.emailVerified FROM "user" u WHERE lower(u.email)=? AND NOT EXISTS(SELECT 1 FROM legacy_auth_users l WHERE l.id=u.id OR lower(l.email)=?) AND EXISTS(SELECT 1 FROM "account" a WHERE a."userId"=u.id AND a."providerId"=\'credential\' AND a."accountId"=u.id AND a.password IS NOT NULL) LIMIT 2').bind(email,email).all();
 const rows=user.results||[];
 return rows.length===1&&/^[0-9a-f-]{36}$/i.test(rows[0].id)&&validUsername(rows[0].name)?rows[0]:null;
}
export async function activateVerifiedRegistration(env,email){
 if(!registrationEnabled(env))return false;
 if(await allowedLoginEmail(env,email))return true;
 const db=env.AUTH_DB,u=await pendingNativeUser(db,email);
 if(!u||Number(u.emailVerified)!==1)return false;
 // A conflicting imported email or reserved username cannot be taken over.
 // All identity rows must be committed together; no league memberships are created.
 if(await registrationConflict(db,email,u.name))return false;
 const insert=db.prepare('INSERT INTO legacy_auth_users(id,email,created_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE NOT EXISTS(SELECT 1 FROM legacy_auth_users WHERE lower(email)=? OR id=?)').bind(u.id,email,email,u.id);
 const profile=db.prepare('INSERT INTO profiles(id,email,username,status) SELECT ?,?,?,\'approved\' WHERE changes()=1').bind(u.id,email,u.name);
 const grant=db.prepare('INSERT INTO lamina_account_access(user_id,status) SELECT ?,\'active\' WHERE changes()=1').bind(u.id);
 try{await db.batch([insert,profile,grant]);}catch{console.error('[Lamina auth] REGISTRATION_ACTIVATION_FAILED');}
 return allowedLoginEmail(env,email);
}
