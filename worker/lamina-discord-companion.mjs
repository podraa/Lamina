import {parseDiscordTrade,proposeTrade} from './lamina-discord-trades.mjs';
const snow=/^[1-9][0-9]{16,19}$/,uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const API='https://discord.com/api/v10',DAY=86400000;
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
const get=(db,q,...args)=>db.prepare(q).bind(...args).first();
const all=async(db,q,...args)=>(await db.prepare(q).bind(...args).all()).results||[];
const run=(db,q,...args)=>db.prepare(q).bind(...args).run();
const now=()=>Date.now();
const connection=state=>{try{const c=JSON.parse(state||'{}').discordMvpConnection;return snow.test(c?.guildId)&&snow.test(c?.channelId)&&typeof c?.revision==='string'?c:null;}catch{return null;}};
const scopedSQL="SELECT c.*,l.name AS league_name,l.state FROM lamina_discord_companion c JOIN leagues l ON l.id=c.league_id AND l.status='active' AND json_extract(l.state,'$.discordMvpConnection.revision')=c.connection_revision AND json_extract(l.state,'$.discordMvpConnection.guildId')=c.guild_id AND json_extract(l.state,'$.discordMvpConnection.channelId')=c.results_channel_id";
const activeSeason=(db,id)=>get(db,"SELECT id,name,data,created_at FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1",id);
const current=(db,id)=>get(db,scopedSQL+' WHERE c.league_id=?',id);
const plain=x=>String(x||'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,100);
const timestamp=id=>Number((BigInt(id)>>22n)+1420070400000n);
const messageTime=m=>Date.parse(m.timestamp)||timestamp(m.id);
export function replayLinks(text){
 const links=[];
 for(const m of String(text||'').matchAll(/https:\/\/replay\.pokemonshowdown\.com\/([a-z0-9-]+)(?=$|[\s<>)\]},.?!*~_])/gi)){
  const id=m[1].toLowerCase(),base=id.match(/^([a-z0-9]+(?:-[a-z0-9]+)*-\d+)(?:-[a-z0-9]{31}pw)?$/)?.[1];
  if(base&&id.length<250)links.push({base,id,url:'https://replay.pokemonshowdown.com/'+id});
 }
 return [...new Map(links.map(x=>[x.id,x])).values()];
}
async function discord(env,path,{method='GET',body,auth=true,fetcher=globalThis.fetch.bind(globalThis)}={}){
 const token=String(env.DISCORD_BOT_TOKEN||'').trim();
 if(auth&&(!token||/\s/.test(token)))throw Error('Bot token is not configured.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
 try{
  const r=await fetcher(API+path,{method,redirect:'manual',signal:controller.signal,headers:{...(auth?{Authorization:'Bot '+token}:{}),'Content-Type':'application/json','User-Agent':'DiscordBot (https://laminaapp.org, 1.0)'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error(r.status===403?'Discord permissions denied. Check View Channel and Read Message History.':r.status===429?'Discord rate limit; retry shortly.':'Discord HTTP '+r.status);
  return await r.json();
 }catch(e){if(/^Discord (?:HTTP|permissions|rate limit)/.test(e?.message))throw e;throw Error('Discord request failed. Retry shortly.');}
 finally{clearTimeout(timer);}
}
async function verifyChannel(env,id,guild,types){
 const channel=await discord(env,'/channels/'+id);
 if(channel?.id!==id||channel.guild_id!==guild||!types.includes(channel.type))throw Error('Channel does not match this connected Discord server.');
 return channel;
}
export function detectMessage(m,kind,channel,cutoff){
 if(!snow.test(m?.id)||!snow.test(m?.author?.id)||m.author.bot||m.channel_id!==channel||![0,19].includes(m.type??0)||messageTime(m)<cutoff)return [];
 const common={channel,message:m.id,postedAt:messageTime(m),author:plain(m.member?.nick||m.author.global_name||m.author.username),authorId:m.author.id};
 if(kind==='trade'){
  const trade=parseDiscordTrade(m.content);
  if(!trade)return [];
  return [{...common,key:m.id,kind,payload:{trade,author:common.author,authorId:common.authorId,content:String(m.content).slice(0,2000),editedAt:m.edited_timestamp||null,mentions:(m.mentions||[]).filter(x=>snow.test(x.id)).map(x=>({id:x.id,name:plain(x.global_name||x.username)}))}}];
 }
 return replayLinks(m.content).map(link=>({...common,key:link.base,kind,payload:{...link,author:common.author}}));
}
async function recordedReplays(db,league,season,ids){
 const out=new Set();
 for(let i=0;i<ids.length;i+=20){
  const chunk=ids.slice(i,i+20);
  const rows=await all(db,"WITH wanted(id) AS (VALUES "+chunk.map(()=>'(?)').join(',')+") SELECT w.id,r.replay_id FROM wanted w JOIN league_replays r ON r.league_id=? AND r.season_id=? AND (r.replay_id=w.id OR r.replay_id LIKE w.id||'-%')",...chunk,league,season);
  for(const r of rows)if(r.replay_id===r.id||new RegExp('^'+r.id+'-[a-z0-9]{31}pw$','i').test(r.replay_id))out.add(r.id);
 }
 return out;
}
async function scan(env,c,{recent=false}={}){
 const db=env.AUTH_DB,season=await activeSeason(db,c.league_id);if(!season)return {status:'No active season.',count:0};
 const lease=crypto.randomUUID(),start=now(),got=await run(db,'UPDATE lamina_discord_companion SET lease_id=?,lease_until=? WHERE league_id=? AND connection_revision=? AND lease_until<?',lease,start+180000,c.league_id,c.connection_revision,start);
 if(!got.meta?.changes)return {status:'A scan is already running.',count:0};
 let count=0,partial=false,error=null;
 try{
  const seasonStart=Date.parse(season.created_at)||0;
  const cutoff=Math.max(seasonStart,recent?start-14*DAY:c.enabled_at);
  let streams=[];
  if(c.trade_enabled&&c.trade_channel_id){await verifyChannel(env,c.trade_channel_id,c.guild_id,[0,5]);streams.push({id:c.trade_channel_id,kind:'trade'});}
  if(c.replay_enabled){
   const channel=await verifyChannel(env,c.results_channel_id,c.guild_id,[0,5,15,16]);
   if([0,5].includes(channel.type))streams.push({id:channel.id,kind:'replay'});
   const [active,archived]=await Promise.all([discord(env,'/guilds/'+c.guild_id+'/threads/active'),discord(env,'/channels/'+c.results_channel_id+'/threads/archived/public?limit=50')]);
   partial=!!archived.has_more;
   const checked=new Map((await all(db,'SELECT channel_id,checked_at FROM lamina_discord_streams WHERE league_id=? AND connection_revision=? AND season_id=?',c.league_id,c.connection_revision,season.id)).map(x=>[x.channel_id,x.checked_at]));
   const threads=[...new Map([...(active.threads||[]),...(archived.threads||[])].filter(t=>snow.test(t.id)&&t.parent_id===c.results_channel_id&&(!t.guild_id||t.guild_id===c.guild_id)&&[10,11].includes(t.type)).map(t=>[t.id,t])).values()];
   const ordered=threads.sort((a,b)=>(checked.get(a.id)||0)-(checked.get(b.id)||0)||b.id.localeCompare(a.id));
   const limit=recent?12:6;
   if(ordered.length>limit)partial=true;
   streams.push(...ordered.slice(0,limit).map(t=>({id:t.id,kind:'replay'})));
  }
  for(const stream of streams){
   const list=await discord(env,'/channels/'+stream.id+'/messages?limit=100');
   if(!Array.isArray(list))throw Error('Invalid Discord message response.');
   if(list.length===100&&messageTime(list.at(-1))>=cutoff)partial=true;
   let found=list.flatMap(m=>detectMessage(m,stream.kind,stream.id,cutoff));
   if(stream.kind==='trade'){
    for(const m of list.filter(m=>snow.test(m.id)&&m.channel_id===stream.id&&m.edited_timestamp&&!parseDiscordTrade(m.content))){
     await run(db,"UPDATE lamina_discord_inbox SET state='dismissed' WHERE league_id=? AND season_id=? AND connection_revision=? AND kind='trade' AND source_key=? AND state='pending'",c.league_id,season.id,c.connection_revision,m.id);
    }
   }

   if(stream.kind==='replay'){
    const existing=await recordedReplays(db,c.league_id,season.id,found.map(x=>x.key));found=found.filter(x=>!existing.has(x.key));
   }
   // The lease and active connection/season are rechecked inside each write.
   // A protected link wins over its public equivalent; handled entries stay closed.
   for(const item of found){
    const out=await run(db,`INSERT INTO lamina_discord_inbox(league_id,season_id,connection_revision,kind,source_key,channel_id,message_id,posted_at,payload)
       SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM lamina_discord_companion c JOIN leagues l ON l.id=c.league_id AND l.status='active' AND json_extract(l.state,'$.discordMvpConnection.revision')=c.connection_revision WHERE c.league_id=? AND c.connection_revision=? AND c.lease_id=?)
       AND EXISTS(SELECT 1 FROM league_seasons WHERE id=? AND league_id=? AND status='active')
       ON CONFLICT(league_id,season_id,connection_revision,kind,source_key) DO UPDATE SET payload=excluded.payload,channel_id=excluded.channel_id,message_id=excluded.message_id,posted_at=excluded.posted_at
       WHERE lamina_discord_inbox.state='pending' AND (excluded.kind='trade' OR length(json_extract(excluded.payload,'$.id'))>length(json_extract(lamina_discord_inbox.payload,'$.id')))`,
       c.league_id,season.id,c.connection_revision,item.kind,item.key,item.channel,item.message,item.postedAt,JSON.stringify(item.payload),c.league_id,c.connection_revision,lease,season.id,c.league_id);
    count+=out.meta?.changes||0;
   }
   await run(db,'INSERT INTO lamina_discord_streams(league_id,connection_revision,season_id,channel_id,checked_at) VALUES(?,?,?,?,?) ON CONFLICT DO UPDATE SET checked_at=excluded.checked_at',c.league_id,c.connection_revision,season.id,stream.id,start);
  }
 }catch(e){error=/^(Discord|Channel|Invalid Discord)/.test(e?.message)?e.message:'Scan could not complete. Retry shortly.';}
 const status=error|| (partial?'Recent scan completed. Additional threads or older messages may remain; scan again.':'Scan completed.');
 await run(db,'UPDATE lamina_discord_companion SET last_scan=?,last_status=?,lease_until=0,lease_id=NULL WHERE league_id=? AND connection_revision=? AND lease_id=?',start,status,c.league_id,c.connection_revision,lease);
 return {status,count,partial:partial||!!error};
}
export async function pollDiscordCompanion(env){
 if(!env.DISCORD_BOT_TOKEN)return;
 try{
  // Least recently checked leagues first; no unbounded cron fan-out.
  const rows=await all(env.AUTH_DB,scopedSQL+' WHERE (c.replay_enabled=1 OR c.trade_enabled=1) ORDER BY COALESCE(c.last_scan,0),c.league_id LIMIT 2');
  for(const c of rows)await scan(env,c);
 }catch{/* Optional migration/feature; never interrupt core scheduled work. */}
}
async function authorize(env,user,leagueId){
 const {authorizedPilotAccount}=await import('./lamina-account-access.mjs');
 const {loadAdminAccess}=await import('./lamina-admin.mjs');
 if(!await authorizedPilotAccount(env,user))return null;
 const scope=await get(env.AUTH_DB,"SELECT l.id,l.state,m.role FROM leagues l JOIN league_members m ON m.league_id=l.id AND m.user_id=? AND m.status='active' WHERE l.id=? AND l.status='active'",user.id,leagueId);
 if(!scope)return null;
 const a=await loadAdminAccess(env.AUTH_DB,user.id,user.email),site=a.status===200&&a.body.siteAdmin?.isSiteAdmin===true,admin=['admin','owner','commissioner'].includes(scope.role);
 return site||admin?{...scope,site,admin}:null;
}
const settings=c=>c?{guildId:c.guild_id,resultsChannelId:c.results_channel_id,tradeChannelId:c.trade_channel_id,replayEnabled:!!c.replay_enabled,tradeEnabled:!!c.trade_enabled,commandsEnabled:!!c.commands_enabled,lastScan:c.last_scan,lastStatus:c.last_status}:null;
async function listInbox(db,c,season,kind){
 if(!c||!season||!(kind==='trade'?c.trade_enabled:c.replay_enabled))return [];
 const result=await all(db,"SELECT source_key AS key,kind,channel_id AS channel,message_id AS message,posted_at AS postedAt,payload FROM lamina_discord_inbox WHERE league_id=? AND season_id=? AND connection_revision=? AND kind=? AND state='pending' ORDER BY posted_at DESC LIMIT 100",c.league_id,season.id,c.connection_revision,kind);
 const visible=result.filter(x=>kind!=='trade'||x.channel===c.trade_channel_id);
 const existing=kind==='replay'?await recordedReplays(db,c.league_id,season.id,result.map(x=>x.key)):new Set();
 return visible.filter(x=>!existing.has(x.key)).map(x=>({...x,payload:JSON.parse(x.payload),source:'https://discord.com/channels/'+c.guild_id+'/'+x.channel+'/'+x.message}));
}
export async function handleDiscordCompanion(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return json(404,{error:'Not found'});
 const url=new URL(request.url),leagueId=url.pathname.split('/').at(-1);
 if(!uuid.test(leagueId)||!['GET','POST'].includes(request.method))return json(400,{error:'Invalid request'});
 if(request.method==='POST'&&(request.headers.get('origin')!==url.origin||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')))return json(403,{error:'Invalid origin'});
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return json(401,{error:'Sign in first'});
  const a=await authorize(env,u,leagueId);if(!a)return json(403,{error:'Administrator access required'});
  const db=env.AUTH_DB,c=await current(db,leagueId),conn=connection(a.state),season=await activeSeason(db,leagueId);
  if(request.method==='GET'){
   const kind=url.searchParams.get('kind');
   if(kind&&!a.admin)return json(403,{error:'League administrator access required'});
   let entries=['trade','replay'].includes(kind)?await listInbox(db,c,season,kind):[];
   if(kind==='trade'&&entries.length){
    const {loadRosterEditor,rosterWritesEnabled}=await import('./lamina-roster-write.mjs');
    const r=await loadRosterEditor(db,u.id,u.email,leagueId,rosterWritesEnabled(env));
    if(r.status===200&&r.body.season?.id===season.id){
     const info=r.body,done=[...(info.pending||[]),...(info.applied||[])].map(x=>String(x.reason||''));
     entries=entries.filter(x=>!done.some(reason=>reason.includes('[Discord '+x.message+']'))).map(x=>({...x,proposal:proposeTrade(x.payload.trade,info)}));
    }
   }
   return json(200,{connection:conn,settings:settings(c),seasonId:season?.id||null,canConfigure:a.site,entries});
  }
  const raw=await request.text();if(raw.length>6000)return json(413,{error:'Request too large'});
  let p;try{p=JSON.parse(raw);}catch{return json(400,{error:'Invalid request'});}
  if(p.action==='configure'){
   if(!a.site||!conn||p.confirm!==true)return json(403,{error:'Site administrator and connected results channel required'});
   const tradeChannel=String(p.tradeChannelId||'').trim()||null;
   if(tradeChannel&&(!snow.test(tradeChannel)||tradeChannel===conn.channelId))return json(400,{error:'Choose a separate valid trade channel ID'});
   if(p.tradeEnabled===true&&!tradeChannel)return json(400,{error:'Trade channel ID required'});
   if(tradeChannel)await verifyChannel(env,tradeChannel,conn.guildId,[0,5]);
   if(p.replayEnabled===true)await verifyChannel(env,conn.channelId,conn.guildId,[0,5,15,16]);
   const commands=p.commandsEnabled===true,app=commands?await discord(env,'/applications/@me'):null;
   if(commands&&(!snow.test(app?.id)||!/^[a-f0-9]{64}$/i.test(app?.verify_key||'')))return json(409,{error:'Discord application identity unavailable'});
   if(commands&&await get(db,'SELECT league_id FROM lamina_discord_companion WHERE guild_id=? AND commands_enabled=1 AND league_id<>?',conn.guildId,leagueId))return json(409,{error:'Another league has commands enabled in this server'});
   if(tradeChannel&&await get(db,'SELECT league_id FROM lamina_discord_companion WHERE trade_channel_id=? AND league_id<>?',tradeChannel,leagueId))return json(409,{error:'Another league uses this trade channel'});
   const enabledAt=c?.trade_channel_id===tradeChannel&&c?.replay_enabled===Number(p.replayEnabled===true)&&c?.trade_enabled===Number(p.tradeEnabled===true)?c.enabled_at:now();
   const saved=await run(db,`INSERT INTO lamina_discord_companion(league_id,connection_revision,guild_id,results_channel_id,trade_channel_id,replay_enabled,trade_enabled,commands_enabled,application_id,verify_key,enabled_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM leagues l JOIN league_members m ON m.league_id=l.id AND m.user_id=? AND m.status='active' JOIN site_admins sa ON sa.user_id=m.user_id AND sa.status='active' AND lower(sa.role) IN ('admin','super_admin','superadmin') WHERE l.id=? AND l.status='active' AND json_extract(l.state,'$.discordMvpConnection.revision')=?)
      ON CONFLICT(league_id) DO UPDATE SET connection_revision=excluded.connection_revision,guild_id=excluded.guild_id,results_channel_id=excluded.results_channel_id,trade_channel_id=excluded.trade_channel_id,replay_enabled=excluded.replay_enabled,trade_enabled=excluded.trade_enabled,commands_enabled=excluded.commands_enabled,application_id=excluded.application_id,verify_key=excluded.verify_key,enabled_at=excluded.enabled_at,lease_until=0,lease_id=NULL`,
      leagueId,conn.revision,conn.guildId,conn.channelId,tradeChannel,Number(p.replayEnabled===true),Number(p.tradeEnabled===true),Number(commands),app?.id||null,app?.verify_key||null,enabledAt,u.id,leagueId,conn.revision);
   if(!saved.meta?.changes)return json(409,{error:'Settings changed. Refresh.'});
   if(commands)for(const command of [{name:'roster',description:'Current published franchise roster',options:[{type:3,name:'name',description:'Exact franchise name',required:true}]},{name:'fixture',description:'Next fixture without a verified result',options:[{type:3,name:'name',description:'Exact franchise name',required:true}]},{name:'rules',description:'Open Lamina for league rules'},{name:'standings',description:'Current conference standings'},{name:'schedule',description:'Published fixtures for a week',options:[{type:3,name:'week',description:'Published week label',required:true}]},{name:'stats',description:'Current season Pokémon stats',options:[{type:3,name:'pokemon',description:'Exact Pokémon or form name',required:true}]},{name:'coach',description:'Current season coach record',options:[{type:3,name:'name',description:'Coach, Showdown or franchise name',required:true}]},{name:'team',description:'Current season franchise standings',options:[{type:3,name:'name',description:'Exact franchise name',required:true}]}])await discord(env,'/applications/'+app.id+'/guilds/'+conn.guildId+'/commands',{method:'POST',body:command});
   return json(200,{saved:true,settings:settings(await current(db,leagueId))});
  }
  if(!a.admin||!c||!season)return json(403,{error:'Connected league administrator access required'});
  if(p.action==='scan')return json(200,await scan(env,c,{recent:true}));
  if(p.action==='verify-source'){
   if(p.kind!=='trade'||!snow.test(p.key)||p.seasonId!==season.id||!c.trade_enabled)return json(400,{error:'Invalid source'});
   const row=await get(db,"SELECT channel_id,message_id,payload FROM lamina_discord_inbox WHERE league_id=? AND season_id=? AND connection_revision=? AND kind='trade' AND source_key=? AND state='pending'",leagueId,season.id,c.connection_revision,p.key);
   if(!row||row.channel_id!==c.trade_channel_id||!snow.test(row.message_id))return json(409,{error:'Source is no longer pending. Refresh.'});
   await verifyChannel(env,row.channel_id,c.guild_id,[0,5]);
   const message=await discord(env,'/channels/'+row.channel_id+'/messages/'+row.message_id),prior=JSON.parse(row.payload);
   if(message.id!==row.message_id||message.channel_id!==row.channel_id||message.content!==prior.content||message.author?.id!==prior.authorId)return json(409,{error:'Discord message changed. Scan again and review the latest version.'});
   return json(200,{verified:true});
  }
  if(p.action==='dismiss'||p.action==='handled'){
   if(!['replay','trade'].includes(p.kind)||typeof p.key!=='string'||p.key.length>250||p.seasonId!==season.id||p.confirm!==true)return json(400,{error:'Invalid review entry'});
   await run(db,"UPDATE lamina_discord_inbox SET state=? WHERE league_id=? AND season_id=? AND connection_revision=? AND kind=? AND source_key=? AND state='pending'",p.action==='dismiss'?'dismissed':'handled',leagueId,season.id,c.connection_revision,p.kind,p.key);
   return json(200,{saved:true});
  }
  return json(400,{error:'Unknown action'});
 }catch(e){return json(503,{error:/^(Bot token|Discord|Channel)/.test(e?.message)?e.message:'Discord companion unavailable. Apply migration 016 and retry.'});}
}
const bytes=hex=>Uint8Array.from(hex.match(/../g).map(x=>parseInt(x,16)));
export async function verifyDiscordSignature(key,signature,ts,body,at=now()){
 if(!/^[a-f0-9]{64}$/i.test(key||'')||!/^[a-f0-9]{128}$/i.test(signature||'')||!/^\d{10}$/.test(ts||'')||Math.abs(at-Number(ts)*1000)>300000)return false;
 try{
  const pub=await crypto.subtle.importKey('raw',bytes(key),{name:'Ed25519'},false,['verify']);
  return await crypto.subtle.verify('Ed25519',pub,bytes(signature),new TextEncoder().encode(ts+body));
 }catch{return false;}
}
const safeText=x=>plain(x).replace(/([\\*`_~|<>@#])/g,'\\$1');
const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
async function commandText(db,c,p){
 const season=await activeSeason(db,c.league_id);if(!season)return 'There is no active season in this league.';
 if(p.data.name==='rules')return {title:'League rules',description:'Open your league on Lamina to view its rules and settings.',color:0x648bc1,url:'https://laminaapp.org'};
 const option=p.data?.options?.[0]?.value;if(p.data.name!=='standings'&&(typeof option!=='string'||!option.trim()||option.length>100))return 'Enter an exact name.';
 const {readSeasonReplayInputs,fixtureStatRows,projectReplayFacts,rosterAtWeek,formId}=await import('./lamina-replay-facts.mjs');
 const raw=await readSeasonReplayInputs(db,c.league_id,season.id,{coachNames:true}),rows=raw.rows.filter(r=>r.source==='league_replays');
 const header=safeText(c.league_name)+' · '+safeText(season.name);
 if(p.data.name==='roster'){
  const {projectRosters,readSeasonSnapshot}=await import('./lamina-ownership.mjs');
  const data=readSeasonSnapshot(season.data),rosters=projectRosters(data);
  const team=rosters.status==='published'&&rosters.teams.find(t=>norm(t.franchiseName)===norm(option));
  if(!team)return 'No published roster matches that franchise.';
  const colour=data.settings?.teamColors?.[team.franchiseName];
  return {title:safeText(team.franchiseName)+' · Roster',description:header+'\n\n'+team.pokemon.map(m=>safeText(m.name)).join(' · ').slice(0,3500),color:typeof colour==='string'&&/^#[0-9a-f]{6}$/i.test(colour)?parseInt(colour.slice(1),16):0x648bc1,footer:{text:'Lamina · Published roster'}};
 }
 if(p.data.name==='schedule'){
  const {projectPublishedFixtures}=await import('./lamina-fixtures.mjs');
  const round=projectPublishedFixtures(season.data).rounds.find(r=>norm(r.week)===norm(option)||norm(r.week)===norm('Week '+option));
  if(!round)return 'No published fixtures match that week.';
  return {title:safeText(round.week)+' · Schedule',description:header+'\n\n'+round.matches.slice(0,20).map(m=>safeText(m.home)+' vs '+safeText(m.away)).join('\n').slice(0,3500),color:0x648bc1,footer:{text:'Lamina · Published fixtures'}};
 }
 if(p.data.name==='stats'){
  const {tradeFormKey}=await import('./lamina-discord-trades.mjs');
  const filtered=fixtureStatRows(rows,raw.aliases,season.data);
  const movements=await all(db,'SELECT id,transaction_type AS transactionType,operations,metadata,created_at AS createdAt FROM admin_roster_transactions WHERE league_id=? AND season_id=? ORDER BY created_at DESC,id DESC LIMIT 1001',c.league_id,season.id);
  const cache=new Map(),facts=projectReplayFacts(filtered,raw.aliases,{rosterForWeek:week=>{if(!cache.has(week))cache.set(week,rosterAtWeek(season.data,movements,week,{historyComplete:movements.length<=1000,weeklyEligibility:true}));return cache.get(week);},allowObservedTiming:true});
  const k=tradeFormKey(option),hits=facts.pokemon.filter(r=>tradeFormKey(r.formId)===k||tradeFormKey(r.species)===k||formId(option)===r.formId);
  if(!hits.length)return header+'\nNo recorded statistics for that exact Pokémon form.';
  if(new Set(hits.map(r=>r.formId)).size!==1)return 'Several forms match. Enter the exact form name.';
  const sum=key=>hits.reduce((n,r)=>n+(Number(r[key])||0),0);
  const games=sum('games'),kills=sum('kills'),deaths=sum('deaths'),assists=sum('assists');
  const sprite=String(hits[0].species||'').toLowerCase().replace(/[^a-z0-9-]/g,'');
  return {title:safeText(hits[0].species).slice(0,256),description:header.slice(0,4096),color:0x648bc1,...(/^[a-z0-9-]{1,80}$/.test(sprite)?{thumbnail:{url:'https://play.pokemonshowdown.com/sprites/gen5/'+sprite+'.png'}}:{}),fields:[
   {name:'Appearances',value:String(games),inline:true},{name:'KOs',value:String(kills),inline:true},{name:'Deaths',value:String(deaths),inline:true},
   {name:'Assists',value:String(assists),inline:true}],
   footer:{text:facts.truncated||raw.limited?'Lamina · Limited results. See website for details.':'Lamina · Recorded season statistics'},url:'https://laminaapp.org'};

 }
 if(['coach','team','standings','fixture'].includes(p.data.name)){
  const [{projectLadder},{projectPublishedFixtures}]=await Promise.all([import('./lamina-ladder.mjs'),import('./lamina-fixtures.mjs')]);
  const people=await all(db,`SELECT f.id AS franchiseId,f.name AS franchiseName,p.username AS coachName,sm.status AS participation
   FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active'
   JOIN league_members m ON m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active'
   JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=? AND sm.status='participating'
   LEFT JOIN profiles p ON p.id=a.user_id WHERE a.league_id=? AND a.status='active' LIMIT 201`,season.id,c.league_id);
  if(people.length>200)return 'Coach directory is incomplete. Use Lamina.';
  if(p.data.name==='standings'){
   const ladder=projectLadder(season.data,projectPublishedFixtures(season.data),people,rows,raw.aliases);
   return {title:'Conference standings',description:header,color:0x648bc1,fields:ladder.groups.slice(0,10).map(g=>({name:safeText(g.name).slice(0,256),value:g.standings.slice(0,10).map(t=>'**'+t.rank+'.** '+safeText(t.team)+' · '+t.wins+'–'+t.losses).join('\n').slice(0,1024)||'No standings'})),footer:{text:'Lamina · Current season'}};
  }
  const key=norm(option),matches=people.filter(x=>(['team','fixture'].includes(p.data.name)?[x.franchiseName]:[x.coachName,x.franchiseName,...raw.aliases.filter(a=>a.franchiseId===x.franchiseId).map(a=>a.showdownUsername)]).some(n=>norm(n)===key));
  if(matches.length!==1)return matches.length?'Multiple coaches match. Use the exact franchise name.':'No participating coach matches that name.';
  const coach=matches[0],ladder=projectLadder(season.data,projectPublishedFixtures(season.data),people,rows,raw.aliases);
  if(p.data.name==='fixture'){
   const rounds=projectPublishedFixtures(season.data).rounds;
   const pending=rounds.flatMap(r=>r.matches.map(m=>({...m,week:r.week}))).find(m=>[m.home,m.away].includes(coach.franchiseName)&&!ladder.matchResults.some(x=>x.week===m.week&&x.home===m.home&&x.away===m.away));
   if(!pending)return 'No remaining published fixture without a verified result.';
   return {title:safeText(pending.week)+' · Fixture',description:header+'\n\n**'+safeText(pending.home)+' vs '+safeText(pending.away)+'**',color:0x648bc1,footer:{text:'Lamina · Awaiting verified result'}};
  }
  const standing=ladder.groups.flatMap(g=>g.standings).find(t=>t.team===coach.franchiseName);
  if(!standing)return 'No verified standings for that coach.';
  const colour=season.data?.settings?.teamColors?.[coach.franchiseName];
  const embedColour=typeof colour==='string'&&/^#[0-9a-f]{6}$/i.test(colour)?parseInt(colour.slice(1),16):0x648bc1;
  return {title:safeText(p.data.name==='team'?coach.franchiseName:coach.coachName||coach.franchiseName).slice(0,256),description:(header+'\n'+safeText(p.data.name==='team'?coach.coachName||coach.franchiseName:coach.franchiseName)).slice(0,4096),color:embedColour,fields:[
   {name:'Record',value:standing.wins+'–'+standing.losses,inline:true},...(p.data.name==='team'?[{name:'Conference standing',value:'#'+standing.rank,inline:true},{name:'Differential',value:String(standing.differential),inline:true}]:[{name:'Recent form',value:standing.recent?.join(' ')||'No completed games',inline:true}])],
   footer:{text:'Lamina · Recorded season results'},url:'https://laminaapp.org'};

 }
 return 'Unknown command.';
}
export async function handleDiscordInteraction(request,env,ctx){
 if(request.method!=='POST'||env.AUTH_PILOT_ENABLED!=='true')return json(404,{error:'Not found'});
 const raw=await request.text();if(raw.length>32000)return json(413,{error:'Request too large'});
 let p;try{p=JSON.parse(raw);}catch{return json(401,{error:'Invalid signature'});}
 if(!snow.test(p?.application_id)&&p?.type!==1)return json(401,{error:'Invalid signature'});
 let keys;try{keys=snow.test(p?.application_id)?await all(env.AUTH_DB,scopedSQL+' WHERE c.application_id=? AND c.commands_enabled=1 LIMIT 100',p.application_id):await all(env.AUTH_DB,scopedSQL+' WHERE c.commands_enabled=1 LIMIT 100');}catch{return json(401,{error:'Invalid signature'});}
 const key=[...new Set(keys.map(c=>c.verify_key))];
 if(key.length!==1||!await verifyDiscordSignature(key[0],request.headers.get('X-Signature-Ed25519'),request.headers.get('X-Signature-Timestamp'),raw))return json(401,{error:'Invalid signature'});
 if(p.type===1)return json(200,{type:1});
 const c=keys.find(x=>x.guild_id===p.guild_id);
 if(p.type!==2||!c||!['stats','coach','team','rules','standings','schedule','roster','fixture'].includes(p.data?.name)||!snow.test(p.id)||!p.member?.user?.id||typeof p.token!=='string'||!/^[A-Za-z0-9._-]{10,300}$/.test(p.token))return json(200,{type:4,data:{content:'This command is not enabled for this server.',flags:64,allowed_mentions:{parse:[]}}});
 ctx.waitUntil((async()=>{
  let content;try{content=await commandText(env.AUTH_DB,c,p);}catch{content='Unable to calculate verified league statistics right now. Try again later.';}
  try{await discord(env,'/webhooks/'+p.application_id+'/'+p.token+'/messages/@original',{method:'PATCH',auth:false,body:{...(typeof content==='string'?{content:content.slice(0,1900)}:{content:'',embeds:[content],components:[{type:1,components:[{type:2,style:5,label:'View on Lamina',url:'https://laminaapp.org'}]}]}),allowed_mentions:{parse:[]}}});}catch{/* Do not log interaction tokens or private request details. */}
 })());
 return json(200,{type:5});
}
