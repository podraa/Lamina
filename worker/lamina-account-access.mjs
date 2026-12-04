/** Default-off multi-account pilot. Explicit grants, exact imported identity,
 * pre-provisioned credentials. No public signup or automatic grants. */
const norm=x=>typeof x==='string'?x.trim().toLowerCase():'';
const valid=x=>x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const query="SELECT u.id FROM lamina_account_access g JOIN legacy_auth_users l ON l.id=g.user_id JOIN \"user\" u ON u.id=l.id AND lower(u.email)=lower(l.email) WHERE g.status='active' AND lower(u.email)=? AND EXISTS(SELECT 1 FROM \"account\" a WHERE a.\"userId\"=u.id AND a.\"providerId\"='credential' AND a.\"accountId\"=u.id)";
async function lookup(env,email,id=null){
 try{
  const rows=await env.AUTH_DB.prepare(query+(id===null?'':' AND u.id=?')+' LIMIT 2').bind(...(id===null?[email]:[email,id])).all();
  return (rows.results||[]).length===1;
 }catch{return false;}
}
export async function allowedLoginEmail(env,email){
 const value=norm(email);if(!valid(value))return false;
 if(env.LAMINA_MULTI_ACCOUNT_ENABLED!=='true')return value===norm(env.AUTH_PILOT_EMAIL);
 return lookup(env,value);
}
export async function authorizedPilotAccount(env,user){
 const email=norm(user?.email);if(!user?.id||!email)return false;
 if(env.LAMINA_MULTI_ACCOUNT_ENABLED!=='true')return email===norm(env.AUTH_PILOT_EMAIL);
 if(!valid(email))return false;
 return lookup(env,email,user.id);
}
