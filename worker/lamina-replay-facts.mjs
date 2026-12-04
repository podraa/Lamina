import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina canonical replay fact read model.
 * Input is ONLY previously processed replays from D1, never a second parser.
 * UUID-to-franchise lookup uses active league-scoped Showdown alias assignments.
 * No raw replay JSON, private account IDs, or parser internals leave the Worker.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {buildStatsDetail,publicStatsDetail} from './lamina-stats-detail.mjs';
import {siteAdminFor} from './lamina-admin.mjs';

const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const norm=x=>String(x??'').trim().toLowerCase();
const showdown=x=>norm(x).replace(/[^a-z0-9]/g,'');
const parse=x=>{try{const obj=typeof x==='string'?JSON.parse(x):x;return obj&&typeof obj==='object'&&!Array.isArray(obj)?obj:null;}catch{return null;}};
const integer=x=>{const n=Number(x);return Number.isFinite(n)&&n>=0&&n<10000?n:0;};
const resp=(status,value)=>new Response(JSON.stringify(value),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-robots-tag':'noindex, nofollow'
}});
export function formId(name){
 let id=norm(name).replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m')
   .replace(/[.:_]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
 const pre=id.match(/^mega-(.+?)(?:-([xyz]))?$/);
 if(pre)id=pre[1]+'-mega'+(pre[2]?'-'+pre[2]:'');
 const primal=id.match(/^primal-(kyogre|groudon)$/);
 if(primal)id=primal[1]+'-primal';
 const ending=id.match(/^(.+)-mega([xyz])$/);
 if(ending)id=ending[1]+'-mega-'+ending[2];
 return id;
}
function permanentBase(id){
 const match=id.match(/^(.+)-mega(?:-[xyz])?$/);
 if(match)return match[1];
 const primal=id.match(/^(kyogre|groudon)-primal$/);
 return primal?.[1]||null;
}
function resolvedAliases(rows){
 const map=new Map(),bad=new Set();
 for(const a of rows||[]){
  const key=showdown(a.showdownUsername);
  const id=String(a.franchiseId||'').trim();
  const team=String(a.franchiseName||'').trim();
  if(!key||!id||!team)continue;
  const obj={franchiseId:id,franchiseName:team};
  if(map.has(key)&&map.get(key).franchiseId!==id)bad.add(key);
  else map.set(key,obj);
 }
 for(const key of bad)map.delete(key);
 return map;
}
/** D1-scoped aliases are the only replay-to-franchise authority. */
export async function readSeasonReplayInputs(db,leagueId,seasonId){
 const [primary,secondary,aliases]=await Promise.all([
   db.prepare(`SELECT replay_id AS replayId,replay_data AS replayData FROM league_replays
     WHERE league_id=? AND season_id=? ORDER BY replay_id LIMIT 1501`).bind(leagueId,seasonId).all(),
   db.prepare(`SELECT replay_id AS replayId,replay_data AS replayData FROM replays
     WHERE league_id=? AND season_id=? ORDER BY replay_id LIMIT 1501`).bind(leagueId,seasonId).all(),
   db.prepare(`SELECT a.showdown_username AS showdownUsername,f.id AS franchiseId,f.name AS franchiseName
     FROM showdown_account_aliases a
     JOIN franchise_assignments fa ON fa.user_id=a.user_id AND fa.league_id=a.league_id AND fa.status='active'
     JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active'
     JOIN league_members lm ON lm.user_id=a.user_id AND lm.league_id=a.league_id AND lm.status='active'
     JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id
        AND sm.season_id=? AND sm.status='participating'
     WHERE a.league_id=? LIMIT 501`).bind(seasonId,leagueId).all()
 ]);
 const byId=new Map();
 for(const row of [...(primary.results||[]),...(secondary.results||[])]){
   const id=String(row.replayId||'');
   if(!id||id.startsWith('__'))continue;
   const parsed=parse(row.replayData);
   const existing=byId.get(id);
   // A richer processed record takes precedence over an unprocessed placeholder.
   if(!existing||(parsed?.players&&parsed?.mons&&!existing.valid))
     byId.set(id,{replayId:id,replayData:row.replayData,valid:!!(parsed?.players&&parsed?.mons)});
 }
 const rows=[...byId.values()].map(({replayId,replayData})=>({replayId,replayData}));
 return {rows,aliases:aliases.results||[],
   partial:(primary.results||[]).length>1500||(secondary.results||[]).length>1500||(aliases.results||[]).length>500};
}
export function projectReplayFacts(replayRows,aliasRows=[],{scouting=false}={}){
 const map=resolvedAliases(aliasRows),output=new Map(),seen=new Set();
 let attributed=0,skipped=0,partialRows=0;const history=[],observations=new Map();
 for(const raw of replayRows||[]){
  const id=String(raw.replayId||raw.replay_id||'');
  if(!id||id.startsWith('__')||seen.has(id))continue;
  seen.add(id);
  const r=parse(raw.replayData??raw.replay_data);
  const p1=map.get(showdown(r?.players?.p1)),p2=map.get(showdown(r?.players?.p2));
  if(!r?.mons||typeof r.mons!=='object'||!p1||!p2||p1.franchiseId===p2.franchiseId){skipped++;continue;}
  attributed++;
  if(scouting&&/^[a-z0-9-]{5,180}$/i.test(id))history.push({id,week:String(r.week??'Unassigned').slice(0,80),teams:[p1.franchiseName,p2.franchiseName],franchiseIds:[p1.franchiseId,p2.franchiseId],winner:showdown(r.winner)===showdown(r.players.p1)?p1.franchiseName:showdown(r.winner)===showdown(r.players.p2)?p2.franchiseName:null});
  for(const [side,franchise] of [['p1',p1],['p2',p2]]){
   const mons=Object.values(r.mons).filter(m=>m&&m.side===side&&typeof m.species==='string'&&formId(m.species));
   const specials=new Map(),ambiguous=new Set();
   for(const m of mons){
     const key=formId(m.species),base=permanentBase(key);
     if(base){if(specials.has(base)&&specials.get(base)!==key)ambiguous.add(base);else specials.set(base,key);}
   }
   for(const base of ambiguous)specials.delete(base);
   const actual=key=>specials.get(key)||key;
   const brought=r?.teamRoster?.[side];
   const hasBrought=Array.isArray(brought)&&brought.length>0&&brought.length<=6;
   const seenBrought=new Set();
   const add=(key,label,stats={},games=0)=>{
     if(!key)return;
     const compound=franchise.franchiseId+'|'+key;
     let entry=output.get(compound);
     if(!entry){
       entry={franchiseId:franchise.franchiseId,franchiseName:franchise.franchiseName,
         formId:key,species:label,games:0,kills:0,deaths:0,damageDealt:0,damageTaken:0,assists:0,directDamage:0,indirectDamage:0,damageSplitKnown:true};
       output.set(compound,entry);
     }
     entry.games+=games;
     for(const col of ['kills','deaths','damageDealt','damageTaken','assists'])
       entry[col]+=integer(stats[col]);
     entry.directDamage+=integer(stats.directDamage);entry.indirectDamage+=integer(stats.indirectDamage);
     if(stats.damageSplitKnown===false)entry.damageSplitKnown=false;
   };
   if(hasBrought){
     for(const item of brought){
       const name=typeof item==='string'?item:item?.species||item?.name;
       if(typeof name!=='string'||!name.trim())continue;
       const key=actual(formId(name));
       if(seenBrought.has(key))continue;
       seenBrought.add(key);
       const observed=mons.find(m=>formId(m.species)===key);
       add(key,observed?.species||name,{},1);
     }
   }else partialRows++;
   const gameMoves=new Map();
   for(const m of mons){
     const key=actual(formId(m.species));
     if(scouting){const k=franchise.franchiseId+'|'+key,perGame=gameMoves.get(k)||new Map();for(const [name,uses] of Object.entries(m.moves||{}).slice(0,150)){if(typeof name!=='string'||name.length>100||!name.trim()||integer(uses)===0)continue;const mid=showdown(name),prior=perGame.get(mid)||{name,uses:0};prior.uses+=integer(uses);perGame.set(mid,prior);}gameMoves.set(k,perGame);}
     // Match original Stats damage semantics. Legacy parser versions assigned
     // all damage to direct; current versions explicitly record both classes.
     const legacy=Number(r.parserVersion||0)<3;
     const known=legacy||(m.directDamage!=null&&m.indirectDamage!=null&&Number.isFinite(Number(m.directDamage))&&Number(m.directDamage)>=0&&Number.isFinite(Number(m.indirectDamage))&&Number(m.indirectDamage)>=0);
     const direct=legacy?integer(m.damageDealt):integer(m.directDamage),indirect=legacy?0:integer(m.indirectDamage);
     const stat={kills:m.kills,deaths:m.deaths,damageDealt:known?direct+indirect:m.damageDealt,
       directDamage:direct,indirectDamage:indirect,damageSplitKnown:known,
       damageTaken:m.damageTaken,assists:Array.isArray(m.assistLog)?m.assistLog.length:m.assists};
     // Without a submitted roster, rely only on documented parser appearance.
     const games=hasBrought?0:Math.min(1,integer(m.appearances));
     add(key,key===formId(m.species)?m.species:mons.find(x=>formId(x.species)===key)?.species||m.species,stat,games);
   }
   if(scouting)for(const [k,moves] of gameMoves){const total=observations.get(k)||new Map();for(const [id,m] of moves){const v=total.get(id)||{name:m.name,uses:0,games:0};v.uses+=m.uses;v.games++;total.set(id,v);}observations.set(k,total);}
  }
 }
 const entries=[...output.values()].map(row=>({...row,
   ...(scouting?{observedMoves:[...(observations.get(row.franchiseId+'|'+row.formId)?.values()||[])].sort((a,b)=>b.games-a.games||b.uses-a.uses).slice(0,80)}:{}),
   kdRatio:row.deaths===0?null:Math.round(row.kills/row.deaths*100)/100
 })).sort((a,b)=>b.games-a.games||b.kills-a.kills||a.franchiseName.localeCompare(b.franchiseName)||a.formId.localeCompare(b.formId));
 return {status:seen.size===0?'no_replays':skipped||partialRows?'partial':'projected',
   replaysInspected:seen.size,replaysAttributed:attributed,unattributedReplays:skipped,partialSideRosters:partialRows,
   pokemon:entries.slice(0,2500),truncated:entries.length>2500,...(scouting?{history:history.slice(0,1500)}:{}),
   evidence:'processed_replay_facts',note:'Derived from imported processed replay records and D1 season-scoped aliases. Missing identities and unsupported records are excluded.'};
}
export async function loadPilotReplayFacts(db,userId,email,leagueId,{detail=false,diagnostics=false,scouting=false}={}){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const row=await db.prepare(`SELECT id AS seasonId,name AS seasonName FROM league_seasons
   WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1`).bind(leagueId).first();
 const league={leagueId,leagueName:access.body.league.leagueName};
 if(!row)return {status:200,body:{league,readOnly:true,status:'no_active_season',
   season:null,pokemon:[],source:'cloudflare-d1-staging'}};
 const showDiagnostics=detail&&diagnostics===true&&(await siteAdminFor(db,userId)).isSiteAdmin===true;
 const raw=await readSeasonReplayInputs(db,leagueId,row.seasonId);
 const facts=projectReplayFacts(raw.rows,raw.aliases,{scouting});
 return {status:200,body:{league,readOnly:true,season:{id:row.seasonId,name:row.seasonName},
   ...facts,...(detail?{detail:publicStatsDetail(buildStatsDetail(raw.rows,raw.aliases,projectReplayFacts,resolvedAliases,formId),showDiagnostics),diagnosticsAvailable:showDiagnostics}:{}),partialImport:raw.partial,source:'cloudflare-d1-staging'}};
}
export async function handlePilotReplayFacts(request,env,ctx,getSession){
 if(request.method!=='GET')return resp(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return resp(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return resp(503,{error:'Replay facts unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/replay-facts\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return resp(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return resp(503,{error:'Session verification unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return resp(401,{error:'Sign in to the pilot first'});
 if (!(await authorizedPilotAccount(env,user)))return resp(403,{error:'Outside pilot'});
 try{
   const result=await loadPilotReplayFacts(env.AUTH_DB,user.id,user.email,match[1],{scouting:new URL(request.url).searchParams.get('scouting')==='1',detail:new URL(request.url).searchParams.get('detail')==='1',diagnostics:new URL(request.url).searchParams.get('diagnostics')==='1'});
   return resp(result.status,result.body);
 }catch(e){console.warn('[Lamina replay facts] Request failed:',e?.message||'unknown');
   return resp(503,{error:'Replay facts unavailable'});}
}
