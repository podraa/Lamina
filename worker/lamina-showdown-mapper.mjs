import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {projectRosters,readSeasonSnapshot} from './lamina-ownership.mjs';
const res=(status,body)=>({status,body});
const changed=x=>Number(x?.meta?.changes??x?.changes??0);
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
export const showdownKey=x=>String(x??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const norm=x=>String(x??'').trim().toLowerCase();
const validName=x=>typeof x==='string'&&x.trim().length<=80&&!!showdownKey(x);
const admin=x=>isLeagueAdminRole(x?.league?.role);
const directorySql="SELECT a.user_id AS userId,f.id AS franchiseId,f.name AS franchiseName,p.username,sm.status AS participation FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' LEFT JOIN profiles p ON p.id=a.user_id LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.season_id=? AND sm.user_id=a.user_id WHERE a.league_id=? AND a.status='active'";
const aliasesSql="SELECT id,user_id AS userId,showdown_username AS username FROM showdown_account_aliases WHERE league_id=?";
async function context(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;if(!admin(access.body))return res(404,{error:'League management not available'});
 const seasons=(await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' LIMIT 2").bind(leagueId).all()).results||[];
 if(seasons.length!==1)return res(409,{error:'Exactly one active season required'});
 const season=seasons[0];
 const [d,a]=await Promise.all([db.prepare(directorySql+' ORDER BY a.user_id,f.id LIMIT 201').bind(season.seasonId,leagueId).all(),db.prepare(aliasesSql+' ORDER BY id LIMIT 501').bind(leagueId).all()]);
 const accounts=d.results||[],aliases=a.results||[];
 if(accounts.length>200||aliases.length>500||new Set(accounts.map(x=>x.userId)).size!==accounts.length||new Set(accounts.map(x=>x.franchiseId)).size!==accounts.length||new Set(accounts.map(x=>norm(x.franchiseName))).size!==accounts.length)return res(409,{error:'Account or franchise directory needs reconciliation'});
 return res(200,{league:access.body.league,season,accounts,aliases});
}
export function knownMapping(name,accounts,aliases,teamMap={}){
 const key=showdownKey(name);if(!key)return {status:'unknown'};
 const explicit=aliases.filter(a=>showdownKey(a.username)===key);
 const ids=[...new Set(explicit.map(a=>a.userId))];
 if(explicit.length){if(ids.length!==1)return {status:'conflict'};const a=accounts.find(x=>x.userId===ids[0]);return a?{status:'saved',account:a}:{status:'inactive'};}
 const profiles=accounts.filter(a=>showdownKey(a.username)===key);
 const labels=[...new Set(Object.entries(teamMap||{}).filter(([n])=>showdownKey(n)===key).map(([,v])=>norm(v)).filter(Boolean))];
 const legacy=accounts.filter(a=>labels.includes(norm(a.franchiseName)));
 if(profiles.length>1||labels.length>1||labels.length&&legacy.length!==1||profiles.length&&legacy.length&&profiles[0].userId!==legacy[0].userId)return {status:'conflict'};
 const account=legacy[0]||profiles[0];return account?{status:legacy.length?'legacy':'profile',account}:{status:'unknown'};
}
export function rosterSuggestions(mons,accounts,seasonData){
 const observed=new Set((Array.isArray(mons)?mons:[]).map(x=>showdownKey(typeof x==='string'?x:x?.species||x?.name)).filter(Boolean));
 if(observed.size<4)return [];
 let teams;try{teams=projectRosters(readSeasonSnapshot(seasonData)).teams;}catch{return [];}
 return accounts.filter(a=>a.participation==='participating').map(a=>{
 const team=teams.find(t=>norm(t.franchiseName)===norm(a.franchiseName));const pool=new Set((team?.pokemon||[]).map(m=>showdownKey(m.name)));
 const overlap=[...observed].filter(m=>pool.has(m)).length;
 return {userId:a.userId,franchiseName:a.franchiseName,overlap,total:observed.size};
 }).filter(x=>x.overlap/x.total>.70).sort((a,b)=>b.overlap-a.overlap||a.franchiseName.localeCompare(b.franchiseName));
}
function mapData(ctx){const data=JSON.parse(ctx.season.seasonData);return {...(data.settings?.teamMap||{}),...(data.teamMap||{})};}
function candidates(ctx){const map=mapData(ctx);const names=[...Object.keys(map),...ctx.accounts.map(a=>a.username).filter(Boolean)];const seen=new Set();return names.filter(validName).flatMap(n=>{const key=showdownKey(n);if(seen.has(key))return [];seen.add(key);const m=knownMapping(n,ctx.accounts,ctx.aliases,map);return ['legacy','profile'].includes(m.status)?[{username:n,userId:m.account.userId,franchiseName:m.account.franchiseName,source:m.status}]:[];});}
export async function loadMapper(db,userId,email,leagueId,enabled){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;const x=c.body;
 return res(200,{league:{leagueId,leagueName:x.league.leagueName},season:{id:x.season.seasonId,name:x.season.seasonName},accounts:x.accounts,aliases:x.aliases,known:candidates(x),writeAvailable:enabled});
}
// All additions are scoped to the exact authoritative directory and season,
// and are atomic with their audit event. Never reassign a conflicting name.
async function saveMappings(db,actor,leagueId,ctx,entries){
 if(!entries.length)return res(200,{saved:true,added:0});
 if(entries.length>200||ctx.aliases.length+entries.length>500)return res(409,{error:'Alias directory limit exceeded'});
 const keys=new Set(ctx.aliases.map(a=>showdownKey(a.username))),ids=new Set(ctx.accounts.map(a=>a.userId));
 for(const e of entries){const key=showdownKey(e.username);if(!validName(e.username)||!ids.has(e.userId)||keys.has(key))return res(409,{error:'Alias already exists, conflicts, or account is not active'});keys.add(key);}
 const encoded=JSON.stringify(entries.map(e=>[crypto.randomUUID(),e.userId,e.username.trim(),showdownKey(e.username)]));
 const existing=JSON.stringify(ctx.aliases.map(a=>[a.id,a.userId,a.username]));
 const directory=JSON.stringify(ctx.accounts.map(a=>[a.userId,a.franchiseId,a.franchiseName,a.username??null,a.participation??null]));
 const sql="WITH owners AS ("+directorySql+"), existing AS ("+aliasesSql+"), valid AS (SELECT s.id FROM league_seasons s WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=s.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')) AND (SELECT COUNT(*) FROM owners)=json_array_length(?) AND NOT EXISTS(SELECT json_array(userId,franchiseId,franchiseName,username,participation) FROM owners EXCEPT SELECT value FROM json_each(?)) AND (SELECT COUNT(*) FROM existing)=json_array_length(?) AND NOT EXISTS(SELECT json_array(id,userId,username) FROM existing EXCEPT SELECT value FROM json_each(?))) INSERT INTO showdown_account_aliases(id,league_id,user_id,showdown_username,username_key,created_by) SELECT json_extract(e.value,'$[0]'),?,json_extract(e.value,'$[1]'),json_extract(e.value,'$[2]'),json_extract(e.value,'$[3]'),? FROM valid CROSS JOIN json_each(?) e";
 const out=await db.batch([
 db.prepare(sql).bind(ctx.season.seasonId,leagueId,leagueId,leagueId,ctx.season.seasonId,ctx.season.seasonData,actor,directory,directory,existing,existing,leagueId,actor,encoded),
 db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'showdown_alias_add','Showdown names mapped',?,? WHERE (SELECT COUNT(*) FROM showdown_account_aliases WHERE league_id=? AND id IN (SELECT json_extract(value,'$[0]') FROM json_each(?)))=?").bind(actor,JSON.stringify({seasonId:ctx.season.seasonId,aliases:entries.map(e=>({username:e.username,userId:e.userId}))}),leagueId,leagueId,encoded,entries.length)
 ]);
 return changed(out[0])===entries.length&&changed(out[1])===1?res(200,{saved:true,added:entries.length}):res(409,{error:'Mappings changed; refresh and retry'});
}
export async function manageMapper(db,userId,email,leagueId,payload){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;const ctx=c.body;
 if(payload.seasonId!==ctx.season.seasonId)return res(409,{error:'Active season changed; refresh'});
 if(payload.operation==='auto')return saveMappings(db,userId,leagueId,ctx,candidates(ctx));
 if(payload.operation==='add'){
 if(!Array.isArray(payload.names)||!payload.names.length||payload.names.length>50||payload.names.some(n=>!validName(n)))return res(400,{error:'Enter 1 to 50 valid Showdown names'});
 return saveMappings(db,userId,leagueId,ctx,payload.names.map(username=>({username,userId:payload.userId})));
 }
 if(payload.operation==='remove'){
 const row=ctx.aliases.find(a=>a.id===payload.aliasId);if(!row)return res(404,{error:'Alias not found'});
 // Do not silently break attribution of an already imported battle.
 const read=table=>db.prepare("SELECT CASE WHEN json_valid(replay_data) THEN json_extract(replay_data,'$.players.p1') END AS p1,CASE WHEN json_valid(replay_data) THEN json_extract(replay_data,'$.players.p2') END AS p2 FROM "+table+" WHERE league_id=? LIMIT 3001").bind(leagueId).all();
 const [primary,legacy]=await Promise.all([read('league_replays'),read('replays')]),a=primary.results||[],b=legacy.results||[];
 if(a.length>3000||b.length>3000)return res(409,{error:'Replay index too large to verify safe alias removal'});
 if([...a,...b].some(x=>[x.p1,x.p2].some(n=>showdownKey(n)===showdownKey(row.username))))return res(409,{error:'Alias is used by an imported replay; removing it could change statistics'});
 const out=await db.batch([
 db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'showdown_alias_remove','Showdown alias removed',?,league_id FROM showdown_account_aliases a WHERE a.league_id=? AND a.id=? AND a.user_id=? AND a.showdown_username=? AND (SELECT COUNT(*) FROM league_replays WHERE league_id=?)=? AND (SELECT COUNT(*) FROM replays WHERE league_id=?)=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=a.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))").bind(userId,JSON.stringify(row),leagueId,row.id,row.userId,row.username,leagueId,a.length,leagueId,b.length,userId),
 db.prepare("DELETE FROM showdown_account_aliases WHERE league_id=? AND id=? AND user_id=? AND showdown_username=? AND (SELECT COUNT(*) FROM league_replays WHERE league_id=?)=? AND (SELECT COUNT(*) FROM replays WHERE league_id=?)=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=showdown_account_aliases.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))").bind(leagueId,row.id,row.userId,row.username,leagueId,a.length,leagueId,b.length,userId)
 ]);return changed(out[0])===1&&changed(out[1])===1?res(200,{saved:true}):res(409,{error:'Alias changed; refresh'});
 }
 return res(400,{error:'Unsupported mapping operation'});
}
export async function resolveMissingAliases(db,userId,email,leagueId,parsed){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return {issues:[],error:c.body.error};const ctx=c.body,map=mapData(ctx);
 const issues=[],entries=[];
 for(const side of ['p1','p2']){
 const username=parsed.players[side],m=knownMapping(username,ctx.accounts,ctx.aliases,map);
 if(m.account&&m.account.participation==='participating'&&['legacy','profile'].includes(m.status))entries.push({username,userId:m.account.userId});
 else if(m.status!=='saved'||m.account?.participation!=='participating')issues.push({username,status:m.account?(m.account.participation||'not_recorded'):m.status,franchiseName:m.account?.franchiseName??null,suggestions:m.status==='unknown'?rosterSuggestions(parsed.teamRoster?.[side],ctx.accounts,ctx.season.seasonData):[]});
 }
 // Only persist deterministic names. Roster overlap is a suggestion, not proof.
 if(entries.length&&new Set(entries.map(e=>showdownKey(e.username))).size===entries.length){const out=await saveMappings(db,userId,leagueId,ctx,entries);if(out.status!==200)return {issues,error:out.body.error};}
 return {issues};
}
export async function handleMapper(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 const url=new URL(request.url),leagueId=url.pathname.split('/').pop();
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(leagueId))return reply(400,{error:'Invalid league'});
 const enabled=env.LAMINA_SHOWDOWN_MAPPING_ENABLED==='true';
 if(request.method==='POST'&&!enabled)return reply(423,{error:'Mapper writes disabled'});
 try{
 const session=await getSession(request,env,ctx),user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,user))return reply(403,{error:'Outside pilot'});
 let r;if(request.method==='GET')r=await loadMapper(env.AUTH_DB,user.id,user.email,leagueId,enabled);
 else{if(request.headers.get('origin')!==url.origin)return reply(403,{error:'Invalid origin'});if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});const raw=await request.text();if(raw.length>15000)return reply(413,{error:'Request too large'});let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}r=await manageMapper(env.AUTH_DB,user.id,user.email,leagueId,body);}
 return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina mapper]',e?.message||'unknown');return reply(503,{error:'Showdown mapper unavailable'});}
}

export async function fixtureAliases(db,userId,email,leagueId,seasonId){const c=await context(db,userId,email,leagueId);if(c.status!==200||c.body.season.seasonId!==seasonId)throw Error('League mapping unavailable; refresh or use exact franchise names');const x=c.body;return {accounts:x.accounts,aliases:x.aliases,teamMap:mapData(x)};}
