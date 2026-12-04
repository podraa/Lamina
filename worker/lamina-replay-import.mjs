import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Replay ingestion: authoritative D1 parser registry + reviewed static parser
 * bytes, official Showdown JSON, explicit fixture and active season.
 * Never accept client-generated statistics or overwrite an existing replay.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {parsers} from './generated-parsers/index.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const ID=/^[a-z0-9][a-z0-9-]{4,179}$/i;
const canon=x=>String(x??'').trim().toLowerCase();
const userKey=x=>canon(x).replace(/[^a-z0-9]/g,'');
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
const MAX_BYTES=512*1024;
export function replayId(input){
 if(typeof input!=='string'||input.length>300)return null;
 let id=input.trim();
 if(id.startsWith('https://')){
   try{const u=new URL(id);if(u.origin!=='https://replay.pokemonshowdown.com'||u.username||u.password||u.search||u.hash)return null;id=u.pathname.slice(1);}catch{return null;}
 }
 return ID.test(id)&&!id.startsWith('__')?id.toLowerCase():null;
}
async function boundedText(response,limit){
 const length=Number(response.headers.get('content-length'));
 if(length>limit)throw Error('Replay exceeds size limit');
 const reader=response.body?.getReader();if(!reader)throw Error('Empty replay response');
 const decoder=new TextDecoder();let size=0,text='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>limit){await reader.cancel();throw Error('Replay exceeds size limit');}
   text+=decoder.decode(value,{stream:true});
  }
  return text+decoder.decode();
 }finally{reader.releaseLock();}
}
export async function fetchReplay(id,fetcher=fetch){
 if(!ID.test(id))throw Error('Invalid replay ID');
 const response=await fetcher('https://replay.pokemonshowdown.com/'+id+'.json',{redirect:'error',signal:AbortSignal.timeout(12000),headers:{accept:'application/json'}});
 if(!response.ok)throw Error('Showdown replay unavailable');
 const raw=JSON.parse(await boundedText(response,MAX_BYTES));
 if(!raw||typeof raw.log!=='string'||raw.log.length<20||raw.log.split('\n').length>10000||!raw.log.includes('|win|'))throw Error('Completed replay log required');
 if(raw.id&&canon(raw.id)!==id)throw Error('Replay ID mismatch');
 return raw;
}
async function activeParser(db){
 const row=await db.prepare("SELECT v.id,v.version_label AS version,v.sha256 AS sha,v.source_text AS source FROM replay_parser_active a JOIN replay_parser_versions v ON v.id=a.parser_id WHERE a.singleton=1 AND v.status='deployed'").bind().first();
 if(!row)return {status:'no_active_parser'};
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(row.source)))).map(x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==row.sha)return {status:'checksum_mismatch'};
 if(!Object.hasOwn(parsers,hash))return {status:'unsupported_active_checksum',version:row.version};
 return {status:'ready',id:row.id,version:row.version,sha:hash,parse:parsers[hash]};
}
async function context(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 if(!['commissioner','manager'].includes(access.body.league.role))return res(404,{error:'League management not available'});
 const season=await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 return res(200,{season,league:access.body.league});
}
export async function loadReplayImport(db,userId,email,leagueId,enabled){
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {season,league}=ctx.body;
 const parser=await activeParser(db);
 const fixture=season?projectPublishedFixtures(season.seasonData):{rounds:[]};
 return res(200,{league:{leagueId,leagueName:league.leagueName},season:season?{id:season.seasonId,name:season.seasonName}:null,
  parser:{status:parser.status,version:parser.version||null},writesEnabled:!!enabled,writeAvailable:!!(enabled&&season&&parser.status==='ready'),
  matches:fixture.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})))});
}
const aliasSql=String.raw`SELECT a.id AS aliasId,a.showdown_username AS username,f.id AS franchiseId,f.name AS franchiseName
 FROM showdown_account_aliases a
 JOIN franchise_assignments fa ON fa.league_id=a.league_id AND fa.user_id=a.user_id AND fa.status='active'
 JOIN franchises f ON f.league_id=fa.league_id AND f.id=fa.franchise_id AND f.status='active'
 JOIN league_members lm ON lm.league_id=a.league_id AND lm.user_id=a.user_id AND lm.status='active'
 JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=? AND sm.status='participating'
 WHERE a.league_id=?`;
