/**
 * Lamina ladder: verified, fixture-driven read model.
 * A replay must be explicitly mapped to both fixture franchises and have
 * complete surviving-Pokémon evidence before contributing W/L or differential.
 * Never infer a match result from K/D totals or the existence of a replay.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const canon=x=>String(x??'').trim().toLowerCase();
const username=x=>canon(x).replace(/[^a-z0-9]/g,'');
const species=x=>canon(x).replace(/[^a-z0-9]/g,'');
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-robots-tag':'noindex, nofollow'
}});
const parse=x=>{try{const a=typeof x==='string'?JSON.parse(x):x;return a&&typeof a==='object'&&!Array.isArray(a)?a:null;}catch{return null;}};
const week=x=>{const v=canon(x);const m=v.match(/^(?:week\s*)?([0-9]{1,3})$/);return m?String(Number(m[1])):v;};
function replayRemaining(r,side){
 const roster=r?.teamRoster?.[side];
 if(!Array.isArray(roster)||roster.length<1||roster.length>6)return null;
 const ids=roster.map(species);
 if(ids.some(x=>!x)||new Set(ids).size!==ids.length)return null;
 const fainted=new Set();
 for(const mon of Object.values(r.mons||{})){
  if(mon?.side===side&&Number(mon.deaths)>0&&ids.includes(species(mon.species)))fainted.add(species(mon.species));
 }
 return ids.length-fainted.size;
}
function aliases(rows){
 // Canonical user-to-franchise identities come from D1 league-scoped account
 // aliases and current active assignments, NEVER a stale season teamMap.
 const map=new Map(),ambiguous=new Set();
 for(const row of rows||[]){
  const key=username(row.showdownUsername),team=row.franchiseName;
  if(!key||!team||typeof team!=='string')continue;
  if(map.has(key)&&canon(map.get(key))!==canon(team))ambiguous.add(key);
  else map.set(key,team.trim());
 }
 for(const key of ambiguous)map.delete(key);
 return map;
}
function parsedReplay(row,known,aliasMap){
 const r=parse(row.replayData??row.replay_data);
 if(!r?.players?.p1||!r?.players?.p2||!r?.winner)return null;
 const teamFor=x=>{
   const linked=aliasMap.get(username(x))||x;
   return known.get(canon(linked))||null;
 };
 const p1=teamFor(r.players.p1),p2=teamFor(r.players.p2);
 if(!p1||!p2||p1===p2)return null;
 const winner=canon(r.winner)===canon(r.players.p1)?p1:canon(r.winner)===canon(r.players.p2)?p2:null;
 if(!winner)return null;
 const p1Score=replayRemaining(r,'p1'),p2Score=replayRemaining(r,'p2');
 if(p1Score===null||p2Score===null)return null;
 const w=winner===p1?p1Score:p2Score,l=winner===p1?p2Score:p1Score;
 if(w<=l)return null;
 const damage={p1:0,p2:0};
 for(const mon of Object.values(r.mons||{})){
   if(mon?.side!=='p1'&&mon?.side!=='p2')continue;
   const n=Number(mon.damageDealt);
   if(Number.isFinite(n)&&n>=0)damage[mon.side]+=n;
 }
 return {week:week(r.week),p1,p2,winner,winnerScore:w,loserScore:l,damage};
}
function rank(a,b){return b.wins-a.wins||b.diff-a.diff||b.damageDealt-a.damageDealt||a.team.localeCompare(b.team,undefined,{sensitivity:'base'});}
function indexName(map,name){return map.get(canon(name));}
/**
 * Takes only the season's published participant directory, published fixture,
 * and scoped replay records. Returns public standings, never raw match data.
 */
