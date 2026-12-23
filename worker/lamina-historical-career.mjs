// Separate projection of completed admin-archived replays. Never inserts
// ordinary matches, awards, stats, or official season evidence.
import {formId,projectReplayFacts} from './lamina-replay-facts.mjs';
import {historyCoachDirectory,historyAliasMap,coachKey} from './lamina-history-coaches.mjs';
const read=x=>{try{return JSON.parse(x);}catch{return null;}};
const results=x=>x.results||[];
const r=(status,body)=>({status,body});
const baseId=id=>String(id||'').replace(/-[a-z0-9]{31}pw$/i,'').toLowerCase();
const seasonKey=x=>{const s=String(x||'').trim().toLowerCase(),n=s.match(/\bseason[\s_-]*(\d{1,3})(?!\d)/);return n?'season'+Number(n[1]):s.replace(/[^a-z0-9]/g,'');};
const number=x=>Number.isFinite(x)&&x>=0&&x<=10000?Math.trunc(x):0;
const clean=x=>typeof x==='string'&&x.trim().length<=120?x.trim():'';
const mon=x=>{const name=clean(x),id=formId(name);return name&&id?{id,name}:null;};
const tables=['lamina_historical_test_replays','lamina_historical_career_battles'];
async function available(db){
 const rows=results(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('lamina_historical_test_replays','lamina_historical_career_battles')").bind().all());
 return tables.every(name=>rows.some(x=>x.name===name));
}
function protocolPlayers(raw){
 const sides=new Map();let winner=null,wins=0;
 for(const line of (raw?.log||'').split('\n')){
  const [,event,side,name]=line.split('|');
  if(event==='player'&&['p1','p2'].includes(side)&&name){if(sides.has(side)&&sides.get(side)!==clean(name))return null;sides.set(side,clean(name));}
  if(event==='win'){winner=coachKey(side);wins++;}
  if(event==='tie'||event==='gametype'&&side!=='singles')return null;
 }
 const p1=sides.get('p1'),p2=sides.get('p2'),keys=[coachKey(p1),coachKey(p2)];
 return wins===1&&p1&&p2&&keys[0]!==keys[1]&&keys.includes(winner)?{p1,p2,keys,winner:winner===keys[0]?'p1':'p2'}:null;
}
export function historicalFacts(raw,parsed,id){
 const names=protocolPlayers(raw);if(!names||!parsed?.mons||Object.keys(parsed.mons).length>100)return null;
 // Require agreement between the reviewed parser and the actual protocol.
 if(coachKey(parsed.players?.p1)!==names.keys[0]||coachKey(parsed.players?.p2)!==names.keys[1]||coachKey(parsed.winner)!==coachKey(names[names.winner]))return null;
 const aliases=['p1','p2'].map(side=>({showdownUsername:names[side],franchiseId:side,franchiseName:side}));
 const projected=projectReplayFacts([{replayId:id,replayData:parsed}],aliases,{battleObserved:true});
 if(projected.replaysAttributed!==1)return null;
 const sides={};
 for(const side of ['p1','p2']){
  const other=side==='p1'?'p2':'p1',used=[],defeated=[];
  for(const m of projected.pokemon){
   const species=mon(m.species);if(!species)continue;
   const f={id:m.formId||species.id,name:species.name};
   if(m.franchiseId===side&&m.sentInGames>0)used.push({...f,kills:number(m.kills),deaths:number(m.deaths)});
   if(m.franchiseId===other&&m.deaths>0)defeated.push({...f,faints:number(m.deaths)});
  }
  const leads=Object.values(parsed.mons).filter(m=>m?.side===side&&m.leads>0);
  sides[side]={won:names.winner===side,used,defeated,lead:leads.length===1&&leads[0].leads===1?mon(leads[0].species):null,turns:number(Number(parsed.misc?.longestBattle))||null};
 }
 if(!sides.p1.used.length||!sides.p2.used.length)return null;
 return {players:{p1:names.p1,p2:names.p2},sides,...(Number.isSafeInteger(raw.uploadtime)&&raw.uploadtime>0?{eloPlayedAt:raw.uploadtime}:{})};
}
async function archiveSummary(db,league){
 const list=results(await db.prepare(`SELECT a.season_label AS season,COUNT(*) AS total,
 SUM(CASE WHEN b.status='ready' THEN 1 ELSE 0 END) AS ready,
 SUM(CASE WHEN b.status='failed' THEN 1 ELSE 0 END) AS failed
 FROM lamina_historical_test_replays a LEFT JOIN lamina_historical_career_battles b ON b.league_id=a.league_id AND b.season_label=a.season_label AND b.replay_id=a.replay_id
 WHERE a.league_id=? GROUP BY a.season_label ORDER BY a.season_label`).bind(league).all());
 const sum=k=>list.reduce((n,s)=>n+Number(s[k]||0),0);
 return {seasons:list,total:sum('total'),ready:sum('ready'),failed:sum('failed'),remaining:sum('total')-sum('ready')-sum('failed')};
}
async function unresolvedNames(db,league){
 const members=await historyCoachDirectory(db,league),map=historyAliasMap(members);
 const list=results(await db.prepare("SELECT p1_key AS p1,p2_key AS p2,facts FROM lamina_historical_career_battles WHERE league_id=? AND status='ready' LIMIT 3001").bind(league).all());
 const unresolved=new Map();
 for(const b of list.slice(0,3000)){
  const f=read(b.facts);
  for(const side of ['p1','p2']){const k=b[side],name=f?.players?.[side];if(!k||!name||map.has(k))continue;const entry=unresolved.get(k)||{name,count:0,suggested:members.filter(m=>m.status==='active'&&m.previousNames.some(x=>coachKey(x)===k)).map(m=>m.id)};entry.count++;unresolved.set(k,entry);}
 }
 return [...unresolved.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
// Called only after Site Admin authentication by the parser testing endpoint.
// Five concurrent downloads keep the Cloudflare Worker request bounded.
export async function historicalBattleAction(db,p,{fetchRaw,loadParser}={}){
 const league=typeof p?.league==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(p.league)?p.league:null;
 if(!league||!await db.prepare("SELECT 1 AS present FROM leagues WHERE id=? AND status='active'").bind(league).first())return r(404,{error:'League not available'});
 if(!await available(db))return r(503,{error:'Apply historical career battle migration 017 first (016 must already exist).'});
 if(p.action==='career-archive-status')return r(200,{...await archiveSummary(db,league),unmatched:await unresolvedNames(db,league)});
 if(p.action==='career-archive-retry'){
  if(p.confirm!==true)return r(400,{error:'Confirm retry of failed replays'});
  await db.prepare("DELETE FROM lamina_historical_career_battles WHERE league_id=? AND status='failed'").bind(league).run();
  return r(200,await archiveSummary(db,league));
 }
 if(p.action!=='career-archive-process')return r(400,{error:'Unknown historical battle action'});
 const links=results(await db.prepare(`SELECT a.season_label AS season,a.replay_id AS id,a.replay_url AS url FROM lamina_historical_test_replays a
 LEFT JOIN lamina_historical_career_battles b ON b.league_id=a.league_id AND b.season_label=a.season_label AND b.replay_id=a.replay_id
 WHERE a.league_id=? AND b.replay_id IS NULL ORDER BY a.season_label,a.replay_id LIMIT 5`).bind(league).all());
 if(!links.length)return r(200,{processed:0,...await archiveSummary(db,league)});
 const parser=await loadParser(db);
 if(parser.status!=='ready')return r(503,{error:'A reviewed active parser is required. No archived evidence changed.'});
 const processed=await Promise.all(links.map(async link=>{
  let facts=null,code=null;
  try{
   const raw=await fetchRaw(link.url,link.id);
   facts=historicalFacts(raw,parser.parse(raw,link.id),link.id);
   if(!facts)code='UNVERIFIED_COMPLETED_BATTLE';
  }catch(e){code=/^[A-Z_]{3,50}$/.test(e?.code||'')?e.code:'PARSE_OR_FETCH_FAILED';}
  return {link,facts,code};
 }));
 await db.batch(processed.map(({link,facts,code})=>db.prepare(`INSERT INTO lamina_historical_career_battles(league_id,season_label,replay_id,status,p1_key,p2_key,facts,parser_version,error_code)
 SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM lamina_historical_test_replays WHERE league_id=? AND season_label=? AND replay_id=? AND replay_url=?)
 ON CONFLICT(league_id,season_label,replay_id) DO UPDATE SET status=excluded.status,p1_key=excluded.p1_key,p2_key=excluded.p2_key,facts=excluded.facts,parser_version=excluded.parser_version,error_code=excluded.error_code,processed_at=CURRENT_TIMESTAMP
 WHERE lamina_historical_career_battles.status<>'ready'`).bind(league,link.season,link.id,facts?'ready':'failed',facts?coachKey(facts.players.p1):null,facts?coachKey(facts.players.p2):null,facts?JSON.stringify(facts):null,parser.version,code,league,link.season,link.id,link.url)));
 return r(200,{processed:processed.length,...await archiveSummary(db,league)});
}
// No current-season data is inferred from an archived label. Official native
// seasons remain authoritative. Unknown rivals don't erase a confirmed
// coach's completed archive game; no credit is given to the unresolved side.
export async function mergeHistoricalCareer(db,league,userId,projections){
 if(!await available(db))return;
 const members=await historyCoachDirectory(db,league),map=historyAliasMap(members);
 if(!members.some(m=>m.id===userId&&m.status==='active'))return;
 const keys=[...map].filter(([,id])=>id===userId).map(([k])=>k);
 if(!keys.length)return;
 const [native,legacy,stored]=await Promise.all([
  db.prepare("SELECT name,season_key AS seasonKey FROM league_seasons WHERE league_id=?").bind(league).all(),
  db.prepare("SELECT id,name,season_label AS seasonKey,status FROM sbl_legacy_seasons WHERE league_id=?").bind(league).all(),
  db.prepare(`SELECT b.season_label AS season,b.replay_id AS id,b.p1_key AS p1,b.p2_key AS p2,b.facts
  FROM lamina_historical_career_battles b JOIN lamina_historical_test_replays a ON a.league_id=b.league_id AND a.season_label=b.season_label AND a.replay_id=b.replay_id
  WHERE b.league_id=? AND b.status='ready' AND (b.p1_key IN (SELECT value FROM json_each(?)) OR b.p2_key IN (SELECT value FROM json_each(?)))
  AND NOT EXISTS(SELECT 1 FROM lamina_historical_test_replays x WHERE x.league_id=b.league_id AND x.replay_id=b.replay_id AND x.season_label<>b.season_label)
  AND NOT EXISTS(SELECT 1 FROM league_replays x WHERE x.league_id=b.league_id AND (x.replay_id=b.replay_id OR (length(x.replay_id)=length(b.replay_id)+34 AND x.replay_id LIKE b.replay_id||'-%pw')))
  AND NOT EXISTS(SELECT 1 FROM replays x WHERE x.league_id=b.league_id AND (x.replay_id=b.replay_id OR (length(x.replay_id)=length(b.replay_id)+34 AND x.replay_id LIKE b.replay_id||'-%pw')))
  LIMIT 3001`).bind(league,JSON.stringify(keys),JSON.stringify(keys)).all()
 ]);
 const nativeKeys=new Set(results(native).flatMap(s=>[seasonKey(s.name),seasonKey(s.seasonKey)]).filter(Boolean));
 const rows=results(stored);if(rows.length>3000)return;
 const already=new Set(projections.flatMap(s=>s.games.map(g=>baseId(g.id))));
 for(const b of rows){
  const k=seasonKey(b.season),id=baseId(b.id);if(!k||nativeKeys.has(k)||already.has(id))continue;
  const own=map.get(b.p1)===userId?'p1':map.get(b.p2)===userId?'p2':null;if(!own||map.get(b.p1)===map.get(b.p2))continue;
  const f=read(b.facts),g=f?.sides?.[own];if(!g||typeof g.won!=='boolean'||!Array.isArray(g.used)||!Array.isArray(g.defeated))continue;
  const existing=projections.filter(s=>seasonKey(s.name)===k);if(existing.length>1)continue;
  let s=existing[0];
  if(!s){
   const matches=results(legacy).filter(x=>[x.name,x.seasonKey].some(n=>seasonKey(n)===k));
   if(matches.length>1||matches.some(x=>['active','draft'].includes(x.status)))continue;
   s={seasonId:matches.length?'legacy:'+matches[0].id:'historical-replay:'+k,name:matches[0]?.name||b.season,status:'archived',teams:[],participating:true,champion:null,drafted:[],games:[],partial:true};projections.push(s);
  }
  if(s.status==='active'||s.status==='draft')continue;
  s.games.push({id,...g,team:s.teams.length===1?s.teams[0]:null,archived:true});
  s.archivedBattleCount=(s.archivedBattleCount||0)+1;already.add(id);
 }
}
