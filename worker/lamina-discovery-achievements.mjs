// The durable artifact claim is the sole award evidence. Discovery awards
// are account-wide, once-only, and never written to the battle replay ledger.
const rules=Object.freeze([
 {id:'X01',name:'Curiosity Rewarded',description:'Find the first hidden layer of the Lamina archive.',requires:['layer']},
 {id:'X02',name:'Page Turner',description:'Reconstruct a lost page from the archive.',requires:['lost-page']},
 {id:'X03',name:'Is Anybody There?',description:'Discover the anomaly while its secret event is active.',requires:['anomaly']},
 {id:'X04',name:'An Unexpected Guest',description:'Recover the visitor’s calling card during the secret event.',requires:['visitor']},
 {id:'X05',name:'The Founding Collection',description:'Recover all four founding archive artifacts.',requires:['layer','lost-page','anomaly','visitor']},
 {id:'X06',name:'Covenant of the Lakes',description:'Complete the Trial of the Lake Guardians after mastering the full spectrum of achievement rarities.',requires:['origin-cipher']},
 {id:'X07',name:'Covenant of Spirit',description:'Unite all three seals and solve the personalised convergence.',requires:['covenant-of-spirit-v2']}
]);
// Full catalogue is used only by the privileged analytics reader. Public
// collections continue to reveal definitions only for actually earned claims.
export const DISCOVERY_ACHIEVEMENTS=Object.freeze(rules.map(({requires,...rule})=>({...rule,secret:true,source:'discovery'})));
const known=new Set(rules.flatMap(r=>r.requires));
const empty=()=>({definitions:[],awards:[]});
export function projectDiscoveryAchievements(rows){
 const claims=new Map();
 for(const row of rows||[]){
  if(!known.has(row?.discoveryId)||!Number.isSafeInteger(row.claimedAt)||row.claimedAt<=0||row.claimedAt>8640000000000000)continue;
  // The table is unique by user and discovery; also protect the projection
  // from accidentally duplicating a reward if storage is imported or repaired.
  const old=claims.get(row.discoveryId);
  if(old===undefined||row.claimedAt<old)claims.set(row.discoveryId,row.claimedAt);
 }
 const result=empty();
 for(const rule of rules){
  if(!rule.requires.every(id=>claims.has(id)))continue;
  const {requires,...definition}=rule;
  result.definitions.push({...definition,secret:true,source:'discovery'});
  result.awards.push({achievementId:rule.id,source:'discovery',earnedAt:Math.max(...requires.map(id=>claims.get(id))),evidenceKind:'discovery'});
 }
 return result;
}
export async function readDiscoveryAchievements(db,userId){
 try{
  const rows=(await db.prepare('SELECT discovery_id AS discoveryId,claimed_at AS claimedAt FROM lamina_discovery_claims WHERE user_id=? ORDER BY claimed_at,discovery_id').bind(userId).all()).results||[];
  return projectDiscoveryAchievements(rows);
 }catch(e){
  // Optional additive discovery migration must not break existing battle awards.
  if(/no such table: lamina_discovery_claims/i.test(String(e?.message)))return empty();
  throw e;
 }
}
