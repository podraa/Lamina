import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Staging pilot: private, account-owned Match Prep general notes in D1.
 * No cross-account reads, no client-supplied user or season identifiers,
 * no Supabase dependency, no writes to canonical rosters or fixtures.
 */
import {loadPilotLeague} from './lamina-league.mjs';

const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow'};
const response=(status,body)=>new Response(JSON.stringify(body),{status,headers:HEADERS});
const canonical=x=>String(x||'').trim().toLowerCase();
async function fingerprint(userId,leagueId,seasonId){
 const body=new TextEncoder().encode('lamina-workspace-note|'+userId+'|'+leagueId+'|'+seasonId);
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',body));
 return 'lamina-note-'+[...bytes.slice(0,20)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function noteContext(db,userId,email,leagueId) {
 const gate=await loadPilotLeague(db,userId,email,leagueId);
 if(gate.status!==200)return {status:gate.status,body:gate.body};
 const season=await db.prepare(`SELECT id AS seasonId,name AS seasonName
 FROM league_seasons WHERE league_id=? AND status='active'
 ORDER BY created_at DESC,id DESC LIMIT 1`).bind(leagueId).first();
 if(!season)return {status:409,body:{error:'An active league season is required to save notes'}};
 return {status:200,context:{userId,leagueId,seasonId:season.seasonId,seasonName:season.seasonName,
   id:await fingerprint(userId,leagueId,season.seasonId)}};
}
export async function loadGeneralNote(db,scope) {
 const row=await db.prepare(`SELECT content,updated_at AS updatedAt FROM match_prep_notes
 WHERE id=? AND user_id=? AND league_id=? AND season_id=?
 AND note_type='lamina_workspace' AND scope_key='general' LIMIT 1`)
 .bind(scope.id,scope.userId,scope.leagueId,scope.seasonId).first();
 return {leagueId:scope.leagueId,seasonId:scope.seasonId,seasonName:scope.seasonName,
  content:row?.content||'',updatedAt:row?.updatedAt||null,source:'cloudflare-d1',scope:'account-private'};
}
export async function saveGeneralNote(db,scope,content) {
 if(typeof content!=='string'||content.length>10000)throw Error('Invalid note length');
 // D1 enforces PRIMARY KEY id, so repeated and concurrent saves cannot create
 // duplicate logical general notes for the same account, league and season.
 await db.prepare(`INSERT INTO match_prep_notes
 (id,user_id,league_id,season_id,note_type,scope_key,content,week_key)
 VALUES (?,?,?,?,'lamina_workspace','general',?,'general')
 ON CONFLICT(id) DO UPDATE SET content=excluded.content,updated_at=CURRENT_TIMESTAMP
 WHERE match_prep_notes.user_id=excluded.user_id
 AND match_prep_notes.league_id=excluded.league_id
 AND match_prep_notes.season_id=excluded.season_id
 AND match_prep_notes.note_type='lamina_workspace'`)
 .bind(scope.id,scope.userId,scope.leagueId,scope.seasonId,content).run();
 return loadGeneralNote(db,scope);
}
export async function handlePilotPersonal(request,env,ctx,getSession){
 if(!['GET','PUT'].includes(request.method))return response(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return response(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return response(503,{error:'Personal notes unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/personal\/notes\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return response(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return response(503,{error:'Session verification unavailable'});}
 if(!session?.session?.id||!session.user?.id||!session.user?.email)return response(401,{error:'Sign in to the pilot first'});
 if (!(await authorizedPilotAccount(env,session.user)))return response(403,{error:'Outside pilot'});
 try{
  const result=await noteContext(env.AUTH_DB,session.user.id,session.user.email,match[1]);
  if(result.status!==200)return response(result.status,result.body);
  if(request.method==='GET')return response(200,await loadGeneralNote(env.AUTH_DB,result.context));
  if(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return response(403,{error:'Invalid request origin or content type'});
  const length=Number(request.headers.get('content-length'));
  if(Number.isFinite(length)&&length>12000)return response(413,{error:'Note too large'});
  let value;
  try{const raw=await request.text();if(raw.length>12000)return response(413,{error:'Note too large'});value=JSON.parse(raw);}
  catch{return response(400,{error:'Invalid JSON'});}
  if(!value||typeof value.content!=='string'||value.content.length>10000)
    return response(400,{error:'Content must be a string no longer than 10000 characters'});
  const scope=result.context;
  if(value.seasonId!==scope.seasonId)return response(409,{error:'Active season changed; refresh'});
  const write=await env.AUTH_DB.prepare(`INSERT INTO match_prep_notes(id,user_id,league_id,season_id,note_type,scope_key,content,week_key)
 SELECT ?,?,?,?,'lamina_workspace','general',?,'general'
 WHERE EXISTS(SELECT 1 FROM league_seasons s JOIN league_members m ON m.league_id=s.league_id AND m.user_id=? AND m.status='active' WHERE s.id=? AND s.league_id=? AND s.status='active')
 ON CONFLICT(id) DO UPDATE SET content=excluded.content,updated_at=CURRENT_TIMESTAMP WHERE match_prep_notes.user_id=excluded.user_id AND match_prep_notes.league_id=excluded.league_id AND match_prep_notes.season_id=excluded.season_id AND match_prep_notes.note_type='lamina_workspace' RETURNING id`).bind(scope.id,scope.userId,scope.leagueId,scope.seasonId,value.content,scope.userId,scope.seasonId,scope.leagueId).all();
  return write.results?.length===1?response(200,await loadGeneralNote(env.AUTH_DB,scope)):response(409,{error:'Membership or season changed'});
 }catch(e){
  console.warn('[Lamina personal] general notes request failed:',e?.message||'unknown');
  return response(503,{error:'Unable to access personal notes'});
 }
}
