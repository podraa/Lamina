import {syncArchivedElo} from './lamina-elo-archive-sync.mjs';
import {historyCoachDirectory,historyAliasMap,coachKey} from './lamina-history-coaches.mjs';
import {siteAdminFor} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {archiveIds} from './lamina-parser-testing.mjs';
import {fetchReplay,replayId,validStartDate} from './lamina-replay-import.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const HISTORICAL_ELO_SCHEMA=["CREATE TABLE IF NOT EXISTS historical_elo_matches (\n league_id TEXT NOT NULL,\n replay_id TEXT NOT NULL,\n played_at INTEGER NOT NULL,\n p1_franchise_id TEXT NOT NULL,\n p2_franchise_id TEXT NOT NULL,\n winner_side TEXT NOT NULL CHECK(winner_side IN ('p1','p2')),\n p1_name TEXT NOT NULL,\n p2_name TEXT NOT NULL,\n imported_by TEXT NOT NULL,\n created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,\n PRIMARY KEY(league_id,replay_id),\n CHECK(p1_franchise_id <> p2_franchise_id),\n FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,\n FOREIGN KEY(p1_franchise_id,league_id) REFERENCES franchises(id,league_id) ON DELETE CASCADE,\n FOREIGN KEY(p2_franchise_id,league_id) REFERENCES franchises(id,league_id) ON DELETE CASCADE\n)","CREATE INDEX IF NOT EXISTS historical_elo_order ON historical_elo_matches(league_id,played_at,replay_id)"];
export async function ensureHistoricalEloSchema(db){
 const found=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name='historical_elo_matches') OR (type='index' AND name='historical_elo_order')").first();
 if(Number(found?.n)!==2)await db.batch(HISTORICAL_ELO_SCHEMA.map(sql=>db.prepare(sql)));
}
export const COACH_HISTORY_SCHEMA=[
 "CREATE TABLE IF NOT EXISTS historical_coach_elo (league_id TEXT NOT NULL,replay_id TEXT NOT NULL,played_at INTEGER NOT NULL,p1_coach TEXT NOT NULL,p2_coach TEXT NOT NULL,winner_side TEXT NOT NULL CHECK(winner_side IN ('p1','p2')),p1_name TEXT NOT NULL,p2_name TEXT NOT NULL,imported_by TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(league_id,replay_id),CHECK(p1_coach<>p2_coach),FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE)",
 "CREATE INDEX IF NOT EXISTS historical_coach_elo_order ON historical_coach_elo(league_id,played_at,replay_id)",
 "CREATE TABLE IF NOT EXISTS historical_coach_aliases (league_id TEXT NOT NULL,username_key TEXT NOT NULL,coach_id TEXT NOT NULL,actor_id TEXT NOT NULL,PRIMARY KEY(league_id,username_key),FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE)"
];
export async function ensureCoachHistorySchema(db){
 const found=await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('historical_coach_elo','historical_coach_elo_order','historical_coach_aliases')").first();
 if(Number(found?.n)!==3)await db.batch(COACH_HISTORY_SCHEMA.map(sql=>db.prepare(sql)));
}
export const canonicalReplayId=id=>String(id||'').toLowerCase().replace(/(-\d+)-[a-z0-9]{31}pw$/,'$1');
const cutoff=data=>{try{const d=JSON.parse(data).settings?.seasonStartDate;return validStartDate(d)?Date.parse(d)/1000:null;}catch{return null;}};
export function historicalOutcome(raw,id,before){
 const players=new Map(),wins=[];
 for(const line of String(raw?.log||'').split('\n')){
  const [,op,side,name]=line.split('|');
  if(op==='player'&&['p1','p2'].includes(side)&&name){if(players.has(side)&&players.get(side)!==name)throw Error('Player identity changed in log');players.set(side,name);}
  if(op==='win')wins.push(side);
  if(op==='tie')throw Error('Draws are not supported');
  if(op==='gametype'&&side!=='singles')throw Error('Only singles battles are supported');
 }
 const playedAt=raw?.uploadtime;
 if(!Number.isSafeInteger(playedAt)||playedAt<=0||before===null||playedAt>=before)throw Error('Replay must predate the configured current-season start date');
 const p1=players.get('p1'),p2=players.get('p2');
 if(!p1||!p2||p1===p2||wins.length!==1||![p1,p2].includes(wins[0]))throw Error('No unambiguous winner and two players');
 return {replayId:canonicalReplayId(id),playedAt,p1,p2,winnerSide:wins[0]===p1?'p1':'p2'};
}
const noCurrentDuplicate=`NOT EXISTS (SELECT 1 FROM league_replays r WHERE r.league_id=h.league_id AND r.season_id=? AND (r.replay_id=h.replay_id OR (substr(r.replay_id,1,length(h.replay_id)+1)=h.replay_id||'-' AND length(r.replay_id)=length(h.replay_id)+34))) AND NOT EXISTS (SELECT 1 FROM replays r WHERE r.league_id=h.league_id AND r.season_id=? AND (r.replay_id=h.replay_id OR (substr(r.replay_id,1,length(h.replay_id)+1)=h.replay_id||'-' AND length(r.replay_id)=length(h.replay_id)+34)))`;
export async function readHistoricalElo(db,league,season,seasonData){
 const before=cutoff(seasonData);if(before===null)return [];
 try{const result=await db.prepare(`SELECT h.replay_id AS replayId,h.played_at AS playedAt,h.p1_coach AS p1,h.p2_coach AS p2,h.p1_name AS p1Name,h.p2_name AS p2Name,h.winner_side AS winnerSide FROM historical_coach_elo h WHERE h.league_id=? AND h.played_at<? AND ${noCurrentDuplicate} ORDER BY h.played_at,h.replay_id LIMIT 10001`).bind(league,before,season,season).all();if(result.results.length>10000)throw Error('Historical Elo capacity exceeded');return result.results;}catch(e){if(/no such table: historical_coach_elo/i.test(String(e?.message)))return [];throw e;}
}
const userKey=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function historicalMapping(rows,player){
 const key=userKey(player),ids=new Set(rows.filter(r=>userKey(r.username)===key).map(r=>r.franchiseId||null));
 return key&&ids.size===1?[...ids][0]:null;
}
export const guestCoach=player=>{const key=userKey(player);return key?'guest:'+key:null;};
export function coachSuggestion(archive,aliases,player){
 const key=userKey(player);if(!key)return null;
 const old=archive.filter(r=>userKey(r.username)===key);
 const ids=new Set(old.map(r=>r.coachId?'account:'+r.coachId:null));
 if(old.length&&ids.size===1&&![...ids][0])return guestCoach(player);
 if(old.length)return ids.size===1?[...ids][0]:null;
 const current=new Set(aliases.filter(r=>userKey(r.username)===key).map(r=>'account:'+r.coachId));
 return current.size===1?[...current][0]:current.size?null:guestCoach(player);
}
async function archiveMapping(db,league,id,outcome){
 const rows=(await db.prepare(`SELECT m.showdown_username AS username,m.account_user_id AS coachId FROM sbl_legacy_replays r JOIN sbl_legacy_username_mappings m ON m.league_id=r.league_id AND m.legacy_season_id=r.legacy_season_id AND m.status='approved' WHERE r.league_id=? AND (r.replay_id=? OR (substr(r.replay_id,1,length(?)+1)=?||'-' AND length(r.replay_id)=length(?)+34)) LIMIT 501`).bind(league,id,id,id,id).all()).results||[];
 const aliases=(await db.prepare('SELECT showdown_username AS username,user_id AS coachId FROM showdown_account_aliases WHERE league_id=? LIMIT 2001').bind(league).all()).results||[];
 if(rows.length>500||aliases.length>2000)return {p1Id:null,p2Id:null};
 return {p1Id:coachSuggestion(rows,aliases,outcome.p1),p2Id:coachSuggestion(rows,aliases,outcome.p2)};
}
export async function handleHistoricalElo(req,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'Method not allowed'});
 if(req.method==='POST'&&(req.headers.get('origin')!==new URL(req.url).origin||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
  const session=await getSession(req,env,ctx),u=session?.user,db=env.AUTH_DB;
  if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(db,u.id)).isSiteAdmin)return reply(403,{error:'Site administrator required'});
  const league=new URL(req.url).searchParams.get('league');
  if(!uuid.test(league||''))return reply(400,{error:'Select a league'});
  const season=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(league).first();
  if(!season)return reply(400,{error:'No active season'});
  await ensureCoachHistorySchema(db);
  const before=cutoff(season.data);
  const coaches=(await db.prepare(`SELECT DISTINCT 'account:'||u.id AS id,COALESCE(NULLIF(p.username,''),'Former coach') AS name FROM legacy_auth_users u LEFT JOIN profiles p ON p.id=u.id WHERE EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=? AND m.user_id=u.id) OR EXISTS(SELECT 1 FROM sbl_legacy_username_mappings m WHERE m.league_id=? AND m.account_user_id=u.id AND m.status='approved') ORDER BY name,id LIMIT 501`).bind(league,league).all()).results;
  if(coaches.length>500)return reply(409,{error:'Coach list exceeds limit'});
  if(req.method==='GET'){
   const rows=(await db.prepare('SELECT replay_id AS replayId,played_at AS playedAt,p1_coach AS p1Id,p2_coach AS p2Id,p1_name AS p1,p2_name AS p2,winner_side AS winnerSide FROM historical_coach_elo WHERE league_id=? ORDER BY played_at DESC,replay_id DESC LIMIT 10001').bind(league).all()).results;
   if(rows.length>10000)return reply(409,{error:'History exceeds limit'});
   if(new URL(req.url).searchParams.get('scope')==='archive'){
    const archive=await archiveIds(db,league),existing=new Set(rows.map(x=>x.replayId));
    return reply(200,{ids:archive.ids.filter(id=>!existing.has(canonicalReplayId(id))),limited:archive.limited});
   }
   const aliases=(await db.prepare('SELECT username_key AS key,coach_id AS coachId FROM historical_coach_aliases WHERE league_id=? LIMIT 2001').bind(league).all()).results||[];
   if(aliases.length>2000)return reply(409,{error:'Historical alias capacity exceeded'});
   return reply(200,{coaches,rows,before,aliases});
  }
  if(Number(req.headers.get('content-length'))>8192)return reply(413,{error:'Request too large'});
  const reader=req.body?.getReader();if(!reader)return reply(400,{error:'Missing body'});
  const decoder=new TextDecoder();let text='',size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return reply(413,{error:'Request too large'});}text+=decoder.decode(value,{stream:true});}
  let p;try{p=JSON.parse(text+decoder.decode());}catch{return reply(400,{error:'Invalid JSON'});}
  if(p.action==='career-archive-sync'){
   if(p.confirm!==true)return reply(400,{error:'Confirm historical Elo sync'});
   const out=await syncArchivedElo(db,{league,seasonId:season.id,before,actor:u.id,cursor:p.cursor||'',coaches,fetchOutcome:async(url,id,before)=>{
    const full=replayId(url);if(!full||canonicalReplayId(full)!==id)throw Error('Invalid archived replay');
    return historicalOutcome(await fetchReplay(full),full,before);
   }});return reply(out.status,out.body);
  }
  if(p.action==='save-mappings'){
   if(!Array.isArray(p.mappings)||!p.mappings.length||p.mappings.length>50)return reply(400,{error:'Supply 1–50 username mappings'});
   const valid=p.mappings.every(m=>typeof m?.key==='string'&&/^[a-z0-9]{1,80}$/.test(m.key)&&(coaches.some(c=>c.id===m.coachId)||m.coachId==='guest:'+m.key));
   if(!valid||new Set(p.mappings.map(m=>m.key)).size!==p.mappings.length)return reply(400,{error:'Invalid or duplicate coach mapping'});
   // Existing imported results stay immutable. Explicitly remove/reimport to change them.
   const statements=p.mappings.map(m=>db.prepare('INSERT INTO historical_coach_aliases(league_id,username_key,coach_id,actor_id) VALUES(?,?,?,?) ON CONFLICT(league_id,username_key) DO UPDATE SET coach_id=excluded.coach_id,actor_id=excluded.actor_id').bind(league,m.key,m.coachId,u.id));
   await db.batch(statements);return reply(200,{ok:true});
  }
  if(p.action==='delete'){const id=replayId(p.replayId);if(!id)return reply(400,{error:'Invalid replay ID'});await db.prepare('DELETE FROM historical_coach_elo WHERE league_id=? AND replay_id=?').bind(league,canonicalReplayId(id)).run();return reply(200,{ok:true});}
  if(!['preview','import'].includes(p.action))return reply(400,{error:'Invalid action'});
  if(before===null)return reply(409,{error:'Set the current-season start date in replay import settings first'});
  const id=replayId(p.replayId);if(!id)return reply(400,{error:'Invalid Showdown replay link'});
  let outcome;try{outcome=historicalOutcome(await fetchReplay(id),id,before);}catch(e){return reply(422,{error:e.message||'Replay could not be verified'});}
  if(p.action==='preview'){
   const suggested=await archiveMapping(db,league,outcome.replayId,outcome);
   const mapped=historyAliasMap(await historyCoachDirectory(db,league));
   for(const side of ['p1','p2']){const known=mapped.get(coachKey(outcome[side]));if(known&&coaches.some(c=>c.id==='account:'+known)&&(!suggested[side+'Id']||suggested[side+'Id'].startsWith('guest:')))suggested[side+'Id']='account:'+known;}

   const saved=(await db.prepare('SELECT username_key AS key,coach_id AS coachId FROM historical_coach_aliases WHERE league_id=? AND username_key IN (?,?)').bind(league,userKey(outcome.p1),userKey(outcome.p2)).all()).results||[];
   // Explicit saved choices override automatic suggestions.
   for(const side of ['p1','p2']){const hit=saved.find(x=>x.key===userKey(outcome[side]));if(hit)suggested[side+'Id']=hit.coachId;}
   return reply(200,{outcome,suggested,saved});
  }
  const valid=(id,player)=>coaches.some(x=>x.id===id)||id===guestCoach(player);
  if(!valid(p.p1Id,outcome.p1)||!valid(p.p2Id,outcome.p2)||p.p1Id===p.p2Id)return reply(400,{error:'Map both players to distinct coach identities'});
  if(p.expectedP1!==outcome.p1||p.expectedP2!==outcome.p2)return reply(409,{error:'Preview the replay again'});
  const existing=await db.prepare("SELECT replay_id FROM historical_coach_elo WHERE league_id=? AND replay_id=?").bind(league,outcome.replayId).first();
  if(existing)return reply(409,{error:'Already imported'});
  for(const table of ['league_replays','replays']){
   const duplicate=await db.prepare("SELECT replay_id FROM "+table+" WHERE league_id=? AND season_id=? AND (replay_id=? OR (substr(replay_id,1,length(?)+1)=?||'-' AND length(replay_id)=length(?)+34)) LIMIT 1").bind(league,season.id,outcome.replayId,outcome.replayId,outcome.replayId,outcome.replayId).first();
   if(duplicate)return reply(409,{error:'Replay is already in the current season'});
  }
  const count=await db.prepare('SELECT COUNT(*) AS n FROM historical_coach_elo WHERE league_id=?').bind(league).first();
  if(count.n>=10000)return reply(409,{error:'Historical Elo capacity reached'});
  const result=await db.prepare('INSERT OR IGNORE INTO historical_coach_elo(league_id,replay_id,played_at,p1_coach,p2_coach,winner_side,p1_name,p2_name,imported_by) VALUES(?,?,?,?,?,?,?,?,?)').bind(league,outcome.replayId,outcome.playedAt,p.p1Id,p.p2Id,outcome.winnerSide,outcome.p1,outcome.p2,u.id).run();
  if(!result.meta?.changes)return reply(409,{error:'Already imported or invalid mapping'});
  return reply(200,{ok:true,outcome});
 }catch(e){return reply(503,{error:/no such table: historical_coach_elo/i.test(String(e?.message))?'Historical Elo migration not applied':'Historical Elo unavailable'});}
}

