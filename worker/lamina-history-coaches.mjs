const key=x=>String(x??'').trim().toLowerCase();
const clean=(x,max=160)=>typeof x==='string'&&x.trim()&&x.trim().length<=max?x.trim():null;
const parse=x=>{try{return JSON.parse(x);}catch{return null;}};
const rows=x=>x.results||[];
const limits={members:1000,aliases:3000};
export const coachKey=x=>key(x).replace(/[^a-z0-9]/g,'');
export const historicalAliasAction='career_history_coach_aliases';
export async function historyCoachDirectory(db,league){
 const [members,aliases,legacy,history]=await db.batch([
  db.prepare("SELECT m.user_id AS id,p.username,m.status FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id WHERE m.league_id=? AND m.status IN ('active','removed') ORDER BY m.user_id LIMIT ?").bind(league,limits.members+1),
  db.prepare("SELECT user_id AS id,showdown_username AS name FROM showdown_account_aliases WHERE league_id=? ORDER BY id LIMIT ?").bind(league,limits.aliases+1),
  db.prepare("SELECT DISTINCT account_user_id AS id,showdown_username AS name FROM sbl_legacy_username_mappings WHERE league_id=? AND status='approved' AND account_user_id IS NOT NULL LIMIT ?").bind(league,limits.aliases+1),
  db.prepare("SELECT action_type AS action,metadata FROM admin_logs WHERE league_id=? AND action_type IN ('career_history_coach_aliases','showdown_alias_add','showdown_alias_remove') ORDER BY id DESC LIMIT ?").bind(league,limits.aliases+1)
 ]);
 if(rows(members).length>limits.members||rows(aliases).length>limits.aliases||rows(legacy).length>limits.aliases||rows(history).length>limits.aliases)throw Error('Directory exceeds safe import limit');
 const approved=[],hints=[];
 for(const event of rows(history)){
  const meta=parse(event.metadata);
  const entries=event.action==='showdown_alias_remove'?[meta]:meta?.aliases;
  if(!Array.isArray(entries))continue;
  for(const e of entries){if(!clean(e?.username)||!clean(e?.userId))continue;(event.action===historicalAliasAction?approved:hints).push({id:e.userId,name:e.username});}
 }
 const verified=[...rows(aliases),...rows(legacy),...approved];
 const all=rows(members).map(m=>({...m,aliases:[...new Set(verified.filter(a=>a.id===m.id).map(a=>a.name))],previousNames:[...new Set(hints.filter(a=>a.id===m.id).map(a=>a.name))]}));
 return all.map(m=>({id:m.id,name:m.username||m.aliases[0]||m.id,aliases:m.aliases,previousNames:m.previousNames,status:m.status}));
}
export function coachMatches(coach,members){
 const exact=members.find(m=>m.id===coach);if(exact)return [exact];
 const k=coachKey(coach);if(!k)return [];
 return members.filter(m=>[m.name,...m.aliases].some(x=>coachKey(x)===k));
}

// For a replay, only uniquely matched recorded names count, never a guessed team.
export function historyAliasMap(members){
 const byKey=new Map();
 for(const m of members)for(const name of [m.name,...m.aliases]){
  const k=coachKey(name);if(!k)continue;
  if(!byKey.has(k))byKey.set(k,new Set());byKey.get(k).add(m.id);
 }
 return new Map([...byKey].flatMap(([k,ids])=>ids.size===1?[[k,[...ids][0]]]:[]));
}
