/** Manual commissioner roster transactions, not automated trade negotiation.
 * All removals/additions are planned together against one published snapshot.
 * Existing roster metadata is preserved; FA acquisitions use published cost.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {readSeasonSnapshot,projectRosters,reconcileOwnership,ownershipKey} from './lamina-ownership.mjs';
import {normalizeTradeRules,validateRosterProposal} from './lamina-rules.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
const name=x=>typeof x==='string'?x:x?.name;
const key=x=>ownershipKey(name(x));
const norm=x=>String(x??'').trim().toLowerCase();
export function planRosterTransaction(snapshot,directory,rules,payload){
 const data=structuredClone(readSeasonSnapshot(snapshot));
 const reconciled=reconcileOwnership(data,directory);
 if(reconciled.status!=='reconciled'||reconciled.freeAgency.status!=='published'||!rules)throw Error('Published ownership, Free Agency and rules must be reconciled first');
 const kind=payload?.kind,ops=payload?.operations;
 if(!['correction','free_agency','manual_trade'].includes(kind)||!Array.isArray(ops)||ops.length!==(kind==='manual_trade'?2:1))throw Error('Invalid transaction type or franchise count');
 const reason=typeof payload.reason==='string'?payload.reason.trim():'';
 if(!reason||reason.length>500)throw Error('Enter a transaction reason (maximum 500 characters)');
 const raw=data.settings.rosters,owners=new Map(),pool=new Map(reconciled.freeAgency.pokemon.map(m=>[key(m),m]));
 for(const [team,mons] of Object.entries(raw))for(const mon of mons)owners.set(key(mon),{team,mon});
 const seenTeams=new Set(),removed=new Map(),added=new Map(),operations=[];
 for(const op of ops){
   const team=directory.find(d=>d.franchiseName===op?.franchise&&d.participation==='participating');
   const matches=Object.keys(raw).filter(x=>norm(x)===norm(op?.franchise));
   if(!team||matches.length!==1||seenTeams.has(team.franchiseId))throw Error('Select distinct participating franchises with published rosters');
   seenTeams.add(team.franchiseId);
   const rosterKey=matches[0],remove=op.remove,add=op.add;
   if(!Array.isArray(remove)||!Array.isArray(add)||remove.length>80||add.length>80||!remove.length&&!add.length||[...remove,...add].some(x=>typeof x!=='string'||!x.trim()||x.length>120))throw Error('Invalid Pokémon changes');
   const record={franchise:team.franchiseName,rosterKey,remove:[],add:[]};
   for(const n of remove){
     const k=key(n),old=owners.get(k);
     if(!old||old.team!==rosterKey||removed.has(k))throw Error('Removal is not uniquely owned by '+team.franchiseName+': '+n);
     removed.set(k,old);record.remove.push(name(old.mon));
   }
   for(const n of add){
     const k=key(n);if(!k||added.has(k))throw Error('Duplicate acquisition: '+n);
     added.set(k,{rosterKey,requested:n,record});
   }
   operations.push(record);
 }
 if(kind==='manual_trade'&&(!operations.every(o=>o.remove.length)||removed.size!==added.size||[...removed.keys()].some(k=>!added.has(k))))throw Error('A manual trade must transfer every removed Pokémon between the two franchises');
 for(const [k,a] of added){
   const old=owners.get(k);
   if(old){
     if(!removed.has(k)||old.team===a.rosterKey||kind!=='manual_trade')throw Error('Pokémon already owned: '+a.requested);
     a.mon=old.mon;
   }else{
     if(kind==='manual_trade')throw Error('Manual trade cannot acquire a free Pokémon');
     const entry=pool.get(k);
     if(!entry||entry.availability!=='available'||entry.points==null)throw Error('Pokémon is not a verified priced Free Agent: '+a.requested);
     a.mon={name:entry.name,points:entry.points};
   }
   a.record.add.push(name(a.mon));
 }
 if(kind==='free_agency'&&!added.size)throw Error('Free Agency transaction requires an acquisition');
 for(const op of operations){
   raw[op.rosterKey]=raw[op.rosterKey].filter(mon=>!removed.has(key(mon)));
   for(const a of added.values())if(a.rosterKey===op.rosterKey)raw[op.rosterKey].push(a.mon);
 }
 const projected=projectRosters(data);
 for(const op of operations){
   const team=projected.teams.find(t=>t.franchiseName===op.rosterKey);
   if(team.pokemon.some(m=>m.points==null))throw Error('Unknown roster cost for '+op.franchise);
   const validation=validateRosterProposal(rules,{franchiseName:op.franchise,points:team.knownPoints,count:team.pokemonCount});
   if(!validation.valid)throw Error(op.franchise+': '+validation.errors.join('; '));
 }
 if(reconcileOwnership(data,directory).status!=='reconciled')throw Error('Resulting ownership is inconsistent');
 return {data,kind,reason,operations:operations.map(({rosterKey,...op})=>op)};
}
async function context(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 if(!['commissioner','manager'].includes(access.body.league.role))return res(404,{error:'League management not available'});
 const season=await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 if(!season)return res(409,{error:'No active season'});
 const directory=(await db.prepare("SELECT f.id AS franchiseId,f.name AS franchiseName,sm.status AS participation FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=? WHERE a.league_id=? AND a.status='active' ORDER BY f.name LIMIT 201").bind(season.seasonId,leagueId).all()).results||[];
 if(directory.length>200)return res(409,{error:'Franchise directory exceeds verification limit'});
 const ruleRow=await db.prepare("SELECT league_id,season_id,salary_cap,team_salary_caps,min_roster_size,max_roster_size,team_trade_limit,free_agency_trade_limit,updated_at FROM league_trade_rules WHERE league_id=? AND season_id=?").bind(leagueId,season.seasonId).first();
 const rules=normalizeTradeRules(ruleRow);
 return res(200,{season,directory,ruleRow,rules,league:access.body.league});
}
export async function loadRosterEditor(db,userId,email,leagueId,enabled){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,directory,rules,league}=c.body;
 const ownership=reconcileOwnership(season.seasonData,directory);
 return res(200,{league:{leagueId,leagueName:league.leagueName},season:{id:season.seasonId,name:season.seasonName},
  teams:ownership.rosters.teams.filter(t=>t.franchise.participation==='participating').map(t=>({name:directory.find(d=>d.franchiseId===t.franchise.franchiseId)?.franchiseName||t.franchiseName,pokemon:t.pokemon.map(m=>m.name)})),
  available:ownership.freeAgency.pokemon.filter(m=>m.availability==='available').map(m=>({name:m.name,points:m.points})),
  writeAvailable:!!(enabled&&rules&&ownership.status==='reconciled'&&ownership.freeAgency.status==='published'),
  status:ownership.status,rulesConfigured:!!rules,writesEnabled:!!enabled,reconciliation:ownership.report});
}
export async function applyRosterTransaction(db,userId,email,leagueId,payload){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,directory,rules,ruleRow,league}=c.body;
 if(payload?.seasonId!==season.seasonId)return res(409,{error:'Active season changed; refresh'});
 let plan;try{plan=planRosterTransaction(season.seasonData,directory,rules,payload);}catch(e){return res(400,{error:e.message});}
 if(typeof db.batch!=='function')return res(503,{error:'Transactional writes unavailable'});
 const id=crypto.randomUUID();plan.data.settings.rosterMutationId=id;
 const sql=String.raw`
 UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP
 WHERE league_id=? AND id=? AND status='active' AND data=?
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('commissioner','manager'))
 AND EXISTS(SELECT 1 FROM league_trade_rules r WHERE r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id
  AND r.salary_cap IS ? AND r.team_salary_caps=? AND r.min_roster_size=? AND r.max_roster_size IS ? AND r.team_trade_limit=? AND r.free_agency_trade_limit=? AND r.updated_at=?)
 AND (SELECT COUNT(*) FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' WHERE a.league_id=league_seasons.league_id AND a.status='active')=?
 AND NOT EXISTS(SELECT 1 FROM json_each(?) expected WHERE NOT EXISTS(
  SELECT 1 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active'
  JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active'
  LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=league_seasons.id
  WHERE a.league_id=league_seasons.league_id AND a.status='active' AND f.id=json_extract(expected.value,'$[0]') AND f.name=json_extract(expected.value,'$[1]') AND sm.status IS json_extract(expected.value,'$[2]')))`;
 const args=[JSON.stringify(plan.data),leagueId,season.seasonId,season.seasonData,userId,ruleRow.salary_cap,ruleRow.team_salary_caps,ruleRow.min_roster_size,ruleRow.max_roster_size,ruleRow.team_trade_limit,ruleRow.free_agency_trade_limit,ruleRow.updated_at,directory.length,JSON.stringify(directory.map(x=>[x.franchiseId,x.franchiseName,x.participation??null]))];
 const metadata=JSON.stringify({kind:plan.kind,source:'lamina-d1',tradeCreditsApplied:false});
 const audit="INSERT INTO admin_roster_transactions(id,league_id,season_id,actor_id,league_name,season_name,reason,transaction_type,operations,metadata) SELECT ?,league_id,id,?,?,?,?,?,?,? FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.rosterMutationId')=?";
 const result=await db.batch([db.prepare(sql).bind(...args),db.prepare(audit).bind(id,userId,league.leagueName,season.seasonName,plan.reason,plan.kind==='manual_trade'?'manual_trade':'roster_edit',JSON.stringify(plan.operations),metadata,leagueId,season.seasonId,id)]);
 if(changed(result[0])!==1)return res(409,{error:'Roster, rules, role or participation changed; refresh'});
 if(changed(result[1])!==1)return res(503,{error:'Roster transaction audit not confirmed'});
 return res(200,{saved:true,transactionId:id,kind:plan.kind});
}
export function rosterWritesEnabled(env){return env.LAMINA_ROSTER_WRITE_ENABLED!=='false'&&(env.LAMINA_ROSTER_WRITE_ENABLED==='true'||env.LAMINA_WRITE_PILOT_ENABLED==='true');}
export async function handleRosterWrite(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/roster-editor\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league'});
 const enabled=rosterWritesEnabled(env);
 if(request.method==='POST'&&!enabled)return reply(423,{error:'Roster writes disabled until cutover'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 if(!session?.session?.id||!session?.user?.id||!session?.user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,session.user))return reply(403,{error:'Outside pilot'});
 try{
  let r;
  if(request.method==='GET')r=await loadRosterEditor(env.AUTH_DB,session.user.id,session.user.email,match[1],enabled);
  else{
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   const raw=await request.text();if(raw.length>24000)return reply(413,{error:'Transaction too large'});
   let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
   r=await applyRosterTransaction(env.AUTH_DB,session.user.id,session.user.email,match[1],body);
  }
  return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina roster editor]',e?.message||'unknown');return reply(503,{error:'Roster editor unavailable'});}
}
