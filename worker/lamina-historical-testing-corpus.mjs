// Persist only external replay references, isolated from every live data table.
// Caller must authorize a site administrator before invoking this function.
export function corpusRows(inputs){
 if(!Array.isArray(inputs)||!inputs.length||inputs.length>500)return null;
 const map=new Map();
 for(const input of inputs){
  if(typeof input!=='string'||input.length>300)return null;
  let id=input.trim();
  if(id.startsWith('https://')){
   try{const u=new URL(id);if(u.origin!=='https://replay.pokemonshowdown.com'||u.username||u.password||u.search||u.hash)return null;id=u.pathname.slice(1);}catch{return null;}
  }
  if(!/^[a-z0-9][a-z0-9-]{4,179}$/i.test(id))return null;
  id=id.toLowerCase();
  const key=id.replace(/-[a-z0-9]{31}pw$/i,'');
  if(!map.has(key)||id.length>map.get(key).length)map.set(key,id);
 }
 return [...map].map(([id,full])=>({id,url:'https://replay.pokemonshowdown.com/'+full}));
}
export async function addHistoricalTestLinks(db,p){
 const league=typeof p?.league==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(p.league)?p.league:null;
 const season=typeof p?.season==='string'?p.season.trim():'';
 const records=corpusRows(p?.replays);
 if(!league||!season||season.length>100||!records)return {status:400,body:{error:'Select a league, enter a historical season label and provide 1–500 valid Showdown replay links or IDs.'}};
 const exists=await db.prepare("SELECT id FROM leagues WHERE id=? AND status='active'").bind(league).first();
 if(!exists)return {status:404,body:{error:'League not available'}};
 const ready=await db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='lamina_historical_test_replays'").first();
 if(!ready)return {status:503,body:{error:'Apply historical testing corpus migration 016 first.'}};
 // Atomic upsert: preserve the longest (private) access reference when the
 // same replay is imported twice. Never return private tokens in a receipt.
 await db.prepare(`INSERT INTO lamina_historical_test_replays(league_id,season_label,replay_id,replay_url)
 SELECT ?,?,json_extract(value,'$.id'),json_extract(value,'$.url') FROM json_each(?) WHERE 1
 ON CONFLICT(league_id,season_label,replay_id) DO UPDATE SET
 replay_url=CASE WHEN length(excluded.replay_url)>length(lamina_historical_test_replays.replay_url) THEN excluded.replay_url ELSE lamina_historical_test_replays.replay_url END`)
 .bind(league,season,JSON.stringify(records)).run();
 const saved=await db.prepare(`SELECT COUNT(*) AS n FROM lamina_historical_test_replays
 WHERE league_id=? AND season_label=? AND replay_id IN (SELECT json_extract(value,'$.id') FROM json_each(?))`).bind(league,season,JSON.stringify(records)).first();
 if(Number(saved?.n)!==records.length)return {status:409,body:{error:'Historical replay storage could not be verified.'}};
 return {status:200,body:{saved:true,testOnly:true,count:records.length,season}};
}