export function projectLadder(snapshot,fixture,participants,replayRows,aliasRows=[]){
 const data=parse(snapshot);
 if(!data?.settings||!Array.isArray(fixture?.rounds))throw Error('Invalid ladder source');
 const names=new Map();
 for(const row of participants||[]){
  if(row.participation!=='participating')continue;
  const name=typeof row.franchiseName==='string'?row.franchiseName.trim():'';
  if(name&&name.length<=160)names.set(canon(name),name);
 }
 const mappings=aliases(aliasRows);
 const parsed=[];const seen=new Set();let unreadableReplayCount=0;
 for(const row of replayRows||[]){
  const id=String(row.replayId||row.replay_id||'');
  if(!id||id.startsWith('__')||seen.has(id))continue;
  seen.add(id);
  const result=parsedReplay(row,names,mappings);
  if(result)parsed.push(result);else unreadableReplayCount++;
 }
 const config=data.settings;
 const confMap=config.franchises&&typeof config.franchises==='object'&&!Array.isArray(config.franchises)?config.franchises:{};
 const confNames=config.conferenceNames||{};
 const conferenceFor=name=>{
   const entry=Object.entries(confMap).find(([label])=>canon(label)===canon(name));
   return entry?.[1]==='a'||entry?.[1]==='b'?entry[1]:'unassigned';
 };
 const standings=new Map([...names].map(([key,name])=>[key,{
   team:name,conference:conferenceFor(name),games:0,wins:0,losses:0,diff:0,
   damageDealt:0,form:[],unverified:0
 }]));
 let played=0,unverified=0;
 for(const round of fixture.rounds){
  for(const match of round.matches||[]){
   const home=indexName(standings,match.home),away=indexName(standings,match.away);
   if(!home||!away||home===away)continue;
   const key=[canon(home.team),canon(away.team)].sort().join('|');
   const results=parsed.filter(r=>r.week===week(round.week)&&[canon(r.p1),canon(r.p2)].sort().join('|')===key);
   if(results.length!==1){unverified++;home.unverified++;away.unverified++;continue;}
   const result=results[0],winner=indexName(standings,result.winner);
   if(!winner){unverified++;continue;}
   const loser=winner===home?away:home,margin=result.winnerScore-result.loserScore;
   winner.wins++;winner.games++;winner.diff+=margin;winner.form.push('W');
   loser.losses++;loser.games++;loser.diff-=margin;loser.form.push('L');
   indexName(standings,result.p1).damageDealt+=result.damage.p1;
   indexName(standings,result.p2).damageDealt+=result.damage.p2;
   played++;
  }
 }
 // Manual corrections are baselines through a named fixture round, not
 // permanent overrides. A legacy plain number remains a permanent correction.
 const corrections=config.ladderDifferentials&&typeof config.ladderDifferentials==='object'&&!Array.isArray(config.ladderDifferentials)
  ?config.ladderDifferentials:{};
 let corrected=0;
 const rounds=fixture.rounds;
 for(const item of standings.values()){
  const entry=Object.entries(corrections).find(([name])=>canon(name)===canon(item.team));
  if(!entry)continue;
  const raw=entry[1];
  const isObj=raw!==null&&typeof raw==='object'&&!Array.isArray(raw);
  const n=Number(isObj?raw.value:raw);
  if(raw===''||!Number.isFinite(n))continue;
  if(isObj){
   const cutoff=Number(raw.throughRoundIndex);
   if(!Number.isInteger(cutoff)||cutoff<0||cutoff>=rounds.length)continue;
   let after=0;
   for(let i=cutoff+1;i<rounds.length;i++){
    const round=rounds[i];
    for(const match of round.matches||[]){
     const key=[canon(match.home),canon(match.away)].sort().join('|');
     const outcomes=parsed.filter(r=>r.week===week(round.week)&&[canon(r.p1),canon(r.p2)].sort().join('|')===key);
     if(outcomes.length!==1)continue;
     const r=outcomes[0],margin=r.winnerScore-r.loserScore;
     if(canon(r.winner)===canon(item.team))after+=margin;
     else if(canon(match.home)===canon(item.team)||canon(match.away)===canon(item.team))after-=margin;
    }
   }
   item.diff=n+after;
  }else item.diff=n;
  corrected++;
 }
 const groups=[
  {code:'a',name:String(confNames.a||'Conference A')},
  {code:'b',name:String(confNames.b||'Conference B')},
  {code:'unassigned',name:'Unassigned'}
 ].map(({code,name})=>({code,name,standings:[...standings.values()].filter(t=>t.conference===code).sort(rank).map((t,i)=>({
  rank:i+1,team:t.team,games:t.games,wins:t.wins,losses:t.losses,winPercent:t.games?Math.round(1000*t.wins/t.games)/10:null,
  differential:t.diff,damageDealt:Math.round(t.damageDealt*10)/10,recent:t.form.slice(-4),unverified:t.unverified,
  finalsPlace:code!=='unassigned'&&i<Math.max(0,Math.min(32,Number(config.qualificationPlaces)||6))
 }))})).filter(group=>group.standings.length);
 return {status:'verified_fixture_based',groups,playedMatches:played,
  unverifiedMatches:unverified,unreadableReplayCount,manualCorrections:corrected,
  replayRowsInspected:seen.size,
  note:'Fixture W/L and differential require verified replay evidence and current D1 franchise aliases. Missing or ambiguous results are unverified.'};
}
async function participants(db,leagueId,seasonId){
 const out=await db.prepare(`SELECT f.name AS franchiseName,sm.status AS participation
 FROM franchise_assignments a
 JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id
 JOIN league_members m ON m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active'
 LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=?
 WHERE a.league_id=? AND a.status='active' AND f.status='active'
 ORDER BY f.name LIMIT 200`).bind(seasonId,leagueId).all();
 return out.results||[];
}
async function assignedAliases(db,leagueId,seasonId){
 const result=await db.prepare(`SELECT a.showdown_username AS showdownUsername,f.name AS franchiseName
 FROM showdown_account_aliases a
 JOIN franchise_assignments fa ON fa.user_id=a.user_id AND fa.league_id=a.league_id AND fa.status='active'
 JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active'
 JOIN league_members lm ON lm.user_id=a.user_id AND lm.league_id=a.league_id AND lm.status='active'
 JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id
  AND sm.season_id=? AND sm.status='participating'
 WHERE a.league_id=? LIMIT 500`).bind(seasonId,leagueId).all();
 return result.results||[];
}
async function replayRows(db,leagueId,seasonId){
 const sql=`SELECT replay_id AS replayId,replay_data AS replayData FROM league_replays
 WHERE league_id=? AND season_id=? LIMIT 1501`;
 const primary=await db.prepare(sql).bind(leagueId,seasonId).all();
 const secondary=await db.prepare(`SELECT replay_id AS replayId,replay_data AS replayData FROM replays
 WHERE league_id=? AND season_id=? LIMIT 1501`).bind(leagueId,seasonId).all();
 const rows=new Map();
 for(const item of [...(primary.results||[]),...(secondary.results||[])]){
  if(!item.replayId||item.replayId.startsWith('__')||rows.has(item.replayId))continue;
  rows.set(item.replayId,item);
 }
 return {rows:[...rows.values()],partial:(primary.results||[]).length>1500||(secondary.results||[]).length>1500};
}
export async function loadLadder(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const season=await db.prepare(`SELECT id AS seasonId,name AS seasonName,data AS seasonData
 FROM league_seasons WHERE league_id=? AND status='active'
 ORDER BY created_at DESC,id DESC LIMIT 1`).bind(leagueId).first();
 const scope={leagueId,leagueName:access.body.league.leagueName};
 if(!season)return {status:200,body:{league:scope,season:null,readOnly:true,status:'no_active_season',groups:[]}};
 const fixture=projectPublishedFixtures(season.seasonData);
 const people=await participants(db,leagueId,season.seasonId);
 const replay=await replayRows(db,leagueId,season.seasonId);
 const aliasRows=await assignedAliases(db,leagueId,season.seasonId);
 const projected=projectLadder(season.seasonData,fixture,people,replay.rows,aliasRows);
 return {status:200,body:{league:scope,season:{id:season.seasonId,name:season.seasonName},readOnly:true,
    ...projected,partialReplayIndex:replay.partial,source:'cloudflare-d1-staging'}};
}
export async function handlePilotLadder(request,env,ctx,getSession){
 if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return reply(503,{error:'Ladder unavailable'});
 const match=new URL(request.url).pathname.match(/^\\/api\\/pilot\\/ladder\\/([^/]+)$/);
 if(!match||!uuid.test(match[1]))return reply(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session verification unavailable'});}
 if(!session?.session?.id||!session.user?.id||!session.user?.email)return reply(401,{error:'Sign in to the pilot first'});
 if(canon(session.user.email)!==canon(env.AUTH_PILOT_EMAIL))return reply(403,{error:'Outside pilot'});
 try{
  const result=await loadLadder(env.AUTH_DB,session.user.id,session.user.email,match[1]);
  return reply(result.status,result.body);
 }catch(e){
  console.warn('[Lamina ladder] projection failed:',e?.message||'unknown');
  return reply(503,{error:'Ladder data unavailable'});
 }
}
