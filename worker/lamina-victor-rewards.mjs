// Durable Victor cosmetic ownership is derived solely from server-issued
// claim rows. The admin grant is a distinct account-level cosmetic entitlement;
// it is never a completed route, achievement, championship, or replay clear.
export const VICTOR_PATHS=Object.freeze(['truth','ideals','corruption']);
export const VICTOR_KEYS=Object.freeze([...VICTOR_PATHS,'mastery']);
export const VICTOR_ADMIN_GRANT='victor-admin-cosmetics';
const clearId=key=>'victor-clear-'+key;
const claimIds=[VICTOR_ADMIN_GRANT,...VICTOR_PATHS.map(clearId)];
const relics={truth:'The First Reflection',ideals:'The Living Promise',corruption:'The Fractured Seal',mastery:'The Victor’s Sorrow'};
const missingClaims=e=>/no such table: lamina_discovery_claims/i.test(String(e?.message));
const result=(status,body)=>({status,body});
export const isVictorTheme=id=>typeof id==='string'&&id.startsWith('victor-');
export const victorThemeId=key=>'victor-theme-'+key;
export const victorBannerKey=id=>VICTOR_KEYS.find(k=>id==='victor-banner-'+k)||null;
export function victorOwnershipFromClaims(ids){
 const claims=new Set(ids),adminGrant=claims.has(VICTOR_ADMIN_GRANT),earned=VICTOR_PATHS.filter(k=>claims.has(clearId(k)));
 if(earned.length===VICTOR_PATHS.length)earned.push('mastery');
 return {adminGrant,earned,owned:adminGrant?[...VICTOR_KEYS]:[...earned]};
}
export async function victorOwnership(db,userId){
 try{const rows=(await db.prepare('SELECT discovery_id AS id FROM lamina_discovery_claims WHERE user_id=? AND discovery_id IN (?,?,?,?)').bind(userId,...claimIds).all()).results||[];return victorOwnershipFromClaims(rows.map(r=>r.id));}
 catch(e){if(missingClaims(e))return victorOwnershipFromClaims([]);throw e;}
}
export function cleanVictorAppearance(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==3||Object.keys(v).some(k=>!['crest','banner','title'].includes(k)))return null;
 if(['crest','banner','title'].some(k=>v[k]!==null&&!VICTOR_KEYS.includes(v[k])))return null;
 return {crest:v.crest,banner:v.banner,title:v.title};
}
export function victorAppearance(p,ownership){
 const owned=ownership.owned||[],pick=key=>owned.includes(p?.victorAppearance?.[key])?p.victorAppearance[key]:null;
 return {owned:[...owned],earned:[...ownership.earned],adminGrant:ownership.adminGrant===true,allowedThemes:VICTOR_PATHS.filter(k=>owned.includes(k)).map(victorThemeId),equipped:{crest:pick('crest'),banner:pick('banner'),title:pick('title')}};
}
export function victorPublicAppearance(p,ownership){
 const {equipped}=victorAppearance(p,ownership);return Object.values(equipped).some(Boolean)?equipped:null;
}
export function victorMuseum(ownership){return ownership.owned.map(k=>({id:'victor-relic-'+k,name:relics[k],kind:'cosmetic relic',mark:'victor-'+k}));}
export async function grantVictorCosmetics(db,userId,confirmation,now=Date.now()){
 if(confirmation!==true)return result(400,{error:'Confirm your own permanent cosmetic unlock'});
 // Same active site-admin role check as the private playtest. Bind the
 // authenticated user only; neither target account nor route is client input.
 const guard="EXISTS(SELECT 1 FROM site_admins WHERE user_id=? AND lower(trim(status))='active' AND lower(trim(role)) IN ('admin','super_admin','superadmin'))";
 try{
  const [,allowed,read]=await db.batch([
   db.prepare('INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at) SELECT ?,?,? WHERE '+guard).bind(userId,VICTOR_ADMIN_GRANT,now,userId),
   db.prepare('SELECT 1 AS allowed WHERE '+guard).bind(userId),
   db.prepare('SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?').bind(userId,VICTOR_ADMIN_GRANT)
  ]);
  if(!allowed.results?.length)return result(403,{error:'Site administrator required'});
  if(!read.results?.length)return result(409,{error:'Permanent unlock could not be verified'});
  return result(200,{saved:true,owned:[...VICTOR_KEYS]});
 }catch(e){if(missingClaims(e)||/no such table: site_admins/i.test(String(e?.message)))return result(503,{error:'Reward storage unavailable'});throw e;}
}
export async function publicVictorCosmetics(db,league,participants){
 if(!participants.length)return [];
 try{
  const rows=(await db.prepare(`SELECT d.user_id AS userId,d.discovery_id AS id,p.layout
   FROM lamina_discovery_claims d JOIN match_prep_layouts p ON p.user_id=d.user_id
   JOIN league_members m ON m.user_id=d.user_id AND m.league_id=? AND m.status='active'
   WHERE d.discovery_id IN (?,?,?,?)`).bind(league,...claimIds).all()).results||[],byUser=new Map();
  for(const row of rows){if(!byUser.has(row.userId)){let prefs={};try{prefs=JSON.parse(row.layout)?.laminaPreferences||{};}catch{}byUser.set(row.userId,{prefs,claims:[]});}byUser.get(row.userId).claims.push(row.id);}
  return participants.flatMap(p=>{const g=byUser.get(p.userId);if(!g)return [];const a=victorPublicAppearance(g.prefs,victorOwnershipFromClaims(g.claims));return a&&(a.crest||a.title)?[{franchiseId:p.franchiseId,...(a.crest?{victorCrest:a.crest}:{}),...(a.title?{victorTitle:a.title}:{})}]:[];});
 }catch(e){if(missingClaims(e))return [];throw e;}
}
