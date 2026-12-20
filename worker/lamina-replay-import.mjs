import {captureUtility} from './lamina-utility-projection.mjs';
import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
import {readReplayIndex,fixtureReplayRows} from './lamina-replay-index.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Replay ingestion: authoritative D1 parser registry + reviewed static parser
 * bytes, official Showdown JSON, automatic fixture attribution and active season.
 * Never accept client-generated statistics or overwrite an existing replay.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {resolveMissingAliases} from './lamina-showdown-mapper.mjs';
import {parsers} from './generated-parsers/index.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const ID=/^[a-z0-9][a-z0-9-]{4,179}$/i;
const canon=x=>String(x??'').trim().toLowerCase();
const userKey=x=>canon(x).replace(/[^a-z0-9]/g,'');
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
const MAX_BYTES=512*1024;
function serializeWithUtility(record,evidence){
 const full=JSON.stringify({...record,utilityEvidence:evidence});
 if(new TextEncoder().encode(full).length<=MAX_BYTES)return full;
 const {utilityEvidence:discarded,...original}=record;return JSON.stringify(original);
}
export function replayId(input){
 if(typeof input!=='string'||input.length>300)return null;
 let id=input.trim();
 if(id.startsWith('https://')){
   try{const u=new URL(id);if(u.origin!=='https://replay.pokemonshowdown.com'||u.username||u.password||u.search||u.hash)return null;id=u.pathname.slice(1);}catch{return null;}
 }
 return ID.test(id)&&!id.startsWith('__')?id.toLowerCase():null;
}
// Showdown's private link is <base id>-<31-character password>pw.
// Its JSON endpoint validates the password but returns the base database id.
// Keep the entire link id for fetching, saving and replay viewing.
function replayIdentity(id){
 const m=id.match(/^(.+-[0-9]+)-([a-z0-9]{31})pw$/i);
 return m?{base:m[1],password:m[2]}:{base:id,password:null};
}
class ReplayFetchError extends Error{
 constructor(code,message,retryable=false){super(message);this.code=code;this.retryable=retryable;}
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
 let response;
 try{response=await fetcher('https://replay.pokemonshowdown.com/'+id+'.json',{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{accept:'application/json'}});}
 catch(e){throw new ReplayFetchError('FETCH_FAILED',e?.name==='TimeoutError'||e?.name==='AbortError'?'Showdown request timed out. Retry the same link.':'Could not connect to Showdown. Retry the same link.',true);}
 // Manual mode works on older Workers compatibility dates. Never follow redirects.
 if(response.status>=300&&response.status<400)throw new ReplayFetchError('REDIRECT_BLOCKED','Showdown returned a redirect instead of replay JSON.');
 if(!response.ok)throw new ReplayFetchError('HTTP_ERROR',response.status===404?'Showdown could not find this replay or its private link is incorrect (404).':'Showdown returned HTTP '+response.status+'. Retry when available.',response.status===429||response.status>=500);
 let raw;
 try{raw=JSON.parse(await boundedText(response,MAX_BYTES));}catch(e){throw new ReplayFetchError('INVALID_RESPONSE',e?.message==='Replay exceeds size limit'?'Replay exceeds the import size limit.':'Showdown did not return valid replay JSON.');}
 if(!raw||typeof raw.log!=='string'||raw.log.length<20||raw.log.split('\n').length>10000||!raw.log.includes('|win|'))throw new ReplayFetchError('INCOMPLETE_LOG','Showdown did not return a completed battle log.');
 const identity=replayIdentity(id),returned=canon(raw.id);
 if(returned&&returned!==id&&returned!==identity.base)throw new ReplayFetchError('ID_MISMATCH','Showdown returned a different battle ID.');
 if(raw.password!=null&&raw.password!==''&&(!identity.password||raw.password!==identity.password))throw new ReplayFetchError('PASSWORD_MISMATCH','Showdown returned a different private replay credential.');
 // Never pass a separate credential to the parser or persist raw response fields.
 const {password,...safe}=raw;
 return safe;
}
export async function activeParser(db){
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
 if(!isLeagueAdminRole(access.body.league.role))return res(404,{error:'League management not available'});
 const season=await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 return res(200,{season,league:access.body.league});
}
export function validStartDate(x){
 return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>='2000-01-01'&&x<='2100-12-31'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
}
function startDate(season){try{const s=JSON.parse(season?.seasonData||'{}').settings;return validStartDate(s?.seasonStartDate)?s.seasonStartDate:null;}catch{return null;}}
export async function saveSeasonStart(db,userId,email,leagueId,payload){
 if(!validStartDate(payload.startDate))return res(400,{error:'Enter a valid season start date'});
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {season}=ctx.body;
 if(!season||season.seasonId!==payload.seasonId||startDate(season)!==payload.previousStartDate)return res(409,{error:'Season or start date changed; refresh'});
 let data;try{data=JSON.parse(season.seasonData);}catch{return res(409,{error:'Invalid season data'});}
 if(!data?.settings||typeof data.settings!=='object'||Array.isArray(data.settings))return res(409,{error:'Season settings unavailable'});
 const token=crypto.randomUUID();data.settings.seasonStartDate=payload.startDate;data.settings.seasonCalendarRevision=token;
 const out=await db.batch([
 db.prepare("UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))").bind(JSON.stringify(data),leagueId,season.seasonId,season.seasonData,userId),
 db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'season_start_date','Season start date updated',?,league_id FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.seasonCalendarRevision')=?").bind(userId,JSON.stringify({seasonId:season.seasonId,startDate:payload.startDate,previousStartDate:payload.previousStartDate}),leagueId,season.seasonId,token)
 ]);
 return changed(out[0])===1&&changed(out[1])===1?res(200,{saved:true,startDate:payload.startDate}):res(409,{error:'Season calendar change not confirmed; refresh'});
}
export async function loadReplayImport(db,userId,email,leagueId,enabled){
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {season,league}=ctx.body;
 const parser=await activeParser(db);
 const fixture=season?projectPublishedFixtures(season.seasonData):{rounds:[]};
 const replayIndex=season?await existingSeasonResults(db,leagueId,season.seasonId):null;
 return res(200,{league:{leagueId,leagueName:league.leagueName},season:season?{id:season.seasonId,name:season.seasonName}:null,
  parser:{status:parser.status,version:parser.version||null,sha:parser.sha||null},writesEnabled:!!enabled,writeAvailable:!!(enabled&&season&&parser.status==='ready'),
  replayAdminAvailable:!!(enabled&&season&&replayIndex),replayWeeks:(replayIndex?.rows||[]).filter(x=>!x.replayId.startsWith('__')).map(x=>({replayId:x.replayId,week:x.week??null,weekOverride:!!x.weekOverride,p1:x.p1,p2:x.p2})),startDate:startDate(season),calendarWriteAvailable:!!(enabled&&season),autoMatch:true,matches:fixture.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})))});
}
const aliasSql=String.raw`SELECT a.id AS aliasId,a.showdown_username AS username,f.id AS franchiseId,f.name AS franchiseName
 FROM showdown_account_aliases a
 JOIN franchise_assignments fa ON fa.league_id=a.league_id AND fa.user_id=a.user_id AND fa.status='active'
 JOIN franchises f ON f.league_id=fa.league_id AND f.id=fa.franchise_id AND f.status='active'
 JOIN league_members lm ON lm.league_id=a.league_id AND lm.user_id=a.user_id AND lm.status='active'
 JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=? AND sm.status='participating'
 WHERE a.league_id=?`;
