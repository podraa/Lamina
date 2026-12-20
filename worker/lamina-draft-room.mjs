// One D1-backed pre-season draft per league. No legacy/Supabase writes.
// The official board and rules remain authoritative; personal queues are never
// included in another member's projection, even for site/league admins.
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {cataloguePokemonId,exactFormKey} from './lamina-form-identity.mjs';
import {normalizeTradeRules,effectiveSalaryCap,validateRosterProposal} from './lamina-rules.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const ok=(body,status=200)=>({status,body}),fail=(status,error)=>({status,body:{error}});
// Draft events and private queues persist these original pool IDs. Do not
// rewrite them when exact ownership alias rules are improved.
const parse=x=>JSON.parse(x||'{}'),key=cataloguePokemonId;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const franchiseKey=rows=>JSON.stringify(rows.map(f=>[f.id,f.name]).sort((a,b)=>a[0].localeCompare(b[0])));
const memberSql="SELECT m.role,m.franchise_id AS franchiseId,l.name AS leagueName FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.status='active' AND l.status='active'";
const ownerGuard="EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active')";
const franchiseSql="SELECT id,name FROM franchises WHERE league_id=? AND status='active' ORDER BY id LIMIT 65";
const assignmentSql="SELECT f.id AS id,a.user_id AS userId FROM franchises f JOIN franchise_assignments a ON a.league_id=f.league_id AND a.franchise_id=f.id AND a.status='active' JOIN league_members m ON m.league_id=f.league_id AND m.user_id=a.user_id AND m.status='active' AND m.franchise_id=f.id WHERE f.league_id=? AND f.status='active' AND f.claim_state='claimed' ORDER BY f.id";
const roomActions=new Set(['configure','start','pick','skip','finish-team','undo','complete','cancel-configuration']);
function boardContext(snapshot,franchises,rules,catalogueVersion){
 const b=snapshot.setupBoard;
 if(!b||b.rulesChanged||b.franchiseKey!==franchiseKey(franchises)||b.catalogueVersion!==catalogueVersion||!rules||franchises.length<2||franchises.length>64||!Array.isArray(b.mons)||!b.mons.length||b.mons.length>3000||!b.rosters||rules.maxRosterSize===null||rules.maxRosterSize>24||rules.minRosterSize<1||rules.salaryCap===null||rules.salaryCap<=0)return null;
 const pool=new Map(),rosters=new Map(),taken=new Set(),identities=new Set();
 for(const m of b.mons){const id=key(m?.name),identity=exactFormKey(m?.name);if(!id||!identity||pool.has(id)||identities.has(identity)||typeof m.points!=='number'||!Number.isFinite(m.points)||m.points<0||m.points>999)return null;identities.add(identity);pool.set(id,{id,name:m.name,points:m.points});}
 if(Object.keys(b.rosters).length!==franchises.length)return null;
 for(const f of franchises){
  const entries=Object.hasOwn(b.rosters,f.name)?b.rosters[f.name]:null,cap=effectiveSalaryCap(rules,f.name);
  if(!Array.isArray(entries)||entries.length>rules.maxRosterSize||cap===null)return null;
  const mons=[];for(const m of entries){const id=key(m?.name),mon=pool.get(id);if(!mon||taken.has(id)||mon.points!==m.points)return null;mons.push(mon);taken.add(id);}
  if(mons.reduce((n,m)=>n+m.points,0)>cap)return null;
  rosters.set(f.id,{id:f.id,name:f.name,cap,mons});
 }
 return {pool,rosters,taken,min:rules.minRosterSize,max:rules.maxRosterSize};
}
const total=t=>t.mons.reduce((n,m)=>n+m.points,0);
function slot(config,i){
 const n=config.order.length,round=Math.floor(i/n),j=i%n;
 return round>=config.rounds?null:config.order[config.format==='snake'&&round%2?n-1-j:j];
}
function project(ctx,room){
 const teams=new Map([...ctx.rosters].map(([id,t])=>[id,{...t,mons:t.mons.slice(),finished:false}]));
 const taken=new Set(ctx.taken),picks=[];let cursor=0;
 const advance=()=>{while(slot(room,cursor)){const t=teams.get(slot(room,cursor));if(!t||(!t.finished&&t.mons.length<ctx.max))break;cursor++;}};
 if(!room)return {teams,taken,picks,cursor:0,current:null};
 if(!Array.isArray(room.order)||room.order.length!==teams.size||new Set(room.order).size!==teams.size||room.order.some(id=>!teams.has(id))||!['snake','linear'].includes(room.format)||!Number.isInteger(room.rounds)||room.rounds<1||room.rounds>ctx.max||!Array.isArray(room.events)||room.events.length>room.order.length*room.rounds)return null;
 advance();
 for(const event of room.events){
  const team=teams.get(slot(room,cursor));if(!team||event.team!==team.id||event.slot!==cursor||!['pick','skip','finish-team'].includes(event.type))return null;
  if(event.type==='pick'){
   const mon=ctx.pool.get(event.mon);if(!mon||taken.has(mon.id)||team.mons.length>=ctx.max||total(team)+mon.points>team.cap+1e-8)return null;
   team.mons.push(mon);taken.add(mon.id);picks.push({pickNumber:cursor+1,team:team.name,poolId:mon.id,name:mon.name,points:mon.points});
  }else if(event.type==='finish-team'){if(team.mons.length<ctx.min)return null;team.finished=true;}
  cursor++;advance();
 }
 // If a team needs more Pokémon than remaining legal turns, this is a dead
 // end. Undo remains available; the commissioner may not publish it.
 return {teams,taken,picks,cursor,current:slot(room,cursor)};
}
function readyToComplete(p,ctx,rules){return [...p.teams.values()].every(t=>validateRosterProposal(rules,{franchiseName:t.name,points:total(t),count:t.mons.length}).valid);}
const publicConfig=r=>r?{status:r.status,order:r.order,format:r.format,rounds:r.rounds,events:r.events.map(e=>({slot:e.slot,team:e.team,type:e.type,...(e.mon?{mon:e.mon}:{})}))}:null;
async function loadContext(db,league,user){
 if(!UUID.test(league||''))return fail(400,'Invalid league');
 const member=await db.prepare(memberSql).bind(league,user).first();if(!member)return fail(404,'Draft room not available');
 const rows=(await db.prepare("SELECT id,name,data FROM league_seasons WHERE league_id=? AND status='draft' ORDER BY id LIMIT 2").bind(league).all()).results||[];
 if(rows.length!==1)return ok({league,leagueName:member.leagueName,available:false,canManage:member.role==='owner',reason:rows.length?'Multiple draft seasons need review':'No pre-season draft; create or archive a season first'});
 const season=rows[0],snapshot=parse(season.data);
 const [franchiseRows,rule,meta,assignments,history]=await Promise.all([
  db.prepare(franchiseSql).bind(league).all(),db.prepare('SELECT * FROM league_trade_rules WHERE league_id=? AND season_id=?').bind(league,season.id).first(),
  db.prepare('SELECT active_version AS version FROM pokemon_catalog_meta WHERE singleton=1').bind().first(),db.prepare(assignmentSql).bind(league).all(),
  db.prepare('SELECT COUNT(*) AS n FROM draft_picks WHERE league_id=? AND season_id=? AND reverted_at IS NULL').bind(league,season.id).first()
 ]);
 const franchises=franchiseRows.results||[],rules=normalizeTradeRules(rule),ctx=boardContext(snapshot,franchises,rules,meta?.version),room=snapshot.setupDraftRoom||null;
 const assigned=assignments.results||[],assignedReady=assigned.length===franchises.length&&new Set(assigned.map(a=>a.id)).size===franchises.length&&new Set(assigned.map(a=>a.userId)).size===franchises.length;
 const ownTeam=assigned.find(a=>a.userId===user&&a.id===member.franchiseId)?.id||null;
 // Completed rooms use their frozen history, not a second application of
 // already published picks to the now-updated initial board.
 const projected=ctx&&room?.status!=='completed'?project(ctx,room):null;
 const ready=!!ctx&&(!room||room.status==='completed'||!!projected)&&(!room||['configured','live','completed'].includes(room.status));
 return ok({internal:true,league,member,season,snapshot,franchises,rules,ctx,room,projected,ready,assigned,assignedReady,ownTeam,historyCount:Number(history?.n||0),catalogueVersion:meta?.version});
}
const publicTeam=t=>({id:t.id,name:t.name,budget:t.cap,spent:total(t),remaining:Math.max(0,t.cap-total(t)),finished:t.finished||false,roster:t.mons.map(m=>({id:m.id,name:m.name,points:m.points}))});
async function ownQueue(db,c,user){
 if(!c.ownTeam||!c.ctx||!c.season)return [];
 const row=await db.prepare('SELECT pool_ids AS ids FROM draft_queues WHERE league_id=? AND season_id=? AND user_id=?').bind(c.league,c.season.id,user).first();
 const ids=row?parse(row.ids):[];return Array.isArray(ids)?ids.filter(id=>typeof id==='string'&&c.ctx.pool.has(id)).slice(0,200):[];
}
async function projection(db,c,user,since=null){
 if(!c.internal)return ok(c);
 const {league,member,season,room,ctx,snapshot,ready,assignedReady,ownTeam,franchises,projected,historyCount}=c;
 const base={league,leagueName:member.leagueName,seasonId:season.id,seasonName:season.name,revision:snapshot.setupRevision??null,canManage:member.role==='owner',ownTeam,assignedReady,available:ready,queue:await ownQueue(db,c,user),status:room?.status||'unconfigured'};
 if(!ready)return ok({...base,reason:'Save a current, valid draftboard and season rules first. Roster caps and exact forms must be valid.'});
 if(since&&since===base.revision)return ok({...base,unchanged:true});
 const complete=room?.status==='completed';
 const teams=complete?[...ctx.rosters.values()]:[...projected.teams.values()];
 const pool=[...ctx.pool.values()].map(m=>({...m,taken:complete?ctx.taken.has(m.id):projected.taken.has(m.id)}));
 const picks=complete?room.picks||[]:projected.picks;
 return ok({...base,rules:{min:ctx.min,max:ctx.max},franchises:franchises.map(x=>({id:x.id,name:x.name})),config:room?{order:room.order,format:room.format,rounds:room.rounds}:null,
  teams:teams.map(publicTeam),pool,picks,current:complete?null:room?.status==='live'?projected.current:null,pickNumber:complete?null:projected.cursor+1,
  recentEvents:room&&!complete?publicConfig(room).events.slice(-10):[],canUndo:room?.status==='live'&&room.events.length>0,canComplete:room?.status==='live'&&readyToComplete(projected,ctx,c.rules),historyCount});
}
export async function readDraftRoom(db,league,user,since){const loaded=await loadContext(db,league,user);return loaded.status===200?projection(db,loaded.body,user,since):loaded;}
function configFrom(p,c){
 const ids=c.franchises.map(f=>f.id);
 if(!Array.isArray(p.order)||p.order.length!==ids.length||new Set(p.order).size!==ids.length||p.order.some(id=>!ids.includes(id))||!['snake','linear'].includes(p.format)||!Number.isInteger(p.rounds)||p.rounds<1||p.rounds>c.ctx.max)throw Error('Choose every franchise once, a draft format and valid round count');
 if([...c.ctx.rosters.values()].some(t=>t.mons.length+p.rounds<c.ctx.min))throw Error('Too few rounds to reach minimum rosters');
 const available=[...c.ctx.pool.values()].filter(m=>!c.ctx.taken.has(m.id)).sort((a,b)=>a.points-b.points);
 const needed=[...c.ctx.rosters.values()].reduce((n,t)=>n+Math.max(0,c.ctx.min-t.mons.length),0);
 if(available.length<needed||[...c.ctx.rosters.values()].some(t=>available.slice(0,Math.max(0,c.ctx.min-t.mons.length)).reduce((n,m)=>n+m.points,0)>t.cap-total(t)+1e-8))throw Error('The board cannot support all minimum rosters within budget');
 return {status:'configured',format:p.format,order:p.order.slice(),rounds:p.rounds,events:[]};
}
async function saveRoom(db,c,user,room,action,final=null){
 const {league,season,snapshot,franchises,assigned,rules,catalogueVersion}=c,revision=crypto.randomUUID(),next={...snapshot,setupRevision:revision};
 if(room)next.setupDraftRoom=room;else delete next.setupDraftRoom;
 if(final){
  const rosters=Object.fromEntries([...final.teams.values()].map(t=>[t.name,t.mons.map(m=>({name:m.name,points:m.points}))]));
  next.setupBoard={...snapshot.setupBoard,rosters,issues:[]};next.setupDraftRoom={...room,status:'completed',events:[],picks:final.picks};
 }
 const serialized=JSON.stringify(next);if(new TextEncoder().encode(serialized).length>950000)return fail(409,'Draft storage limit reached');
 const rulesGuard="EXISTS(SELECT 1 FROM league_trade_rules r WHERE r.league_id=? AND r.season_id=? AND r.salary_cap IS ? AND r.min_roster_size IS ? AND r.max_roster_size IS ? AND json(r.team_salary_caps)=json(?))";
 const guard="league_id=? AND id=? AND status='draft' AND data=? AND "+ownerGuard+" AND (SELECT COUNT(*) FROM franchises WHERE league_id=? AND status='active')=? AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM franchises f WHERE f.league_id=? AND f.status='active' AND f.id=json_extract(x.value,'$[0]') AND f.name=json_extract(x.value,'$[1]'))) AND "+rulesGuard+" AND EXISTS(SELECT 1 FROM pokemon_catalog_meta WHERE singleton=1 AND active_version=?) AND NOT EXISTS(SELECT 1 FROM league_seasons s WHERE s.league_id=? AND s.status='active')";
 const args=[league,season.id,season.data,league,user,league,franchises.length,franchiseKey(franchises),league,league,season.id,rules.salaryCap,rules.minRosterSize,rules.maxRosterSize,JSON.stringify(rules.teamSalaryCaps),catalogueVersion,league];
 const assignmentGuard=" AND (SELECT COUNT(*) FROM ("+assignmentSql+"))=? AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM ("+assignmentSql+") a WHERE a.id=json_extract(x.value,'$[0]') AND a.userId=json_extract(x.value,'$[1]')))";
 const requireAssigned=action!=='configure'&&action!=='cancel-configuration',assignmentArgs=requireAssigned?[league,assigned.length,JSON.stringify(assigned.map(a=>[a.id,a.userId])),league]:[];
 // Setup revision gates every side effect, avoiding unreliable changes()
 // and D1 metadata. Final picks and snapshot commit in one transaction.
 const update=db.prepare('UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE '+guard+(requireAssigned?assignmentGuard:'')+" AND NOT EXISTS(SELECT 1 FROM draft_picks WHERE league_id=? AND season_id=? AND reverted_at IS NULL)").bind(serialized,...args,...assignmentArgs,league,season.id);
 const gate="EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='draft' AND json_extract(data,'$.setupRevision')=?)",gateArgs=[league,season.id,revision];
 const commands=[update];
 if(final)commands.push(db.prepare("INSERT INTO draft_picks(league_id,season_id,pick_number,team,pool_id,mon_name,points,made_by) SELECT ?,?,json_extract(x.value,'$.pickNumber'),json_extract(x.value,'$.team'),json_extract(x.value,'$.poolId'),json_extract(x.value,'$.name'),json_extract(x.value,'$.points'),? FROM json_each(?) x WHERE "+gate).bind(league,season.id,user,JSON.stringify(final.picks),...gateArgs));
 commands.push(db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'draft_room','Draft room updated',?,? WHERE "+gate).bind(user,JSON.stringify({revision,seasonId:season.id,action}),league,...gateArgs));
 const checks=[gate,"EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?)"];
 const verifyArgs=[...gateArgs,league,user,revision];
 if(final){checks.push("(SELECT COUNT(*) FROM draft_picks WHERE league_id=? AND season_id=? AND reverted_at IS NULL)=?");verifyArgs.push(league,season.id,final.picks.length);}
 commands.push(db.prepare('SELECT CASE WHEN '+checks.join(' AND ')+' THEN 1 ELSE 0 END AS verified').bind(...verifyArgs));
 try{const out=await db.batch(commands);return Number(out.at(-1)?.results?.[0]?.verified)===1?ok({saved:true,revision,status:next.setupDraftRoom?.status||'unconfigured'}):fail(409,'Draft or setup changed; refresh before retrying');}catch{return fail(409,'Draft save failed; refresh before retrying');}
}
async function writeQueue(db,c,user,p){
 if(!c.ready||!c.ownTeam||c.room?.status==='completed')return fail(403,'Your private queue is unavailable');
 if(!Array.isArray(p.ids)||p.ids.length>200||new Set(p.ids).size!==p.ids.length||p.ids.some(id=>typeof id!=='string'||!c.ctx.pool.has(id)))return fail(400,'Queue must contain unique Pokémon from this board');
 const rawQueue=await db.prepare('SELECT pool_ids AS ids FROM draft_queues WHERE league_id=? AND season_id=? AND user_id=?').bind(c.league,c.season.id,user).first();
 const stored=rawQueue?parse(rawQueue.ids):[];if(!Array.isArray(stored))return fail(409,'Queue needs review');
 const previous=stored.filter(id=>typeof id==='string'&&c.ctx.pool.has(id)).slice(0,200);if(!Array.isArray(p.previous)||!same(previous,p.previous))return fail(409,'Your queue changed; refresh and retry');
 const ids=JSON.stringify(p.ids),before=JSON.stringify(stored);
 // The only client-supplied identities are public pool IDs. The user ID and
 // assigned franchise are always established from the authenticated session.
 const guard="EXISTS(SELECT 1 FROM league_seasons s JOIN league_members m ON m.league_id=s.league_id JOIN leagues l ON l.id=s.league_id JOIN franchise_assignments a ON a.league_id=m.league_id AND a.user_id=m.user_id AND a.franchise_id=m.franchise_id AND a.status='active' WHERE s.league_id=? AND s.id=? AND s.status='draft' AND s.data=? AND m.user_id=? AND m.status='active' AND m.franchise_id=? AND l.status='active')";
 const q=db.prepare("INSERT INTO draft_queues(league_id,season_id,user_id,pool_ids) SELECT ?,?,?,? WHERE "+guard+" AND (NOT EXISTS(SELECT 1 FROM draft_queues WHERE league_id=? AND season_id=? AND user_id=?) OR EXISTS(SELECT 1 FROM draft_queues WHERE league_id=? AND season_id=? AND user_id=? AND json(pool_ids)=json(?))) ON CONFLICT(season_id,user_id) DO UPDATE SET pool_ids=excluded.pool_ids,updated_at=CURRENT_TIMESTAMP WHERE draft_queues.league_id=excluded.league_id AND json(draft_queues.pool_ids)=json(?)").bind(c.league,c.season.id,user,ids,c.league,c.season.id,c.season.data,user,c.ownTeam,c.league,c.season.id,user,c.league,c.season.id,user,before,before);
 const verify=db.prepare("SELECT CASE WHEN "+guard+" AND EXISTS(SELECT 1 FROM draft_queues WHERE league_id=? AND season_id=? AND user_id=? AND json(pool_ids)=json(?)) THEN 1 ELSE 0 END AS verified").bind(c.league,c.season.id,c.season.data,user,c.ownTeam,c.league,c.season.id,user,ids);
 try{const out=await db.batch([q,verify]);return Number(out.at(-1)?.results?.[0]?.verified)===1?ok({saved:true,queue:p.ids}):fail(409,'Draft or queue changed; refresh and retry');}catch{return fail(409,'Queue save failed; refresh and retry');}
}
export async function mutateDraftRoom(db,league,user,p){
 const loaded=await loadContext(db,league,user);if(loaded.status!==200)return loaded;const c=loaded.body;
 if(!c.internal||!c.ready||p?.seasonId!==c.season.id)return fail(409,'Draft board or season is unavailable');
 if(p.action==='queue')return writeQueue(db,c,user,p);
 if(!roomActions.has(p.action)||c.member.role!=='owner')return fail(403,'Only the league owner can control the draft');
 if(p.revision!==c.snapshot.setupRevision)return fail(409,'Draft changed; refresh before retrying');
 if(c.room?.status==='completed'||c.historyCount)return fail(409,'Official draft history is already recorded');
 if(!['configure','cancel-configuration'].includes(p.action)&&!c.assignedReady)return fail(409,'Assign one active coach to every franchise before drafting');
 let room=c.room;
 if(p.action==='configure'){if(room?.status==='live')return fail(409,'Draft is already live');try{room=configFrom(p,c);}catch(e){return fail(400,e.message);}return saveRoom(db,c,user,room,p.action);}
 if(p.action==='cancel-configuration'){if(room?.status!=='configured')return fail(409,'Only an unopened draft can be reset');return saveRoom(db,c,user,null,p.action);}
 if(p.action==='start'){if(room?.status!=='configured'||p.confirm!==true)return fail(409,'Configure the draft and confirm start');return saveRoom(db,c,user,{...room,status:'live'},p.action);}
 if(room?.status!=='live')return fail(409,'Draft is not live');
 if(p.action==='undo'){if(!room.events.length)return fail(409,'Nothing to undo');return saveRoom(db,c,user,{...room,events:room.events.slice(0,-1)},p.action);}
 if(p.action==='complete'){if(p.confirm!==true||!readyToComplete(c.projected,c.ctx,c.rules))return fail(409,'Every franchise must meet its roster and budget rules before completion');return saveRoom(db,c,user,room,p.action,c.projected);}
 const team=c.projected.teams.get(c.projected.current);if(!team)return fail(409,'All draft turns exhausted; undo or complete the draft');
 if(p.team!==team.id)return fail(409,'Current franchise changed');
 if(p.action==='finish-team'&&team.mons.length<c.ctx.min)return fail(409,'Franchise has not met its minimum roster size');
 if(p.action==='pick'){
  const mon=c.ctx.pool.get(p.mon);if(!mon||c.projected.taken.has(mon.id)||team.mons.length>=c.ctx.max||total(team)+mon.points>team.cap+1e-8)return fail(409,'Pokémon unavailable or pick exceeds roster limits or budget');
 }
 const event={slot:c.projected.cursor,team:team.id,type:p.action,...(p.action==='pick'?{mon:p.mon}:{})};
 return saveRoom(db,c,user,{...room,events:[...room.events,event]},p.action);
}
export async function handleDraftRoom(req,env,ctx,getSession){
 const send=r=>new Response(JSON.stringify(r.body),{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex'}});
 if(env.AUTH_PILOT_ENABLED!=='true'||!env.AUTH_DB)return send(fail(404,'Not found'));
 if(!['GET','POST'].includes(req.method))return send(fail(405,'Method not allowed'));
 try{
  const s=await getSession(req,env,ctx),u=s?.user;if(!s?.session?.id||!u?.id||!await authorizedPilotAccount(env,u))return send(fail(401,'Sign in first'));
  const url=new URL(req.url),league=url.pathname.split('/').at(-1);if(!UUID.test(league))return send(fail(400,'Invalid league'));
  if(req.method==='GET')return send(await readDraftRoom(env.AUTH_DB,league,u.id,url.searchParams.get('since')));
  if(env.LAMINA_DRAFT_ROOM_ENABLED==='false')return send(fail(423,'Draft writes disabled'));
  if(req.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return send(fail(403,'Invalid origin or content type'));
  const raw=await req.text();if(raw.length>16000)return send(fail(413,'Request too large'));
  let p;try{p=JSON.parse(raw);}catch{return send(fail(400,'Invalid JSON'));}
  return send(await mutateDraftRoom(env.AUTH_DB,league,u.id,p));
 }catch{return send(fail(503,'Draft room unavailable; refresh before retrying'));}
}
