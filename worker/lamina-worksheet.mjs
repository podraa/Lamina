import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {projectRosters,readSeasonSnapshot} from './lamina-ownership.mjs';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
export function validSelection(names,roster){
 return Array.isArray(names)&&names.length<=6&&new Set(names).size===names.length&&names.every(n=>typeof n==='string'&&roster.filter(r=>r.name===n).length===1);
}
export function validFixture(snapshot,week,own,opponent){
 if(week==='')return true; // opponent-level planning, explicitly separate
 if(typeof week!=='string'||week.length>80)return false;
 return projectPublishedFixtures(snapshot).rounds.filter(r=>r.week===week).flatMap(r=>r.matches).filter(m=>(m.home===own&&m.away===opponent)||(m.away===own&&m.home===opponent)).length===1;
}
export async function worksheetKey(userId,leagueId,seasonId,ownId,opponentId,week){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([userId,leagueId,seasonId,ownId,opponentId,week])));
 return 'lamina-worksheet-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
async function context(db,u,leagueId,p){
 if(!UUID.test(leagueId)||!UUID.test(p?.seasonId||'')||!UUID.test(p?.opponentId||'')||typeof p.week!=='string'||p.week.length>80)return res(400,{error:'Invalid worksheet scope'});
 const a=await loadPilotLeague(db,u.id,u.email,leagueId);if(a.status!==200)return a;
 const own=a.body.activeFranchise;
 if(!own||own.franchiseId===p.opponentId||!a.body.seasons.some(s=>s.seasonId===p.seasonId&&s.seasonStatus==='active'&&s.myParticipationStatus==='participating'))return res(403,{error:'Your participating franchise is required'});
 const season=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 if(season?.id!==p.seasonId)return res(409,{error:'Season changed; refresh'});
 const rows=(await db.prepare("SELECT f.id,f.name,a.user_id AS userId FROM franchises f JOIN franchise_assignments a ON a.franchise_id=f.id AND a.league_id=f.league_id AND a.status='active' JOIN league_members m ON m.league_id=f.league_id AND m.user_id=a.user_id AND m.status='active' JOIN league_season_memberships sm ON sm.league_id=f.league_id AND sm.season_id=? AND sm.user_id=a.user_id AND sm.status='participating' WHERE f.league_id=? AND f.status='active' AND f.id IN (?,?)").bind(season.id,leagueId,own.franchiseId,p.opponentId).all()).results||[];
 const mine=rows.filter(r=>r.id===own.franchiseId),theirs=rows.filter(r=>r.id===p.opponentId);
 if(mine.length!==1||mine[0].userId!==u.id||theirs.length!==1)return res(409,{error:'Franchise assignments changed or are ambiguous'});
 const snapshot=readSeasonSnapshot(season.data),roster=projectRosters(snapshot).teams.find(t=>t.franchiseName===mine[0].name)?.pokemon;
 if(!roster)return res(409,{error:'Published roster unavailable'});
 if(!validFixture(snapshot,p.week,mine[0].name,theirs[0].name))return res(409,{error:'Fixture changed or is ambiguous'});
 const id=await worksheetKey(u.id,leagueId,season.id,own.franchiseId,p.opponentId,p.week);
 return {status:200,scope:{id,userId:u.id,leagueId,seasonId:season.id,ownId:own.franchiseId,opponentId:p.opponentId,opponent:theirs[0].name,opponentUserId:theirs[0].userId,week:p.week,snapshot:season.data,roster}};
}
const WHERE="id=? AND user_id=? AND league_id=? AND season_id=? AND note_type='lamina_worksheet' AND scope_key=?";
const key=s=>JSON.stringify([s.ownId,s.opponentId,s.week]);
const args=s=>[s.id,s.userId,s.leagueId,s.seasonId,key(s)];
async function read(db,s){
 const row=await db.prepare('SELECT content FROM match_prep_notes WHERE '+WHERE).bind(...args(s)).first();
 const v=row?JSON.parse(row.content):{revision:null,selected:[],notes:''};
 if(!Array.isArray(v.selected)||typeof v.notes!=='string'||(row&&typeof v.revision!=='string'))throw Error('Invalid stored worksheet');
 return {row,value:v};
}
function project(s,v){
 const selected=v.selected.filter(n=>validSelection([n],s.roster));
 return {leagueId:s.leagueId,seasonId:s.seasonId,ownId:s.ownId,opponentId:s.opponentId,week:s.week,revision:v.revision,selected,unavailable:v.selected.filter(n=>!selected.includes(n)),notes:v.notes,source:'cloudflare-d1'};
}
export async function readWorksheet(db,s){return project(s,(await read(db,s)).value);}
export async function writeWorksheet(db,s,p){
 if(!validSelection(p.selected,s.roster)||typeof p.notes!=='string'||p.notes.length>8000||!(p.revision===null||UUID.test(p.revision||'')))return res(400,{error:'Choose up to six distinct current roster Pokémon and notes up to 8000 characters'});
 const {row,value}=await read(db,s);
 if(value.revision!==p.revision)return res(409,{error:'Worksheet changed on another device. Reload before saving.'});
 const next={revision:crypto.randomUUID(),selected:p.selected,notes:p.notes};
 const guard="EXISTS(SELECT 1 FROM league_seasons ls JOIN leagues l ON l.id=ls.league_id AND l.status='active' WHERE ls.id=? AND ls.league_id=? AND ls.status='active' AND ls.data=? AND EXISTS(SELECT 1 FROM league_members m JOIN league_season_memberships sm ON sm.league_id=m.league_id AND sm.user_id=m.user_id AND sm.season_id=ls.id AND sm.status='participating' WHERE m.user_id=? AND m.league_id=ls.league_id AND m.status='active') AND EXISTS(SELECT 1 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' WHERE a.user_id=? AND a.franchise_id=? AND a.league_id=ls.league_id AND a.status='active') AND EXISTS(SELECT 1 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active' JOIN league_season_memberships sm ON sm.user_id=a.user_id AND sm.league_id=a.league_id AND sm.season_id=ls.id AND sm.status='participating' WHERE a.user_id=? AND a.franchise_id=? AND a.league_id=ls.league_id AND a.status='active') AND (SELECT COUNT(*) FROM franchise_assignments a WHERE a.league_id=ls.league_id AND a.status='active' AND (a.user_id=? OR a.franchise_id=?))=1 AND (SELECT COUNT(*) FROM franchise_assignments a WHERE a.league_id=ls.league_id AND a.status='active' AND a.franchise_id=?)=1)";
 const g=[s.seasonId,s.leagueId,s.snapshot,s.userId,s.userId,s.ownId,s.opponentUserId,s.opponentId,s.userId,s.ownId,s.opponentId];
 const content=JSON.stringify(next);
 const statement=row?db.prepare("UPDATE match_prep_notes SET content=?,updated_at=CURRENT_TIMESTAMP WHERE "+WHERE+" AND content=? AND "+guard+" RETURNING id").bind(content,...args(s),row.content,...g):db.prepare("INSERT INTO match_prep_notes(id,user_id,league_id,season_id,note_type,scope_key,opponent_team,content,week_key) SELECT ?,?,?,?,'lamina_worksheet',?,?,?,? WHERE "+guard+" ON CONFLICT(id) DO NOTHING RETURNING id").bind(s.id,s.userId,s.leagueId,s.seasonId,key(s),s.opponent,content,s.week||'general',...g);
 const r=await statement.all();
 return r.results?.length===1?res(200,{saved:true,...project(s,next)}):res(409,{error:'Worksheet, roster, fixture or membership changed. Reload before saving.'});
}
export async function handleWorksheet(req,env,ctx,getSession){
 if(!['GET','PUT'].includes(req.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(req.url),leagueId=url.pathname.split('/').at(-1);
 try{
 const session=await getSession(req,env,ctx),u=session?.user;
 if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 const expected=req.headers.get('x-lamina-expected-account');
 if(expected!==null&&expected!==u.id)return reply(409,{error:'Account changed; refresh the worksheet'});
 let p;
 if(req.method==='GET')p={seasonId:url.searchParams.get('season'),opponentId:url.searchParams.get('opponent'),week:url.searchParams.get('week')??''};
 else{if(req.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(403,{error:'Invalid request origin or content type'});const raw=await req.text();if(raw.length>12000)return reply(413,{error:'Worksheet too large'});try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}}
 const c=await context(env.AUTH_DB,u,leagueId,p);if(c.status!==200)return reply(c.status,c.body);
 if(req.method==='GET')return reply(200,await readWorksheet(env.AUTH_DB,c.scope));
 const r=await writeWorksheet(env.AUTH_DB,c.scope,p);return reply(r.status,r.body);
 }catch{return reply(503,{error:'Worksheet unavailable'});}
}