const weekKey=x=>{const v=canon(x),m=v.match(/^(?:week\s*)?([0-9]{1,3})$/);return m?String(Number(m[1])):v;};
const pair=(a,b)=>JSON.stringify([canon(a),canon(b)].sort());
const stamp=x=>{if(x==null||x==='')return NaN;const n=Number(x);return Number.isFinite(n)?(n<1e12?n*1000:n):Date.parse(x);};
function monday(x){const d=new Date(x);if(!Number.isFinite(d.getTime()))return NaN;d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.getTime();}
const WEEK=7*86400000;
export function resolveImportFixture(matches,p1,p2,parsed,settings,previous=[],override=null){
 const candidates=matches.filter(m=>pair(m.home,m.away)===pair(p1,p2));
 if(!candidates.length)return {error:'These franchises have no published fixture in the selected season'};
 if(override){const selected=candidates.filter(m=>weekKey(m.week)===weekKey(override));return selected.length===1?{match:selected[0]}:{error:'Selected week does not identify a unique fixture',candidates};}
 if(validStartDate(settings?.seasonStartDate)){
   const n=Math.floor((stamp(parsed.uploadtime)-Date.parse(settings.seasonStartDate+'T00:00:00Z'))/WEEK)+1;
   const selected=candidates.filter(m=>weekKey(m.week)===String(n));
   if(Number.isFinite(n)&&n>0&&selected.length===1)return {match:selected[0]};
   return {error:Number.isFinite(n)?(n<1?'Replay predates season start. Confirm fixture week.':'Replay date indicates Week '+n+'. Confirm fixture week.'):'Replay timestamp missing. Confirm fixture week.',candidates};
 }
 if(candidates.length===1)return {match:candidates[0]};
 let start=monday(stamp(settings?.weekStartDate));
 if(!Number.isFinite(start)){
   const anchors=new Set(previous.filter(r=>!r.weekOverride&&/^[1-9]\d*$/.test(weekKey(r.week))&&Number.isFinite(stamp(r.uploadtime))).map(r=>monday(stamp(r.uploadtime))-(Number(weekKey(r.week))-1)*WEEK));
   if(anchors.size===1)start=[...anchors][0];
 }
 const n=Math.floor((monday(stamp(parsed.uploadtime))-start)/WEEK)+1;
 if(Number.isFinite(n)&&n>0){const selected=candidates.filter(m=>weekKey(m.week)===String(n));if(selected.length===1)return {match:selected[0]};}
 return {error:'These franchises meet more than once. Choose the correct week.',candidates};
}
async function existingSeasonResults(db,leagueId,seasonId){
 const index=await readReplayIndex(db,leagueId,seasonId);
 if(index.truncated)return null;
 return {rows:fixtureReplayRows(index),primaryCount:index.primaryCount,legacyCount:index.legacyCount,conflictCount:index.conflictIds.length};
}
export async function importReplay(db,userId,email,leagueId,payload,fetcher=fetch,autoMapping=true){
 const id=replayId(payload?.replay);
 if(!id||typeof payload?.seasonId!=='string'||(payload.week!=null&&(typeof payload.week!=='string'||payload.week.length>80)))return res(400,{error:'Valid Showdown replay link and active season required'});
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {season}=ctx.body;
 if(!season||season.seasonId!==payload.seasonId)return res(409,{error:'Active season changed; refresh'});
 const fixture=projectPublishedFixtures(season.seasonData);
 const matches=fixture.rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})));
 const parser=await activeParser(db);
 if(parser.status!=='ready')return res(423,{error:'Active parser unavailable: '+parser.status});
 const existing=await db.prepare("SELECT season_id AS seasonId FROM league_replays WHERE league_id=? AND replay_id=? UNION ALL SELECT season_id FROM replays WHERE league_id=? AND replay_id=?").bind(leagueId,id,leagueId,id).all();
 if(existing.results?.length){
  if(existing.results.every(r=>r.seasonId===season.seasonId))return res(200,{saved:false,alreadyPresent:true,replayId:id,seasonId:season.seasonId});
  return res(409,{error:'Replay already exists in this league outside the active season; no overwrite performed'});
 }
 let raw,parsed;
 try{raw=await fetchReplay(id,fetcher);}
 catch(e){return res(422,{error:e instanceof ReplayFetchError?e.message:'Showdown replay could not be retrieved.',code:e instanceof ReplayFetchError?e.code:'FETCH_FAILED'});}
 try{
  parsed=parser.parse(raw,id);
  if(parsed&&typeof parsed==='object'){parsed.uploadtime=raw.uploadtime??parsed.uploadtime??null;parsed.processedAt=Date.now();}
 }catch{return res(422,{error:'The replay was retrieved, but active parser '+parser.version+' could not process its battle log.',code:'PARSER_FAILED'});}
 if(!parsed?.players?.p1||!parsed?.players?.p2||!parsed?.mons||!parsed?.luck||!parsed?.winner||!['p1','p2'].some(side=>userKey(parsed.players[side])===userKey(parsed.winner)))return res(422,{error:'Incomplete parsed replay'});
 let aliases=(await db.prepare(aliasSql+' LIMIT 501').bind(season.seasonId,leagueId).all()).results||[];
 if(aliases.length>500)return res(409,{error:'Alias directory exceeds verification limit'});
 const resolve=name=>{const rows=aliases.filter(a=>userKey(a.username)===userKey(name));return rows.length&&rows.every(a=>a.franchiseId===rows[0].franchiseId&&a.franchiseName===rows[0].franchiseName)?rows[0]:null;};
 let p1=resolve(parsed.players.p1),p2=resolve(parsed.players.p2);
 if((!p1||!p2)&&!autoMapping)return res(409,{code:'MAPPING_REQUIRED',error:'Showdown aliases or participation require review; automatic mapping is disabled',mappingIssues:[]});
 if(!p1||!p2){const mapping=await resolveMissingAliases(db,userId,email,leagueId,parsed);aliases=(await db.prepare(aliasSql+' LIMIT 501').bind(season.seasonId,leagueId).all()).results||[];
 if(aliases.length>500)return res(409,{error:'Alias directory exceeds verification limit'});
 p1=resolve(parsed.players.p1);p2=resolve(parsed.players.p2);
 if(!p1||!p2)return res(409,{code:'MAPPING_REQUIRED',error:mapping.error||'Showdown accounts need mapping or participation repair: '+[parsed.players.p1,parsed.players.p2].join(' vs '),mappingIssues:mapping.issues});}
 if(p1.franchiseId===p2.franchiseId||p1.franchiseName===p2.franchiseName)return res(409,{code:'MAPPING_REQUIRED',error:'Both players map to the same franchise. Review saved aliases.',mappingIssues:[{username:parsed.players.p1,status:'conflict'},{username:parsed.players.p2,status:'conflict'}]});
 const previous=await existingSeasonResults(db,leagueId,season.seasonId);
 if(!previous)return res(409,{error:'Season replay index exceeds verification limit'});
 if(previous.conflictCount)return res(409,{error:'Replay stores disagree; reconcile before importing'});
 let settings;try{settings=JSON.parse(season.seasonData).settings;}catch{return res(409,{error:'Season settings unavailable'});}
 const resolved=resolveImportFixture(matches,p1.franchiseName,p2.franchiseName,parsed,settings,previous.rows,payload.week??null);
 if(!resolved.match)return res(409,{error:resolved.error,...(resolved.candidates?{candidates:resolved.candidates}: {})});
 const match=resolved.match;
 if((payload.home!=null&&payload.home!==match.home)||(payload.away!=null&&payload.away!==match.away))return res(409,{error:'Replay players do not match the supplied fixture'});
 if(previous.rows.some(r=>weekKey(r.week)===weekKey(match.week)&&r.p1&&r.p2&&pair(resolve(r.p1)?.franchiseName,resolve(r.p2)?.franchiseName)===pair(match.home,match.away)))return res(409,{error:'This fixture already has a replay. Review the existing result before importing a replacement.'});
 const record=serializeWithUtility({...parsed,id,week:match.week,weekOverride:payload.week!=null,parserVersionLabel:parser.version,parserSourceSha256:parser.sha},captureUtility(raw));
 if(new TextEncoder().encode(record).length>MAX_BYTES)return res(413,{error:'Parsed replay exceeds storage limit'});
 // All authoritative state is rechecked in the INSERT, including the active
 // parser, season snapshot, manager membership and both alias assignments.
 const sql=String.raw`
 INSERT INTO league_replays(league_id,replay_id,replay_data,season_id)
 SELECT s.league_id,?,?,s.id FROM league_seasons s
 WHERE s.league_id=? AND s.id=? AND s.status='active' AND s.data=?
 AND EXISTS(SELECT 1 FROM league_members lm WHERE lm.league_id=s.league_id AND lm.user_id=? AND lm.status='active' AND lm.role IN ('owner','admin','commissioner','manager'))
 AND EXISTS(SELECT 1 FROM replay_parser_active a JOIN replay_parser_versions v ON v.id=a.parser_id WHERE a.singleton=1 AND v.id=? AND v.sha256=? AND v.status='deployed')
 AND NOT EXISTS(SELECT 1 FROM replays r WHERE r.league_id=s.league_id AND r.replay_id=?)
 AND (SELECT COUNT(*) FROM league_replays r WHERE r.league_id=s.league_id AND r.season_id=s.id)=?
 AND (SELECT COUNT(*) FROM replays r WHERE r.league_id=s.league_id AND r.season_id=s.id)=?
 AND (SELECT COUNT(*) FROM (${aliasSql}) x)=?
 AND NOT EXISTS(SELECT json_array(x.aliasId,x.username,x.franchiseId,x.franchiseName) FROM (${aliasSql}) x EXCEPT SELECT value FROM json_each(?))
 AND EXISTS(SELECT 1 FROM (${aliasSql}) x WHERE x.aliasId=? AND x.username=? AND x.franchiseId=? AND x.franchiseName=?)
 AND EXISTS(SELECT 1 FROM (${aliasSql}) x WHERE x.aliasId=? AND x.username=? AND x.franchiseId=? AND x.franchiseName=?)
 ON CONFLICT(league_id,replay_id) DO NOTHING`;
 const args=[id,record,leagueId,season.seasonId,season.seasonData,userId,parser.id,parser.sha,id,previous.primaryCount,previous.legacyCount,season.seasonId,leagueId,aliases.length,season.seasonId,leagueId,JSON.stringify(aliases.map(a=>[a.aliasId,a.username,a.franchiseId,a.franchiseName]))];
 for(const p of [p1,p2])args.push(season.seasonId,leagueId,p.aliasId,p.username,p.franchiseId,p.franchiseName);
 // Verify the exact committed record within the same D1 transaction rather
 // than relying on changes metadata, which may include auxiliary writes.
 const [,proof]=await db.batch([db.prepare(sql).bind(...args),db.prepare("SELECT COUNT(*) AS verified FROM league_replays WHERE league_id=? AND season_id=? AND replay_id=? AND replay_data=?").bind(leagueId,season.seasonId,id,record)]);
 return Number(proof?.results?.[0]?.verified)===1?res(201,{saved:true,replayId:id,seasonId:season.seasonId,parserVersion:parser.version,week:match.week,home:match.home,away:match.away}):res(409,{code:'REPLAY_WRITE_CONFLICT',error:'Replay was not confirmed. The replay, season, parser or alias changed; refresh before retrying.'});
}

