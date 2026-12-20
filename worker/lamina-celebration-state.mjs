// Account-level first-unlock receipts, stored in the existing personal layout
// JSON. Battle achievements are league scoped; discoveries are account scoped.
// No award records or other preferences are modified.
const KEY='achievementCelebrationsV1';
const ids=x=>Array.isArray(x)&&x.every(v=>typeof v==='string'&&/^[A-Z]\d{2}$/.test(v))?[...new Set(x)]:null;
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const changed=r=>Number(r?.meta?.changes||0);
const recentMs=120000;
const gate="EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id AND l.status='active' WHERE m.user_id=? AND m.league_id=? AND m.status='active')";
function readState(raw){
 const layout=raw==null?{}:JSON.parse(raw);
 if(!plain(layout))throw Error('Invalid personal layout');
 const preferences=layout.laminaPreferences;
 if(preferences!=null&&!plain(preferences))throw Error('Invalid personal preferences');
 const state=preferences?.[KEY];
 return plain(state)?state:{};
}
export function planCelebrations(state,leagueId,records,now=Date.now()){
 if(!records?.ready)return {notifications:[],patch:null};
 const accountSeen=ids(state?.account),leagueSeen=ids(state?.leagues?.[leagueId]);
 const byId=new Map((records.definitions||[]).map(d=>[d.id,d]));
 const account=new Map(),battle=new Map();
 for(const award of records.awards||[]){
  const d=byId.get(award.achievementId);
  if(!d||!/^([A-Z])\d{2}$/.test(d.id)||typeof d.name!=='string'||typeof d.description!=='string')continue;
  const isDiscovery=d.source==='discovery'&&award.source==='discovery';
  if(d.source==='discovery'&&!isDiscovery)continue;
  const target=isDiscovery?account:battle;
  const prev=target.get(d.id);
  const at=isDiscovery&&Number.isSafeInteger(award.earnedAt)?award.earnedAt:null;
  if(!prev||at!==null&&at<prev.earnedAt)target.set(d.id,{id:d.id,name:d.name,description:d.description,secret:d.secret===true,source:isDiscovery?'discovery':'battle',earnedAt:at});
 }
 const notifications=[],patch={};
 function consume(current,seen,kind){
  const next=new Set(seen||[]);
  for(const [id,r] of current){
   if(next.has(id))continue;
   next.add(id);
   // Initial installation never replays the historical collection. A claim
   // actually just earned can still celebrate during a first-check race.
   if(seen!==null||(kind==='account'&&r.earnedAt!==null&&r.earnedAt<=now&&r.earnedAt>now-recentMs))notifications.push(r);
  }
  return seen===null||next.size!==seen.length?[...next].sort():null;
 }
 const a=consume(account,accountSeen,'account');
 if(a!==null)patch.account=a;
 // A truncated battle collection cannot safely establish a lifetime baseline.
 if(!records.limited){const b=consume(battle,leagueSeen,'battle');if(b!==null)patch.leagues={[leagueId]:b};}
 return {notifications,patch:Object.keys(patch).length?{laminaPreferences:{[KEY]:patch}}:null};
}
export async function consumeCelebrations(db,userId,leagueId,records,now=Date.now()){
 if(!records?.ready)return {ready:false,notifications:[]};
 for(let attempt=0;attempt<4;attempt++){
  const row=await db.prepare('SELECT layout FROM match_prep_layouts WHERE user_id=?').bind(userId).first();
  const state=readState(row?.layout??null),plan=planCelebrations(state,leagueId,records,now);
  if(!plan.patch)return {ready:true,notifications:[]};
  const patch=JSON.stringify(plan.patch);
  // Compare-and-swap preserves concurrent preference edits and prevents two
  // tabs/devices from receiving the same newly unlocked achievement.
  const write=row
   ?await db.prepare(`UPDATE match_prep_layouts SET layout=json_patch(COALESCE(layout,'{}'),json(?)),updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND layout IS ? AND ${gate}`).bind(patch,userId,row.layout,userId,leagueId).run()
   :await db.prepare(`INSERT INTO match_prep_layouts(user_id,layout) SELECT ?,json(?) WHERE ${gate} ON CONFLICT(user_id) DO NOTHING`).bind(userId,patch,userId,leagueId).run();
  if(changed(write)===1)return {ready:true,notifications:plan.notifications};
 }
 return {ready:false,notifications:[]};
}