export async function importReplay(db,userId,email,leagueId,payload,fetcher=fetch){
 const id=replayId(payload?.replay);
 if(!id||typeof payload?.week!=='string'||typeof payload?.home!=='string'||typeof payload?.away!=='string')return res(400,{error:'Replay ID and published fixture required'});
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {season}=ctx.body;
 if(!season||season.seasonId!==payload.seasonId)return res(409,{error:'Active season changed; refresh'});
 const fixture=projectPublishedFixtures(season.seasonData);
 const matches=fixture.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week}))).filter(m=>m.week===payload.week&&m.home===payload.home&&m.away===payload.away);
 if(matches.length!==1)return res(404,{error:'Unique published fixture required'});
 const match=matches[0];
 const parser=await activeParser(db);
 if(parser.status!=='ready')return res(423,{error:'Active parser unavailable: '+parser.status});
 const existing=await db.prepare("SELECT 1 AS found FROM league_replays WHERE league_id=? AND replay_id=? UNION ALL SELECT 1 FROM replays WHERE league_id=? AND replay_id=? LIMIT 1").bind(leagueId,id,leagueId,id).first();
 if(existing)return res(409,{error:'Replay already exists in this league; no overwrite performed'});
 let parsed;
 try{
  const raw=await fetchReplay(id,fetcher);
  parsed=parser.parse(raw,id);
 }catch{return res(422,{error:'Replay could not be fetched or parsed by the active parser'});}
 if(!parsed?.players?.p1||!parsed?.players?.p2||!parsed?.mons||!parsed?.luck||!parsed?.winner||!['p1','p2'].some(side=>userKey(parsed.players[side])===userKey(parsed.winner)))return res(422,{error:'Incomplete parsed replay'});
 const aliases=(await db.prepare(aliasSql+' LIMIT 501').bind(season.seasonId,leagueId).all()).results||[];
 if(aliases.length>500)return res(409,{error:'Alias directory exceeds verification limit'});
 const resolve=name=>{const rows=aliases.filter(a=>userKey(a.username)===userKey(name));return rows.length===1?rows[0]:null;};
 const p1=resolve(parsed.players.p1),p2=resolve(parsed.players.p2);
 if(!p1||!p2||p1.franchiseId===p2.franchiseId||![match.home,match.away].includes(p1.franchiseName)||![match.home,match.away].includes(p2.franchiseName)||p1.franchiseName===p2.franchiseName)return res(409,{error:'Replay players do not resolve uniquely to both participating fixture franchises'});
 const record=JSON.stringify({...parsed,id,week:match.week,parserVersionLabel:parser.version,parserSourceSha256:parser.sha});
 if(new TextEncoder().encode(record).length>MAX_BYTES)return res(413,{error:'Parsed replay exceeds storage limit'});
 // All authoritative state is rechecked in the INSERT, including the active
 // parser, season snapshot, manager membership and both alias assignments.
 const sql=String.raw`
 INSERT INTO league_replays(league_id,replay_id,replay_data,season_id)
 SELECT s.league_id,?,?,s.id FROM league_seasons s
 WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=?
 AND EXISTS(SELECT 1 FROM league_members lm WHERE lm.league_id=s.league_id AND lm.user_id=? AND lm.status='active' AND lm.role IN ('commissioner','manager'))
 AND EXISTS(SELECT 1 FROM replay_parser_active a JOIN replay_parser_versions v ON v.id=a.parser_id WHERE a.singleton=1 AND v.id=? AND v.sha256=? AND v.status='deployed')
 AND NOT EXISTS(SELECT 1 FROM replays r WHERE r.league_id=s.league_id AND r.replay_id=?)
 AND EXISTS(SELECT 1 FROM (${aliasSql}) x WHERE x.aliasId=? AND x.username=? AND x.franchiseId=? AND x.franchiseName=?)
 AND EXISTS(SELECT 1 FROM (${aliasSql}) x WHERE x.aliasId=? AND x.username=? AND x.franchiseId=? AND x.franchiseName=?)
 ON CONFLICT(league_id,replay_id) DO NOTHING`;
 const args=[id,record,leagueId,season.seasonId,season.seasonData,userId,parser.id,parser.sha,id];
 for(const p of [p1,p2])args.push(season.seasonId,leagueId,p.aliasId,p.username,p.franchiseId,p.franchiseName);
 const out=await db.prepare(sql).bind(...args).run();
 return changed(out)===1?res(201,{saved:true,replayId:id,seasonId:season.seasonId,parserVersion:parser.version}):res(409,{error:'Replay already exists or league, season, parser or alias changed'});
}
// Independent staging replay gate. Explicit false is an emergency stop even
// when the broader write pilot is enabled. All session/role/fixture checks remain.
export function replayWritesEnabled(env){
 if(env.LAMINA_REPLAY_IMPORT_ENABLED==='false')return false;
 return env.LAMINA_REPLAY_IMPORT_ENABLED==='true'||env.LAMINA_WRITE_PILOT_ENABLED==='true';
}
export async function handleReplayImport(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const leagueId=new URL(request.url).pathname.split('/').pop();
 if(!UUID.test(leagueId))return reply(400,{error:'Invalid league identifier'});
 const enabled=replayWritesEnabled(env);
 if(request.method==='POST'&&!enabled)return reply(423,{error:'Replay import writes disabled'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL)return reply(503,{error:'Replay import unavailable'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
 if (!(await authorizedPilotAccount(env,user)))return reply(403,{error:'Outside pilot'});
 try{
  let result;
  if(request.method==='GET')result=await loadReplayImport(env.AUTH_DB,user.id,user.email,leagueId,enabled);
  else{
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   let body;try{body=JSON.parse(await boundedText(request,2000));}catch{return reply(400,{error:'Invalid or oversized request'});}
   result=await importReplay(env.AUTH_DB,user.id,user.email,leagueId,body);
  }
  return reply(result.status,result.body);
 }catch(e){console.warn('[Lamina replay import]',e?.message||'unknown');return reply(503,{error:'Replay import unavailable'});}
}