/** Change metadata only, or delete one replay identity, across both season stores.
 * The season revision serialises this action with fixture edits and imports.
 * Preserve parser data and MVP votes; no automatic replay reprocessing. */
export async function manageReplay(db,userId,email,leagueId,payload,fetcher=fetch,loadRaw=null,expectedOriginals=null){
 const id=replayId(payload?.replayId),action=payload?.action;
 if(action==='validate-replay')return res(410,{error:'Parser testing has moved to Site Admin'});
 if(!id||!['set-replay-week','delete-replay','reprocess-replay'].includes(action))return res(400,{error:'Invalid replay action'});
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 const {season}=ctx.body;
 if(!season||season.seasonId!==payload.seasonId)return res(409,{error:'Active season changed; refresh'});
 const stores=['league_replays','replays'];
 const rows=await Promise.all(stores.map(t=>db.prepare('SELECT replay_data AS data FROM '+t+' WHERE league_id=? AND season_id=? AND replay_id=?').bind(leagueId,season.seasonId,id).all()));
 if(rows.some(x=>x.results.length>1))return res(409,{error:'Duplicate replay storage requires reconciliation'});
 const originals=rows.map(x=>x.results[0]?.data??null);
 if(expectedOriginals&&originals.some((value,i)=>value!==expectedOriginals[i]))return res(409,{code:'REPLAY_WRITE_CONFLICT',error:'Replay changed during batch retrieval; refresh before retrying'});
 const parsed=originals.map(x=>{try{return JSON.parse(x)}catch{return null}});
 const current=parsed.find(x=>x?.players?.p1&&x?.players?.p2)||parsed.find(Boolean);
 if(!current)return res(404,{error:'Replay not found in this season'});
 if((current.week??null)!==(payload.previousWeek??null)||!!current.weekOverride!==!!payload.previousOverride)return res(409,{error:'Replay week changed; refresh'});
 const same=(a,b)=>!!userKey(a?.players?.p1)&&!!userKey(a?.players?.p2)&&!!userKey(a?.winner)&&userKey(a.players.p1)===userKey(b?.players?.p1)&&userKey(a.players.p2)===userKey(b?.players?.p2)&&userKey(a.winner)===userKey(b?.winner);
 let target=null,manual=false,aliases=[],previous=null,reprocessed=null,parser=null;
 if(action==='reprocess-replay'){
  if(payload.confirm!==true)return res(400,{error:'Confirm replay reprocessing'});
  parser=await activeParser(db);
  if(parser.status!=='ready'||parser.sha!==payload.parserSha)return res(409,{error:'Active parser changed or unavailable; refresh'});
  if(parsed.some((x,i)=>originals[i]!==null&&(!x||!same(current,x)||(x.week??null)!==(current.week??null)||!!x.weekOverride!==!!current.weekOverride)))return res(409,{error:'Replay stores disagree; reconcile before reprocessing'});
  let raw,next;
  try{raw=await (loadRaw?loadRaw(id):fetchReplay(id,fetcher));next=parser.parse(raw,id);}catch(e){return res(422,{error:e instanceof ReplayFetchError?e.message:'Active parser could not reprocess this replay. Original data retained.'});}
  if(!next?.mons||!next?.luck||!same(current,next))return res(409,{error:'Replay participants or winner changed; original data retained'});
  const utility=captureUtility(raw);
  reprocessed=parsed.map(x=>x?serializeWithUtility({...x,...next,id,uploadtime:x.uploadtime??raw.uploadtime??next.uploadtime??null,processedAt:Date.now(),week:x.week??null,weekOverride:!!x.weekOverride,parserVersionLabel:parser.version,parserSourceSha256:parser.sha},utility):null);
  if(reprocessed.some(x=>x&&new TextEncoder().encode(x).length>MAX_BYTES))return res(413,{error:'Reprocessed replay exceeds storage limit'});
 }
 if(action==='set-replay-week'){
  if(!current.players?.p1||!current.players?.p2)return res(409,{error:'Replay players unavailable'});
  if(parsed.some(x=>x&&(x.week??null)!==(current.week??null)&&x.players))return res(409,{error:'Replay stores disagree; reconcile before changing week'});
  const matches=projectPublishedFixtures(season.seasonData).rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week})));
  aliases=(await db.prepare(aliasSql+' LIMIT 501').bind(season.seasonId,leagueId).all()).results||[];
  if(aliases.length>500)return res(409,{error:'Alias directory exceeds verification limit'});
  const resolve=name=>{const a=aliases.filter(x=>userKey(x.username)===userKey(name));return a.length&&a.every(x=>x.franchiseId===a[0].franchiseId)?a[0].franchiseName:null;};
  const p1=resolve(current.players.p1),p2=resolve(current.players.p2);
  if(!p1||!p2||p1===p2)return res(409,{error:'Resolve Showdown account mappings before adjusting week'});
  previous=await existingSeasonResults(db,leagueId,season.seasonId);if(!previous)return res(409,{error:'Replay index too large'});
  if(previous.conflictCount)return res(409,{error:'Replay stores disagree; reconcile before changing week'});
  const others=previous.rows.filter(x=>x.replayId!==id);
  const settings=JSON.parse(season.seasonData).settings;
  manual=payload.auto!==true;
  if(manual&&(typeof payload.week!=='string'||!payload.week.trim()||payload.week.length>80))return res(400,{error:'Select a fixture week'});
  const result=resolveImportFixture(matches,p1,p2,current,settings,others,manual?payload.week:null);
  if(!result.match)return res(409,{error:result.error});
  target=result.match.week;
  if(others.some(x=>weekKey(x.week)===weekKey(target)&&pair(resolve(x.p1),resolve(x.p2))===pair(p1,p2)))return res(409,{error:'Target fixture already has a replay'});
 }
 // Explicitly construct the revision in the validated JSON object; never
 // depend on json_set creating a nested path through a non-object value.
 let seasonData;try{seasonData=JSON.parse(season.seasonData);}catch{return res(409,{code:'SEASON_SETTINGS_INVALID',error:'Season data is not valid JSON; repair season settings before retrying'});}
 if(!seasonData||typeof seasonData!=='object'||Array.isArray(seasonData)||!seasonData.settings||typeof seasonData.settings!=='object'||Array.isArray(seasonData.settings))return res(409,{code:'SEASON_SETTINGS_INVALID',error:'Season settings are not an object; repair season settings before retrying'});
 const token=crypto.randomUUID();seasonData.settings.replayAdminRevision=token;
 const args=[JSON.stringify(seasonData),leagueId,season.seasonId,season.seasonData,userId];
 let sql="UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))";
 for(let i=0;i<stores.length;i++){
  const t=stores[i];
  if(originals[i]===null){sql+=" AND NOT EXISTS(SELECT 1 FROM "+t+" r WHERE r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id AND r.replay_id=?)";args.push(id);}
  else {sql+=" AND EXISTS(SELECT 1 FROM "+t+" r WHERE r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id AND r.replay_id=? AND r.replay_data=?)";args.push(id,originals[i]);}
 }
 if(parser){sql+=" AND EXISTS(SELECT 1 FROM replay_parser_active a JOIN replay_parser_versions v ON v.id=a.parser_id WHERE a.singleton=1 AND v.id=? AND v.sha256=? AND v.status='deployed')";args.push(parser.id,parser.sha);}
 if(previous){
  sql+=" AND (SELECT COUNT(*) FROM league_replays r WHERE r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id)=? AND (SELECT COUNT(*) FROM replays r WHERE r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id)=? AND (SELECT COUNT(*) FROM ("+aliasSql+") x)=? AND NOT EXISTS(SELECT json_array(x.aliasId,x.username,x.franchiseId,x.franchiseName) FROM ("+aliasSql+") x EXCEPT SELECT value FROM json_each(?))";
  args.push(previous.primaryCount,previous.legacyCount,season.seasonId,leagueId,aliases.length,season.seasonId,leagueId,JSON.stringify(aliases.map(a=>[a.aliasId,a.username,a.franchiseId,a.franchiseName])));
 }
 // Check the same compare-and-swap predicate inside the atomic batch.
 const predicate=sql.slice(sql.indexOf(' WHERE ')+7);
 const commands=[db.prepare('SELECT COUNT(*) AS matched FROM league_seasons WHERE '+predicate).bind(...args.slice(1)),db.prepare(sql).bind(...args)];
 const gate=" AND EXISTS(SELECT 1 FROM league_seasons s WHERE s.id=? AND s.league_id=? AND json_extract(s.data,'$.settings.replayAdminRevision')=?)";
 for(let i=0;i<stores.length;i++)if(originals[i]!==null){
  const t=stores[i],where=" WHERE league_id=? AND season_id=? AND replay_id=?"+gate,bind=[leagueId,season.seasonId,id,season.seasonId,leagueId,token];
  if(action==='delete-replay')commands.push(db.prepare('DELETE FROM '+t+where).bind(...bind));
  else if(reprocessed)commands.push(db.prepare('UPDATE '+t+' SET replay_data=?'+where).bind(reprocessed[i],...bind));
  else commands.push(db.prepare("UPDATE "+t+" SET replay_data=json_set(replay_data,'$.week',?,'$.weekOverride',json(?))"+where).bind(target,JSON.stringify(manual),...bind));
 }
 commands.push(db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,?,?,?,league_id FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.replayAdminRevision')=?").bind(userId,action==='delete-replay'?'delete_replay':reprocessed?'reprocess_replay':'set_replay_week',action==='delete-replay'?'Replay removed':reprocessed?'Replay reprocessed':'Replay week updated',JSON.stringify({revision:token,seasonId:season.seasonId,replayId:id,previousWeek:current.week??null,week:reprocessed?current.week??null:target,weekOverride:reprocessed?!!current.weekOverride:manual,...(parser?{previousParser:current.parserVersionLabel??null,parserVersion:parser.version,parserSha:parser.sha}:{})}),leagueId,season.seasonId,token));
 // Verify committed intent using rows, not D1's approximate change metadata.
 // The read is in the same transaction, so another request cannot race it.
 const checks=[ "EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.replayAdminRevision')=?)" ];
 const verifyArgs=[leagueId,season.seasonId,token];
 for(let i=0;i<stores.length;i++){
  const scope=' FROM '+stores[i]+' WHERE league_id=? AND season_id=? AND replay_id=?';
  if(action==='delete-replay'||originals[i]===null){checks.push('NOT EXISTS(SELECT 1'+scope+')');verifyArgs.push(leagueId,season.seasonId,id);}
  else if(reprocessed){checks.push('(SELECT COUNT(*)'+scope+' AND replay_data=?)=1');verifyArgs.push(leagueId,season.seasonId,id,reprocessed[i]);}
  else{checks.push("(SELECT COUNT(*)"+scope+" AND replay_data=json_set(?,'$.week',?,'$.weekOverride',json(?)))=1");verifyArgs.push(leagueId,season.seasonId,id,originals[i],target,JSON.stringify(manual));}
 }
 checks.push("EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?)");verifyArgs.push(leagueId,userId,token);
 commands.push(db.prepare('SELECT CASE WHEN '+checks.join(' AND ')+' THEN 1 ELSE 0 END AS verified').bind(...verifyArgs));
 const out=await db.batch(commands);
 const matched=Number(out[0]?.results?.[0]?.matched),verified=Number(out.at(-1)?.results?.[0]?.verified);
 if(verified===1)return res(200,{saved:true,deleted:action==='delete-replay',reprocessed:!!reprocessed,parserVersion:parser?.version??null,week:reprocessed?current.week??null:target,weekOverride:reprocessed?!!current.weekOverride:manual});
 if(matched===0)return res(409,{code:'REPLAY_WRITE_CONFLICT',error:'Replay save guard rejected: season, replay contents, permissions or active parser changed before save. Refresh and retry one replay.'});
 return res(409,{code:'REPLAY_WRITE_UNVERIFIED',error:'Replay write could not be verified. Refresh and inspect the saved parser version before retrying.'});
}

