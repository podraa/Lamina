import {proposeBallot} from './lamina-discord-matching.mjs';
// Discord MVP connection and read-only ballot evidence. Tokens never enter the browser.
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const SNOW=/^[1-9][0-9]{16,19}$/;
const API='https://discord.com/api/v10';
// Keep the native Worker fetch invocation bound to the global, and never follow a redirect carrying authorization.
const nativeFetch=(url,options)=>globalThis.fetch(url,options);
const key='discordMvpConnection';
const kinds=new Set([0,5,15,16]);
const publicThreads=new Set([10,11]);
const result=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'}});
const validId=x=>typeof x==='string'&&SNOW.test(x);
const configOf=state=>{const x=JSON.parse(state||'{}')?.[key];return validId(x?.guildId)&&validId(x?.channelId)?{guildId:x.guildId,channelId:x.channelId,revision:typeof x.revision==='string'?x.revision:null}:null;};
const noLinks=x=>String(x??'').replace(/https?:\/\/[^\s<>]+/gi,'[link]').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,160);
const tokenReady=env=>typeof env.DISCORD_BOT_TOKEN==='string'&&env.DISCORD_BOT_TOKEN.trim().length>0;
const validConfig=x=>validId(x?.guildId)&&validId(x?.channelId);
class DiscordError extends Error {
 constructor(stage,reason,status=null){super(reason);this.stage=stage;this.status=status;}
}
async function discordGet(env,path,stage,fetcher=nativeFetch){
 if(!tokenReady(env))throw new DiscordError('token','Add the DISCORD_BOT_TOKEN secret to this Worker first.');
 const token=env.DISCORD_BOT_TOKEN.trim();
 if(/[\x00-\x20\x7f]/.test(token)||/^["']|["']$/.test(token))throw new DiscordError('token','Save only the raw bot token, without Bot, Bearer, spaces or quotation marks.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 let r;
 try{
  // redirect:error is not supported by our current Worker compatibility date.
  // Manual mode makes redirect responses visible without ever sending the token to a redirect target.
  r=await fetcher(API+path,{method:'GET',headers:{Authorization:'Bot '+token,Accept:'application/json','User-Agent':'DiscordBot (https://laminaapp.org, 1.1)'},redirect:'manual',signal:controller.signal});
 }catch(e){
  // Do not echo arbitrary exception messages, which can contain request headers or token material.
  throw new DiscordError(stage,controller.signal.aborted||e?.name==='AbortError'||e?.name==='TimeoutError'?'Discord did not respond within the request deadline. Retry shortly.':'Worker transport failed before Discord returned an HTTP response. Retry; if it persists, check Worker outbound access.');
 }finally{clearTimeout(timer);}
 if(r.status>=300&&r.status<400)throw new DiscordError(stage,'Discord returned an unexpected redirect (HTTP '+r.status+'). The bot token was not forwarded.');
 if(!r.ok){
  const reason=r.status===401?'Discord rejected the bot token. Check the Worker secret.':r.status===403?'Bot permission denied. Check View Channel and Read Message History.':r.status===404?'Discord resource not found or not visible to the bot.':r.status===429?'Discord rate limit reached. Wait and retry.':'Discord request failed (HTTP '+r.status+').';
  throw new DiscordError(stage,reason,r.status);
 }
 try{return await r.json();}catch{throw new DiscordError(stage,'Discord returned an invalid response.');}
}
export function parseMvpVote(text){
 if(typeof text!=='string'||text.length>400||/https?:\/\/|<@|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i.test(text))return null;
 const s=text.trim().replace(/\r\n/g,'\n').replace(/\*\*([^*\n]{1,100})\*\*/g,'$1').replace(/^(?:MVP(?:s| votes?| voting)?|Votes?)\s*[:\-]?\s*\n/i,'').replace(/(^|\s)([321])\s+(?:points?|pts?)\b\s*[:.\-]?\s*/gi,'$1$2 ');
 // Strict 3/2/1 order. Preserve unrecognised names for human review.
 const match=s.match(/^3(?:\s*[.:-]\s*|\s+)([\s\S]+?)(?:\s+[-,;]?\s*|\s*[-,;]\s*)2(?:\s*[.:-]\s*|\s+)([\s\S]+?)(?:\s+[-,;]?\s*|\s*[-,;]\s*)1(?:\s*[.:-]\s*|\s+)([\s\S]+)$/);
 if(!match)return null;
 const picks=match.slice(1).map(x=>x.trim().replace(/\s+/g,' '));
 if(picks.some(x=>!x||x.length>100||!/[a-z]/i.test(x))||new Set(picks.map(x=>x.toLowerCase())).size!==3)return null;
 return picks;
}
export function replayBase(value){
 const s=String(value??'').toLowerCase();
 return s.match(/^([a-z0-9]+(?:-[a-z0-9]+)*-\d+)(?:-[a-z0-9]{20,}pw)?$/)?.[1]??null;
}
function replayRefs(text){
 const found=[];
 for(const m of String(text??'').matchAll(/https:\/\/replay\.pokemonshowdown\.com\/([a-z0-9-]+)(?=$|[\s<>)\]},.?!#?|*~_])/gi)){
  const id=replayBase(m[1]);if(id)found.push(id);
 }
 return found;
}
const agreement=x=>typeof x==='string'&&/^(?:\^+|agreed!?|agree!?|same!?|works for me[.!]?|i agree[.!]?)$/i.test(x.trim());
const safeAuthor=m=>noLinks(m?.author?.global_name||m?.author?.username||'Unknown coach').slice(0,80);
const safeAuthorNames=m=>[...new Set([m?.author?.global_name,m?.author?.username,m?.member?.nick].filter(x=>typeof x==='string').map(x=>noLinks(x).slice(0,80)).filter(x=>x&&!x.includes('[link]')))];
function threadAllowed(t,c){return validId(t?.id)&&t.parent_id===c.channelId&&(!t.guild_id||t.guild_id===c.guildId)&&publicThreads.has(t.type);}
// A public thread created on an existing message contains a type-21 system
// message, not the original post content. Accept only the exact parent starter,
// never arbitrary quoted/replied-to messages or links from another channel.
const isStarter=(thread,m)=>m?.id===thread.id&&m.channel_id===thread.parent_id&&validId(m.author?.id)&&(!m.thread?.id||m.thread.id===thread.id);
const embeddedStarter=(thread,messages)=>messages.find(m=>m?.type===21&&isStarter(thread,m.referenced_message))?.referenced_message??null;
const messageReplayRefs=m=>[...replayRefs(m?.content),...(Array.isArray(m?.embeds)?m.embeds.flatMap(e=>replayRefs(e?.url)):[])];
function scopedThread(thread,messages,starter){
 const scoped=messages.filter(m=>m?.type!==21&&validId(m?.id)&&validId(m?.author?.id)&&(!m.channel_id||m.channel_id===thread.id));
 const parent=isStarter(thread,starter)?starter:embeddedStarter(thread,messages);
 const replayIds=[...new Set([...replayRefs(thread.name),...scoped.flatMap(messageReplayRefs),...messageReplayRefs(parent)])];
 return {scoped,parent,replayIds};
}
export function extractThreadEvidence(thread,messages,starter=null){
 const {scoped,parent,replayIds}=scopedThread(thread,messages,starter);
 const list=scoped.filter(m=>m.author.bot!==true).sort((a,b)=>a.id.length-b.id.length||a.id.localeCompare(b.id));
 const votes=[];
 const titleVote=parseMvpVote(thread.name);
 if(titleVote&&validId(thread.owner_id)){
  const owner=list.find(m=>m.author.id===thread.owner_id)||(parent?.author?.id===thread.owner_id?parent:null);
  votes.push({source:'thread title',authorId:thread.owner_id,author:owner?safeAuthor(owner):'Thread starter',authorNames:safeAuthorNames(owner),picks:titleVote,messageId:null,agreement:false});
 }
 for(const m of list){
  const picks=parseMvpVote(m.content);
  if(picks)votes.push({source:'message',authorId:m.author.id,author:safeAuthor(m),authorNames:safeAuthorNames(m),picks,messageId:m.id,agreement:false});
  else if(agreement(m.content)){
   const prior=votes.filter(v=>!v.agreement&&v.authorId!==m.author.id);
   const distinct=new Set(prior.map(v=>JSON.stringify(v.picks.map(x=>x.toLowerCase()))));
   const proposed=distinct.size===1?prior.at(-1).picks:null;
   votes.push({source:'agreement',authorId:m.author.id,author:safeAuthor(m),authorNames:safeAuthorNames(m),picks:proposed,messageId:m.id,agreement:true});
  }
 }
 return {replayIds,votes,visibleMessages:list.length+(parent&&parent.author.bot!==true?1:0),contentAvailable:[...list,parent].some(m=>typeof m?.content==='string'&&m.content.trim()),partial:messages.length>=100};
}
function threadSummary(t){return {id:t.id,title:noLinks(t.name)||'Untitled thread',archived:t.thread_metadata?.archived===true};}
async function channelCheck(env,c,fetcher){
 const bot=await discordGet(env,'/users/@me','token',fetcher);
 if(bot?.bot!==true||!validId(bot.id))throw new DiscordError('token','The secret does not identify a Discord bot.');
 const ch=await discordGet(env,'/channels/'+c.channelId,'channel',fetcher);
 if(ch?.id!==c.channelId||ch.guild_id!==c.guildId||!kinds.has(ch.type))throw new DiscordError('channel','The configured results channel is not a supported channel in this server.');
 return {bot:noLinks(bot.username),channel:noLinks(ch.name),channelType:ch.type};
}
export async function listThreads(env,c,{before=null,fetcher=nativeFetch}={}){
 if(!validConfig(c))throw new DiscordError('configuration','Invalid Discord connection.');
 if(before!==null&&(typeof before!=='string'||before.length>40||!Number.isFinite(Date.parse(before))))throw new DiscordError('archive','Invalid archive cursor.');
 const paths=['/channels/'+c.channelId+'/threads/archived/public?limit=25'+(before?'&before='+encodeURIComponent(before):'')];
 if(!before)paths.unshift('/guilds/'+c.guildId+'/threads/active');
 const data=await Promise.all(paths.map((p,i)=>discordGet(env,p,!before&&i===0?'active threads':'archived threads',fetcher)));
 if(data.some(x=>!Array.isArray(x?.threads)))throw new DiscordError('threads','Discord returned an invalid thread list.');
 const archived=data.at(-1),active=before?[]:data[0].threads.filter(t=>threadAllowed(t,c));
 const rows=archived.threads.filter(t=>threadAllowed(t,c));
 const cursor=archived.threads.at(-1)?.thread_metadata?.archive_timestamp;
 const next=archived.has_more===true&&typeof cursor==='string'&&Number.isFinite(Date.parse(cursor))&&cursor!==before?cursor:null;
 return {threads:[...new Map([...active.slice(0,50),...rows].map(t=>[t.id,threadSummary(t)])).values()],activeCount:active.length,archiveCount:rows.length,next,limited:active.length>50||archived.has_more===true&&!next};
}
async function readThread(env,c,threadId,fetcher=nativeFetch){
 if(!validConfig(c)||!validId(threadId))throw new DiscordError('thread','Invalid results thread.');
 const t=await discordGet(env,'/channels/'+threadId,'thread',fetcher);
 if(t.id!==threadId||!threadAllowed(t,c))throw new DiscordError('thread','This thread is not a public thread in the configured results channel.');
 const messages=await discordGet(env,'/channels/'+threadId+'/messages?limit=100','messages',fetcher);
 if(!Array.isArray(messages))throw new DiscordError('messages','Discord returned an invalid message list.');
 let starter=embeddedStarter(t,messages),starterUnavailable=false;
 // Forum posts and threads started without a parent message have their first
 // ordinary message in the thread. Text-channel threads instead share the
 // parent message's ID. Fetch only that exact message in the configured channel.
 const nativeStarter=messages.some(m=>m?.id===t.id&&m.type!==21&&m.channel_id===t.id);
 if(!starter&&!nativeStarter){
  try{
   const candidate=await discordGet(env,'/channels/'+c.channelId+'/messages/'+t.id,'starter message',fetcher);
   if(isStarter(t,candidate))starter=candidate;
   else starterUnavailable=true;
  }catch(e){
   // A deleted/orphaned starter can legitimately be absent. Permission and
   // transport failures are not proof of absence: do not verify a ballot.
   starterUnavailable=!(e instanceof DiscordError&&e.status===404)||messages.some(m=>m?.type===21);
  }
 }
 return {t,messages,starter,starterUnavailable};
}
export async function inspectThread(env,c,threadId,fetcher=nativeFetch){
 const {t,messages,starter,starterUnavailable}=await readThread(env,c,threadId,fetcher);
 return {thread:threadSummary(t),...extractThreadEvidence(t,messages,starter),starterUnavailable};
}
export async function probeConnection(env,c,fetcher=nativeFetch){
 if(!validConfig(c))throw new DiscordError('configuration','Enter valid server and results channel IDs.');
 const info=await channelCheck(env,c,fetcher);
 const list=await listThreads(env,c,{fetcher});
 let content='unverified';
 if(list.threads.length){
  const sample=await inspectThread(env,c,list.threads[0].id,fetcher);
  content=sample.contentAvailable?'readable':sample.visibleMessages?'empty_or_intent_disabled':'no_messages';
 }else if([0,5].includes(info.channelType)){
  const messages=await discordGet(env,'/channels/'+c.channelId+'/messages?limit=5','messages',fetcher);
  if(!Array.isArray(messages))throw new DiscordError('messages','Discord returned an invalid message list.');
  content=messages.some(m=>m.author?.bot!==true&&typeof m.content==='string'&&m.content.trim())?'readable':messages.length?'empty_or_intent_disabled':'no_messages';
 }
 return {...info,activeThreads:list.activeCount,archivedThreads:list.archiveCount,content};
}
const scopeQuery="SELECT l.id,l.name,l.state,m.role FROM leagues l JOIN league_members m ON m.league_id=l.id WHERE l.id=? AND l.status='active' AND m.user_id=? AND m.status='active' LIMIT 1";
async function authorize(db,user,leagueId,env){
 const {authorizedPilotAccount}=await import('./lamina-account-access.mjs');
 const {loadAdminAccess}=await import('./lamina-admin.mjs');
 if(!await authorizedPilotAccount(env,user))return null;
 const access=await loadAdminAccess(db,user.id,user.email);
 const scope=await db.prepare(scopeQuery).bind(leagueId,user.id).first();
 if(!scope)return null;
 const siteAdmin=access.status===200&&access.body.siteAdmin?.isSiteAdmin===true;
 const leagueAdmin=['owner','admin','commissioner','manager'].includes(scope.role);
 return siteAdmin||leagueAdmin?{...scope,siteAdmin,leagueAdmin}:null;
}
const grant="EXISTS(SELECT 1 FROM site_admins a WHERE a.user_id=? AND a.status='active' AND lower(a.role) IN ('admin','super_admin','superadmin')) AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=leagues.id AND m.user_id=? AND m.status='active')";
export async function saveConnection(db,scope,userId,c){
 const revision=crypto.randomUUID(),metadata=JSON.stringify({...c,revision});
 // Compare the original state and retain every unrelated key; prevent reuse of a channel by another league.
 const write=db.prepare("UPDATE leagues SET state=json_set(COALESCE(state,'{}'),'$.discordMvpConnection',json(?)),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND COALESCE(state,'{}')=? AND "+grant+" AND NOT EXISTS(SELECT 1 FROM leagues other WHERE other.id<>leagues.id AND other.status='active' AND json_extract(other.state,'$.discordMvpConnection.channelId')=?)").bind(metadata,scope.id,scope.state??'{}',userId,userId,c.channelId);
 const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'discord_mvp_connection','Connected Discord results channel',?,id FROM leagues WHERE id=? AND json_extract(state,'$.discordMvpConnection.revision')=?").bind(userId,metadata,scope.id,revision);
 await db.batch([write,audit]);
 const row=await db.prepare("SELECT l.state,EXISTS(SELECT 1 FROM admin_logs a WHERE a.league_id=l.id AND a.action_type='discord_mvp_connection' AND json_extract(a.metadata,'$.revision')=?) AS audited FROM leagues l WHERE l.id=?").bind(revision,scope.id).first();
 return configOf(row?.state)?.revision===revision&&Number(row?.audited)===1?configOf(row.state):null;
}
// Match base replay IDs against the league's actual active-season uploads.
// Exact IDs and protected replay suffixes are verified locally; never return
// passwords or look in another league/season. One bounded query per chunk.
const REPLAY_LOOKUP_LIMIT=100;
export async function storedReplays(db,leagueId,ids){
 const requested=[...new Set(ids.filter(id=>replayBase(id)===id))].slice(0,REPLAY_LOOKUP_LIMIT),out=[];
 for(let i=0;i<requested.length;i+=25){
  const chunk=requested.slice(i,i+25);
  const result=await db.prepare("WITH wanted(id) AS (VALUES "+chunk.map(()=>'(?)').join(',')+") SELECT w.id,r.replay_id FROM wanted w JOIN league_replays r ON r.league_id=? AND r.season_id=(SELECT id FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1) AND (r.replay_id=w.id OR r.replay_id LIKE w.id||'-%')").bind(...chunk,leagueId,leagueId).all();
  const counts=new Map(chunk.map(id=>[id,0]));
  for(const row of result.results||[])if(counts.has(row.id)&&replayBase(row.replay_id)===row.id)counts.set(row.id,counts.get(row.id)+1);
  for(const [id,count] of counts)out.push({id,status:count===1?'recorded':count>1?'ambiguous':'not_recorded'});
 }
 return out;
}
export function findVerifiedFixture(ids,rows){
 if(!Array.isArray(ids)||ids.length!==1||!Array.isArray(rows))return null;
 const matches=rows.filter(x=>replayBase(x.replayId)===ids[0]&&typeof x.week==='string'&&typeof x.home==='string'&&typeof x.away==='string');
 return matches.length===1?matches[0]:null;
}
// Load the expensive league/season projection at most once per batch. It is
// never cached across requests, and every write still revalidates eligibility.
async function loadFixtureContext(env,u,leagueId){
 if(env.LAMINA_MVP_SEASON_VOTING_ENABLED!=='true')return {reason:'Automatic fixture MVP voting is not enabled.'};
 const [{loadLadder},{loadPrivateMvp,mvpWritesEnabled,auditReady},{policyReady}]=await Promise.all([import('./lamina-ladder.mjs'),import('./lamina-mvp.mjs'),import('./lamina-mvp-policy.mjs')]);
 const ladder=await loadLadder(env.AUTH_DB,u.id,u.email,leagueId,{includeMvpCandidates:true,includeLeagueMvpReplayEvidence:true});
 if(ladder.status!==200||ladder.body.partialReplayIndex||!ladder.body.season?.id)return {reason:'Verified season replay index unavailable.'};
 const view=await loadPrivateMvp(env.AUTH_DB,u.id,u.email,leagueId,{automatic:true,includeDiscordCoachHints:true});
 if(view.status!==200||view.body.season?.id!==ladder.body.season.id)return {reason:'League-admin access to the current MVP season is required.'};
 const writeReady=await Promise.resolve().then(async()=>mvpWritesEnabled(env)&&await auditReady(env.AUTH_DB)&&await policyReady(env.AUTH_DB)).catch(()=>false);
 const writeReason=writeReady?null:'MVP writes or required audit schema are unavailable.';
 return {seasonId:view.body.season.id,replayEvidence:ladder.body.mvpReplayEvidence,matches:view.body.matches,writeReason};
}
export function fixtureVerifier(loadContext){
 let context;
 return async evidence=>{
  if(evidence.starterUnavailable)return {reason:'Original results post could not be verified. Retry or review manually.'};
  if(evidence.partial||evidence.replayIds.length!==1)return {reason:evidence.partial?'Thread history is incomplete; use the manual viewer.':'A unique replay link is required.'};
  context??=Promise.resolve().then(loadContext).catch(()=>({reason:'Fixture verification unavailable; use the manual viewer.'}));
  const data=await context;
  if(data.reason)return {reason:data.reason};
  const match=findVerifiedFixture(evidence.replayIds,data.replayEvidence);
  if(!match)return {reason:'No unique verified fixture matches this replay in the active season.'};
  const found=data.matches.find(x=>x.week===match.week&&x.home===match.home&&x.away===match.away);
  if(!found||!found.completed)return {reason:'The verified replay has no completed MVP fixture.'};
  const attribution={seasonId:data.seasonId,week:found.week,home:found.home,away:found.away,candidates:found.candidates||[],coachSlots:found.coachSlots.map(({franchise,label,eligible,ballotPresent,discordHints})=>({franchise,label,eligible,ballotPresent,...(discordHints?{discordHints}:{})}))};
  if(data.writeReason)return {reason:data.writeReason,attribution};
  if(!found.votingOpen||found.releasedAt||!Array.isArray(found.candidates)||found.candidates.length<3)return {reason:'The verified fixture does not have an open MVP ballot with valid participants.',attribution};
  return {match:attribution};
 };
}
// Presence-only follow-up report. Never expose private replay passwords or
// hidden ballot choices. All completed fixtures count, including closed ones.
const fixtureKey=x=>JSON.stringify([x.week,x.home,x.away]);
export function missingVoteCoverage(data){
 if(!data||data.reason)return {reason:data?.reason||'Verified fixtures unavailable.'};
 const byFixture=new Map(),byReplay=new Map();
 for(const e of data.replayEvidence||[]){
  const replayId=replayBase(e.replayId);if(!replayId)continue;
  const k=fixtureKey(e);
  if(!byFixture.has(k))byFixture.set(k,new Set());
  if(!byReplay.has(replayId))byReplay.set(replayId,new Set());
  byFixture.get(k).add(replayId);byReplay.get(replayId).add(k);
 }
 const rows=[];let unverifiedCompleted=0;
 for(const m of data.matches||[]){
  if(!m.completed)continue;
  const k=fixtureKey(m),ids=[...(byFixture.get(k)||[])];
  if(ids.length!==1||byReplay.get(ids[0])?.size!==1){unverifiedCompleted++;continue;}
  const coaches=m.coachSlots.map(({franchise,label,eligible,ballotPresent})=>({franchise,label,eligible,ballotPresent}));
  rows.push({seasonId:data.seasonId,week:m.week,home:m.home,away:m.away,replayId:ids[0],coaches,
   adminPresent:Number(m.progress?.admins||0)>0,reviewerLabel:m.reviewerLabel||null,released:!!m.releasedAt,votingOpen:!!m.votingOpen});
 }
 return {seasonId:data.seasonId,rows,unverifiedCompleted};
}
const BATCH_SIZE=5;
export function validThreadBatch(ids){return Array.isArray(ids)&&ids.length>0&&ids.length<=BATCH_SIZE&&ids.every(validId)&&new Set(ids).size===ids.length;}
async function inspectForReview(env,u,leagueId,c,threadId,fetcher,verify,lookup=ids=>storedReplays(env.AUTH_DB,leagueId,ids)){
 const {t,messages,starter,starterUnavailable}=await readThread(env,c,threadId,fetcher);
 const {scoped,parent,replayIds}=scopedThread(t,messages,starter);
 const replays=(await lookup(replayIds.slice(0,REPLAY_LOOKUP_LIMIT))).filter(r=>replayIds.includes(r.id)&&['recorded','ambiguous'].includes(r.status));
 // Do not parse, match or send votes from threads without an uploaded replay.
 // Keep a minimal scope status so the browser can finish pagination and report
 // unreadable threads without exposing unrelated votes or thread titles.
 if(!replays.length){
  const readable=[...scoped,parent].some(m=>typeof m?.content==='string'&&m.content.trim())||replayIds.length>0;
  return {scope:starterUnavailable||messages.length>=100||!readable||replayIds.length>REPLAY_LOOKUP_LIMIT?'unverified':'excluded'};
 }
 const evidence={thread:threadSummary(t),...extractThreadEvidence(t,messages,starter),starterUnavailable};
 // Verify using the full distinct reference set before narrowing returned IDs.
 // A thread with mixed links or duplicate uploads must never autofill a ballot.
 const multipleReplayLinks=replayIds.length!==1||replays.some(r=>r.status==='ambiguous');
 const fixture=multipleReplayLinks?{reason:'Multiple replay links or duplicate uploaded replay IDs. Verify the correct match manually.'}:await verify(evidence);
 evidence.replayIds=replays.map(r=>r.id);evidence.multipleReplayLinks=multipleReplayLinks;
 const attributed=fixture.match||fixture.attribution;
 if(attributed)for(const v of evidence.votes)v.proposal=proposeBallot(v,attributed);
 if(attributed)attributed.coachSlots=attributed.coachSlots.map(({franchise,label,eligible,ballotPresent})=>({franchise,label,eligible,ballotPresent}));
 return {scope:'matched',evidence,replays,fixture};
}
export async function inspectThreadBatch(env,u,leagueId,c,ids,{fetcher=nativeFetch,verify=fixtureVerifier(()=>loadFixtureContext(env,u,leagueId)),lookup}={}){
 if(!validThreadBatch(ids))throw new DiscordError('threads','Select one to five distinct results threads.');
 const rows=[];
 // At most two concurrent conversations; keep traffic bounded and do not
 // replay requests automatically after Discord rate limits or transport errors.
 for(let i=0;i<ids.length;i+=2){
  const part=await Promise.all(ids.slice(i,i+2).map(async threadId=>{
   try{return {threadId,...await inspectForReview(env,u,leagueId,c,threadId,fetcher,verify,lookup)};}
   catch(e){return {threadId,error:e instanceof DiscordError?e.message:'Thread inspection unavailable. Retry.',stage:e instanceof DiscordError?e.stage:'inspection'};}
  }));
  rows.push(...part);
 }
 return rows;
}
export async function handleDiscordMvp(request,env,ctx,getSession,{authorizeScope=authorize,fetcher=nativeFetch,loadContext=loadFixtureContext}={}){
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const url=new URL(request.url),leagueId=url.pathname.match(/^\/api\/pilot\/admin\/discord-mvp\/([^/]+)$/)?.[1];
 if(!UUID.test(leagueId||''))return reply(400,{error:'Invalid league'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&(request.headers.get('origin')!==url.origin||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
  const s=await getSession(request,env,ctx),u=s?.user;
  if(!s?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first',release:'discord-mvp-5'});
  const scope=await authorizeScope(env.AUTH_DB,u,leagueId,env);
  if(!scope||scope.id!==leagueId||!(scope.siteAdmin||scope.leagueAdmin))return reply(403,{error:'Site administrator or league administrator access and active league membership required'});
  const c=configOf(scope.state);
  if(request.method==='GET')return reply(200,{leagueId,tokenConfigured:tokenReady(env),connection:c,canConfigure:scope.siteAdmin===true,readOnly:true});
  const raw=await request.text();if(raw.length>4000)return reply(413,{error:'Request too large'});
  let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
  if(p?.action==='connect'){
   if(!scope.siteAdmin)return reply(403,{error:'Only a site administrator can configure Discord.'});
   if(p.confirm!==true||!validConfig(p))return reply(400,{error:'Confirm valid server and results channel IDs'});
   const proposed={guildId:p.guildId,channelId:p.channelId};
   const proof=await probeConnection(env,proposed,fetcher);
   const saved=await saveConnection(env.AUTH_DB,scope,u.id,proposed);
   if(!saved)return reply(409,{error:'Connection changed, or this results channel belongs to another league. Refresh.'});
   return reply(200,{leagueId,connection:saved,proof,saved:true});
  }
  if(p?.action==='coverage'){
   if(!scope.leagueAdmin)return reply(403,{error:'League administrator access required for ballot coverage.'});
   const coverage=missingVoteCoverage(await loadContext(env,u,leagueId));
   return reply(200,{leagueId,coverage,readOnly:true});
  }
  if(!c)return reply(409,{error:'Connect the results channel first'});
  if(p?.action==='check')return reply(200,{leagueId,connection:c,proof:await probeConnection(env,c,fetcher)});
  if(p?.action==='threads'){const listing=await listThreads(env,c,{before:p.before??null,fetcher});return reply(200,{leagueId,...listing,threads:listing.threads.map(({id,archived})=>({id,archived}))});}
  if(p?.action==='inspect-batch'){
   if(!validThreadBatch(p.threadIds))return reply(400,{error:'Select one to five distinct results threads.'});
   const rows=await inspectThreadBatch(env,u,leagueId,c,p.threadIds,{fetcher,verify:fixtureVerifier(()=>loadContext(env,u,leagueId))});
   return reply(200,{leagueId,rows,readOnly:true});
  }
  if(p?.action==='inspect'){
   const row=await inspectForReview(env,u,leagueId,c,p.threadId,fetcher,fixtureVerifier(()=>loadContext(env,u,leagueId)));
   return reply(200,{leagueId,...row});
  }
  return reply(400,{error:'Unsupported Discord action'});
 }catch(e){return e instanceof DiscordError?reply(503,{error:e.message,stage:e.stage}):reply(503,{error:'Discord MVP service unavailable'});}
}

