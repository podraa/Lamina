// Explicit roles; legacy roles remain readable during the coordinated rollout.
export const isLeagueAdminRole = role => ['owner','admin','commissioner','manager'].includes(role);
export const isLeagueOwnerRole = role => role === 'owner';

export async function loadLeaguePermissions(db, leagueId, actorId) {
  const owner = await db.prepare("SELECT m.id FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active'").bind(leagueId,actorId).first();
  if (!owner) return {status:403,body:{error:'League owner permission required'}};
  const members = await db.prepare("SELECT m.user_id AS userId,m.role,m.status,u.email,CASE WHEN a.id IS NOT NULL AND lower(a.email)=lower(u.email) THEN 1 ELSE 0 END AS linked FROM league_members m JOIN legacy_auth_users u ON u.id=m.user_id LEFT JOIN \"user\" a ON a.id=m.user_id WHERE m.league_id=? AND m.status='active' ORDER BY m.role,u.email").bind(leagueId).all();
  const history = await db.prepare("SELECT actor_user_id AS actorId,target_user_id AS targetId,previous_role AS previousRole,new_role AS newRole,created_at AS createdAt FROM league_permission_audit WHERE league_id=? ORDER BY created_at DESC,id DESC LIMIT 100").bind(leagueId).all();
  return {status:200,body:{members:members.results||[],history:history.results||[]}};
}

export async function changeLeagueAdmin(db,leagueId,actorId,targetId,newRole) {
  if (!['admin','player'].includes(newRole)||actorId===targetId) return {status:400,body:{error:'Invalid permission change'}};
  const owner=await db.prepare("SELECT m.id FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active'").bind(leagueId,actorId).first();
  if(!owner)return {status:403,body:{error:'League owner permission required'}};
  const linkedGuard=newRole==='admin'?' AND EXISTS (SELECT 1 FROM legacy_auth_users u JOIN "user" a ON a.id=u.id AND lower(a.email)=lower(u.email) WHERE u.id=league_members.user_id)':'';
  const previousRole=newRole==='admin'?'player':'admin';
  const guard="EXISTS (SELECT 1 FROM league_members o JOIN leagues l ON l.id=o.league_id WHERE o.league_id=? AND o.user_id=? AND o.role='owner' AND o.status='active' AND l.status='active')";
  const audit=db.prepare("INSERT INTO league_permission_audit(id,league_id,actor_user_id,target_user_id,previous_role,new_role) SELECT ?,?,?,?,?,? WHERE "+guard+" AND EXISTS (SELECT 1 FROM league_members WHERE league_id=? AND user_id=? AND role=? AND status='active'"+linkedGuard+")").bind(crypto.randomUUID(),leagueId,actorId,targetId,previousRole,newRole,leagueId,actorId,leagueId,targetId,previousRole);
  const update=db.prepare("UPDATE league_members SET role=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND user_id=? AND role=? AND status='active' AND "+guard+linkedGuard).bind(newRole,leagueId,targetId,previousRole,leagueId,actorId);
  const result=await db.batch([audit,update]);
  if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1)return {status:409,body:{error:'Permission change not available or membership changed'}};
  return {status:200,body:{saved:true,userId:targetId,role:newRole}};
}
