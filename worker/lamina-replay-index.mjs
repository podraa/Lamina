/* One scoped replay index across current and imported legacy records.
   Current imports write league_replays. Keep legacy data intact until verified
   reconciliation; conflicting processed facts must never be silently selected. */
const stores=['league_replays','replays'];
export function decodeReplay(raw){try{const v=typeof raw==='string'?JSON.parse(raw):raw;return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}}
const processed=v=>!!(v?.players?.p1&&v?.players?.p2&&v?.mons&&typeof v.mons==='object');
const stable=v=>v===undefined?'undefined':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const fields=['players','winner','week','weekOverride','uploadtime','mons','teamRoster','luck','parserSourceSha256','parserVersionLabel'];
function disagree(a,b){return fields.some(k=>a[k]!=null&&b[k]!=null&&stable(a[k])!==stable(b[k]))||(a.misc?.longestBattle!=null&&b.misc?.longestBattle!=null&&a.misc.longestBattle!==b.misc.longestBattle);}
export function reconcileReplayRows(primary,legacy){
 const index=new Map(),conflicts=new Set();
 for(const [source,rows] of [[stores[0],primary],[stores[1],legacy]]){
  const seen=new Set();
  for(const row of rows){
   const id=typeof row.replayId==='string'?row.replayId.trim():'';
   if(!id||id.startsWith('__')||id.length>220)continue;
   if(seen.has(id))conflicts.add(id);seen.add(id);
   const parsed=decodeReplay(row.replayData),entry={...row,replayId:id,source,parsed};
   const old=index.get(id);
   if(!old){index.set(id,entry);continue;}
   if(old.parsed&&parsed&&disagree(old.parsed,parsed))conflicts.add(id);
   if((processed(parsed)&&!processed(old.parsed))||(!old.parsed&&parsed))index.set(id,entry);
  }
 }
 const entries=[...index.values()].map(e=>({...e,conflict:conflicts.has(e.replayId)}));
 return {entries,conflictIds:[...conflicts].sort()};
}
export async function readReplayIndex(db,leagueId,seasonId,{metadata=false}={}){
 const limit=metadata?201:1501;
 const query=table=>db.prepare('SELECT replay_id AS replayId,replay_data AS replayData'+(metadata?',created_at AS createdAt':'')+' FROM '+table+' WHERE league_id=? AND season_id=? ORDER BY '+(metadata?'created_at DESC,replay_id':'replay_id')+' LIMIT '+limit).bind(leagueId,seasonId).all();
 const [a,b]=await Promise.all(stores.map(query)),primary=a.results||[],legacy=b.results||[];
 const report=reconcileReplayRows(primary,legacy);
 return {...report,primaryCount:primary.length,legacyCount:legacy.length,truncated:primary.length>=limit||legacy.length>=limit};
}
export function fixtureReplayRows(index){return index.entries.map(e=>({replayId:e.replayId,week:e.parsed?.week??null,p1:e.parsed?.players?.p1??null,p2:e.parsed?.players?.p2??null,uploadtime:e.parsed?.uploadtime??null,weekOverride:e.parsed?.weekOverride??null}));}