// Bulk reprocessing only pipelines authenticated, scoped Showdown retrieval.
// Writes remain serial and each runs the original compare-and-swap and audit
// checks. A conflicting season, parser or replay stops the rest of the batch.
export async function reprocessReplayBatch(db,userId,email,leagueId,payload,fetcher=fetch){
 const rows=payload?.items;
 if(payload?.confirm!==true||typeof payload.seasonId!=='string'||typeof payload.parserSha!=='string'||!Array.isArray(rows)||!rows.length||rows.length>3)return res(400,{error:'Select 1 to 3 replays and confirm reprocessing'});
 const ids=rows.map(x=>replayId(x?.replayId));
 if(ids.some((id,i)=>!id||id!==rows[i].replayId||!(rows[i].previousWeek===null||typeof rows[i].previousWeek==='string'||typeof rows[i].previousWeek==='number')||typeof rows[i].previousOverride!=='boolean')||new Set(ids).size!==ids.length)return res(400,{error:'Invalid or duplicate replay batch'});
 const ctx=await context(db,userId,email,leagueId);if(ctx.status!==200)return ctx;
 if(ctx.body.season?.seasonId!==payload.seasonId)return res(409,{error:'Active season changed; refresh'});
 const parser=await activeParser(db);
 if(parser.status!=='ready'||parser.sha!==payload.parserSha)return res(409,{error:'Active parser changed or unavailable; refresh'});
 // Do not fetch arbitrary replay URLs through the batch endpoint.
 const marks=ids.map(()=>'?').join(',');
 const known=await Promise.all(['league_replays','replays'].map(t=>db.prepare('SELECT replay_id AS replayId,replay_data AS data FROM '+t+' WHERE league_id=? AND season_id=? AND replay_id IN ('+marks+')').bind(leagueId,payload.seasonId,...ids).all()));
 const snapshots=new Map();
 for(const id of ids){const matches=known.map(x=>(x.results||[]).filter(y=>y.replayId===id));if(matches.some(x=>x.length>1)||matches.every(x=>!x.length))return res(409,{error:'Replay missing or duplicate in this season; refresh'});snapshots.set(id,matches.map(x=>x[0]?.data??null));}
 const start=Date.now();
 const loads=ids.map(id=>fetchReplay(id,fetcher).then(raw=>({raw}),error=>({error})));
 const fetched=await Promise.all(loads),downloadMs=Date.now()-start,writeStart=Date.now(),results=[];
 let stopped=false;
 for(const [i,m] of rows.entries()){
  if(stopped){results.push({replayId:ids[i],status:409,skipped:true,error:'Batch stopped before this replay'});continue;}
  const result=await manageReplay(db,userId,email,leagueId,{action:'reprocess-replay',seasonId:payload.seasonId,parserSha:payload.parserSha,confirm:true,replayId:ids[i],previousWeek:m.previousWeek,previousOverride:m.previousOverride},fetcher,async id=>{
   if(id!==ids[i])throw Error('Replay identity mismatch');
   if(fetched[i].error)throw fetched[i].error;
   return fetched[i].raw;
  },snapshots.get(ids[i]));
  results.push({replayId:ids[i],status:result.status,...result.body});
  if([401,403,404,409].includes(result.status))stopped=true;
 }
 return res(200,{batch:true,results,stopped,timing:{downloadMs,writeMs:Date.now()-writeStart}});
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
   let body;try{const text=await boundedText(request,6000);body=JSON.parse(text);if(body?.action!=='reprocess-batch'&&new TextEncoder().encode(text).length>2000)throw Error('Request too large');}catch{return reply(400,{error:'Invalid or oversized request'});}
   result=body?.action==='reprocess-batch'?await reprocessReplayBatch(env.AUTH_DB,user.id,user.email,leagueId,body):body?.action==='set-season-start'?await saveSeasonStart(env.AUTH_DB,user.id,user.email,leagueId,body):['set-replay-week','delete-replay','reprocess-replay','validate-replay'].includes(body?.action)?await manageReplay(env.AUTH_DB,user.id,user.email,leagueId,body):await importReplay(env.AUTH_DB,user.id,user.email,leagueId,body,fetch,env.LAMINA_SHOWDOWN_MAPPING_ENABLED==='true');
   // Award evaluation follows committed official replay changes only.
   const {afterReplayMutation}=await import('./lamina-achievement-lifecycle.mjs');
   result=await afterReplayMutation(env.AUTH_DB,leagueId,body,result,ctx);
  }
  return reply(result.status,result.body);
 }catch(e){console.warn('[Lamina replay import]',e?.message||'unknown');return reply(503,{error:'Replay import unavailable'});}
}
